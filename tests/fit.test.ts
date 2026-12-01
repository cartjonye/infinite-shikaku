import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitText } from '../src/fit';

/**
 * A stand-in element whose text width grows with its font size: `natural` px wide at
 * the 20 px stylesheet size on one line, `wrapped` px when it may wrap (longest word).
 */
function fakeText(o: { box: number; natural: number; wrapped?: number; mayWrap?: boolean }) {
  const classes = new Set<string>();
  const el = {
    style: { fontSize: '' },
    clientWidth: o.box,
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) },
    matches: () => !!o.mayWrap,
    get size() {
      return el.style.fontSize ? parseFloat(el.style.fontSize) : 20;
    },
    get scrollWidth() {
      const w = classes.has('fit-wrap') ? (o.wrapped ?? o.natural) : o.natural;
      return Math.max(o.box, (w * el.size) / 20);
    },
  };
  return el;
}

describe('fitText', () => {
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '20px' }));
  afterEach(() => vi.clearAllMocks());

  it('leaves text that fits alone', () => {
    const el = fakeText({ box: 200, natural: 150 });
    fitText(el as any);
    expect(el.style.fontSize).toBe('');
  });

  it('shrinks text that is too wide until it fits', () => {
    const el = fakeText({ box: 131, natural: 158 }); // the HUD wordmark from the bug report
    fitText(el as any);
    expect(el.size).toBeLessThan(20);
    expect(el.size).toBeGreaterThan(15);
    expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth);
  });

  it('never shrinks below the minimum, and then stays on one line unless it may wrap', () => {
    const el = fakeText({ box: 50, natural: 158 });
    fitText(el as any);
    expect(el.size).toBeCloseTo(12, 5); // 60 % of 20 px
    expect(el.classList.contains('fit-wrap')).toBe(false);
  });

  it('wraps onto two lines when shrinking is not enough and wrapping is allowed', () => {
    const el = fakeText({ box: 60, natural: 158, wrapped: 75, mayWrap: true });
    fitText(el as any);
    expect(el.classList.contains('fit-wrap')).toBe(true);
    expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth);
    expect(el.size).toBeGreaterThanOrEqual(12);
  });

  it('starts over on every call, so a wider box gets the full size back', () => {
    const el = fakeText({ box: 100, natural: 158 });
    fitText(el as any);
    expect(el.size).toBeLessThan(20);
    el.clientWidth = 400;
    fitText(el as any);
    expect(el.style.fontSize).toBe('');
  });

  it('skips elements that are not on screen', () => {
    const el = fakeText({ box: 0, natural: 158 });
    fitText(el as any);
    expect(el.style.fontSize).toBe('');
  });
});
