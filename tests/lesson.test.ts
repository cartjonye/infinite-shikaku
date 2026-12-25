import { describe, expect, it } from 'vitest';
import { LESSON_PUZZLE as P, lessonProblem, lessonStep, say } from '../src/lesson';
import { solve } from '../src/solver';
import { World } from '../src/world';

describe('the lesson puzzle', () => {
  it('has exactly one solution, found without guessing, and it is the stored one', () => {
    const res = solve(P.clues, P.size, P.size, 2);
    expect(res.count).toBe(1);
    expect(res.needsSearch).toBe(false);
    expect(res.solution).toEqual(P.solution);
    for (const q of P.solution) expect(World.classify(P, q)).toBe('ok');
  });
});

describe('lesson steps', () => {
  it('walks from the first rectangle to done, pointing at the next one', () => {
    const ids = P.solution.map((_, i) => lessonStep(P.solution.slice(0, i)));
    expect(ids.map((s) => s.id)).toEqual(['first', 'second', 'fill', 'fill', 'fill', 'fill']);
    ids.forEach((s, i) => expect(s.target).toEqual(P.solution[i]));
    expect(lessonStep(P.solution)).toEqual({ id: 'done', target: null });
  });
  it('accepts any order', () => {
    expect(lessonStep([P.solution[4]])).toMatchObject({ id: 'second', v: 4, target: P.solution[0] });
  });
  it('points at the number of a rectangle that fits its number but not the board', () => {
    const wrong = { r: 0, c: 0, w: 1, h: 4 }; // covers the 4 and the 3
    expect(lessonProblem(wrong)).toEqual({ id: 'several', n: 2 });
    const misfit = { r: 3, c: 3, w: 2, h: 1 };
    expect(lessonProblem(misfit)).toEqual({ id: 'size', n: 2, v: 4 });
    expect(lessonStep([P.solution[0], { r: 1, c: 3, w: 1, h: 2 }])).toEqual({ id: 'misfit', v: 2, target: { r: 2, c: 3, w: 1, h: 1 } });
  });
});

describe('lesson messages', () => {
  it('says why a rectangle was not placed', () => {
    expect(lessonProblem({ r: 0, c: 0, w: 1, h: 1 })).toEqual({ id: 'tap' });
    expect(lessonProblem({ r: 4, c: 1, w: 2, h: 1 })).toEqual({ id: 'empty' });
    expect(lessonProblem(P.solution[0])).toBeNull();
    expect(say({ id: 'size', n: 2, v: 4 })).toBe('That has 2 squares, but the number is 4.');
  });
});
