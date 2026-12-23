import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Alert, Appearance, Platform } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import ProfileScreen from '@/app/(tabs)/profile';
import ArtworkScreen from '@/app/artwork/[id]/index';
import type { ArtworkSummary } from '@/api/types';
import { Pair } from '@/components/artwork/Pair';
import { useReduceMotion, useScreenReader } from '@/hooks/use-accessibility';
import { showAlert } from '@/lib/alerts';
import { deviceModel, getInstallId } from '@/lib/device';
import { notificationSupport } from '@/lib/notifications';
import * as webImages from '@/lib/images.web';
import { DrawingProvider } from '@/lib/drawing';
import { PreferencesProvider } from '@/lib/preferences';
import * as secureStore from '@/lib/secure-store.web';
import { session, useSession } from '@/lib/session';
import * as textFiles from '@/lib/text-files.web';
import { fakeResponse, fakeTokens, setUpNotifications, testQueryClient } from '@/test-utils';
import { couch, styles } from '@/test-utils/studio';

jest.mock('expo-router', () => ({
  ...require('@/test-utils/router').expoRouter,
  useLocalSearchParams: () => ({ id: 'a1' }),
}));

jest.mock('@/lib/secure-store', () => jest.requireActual('@/lib/secure-store.web'));
jest.mock('@/lib/text-files', () => jest.requireActual('@/lib/text-files.web'));
jest.mock('@/lib/images', () => jest.requireActual('@/lib/images.web'));
// Has no web version, and fails as soon as it's loaded
jest.mock('expo-media-library', () => {
  throw new TypeError('Class extends value undefined is not a constructor or null');
});

function fakeStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const tab = fakeStorage();
const browser = fakeStorage();
const confirm = jest.fn<(text: string) => boolean>();
const alert = jest.fn<(text: string) => void>();

