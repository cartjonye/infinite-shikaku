import { describe, expect, it } from 'vitest';
import { RUN_SPEEDUP, pacing } from '../src/pacing';

describe('pacing after a solve', () => {
  it('keeps Infinity relaxed', () => {
    expect(pacing(false)).toEqual({ pause: 600, slide: 750, glide: 650 });
  });

  it('moves on four times faster in Time Attack and Survival', () => {
    expect(RUN_SPEEDUP).toBe(4);
    const relaxed = pacing(false);
    const run = pacing(true);
    for (const k of ['pause', 'slide', 'glide'] as const) expect(run[k]).toBe(Math.round(relaxed[k] / 4));
    expect(run).toEqual({ pause: 150, slide: 188, glide: 163 });
  });
});
