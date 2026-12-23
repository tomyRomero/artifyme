import { gutter } from '@/theme/tokens';

const WIDEST = 1600;
export const COLUMN_GAP = 48;
// As many columns as fit pairs at least this wide
const NARROWEST_PAIR = 290;

interface Grid {
  columns: number;
  pairWidth: number;
  // Of all the columns, without the space at the sides
  width: number;
}

export function gridFor(windowWidth: number, side: number = gutter): Grid {
  const width = Math.min(windowWidth, WIDEST) - side * 2;
  const columns = Math.max(1, Math.floor((width + COLUMN_GAP) / (NARROWEST_PAIR + COLUMN_GAP)));
  return { columns, pairWidth: (width - COLUMN_GAP * (columns - 1)) / columns, width };
}

// Every second pair of a row, and of a column
export function isFlipped(index: number, columns: number): boolean {
  return (Math.floor(index / columns) + (index % columns)) % 2 === 1;
}
