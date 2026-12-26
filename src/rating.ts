/**
 * How hard a puzzle is for a person, whatever its size.
 *
 * A step-by-step solver plays the puzzle the way a person would, always taking the
 * easiest step on the board:
 *
 *   1 obvious    only one rectangle fits this number
 *   2 reach      some cell can only be covered by this number, which leaves one rectangle
 *   3 reasoning  comparing numbers rules rectangles out, and those have to be remembered
 *   4 what-if    trying a rectangle in the head breaks something straight away
 *
 * `challenge` is the average thinking cost per number, so a big easy grid is long, not
 * hard. The costs in COST are estimates checked against a few paired playtests, not fitted
 * to measured play times.
 *
 * Singles puzzles are generated to a target challenge, so changing anything here changes
 * existing worlds (see tests/golden.test.ts). Use only + - * / so that every device
 * computes the same rating.
 */
import { candidatesFor } from './solver';
import type { Clue } from './types';

export type Tier = 1 | 2 | 3 | 4;

export interface Rating {
  /** average thinking cost per number */
  challenge: number;
  /** false when the steps above, up to the highest allowed tier, cannot finish the puzzle */
  solved: boolean;
  /** the step that placed each clue; 0 when it was never placed */
  tiers: (Tier | 0)[];
}

const COST = {
  tier: [0, 1.5, 4, 10, 20],
  /** a number the steps above cannot place */
  stuck: 40,
  /**
   * Per rectangle that fits the number at the start. In playtest pairs that shared an
   * answer, the board with more room around its numbers felt harder every time.
   */
  fit: 0.8,
  /** looking for the next step: more when few numbers can be placed */
  scan: 0.5,
  /** a person searches about this many numbers at a time, not the whole board */
  scanWindow: 16,
  /** per rectangle ruled out and remembered on the way */
  remember: 0.5,
};

/** Every clue with its possible rectangles, as flat lists that boards share. */
interface Model {
  cells: number;
  clues: number;
  /** candidate -> its cells, and the clue it belongs to */
  candCells: number[][];
  candClue: number[];
  /** clue -> its candidates; cell -> candidates covering it */
  byClue: number[][];
  byCell: number[][];
}

function buildModel(clues: Clue[], n: number): Model {
  const m: Model = {
    cells: n * n,
    clues: clues.length,
    candCells: [],
    candClue: [],
    byClue: [],
    byCell: Array.from({ length: n * n }, () => []),
  };
  candidatesFor(clues, n, n).forEach((rects, clue) => {
    m.byClue.push([]);
    for (const q of rects) {
      const id = m.candCells.length;
      const cells: number[] = [];
      for (let r = q.r; r < q.r + q.h; r++)
        for (let c = q.c; c < q.c + q.w; c++) {
          cells.push(r * n + c);
          m.byCell[r * n + c].push(id);
        }
      m.candCells.push(cells);
      m.candClue.push(clue);
      m.byClue[clue].push(id);
    }
  });
  return m;
}

/** What is still possible, with an undo log so a what-if costs nothing to take back. */
class Board {
  alive: Uint8Array;
  /** clue -> candidates left */
  left: Int32Array;
  placed: Uint8Array;
  covered: Uint8Array;
  /** cell -> how many unplaced clues can cover it, and the sum of their indexes (the clue itself when one) */
  reach: Int32Array;
  reachSum: Int32Array;
  /** clue * cells + cell -> how many of the clue's candidates cover the cell */
  private hits: Int16Array;
  private log: number[] | null = null;
  /** a clue has no rectangle left, or a cell can no longer be covered */
  broken = false;

  constructor(readonly m: Model) {
    this.alive = new Uint8Array(m.candCells.length).fill(1);
    this.left = Int32Array.from(m.byClue, (l) => l.length);
    this.placed = new Uint8Array(m.clues);
    this.covered = new Uint8Array(m.cells);
    this.reach = new Int32Array(m.cells);
    this.reachSum = new Int32Array(m.cells);
    this.hits = new Int16Array(m.clues * m.cells);
    for (let id = 0; id < m.candCells.length; id++) this.count(id, 1);
  }

