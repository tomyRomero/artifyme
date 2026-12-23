export interface Swatch {
  name: string;
  color: string;
}

export const swatches: readonly Swatch[] = [
  { name: 'Charcoal', color: '#171A21' },
  { name: 'Slate blue', color: '#7A93AC' },
  { name: 'Steel blue', color: '#33658A' },
  { name: 'Light blue', color: '#6874E7' },
  { name: 'Blue', color: '#0000FF' },
  { name: 'Violet', color: '#9400D3' },

  { name: 'Crimson', color: '#B8304F' },
  { name: 'Red', color: '#FF0000' },
  { name: 'Tomato', color: '#FA3741' },
  { name: 'Pink', color: '#DFAEB4' },
  { name: 'Tangerine', color: '#F26419' },
  { name: 'Orange', color: '#FF7F00' },

  { name: 'Sunflower', color: '#F6AE2D' },
  { name: 'Yellow', color: '#FFFF00' },
  { name: 'Green', color: '#00FF00' },
  { name: 'Olive', color: '#758E4F' },
  { name: 'Brown', color: '#8B4513' },
  { name: 'White', color: '#FFFFFF' },
];

export const DEFAULT_COLOR = swatches[0].color;

export function colorName(color: string): string {
  return swatches.find((swatch) => swatch.color.toLowerCase() === color.toLowerCase())?.name ?? color;
}

const TRAY = ['#171A21', '#33658A', '#6874E7', '#B8304F', '#F26419', '#F6AE2D', '#758E4F', '#8B4513'];

// The eight kept at hand. A color from the box takes the last place.
export function trayColors(color: string): string[] {
  return TRAY.includes(color) ? TRAY : [...TRAY.slice(0, -1), color];
}

// Too close to what is behind it to be seen. Contrast alone would count a red on a blue as faint.
export function isFaintOn(color: string, background: string): boolean {
  const [from, to] = [channels(color), channels(background)];
  return Math.hypot(...from.map((channel, index) => channel - to[index])) < 70;
}

function channels(color: string): number[] {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
}
