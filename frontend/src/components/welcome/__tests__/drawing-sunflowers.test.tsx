import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';
import { act, render, screen } from '@testing-library/react-native';
import { DrawingSunflowers } from '@/components/welcome/DrawingSunflowers';
import { PreferencesProvider } from '@/lib/preferences';
import { SUNFLOWERS } from '@/lib/samples';

const SAMPLE_COLORS = [...new Set(SUNFLOWERS.map((stroke) => stroke.color))];
const FIRST = SUNFLOWERS[0].color;
const LAST = SUNFLOWERS.at(-1)!.color;

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function renderSunflowers(active: boolean) {
  await render(
    <PreferencesProvider>
      <DrawingSunflowers active={active} width={270} />
    </PreferencesProvider>,
  );
  await act(async () => {});
}

// The colors of the crayons that show
const drawing = () =>
  SAMPLE_COLORS.filter(
    (color) => getAnimatedStyle(screen.getByTestId(`crayon-${color}`, { includeHiddenElements: true })).opacity === 1,
  );

describe('DrawingSunflowers', () => {
  it('draws itself a line at a time, each with its own crayon, while its page shows', async () => {
    await renderSunflowers(true);
    expect(screen.getByRole('image', { name: 'Sunflowers in a vase, drawn line by line' })).toBeTruthy();

    await act(async () => jest.advanceTimersByTime(200));
    expect(drawing()).toEqual([FIRST]);

    await act(async () => jest.advanceTimersByTime(7000));
    expect(drawing()).toEqual([LAST]);
  });

  it('is simply there off its page', async () => {
    await renderSunflowers(false);
    await act(async () => jest.advanceTimersByTime(100));

    expect(drawing()).toEqual([LAST]);
  });

  it('holds still, drawn, when the phone asks for less motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    await renderSunflowers(true);
    await act(async () => jest.advanceTimersByTime(100));

    expect(drawing()).toEqual([LAST]);
  });
});
