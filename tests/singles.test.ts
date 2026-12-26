import { describe, expect, it } from 'vitest';
import { generateZone } from '../src/generator';
import {
  CLASSIC_PATTERNS,
  DIFFICULTIES,
  FOCUSED_SIZES,
  classicLevelSize,
  createClassicLayout,
  createFocusedLayout,
  zoneByKey,
  zoneSpec,
} from '../src/layouts';
import { CHALLENGE_RANGE } from '../src/rating';
import { solve } from '../src/solver';
import { freshSave } from '../src/storage';
import { World } from '../src/world';

describe('Singles: Classic', () => {
  it('follows each 10-level pattern and repeats it', () => {
    expect(CLASSIC_PATTERNS.easy).toEqual([6, 6, 8, 6, 8, 6, 6, 8, 8, 8]);
    expect(CLASSIC_PATTERNS.medium).toEqual([8, 8, 10, 8, 10, 8, 8, 10, 10, 10]);
    expect(CLASSIC_PATTERNS.hard).toEqual([10, 10, 12, 10, 12, 10, 10, 12, 12, 12]);
    expect(CLASSIC_PATTERNS.expert).toEqual([12, 12, 15, 12, 15, 12, 12, 15, 15, 15]);
    for (const d of DIFFICULTIES) {
      const L = createClassicLayout(d);
      expect(L.mode).toBe('classic');
      for (let n = 1; n <= 30; n++) {
        expect(L.levelZone(n).size).toBe(classicLevelSize(d, n));
        expect(L.levelZone(n).size).toBe(CLASSIC_PATTERNS[d][(n - 1) % 10]);
        expect(L.levelOf(L.levelZone(n))).toBe(n);
      }
    }
  });

  it('places levels apart, centred on one line, and maps their cells back', () => {
    const L = createClassicLayout('expert');
    for (let n = 1; n <= 25; n++) {
      const z = L.levelZone(n);
      if (n > 1) {
        const p = L.levelZone(n - 1);
        expect(z.x0).toBeGreaterThan(p.x0 + p.size);
      }
      for (const [x, y] of [[z.x0, z.y0], [z.x0 + z.size - 1, z.y0 + z.size - 1], [z.x0 + 3, z.y0 + 2]]) expect(L.zoneAtCell(x, y)).toBe(z);
      expect(L.levelOf(L.zoneAtCell(z.x0 + z.size, 0))).toBe(0);
      expect(L.levelOf(L.zoneAtCell(z.x0, z.y0 - 1))).toBe(0);
      expect(Math.abs(z.y0 + z.size / 2)).toBeLessThanOrEqual(0.5);
    }
  });

  it('opens one level at a time and draws only the current one', () => {
    const L = createClassicLayout('easy');
    const w = new World(L, freshSave('classic', { difficulty: 'easy' }));
    expect(w.openZones()).toEqual([L.levelZone(1)]);
    for (let n = 1; n <= 12; n++) {
      expect(w.markSolved(L.levelZone(n))).toEqual([L.levelZone(n + 1)]);
      expect(w.openZones()).toEqual([L.levelZone(n + 1)]);
    }
    L.setCurrent(5);
    expect(L.zonesInRect(-1e6, -1e6, 1e6, 1e6)).toEqual([L.levelZone(5)]);
  });

  it('every level is uniquely solvable and gets harder each cycle', () => {
    for (const d of DIFFICULTIES) {
      const L = createClassicLayout(d);
      const challenge = (n: number) => L.challengeFor!(L.levelZone(n))!;
      expect(challenge(11)).toBeGreaterThan(challenge(1));
      // each loop eases off at level 6 and peaks at level 10
      expect(challenge(6)).toBeLessThan(challenge(5));
      for (let n = 1; n < 10; n++) expect(challenge(10)).toBeGreaterThan(challenge(n));
      for (const n of [1, 5, 10, 11]) {
        const z = L.levelZone(n);
        const p = generateZone(77, zoneSpec(L, z));
        expect(solve(p.clues, z.size, z.size, 2).count).toBe(1);
      }
    }
  }, 60000);
});

describe('Singles: Focused', () => {
  it('every level is the chosen size, climbing loop by loop within what the size allows', () => {
    for (const size of FOCUSED_SIZES) {
      const L = createFocusedLayout(size);
      expect(L.mode).toBe('focused');
      for (let n = 1; n <= 15; n++) {
        expect(L.levelZone(n).size).toBe(size);
      }
      const challenge = (n: number) => L.challengeFor!(L.levelZone(n))!;
      const { min, max } = CHALLENGE_RANGE[size];
      for (let n = 1; n <= 80; n++) {
        expect(challenge(n)).toBeGreaterThanOrEqual(min);
        expect(challenge(n)).toBeLessThanOrEqual(max);
        if (n > 10) expect(challenge(n)).toBeGreaterThanOrEqual(challenge(n - 10));
      }
      expect(challenge(50)).toBe(max);
    }
  });

  it('sets no challenge for a size the game does not offer (the guided first puzzle)', () => {
    const L = createFocusedLayout(5);
    expect(L.challengeFor!(L.origin)).toBeUndefined();
  });

  it('opens levels in sequence like Classic', () => {
    const L = createFocusedLayout(10);
    const w = new World(L, freshSave('focused', { size: 10 }));
    expect(w.markSolved(L.levelZone(1))).toEqual([L.levelZone(2)]);
  });
});

describe('Singles: keys, seeds and the level slide', () => {
  it('uses level keys and resolves them', () => {
    const L = createClassicLayout('hard');
    expect(L.levelZone(7).key).toBe('L7');
    expect(zoneByKey(L, 'L7')).toBe(L.levelZone(7));
    expect(zoneByKey(L, '12@0,0')).toBeNull();
  });

  it('seeds each level by its number, so its board position never changes its puzzle', () => {
    const L = createFocusedLayout(8);
    const z = L.levelZone(5);
    const spec = { size: z.size, depth: L.depthFor(z), seedId: z.seedId, challenge: 7 };
    expect(generateZone(9, { ...spec, x0: z.x0, y0: z.y0 })).toEqual(generateZone(9, { ...spec, x0: 999, y0: -42 }));
  });

  it('fades the finished level out and the next one in while sliding', () => {
    const L = createClassicLayout('medium');
    L.setCurrent(3);
    expect(L.alphaFor!(L.levelZone(3), 0)).toBe(1);
    L.slideTo(4, 1000, 800);
    expect(L.zonesInRect(-1e6, -1e6, 1e6, 1e6)).toEqual([L.levelZone(3), L.levelZone(4)]);
    expect(L.animating!()).toBe(true);
    const a = (n: number, t: number) => L.alphaFor!(L.levelZone(n), t);
    // old level: full for the first half, then down to 0
    expect(a(3, 1000)).toBe(1);
    expect(a(3, 1400)).toBe(1);
    expect(a(3, 1600)).toBeCloseTo(0.5);
    expect(a(3, 1800)).toBe(0);
    // new level: up to full over the first half
    expect(a(4, 1000)).toBe(0);
    expect(a(4, 1200)).toBeCloseTo(0.5);
    expect(a(4, 1400)).toBe(1);
    L.endSlide();
    expect(L.zonesInRect(-1e6, -1e6, 1e6, 1e6)).toEqual([L.levelZone(4)]);
    expect(a(4, 1000)).toBe(1);
    expect(L.animating!()).toBe(false);
  });
});
