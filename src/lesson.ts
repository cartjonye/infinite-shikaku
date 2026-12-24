/**
 * The guided first puzzle: one small hand-made Shikaku on the real board, with a line
 * of help that follows what the player does. Everything here is plain logic; main.ts
 * draws it (see "first run" there).
 */
import { t } from './i18n';
import { rectArea, rectContains, rectEq, type Puzzle, type Rect } from './types';

/** 5×5, one solution, no guessing and no 1s. The solution is in teaching order. */
export const LESSON_PUZZLE: Puzzle = {
  size: 5,
  clues: [
    { r: 0, c: 0, v: 4 },
    { r: 0, c: 3, v: 6 },
    { r: 3, c: 0, v: 3 },
    { r: 2, c: 1, v: 6 },
    { r: 2, c: 3, v: 2 },
    { r: 3, c: 4, v: 4 },
  ],
  solution: [
    { r: 0, c: 0, w: 2, h: 2 },
    { r: 0, c: 2, w: 3, h: 2 },
    { r: 2, c: 0, w: 1, h: 3 },
    { r: 2, c: 1, w: 2, h: 3 },
    { r: 2, c: 3, w: 2, h: 1 },
    { r: 3, c: 3, w: 2, h: 2 },
  ],
  needsSearch: false,
};

/** One line on the lesson card: the text `lesson.<id>` of the language files, with its numbers. */
export type LessonLine = { id: 'first' | 'second' | 'fill' | 'misfit' | 'done' | 'tap' | 'empty' | 'several' | 'size'; n?: number; v?: number };
export const say = ({ id, n = 0, v = 0 }: LessonLine): string => t(`lesson.${id}`, { n, v });

export interface LessonStep extends LessonLine {
  id: 'first' | 'second' | 'fill' | 'misfit' | 'done';
  /** what to point at: a rectangle to draw, or (misfit) the number to tap */
  target: Rect | null;
}

const clueIn = (p: Puzzle, q: Rect) => p.clues.find((k) => rectContains(q, k.r, k.c));

/** Where the player is, from the rectangles on the board. */
export function lessonStep(rects: Rect[], p: Puzzle = LESSON_PUZZLE): LessonStep {
  // right size, wrong place: the board can't be finished until it goes
  const wrong = rects.find((q) => !p.solution.some((s) => rectEq(s, q)));
  if (wrong) {
    const k = clueIn(p, wrong)!;
    return { id: 'misfit', v: k.v, target: { r: k.r, c: k.c, w: 1, h: 1 } };
  }
  const next = p.solution.find((s) => !rects.some((q) => rectEq(s, q)));
  if (!next) return { id: 'done', target: null };
  const id = rects.length === 0 ? 'first' : rects.length === 1 ? 'second' : 'fill';
  return { id, v: rectArea(next), target: next };
}

/** Why a drawn rectangle was not placed, or null when it is fine. */
export function lessonProblem(q: Rect, p: Puzzle = LESSON_PUZZLE): LessonLine | null {
  const inside = p.clues.filter((k) => rectContains(q, k.r, k.c));
  const n = rectArea(q);
  if (n === 1) return { id: 'tap' };
  if (!inside.length) return { id: 'empty' };
  if (inside.length > 1) return { id: 'several', n: inside.length };
  return inside[0].v === n ? null : { id: 'size', n, v: inside[0].v };
}
