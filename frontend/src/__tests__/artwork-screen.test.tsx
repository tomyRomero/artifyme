import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React, { type ReactElement } from 'react';
import { Alert } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import ArtworkScreen from '@/app/artwork/[id]/index';
import MadeScreen from '@/app/artwork/[id]/made';
import type { ArtworkDetails } from '@/api/types';
import { PreferencesProvider } from '@/lib/preferences';
import { session } from '@/lib/session';
import { fakeResponse, fakeTokens, setWindow, testQueryClient } from '@/test-utils';
import { couch, styles } from '@/test-utils/studio';

jest.mock('expo-router', () => ({
  ...require('@/test-utils/router').expoRouter,
  useLocalSearchParams: () => ({ id: 'a1' }),
}));

jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }));

const fetchMock = jest.fn<(url: string, init: RequestInit) => Promise<Response>>();
const alertMock = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

let stored: ArtworkDetails | null = null;
let offline = false;
const deleted: string[] = [];

beforeAll(() => {
  process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
  global.fetch = fetchMock as unknown as typeof fetch;
});

beforeEach(async () => {
  jest.clearAllMocks();
  await setWindow(402, 874);
  stored = { ...couch, creationDateTime: '2026-03-12T12:00:00Z' };
  offline = false;
  deleted.length = 0;
  await session.save(fakeTokens());
  fetchMock.mockImplementation(async (url, init) => {
    if (offline) {
      throw new TypeError('Network request failed');
    }
    const { pathname } = new URL(url);
    if (pathname === '/api/v1/styles') {
      return fakeResponse(200, styles);
    }
    const id = pathname.match(/^\/api\/v1\/artworks\/(.+)$/)?.[1];
    if (id && init.method === 'DELETE') {
      deleted.push(id);
      return fakeResponse(204);
    }
    if (id) {
      return stored ? fakeResponse(200, stored) : fakeResponse(404);
    }
    throw new Error(`Unexpected ${pathname}`);
  });
});

async function renderScreen(element: ReactElement) {
  await render(
    <QueryClientProvider client={testQueryClient()}>
      <PreferencesProvider>{element}</PreferencesProvider>
    </QueryClientProvider>,
  );
}

const renderArtwork = () => renderScreen(<ArtworkScreen />);

async function openMenu() {
  await fireEvent.press(await screen.findByRole('button', { name: 'More' }));
}

describe('an artwork', () => {
  it('shows the painting over its sketch, with its words', async () => {
    await renderArtwork();

    expect(await screen.findByRole('header', { name: 'Couch' })).toBeTruthy();
    expect(screen.getByText('a comfy couch')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bring the sketch to the front' })).toBeTruthy();
  });

  it('cuts its words short, but not at a large text size', async () => {
    await renderArtwork();
    const words = await screen.findByText('a comfy couch');
    expect(words.props.numberOfLines).toBe(2);

    await setWindow(402, 874, 2);

    expect(screen.getByText('a comfy couch').props.numberOfLines).toBeUndefined();
  });

  it('brings the sketch to the front, and back', async () => {
    await renderArtwork();
    await screen.findByRole('header', { name: 'Couch' });

    await fireEvent.press(screen.getByRole('button', { name: 'Bring the sketch to the front' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Bring the painting to the front' }));

    expect(screen.getByRole('button', { name: 'Bring the sketch to the front' })).toBeTruthy();
  });

  it('shares the painting', async () => {
    await renderArtwork();

    await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));

    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledWith('cache/image.webp'));
  });

  it('shows that it is fetching the painting to share', async () => {
    let close = () => {};
    jest.mocked(Sharing.shareAsync).mockReturnValueOnce(new Promise((resolve) => (close = resolve)));
    await renderArtwork();

    await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));
    expect(screen.getByRole('button', { name: 'Share' })).toBeBusy();

    await act(async () => close());
    expect(screen.getByRole('button', { name: 'Share' })).not.toBeBusy();
  });

  it('says once it has been saved to Photos', async () => {
    await renderArtwork();

    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'Save to Photos' }));

    expect(await screen.findByText('Saved to Photos')).toBeTruthy();
    expect(MediaLibrary.Asset.create).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Save to Photos' })).toBeNull();
  });

  it('opens the studio to redraw it', async () => {
    await renderArtwork();

    await fireEvent.press(await screen.findByRole('button', { name: 'Redraw' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/studio', params: { artwork: 'a1' } });
  });

  it('closes once deleted, after asking', async () => {
    await renderArtwork();

    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(alertMock).toHaveBeenCalledWith('Delete "Couch"?', expect.any(String), expect.any(Array));
    expect(deleted).toEqual([]);
    const buttons = alertMock.mock.calls.at(-1)![2]!;
    await act(async () => buttons.find((button) => button.text === 'Delete')!.onPress!());

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(deleted).toEqual(['a1']);
  });
});

describe('how it was made', () => {
  const making = {
    outlineImageUrl: 'https://account.r2.cloudflarestorage.com/artifyme/users/1/outline.webp?X-Amz-Signature=o',
    prompt: 'a comfy couch, watercolor painting, soft washes',
    model: 'Stable Diffusion 1.5 with ControlNet Scribble',
    device: 'mps',
    seed: 1234,
    steps: 20,
    startedAt: '2026-03-12T12:00:00Z',
    finishedAt: '2026-03-12T12:06:51Z',
  };

  it('opens from the menu', async () => {
    stored = { ...couch, howItWasMade: making };
    await renderArtwork();

    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'How it was made' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/artwork/[id]/made', params: { id: 'a1' } });
  });

  it("isn't in the menu for an artwork made before it was recorded", async () => {
    await renderArtwork();

    await openMenu();

    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'How it was made' })).toBeNull();
  });

  it('shows each picture, what the style added to the words, and the details', async () => {
    stored = { ...couch, style: 'watercolor', howItWasMade: making };
    await renderScreen(<MadeScreen />);

    expect(await screen.findByRole('image', { name: 'The outline' })).toBeTruthy();
    expect(screen.getByText(', watercolor painting, soft washes')).toBeTruthy();
    expect(await screen.findByLabelText('Style: Watercolor')).toBeTruthy();
    expect(screen.getByLabelText('Painted in: 6 min 51 s')).toBeTruthy();
    expect(screen.getByLabelText('Ran on: Apple GPU')).toBeTruthy();
  });

  it('shows the whole prompt when the words have been changed since', async () => {
    stored = { ...couch, description: 'a green couch', howItWasMade: making };
    await renderScreen(<MadeScreen />);

    expect(await screen.findByText(making.prompt)).toBeTruthy();
    expect(screen.queryByText('plus the style')).toBeNull();
  });
});

describe('an artwork that is not there', () => {
  it('says it was deleted or never existed', async () => {
    stored = null;

    await renderArtwork();

    expect(await screen.findByText('This drawing isn’t here')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to My drawings' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/');
  });

  it("says when it can't be reached, and tries again", async () => {
    offline = true;
    await renderArtwork();
    expect(await screen.findByText('Can’t reach ArtifyMe')).toBeTruthy();

    offline = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('header', { name: 'Couch' })).toBeTruthy();
  });
});
