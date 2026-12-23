import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { AccessibilityInfo, Dimensions, ScrollView } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import WelcomeScreen from '@/app/welcome';
import { PreferencesProvider, usePreferences } from '@/lib/preferences';

jest.mock('expo-router', () => require('@/test-utils/router').expoRouter);

let welcomed: () => boolean;

beforeEach(() => {
  // The pictures animate on timers
  jest.useFakeTimers();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function renderWelcome() {
  let current: boolean;
  function PreferencesHandle() {
    current = usePreferences().welcomed;
    return null;
  }

  await render(
    <PreferencesProvider>
      <WelcomeScreen />
      <PreferencesHandle />
    </PreferencesProvider>,
  );
  await act(async () => {});
  welcomed = () => current;
}

async function swipeTo(page: number) {
  await fireEvent.scroll(screen.getByTestId('welcome-pages'), {
    nativeEvent: { contentOffset: { x: page * Dimensions.get('window').width, y: 0 } },
  });
}

describe('the welcome', () => {
  it('goes through its pages, then starts drawing', async () => {
    await renderWelcome();

    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo');

    for (const page of [1, 2]) {
      await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
      expect(scrollTo).toHaveBeenLastCalledWith({ x: page * Dimensions.get('window').width, animated: true });
      await swipeTo(page);
    }
    expect(router.replace).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Start drawing' }));

    expect(router.replace).toHaveBeenCalledWith('/studio');
    expect(welcomed()).toBe(true);
  });

  it('follows the pages as they are swiped', async () => {
    await renderWelcome();

    await swipeTo(2);
    expect(screen.getByRole('button', { name: 'Start drawing' })).toBeTruthy();

    await swipeTo(1);
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();
  });

  it('can be skipped, and is not shown again', async () => {
    await renderWelcome();
    expect(welcomed()).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));

    expect(router.back).toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    expect(welcomed()).toBe(true);
  });

  it('types the example words once their page shows, which screen readers hear whole', async () => {
    await renderWelcome();
    expect(screen.queryByText('Sunflowers in a blue vase')).toBeNull();
    expect(screen.getByLabelText('The sketch, and the words typed for it: Sunflowers in a blue vase')).toBeTruthy();

    await swipeTo(1);
    await act(async () => jest.advanceTimersByTime(1500));
    expect(screen.queryByText('Sunflowers in a blue vase')).toBeNull();
    await act(async () => jest.advanceTimersByTime(1500));

    expect(screen.getByText('Sunflowers in a blue vase', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows the example words already typed when the phone asks for less motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    await renderWelcome();

    expect(screen.getByText('Sunflowers in a blue vase', { includeHiddenElements: true })).toBeTruthy();
  });

  it('tells screen readers which page each title is on', async () => {
    await renderWelcome();

    expect(screen.getByRole('header', { name: 'Draw anything. Page 1 of 3' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Say what it is. Page 2 of 3' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Watch it get colored in. Page 3 of 3' })).toBeTruthy();
  });
});
