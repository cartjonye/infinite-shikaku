/**
 * The player's profile: all-time statistics across every mode and play style.
 * Kept apart from the saves, so deleting or restarting a save never loses them,
 * and Time Attack and Survival solves count too.
 */
import { kv } from './kv';
import { MODE_NAMES, type ModeId } from './layouts';
import { PREFIX, SCHEMA, clearSave, loadSave, modeOptionsList, type SizeStats } from './storage';
import { clearSurvival, type RunStyle } from './runs';

export type PlayStyle = 'infinity' | RunStyle;

export interface Profile {
  /** storage schema (SCHEMA) */
  v: string;
  /** when the profile started counting */
  since: number;
  zonesSolved: number;
  /** cells of every solved zone (size²), in cells */
  area: number;
  /** sum of the solve timers of all solved zones */
  totalSolveMs: number;
  /** time spent playing: Infinity play time plus the time of every run */
  totalPlayMs: number;
  /** per grid size (key = side length) */
  bySize: Record<string, SizeStats>;
  /** zones solved per play style */
  byStyle: Record<PlayStyle, number>;
  /** finished runs per run style */
  runs: Record<RunStyle, number>;
}

const PROFILE_KEY = `${PREFIX}profile`;
const ALL_MODES = Object.keys(MODE_NAMES) as ModeId[];

export const emptyProfile = (): Profile => ({
  v: SCHEMA,
  since: Date.now(),
  zonesSolved: 0,
  area: 0,
  totalSolveMs: 0,
  totalPlayMs: 0,
  bySize: {},
  byStyle: { infinity: 0, timeattack: 0, survival: 0 },
  runs: { timeattack: 0, survival: 0 },
});

/** A first profile built from the stats already in the player's saves. */
function seedFromSaves(): Profile {
  const p = emptyProfile();
  for (const mode of ALL_MODES)
    for (const opts of modeOptionsList(mode)) {
      const d = loadSave(mode, opts);
      if (!d) continue;
      const st = d.stats;
      p.zonesSolved += st.zonesSolved;
      p.byStyle.infinity += st.zonesSolved;
      p.totalSolveMs += st.totalSolveMs;
      p.totalPlayMs += st.totalPlayMs;
      for (const [n, b] of Object.entries(st.bySize)) {
        p.area += Number(n) * Number(n) * b.solved;
        const t = (p.bySize[n] ??= { solved: 0, totalMs: 0, bestMs: null });
        t.solved += b.solved;
        t.totalMs += b.totalMs;
        if (b.bestMs !== null) t.bestMs = t.bestMs === null ? b.bestMs : Math.min(t.bestMs, b.bestMs);
      }
    }
  return p;
}

let cache: Profile | null = null;
/** play time not yet written to storage */
let pendingMs = 0;

function read(): Profile | null {
  try {
    const raw = kv.get(PROFILE_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (!d || d.v !== SCHEMA || typeof d.zonesSolved !== 'number') return null;
    const e = emptyProfile();
    return {
      ...e,
      ...d,
      bySize: d.bySize ?? {},
      byStyle: { ...e.byStyle, ...d.byStyle },
      runs: { ...e.runs, ...d.runs },
    };
  } catch {
    return null;
  }
}
function write(p: Profile) {
  try {
    kv.set(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* the game still runs without saving */
  }
}

/** The profile, created from the existing saves the first time. */
export function loadProfile(): Profile {
  if (cache) return cache;
  cache = read();
  if (!cache) {
    cache = seedFromSaves();
    write(cache);
  }
  return cache;
}

/** Write any play time counted since the last write. */
export function flushProfile() {
  if (!pendingMs) return;
  const p = loadProfile();
  p.totalPlayMs += pendingMs;
  pendingMs = 0;
  write(p);
}

/** Count play time; it is written with the next flush. */
export function addPlayTime(ms: number) {
  if (ms > 0) pendingMs += ms;
}

/** Credit a solved zone. Returns true when it beats the all-time best for its size. */
export function recordSolve(style: PlayStyle, size: number, ms: number): boolean {
  const p = loadProfile();
  p.zonesSolved++;
  p.area += size * size;
  p.totalSolveMs += ms;
  p.byStyle[style]++;
  const b = (p.bySize[size] ??= { solved: 0, totalMs: 0, bestMs: null });
  const isBest = b.solved > 0 && (b.bestMs === null || ms < b.bestMs);
  b.solved++;
  b.totalMs += ms;
  b.bestMs = b.bestMs === null ? ms : Math.min(b.bestMs, ms);
  p.totalPlayMs += pendingMs;
  pendingMs = 0;
  write(p);
  return isBest;
}

export function recordRunEnd(style: RunStyle) {
  const p = loadProfile();
  p.runs[style]++;
  write(p);
}

/** Delete statistics: start counting from zero (saves and worlds are kept). */
export function deleteStatistics() {
  pendingMs = 0;
  cache = emptyProfile();
  write(cache);
}

/** Reset progress: delete every Infinity save and every Survival run in progress. Statistics are kept. */
export function resetProgress() {
  for (const mode of ALL_MODES)
    for (const opts of modeOptionsList(mode)) {
      clearSave(mode, opts);
      clearSurvival(mode, opts);
    }
}

/** Tests only: forget the in-memory copy. */
export function _resetProfileCache() {
  cache = null;
  pendingMs = 0;
}
