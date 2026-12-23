import { afterEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PreferencesProvider } from '@/lib/preferences';
import { SearchField } from '../SearchField';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('SearchField', () => {
  const ring = () => {
    let node = screen.getByLabelText('Search').parent;
    while (node && !StyleSheet.flatten(node.props.style)?.borderColor) {
      node = node.parent;
    }
    return StyleSheet.flatten(node?.props.style)?.borderColor;
  };

  it('shows a ring in a browser while it is typed in', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(
      <PreferencesProvider>
        <SearchField value="" onChangeText={() => {}} accessibilityLabel="Search" placeholder="Search" />
      </PreferencesProvider>,
    );
    expect(ring()).toBe('transparent');

    await fireEvent(screen.getByLabelText('Search'), 'focus');
    expect(ring()).not.toBe('transparent');

    await fireEvent(screen.getByLabelText('Search'), 'blur');
    expect(ring()).toBe('transparent');
  });
});
