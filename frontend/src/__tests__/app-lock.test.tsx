import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Text } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { act, fireEvent } from '@testing-library/react-native';
import RootLayout, { unstable_settings } from '@/app/_layout';
import { session } from '@/lib/session';
import { fakeTokens, setUpNotifications, store } from '@/test-utils';

jest.mock('expo-font', () => ({ ...jest.requireActual<object>('expo-font'), useFonts: () => [true, null] }));

const auth = jest.mocked(LocalAuthentication);

const page = (text: string) =>
  function Page() {
    return <Text>{text}</Text>;
  };

const OTHERS = ['about', 'studio', 'palette', 'devices', 'contact', 'login', 'signup', 'password', 'delete-account'];

async function launch(initialUrl: string) {
  await renderRouter(
    {
      _layout: { default: RootLayout, unstable_settings },
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/index': page('Gallery'),
      'artwork/[id]/index': page('A private artwork'),
      'artwork/[id]/made': page('How it was made'),
      welcome: page('Welcome'),
      ...Object.fromEntries(OTHERS.map((name) => [name, page(name)])),
    },
    { initialUrl },
  );
}

beforeEach(async () => {
  auth.hasHardwareAsync.mockResolvedValue(true);
  auth.isEnrolledAsync.mockResolvedValue(true);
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
