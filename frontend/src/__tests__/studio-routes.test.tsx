import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react-native';
import StudioLayout from '@/app/studio/_layout';
import CanvasScreen from '@/app/studio';
import DescribeScreen from '@/app/studio/describe';
import GenerationScreen from '@/app/studio/generation';
import { generationKeys } from '@/hooks/use-generation-flow';
import { BrushProvider } from '@/lib/brush';
import { DrawingProvider } from '@/lib/drawing';
import { PreferencesProvider } from '@/lib/preferences';
import { session } from '@/lib/session';
import { fakeTokens, testQueryClient } from '@/test-utils';
import { couch, fakeStudioApi, generation } from '@/test-utils/studio';

// The studio's screens with the real router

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
      'studio/_layout': StudioLayout,
      'studio/index': CanvasScreen,
      'studio/describe': DescribeScreen,
      'studio/generation': GenerationScreen,
    },
    { initialUrl },
  );
  await app;
  return { path: () => app.getPathnameWithParams() };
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
    expect(path()).toBe('/studio/generation');
  });

  it('opens in the studio beneath the colors, not in a second studio', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const respond = api.fetch.getMockImplementation()!;
    api.fetch.mockImplementation(async (url, init) => {
      if (url.endsWith('/active')) {
        await held;
      }
      return respond(url, init);
    });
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