  private count(id: number, by: 1 | -1) {
    const clue = this.m.candClue[id];
    for (const cell of this.m.candCells[id]) {
      const h = clue * this.m.cells + cell;
      const before = this.hits[h];
      this.hits[h] = before + by;
      if (before !== 0 && before + by !== 0) continue;
      this.reach[cell] += by;
      this.reachSum[cell] += by * clue;
      if (this.reach[cell] === 0 && !this.covered[cell]) this.broken = true;
    }
  }

  remove(id: number) {
    const clue = this.m.candClue[id];
    this.alive[id] = 0;
    this.left[clue]--;
    this.count(id, -1);
    if (this.left[clue] === 0 && !this.placed[clue]) this.broken = true;
    this.log?.push(id);
  }

  place(id: number) {
    const { m } = this;
    const clue = m.candClue[id];
    this.placed[clue] = 1;
    for (const cell of m.candCells[id]) this.covered[cell] = 1;
    for (const o of m.byClue[clue]) if (this.alive[o]) this.remove(o);
    for (const cell of m.candCells[id]) for (const o of m.byCell[cell]) if (this.alive[o]) this.remove(o);
  }

  /** Would placing this rectangle break the board at once? Leaves the board as it was. */
  breaks(id: number): boolean {
    this.log = [];
    this.place(id);
    const result = this.broken;
    const log = this.log;
    this.log = null;
    for (const o of log) {
      this.alive[o] = 1;
      this.left[this.m.candClue[o]]++;
      this.count(o, 1);
    }
    this.placed[this.m.candClue[id]] = 0;
    for (const cell of this.m.candCells[id]) this.covered[cell] = 0;
    this.broken = false;
    return result;
  }

  /** Unplaced clues with exactly one rectangle left, as candidate ids. */
  singles(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.m.clues; i++)
      if (!this.placed[i] && this.left[i] === 1) out.push(this.m.byClue[i].find((id) => this.alive[id])!);
    return out;
  }

  /** Clue -> the uncovered cells that only it can cover. */
  soleCells(): Map<number, number[]> {
    const out = new Map<number, number[]>();
    for (let cell = 0; cell < this.m.cells; cell++) {
      if (this.covered[cell] || this.reach[cell] !== 1) continue;
      const clue = this.reachSum[cell];
      const list = out.get(clue);
      if (list) list.push(cell);
      else out.set(clue, [cell]);
    }
    return out;
  }

  /** The clue's candidates that cover all of these cells. */
  covering(clue: number, cells: number[]): number[] {
    return this.m.byClue[clue].filter((id) => this.alive[id] && cells.every((c) => this.m.candCells[id].includes(c)));
  }

  /** One round of comparing numbers. Returns how many rectangles it ruled out. */
  compare(): number {
    const { m } = this;
    let removed = 0;
    // a cell only one clue can cover: its other rectangles go
    for (const [clue, cells] of this.soleCells()) {
      const keep = this.covering(clue, cells);
      for (const id of m.byClue[clue])
        if (this.alive[id] && !keep.includes(id)) {
          this.remove(id);
          removed++;
        }
    }
    // a cell in every rectangle of one clue is reserved: other clues can't use it
    const owner = new Int32Array(m.cells).fill(-1);
    for (let i = 0; i < m.clues; i++) {
      if (this.placed[i] || this.left[i] === 0) continue;
      const first = m.byClue[i].find((id) => this.alive[id])!;
      for (const cell of m.candCells[first]) if (this.hits[i * m.cells + cell] === this.left[i]) owner[cell] = i;
    }
    for (let id = 0; id < m.candCells.length; id++) {
      const clue = m.candClue[id];
      if (!this.alive[id] || !m.candCells[id].some((c) => owner[c] >= 0 && owner[c] !== clue)) continue;
      this.remove(id);
      removed++;
    }
    return removed;
  }
}

