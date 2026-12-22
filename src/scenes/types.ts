/**
 * A scene is the illustrated side of a theme: the picture behind the board and the
 * menu, what fills a placed rectangle, and what happens when a board is solved.
 * A theme opts in with `scene: '<id>'`; themes without one look as they always did.
 *
 * To add a scene: write a module like ./countryside.ts, list it in ./index.ts and give
 * a theme its id. Everything is SVG text; the board turns it into bitmaps (./raster.ts).
 */
export type SceneId = 'countryside' | 'toybox' | 'night';

/** A small picture placed on a solved piece. Its origin (0, 0) is the point it stands on. */
export interface Sprite {
  /** viewBox: x, y, width, height, where 44 units are one cell. */
  box: [number, number, number, number];
  body: string;
}

/** A sprite standing at (x, y), in cells from the piece's top-left corner. */
export interface Prop {
  sprite: string;
  x: number;
  y: number;
  scale?: number;
}

export interface Scene {
  id: SceneId;
  /** Behind the board in Singles: a full-screen SVG. */
  backdrop: () => string;
  /** Behind the menu: a full-screen SVG. May use the animation classes. */
  menu: () => string;
  /** Across the top of the pause sheets. */
  pause: () => string;
  /** Results: the solved zones of the run, by grid size. */
  results: (sizes: number[]) => string;
  /** The texture of one 64×64 cell for each of the theme's 9 piece colours; '' for none. */
  tiles: string[];
  sprites: Record<string, Sprite>;
  /** What appears on a solved piece. `rnd` is seeded by the piece, so it never changes. */
  props: (slot: number, w: number, h: number, rnd: () => number) => Prop[];
  /** A sprite scattered over locked zones, if any. */
  locked?: string;
  /** Draw clue numbers on a white sign, so they read on a textured piece. */
  signs: boolean;
  /** The frame around the board in Singles: its colour and its lower edge. */
  frame: [string, string];
  /** Headline of the solve card. */
  solved: string;
  /** Colours of the falling petals or confetti. */
  confetti: string[];
}
