import { describe, expect, it } from '@jest/globals';
import { COLUMN_GAP, gridFor, isFlipped } from '../grid';

describe('the columns of the gallery', () => {
  it.each([
    [320, 1],
    [440, 1],
    [820, 2],
    [1024, 3],
    [1180, 3],
    [1440, 4],
    [2560, 4],
  ])('at %i wide are %i', (width, columns) => {
    expect(gridFor(width).columns).toBe(columns);
  });

  it('fill the width between the sides, with the gaps', () => {
    const { columns, pairWidth, width } = gridFor(1180, 40);

    expect(width).toBe(1100);
    expect(pairWidth * columns + COLUMN_GAP * (columns - 1)).toBeCloseTo(1100);
  });
});

describe('which side the painting is on', () => {
  const sides = (columns: number, count: number) =>
    Array.from({ length: count }, (_, index) => (isFlipped(index, columns) ? 'left' : 'right'));

  it('changes from one pair to the next', () => {
    expect(sides(1, 3)).toEqual(['right', 'left', 'right']);
  });

  it('changes down a column too, however many there are', () => {
    expect(sides(2, 4)).toEqual(['right', 'left', 'left', 'right']);
    expect(sides(3, 6)).toEqual(['right', 'left', 'right', 'left', 'right', 'left']);
  });
});
