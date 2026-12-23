import { describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { PreferencesProvider } from '@/lib/preferences';
import { testQueryClient } from '@/test-utils';
import { Pair } from '../Pair';

// The long-press menu is only drawn on the new architecture, which Jest doesn't report
jest.mock('expo-router/build/link/preview/native', () => {
  const runtime = globalThis as { RN$Bridgeless?: boolean };
  runtime.RN$Bridgeless = true;
  const native = jest.requireActual('expo-router/build/link/preview/native');
  delete runtime.RN$Bridgeless;
  return native;
});

const WIDTH = 360;

function Row() {
  return (
    <QueryClientProvider client={testQueryClient()}>
      <PreferencesProvider>
        <View testID="row">
          {['Couch', 'Harbour'].map((title) => (
            <Pair
              key={title}
              width={WIDTH}
              flipped={false}
              onSaved={() => {}}
              artwork={{
                id: title,
                title,
                description: null,
                creationDateTime: '2026-09-30T12:00:00Z',
                imageUrl: null,
                sketchImageUrl: null,
              }}
            />
          ))}
        </View>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}

describe('Pair', () => {
  it('takes one place in its row, with the long-press menu inside it', async () => {
    await renderRouter({ index: Row, 'artwork/[id]/index': () => null });
    const places = screen.getByTestId('row').children;
    expect(places).toHaveLength(2);
    for (const place of places) {
      expect(place).toHaveStyle({ width: WIDTH });
    }
  });
});
