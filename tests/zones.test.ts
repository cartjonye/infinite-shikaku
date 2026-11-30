import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateZone } from '../src/generator';
import { createFocusedLayout, createJourneyLayout, type Zone } from '../src/layouts';
import type { Puzzle } from '../src/types';
import { ZoneCache } from '../src/zones';

const L = createJourneyLayout();
const zoneN = (i: number): Zone => L.zoneAtCell(6 * (i % 20), 6 * Math.floor(i / 20));
const fakePuzzle = (key: string): Puzzle => ({ size: 6, clues: [{ r: 0, c: 0, v: 36 }], solution: [{ r: 0, c: 0, w: 6, h: 6 }], needsSearch: false, key } as any);
const real = (seed: number, z: Zone) => generateZone(seed, { x0: z.x0, y0: z.y0, size: z.size, depth: L.depthFor(z), seedId: z.seedId });

/** A stand-in Web Worker: records what it is sent; the test answers by hand. */
class FakeWorker {
  static last: FakeWorker | null = null;
  sent: { seed: number; key: string }[] = [];
  terminated = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(m: { seed: number; key: string }) {
    this.sent.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  reply(key: string, seed: number, puzzle: Puzzle = fakePuzzle(key)) {
    this.sent = this.sent.filter((m) => m.key !== key);
    this.onmessage!({ data: { key, seed, puzzle } });
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.last = null;
});

describe('ZoneCache without a worker (main-thread generation)', () => {
  it('generates requested puzzles in the background and reports each one', () => {
    vi.useFakeTimers();
    const ready: string[] = [];
    const c = new ZoneCache(5, L, (k) => ready.push(k));
    const z = zoneN(0);
    c.request(z);
    expect(c.get(z)).toBeUndefined();
    vi.runAllTimers();
    expect(ready).toEqual([z.key]);
    expect(c.get(z)).toEqual(real(5, z));
    // already cached: nothing more to do
    c.request(z);
    vi.runAllTimers();
    expect(ready).toEqual([z.key]);
  });

  it('serves requests in order, urgent ones first', () => {
    vi.useFakeTimers();
    const ready: string[] = [];
    const c = new ZoneCache(5, L, (k) => ready.push(k));
    const [a, b, u, v] = [0, 1, 2, 3].map(zoneN);
    c.request(a);
    c.request(b);
    c.request(u, true);
    c.request(v);
    c.request(b, true); // already waiting: an urgent ask moves it up
    c.request(a); // asking again changes nothing
    vi.runAllTimers();
    expect(ready).toEqual([b.key, u.key, a.key, v.key]);
  });

  it('getNow generates at once and caches', () => {
    const c = new ZoneCache(9, L, () => {});
    const z = zoneN(4);
    const p = c.getNow(z);
    expect(p).toEqual(real(9, z));
    expect(c.getNow(z)).toBe(p);
    expect(c.get(z)).toBe(p);
  });

  it('dispose drops pending work', () => {
    vi.useFakeTimers();
    const ready: string[] = [];
    const c = new ZoneCache(5, L, (k) => ready.push(k));
    c.request(zoneN(0));
    c.request(zoneN(1));
    c.dispose();
    vi.runAllTimers();
    expect(ready).toEqual([]);
  });
});

describe('ZoneCache with a worker', () => {
  it('keeps at most four puzzles in flight, urgent first', () => {
    vi.stubGlobal('Worker', FakeWorker);
    const ready: string[] = [];
    const c = new ZoneCache(5, L, (k) => ready.push(k));
    const w = FakeWorker.last!;
    const zs = [0, 1, 2, 3, 4, 5].map(zoneN);
    zs.forEach((z) => c.request(z));
    expect(w.sent.map((m) => m.key)).toEqual(zs.slice(0, 4).map((z) => z.key));
    expect(w.sent.every((m) => m.seed === 5)).toBe(true);
    const urgent = zoneN(9);
    c.request(urgent, true);
    w.reply(zs[0].key, 5);
    expect(ready).toEqual([zs[0].key]);
    expect(c.get(zs[0])).toEqual(fakePuzzle(zs[0].key));
    // the freed slot goes to the urgent zone, not the next in line
    expect(w.sent.map((m) => m.key)).toContain(urgent.key);
    expect(w.sent.map((m) => m.key)).not.toContain(zs[4].key);
  });

  it('ignores an answer for another world seed, but frees its slot', () => {
    vi.stubGlobal('Worker', FakeWorker);
    const ready: string[] = [];
    const c = new ZoneCache(5, L, (k) => ready.push(k));
    const w = FakeWorker.last!;
    const zs = [0, 1, 2, 3, 4].map(zoneN);
    zs.forEach((z) => c.request(z));
    w.reply(zs[0].key, 999);
    expect(ready).toEqual([]);
    expect(c.get(zs[0])).toBeUndefined();
    expect(w.sent.map((m) => m.key)).toContain(zs[4].key);
  });

  it('drops the least recently used puzzles beyond its capacity', () => {
    vi.stubGlobal('Worker', FakeWorker);
    const F = createFocusedLayout(6); // levels L1, L2, ...: every zone distinct
    const c = new ZoneCache(5, F, () => {});
    const w = FakeWorker.last!;
    const answer = (n: number) => {
      const z = F.levelZone(n);
      c.request(z);
      w.reply(z.key, 5);
      return z;
    };
    const first = answer(1);
    const second = answer(2);
    expect(c.get(first)).toBeDefined(); // now the most recent
    for (let n = 3; n <= 1501; n++) answer(n);
    // 1501 puzzles with room for 1500: the oldest unused one goes
    expect(c.get(second)).toBeUndefined();
    expect(c.get(first)).toBeDefined();
    c.ensureCapacity(10); // never below the floor
    answer(1502);
    expect(c.get(first)).toBeDefined();
    expect(c.get(F.levelZone(3))).toBeUndefined();
    c.ensureCapacity(2000); // room to grow when the screen shows more
    for (let n = 1503; n <= 1700; n++) answer(n);
    expect(c.get(F.levelZone(4))).toBeDefined();
  });

  it('falls back to main-thread generation when the worker fails', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    const ready: string[] = [];
    const c = new ZoneCache(5, L, (k) => ready.push(k));
    const w = FakeWorker.last!;
    const zs = [0, 1, 2].map(zoneN);
    zs.forEach((z) => c.request(z));
    w.onerror!();
    vi.runAllTimers();
    expect(ready.sort()).toEqual(zs.map((z) => z.key).sort());
    for (const z of zs) expect(c.get(z)).toEqual(real(5, z));
  });

  it('dispose stops the worker', () => {
    vi.stubGlobal('Worker', FakeWorker);
    const c = new ZoneCache(5, L, () => {});
    c.dispose();
    expect(FakeWorker.last!.terminated).toBe(true);
  });
});
