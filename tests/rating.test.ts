import { describe, expect, it } from 'vitest';
import { TARGET_TOLERANCE, generateZone } from '../src/generator';
import { FOCUSED_SIZES } from '../src/layouts';
import { CHALLENGE_RANGE, clampChallenge, rate, tierCap } from '../src/rating';
import type { Clue } from '../src/types';
import { bruteCount, isValidTiling } from './helpers';

const make = (size: number, challenge: number, id: number) =>
  generateZone(321, { x0: 0, y0: 0, size, depth: 1, seedId: id, challenge });

/** One 10×10 answer with its 19 numbers placed two ways. */
const parse = (rows: string[]): Clue[] =>
  rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [{ r, c, v: Number(ch) }])));
const GENTLE = parse(['6...6..3.8', '..........', '8.339.....', '..........', '.........2', '..........', '6..44.5..6', '..49......', '..........', '..3....7.4']);
const EXPERT = parse(['....6.....', '.6.....3..', '8.33.....8', '..........', '.....9...2', '.......7.6', '...44.5...', '..........', '.64.....4.', '3....9....']);
/** 8x8 boards from a playtest, as [felt easier, felt harder]; both in a pair have the same answer (one is turned). */
const PLAYTEST_PAIRS = [
  [
    ['.....6.4', '........', '........', '.67.....', '....8454', '.8..46..', '........', '...2....'],
    ['.8..6...', '........', '..7....6', '..4.....', '2...8...', '...4....', '6....5..', '4.....4.'],
  ],
  [
    ['.8..4..3', '......6.', '..4.6...', '..64....', '3.......', '.....4.5', '......2.', '24..3...'],
    ['2..3....', '..6.....', '4....4..', '3...4.8.', '......4.', '.4..6...', '2.6.....', '.5.....3'],
  ],
  [
    ['........', '4.26....', '........', '...84.8.', '.....8..', '.4..4.2.', '...3.6..', '2.3.....'],
    ['...8.2..', '.......6', '..4..4..', '6......3', '......3.', '.2......', '........', '4.8.8.42'],
  ],
  [
    ['4..6...6', '........', '3...5...', '28......', '.......2', '.23..8..', '.4......', '26.....3'],
    ['.6..2.3.', '........', '.....8..', '.65....6', '...8....', '.....3..', '..3...4.', '4..2.2.2'],
  ],
];

describe('rating', () => {
  it('tells apart two puzzles with the same size, numbers and answer', () => {
    const sorted = (cs: Clue[]) => cs.map((c) => c.v).sort();
    expect(sorted(GENTLE)).toEqual(sorted(EXPERT));
    const easy = rate(GENTLE, 10);
    const hard = rate(EXPERT, 10);
    expect(easy.solved && hard.solved).toBe(true);
    expect(easy.tiers.every((t) => t === 1)).toBe(true);
    expect(hard.tiers.filter((t) => t >= 3).length).toBe(6);
    expect(hard.challenge).toBeGreaterThan(easy.challenge * 2);
  });

  it('gives up, without claiming a solution, when there are two', () => {
    const r = rate([{ r: 0, c: 0, v: 2 }, { r: 1, c: 1, v: 2 }], 2);
    expect(r.solved).toBe(false);
    expect(r.tiers).toEqual([0, 0]);
  });

  it('respects the highest step allowed', () => {
    expect(rate(EXPERT, 10, 1).solved).toBe(false);
    expect(rate(EXPERT, 10, 2).solved).toBe(false);
    expect(rate(GENTLE, 10, 1).solved).toBe(true);
  });

  it('clamps to what a size allows and leaves unknown sizes alone', () => {
    expect(clampChallenge(6, 99)).toBe(CHALLENGE_RANGE[6].max);
    expect(clampChallenge(24, 1)).toBe(CHALLENGE_RANGE[24].min);
    expect(clampChallenge(7, 99)).toBe(99);
  });

  it('agrees with the first paired playtest: same answer, and the second board of each pair felt harder', () => {
    for (const [easier, harder] of PLAYTEST_PAIRS) {
      const [a, b] = [easier, harder].map((rows) => rate(parse(rows), 8));
      expect(a.solved && b.solved).toBe(true);
      expect(b.challenge).toBeGreaterThan(a.challenge * 1.05);
    }
  });
});

describe('puzzles made to a target challenge', () => {
  for (const size of FOCUSED_SIZES) {
    const { min, max } = CHALLENGE_RANGE[size];
    it(`${size}x${size}: hits easy, middle and hard targets, with one solution and no harder step than allowed`, () => {
      const N = size <= 12 ? 8 : 3;
      let hits = 0;
      for (const target of [min, (min + max) / 2, max])
        for (let i = 1; i <= N; i++) {
          const p = make(size, target, i);
          expect(bruteCount(p.clues, size)).toBe(1);
          expect(isValidTiling(p.clues, p.solution, size)).toBe(true);
          const r = rate(p.clues, size, tierCap(size, target));
          expect(r.solved).toBe(true);
          expect(r.challenge).toBe(p.challenge);
          if (Math.abs(r.challenge - target) <= target * TARGET_TOLERANCE) hits++;
        }
      expect(hits / (3 * N)).toBeGreaterThanOrEqual(0.85);
    }, 60000);
  }

  it('is deterministic', () => expect(make(10, 9, 4)).toEqual(make(10, 9, 4)));
});
