/** Shared test fixtures: in-memory storage, a fake native store, and an independent Shikaku tiler. */
import type { NativeStore } from '../src/kv';
import type { Clue, Rect } from '../src/types';

/** A complete in-memory localStorage. `m` is the backing map, for direct inspection. */
export function memStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}
export type MemStorage = ReturnType<typeof memStorage>;

/** The storage every test file starts with (installed by tests/setup.ts, emptied before each test). */
export const storage: MemStorage = ((globalThis as any).__testStorage ??= memStorage());
export const mem = storage.m;

/** Make localStorage this object until the next test (setup.ts puts the shared one back). */
export function useStorage(s: unknown) {
  (globalThis as any).localStorage = s;
}

/** A localStorage that fails like Safari private mode or a full quota: every call throws. */
export function throwingStorage() {
  const fail = () => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  };
  return {
    getItem: fail,
    setItem: fail,
    removeItem: fail,
    clear: fail,
    key: fail,
    get length(): number {
      return fail();
    },
  };
}

/** A fake Capacitor Preferences that records every call; `failNext` makes the next writes reject. */
export function fakeNative(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const calls: string[] = [];
  let failures = 0;
  const maybeFail = () => {
    if (failures > 0) {
      failures--;
      throw new Error('native write failed');
    }
  };
  const store: NativeStore = {
    keys: async () => ({ keys: [...data.keys()] }),
    get: async ({ key }) => ({ value: data.get(key) ?? null }),
    set: async ({ key, value }) => {
      calls.push(`set ${key}`);
      maybeFail();
      data.set(key, value);
    },
    remove: async ({ key }) => {
      calls.push(`remove ${key}`);
      maybeFail();
      data.delete(key);
    },
  };
  return {
    store,
    data,
    calls,
    failNext(n = 1) {
      failures = n;
    },
  };
}

/**
 * Independent check of the solver: a plain exhaustive tiler that shares no code with it.
 * It fills the first empty cell (reading order) with every rectangle anchored there that
 * holds exactly one clue of matching area. Counts solutions up to `limit`.
 */
export function bruteCount(clues: Clue[], rows: number, cols = rows, limit = 2): number {
  if (clues.reduce((s, k) => s + k.v, 0) !== rows * cols) return 0;
  const clueAt = new Int16Array(rows * cols).fill(-1);
  clues.forEach((k, i) => (clueAt[k.r * cols + k.c] = i));
  const used = new Uint8Array(rows * cols);
  let count = 0;
  const rec = (from: number) => {
    if (count >= limit) return;
    let i = from;
    while (i < rows * cols && used[i]) i++;
    if (i === rows * cols) {
      count++;
      return;
    }
    const r0 = Math.floor(i / cols);
    const c0 = i % cols;
    let maxW = 0;
    while (c0 + maxW < cols && !used[r0 * cols + c0 + maxW]) maxW++;
    for (let w = 1; w <= maxW; w++) {
      let clue = -1;
      let bad = false;
      for (let h = 1; r0 + h <= rows && !bad; h++) {
        const r = r0 + h - 1;
        for (let c = c0; c < c0 + w; c++) {
          if (used[r * cols + c]) bad = true;
          const k = clueAt[r * cols + c];
          if (k >= 0) {
            if (clue >= 0) bad = true;
            clue = k;
          }
        }
        if (bad) break;
        if (clue < 0) continue;
        const area = w * h;
        if (area > clues[clue].v) break;
        if (area !== clues[clue].v) continue;
        for (let rr = r0; rr < r0 + h; rr++) for (let c = c0; c < c0 + w; c++) used[rr * cols + c] = 1;
        rec(i + 1);
        for (let rr = r0; rr < r0 + h; rr++) for (let c = c0; c < c0 + w; c++) used[rr * cols + c] = 0;
        if (count >= limit) return;
      }
    }
  };
  rec(0);
  return count;
}

/** True when the rectangles cover the rows x cols grid exactly once, each holding exactly its own clue. */
export function isValidTiling(clues: Clue[], rects: Rect[], rows: number, cols = rows): boolean {
  if (rects.length !== clues.length) return false;
  const cover = new Uint8Array(rows * cols);
  for (let i = 0; i < rects.length; i++) {
    const q = rects[i];
    if (q.r < 0 || q.c < 0 || q.r + q.h > rows || q.c + q.w > cols) return false;
    if (q.w * q.h !== clues[i].v) return false;
    const inside = clues.filter((k) => k.r >= q.r && k.r < q.r + q.h && k.c >= q.c && k.c < q.c + q.w);
    if (inside.length !== 1 || inside[0] !== clues[i]) return false;
    for (let r = q.r; r < q.r + q.h; r++) for (let c = q.c; c < q.c + q.w; c++) if (cover[r * cols + c]++) return false;
  }
  return cover.every((x) => x === 1);
}
