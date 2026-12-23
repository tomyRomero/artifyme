import { describe, expect, it } from '@jest/globals';
import { leanAt, onPaper, restingAt, SCRIBBLE_LENGTH, scribbleTrack, SHEET, tipAt } from '@/lib/scribble';

describe('the scribble', () => {
  it('goes down the whole sheet, from edge to edge', () => {
    const across = scribbleTrack.map((point) => point.x);

    expect(Math.min(...across)).toBeLessThan(0);
    expect(Math.max(...across)).toBeGreaterThan(SHEET.width);
    expect(tipAt(scribbleTrack, 0).y).toBeLessThan(30);
    expect(tipAt(scribbleTrack, 1).y).toBeGreaterThan(SHEET.height);
  });

  it('moves the tip at an even pace', () => {
    const step = SCRIBBLE_LENGTH / 100;
    for (let part = 1; part <= 100; part++) {
      const [from, to] = [tipAt(scribbleTrack, (part - 1) / 100), tipAt(scribbleTrack, part / 100)];
      expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(step * 1.2);
    }
  });

  it('keeps the tip on the sheet when the progress runs over', () => {
    expect(tipAt(scribbleTrack, 1.4)).toEqual(tipAt(scribbleTrack, 1));
    expect(tipAt(scribbleTrack, -0.2)).toEqual(tipAt(scribbleTrack, 0));
  });

  it('leans the crayon toward the middle of the paper', () => {
    expect(leanAt(0)).toBe(200);
    expect(leanAt(SHEET.width)).toBe(145);
  });

  it('rests every step on the paper, further along than the last', () => {
    const rests = Array.from({ length: 19 }, (_, index) => restingAt((index + 1) / 20));

    for (const [index, rest] of rests.entries()) {
      const { x } = tipAt(scribbleTrack, rest);
      expect(x).toBeGreaterThan(SHEET.width * 0.2);
      expect(x).toBeLessThan(SHEET.width * 0.8);
      expect(rest).toBeGreaterThan(rests[index - 1] ?? 0);
    }
    expect([restingAt(0), restingAt(1)]).toEqual([0, 1]);
  });

  it('turns the crayon around before it leaves the paper', () => {
    expect(onPaper(-20)).toBeGreaterThan(0);
    expect(onPaper(SHEET.width + 20)).toBeLessThan(SHEET.width);
    expect(onPaper(100)).toBe(100);
  });
});
