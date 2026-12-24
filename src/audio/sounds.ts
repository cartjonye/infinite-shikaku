/**
 * Every sound in the game, in one place. To try another sound, replace its file in
 * ./files (keep the name, or change the import here) and adjust `volume` if needed.
 * The current files are synthesised by scripts/make-sounds.py.
 */
import best from './files/best.wav?url';
import click from './files/click.wav?url';
import count from './files/count.wav?url';
import drag from './files/drag.wav?url';
import end from './files/end.wav?url';
import expand from './files/expand.wav?url';
import go from './files/go.wav?url';
import low from './files/low.wav?url';
import place from './files/place.wav?url';
import remove from './files/remove.wav?url';
import solve from './files/solve.wav?url';
import wrong from './files/wrong.wav?url';
import meadow from './files/meadow.mp3?url';
import night from './files/night.mp3?url';
import toybox from './files/toybox.mp3?url';

export interface Effect {
  url: string;
  /** 0 to 1 */
  volume: number;
}
export interface Tune {
  url: string;
  volume: number;
  /**
   * The part to repeat, in seconds. The generated MP3s carry a little of the tune on
   * both sides of it, because MP3 adds silence at the ends. Leave it out to repeat the whole file.
   */
  loop?: [start: number, end: number];
}

export const EFFECTS = {
  /** a button */
  click: { url: click, volume: 0.6 },
  /** the rectangle being dragged changes size */
  drag: { url: drag, volume: 0.5 },
  /** a correct rectangle; its pitch rises as the board fills (see placeSemitones) */
  place: { url: place, volume: 0.9 },
  /** a rectangle that does not fit */
  wrong: { url: wrong, volume: 0.8 },
  /** a rectangle is taken away */
  remove: { url: remove, volume: 0.8 },
  /** a zone is solved */
  solve: { url: solve, volume: 0.9 },
  /** a bigger grid size opens in a World mode */
  expand: { url: expand, volume: 0.9 },
  /** 3, 2, 1 */
  count: { url: count, volume: 0.7 },
  go: { url: go, volume: 0.8 },
  /** each of the last ten seconds of a run */
  low: { url: low, volume: 0.7 },
  /** a run is over */
  end: { url: end, volume: 0.9 },
  /** a run is over with a new personal best */
  best: { url: best, volume: 0.9 },
} satisfies Record<string, Effect>;
export type EffectId = keyof typeof EFFECTS;

export const TUNES = {
  /** kalimba, flute and open chords */
  meadow: { url: meadow, volume: 0.5, loop: [0.5, 64.5] },
  /** a bouncy music box */
  toybox: { url: toybox, volume: 0.42, loop: [0.5, 60.5] },
  /** slow electric piano */
  night: { url: night, volume: 0.55, loop: [0.5, 0.5 + (20 * 4 * 60) / 72] },
} satisfies Record<string, Tune>;
export type TuneId = keyof typeof TUNES;

/** The music of each theme, by theme id. A theme that is not listed plays DEFAULT_TUNE. */
export const THEME_TUNES: Record<string, TuneId> = {
  countryside: 'meadow',
  paper: 'meadow',
  washi: 'meadow',
  toybox: 'toybox',
  tetromino: 'toybox',
  'night-windows': 'night',
  neon: 'night',
  classic: 'night',
  'high-contrast': 'meadow',
};
export const DEFAULT_TUNE: TuneId = 'meadow';
export const tuneFor = (themeId: string): TuneId => THEME_TUNES[themeId] ?? DEFAULT_TUNE;

/** G major pentatonic, the scale all three tunes share, in semitones above the recorded note. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
/** How much to raise the `place` effect when `filled` (0 to 1) of the zone is covered. */
export function placeSemitones(filled: number): number {
  const i = Math.floor(Math.max(0, Math.min(1, filled)) * SCALE.length);
  return SCALE[Math.min(SCALE.length - 1, i)];
}
