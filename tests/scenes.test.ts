import en from '../src/i18n/languages/en.json';
import { describe, expect, it } from 'vitest';
import { SCENES } from '../src/scenes';
import { packZones } from '../src/scenes/svg';
import { allThemes } from '../src/theme';
import { PIECE_COUNT } from '../src/theme/registry';

/** Every tag is closed in order (the art is SVG text built by hand). */
function balanced(svg: string): boolean {
  const open: string[] = [];
  for (const [, close, tag, self] of svg.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (self) continue;
    if (!close) open.push(tag);
    else if (open.pop() !== tag) return false;
  }
  return open.length === 0;
}
const clean = (svg: string) => balanced(svg) && !/NaN|undefined|null/.test(svg);
const seq = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('scenes', () => {
  it('each illustrated theme has its own scene', () => {
    const used = allThemes().flatMap((t) => t.scene ?? []);
    expect(used.sort()).toEqual(Object.keys(SCENES).sort());
  });

  for (const s of Object.values(SCENES)) {
    describe(s.id, () => {
      it('draws well-formed pictures', () => {
        for (const svg of [s.backdrop(), s.menu(), s.pause(), s.results([6, 8, 8, 24]), s.results([6])]) {
          expect(svg).toMatch(/^<svg/);
          expect(clean(svg)).toBe(true);
        }
        expect(s.tiles).toHaveLength(PIECE_COUNT);
        for (const body of [...s.tiles, ...Object.values(s.sprites).map((x) => x.body)]) expect(clean(body)).toBe(true);
        expect(`done.${s.id}` in en.texts).toBe(true);
      });

      it('puts only known sprites on a piece, inside it, and the same ones every time', () => {
        for (let slot = 0; slot < PIECE_COUNT; slot++)
          for (const [w, h] of [[1, 1], [1, 2], [5, 1], [1, 6], [2, 2], [3, 4], [8, 3]])
            for (let seed = 1; seed <= 5; seed++) {
              const props = s.props(slot, w, h, seq(seed * 7919));
              expect(s.props(slot, w, h, seq(seed * 7919))).toEqual(props);
              for (const p of props) {
                expect(s.sprites[p.sprite], p.sprite).toBeDefined();
                expect(p.x).toBeGreaterThanOrEqual(0);
                expect(p.x).toBeLessThanOrEqual(w);
                expect(p.y).toBeGreaterThanOrEqual(0);
                expect(p.y).toBeLessThanOrEqual(h);
              }
            }
        if (s.locked) expect(s.sprites[s.locked]).toBeDefined();
      });
    });
  }
});

describe('packZones', () => {
  it('fits any number of zones in the box, largest first, without overlaps', () => {
    for (const sizes of [[6], [6, 24, 8], Array(40).fill(6), Array.from({ length: 90 }, (_, i) => 6 + (i % 19))]) {
      const out = packZones(sizes, 280, 110);
      expect(out.zones).toHaveLength(sizes.length);
      expect(out.w).toBeLessThanOrEqual(280);
      expect(out.h).toBeLessThanOrEqual(110);
      const z = out.zones;
      for (let i = 0; i < z.length; i++) {
        if (i) expect(z[i].s).toBeLessThanOrEqual(z[i - 1].s);
        for (let j = 0; j < i; j++)
          expect(z[i].x >= z[j].x + z[j].s || z[j].x >= z[i].x + z[i].s || z[i].y >= z[j].y + z[j].s || z[j].y >= z[i].y + z[i].s).toBe(true);
      }
    }
  });

  it('is empty for a run that solved nothing', () => {
    expect(packZones([], 280, 110)).toEqual({ zones: [], w: 0, h: 0 });
  });
});
