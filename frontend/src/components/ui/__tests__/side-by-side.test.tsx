import { afterEach, describe, expect, it, jest } from '@jest/globals';
import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { setWindow } from '@/test-utils';
import { SideBySide } from '../SideBySide';

const mounted = jest.fn();

function Words() {
  useEffect(() => {
    mounted();
  }, []);
  return <Text>Words</Text>;
}

const renderPicture = () =>
  render(
    <SideBySide picture={<Text>Picture</Text>}>
      <Words />
    </SideBySide>,
  );

const placeOfPicture = () => StyleSheet.flatten(screen.getByText('Picture').parent!.props.style);

afterEach(async () => {
  jest.clearAllMocks();
  await setWindow(750, 1334);
});

describe('a picture and its words', () => {
  it.each([
    ['a phone', 402, 874],
    ['a phone on its side', 874, 402],
    ['an upright iPad', 820, 1180],
    ['half of an iPad', 590, 820],
  ])('are one above the other on %s', async (_, width, height) => {
    await setWindow(width, height);
    await renderPicture();

    expect(placeOfPicture()).not.toMatchObject({ position: 'absolute' });
  });

  it.each([
    ['an iPad on its side', 1180, 820],
    ['a small browser window', 1024, 768],
    ['a wide browser window', 1440, 900],
  ])('are next to each other on %s', async (_, width, height) => {
    await setWindow(width, height);
    await renderPicture();

    expect(placeOfPicture()).toMatchObject({ position: 'absolute', left: 0, width: '50%' });
    expect(StyleSheet.flatten(screen.getByTestId('side-by-side').props.style)).toMatchObject({ paddingLeft: '50%' });
  });

  it('keeps the words as they are when the iPad is turned', async () => {
    await setWindow(820, 1180);
    await renderPicture();
    await setWindow(1180, 820);

    expect(placeOfPicture()).toMatchObject({ position: 'absolute' });
    expect(mounted).toHaveBeenCalledTimes(1);
  });
});
