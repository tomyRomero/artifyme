import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { AccessibilityInfo, Alert, StyleSheet } from 'react-native';
import { focusManager, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import GenerationScreen from '@/app/studio/generation';
import { generationKeys } from '@/hooks/use-generation-flow';
import type { Studio } from '@/lib/studio';
import { session } from '@/lib/session';
import { fakeResponse, fakeTokens, setUpNotifications, storedValue, testQueryClient } from '@/test-utils';
import { goBack } from '@/test-utils/router';
import { couch, fakeStudioApi, generation, line, renderInStudio } from '@/test-utils/studio';

jest.mock('expo-router', () => require('@/test-utils/router').expoRouter);

let api: ReturnType<typeof fakeStudioApi>;
let studio: () => Studio;
let queryClient: QueryClient;
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});

// Polls are a second apart, longer than waitFor's default timeout
const nextPoll = { timeout: 3000 };

beforeAll(() => {
  process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
});

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  api = fakeStudioApi();
  global.fetch = api.fetch as unknown as typeof fetch;
  await session.save(fakeTokens());
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function send() {
  queryClient = testQueryClient();
  studio = await renderInStudio(<GenerationScreen />, undefined, queryClient);
  await act(async () => {
    studio().drawing.draw(line('#FF0000'));
    studio().setWords({ description: 'a comfy couch', title: 'Comfy couch', style: null });
  });
  await act(async () => studio().generate('data:image/png;base64,AAAA'));
}

async function finish() {
  api.artwork = couch;
  api.generation = generation({ status: 'succeeded', position: null, step: 25, artworkId: 'a1' });
  await waitFor(() => expect(screen.getByText('Saved in My drawings')).toBeTruthy(), nextPoll);
}

describe('while the artwork is painted', () => {
  it('shows its place in line, then each step', async () => {
    await send();
    expect(await screen.findByText('2 ahead of you')).toBeTruthy();

    api.generation = generation({ status: 'running', position: null, step: 10 });

    await waitFor(() => expect(screen.getByText('Step 10 of 25')).toBeTruthy(), nextPoll);
    expect(screen.getByRole('progressbar', { name: 'Coloring it in' })).toHaveAccessibilityValue({ now: 40 });
  });

  it('tells screen readers the milestones, not every step', async () => {
    await send();
    await waitFor(() => expect(announce).toHaveBeenCalledWith('In line'));

    api.generation = generation({ status: 'running', position: null, step: 13 });
    await waitFor(() => expect(announce).toHaveBeenCalledWith('Halfway there'), nextPoll);

    await finish();
    expect(announce).toHaveBeenCalledWith('All colored in. Saved in My drawings.');
  });

  it("says when it can't check on the painting, until it can again", async () => {
    const lost = 'Can’t check on your painting right now. It carries on, and shows here once ArtifyMe answers.';
    await send();
    expect(await screen.findByText('2 ahead of you')).toBeTruthy();

    api.pollFailure = new TypeError('Network request failed');
    await waitFor(() => expect(screen.getByText(lost)).toBeTruthy(), nextPoll);

    api.pollFailure = null;
    api.generation = generation({ status: 'running', position: null, step: 10 });
    await waitFor(() => expect(screen.getByText('Step 10 of 25')).toBeTruthy(), nextPoll);
    expect(screen.queryByText(lost)).toBeNull();
  });

  it('stops, back to the words', async () => {
    await send();

    await fireEvent.press(await screen.findByRole('button', { name: 'Stop' }));

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(studio().flow.generation).toBeNull();
  });
});

describe('notifications while it paints', () => {
  const offer = { name: 'Notify me when it’s ready' };

  it('offers a notification, and says one is coming once allowed', async () => {
    setUpNotifications();
    await send();

    await fireEvent.press(await screen.findByRole('button', offer));

    await waitFor(() => expect(screen.getByText('You’ll get a notification when it’s ready.')).toBeTruthy());
    expect(screen.queryByRole('button', offer)).toBeNull();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(storedValue('preferences')).toMatchObject({ artworkNotifications: true });
  });

  it("isn't offered where notifications can't work, and the sketch stands in the middle", async () => {
    await send();
    expect(await screen.findByText('2 ahead of you')).toBeTruthy();

    expect(screen.queryByRole('button', offer)).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('side-by-side').props.style)).toMatchObject({
      justifyContent: 'center',
    });
  });
});

