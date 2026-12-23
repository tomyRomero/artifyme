import type { Point } from './sketch';

// A crayon fills a sheet of this size back and forth, a row lower each time
export const SHEET = { width: 322, height: 483 } as const;
export const SCRIBBLE_THICKNESS = 40;

const ROWS = 15;
const ROW_HEIGHT = 34;
const PAST_THE_EDGE = 22;
const TIP_WIDTH = 10;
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

// How far along the line each of its points is
export function distancesAlong(points: Point[]): number[] {
  const distances = [0];
  for (let index = 1; index < points.length; index++) {
    const [last, next] = [points[index - 1], points[index]];
    distances.push(distances[index - 1] + Math.hypot(next.x - last.x, next.y - last.y));
  }
  return distances;
}

// Where the tip is after each equal part of the way, so a frame only has to look it up
export function trackAlong(points: Point[], parts: number): Point[] {
  const distances = distancesAlong(points);
  const length = distances[distances.length - 1];
  return Array.from({ length: parts + 1 }, (_, part) => {
    const next = distances.findIndex((distance) => distance >= (part / parts) * length);
    return points[next === -1 ? points.length - 1 : next];
  });
}

export const SCRIBBLE_LENGTH = distancesAlong(drawn).at(-1)!;
export const scribbleTrack = trackAlong(drawn, 600);

// Between two steps the crayon rests partway along a row, not at the turn between two
export function restingAt(progress: number): number {
  if (progress <= 0 || progress >= 1) {
    return progress;
  }
  const rowsDone = Math.max(0, progress * ROWS - 0.6);
  const whole = Math.floor(rowsDone);
  return (whole + 0.3 + 0.4 * (rowsDone - whole)) / ROWS;
}

export function tipAt(track: Point[], progress: number): Point {
  'worklet';
  const at = Math.min(1, Math.max(0, progress)) * (track.length - 1);
  const from = track[Math.floor(at)];
  const to = track[Math.ceil(at)];
  const between = at - Math.floor(at);
  return { x: from.x + (to.x - from.x) * between, y: from.y + (to.y - from.y) * between };
}

// The line goes past the edges, but the crayon turns on the paper
export function onPaper(x: number): number {
  'worklet';
  return Math.min(SHEET.width - TIP_WIDTH, Math.max(TIP_WIDTH, x));
}

// Upside down, it leans toward the middle of the paper from either edge, in degrees
export function leanAt(x: number): number {
  'worklet';
  const across = Math.min(1, Math.max(0, x / SHEET.width / 0.58));
  return 200 - 55 * across * across * (3 - 2 * across);
}
