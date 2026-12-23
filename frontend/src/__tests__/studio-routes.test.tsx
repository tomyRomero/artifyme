import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Text } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import GalleryScreen from '@/app/(tabs)/index';
import ArtworkScreen from '@/app/artwork/[id]';
import StudioLayout, { unstable_settings } from '@/app/studio/_layout';
import CanvasScreen from '@/app/studio';
import DescribeScreen from '@/app/studio/describe';
import GenerationScreen from '@/app/studio/generation';
import type { Generation } from '@/api/types';
import { generationKeys } from '@/hooks/use-generation-flow';
import { BrushProvider } from '@/lib/brush';
import { DrawingProvider } from '@/lib/drawing';
import { useNotificationTaps } from '@/lib/notifications';
import { PreferencesProvider } from '@/lib/preferences';
import { session } from '@/lib/session';
import { fakeResponse, fakeTokens, setUpNotifications, store, testQueryClient } from '@/test-utils';
import { couch, drag, fakeStudioApi, generation, layOutCanvas, line } from '@/test-utils/studio';

// The studio's screens with the real router

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => 'data:image/png;base64,AAAA'),
}));

// The router's own mock of Reanimated has no easing curves, which the artwork's pictures move with
jest.mock('@/components/artwork/Swap', () => ({ STAGE: { width: 402, height: 560 }, Swap: () => null }));

// Polls are up to two seconds apart, longer than the default timeout
const nextPoll = { timeout: 4000 };

let api: ReturnType<typeof fakeStudioApi>;
let queryClient: QueryClient;

beforeAll(() => {
  process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
});

