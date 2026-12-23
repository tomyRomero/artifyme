import type { Point } from './sketch';

// A crayon fills a sheet of this size back and forth, a row lower each time
export const SHEET = { width: 322, height: 483 } as const;
export const SCRIBBLE_THICKNESS = 40;

const ROWS = 15;
const ROW_HEIGHT = 34;
const PAST_THE_EDGE = 22;
const START: Point = { x: -20, y: 20 };

interface Curve {
  from: Point;
  bend: Point;
  to: Point;
}

function row(index: number, from: Point): Curve {
  const y = START.y + index * ROW_HEIGHT;
  const below = y + ROW_HEIGHT;
  return index % 2 === 0
    ? { from, bend: { x: 180, y: below }, to: { x: SHEET.width + PAST_THE_EDGE, y: below } }
    : { from, bend: { x: 160, y: y - 12 }, to: { x: -PAST_THE_EDGE, y: below } };
}

const rows: Curve[] = [];
for (let index = 0; index < ROWS; index++) {
  rows.push(row(index, rows[index - 1]?.to ?? START));
}

export const scribblePath = [
  `M${START.x} ${START.y}`,
  ...rows.map(({ bend, to }) => `Q${bend.x} ${bend.y} ${to.x} ${to.y}`),
].join('');

function pointOn({ from, bend, to }: Curve, t: number): Point {
  const along = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * c;
  return { x: along(from.x, bend.x, to.x), y: along(from.y, bend.y, to.y) };
}

const POINTS_PER_ROW = 60;
const drawn = [
  START,
  ...rows.flatMap((curve) =>
    Array.from({ length: POINTS_PER_ROW }, (_, index) => pointOn(curve, (index + 1) / POINTS_PER_ROW)),
  ),
];
const traveled = [0];
for (let index = 1; index < drawn.length; index++) {
  const [last, next] = [drawn[index - 1], drawn[index]];
  traveled.push(traveled[index - 1] + Math.hypot(next.x - last.x, next.y - last.y));
}

export const SCRIBBLE_LENGTH = traveled[traveled.length - 1];

// Where the tip is after each equal part of the way, so a frame only has to look it up
const PARTS = 600;
export const scribbleTrack: Point[] = Array.from({ length: PARTS + 1 }, (_, part) => {
  const distance = (part / PARTS) * SCRIBBLE_LENGTH;
  const next = traveled.findIndex((length) => length >= distance);
  return drawn[next === -1 ? drawn.length - 1 : next];
});

export function tipAt(track: Point[], progress: number): Point {
  'worklet';
  const at = Math.min(1, Math.max(0, progress)) * (track.length - 1);
  const from = track[Math.floor(at)];
  const to = track[Math.ceil(at)];
  const between = at - Math.floor(at);
  return { x: from.x + (to.x - from.x) * between, y: from.y + (to.y - from.y) * between };
}

// Upside down, it leans toward the middle of the paper from either edge, in degrees
export function leanAt(x: number): number {
  'worklet';
  const across = Math.min(1, Math.max(0, x / SHEET.width / 0.58));
  return 200 - 55 * across * across * (3 - 2 * across);
}
