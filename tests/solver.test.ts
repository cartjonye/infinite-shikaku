import { describe, expect, it } from 'vitest';
import { mulberry32, randInt } from '../src/rng';
import { candidatesFor, solve } from '../src/solver';
import { rectContains, type Clue, type Rect } from '../src/types';
import { bruteCount, isValidTiling } from './helpers';

/**
 * A random small puzzle: a random partition of rows x cols into rectangles with one
 * clue each (so at least one solution), or, every few cases, a clue moved or changed
 * (often no solution, or several).
 */
function randomPuzzle(seed: number) {
  const rng = mulberry32(seed);
  const rows = randInt(rng, 1, 5);
  const cols = randInt(rng, 1, 6);
  const used = new Uint8Array(rows * cols);
  const rects: Rect[] = [];
  for (let i = 0; i < rows * cols; i++) {
    if (used[i]) continue;
    const r = Math.floor(i / cols);
    const c = i % cols;
    let maxW = 0;
    while (c + maxW < cols && !used[r * cols + c + maxW]) maxW++;
    const w = randInt(rng, 1, Math.min(maxW, 4));
    const h = randInt(rng, 1, Math.min(rows - r, 4));
    rects.push({ r, c, w, h });
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) used[y * cols + x] = 1;
  }
  const clues: Clue[] = rects.map((q) => ({ r: q.r + randInt(rng, 0, q.h - 1), c: q.c + randInt(rng, 0, q.w - 1), v: q.w * q.h }));
  if (seed % 4 === 0 && clues.length > 1) {
    const k = clues[randInt(rng, 0, clues.length - 1)];
    if (rng() < 0.5) k.v += 1;
    else {
      const r = randInt(rng, 0, rows - 1);
      const c = randInt(rng, 0, cols - 1);
      if (!clues.some((o) => o.r === r && o.c === c)) Object.assign(k, { r, c });
    }
  }
  return { clues, rows, cols };
}

describe('solver', () => {
  it('solves the 7x7 puzzle from the reference screenshot uniquely', () => {
    const clues: Clue[] = [
      { r: 0, c: 0, v: 5 },
      { r: 1, c: 3, v: 12 },
      { r: 3, c: 3, v: 9 },
      { r: 3, c: 4, v: 9 },
      { r: 5, c: 3, v: 8 },
      { r: 5, c: 6, v: 3 },
      { r: 6, c: 4, v: 3 },
    ];
    const res = solve(clues, 7, 7);
    expect(res.count).toBe(1);
    expect(res.solution).toEqual([
      { r: 0, c: 0, h: 5, w: 1 },
      { r: 0, c: 1, h: 2, w: 6 },
      { r: 2, c: 1, h: 3, w: 3 },
      { r: 2, c: 4, h: 3, w: 3 },
      { r: 5, c: 0, h: 2, w: 4 },
      { r: 5, c: 4, h: 1, w: 3 },
      { r: 6, c: 4, h: 1, w: 3 },
    ]);
  });

  it('detects multiple solutions', () => {
    // 2x2 grid with two 2-clues on a diagonal: horizontal or vertical split
    const res = solve(
      [
        { r: 0, c: 0, v: 2 },
        { r: 1, c: 1, v: 2 },
      ],
      2,
      2,
    );
    expect(res.count).toBe(2);
  });

  it('rejects inconsistent area sums', () => {
    expect(solve([{ r: 0, c: 0, v: 3 }], 2, 2).count).toBe(0);
  });

  it('agrees with an independent brute-force tiler on 600 random small puzzles', () => {
    const outcomes = { none: 0, one: 0, many: 0 };
    for (let seed = 1; seed <= 600; seed++) {
      const { clues, rows, cols } = randomPuzzle(seed);
      const res = solve(clues, rows, cols, 2);
      const truth = bruteCount(clues, rows, cols, 2);
      expect(res.count, `seed ${seed}`).toBe(truth);
      outcomes[truth === 0 ? 'none' : truth === 1 ? 'one' : 'many']++;
      if (res.count >= 1) expect(isValidTiling(clues, res.solution!, rows, cols), `seed ${seed}`).toBe(true);
      if (res.count >= 2) {
        expect(isValidTiling(clues, res.alternative!, rows, cols)).toBe(true);
        expect(res.alternative).not.toEqual(res.solution);
      } else expect(res.alternative).toBeNull();
      if (res.count === 0) expect(res.solution).toBeNull();
    }
    // the fuzz really covers all three outcomes
    expect(outcomes.none).toBeGreaterThan(20);
    expect(outcomes.one).toBeGreaterThan(100);
    expect(outcomes.many).toBeGreaterThan(20);
  });

  it('stops counting at the limit', () => {
    // 4x4 with two 8s in opposite corners: split across or down, exactly two tilings
    const clues: Clue[] = [
      { r: 0, c: 0, v: 8 },
      { r: 3, c: 3, v: 8 },
    ];
    expect(solve(clues, 4, 4, 1).count).toBe(1);
    expect(solve(clues, 4, 4, 2).count).toBe(2);
    expect(bruteCount(clues, 4, 4, 10)).toBe(2);
    expect(solve(clues, 4, 4, 10).count).toBe(2);
  });

  it('solves non-square grids', () => {
    const clues: Clue[] = [
      { r: 0, c: 0, v: 3 },
      { r: 1, c: 2, v: 3 },
    ];
    const res = solve(clues, 2, 3);
    expect(res.count).toBe(1);
    expect(res.solution).toEqual([
      { r: 0, c: 0, h: 1, w: 3 },
      { r: 1, c: 0, h: 1, w: 3 },
    ]);
  });

  it('candidates hold their own clue, fit the grid, and never cover another clue', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { clues, rows, cols } = randomPuzzle(seed);
      candidatesFor(clues, rows, cols).forEach((list, i) => {
        for (const q of list) {
          expect(q.w * q.h).toBe(clues[i].v);
          expect(q.r >= 0 && q.c >= 0 && q.r + q.h <= rows && q.c + q.w <= cols).toBe(true);
          expect(rectContains(q, clues[i].r, clues[i].c)).toBe(true);
          expect(clues.filter((k) => rectContains(q, k.r, k.c)).length).toBe(1);
        }
      });
    }
  });
});
