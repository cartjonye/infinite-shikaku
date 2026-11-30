import { describe, expect, it } from 'vitest';
import { hashInts, mulberry32, pickWeighted, randInt } from '../src/rng';

describe('rng', () => {
  it('mulberry32 is deterministic per seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const xs = Array.from({ length: 20000 }, () => a());
    expect(Array.from({ length: 20000 }, () => b())).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.01);
    // seeds are taken as unsigned 32-bit
    expect(mulberry32(-1)()).toBe(mulberry32(0xffffffff)());
  });

  it('hashInts mixes order and every input, and returns an unsigned 32-bit integer', () => {
    const hs = [hashInts(), hashInts(1, 2), hashInts(2, 1), hashInts(1, 2, 0), hashInts(-1), hashInts(0x7fffffff, -0x80000000)];
    for (const h of hs) expect(Number.isInteger(h) && h >= 0 && h <= 0xffffffff).toBe(true);
    expect(new Set(hs).size).toBe(hs.length);
    expect(hashInts(1, 2)).toBe(hashInts(1, 2));
    // neighbouring zones get unrelated seeds: no collisions on a 100x100 grid
    const seen = new Set<number>();
    for (let x = 0; x < 100; x++) for (let y = 0; y < 100; y++) seen.add(hashInts(7, x, y));
    expect(seen.size).toBe(10000);
  });

  it('randInt covers its inclusive bounds and nothing else', () => {
    const r = mulberry32(1);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = randInt(r, -2, 3);
      expect(Number.isInteger(v) && v >= -2 && v <= 3).toBe(true);
      seen.add(v);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2, 3]);
    expect(randInt(r, 4, 4)).toBe(4);
  });

  it('pickWeighted follows the weights and never picks a zero weight', () => {
    const r = mulberry32(2);
    const n: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 20000; i++) n[pickWeighted(r, ['a', 'b', 'c'], [1, 0, 3])]++;
    expect(n.b).toBe(0);
    expect(n.c / n.a).toBeGreaterThan(2.7);
    expect(n.c / n.a).toBeLessThan(3.3);
    expect(pickWeighted(() => 0.999999, ['x', 'y'], [1, 1])).toBe('y');
    // Known edge, kept on purpose: a draw of exactly 0 (1 in 2^32) picks a leading
    // zero-weight item. Changing the comparison would alter generated worlds.
    expect(pickWeighted(() => 0, ['x', 'y'], [0, 1])).toBe('x');
  });
});
