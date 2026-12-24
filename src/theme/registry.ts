/**
 * The list of available themes. A theme is added with registerTheme(), which checks
 * it thoroughly and throws a message naming exactly what is wrong. Built-in themes
 * are registered in src/theme/themes/index.ts; see themes/classic.ts for the guide.
 */
import { SCENES } from '../scenes';
import { parseColour } from './colour';
import type { BoardColours, Theme, UiColours } from './types';
import { UNITS } from './units';

const UI_KEYS: (keyof UiColours)[] = [
  'bg', 'panel', 'panelSolid', 'line', 'text', 'textSoft', 'textMute', 'dim', 'accent', 'onAccent',
  'danger', 'bad', 'ok', 'fg', 'scrim', 'shade', 'shadow', 'tile',
];
const BOARD_KEYS: (keyof BoardColours)[] = [
  'bg', 'cell', 'cellClue', 'fog', 'fogNear', 'fg', 'text', 'textDim', 'ink', 'solvedInk',
  'accent', 'invalid', 'ok', 'bad', 'label',
];
/** Colours that must be opaque: they are the base other colours are blended onto. */
const OPAQUE_UI: (keyof UiColours)[] = ['bg', 'panelSolid', 'accent', 'danger', 'ok', 'fg', 'scrim', 'shade', 'shadow'];
const PIECE_STYLES = ['flat', 'bevel', 'glow', 'outline', 'field', 'block', 'window'];
export const PIECE_COUNT = 9;

const themes = new Map<string, Theme>();

/** Every problem with a theme object; empty when it is valid. */
export function themeProblems(t: Theme): string[] {
  const out: string[] = [];
  const where = `theme "${t?.id ?? '?'}"`;
  if (!t || typeof t !== 'object') return [`${where}: not an object`];
  if (typeof t.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(t.id)) out.push(`${where}: id must be lowercase letters, digits and dashes`);
  if (typeof t.name !== 'string' || !t.name.trim()) out.push(`${where}: name is missing`);
  if (!Object.keys(UNITS).includes(t.unit)) out.push(`${where}: unit must be one of ${Object.keys(UNITS).join(', ')}`);
  if (typeof t.dark !== 'boolean') out.push(`${where}: dark must be true or false`);
  const colour = (path: string, v: unknown, opaque = false) => {
    const p = typeof v === 'string' ? parseColour(v) : null;
    if (!p) out.push(`${where}: ${path} is missing or not a colour (${JSON.stringify(v)})`);
    else if (opaque && p[3] !== 1) out.push(`${where}: ${path} must be opaque`);
  };
  if (t.scene !== undefined && !Object.keys(SCENES).includes(t.scene)) out.push(`${where}: scene must be one of ${Object.keys(SCENES).join(', ')}`);
  const f = t.fonts;
  if (!f || typeof f !== 'object') out.push(`${where}: fonts is missing`);
  else {
    for (const k of ['ui', 'display', 'numbers'] as const) if (typeof f[k] !== 'string' || !f[k].trim()) out.push(`${where}: fonts.${k} is missing`);
    if (typeof f.numbersWeight !== 'number' || f.numbersWeight < 100 || f.numbersWeight > 1000) out.push(`${where}: fonts.numbersWeight must be 100..1000`);
    if (!Array.isArray(f.files)) out.push(`${where}: fonts.files must be a list (it may be empty)`);
    else
      f.files.forEach((s, i) => {
        if (!s || !s.family || !s.url || !/^\d{3,4}( \d{3,4})?$/.test(s.weight ?? '')) out.push(`${where}: fonts.files[${i}] needs family, url and weight ("700" or "200 1000")`);
      });
  }
  if (!t.ui || typeof t.ui !== 'object') out.push(`${where}: ui is missing`);
  else {
    for (const k of UI_KEYS) colour(`ui.${k}`, t.ui[k], OPAQUE_UI.includes(k));
    for (const k of ['cta', 'onCta'] as const) if (t.ui[k] !== undefined) colour(`ui.${k}`, t.ui[k], true);
    if (!t.ui.cta !== !t.ui.onCta) out.push(`${where}: ui.cta and ui.onCta go together`);
    if (typeof t.ui.menuBackdrop !== 'string') out.push(`${where}: ui.menuBackdrop must be a CSS filter (or "none")`);
  }
  if (!Array.isArray(t.art) || t.art.length !== 5) out.push(`${where}: art must have exactly 5 colours`);
  else t.art.forEach((c, i) => colour(`art[${i}]`, c, true));
  const b = t.board;
  if (!b || typeof b !== 'object') out.push(`${where}: board is missing`);
  else {
    for (const k of BOARD_KEYS) colour(`board.${k}`, b[k], k === 'bg' || k === 'fg' || k === 'accent' || k === 'ok' || k === 'bad');
    if (!Array.isArray(b.pieces) || b.pieces.length !== PIECE_COUNT) out.push(`${where}: board.pieces must have exactly ${PIECE_COUNT} colours (has ${Array.isArray(b.pieces) ? b.pieces.length : 0})`);
    else {
      b.pieces.forEach((c, i) => colour(`board.pieces[${i}]`, c, true));
      if (new Set(b.pieces.map((c) => c.toLowerCase())).size !== PIECE_COUNT) out.push(`${where}: board.pieces has duplicate colours`);
    }
    if (!PIECE_STYLES.includes(b.pieceStyle)) out.push(`${where}: board.pieceStyle must be one of ${PIECE_STYLES.join(', ')}`);
    if (typeof b.radius !== 'number' || b.radius < 0 || b.radius > 0.5) out.push(`${where}: board.radius must be 0..0.5 (a fraction of a cell)`);
  }
  return out;
}

/** Add a theme to the picker. Throws if it is invalid or its id is taken. */
export function registerTheme(t: Theme): Theme {
  const problems = themeProblems(t);
  if (problems.length) throw new Error(`Cannot register theme:\n- ${problems.join('\n- ')}`);
  if (themes.has(t.id)) throw new Error(`Cannot register theme: the id "${t.id}" is already registered`);
  themes.set(t.id, t);
  return t;
}

/** All registered themes, in registration (picker) order. */
export const allThemes = (): Theme[] => [...themes.values()];

/** A theme by id, or undefined. */
export const getTheme = (id: string): Theme | undefined => themes.get(id);

/** Tests only: forget a theme. */
export function _unregisterTheme(id: string) {
  themes.delete(id);
}
