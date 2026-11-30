import { describe, expect, it } from 'vitest';
import { difficultyFor, generateZone, singlesBudget } from '../src/generator';
import { JOURNEY_RINGS, createJourneyLayout } from '../src/layouts';
import { solve } from '../src/solver';
import { bruteCount, isValidTiling } from './helpers';

const L = createJourneyLayout();
const spec = (z: { x0: number; y0: number; size: number }) => ({ ...z, depth: L.depthFor(z as any) });
const samples = [
  ...JOURNEY_RINGS.map((_t, i) => L.zoneAtCell(i === 0 ? 0 : JOURNEY_RINGS[i - 1].outer + 1, 3)),
  L.zoneAtCell(-1000, 777),
];

describe('generator', () => {
  for (const z of samples) {
    it(`${z.size}x${z.size} zone ${z.key} (depth ${L.depthFor(z)}) is valid, unique, deterministic`, () => {
      const t = performance.now();
      const p = generateZone(99, spec(z));
      // generous: catches a runaway retry loop, not a slow runner
      expect(performance.now() - t).toBeLessThan(10_000);
      expect(generateZone(99, spec(z))).toEqual(p);
      expect(p.size).toBe(z.size);
      expect(p.clues.reduce((s, k) => s + k.v, 0)).toBe(z.size * z.size);
      const res = solve(p.clues, z.size, z.size, 2);
      expect(res.count).toBe(1);
      expect(isValidTiling(p.clues, p.solution, z.size)).toBe(true);
      const d = difficultyFor(L.depthFor(z), z.size);
      if (!d.allowSearch) expect(res.needsSearch).toBe(false);
      for (const q of p.solution) expect(q.w * q.h).toBeLessThanOrEqual(d.maxArea);
    });
  }

  it('start zone is uniquely solvable for many seeds', () => {
    for (let s = 0; s < 20; s++) expect(solve(generateZone(s, spec(L.origin)).clues, 6, 6, 2).count).toBe(1);
  });

  it('different seeds give different worlds', () => {
    expect(generateZone(1, spec(L.origin))).not.toEqual(generateZone(2, spec(L.origin)));
  });

  it('keeps single cells rare', () => {
    for (const size of [6, 8, 10, 12, 15, 16, 18, 20, 24]) {
      let ones = 0;
      const N = 40;
      for (let i = 0; i < N; i++) {
        const p = generateZone(500 + i, { x0: i * size, y0: 0, size, depth: 1 + (i % 34) });
        const n = p.clues.filter((c) => c.v === 1).length;
        expect(n).toBeLessThanOrEqual(singlesBudget(size) + 1);
        ones += n;
      }
      expect(ones / N).toBeLessThanOrEqual(Math.max(0.15, singlesBudget(size) * 0.5));
    }
  });
});

// The brute-force tiler (tests/helpers.ts) shares no code with the solver.
describe('uniqueness guarantee (independent brute force)', () => {
  it('counts solutions correctly on known cases', () => {
    expect(bruteCount([{ r: 0, c: 0, v: 2 }, { r: 1, c: 1, v: 2 }], 2)).toBe(2);
    expect(bruteCount([{ r: 0, c: 0, v: 4 }], 2)).toBe(1);
  });

  for (const [size, samples] of [[6, 150], [8, 100], [10, 60], [12, 40], [15, 20], [16, 15], [18, 10], [20, 8], [24, 5]]) {
    it(`every generated ${size}x${size} puzzle has exactly one solution (${samples} zones)`, () => {
      for (let i = 0; i < samples; i++) {
        const p = generateZone(9000 + i, { x0: i * size, y0: size, size, depth: 1 + ((i * 7) % 40) });
        expect(bruteCount(p.clues, size)).toBe(1);
        expect(isValidTiling(p.clues, p.solution, size)).toBe(true);
      }
    }, 120000);
  }
});
