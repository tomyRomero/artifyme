import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import StudioLayout, { unstable_settings } from '@/app/studio/_layout';
import CanvasScreen from '@/app/studio';
import DescribeScreen from '@/app/studio/describe';
import GenerationScreen from '@/app/studio/generation';
import { generationKeys } from '@/hooks/use-generation-flow';
import { BrushProvider } from '@/lib/brush';
import { DrawingProvider } from '@/lib/drawing';
import { PreferencesProvider } from '@/lib/preferences';
import { session } from '@/lib/session';
import { fakeTokens, store, testQueryClient } from '@/test-utils';
import { couch, fakeStudioApi, generation, line } from '@/test-utils/studio';

// The studio's screens with the real router

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => 'data:image/png;base64,AAAA'),
}));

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
});

function Root() {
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
      index: () => <Text>Gallery</Text>,
      palette: () => <Text>Color</Text>,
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

// Keeps the app waiting to hear whether a painting is running, until the answer is let go
function holdActive() {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  const respond = api.fetch.getMockImplementation()!;
  api.fetch.mockImplementation(async (url, init) => {
    if (url.endsWith('/active')) {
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

    expect(await screen.findByText('Painting… 5 of 25')).toBeTruthy();
    expect(path()).toBe('/studio/generation');
  });

  it('opens for the redraw of an artwork, once the artwork is loaded', async () => {
    api.artwork = couch;
    api.active = generation({ status: 'running', step: 5, artworkId: 'a1' });
    const { path } = await open('/studio?artwork=a1');

    expect(await screen.findByText('Painting… 5 of 25')).toBeTruthy();
    expect(path()).toBe('/studio/generation?artwork=a1');
  });

  it('opens in the studio beneath the colors, not in a second studio', async () => {
    const answer = holdActive();
    const { path } = await open('/studio');
    await act(async () => router.push('/palette'));

    api.active = generation({ status: 'running', step: 5 });
    await act(async () => answer());

    const hidden = { includeHiddenElements: true };
    await waitFor(() => expect(screen.getByText('Painting… 5 of 25', hidden)).toBeTruthy());
    expect(path()).toBe('/studio/generation');
    await act(async () => router.back());
    expect(path()).toBe('/studio');
  });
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

    expect(await screen.findByText('Painting… 5 of 25')).toBeTruthy();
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
    expect(await screen.findByText("Can't reach ArtifyMe")).toBeTruthy();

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