/** Rate an n×n puzzle, using steps up to `maxTier`. */
export function rate(clues: Clue[], n: number, maxTier: Tier = 4): Rating {
  const K = clues.length;
  const m = buildModel(clues, n);
  /** what the board shows, and that plus everything ruled out and remembered */
  const seen = new Board(m);
  const known = new Board(m);
  const tiers: (Tier | 0)[] = new Array(K).fill(0);
  let cost = 0;
  let done = 0;
  let remembered = 0;
  let whatIf = false;
  let at = { r: 0, c: 0 };

  /** Place the option nearest the last one, as a person working across the board would. */
  const commit = (tier: Tier, options: number[]) => {
    let best = options[0];
    let bestD = Infinity;
    for (const id of options) {
      const k = clues[m.candClue[id]];
      const d = Math.abs(k.r - at.r) + Math.abs(k.c - at.c);
      if (d < bestD) {
        best = id;
        bestD = d;
      }
    }
    const clue = m.candClue[best];
    const look = Math.min(COST.scanWindow, K - done);
    cost +=
      COST.tier[tier] +
      COST.fit * m.byClue[clue].length +
      COST.scan * (look / Math.min(look, options.length) - 1) +
      COST.remember * remembered;
    tiers[clue] = tier;
    at = clues[clue];
    remembered = 0;
    whatIf = false;
    seen.place(best);
    known.place(best);
    done++;
  };

  /** Rule out one rectangle or more by trying each in the head, shortest lists first. */
  const tryWhatIf = (): boolean => {
    const order = clues.map((_, i) => i).filter((i) => !known.placed[i]);
    order.sort((a, b) => known.left[a] - known.left[b] || a - b);
    for (const i of order) {
      const out = m.byClue[i].filter((id) => known.alive[id] && known.breaks(id));
      if (!out.length) continue;
      out.forEach((id) => known.remove(id));
      remembered += out.length;
      whatIf = true;
      return true;
    }
    return false;
  };

  while (done < K) {
    const obvious = seen.singles();
    if (obvious.length) {
      commit(1, obvious);
      continue;
    }
    if (maxTier < 2) break;
    const byReach: number[] = [];
    for (const [clue, cells] of seen.soleCells()) {
      const fits = seen.covering(clue, cells);
      if (fits.length === 1) byReach.push(fits[0]);
    }
    if (byReach.length) {
      commit(2, byReach);
      continue;
    }
    if (maxTier < 3) break;
    let options = known.singles();
    while (!options.length) {
      const removed = known.compare();
      if (!removed) break;
      remembered += removed;
      options = known.singles();
    }
    if (options.length) {
      commit(whatIf ? 4 : 3, options);
      continue;
    }
    if (maxTier < 4 || !tryWhatIf()) break;
  }
  cost += COST.stuck * (K - done);
  return { challenge: cost / K, solved: done === K, tiers };
}

// ---------- what each grid size allows ----------

/**
 * Per grid size: the easiest and hardest challenge the generator reliably reaches, and
 * the usual challenge of an untargeted puzzle (the middle one of 200).
 */
export const CHALLENGE_RANGE: Record<number, { min: number; max: number; usual: number }> = {
  6: { min: 3.6, max: 8.8, usual: 5.6 },
  8: { min: 4.4, max: 11.5, usual: 7.1 },
  10: { min: 5.6, max: 14, usual: 9.2 },
  12: { min: 6.6, max: 16, usual: 10.2 },
  15: { min: 8.2, max: 18.5, usual: 12.7 },
  16: { min: 8.2, max: 19, usual: 12.5 },
  18: { min: 9.5, max: 19.5, usual: 13.6 },
  20: { min: 10.4, max: 20.5, usual: 14.9 },
  24: { min: 11.6, max: 22, usual: 16.6 },
};

/** The hardest kind of step a puzzle of this challenge may need: what-ifs only near the top of its size. */
export function tierCap(size: number, challenge: number): Tier {
  const share = challenge / (CHALLENGE_RANGE[size]?.usual ?? challenge);
  return share < 0.75 ? 2 : share < 1.35 ? 3 : 4;
}

/** Keep a wished-for challenge within what this grid size allows. */
export function clampChallenge(size: number, challenge: number): number {
  const r = CHALLENGE_RANGE[size];
  return r ? Math.min(r.max, Math.max(r.min, challenge)) : challenge;
}
