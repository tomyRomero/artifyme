import { describe, expect, it } from '@jest/globals';
import { paint, palettes, type ColorToken, type Scheme, type Wall } from '../colors';
import { contrast } from '../contrast';

const walls = Object.keys(palettes) as Wall[];
const schemes: Scheme[] = ['light', 'dark'];
const papers = walls.flatMap((wall) => schemes.map((scheme): [Wall, Scheme] => [wall, scheme]));

// What it is written with, then what it is written on, from the front to the wall behind
const text: [ColorToken, ...ColorToken[]][] = [
  ['ink', 'wall'],
  ['inkMuted', 'wall'],
  ['ink', 'buttonQuiet', 'wall'],
  ['onButton', 'button'],
  ['onCard', 'card', 'wall'],
  ['onCardMuted', 'card', 'wall'],
  ['onCard', 'field', 'wall'],
  ['onCardMuted', 'field', 'wall'],
  ['danger', 'card', 'wall'],
  ['onNote', 'note', 'wall'],
  ['onNoteMuted', 'note', 'wall'],
  ['onMenu', 'menu'],
  ['danger', 'menu'],
  ['onBox', 'box'],
];

function flatten(color: string, behind: string): string {
  const parts = color.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
  if (!parts) {
    return color;
  }
  const alpha = Number(parts[4]);
  const channels = [1, 3, 5].map((start, index) => {
    const under = parseInt(behind.slice(start, start + 2), 16);
    return Math.round(Number(parts[index + 1]) * alpha + under * (1 - alpha));
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

describe.each(papers)('the %s wall in %s', (wall, scheme) => {
  const colors = palettes[wall][scheme];

  it.each(text)('makes %s readable', (foreground, ...layers) => {
    const background = layers.reduceRight((behind, layer) => flatten(colors[layer], behind), '#FFFFFF');
    expect(contrast(flatten(colors[foreground], background), background)).toBeGreaterThanOrEqual(4.5);
  });
});

it.each([
  ['words on paper', paint.onPaper, paint.paper],
  ['quiet words on paper', paint.onPaperMuted, paint.paper],
  ['the yellow button', paint.onPaper, paint.yellow],
  ['the red button', paint.paper, paint.red],
  ['highlighted words', paint.onPaper, paint.highlighter],
])('makes %s readable', (_name, foreground, background) => {
  expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
});
