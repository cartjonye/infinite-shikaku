import { describe, expect, it } from 'vitest';
import { generateZone } from '../src/generator';
import { createFocusedLayout, createJourneyLayout, type WorldLayout, type Zone } from '../src/layouts';
import { freshSave } from '../src/storage';
import type { Puzzle, Rect } from '../src/types';
import { World } from '../src/world';

const puzzleFor = (L: WorldLayout, z: Zone, seed = 7): Puzzle =>
  generateZone(seed, { x0: z.x0, y0: z.y0, size: z.size, depth: L.depthFor(z), seedId: z.seedId });

function focused() {
  const L = createFocusedLayout(6);
  const save = freshSave('focused', { size: 6 });
  const w = new World(L, save);
  const z = L.levelZone(1);
  return { L, save, w, z, k: z.key, p: puzzleFor(L, z) };
}

describe('drawing', () => {
  it('place replaces every overlapping rectangle and returns what it replaced', () => {
    const { w, save, k } = focused();
    const a: Rect = { r: 0, c: 0, w: 2, h: 2 };
    const b: Rect = { r: 0, c: 2, w: 2, h: 1 };
    const far: Rect = { r: 5, c: 5, w: 1, h: 1 };
    expect(w.place(k, a)).toEqual([]);
    expect(w.place(k, b)).toEqual([]);
    expect(w.place(k, far)).toEqual([]);
    const big: Rect = { r: 0, c: 1, w: 2, h: 1 }; // touches a and b, not far
    expect(w.place(k, big)).toEqual([a, b]);
    expect(save.rects[k]).toEqual([far, big]);
    // touching edges is not overlapping
    expect(w.place(k, { r: 1, c: 1, w: 2, h: 1 })).toEqual([]);
  });

  it('removeAt takes the rectangle under a cell, and forgets the zone when it empties', () => {
    const { w, save, k } = focused();
    w.place(k, { r: 0, c: 0, w: 3, h: 1 });
    w.place(k, { r: 1, c: 0, w: 1, h: 1 });
    expect(w.removeAt(k, 4, 4)).toBeNull();
    expect(w.removeAt(k, 0, 2)).toEqual({ r: 0, c: 0, w: 3, h: 1 });
    expect(save.rects[k]).toEqual([{ r: 1, c: 0, w: 1, h: 1 }]);
    w.removeAt(k, 1, 0);
    expect(k in save.rects).toBe(false);
    expect(w.removeAt('nowhere', 0, 0)).toBeNull();
  });

  it('matchClue finds the one clue a rectangle satisfies', () => {
    const { p } = focused();
    p.solution.forEach((q, i) => expect(World.matchClue(p, q)).toBe(i));
    const q = p.solution[0];
    expect(World.matchClue(p, { ...q, w: q.w + 1 })).toBe(-1);
    expect(World.matchClue(p, { r: 0, c: 0, w: 6, h: 6 })).toBe(-1);
  });

  it('isComplete only for the full, correct tiling', () => {
    const { w, z, k, p } = focused();
    expect(w.isComplete(z, p)).toBe(false);
    for (const q of p.solution.slice(1)) w.place(k, q);
    expect(w.isComplete(z, p)).toBe(false); // one piece missing
    w.place(k, p.solution[0]);
    expect(w.isComplete(z, p)).toBe(true);
    // a wrong piece anywhere spoils it
    const big = p.solution.find((q) => q.w * q.h > 1)!;
    w.removeAt(k, big.r, big.c);
    w.place(k, { r: big.r, c: big.c, w: 1, h: 1 });
    expect(w.isComplete(z, p)).toBe(false);
  });

  it('replaying any generated solution piece by piece completes the zone', () => {
    const L = createJourneyLayout();
    for (const x of [0, 40, 80, 130, 190]) {
      const z = L.zoneAtCell(x, 3);
      const p = puzzleFor(L, z, x + 1);
      const w = new World(L, freshSave('journey'));
      for (const q of [...p.solution].reverse()) {
        expect(World.classify(p, q)).toBe('ok');
        expect(w.place(z.key, q)).toEqual([]);
      }
      expect(w.isComplete(z, p)).toBe(true);
    }
  });
});

