import { describe, expect, it } from 'vitest';
import { CELEBRATE_MS, RUN_SPEEDUP, pacing } from '../src/pacing';

describe('pacing after a solve', () => {
  it('keeps Infinity relaxed', () => {
    expect(pacing(false)).toEqual({ pause: 600, slide: 750, glide: 650 });
  });

  it('lets an illustrated theme celebrate in Infinity, never in a run', () => {
    expect(pacing(false, true)).toEqual({ ...pacing(false), pause: CELEBRATE_MS });
    expect(pacing(true, true)).toEqual(pacing(true));
  });

  it('moves on four times faster in Time Attack and Survival', () => {
    expect(RUN_SPEEDUP).toBe(4);
    const relaxed = pacing(false);
    const run = pacing(true);
    for (const k of ['pause', 'slide', 'glide'] as const) expect(run[k]).toBe(Math.round(relaxed[k] / 4));
    expect(run).toEqual({ pause: 150, slide: 188, glide: 163 });
  });
});
