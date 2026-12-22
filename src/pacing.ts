/**
 * How quickly the game moves on after a solve. Infinity takes its time; Time Attack
 * and Survival run four times faster, because the clock is running.
 */
export interface Pacing {
  /** pause after a Singles level is solved, before the next one slides in (ms) */
  pause: number;
  /** the slide from a solved Singles level to the next (ms) */
  slide: number;
  /** the camera glide to the next open zone when Continue is pressed (ms) */
  glide: number;
}

const RELAXED: Pacing = { pause: 600, slide: 750, glide: 650 };
/** Illustrated themes show the solved board come alive first (Infinity only). A tap moves on sooner. */
export const CELEBRATE_MS = 2200;
/** Time Attack and Survival: how many times faster than Infinity. */
export const RUN_SPEEDUP = 4;

export function pacing(inRun: boolean, celebrate = false): Pacing {
  if (!inRun) return celebrate ? { ...RELAXED, pause: CELEBRATE_MS } : RELAXED;
  return {
    pause: Math.round(RELAXED.pause / RUN_SPEEDUP),
    slide: Math.round(RELAXED.slide / RUN_SPEEDUP),
    glide: Math.round(RELAXED.glide / RUN_SPEEDUP),
  };
}
