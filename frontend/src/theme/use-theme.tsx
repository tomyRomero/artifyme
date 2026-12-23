import { createContext, use, type ReactNode } from 'react';
import { usePreferences } from '@/lib/preferences';
import { deepWalls, palettes, type Palette, type Scheme, type Wall } from './colors';

export interface Theme {
  scheme: Scheme;
  colors: Palette;
  // The color of the clock and the battery above the wall
  statusBar: Scheme;
}

const WallContext = createContext<Wall>('me');

export function WallProvider({ wall, children }: { wall: Wall; children: ReactNode }) {
  return <WallContext value={wall}>{children}</WallContext>;
}

// Colors for the wall the component is on, or for the one asked for
export function useTheme(wall?: Wall): Theme {
  const current = use(WallContext);
  const shown = wall ?? current;
  const scheme = usePreferences().theme;
  return {
    scheme,
    colors: palettes[shown][scheme],
    statusBar: scheme === 'dark' || deepWalls.has(shown) ? 'light' : 'dark',
  };
}