describe('the artwork made', () => {
  it('is saved, and opens from there', async () => {
    await send();

    await finish();

    expect(screen.getByRole('image', { name: 'The finished painting' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open it' }));
    expect(router.dismissTo).toHaveBeenCalledWith({
      pathname: '/artwork/[id]',
      params: { id: 'a1', from: 'painting' },
    });
  });

  it('is felt when it is ready', async () => {
    await send();
    api.generation = generation({ status: 'running', position: null, step: 13 });
    await waitFor(() => expect(announce).toHaveBeenCalledWith('Halfway there'), nextPoll);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    await finish();

    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([['success']]);
  });

  it('clears the new drawing, which is saved with it', async () => {
    await send();

    await finish();

    expect(studio().drawing.paths).toEqual([]);
  });

  it('stays on screen while it is fetched again', async () => {
    await send();
    await finish();

    let release = () => {};
    api.artworkHeld = new Promise((resolve) => (release = resolve));
    api.fetch.mockClear();
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await act(async () => jest.advanceTimersByTime(100));
    expect(api.fetch.mock.calls.map(([url]) => url)).toContain('https://api.test/api/v1/artworks/a1');

    expect(screen.getByText('Saved in My drawings')).toBeTruthy();
    release();
    focusManager.setFocused(undefined);
  });

  it("says when it can't be loaded, and tries again", async () => {
    await send();
    api.artworkFailure = new TypeError('Network request failed');
    api.artwork = couch;
    api.generation = generation({ status: 'succeeded', position: null, step: 25, artworkId: 'a1' });

    await waitFor(() => expect(screen.getByText('Can’t reach ArtifyMe')).toBeTruthy(), nextPoll);
    api.artworkFailure = null;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Saved in My drawings')).toBeTruthy();
  });

  it('says when it was deleted before it could be shown', async () => {
    await send();
    api.generation = generation({ status: 'succeeded', position: null, step: 25, artworkId: 'a1' });

    await waitFor(() => expect(screen.getByText('This drawing isn’t here')).toBeTruthy(), nextPoll);
  });

  it('keeps lines drawn while it was painting', async () => {
    await send();
    await act(async () => studio().drawing.draw(line('#0000FF')));

    await finish();

    expect(studio().drawing.paths).toEqual([line('#FF0000'), line('#0000FF')]);
  });
});

describe('leaving the redraw of an artwork', () => {
  let ask: jest.SpiedFunction<typeof Alert.alert>;

  beforeEach(async () => {
    ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    api.artwork = couch;
    studio = await renderInStudio(<GenerationScreen />, 'a1');
    await waitFor(() => expect(studio().drawing.paths).toEqual(couch.paths));
    await act(async () => studio().drawing.draw(line('#FF0000')));
    await act(async () => studio().generate('data:image/png;base64,AAAA'));
  });

  it('asks before discarding lines drawn while it was painted', async () => {
    await act(async () => studio().drawing.draw(line('#0000FF')));
    await finish();

    await fireEvent.press(screen.getByRole('button', { name: 'Open it' }));

    expect(router.dismissTo).not.toHaveBeenCalled();
    const [title, , buttons] = ask.mock.calls[0];
    expect(title).toBe('Discard your changes?');
    await act(async () => buttons!.find((button) => button.text === 'Discard')!.onPress!());
    expect(router.dismissTo).toHaveBeenCalled();
  });

  it('asks before discarding a drawing that failed to be painted', async () => {
    api.generation = generation({ status: 'failed', error: 'interrupted', position: null });
    await waitFor(() => expect(screen.getByText('It stopped partway')).toBeTruthy(), nextPoll);

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(ask).toHaveBeenCalled();
    expect(goBack).not.toHaveBeenCalled();
  });

  it('closes without asking when everything drawn is being painted', async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(goBack).toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('when the sketch may not have arrived', () => {
  const lost = () => new TypeError('Network request failed');

  it('leaves the painting of another device alone, and tries again as a new drawing', async () => {
    api.refuseStart = fakeResponse(409, { title: 'A generation is already in progress.' });
    await send();
    expect(await screen.findByText('Another one is being colored in')).toBeTruthy();

    api.active = generation({ id: 'g9', status: 'running' });
    await act(async () => queryClient.refetchQueries({ queryKey: generationKeys.active }));
    await act(async () => jest.advanceTimersByTime(1000));
    api.active = generation({ id: 'g9', status: 'succeeded', artworkId: 'a9' });
    await act(async () => jest.advanceTimersByTime(2000));
    await act(async () => jest.advanceTimersByTime(1000));
    await fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(api.started).toHaveLength(1));
    expect(api.started[0]).toMatchObject({ title: 'Comfy couch' });
    expect(api.started[0].artworkId).toBeUndefined();
  });

  it('follows a redraw that arrived though the answer was lost', async () => {
    api.artwork = couch;
    studio = await renderInStudio(<GenerationScreen />, 'a1');
    await waitFor(() => expect(studio().drawing.paths).toEqual(couch.paths));
    await act(async () => studio().drawing.draw(line('#FF0000')));
    api.refuseStart = lost();
    api.active = generation({ status: 'running', step: 3, artworkId: 'a1' });

    await act(async () => studio().generate('data:image/png;base64,AAAA'));

    expect(await screen.findByText('Step 3 of 25')).toBeTruthy();
    api.active = generation({ status: 'succeeded', step: 25, artworkId: 'a1' });
    await waitFor(() => expect(screen.getByText('Saved in My drawings')).toBeTruthy(), nextPoll);
    expect(studio().drawing.changed).toBe(false);
  });

  it('keeps a new drawing whose answer was lost, since the painting can be another one', async () => {
    api.artwork = couch;
    api.refuseStart = lost();
    studio = await renderInStudio(<GenerationScreen />);
    await act(async () => studio().drawing.draw(line('#FF0000')));
    api.active = generation({ status: 'running', step: 3 });

    await act(async () => studio().generate('data:image/png;base64,AAAA'));

    expect(await screen.findByText('Step 3 of 25')).toBeTruthy();
    api.active = generation({ status: 'succeeded', step: 25, artworkId: 'a1' });
    await waitFor(() => expect(screen.getByText('Saved in My drawings')).toBeTruthy(), nextPoll);
    expect(studio().drawing.paths).toEqual([line('#FF0000')]);
  });
});

describe('when something goes wrong', () => {
  it('explains a failure, and tries again with the same sketch and words', async () => {
    await send();
    api.generation = generation({ status: 'failed', error: 'interrupted', position: null });

    await waitFor(() => expect(screen.getByText('It stopped partway')).toBeTruthy(), nextPoll);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(api.started).toHaveLength(2));
    expect(api.started[1]).toEqual(api.started[0]);
  });

  it('offers a new version, or new words, when the safety filter held the image back', async () => {
    await send();
    api.generation = generation({ status: 'failed', error: 'filtered', position: null });

    await waitFor(() => expect(screen.getByText('The safety filter stopped this one')).toBeTruthy(), nextPoll);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Change the words' }));

    expect(router.dismissTo).toHaveBeenCalledWith('/studio/describe');
  });

  it('goes back to the canvas to edit the sketch', async () => {
    await send();
    api.generation = generation({ status: 'failed', error: 'generation_failed', position: null });

    await waitFor(() => expect(screen.getByText('Something went wrong')).toBeTruthy(), nextPoll);
    await fireEvent.press(screen.getByRole('button', { name: 'Redraw' }));

    expect(router.dismissAll).toHaveBeenCalled();
    expect(studio().drawing.paths).toEqual([line('#FF0000')]);
  });

  it("says when ArtifyMe can't be reached, keeping the sketch", async () => {
    api.refuseStart = new TypeError('Network request failed');

    await send();

    expect(await screen.findByText('Can’t reach ArtifyMe')).toBeTruthy();
    expect(studio().drawing.paths).toEqual([line('#FF0000')]);
  });

  it('asks to sign in again when the session has ended, then sends the sketch', async () => {
    api.refuseStart = fakeResponse(401);

    await send();

    expect(await screen.findByText('Please sign in again')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(router.push).toHaveBeenCalledWith('/login');

    await act(async () => session.save(fakeTokens('session-2')));

    expect(screen.getByText('You’re signed in again')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(api.started).toHaveLength(1));
    expect(api.started[0]).toMatchObject({ title: 'Comfy couch', paths: [line('#FF0000')] });
  });
});
