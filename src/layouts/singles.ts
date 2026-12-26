/**
 * The Singles family: one Shikaku at a time, level after level.
 *
 * - Classic: a 10-level pattern of grid sizes per difficulty, repeating forever.
 * - Focused: every level is the grid size the player picked.
 *
 * Difficulty is thinking per number (see rating.ts), not grid size. Every 10 levels climb,
 * ease off at level 6 and peak at level 10; the next 10 do the same a step higher, up to
 * what the grid size allows. Levels sit in a row along the
 * x axis, centred on the same line with a gap between them, so moving to the next level
 * is a straight horizontal slide. Positions are purely visual: zone keys ("L7") and
 * puzzle seeds come from the level number. Only the current level is drawn, plus the
 * previous one while a slide runs (fading out as the next one fades in).
 */
import { t } from '../i18n';
import { CHALLENGE_RANGE, clampChallenge } from '../rating';
import type { ModeId, WorldLayout, Zone } from './types';
import { ZonePool } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

/** Classic: grid size of levels 1 to 10; the pattern repeats from level 11. */
export const CLASSIC_PATTERNS: Record<Difficulty, number[]> = {
  easy: [6, 6, 8, 6, 8, 6, 6, 8, 8, 8],
  medium: [8, 8, 10, 8, 10, 8, 8, 10, 10, 10],
  hard: [10, 10, 12, 10, 12, 10, 10, 12, 12, 12],
  expert: [12, 12, 15, 12, 15, 12, 12, 15, 15, 15],
};
/** Classic: the middle challenge of each difficulty's first 10 levels. */
const CLASSIC_CHALLENGE: Record<Difficulty, number> = { easy: 5, medium: 7.4, hard: 10.4, expert: 14 };
/** Challenge of levels 1 to 10 against the middle: climb, ease off at 6, peak at 10. */
const LOOP = [0.9, 0.95, 1, 1.03, 1.06, 0.88, 0.97, 1.03, 1.07, 1.14];
const loopFactor = (level: number) => LOOP[(level - 1) % 10];
/** How many times the 10-level loop has been finished before this level, up to a cap. */
const loopsDone = (level: number, cap: number) => Math.min(cap, Math.floor((level - 1) / 10));

/** Classic: each finished loop adds 4%, up to 20%. */
export const classicChallenge = (d: Difficulty, level: number) =>
  clampChallenge(classicLevelSize(d, level), CLASSIC_CHALLENGE[d] * loopFactor(level) * (1 + 0.04 * loopsDone(level, 5)));

/** Focused: from the size's easiest to its hardest in five loops, then it stays there. */
export function focusedChallenge(size: number, level: number): number | undefined {
  const range = CHALLENGE_RANGE[size];
  if (!range) return undefined; // the guided first puzzle's 5×5 board, which is hand-made
  const { min, max } = range;
  return clampChallenge(size, (min + ((max - min) * loopsDone(level, 4)) / 4) * loopFactor(level));
}

/** Focused: the grid sizes a player can pick. */
export const FOCUSED_SIZES = [6, 8, 10, 12, 15, 16, 18, 20, 24];

export const classicLevelSize = (d: Difficulty, level: number) => CLASSIC_PATTERNS[d][(level - 1) % 10];

/** cells between levels on the board; purely visual (keys and seeds don't depend on it) */
const GAP = 4;

/** Saved key of a level. */
export const levelKey = (level: number) => `L${level}`;
const parseLevelKey = (key: string) => {
  const m = /^L(\d+)$/.exec(key);
  return m ? Number(m[1]) : 0;
};

export interface SinglesLayout extends WorldLayout {
  sizeOf(level: number): number;
  /** 1-based level of a zone, or 0 for cells between levels */
  levelOf(z: Zone): number;
  levelZone(level: number): Zone;
  current(): number;
  /** show this level, without a transition */
  setCurrent(level: number): void;
  /** slide to this level: the current one fades out as the new one fades in */
  slideTo(level: number, t0: number, dur: number): void;
  /** stop drawing the previous level once the slide has finished */
  endSlide(): void;
}

interface SinglesSpec {
  mode: ModeId;
  sizeOf(level: number): number;
  challengeOf(level: number): number | undefined;
}

