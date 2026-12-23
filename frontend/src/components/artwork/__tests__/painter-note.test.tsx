import { describe, expect, it } from '@jest/globals';
import { linesOf } from '../PainterNote';

const ADDED = ', watercolor painting, soft washes';

describe('the marked words in the painter note', () => {
  it('stay whole on one line', () => {
    expect(linesOf(ADDED, 10, [10 + ADDED.length])).toEqual([ADDED]);
  });

  it('leave out the space each line breaks at', () => {
    const first = 'a lake, watercolor '.length;
    const second = 'a lake, watercolor painting, soft '.length;

    expect(linesOf(ADDED, 'a lake'.length, [first, second, 'a lake'.length + ADDED.length])).toEqual([
      ', watercolor',
      'painting, soft',
      'washes',
    ]);
  });

  it('are not cut by lines that end before them', () => {
    expect(linesOf(ADDED, 30, [12, 24, 30 + ADDED.length])).toEqual([ADDED]);
  });
});
