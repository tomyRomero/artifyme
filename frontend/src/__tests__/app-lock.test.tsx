import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Alert, AppState, Text, type AppStateStatus } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import { router, Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import RootLayout, { unstable_settings } from '@/app/_layout';
import StudioLayout, { unstable_settings as studioSettings } from '@/app/studio/_layout';
import CanvasScreen from '@/app/studio';
import { RELOCK_AFTER_MS } from '@/lib/biometrics';
import { session } from '@/lib/session';
import { fakeTokens, setUpNotifications, store } from '@/test-utils';
import { couch, drag, fakeStudioApi, layOutCanvas } from '@/test-utils/studio';

jest.mock('expo-font', () => ({ ...jest.requireActual<object>('expo-font'), useFonts: () => [true, null] }));

const auth = jest.mocked(LocalAuthentication);

const page = (text: string) =>
  function Page() {
    return <Text>{text}</Text>;
  };

const OTHERS = ['about', 'palette', 'devices', 'contact', 'login', 'signup', 'password', 'delete-account'];

async function launch(initialUrl: string) {
  await renderRouter(
    {
      _layout: { default: RootLayout, unstable_settings },
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/index': page('Gallery'),
      'artwork/[id]/index': page('A private artwork'),
      'artwork/[id]/made': page('How it was made'),
      'studio/_layout': { default: StudioLayout, unstable_settings: studioSettings },
      'studio/index': CanvasScreen,
      welcome: page('Welcome'),
      ...Object.fromEntries(OTHERS.map((name) => [name, page(name)])),
    },
    { initialUrl },
  );
}

function keptFromTalkBack(text: string): boolean {
  let node = screen.getByText(text, { includeHiddenElements: true }).parent;
  while (node && node.props.importantForAccessibility !== 'no-hide-descendants') {
    node = node.parent;
  }
  return node !== null;
}

beforeEach(async () => {
  auth.hasHardwareAsync.mockResolvedValue(true);
  auth.isEnrolledAsync.mockResolvedValue(true);
  auth.getEnrolledLevelAsync.mockResolvedValue(LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG);
  auth.supportedAuthenticationTypesAsync.mockResolvedValue([LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION]);
  auth.authenticateAsync.mockResolvedValue({ success: false, error: 'user_cancel' });
  store('installed', 'yes');
  await session.save(fakeTokens());
});

describe('with the app lock on', () => {
  beforeEach(() => store('preferences', { appLock: true, welcomed: true }));

  it('draws nothing but the lock until it is opened, then the screen a link asked for', async () => {
    await launch('/artwork/a1');

    expect(await screen.findByRole('header', { name: 'ArtifyMe is locked' })).toBeTruthy();
    expect(screen.queryByText('A private artwork', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText('Gallery', { includeHiddenElements: true })).toBeNull();

    auth.authenticateAsync.mockResolvedValue({ success: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('A private artwork')).toBeTruthy();
    expect(screen.queryByText('ArtifyMe is locked')).toBeNull();
  });

  it('keeps the notification that opened the app for after it', async () => {
    setUpNotifications({ allowed: true });
    jest.mocked(Notifications.getLastNotificationResponse).mockReturnValueOnce({
      notification: { request: { content: { data: { url: '/artwork/a1' } } } },
    } as unknown as Notifications.NotificationResponse);
    await launch('/');

    await screen.findByRole('header', { name: 'ArtifyMe is locked' });
    expect(screen.queryByText('A private artwork', { includeHiddenElements: true })).toBeNull();

    auth.authenticateAsync.mockResolvedValue({ success: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('A private artwork')).toBeTruthy();
  });

  describe('once it is open', () => {
    let change: (state: AppStateStatus) => Promise<void>;

    beforeEach(async () => {
      const listen = jest.spyOn(AppState, 'addEventListener');
      auth.authenticateAsync.mockResolvedValue({ success: true });
      await launch('/artwork/a1');
      await screen.findByText('A private artwork');
      auth.authenticateAsync.mockResolvedValue({ success: false, error: 'user_cancel' });
      const listeners = listen.mock.calls.filter(([event]) => event === 'change').map(([, listener]) => listener);
      change = (state) => act(async () => listeners.forEach((listener) => listener(state)));
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('covers the app in the app switcher, and uncovers it after a short time away', async () => {
      await change('inactive');
      expect(screen.getByTestId('cover')).toBeTruthy();

      await change('background');
      jest.setSystemTime(Date.now() + RELOCK_AFTER_MS - 1000);
      await change('active');

      expect(screen.queryByTestId('cover')).toBeNull();
      expect(screen.queryByTestId('lock-screen')).toBeNull();
    });

    it('shows nothing of a redraw that was open after signing out from the lock', async () => {
      process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
      const api = fakeStudioApi();
      api.artwork = couch;
      global.fetch = api.fetch as unknown as typeof fetch;
      const alert = jest.spyOn(Alert, 'alert');
      await act(async () => router.push('/studio?artwork=a1'));
      await screen.findByTestId('artboard-space');
      await layOutCanvas();
      await drag([5, 5], [50, 5]);
      await change('background');
      jest.setSystemTime(Date.now() + RELOCK_AFTER_MS);
      await change('active');

      await fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
      const answers = alert.mock.calls.at(-1)![2]!;
      await act(async () => answers.find(({ text }) => text === 'Sign out')!.onPress!());

      expect(await screen.findByText('Gallery')).toBeTruthy();
      expect(screen.queryByTestId('artboard-space', { includeHiddenElements: true })).toBeNull();
      expect(screen.queryByText('A private artwork', { includeHiddenElements: true })).toBeNull();
    });

    it('locks again after a while away, over the screen that was open', async () => {
      await change('background');
      jest.setSystemTime(Date.now() + RELOCK_AFTER_MS);
      await change('active');

      expect(await screen.findByTestId('lock-screen')).toBeTruthy();
      expect(screen.getByText('A private artwork', { includeHiddenElements: true })).toBeTruthy();
      expect(keptFromTalkBack('A private artwork')).toBe(true);

      auth.authenticateAsync.mockResolvedValue({ success: true });
      await fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));

      await waitFor(() => expect(screen.queryByTestId('lock-screen')).toBeNull());
      expect(screen.getByText('A private artwork')).toBeTruthy();
      expect(keptFromTalkBack('A private artwork')).toBe(false);
    });
  });

  it('opens the gallery, signed out, after signing out from the lock', async () => {
    await launch('/');
    await screen.findByRole('header', { name: 'ArtifyMe is locked' });

    await act(async () => session.signOut());

    expect(await screen.findByText('Gallery')).toBeTruthy();
  });
});

it('opens straight away with the lock off, on the welcome the first time', async () => {
  store('preferences', { appLock: false });

  await launch('/');

  expect(await screen.findByText('Welcome')).toBeTruthy();
});

describe('a link to an artwork', () => {
  beforeEach(() => store('preferences', { welcomed: true }));

  it('opens it', async () => {
    await launch('/artwork/a1');

    expect(await screen.findByText('A private artwork')).toBeTruthy();
  });

  it('opens the gallery instead when signed out', async () => {
    await session.signOut();

    await launch('/artwork/a1');

    expect(await screen.findByText('Gallery')).toBeTruthy();
    expect(screen.queryByText('A private artwork', { includeHiddenElements: true })).toBeNull();
  });

  it('closes when the session ends', async () => {
    await launch('/artwork/a1');
    await screen.findByText('A private artwork');

    await act(async () => session.signOut());

    expect(await screen.findByText('Gallery')).toBeTruthy();
    expect(screen.queryByText('A private artwork')).toBeNull();
  });
});
