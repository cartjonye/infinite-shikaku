/**
 * Golden fingerprints: save compatibility.
 *
 * Solved zones are never stored; they are regenerated from the world seed. So the
 * random number generator, the puzzle generator and the layouts must produce exactly
 * the same output forever, or every player's finished world silently changes.
 *
 * If a test here fails, the change alters existing worlds. Either undo it, or make it
 * on purpose: bump SCHEMA in src/storage.ts (which wipes old saves) and update these
 * values from the "golden:" lines this file prints with GOLDEN_PRINT=1.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateZone, type ZoneSpec } from '../src/generator';
import {
  DIFFICULTIES,
  FOCUSED_SIZES,
  createClassicLayout,
  createFocusedLayout,
  createJourneyLayout,
  createMosaicLayout,
  type WorldLayout,
  type Zone,
} from '../src/layouts';
import { hashInts, mulberry32 } from '../src/rng';
import { createTiler } from '../src/vendor/tiling';

const tiler = createTiler(readFileSync(new URL('../public/tilings_66x66.packed.txt', import.meta.url), 'utf8'));
const SEED = 20261130;
const fp = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 12);
const spec = (L: WorldLayout, z: Zone): ZoneSpec => ({ x0: z.x0, y0: z.y0, size: z.size, depth: L.depthFor(z), seedId: z.seedId });
const puzzleFp = (L: WorldLayout, z: Zone) => fp(generateZone(SEED, spec(L, z)));
const zonesFp = (L: WorldLayout, R: number) =>
  fp(
    L.zonesInRect(-R, -R, R, R)
      .map((z) => [z.key, z.x0, z.y0, z.size, L.depthFor(z)])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );

const print = process.env.GOLDEN_PRINT === '1';
function golden(name: string, actual: string, expected: string) {
  if (print) console.log(`golden: ${name} ${actual}`);
  expect(actual, name).toBe(expected);
}

describe('golden: random numbers', () => {
  it('mulberry32 and hashInts never change', () => {
    const r = mulberry32(12345);
    golden('mulberry32', fp([r(), r(), r(), r()]), '5904efa89e25');
    golden('hashInts', fp([hashInts(), hashInts(0), hashInts(1, 2, 3), hashInts(-7, 0x7fffffff, SEED)]), '8adc58e837f8');
  });
});

describe('golden: layouts', () => {
  it('Journey zones and depths', () => golden('journey-zones', zonesFp(createJourneyLayout(), 120), '3ba08c5f2fe6'));
  it('Mosaic zones', () => golden('mosaic-zones', zonesFp(createMosaicLayout(SEED, tiler), 140), '16ef4792231f'));
  it('Classic and Focused levels', () => {
    const levels = (L: ReturnType<typeof createClassicLayout>) =>
      Array.from({ length: 21 }, (_, i) => {
        const z = L.levelZone(i + 1);
        return [z.key, z.x0, z.y0, z.size, z.seedId, L.depthFor(z)];
      });
    golden('classic-levels', fp(DIFFICULTIES.map((d) => levels(createClassicLayout(d)))), 'e8bfd5d6c871');
    golden('focused-levels', fp(FOCUSED_SIZES.map((n) => levels(createFocusedLayout(n)))), 'c76337bb288c');
  });
});

describe('golden: puzzles', () => {
  it('Journey: one zone per ring and a far one', () => {
    const L = createJourneyLayout();
    const zs = [0, 40, 80, 130, 190, 250, 320, 390, 450, -1000].map((x) => L.zoneAtCell(x, 3));
    golden('journey-puzzles', fp(zs.map((z) => puzzleFp(L, z))), '6c5bc90db11f');
  });
  it('Mosaic: the start and zones around it', () => {
    const L = createMosaicLayout(SEED, tiler);
    const zs = [L.origin, L.zoneAtCell(L.origin.x0 + 70, L.origin.y0), L.zoneAtCell(-200, 150)];
    golden('mosaic-puzzles', fp(zs.map((z) => puzzleFp(L, z))), '627e05b4dffa');
  });
  const CLASSIC: Record<string, string> = {
    easy: 'bfb584a917c1',
    medium: '9f4f8194eca3',
    hard: '2ba2e88e6672',
    expert: 'ea1cebbae218',
  };
  for (const d of DIFFICULTIES)
    it(`Classic ${d}: levels 1, 2, 10 and 11`, () => {
      const L = createClassicLayout(d);
      golden(`classic-${d}-puzzles`, fp([1, 2, 10, 11].map((n) => puzzleFp(L, L.levelZone(n)))), CLASSIC[d]);
    });
  it('Focused: level 3 of every size', () => {
    golden(
      'focused-puzzles',
      fp(FOCUSED_SIZES.map((n) => {
        const L = createFocusedLayout(n);
        return puzzleFp(L, L.levelZone(3));
      })),
      '527fb9d834d3',
    );
  });
});
