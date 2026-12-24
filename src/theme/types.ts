/**
 * The shape of a theme. One Theme object drives everything the player sees:
 * the fonts, the menus and dialogs (through CSS custom properties), the board
 * (drawn on a canvas by src/render.ts) and the little animated mode-card art.
 *
 * The full guide, with every token explained, is the reference theme:
 * src/theme/themes/classic.ts. Copy that file to make a new theme.
 */

import type { SceneId } from '../scenes/types';
import type { UnitId } from './units';

/** A CSS colour: `#rgb`, `#rrggbb`, `rgb(...)`/`rgba(...)`. Validated by registerTheme. */
export type Colour = string;

/** One font file to load (Latin subset, woff2). */
export interface FontSpec {
  /** The family name used in the stacks below, e.g. "Nunito Variable". */
  family: string;
  /** The woff2 URL. Import it with Vite's `?url` so it is bundled but loaded only when needed. */
  url: string;
  /** A single weight ("700") or a variable range ("200 1000"). */
  weight: string;
}

export interface ThemeFonts {
  /** Menus, dialogs, pills, stats and the timer. A full CSS font-family stack. */
  ui: string;
  /** Titles, mode names, banners, the countdown and big scores. A full CSS font-family stack. */
  display: string;
  /** Clue numbers and labels drawn on the board. A full CSS font-family stack. */
  numbers: string;
  /** Weight of the clue numbers on the board (e.g. 800). */
  numbersWeight: number;
  /** The files behind the families above; loaded when the theme is applied. */
  files: FontSpec[];
}

/** Menus and dialogs. Each becomes a CSS custom property, e.g. `textSoft` → `--text-soft`. */
export interface UiColours {
  /** Page background behind everything; also the browser/status bar colour. */
  bg: Colour;
  /** Floating controls (HUD buttons, toast, zoom buttons). Usually translucent. */
  panel: Colour;
  /** Dialog sheets and cards. Opaque; translucent versions are derived from it. */
  panelSolid: Colour;
  /** Hairlines: borders and table rules. Usually translucent. */
  line: Colour;
  /** Main text. */
  text: Colour;
  /** Body copy in dialogs, a step softer than `text`. */
  textSoft: Colour;
  /** Secondary captions under cards and controls. */
  textMute: Colour;
  /** Labels, hints and inactive controls. */
  dim: Colour;
  /** The highlight colour: primary buttons, selected options, gold pills. */
  accent: Colour;
  /** Text and icons drawn on top of `accent`. */
  onAccent: Colour;
  /** Warnings: Surrender, delete, a low timer. */
  danger: Colour;
  /** Fill of the destructive confirm button. */
  bad: Colour;
  /** Success: the green of a correct rectangle in the guide art. */
  ok: Colour;
  /** Overlay base for subtle surfaces: white on dark themes, black on light ones. Used with alpha. */
  fg: Colour;
  /** Dimming behind dialogs. Used with alpha. */
  scrim: Colour;
  /** Darkening behind the menu, countdown and loading mark. Used with alpha. */
  shade: Colour;
  /** Drop shadows. Used with alpha. */
  shadow: Colour;
  /** Empty cells in the guide and mode-card art. */
  tile: Colour;
  /** CSS filter applied to the live board behind the main menu. */
  menuBackdrop: string;
  /** Optional: fill of the main buttons, for a theme whose `accent` is not its button colour. Defaults to `accent`. */
  cta?: Colour;
  /** Text on `cta`. Defaults to `onAccent`. */
  onCta?: Colour;
}

/** The five art colours of the mode cards, logo and the Mosaic wordmark. */
export type ArtColours = [Colour, Colour, Colour, Colour, Colour];

/** How a placed rectangle (piece) is painted on the board. */
export type PieceStyle = 'flat' | 'bevel' | 'glow' | 'outline' | 'field' | 'block' | 'window';

/** The board, drawn on a canvas by src/render.ts. */
export interface BoardColours {
  /** Behind every zone. */
  bg: Colour;
  /** An empty cell. */
  cell: Colour;
  /** An empty cell that holds a number. */
  cellClue: Colour;
  /** A locked zone far from anything open. */
  fog: Colour;
  /** A locked zone next to an open one (and zones still being generated). */
  fogNear: Colour;
  /** Overlay base for subtle marks (fog dots, zone outline, lock icon, solve flash). Used with alpha. */
  fg: Colour;
  /** Numbers on empty cells, and the drag label. */
  text: Colour;
  /** The "No number" drag label. */
  textDim: Colour;
  /** Numbers on top of a piece, and the house glyph on the home badge. */
  ink: Colour;
  /** Numbers on a solved zone (quieter than `ink`). */
  solvedInk: Colour;
  /** Focus outline, home badge, unlock progress. */
  accent: Colour;
  /** A piece that matches no number (only possible in very old saves). */
  invalid: Colour;
  /** A correct drag preview. */
  ok: Colour;
  /** A wrong drag preview and the red flash of a wrong attempt. */
  bad: Colour;
  /** Background of the size label shown while dragging. */
  label: Colour;
  /** Exactly 9 piece colours. Each piece's colour is fixed by its position, so themes never reshuffle a world. */
  pieces: Colour[];
  /** How pieces are painted. */
  pieceStyle: PieceStyle;
  /** Corner roundness of cells and pieces, as a fraction of a cell (0 = square). */
  radius: number;
}

export interface Theme {
  /** Stable id, saved on the device: lowercase letters, digits and dashes. Never rename once shipped. */
  id: string;
  /** Name shown in the picker. */
  name: string;
  /** What one board cell is called when sizes are shown: an id from ./units.ts. */
  unit: UnitId;
  /** True for dark themes (sets CSS color-scheme, so form controls and scrollbars match). */
  dark: boolean;
  /** Optional: the illustrated scene behind and on the board (src/scenes). */
  scene?: SceneId;
  fonts: ThemeFonts;
  ui: UiColours;
  art: ArtColours;
  board: BoardColours;
}