describe('solving', () => {
  it('markSolved clears the zone\'s drawing, timer, active mark, opened mark and red flash', () => {
    const L = createJourneyLayout();
    const save = freshSave('journey');
    const w = new World(L, save);
    const z = L.origin;
    save.rects[z.key] = [{ r: 0, c: 0, w: 1, h: 1 }];
    save.timers[z.key] = 1234;
    save.active = z.key;
    save.opened.push(z.key);
    w.failed = { zone: z, rect: { r: 0, c: 0, w: 2, h: 2 }, at: 0 };
    const opened = w.markSolved(z);
    expect(w.status(z)).toBe('solved');
    expect(save.solved).toEqual([z.key]);
    expect(z.key in save.rects).toBe(false);
    expect(z.key in save.timers).toBe(false);
    expect(save.active).toBeNull();
    expect(save.opened).not.toContain(z.key);
    expect(w.failed).toBeNull();
    expect(opened.length).toBeGreaterThan(0);
    for (const n of opened) expect(w.status(n)).toBe('open');
  });

  it('tracks the deepest depth and farthest distance reached', () => {
    const L = createJourneyLayout();
    const save = freshSave('journey');
    const w = new World(L, save);
    w.markSolved(L.origin);
    expect(save.stats.deepest).toBe(1);
    const far = L.zoneAtCell(200, 0);
    w.markSolved(far);
    expect(save.stats.deepest).toBe(Math.floor(L.depthFor(far)));
    expect(save.stats.farthestM).toBeGreaterThan(190);
    // solving a nearer zone never lowers them
    const before = { ...save.stats };
    w.markSolved(L.zoneAtCell(7, 0));
    expect(save.stats.deepest).toBe(before.deepest);
    expect(save.stats.farthestM).toBe(before.farthestM);
  });

  it('a fresh world has only the start open, and nothing solved', () => {
    const L = createJourneyLayout();
    const w = new World(L, freshSave('journey'));
    expect(w.openZones()).toEqual([L.origin]);
    expect(w.status(L.zoneAtCell(7, 0))).toBe('locked');
    expect(w.isSolved(L.origin)).toBe(false);
    expect(w.bestSide(L.origin)).toBeNull();
  });

  it('a reloaded save has the same open zones as the live world', () => {
    const L = createJourneyLayout();
    const save = freshSave('journey');
    const w = new World(L, save);
    for (let i = 0; i < 60; i++) w.markSolved(w.nearestOpen(0, 0)!);
    const again = new World(L, JSON.parse(JSON.stringify(save)));
    expect(again.openZones().map((z) => z.key).sort()).toEqual(w.openZones().map((z) => z.key).sort());
  });
});

describe('finding zones', () => {
  it('nearestOpen honours a filter and returns null when nothing matches', () => {
    const L = createJourneyLayout();
    const w = new World(L, freshSave('journey'));
    for (let i = 0; i < 40; i++) w.markSolved(w.nearestOpen(0, 0)!);
    const open = w.openZones();
    const far = open.reduce((a, b) => (Math.hypot(a.x0, a.y0) > Math.hypot(b.x0, b.y0) ? a : b));
    expect(w.nearestOpen(far.x0 + 1, far.y0 + 1)).toBe(far);
    expect(w.nearestOpen(0, 0, (z) => z === far)).toBe(far);
    expect(w.nearestOpen(0, 0, () => false)).toBeNull();
  });

  it('minOpenSize is the smallest open grid, Infinity when nothing is open', () => {
    const L = createFocusedLayout(12);
    const w = new World(L, freshSave('focused', { size: 12 }));
    expect(w.minOpenSize()).toBe(12);
    const empty = new World(L, { ...freshSave('focused', { size: 12 }) });
    (empty as any).open.clear();
    expect(empty.minOpenSize()).toBe(Infinity);
    expect(empty.openCount).toBe(0);
  });
});