beforeEach(async () => {
  api = fakeStudioApi();
  global.fetch = api.fetch as unknown as typeof fetch;
  queryClient = testQueryClient();
  await session.save(fakeTokens());
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function Root() {
  useNotificationTaps();
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <DrawingProvider>
          <BrushProvider>
            <Stack />
          </BrushProvider>
        </DrawingProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}

async function open(initialUrl: string) {
  const app = renderRouter(
    {
      _layout: Root,
      index: GalleryScreen,
      palette: () => <Text>Color</Text>,
      'artwork/[id]/index': ArtworkScreen,
      'studio/_layout': { default: StudioLayout, unstable_settings },
      'studio/index': CanvasScreen,
      'studio/describe': DescribeScreen,
      'studio/generation': GenerationScreen,
    },
    { initialUrl },
  );
  await app;
  return { path: () => app.getPathnameWithParams() };
}

// Keeps the studio waiting to hear whether a painting is running, until the answer is let go
function holdActive() {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  const respond = api.fetch.getMockImplementation()!;
  let asked = false;
  api.fetch.mockImplementation(async (url, init) => {
    if (url.endsWith('/active') && !asked) {
      asked = true;
      await held;
    }
    return respond(url, init);
  });
  return () => answer();
}

describe('a painting still running from before', () => {
  it('opens at once when the gallery already knows of it', async () => {
    api.active = generation({ status: 'running', step: 5 });
    queryClient.setQueryData(generationKeys.active, api.active);
    const { path } = await open('/');

    await act(async () => router.push('/studio'));

    expect(await screen.findByText('Step 5 of 25')).toBeTruthy();
    expect(path()).toBe('/studio/generation');
  });

  it('opens for the redraw of an artwork, once the artwork is loaded', async () => {
    api.artwork = couch;
    api.active = generation({ status: 'running', step: 5, artworkId: 'a1' });
    const { path } = await open('/studio?artwork=a1');

    expect(await screen.findByText('Step 5 of 25')).toBeTruthy();
    expect(path()).toBe('/studio/generation?artwork=a1');
  });

  it('opens in the studio beneath the colors, not in a second studio', async () => {
    const answer = holdActive();
    const { path } = await open('/studio');
    await act(async () => router.push('/palette'));

    api.active = generation({ status: 'running', step: 5 });
    await act(async () => answer());

    const hidden = { includeHiddenElements: true };
    await waitFor(() => expect(screen.getByText('Step 5 of 25', hidden)).toBeTruthy());
    expect(path()).toBe('/studio/generation');
    await act(async () => router.back());
    expect(path()).toBe('/studio');
  });
});

async function draw() {
  await screen.findByRole('button', { name: 'Next' });
  await layOutCanvas();
  await drag([5, 5], [50, 5]);
}

async function describeIt() {
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.changeText(await screen.findByLabelText('What did you draw?'), 'a cat on a couch');
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Cat');
}

async function drawAndSend() {
  await draw();
  await describeIt();
  await fireEvent.press(screen.getByRole('button', { name: 'Color it in' }));
  await screen.findByText('2 ahead of you');
}

function fail(error: Generation['error'], artworkId: string | null = null) {
  api.generation = generation({ status: 'failed', error, position: null, artworkId });
}

async function seeOnCanvas(text: string) {
  await screen.findByTestId('artboard-space');
  await layOutCanvas();
  await waitFor(() => expect(screen.getByLabelText('Drawing canvas').props.accessibilityValue).toEqual({ text }));
}

describe('a studio that is open when its drawing is opened again', () => {
  let tap: (url: string) => Promise<void>;

  beforeEach(() => {
    api.artwork = couch;
    setUpNotifications({ allowed: true });
    jest.mocked(Notifications.addNotificationResponseReceivedListener).mockImplementation((listener) => {
      tap = (url) =>
        act(async () =>
          listener({
            notification: { request: { content: { data: { url } } } },
          } as unknown as Notifications.NotificationResponse),
        );
      return { remove: jest.fn() };
    });
  });

  async function failARedraw() {
    const { path } = await open('/artwork/a1');
    await fireEvent.press(await screen.findByRole('button', { name: 'Redraw' }));
    await drawAndSend();
    fail('interrupted', 'a1');
    await screen.findByRole('button', { name: 'Try again' }, nextPoll);
    return path;
  }

  it('stays when the notification about its drawing is tapped', async () => {
    const path = await failARedraw();

    await tap('/artwork/a1');

    expect(path()).toBe('/studio/generation?artwork=a1');
    await fireEvent.press(screen.getByRole('button', { name: 'Redraw' }));
    await seeOnCanvas('2 strokes');
  });

  it('stays when a new sketch failed, and opens the artwork of another', async () => {
    const { path } = await open('/studio');
    await drawAndSend();
    fail('interrupted');
    await screen.findByRole('button', { name: 'Redraw' }, nextPoll);

    await tap('/studio');
    expect(path()).toBe('/studio/generation');
    await tap('/artwork/a1');
    expect(path()).toBe('/artwork/a1');
  });

  it('keeps the lines when a second studio opens over it, and when that one closes', async () => {
    const path = await failARedraw();

    await act(async () => router.push('/artwork/a1'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Redraw' }));
    await seeOnCanvas('2 strokes');
    await drag([5, 50], [50, 50]);
    await act(async () => router.back());
    expect(path()).toBe('/artwork/a1');
    await act(async () => router.back());

    expect(path()).toBe('/studio/generation?artwork=a1');
    await fireEvent.press(screen.getByRole('button', { name: 'Redraw' }));
    await seeOnCanvas('3 strokes');
  });
});

describe('a studio still open when its owner is gone', () => {
  const inStudio = { includeHiddenElements: true };

  beforeEach(() => {
    api.artwork = couch;
  });

  async function sendARedraw() {
    const { path } = await open('/');
    await act(async () => router.push('/studio?artwork=a1'));
    await drawAndSend();
    return path;
  }

  // The app clears the cache with every session that ends
  async function end(how: () => Promise<void>) {
    await act(async () => {
      await how();
      queryClient.clear();
    });
  }

  async function seeNothingOfIt(path: () => string) {
    expect(path()).toBe('/');
    expect(screen.queryByTestId('artboard-space', inStudio)).toBeNull();
    expect(screen.queryByText('Cat', { exact: false })).toBeNull();
    await act(async () => router.push('/studio'));
    await seeOnCanvas('Empty');
  }

  it.each(['the canvas', 'the words', 'the painting'])('closes from %s when the owner signs out', async (from) => {
    const { path } = await open('/');
    await act(async () => router.push('/studio'));
    await draw();
    if (from !== 'the canvas') {
      await describeIt();
    }
    if (from === 'the painting') {
      await fireEvent.press(screen.getByRole('button', { name: 'Color it in' }));
      await screen.findByText('2 ahead of you');
    }

    await end(() => session.signOut());

    await seeNothingOfIt(path);
  });

  it('closes a redraw that could be sent again', async () => {
    const path = await sendARedraw();
    fail('interrupted', 'a1');
    await screen.findByRole('button', { name: 'Try again' }, nextPoll);

    await end(() => session.signOut());

    await seeNothingOfIt(path);
  });

  it("doesn't show the next person a sketch whose answer was still on its way", async () => {
    let answer = () => {};
    api.startHeld = new Promise<void>((resolve) => (answer = resolve));
    await open('/');
    await act(async () => router.push('/studio'));
    await draw();
    await describeIt();
    await fireEvent.press(screen.getByRole('button', { name: 'Color it in' }));
    await end(() => session.signOut());
    await act(async () => session.save(fakeTokens('session-2', '2')));

    await act(async () => answer());

    expect(api.started).toHaveLength(1);
    expect(queryClient.getQueryData(generationKeys.active)).toBeNull();
  });

  it('stays when the session ended by itself and the owner signs in again', async () => {
    const path = await sendARedraw();
    await end(() => session.expire(session.tokens()!.refresh));

    await act(async () => session.save(fakeTokens('session-2')));

    expect(path()).toBe('/studio/generation?artwork=a1');
    await act(async () => router.dismissTo('/studio?artwork=a1'));
    await seeOnCanvas('2 strokes');
  });

  it('closes when the session ended by itself and someone else signs in', async () => {
    const path = await sendARedraw();
    await end(() => session.expire(session.tokens()!.refresh));

    await act(async () => session.save(fakeTokens('session-2', '2')));

    await seeNothingOfIt(path);
  });
});

describe('a studio left while the sketch is painted', () => {
  const kept = 'Your sketch is safe.';

  beforeEach(() => {
    api.artwork = couch;
  });

  async function sendAndLeave(url: '/studio' | '/studio?artwork=a1') {
    const { path } = await open('/');
    await act(async () => router.push(url));
    await draw();
    await describeIt();
    await fireEvent.press(screen.getByRole('button', { name: 'Color it in' }));
    await fireEvent.press(await screen.findByRole('button', { name: /^Back/ }));
    expect(path()).toBe('/');
    return path;
  }

  async function nextPolls() {
    for (let second = 0; second < 3; second++) {
      await act(async () => jest.advanceTimersByTime(1000));
    }
  }

  async function openDescribe() {
    await fireEvent.press(await screen.findByRole('button', { name: 'Next' }));
    await screen.findByLabelText('What did you draw?');
  }

  it('says in the gallery that a redraw failed, and opens it with its lines and words', async () => {
    const path = await sendAndLeave('/studio?artwork=a1');

    fail('interrupted', 'a1');
    expect(await screen.findByText(`“Cat” couldn’t be painted. ${kept}`, {}, nextPoll)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open it' }));

    expect(path()).toBe('/studio?artwork=a1');
    await seeOnCanvas('2 strokes');
    await openDescribe();
    expect(screen.getByDisplayValue('a cat on a couch')).toBeTruthy();
    expect(screen.getByText('The sketch has changed, so it gets a new painting.')).toBeTruthy();
    await act(async () => router.dismissTo('/'));
    expect(screen.queryByText(kept, { exact: false })).toBeNull();
  });

  it('says in the gallery that a new sketch failed, until that is closed, and keeps the draft', async () => {
    await sendAndLeave('/studio');

    fail('filtered');
    expect(await screen.findByText(`The safety filter stopped “Cat”. ${kept}`, {}, nextPoll)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText(kept, { exact: false })).toBeNull();
    await act(async () => router.push('/studio'));
    await seeOnCanvas('1 stroke');
    await openDescribe();
    expect(screen.getByDisplayValue('a cat on a couch')).toBeTruthy();
  });

  it('says in the gallery that a redraw never got there', async () => {
    let answer = () => {};
    api.startHeld = new Promise<void>((resolve) => (answer = resolve));
    api.refuseStart = fakeResponse(503);
    await sendAndLeave('/studio?artwork=a1');

    await act(async () => answer());

    expect(await screen.findByText(`“Cat” couldn’t be painted. ${kept}`)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open it' }));
    await seeOnCanvas('2 strokes');
  });

  it("doesn't tell someone else who signs in after the session ended by itself", async () => {
    await sendAndLeave('/studio?artwork=a1');
    fail('interrupted', 'a1');
    expect(await screen.findByText(kept, { exact: false }, nextPoll)).toBeTruthy();

    await act(async () => session.expire(session.tokens()!.refresh));
    await act(async () => session.save(fakeTokens('session-2', '2')));

    expect(await screen.findByText('My drawings')).toBeTruthy();
    expect(screen.queryByText(kept, { exact: false })).toBeNull();
    await act(async () => router.push('/studio?artwork=a1'));
    await seeOnCanvas('1 stroke');
  });

  it('keeps a redraw that fails once the studio is open again', async () => {
    await sendAndLeave('/studio?artwork=a1');
    api.active = api.generation;
    await act(async () => router.push('/studio?artwork=a1'));
    expect(await screen.findByText('2 ahead of you')).toBeTruthy();

    api.active = null;
    fail('interrupted', 'a1');
    await fireEvent.press(await screen.findByRole('button', { name: 'Redraw' }, nextPoll));

    await seeOnCanvas('2 strokes');
  });

  it('starts over with an empty paper once the sketch is painted', async () => {
    await sendAndLeave('/studio');

    api.generation = generation({ status: 'succeeded', position: null, artworkId: 'a1' });
    await nextPolls();
    await act(async () => router.push('/studio'));

    await seeOnCanvas('Empty');
  });

  it("opens an artwork as it is once it's redrawn", async () => {
    await sendAndLeave('/studio?artwork=a1');

    api.generation = generation({ status: 'succeeded', position: null, artworkId: 'a1' });
    api.artwork = { ...couch, paths: [line('#0000FF'), line('#00FF00'), line('#FF0000')] };
    await nextPolls();
    await act(async () => router.push('/studio?artwork=a1'));

    await seeOnCanvas('3 strokes');
  });
});

describe('an artwork opened again right after its redraw was painted', () => {
  const redrawn = { ...couch, paths: [line('#0000FF'), line('#00FF00'), line('#FF0000')] };
  let path: () => string;

  // Back on the artwork's own screen, which keeps showing what it had
  beforeEach(async () => {
    api.artwork = couch;
    ({ path } = await open('/artwork/a1'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Redraw' }));
    await drawAndSend();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(path()).toBe('/artwork/a1');

    api.generation = generation({ status: 'succeeded', position: null, artworkId: 'a1' });
    api.artwork = redrawn;
  });

  async function redrawOncePainted() {
    const asked = () => api.fetch.mock.calls.filter(([url]) => url.endsWith('/artworks/a1')).length;
    const before = asked();
    await waitFor(() => expect(asked()).toBeGreaterThan(before), nextPoll);
    await fireEvent.press(screen.getByRole('button', { name: 'Redraw' }));
  }

  it('waits for its new lines, and can be closed meanwhile', async () => {
    let answer = () => {};
    api.artworkHeld = new Promise<void>((resolve) => (answer = resolve));

    await redrawOncePainted();
    expect(await screen.findByLabelText('Opening the drawing')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(path()).toBe('/artwork/a1');

    await fireEvent.press(screen.getByRole('button', { name: 'Redraw' }));
    await act(async () => answer());
    await seeOnCanvas('3 strokes');
  });

  it("doesn't start from the old lines when the new ones can't be loaded", async () => {
    api.artworkFailure = new TypeError('Network request failed');

    await redrawOncePainted();

    expect(await screen.findByText('This drawing can’t be opened')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(path()).toBe('/artwork/a1');
  });
});

it('can be closed while an artwork is slow to open', async () => {
  api.artworkHeld = new Promise(() => {});
  const { path } = await open('/');
  await act(async () => router.push('/studio?artwork=a1'));
  expect(await screen.findByLabelText('Opening the drawing')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

  expect(path()).toBe('/');
});

describe('the studio reloaded in a browser', () => {
  it.each(['/studio/generation', '/studio/describe'])(
    'goes from %s to the canvas when nothing was drawn',
    async (url) => {
      const { path } = await open(url);

      await waitFor(() => expect(path()).toBe('/studio'));
      expect(screen.getByTestId('artboard-space')).toBeTruthy();
    },
  );

  it('stays with a painting that is still running, over the canvas', async () => {
    api.active = generation({ status: 'running', step: 5 });
    const { path } = await open('/studio/generation');

    expect(await screen.findByText('Step 5 of 25')).toBeTruthy();
    expect(path()).toBe('/studio/generation');
    await act(async () => router.back());
    expect(path()).toBe('/studio');
  });

  it('stays with the words when there is a draft', async () => {
    store('drawing-draft', [line('#FF0000')]);
    const { path } = await open('/studio/describe');

    expect(await screen.findByRole('button', { name: 'Color it in' })).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(path()).toBe('/studio/describe');
  });

  it('stays with a sketch sent before it is known that nothing else is running', async () => {
    store('drawing-draft', [line('#FF0000')]);
    const answer = holdActive();
    api.refuseStart = new TypeError('Network request failed');
    const { path } = await open('/studio/describe');
    await fireEvent.changeText(await screen.findByLabelText('What did you draw?'), 'a comfy couch');
    await fireEvent.press(screen.getByRole('button', { name: 'Color it in' }));
    expect(await screen.findByText('Can’t reach ArtifyMe')).toBeTruthy();

    await act(async () => answer());
    await act(async () => jest.advanceTimersByTime(1000));

    expect(path()).toBe('/studio/generation');
  });

  it('comes back to the artwork being edited', async () => {
    api.artwork = couch;
    const { path } = await open('/studio?artwork=a1');
    await fireEvent.press(await screen.findByRole('button', { name: 'Next' }));
    const address = path();
    expect(address).toBe('/studio/describe?artwork=a1');

    await screen.unmount();
    await open(address);

    expect(await screen.findByDisplayValue('a comfy couch')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });
});