beforeEach(() => {
  tab.items.clear();
  browser.items.clear();
  jest.replaceProperty(Platform, 'OS', 'web');
  Object.defineProperty(globalThis, 'sessionStorage', { value: tab, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: browser, configurable: true });
  Object.assign(window, { confirm, alert });
  process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

async function renderSignedIn(screenElement: React.ReactElement) {
  await session.save(fakeTokens());
  global.fetch = (async (url: string) => {
    const { pathname } = new URL(url);
    if (pathname === '/api/v1/styles') {
      return fakeResponse(200, styles);
    }
    if (pathname === '/api/v1/users/me') {
      return fakeResponse(200, { userId: 1, email: 'ada@example.com', firstName: 'Ada', lastName: 'Lovelace' });
    }
    return fakeResponse(200, couch);
  }) as typeof fetch;
  await render(
    <QueryClientProvider client={testQueryClient()}>
      <PreferencesProvider>
        <DrawingProvider>{screenElement}</DrawingProvider>
      </PreferencesProvider>
    </QueryClientProvider>,
  );
}

const { renderToString } = jest.requireActual<{ renderToString: (element: React.ReactElement) => string }>(
  'react-dom/server',
);

describe('in a browser', () => {
  it('keeps the tokens for the tab only', async () => {
    await secureStore.setItemAsync('artifyme.refreshToken', 'secret');

    expect(await secureStore.getItemAsync('artifyme.refreshToken')).toBe('secret');
    expect(tab.items.size).toBe(1);
    expect(browser.items.size).toBe(0);

    await secureStore.deleteItemAsync('artifyme.refreshToken');
    expect(await secureStore.getItemAsync('artifyme.refreshToken')).toBeNull();
  });

  it('keeps the draft and the preferences for the next visit', async () => {
    textFiles.writeText('preferences', '{"grid":true}');

    expect(await textFiles.readText('preferences')).toBe('{"grid":true}');
    expect(browser.items.size).toBe(1);

    textFiles.writeText('preferences', null);
    expect(await textFiles.readText('preferences')).toBeNull();
  });

  it('renders its pages at export, with no browser to ask', () => {
    function Page() {
      return `${useSession().status}, reduce motion ${useReduceMotion()}, screen reader ${useScreenReader()}`;
    }

    expect(renderToString(<Page />)).toMatch(/, reduce motion false, screen reader false$/);
  });

  it('asks in a browser dialog', () => {
    const discard = jest.fn();
    const keep = jest.fn();
    const ask = () =>
      showAlert('Discard your changes?', 'The artwork keeps the drawing and the words it has.', [
        { text: 'Keep editing', style: 'cancel', onPress: keep },
        { text: 'Discard', style: 'destructive', onPress: discard },
      ]);
    const nativeAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    confirm.mockReturnValue(false);
    ask();
    expect(confirm).toHaveBeenCalledWith(
      'Discard your changes?\n\nThe artwork keeps the drawing and the words it has.',
    );
    expect(keep).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    ask();
    expect(discard).toHaveBeenCalledTimes(1);
    expect(nativeAlert).not.toHaveBeenCalled();
  });

  it('only tells when there is nothing to choose', () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    showAlert('Couldn’t sign out', 'Try again.');

    expect(alert).toHaveBeenCalledWith('Couldn’t sign out\n\nTry again.');
    expect(confirm).not.toHaveBeenCalled();
  });

  it('is named as a browser in the devices list', () => {
    expect(deviceModel()).toBe('Web browser');
  });

  it('has an install id for each tab, so a sign-in in one leaves the others signed in', async () => {
    const id = await getInstallId();

    expect([...tab.items.values()]).toEqual([id]);
    expect(browser.items.size).toBe(0);
  });

  it('signs in as web, not as a phone', () => {
    jest.isolateModules(() => {
      // Read once, when the module loads
      jest.replaceProperty(jest.requireActual<typeof import('react-native')>('react-native').Platform, 'OS', 'web');

      expect(jest.requireActual<typeof import('@/lib/device')>('@/lib/device').platform).toBe('web');
    });
  });

  it('never offers notifications', async () => {
    setUpNotifications();

    expect(await notificationSupport()).toEqual({ available: false, reason: 'not-set-up' });
  });

  it("leaves out the settings a browser can't use", async () => {
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {
      throw new TypeError('react-native-web has no setColorScheme');
    });
    await renderSignedIn(<ProfileScreen />);

    expect(await screen.findByText('ada@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dark' })).toBeTruthy();
    expect(screen.queryByText('Haptics')).toBeNull();
    expect(screen.queryByText(/^Lock with/)).toBeNull();
    expect(screen.queryByText('Notifications')).toBeNull();
    expect(setColorScheme).not.toHaveBeenCalled();
  });

  it('has the menu of a drawing on the right mouse button', async () => {
    Object.assign(globalThis, { document: { addEventListener: jest.fn(), removeEventListener: jest.fn() } });
    await renderSignedIn(
      <Pair
        artwork={{ ...couch, imageUrl: null } as unknown as ArtworkSummary}
        width={362}
        flipped={false}
        onSaved={jest.fn()}
      />,
    );
    const preventDefault = jest.fn();

    await fireEvent(screen.getByRole('button'), 'contextMenu', { preventDefault, clientX: 40, clientY: 90 });

    expect(preventDefault).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save the painting' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Redraw' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/studio', params: { artwork: couch.id } });
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('saves the painting where there is no share sheet', async () => {
    await renderSignedIn(<ArtworkScreen />);

    expect(await screen.findByRole('button', { name: 'Redraw' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  });

  it('shares and saves the full image', async () => {
    jest.useFakeTimers();
    global.fetch = (async () => ({ ok: true, blob: async () => ({ type: 'image/webp' }) })) as unknown as typeof fetch;
    const share = jest.fn(async (_: { files: File[] }) => {});
    Object.assign(navigator, { share });
    const link = { click: jest.fn(), href: '', download: '' };
    class NamedFile {
      constructor(
        readonly parts: unknown[],
        readonly name: string,
      ) {}
    }
    Object.assign(globalThis, { document: { createElement: () => link }, File: NamedFile });
    const revokeObjectURL = jest.fn();
    Object.assign(URL, { createObjectURL: () => 'blob:1', revokeObjectURL });

    await webImages.shareImage('https://images.test/a.webp?signature=s');
    expect(share.mock.calls[0][0].files[0].name).toBe('a.webp');

    expect(await webImages.saveImage('https://images.test/a.webp?signature=s')).toBe(true);
    expect(link).toMatchObject({ href: 'blob:1', download: 'a.webp' });
    expect(link.click).toHaveBeenCalled();

    expect(revokeObjectURL).not.toHaveBeenCalled();
    jest.runOnlyPendingTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
});
