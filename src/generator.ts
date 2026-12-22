/**
 * Deterministic zone generator. Every zone (zx, zy) of a world seed always
 * produces the same uniquely-solvable puzzle.
 *
 * World zones grow with distance (difficultyFor). Singles levels ask for a target
 * challenge instead: the same generator makes a puzzle, then tuneClues moves its numbers
 * inside their rectangles until the rating is close enough.
 */
import { rate, type Tier } from './rating';
import { hashInts, mulberry32, pickWeighted, randInt, type Rng } from './rng';
import { solve } from './solver';
import type { Clue, Puzzle, Rect } from './types';

export interface Difficulty {
  depth: number;
  maxArea: number;
  /** weight multiplier for tiny (1-2 cell) rectangles */
  smallWeight: number;
  /** how strongly larger areas are preferred */
  bigBias: number;
  /** whether a solution may require guessing (still unique) */
  allowSearch: boolean;
}

export function difficultyFor(depth: number, size: number): Difficulty {
  const t = Math.min(1, (depth - 1) / 33);
  return {
    depth,
    maxArea: Math.max(4, Math.round(size * (0.9 + 0.6 * t))),
    smallWeight: 0.35 - 0.3 * t,
    bigBias: 0.5 + 2.5 * t,
    allowSearch: depth >= 10,
  };
}

/** Greedy random partition of an N×N grid into rectangles. */
function partition(rng: Rng, n: number, d: Difficulty): Rect[] {
  const owner = new Int16Array(n * n).fill(-1);
  const rects: Rect[] = [];
  for (let i = 0; i < n * n; i++) {
    if (owner[i] >= 0) continue;
    const r0 = Math.floor(i / n);
    const c0 = i % n;
    // largest free width on the first row
    let maxW = 0;
    while (c0 + maxW < n && owner[r0 * n + c0 + maxW] < 0) maxW++;
    const options: Rect[] = [];
    const weights: number[] = [];
    for (let w = 1; w <= maxW; w++) {
      for (let h = 1; r0 + h <= n; h++) {
        // row r0+h-1 must be free across w
        let free = true;
        for (let c = c0; c < c0 + w; c++) if (owner[(r0 + h - 1) * n + c] >= 0) free = false;
        if (!free) break;
        const a = w * h;
        if (a > d.maxArea) break;
        // discourage very thin long strips a bit
        const thin = Math.max(w, h) / Math.min(w, h);
        // single cells are a last resort; dominoes are merely discouraged
        let wt = a === 1 ? 0.002 : a === 2 ? d.smallWeight : 1 + d.bigBias * (a / d.maxArea);
        if (thin > 4) wt *= 0.4;
        options.push({ r: r0, c: c0, w, h });
        weights.push(wt);
      }
    }
    const pick = pickWeighted(rng, options, weights);
    for (let r = pick.r; r < pick.r + pick.h; r++)
      for (let c = pick.c; c < pick.c + pick.w; c++) owner[r * n + c] = rects.length;
    rects.push(pick);
  }
  return rects;
}

/**
 * Absorb single cells into a neighbour when the union is still a rectangle
 * within the area cap. Returns the new list (order: reading order of top-left).
 */
function mergeSingles(rects: Rect[], maxArea: number): Rect[] {
  const out = rects.map((q) => ({ ...q }));
  for (let i = 0; i < out.length; i++) {
    const q = out[i];
    if (q.w !== 1 || q.h !== 1) continue;
    let best = -1;
    let bestArea = Infinity;
    for (let j = 0; j < out.length; j++) {
      if (j === i) continue;
      const o = out[j];
      if (o.w * o.h + 1 > maxArea) continue;
      const vertical = o.w === 1 && o.c === q.c && (o.r + o.h === q.r || q.r + 1 === o.r);
      const horizontal = o.h === 1 && o.r === q.r && (o.c + o.w === q.c || q.c + 1 === o.c);
      // prefer the smallest neighbour so pieces stay balanced
      if ((vertical || horizontal) && o.w * o.h < bestArea) {
        best = j;
        bestArea = o.w * o.h;
      }
    }
    if (best < 0) continue;
    const o = out[best];
    if (o.w === 1 && o.c === q.c && (o.r + o.h === q.r || q.r + 1 === o.r)) {
      o.r = Math.min(o.r, q.r);
      o.h += 1;
    } else {
      o.c = Math.min(o.c, q.c);
      o.w += 1;
    }
    out.splice(i, 1);
    i = -1; // restart: merges can enable further merges
  }
  return out;
}

/** How many single cells a zone may contain before the partition is rejected. */
export const singlesBudget = (size: number) => Math.floor((size * size) / 150);

function placeClues(rng: Rng, rects: Rect[]): Clue[] {
  return rects.map((q) => ({
    r: q.r + randInt(rng, 0, q.h - 1),
    c: q.c + randInt(rng, 0, q.w - 1),
    v: q.w * q.h,
  }));
}

export interface ZoneSpec {
  x0: number;
  y0: number;
  size: number;
  /** difficulty driver from the world layout */
  depth: number;
  /** seed by this id instead of position (Singles levels) */
  seedId?: number;
  /** make the puzzle this challenging (see rating.ts) instead of leaving it to depth */
  challenge?: number;
}