function createSinglesLayout(spec: SinglesSpec): SinglesLayout {
  const voids = new ZonePool();
  const starts: number[] = [0]; // starts[i] = x0 of level i + 1
  const zones: Zone[] = [];
  const levelByKey = new Map<string, number>();
  const ensure = (level: number) => {
    while (zones.length < level) {
      const n = zones.length + 1;
      const size = spec.sizeOf(n);
      const x0 = starts[n - 1];
      const z: Zone = { key: levelKey(n), x0, y0: -Math.floor(size / 2), size, seedId: n };
      zones.push(z);
      levelByKey.set(z.key, n);
      starts.push(x0 + size + GAP);
    }
  };
  const levelZone = (level: number) => {
    ensure(level);
    return zones[level - 1];
  };
  let current = 1;
  let slide: { from: number; t0: number; dur: number } | null = null;

  const zoneAtCell = (x: number, y: number): Zone => {
    if (x >= 0) {
      while (starts[starts.length - 1] <= x) ensure(zones.length + 1);
      let lo = 0;
      let hi = zones.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (zones[mid].x0 <= x) lo = mid;
        else hi = mid - 1;
      }
      const z = zones[lo];
      if (x < z.x0 + z.size && y >= z.y0 && y < z.y0 + z.size) return z;
    }
    // between levels: an inert cell that is never drawn or opened
    return voids.get(1, x, y);
  };
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const levelNumber = (z: Zone) => levelByKey.get(z.key) ?? 1;

  return {
    mode: spec.mode,
    sizeOf: spec.sizeOf,
    origin: levelZone(1),
    get centre(): [number, number] {
      const z = levelZone(current);
      return [z.x0 + z.size / 2, z.y0 + z.size / 2];
    },
    zoneAtCell,
    zonesInRect(x0, y0, x1, y1) {
      const shown = slide ? [levelZone(slide.from), levelZone(current)] : [levelZone(current)];
      return shown.filter((z) => !(z.x0 + z.size < x0 || z.x0 > x1 || z.y0 + z.size < y0 || z.y0 > y1));
    },
    depthFor: levelNumber,
    challengeFor: (z) => spec.challengeOf(levelNumber(z)),
    label: (z) => t('level', { n: levelNumber(z) }),
    expansionBanner: false,
    unlockRule: 'sequence',
    next: (z) => {
      const n = levelByKey.get(z.key);
      return n ? levelZone(n + 1) : null;
    },
    prev: (z) => {
      const n = levelByKey.get(z.key);
      return n && n > 1 ? levelZone(n - 1) : null;
    },
    zoneByKey: (key) => {
      const n = parseLevelKey(key);
      return n > 0 ? levelZone(n) : null;
    },
    // the finished level fades out over the second half of the slide; the next one
    // fades in over the first half, so nothing pops in or out on wide screens
    alphaFor(z, now) {
      if (!slide) return 1;
      const t = (now - slide.t0) / slide.dur;
      const n = levelByKey.get(z.key);
      if (n === slide.from) return clamp(2 - 2 * t);
      if (n === current) return clamp(2 * t);
      return 1;
    },
    animating: () => !!slide,
    levelOf: (z) => levelByKey.get(z.key) ?? 0,
    levelZone,
    current: () => current,
    setCurrent(level) {
      current = Math.max(1, level);
      slide = null;
    },
    slideTo(level, t0, dur) {
      const next = Math.max(1, level);
      slide = next !== current ? { from: current, t0, dur } : null;
      current = next;
    },
    endSlide() {
      slide = null;
    },
  };
}

/** Singles Classic: grid sizes follow the difficulty's 10-level pattern. */
export function createClassicLayout(difficulty: Difficulty): SinglesLayout {
  return createSinglesLayout({
    mode: 'classic',
    sizeOf: (n) => classicLevelSize(difficulty, n),
    challengeOf: (n) => classicChallenge(difficulty, n),
  });
}

/** Singles Focused: every level is the chosen size. */
export function createFocusedLayout(size: number): SinglesLayout {
  return createSinglesLayout({ mode: 'focused', sizeOf: () => size, challengeOf: (n) => focusedChallenge(size, n) });
}