function attemptSeed(worldSeed: number, z: ZoneSpec, attempt: number) {
  if (z.seedId !== undefined) return hashInts(worldSeed, 0x5146, z.seedId, z.size * 7919 + attempt, 2);
  return hashInts(worldSeed, z.x0, z.y0, z.size * 7919 + attempt, 2);
}

/** Targeted puzzles all use this depth: a middling mix of piece sizes, solvable without search. */
const TARGET_DEPTH = 9;
/** Close enough to the target, as a share of it. */
export const TARGET_TOLERANCE = 0.08;
/** Partitions tried, and ratings spent on each. Big grids rate slowly, so they get fewer. */
const TARGET_PARTITIONS = 3;
const ratingBudget = (size: number) => (size <= 10 ? 250 : size <= 12 ? 200 : size <= 16 ? 120 : 60);

/** The hardest kind of step a puzzle of this challenge may need: what-ifs only near the top. */
export const tierCap = (challenge: number): Tier => (challenge < 3.5 ? 2 : challenge < 9 ? 3 : 4);

/**
 * Move numbers inside their rectangles, one at a time, keeping each move that brings the
 * rating no further from the target. The rating only finishes puzzles with exactly one
 * solution, so uniqueness is kept. Returns null if no version was solvable within the cap.
 */
function tuneClues(rng: Rng, p: Puzzle, target: number): { clues: Clue[]; challenge: number; miss: number } | null {
  const cap = tierCap(target);
  const measure = (clues: Clue[]) => {
    const r = rate(clues, p.size, cap);
    return { ...r, miss: r.solved ? Math.abs(r.challenge - target) : Infinity };
  };
  let clues = p.clues;
  let best = measure(clues);
  for (let k = 1; k < ratingBudget(p.size) && best.miss > target * TARGET_TOLERANCE; k++) {
    let i = randInt(rng, 0, clues.length - 1);
    // too hard: usually pick on a number that needed more than an obvious step
    if ((!best.solved || best.challenge > target) && rng() < 0.7) {
      const hard = best.tiers.flatMap((t, j) => (t === 1 ? [] : [j]));
      if (hard.length) i = hard[randInt(rng, 0, hard.length - 1)];
    }
    const q = p.solution[i];
    const moved = { r: q.r + randInt(rng, 0, q.h - 1), c: q.c + randInt(rng, 0, q.w - 1), v: clues[i].v };
    if (moved.r === clues[i].r && moved.c === clues[i].c) continue;
    const next = clues.slice();
    next[i] = moved;
    const got = measure(next);
    if (got.miss > best.miss) continue;
    // both unsolved: prefer the one that gets further
    if (!got.solved && got.challenge > best.challenge) continue;
    clues = next;
    best = got;
  }
  return best.solved ? { clues, challenge: best.challenge, miss: best.miss } : null;
}

export function generateZone(worldSeed: number, z: ZoneSpec): Puzzle {
  const { challenge: target } = z;
  if (target === undefined) return generateByDepth(worldSeed, z);
  let best: Puzzle | null = null;
  let bestMiss = Infinity;
  for (let k = 0; k < TARGET_PARTITIONS && bestMiss > target * TARGET_TOLERANCE; k++) {
    const seed = hashInts(worldSeed, 0x7a26, k);
    const base = generateByDepth(seed, { ...z, depth: TARGET_DEPTH });
    const tuned = tuneClues(mulberry32(attemptSeed(seed, z, -1)), base, target);
    if (tuned && tuned.miss < bestMiss) {
      best = { ...base, clues: tuned.clues, challenge: tuned.challenge };
      bestMiss = tuned.miss;
    }
  }
  if (best) return best;
  // never solvable within the cap (not seen in practice): an untuned puzzle, still unique
  const base = generateByDepth(worldSeed, { ...z, depth: TARGET_DEPTH });
  return { ...base, challenge: rate(base.clues, base.size).challenge };
}

function generateByDepth(worldSeed: number, z: ZoneSpec): Puzzle {
  const n = z.size;
  const base = difficultyFor(z.depth, n);
  for (let attempt = 0; attempt < 4000; attempt++) {
    // relax constraints gradually if we struggle
    const d: Difficulty =
      attempt < 1500 ? base : { ...base, maxArea: Math.max(4, base.maxArea - Math.floor(attempt / 1500)) };
    const rng = mulberry32(attemptSeed(worldSeed, z, attempt));
    const rects = mergeSingles(partition(rng, n, d), d.maxArea);
    if (rects.length < 3) continue;
    let singles = 0;
    for (const q of rects) if (q.w === 1 && q.h === 1) singles++;
    if (singles > singlesBudget(n) + Math.floor(attempt / 300)) continue;
    for (let place = 0; place < 6; place++) {
      const clues = placeClues(rng, rects);
      const res = solve(clues, n, n, 2);
      if (res.count !== 1) continue;
      if (res.needsSearch && !d.allowSearch) continue;
      return { size: n, clues, solution: res.solution!, needsSearch: res.needsSearch };
    }
  }
  // Unreachable in practice: a grid of 1x1 rectangles is always unique.
  const clues: Clue[] = [];
  const solution: Rect[] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      clues.push({ r, c, v: 1 });
      solution.push({ r, c, w: 1, h: 1 });
    }
  return { size: n, clues, solution, needsSearch: false };
}
