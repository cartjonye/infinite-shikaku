/**
 * Theme runtime: applies a theme to the page (CSS custom properties, fonts, the
 * browser colour) and tells listeners such as the board renderer. Theme objects
 * live in ./themes; the guide to making one is ./themes/classic.ts.
 */
import { KEY_PREFIX, kv } from '../kv';
import { channels, parseColour } from './colour';
import { LATIN_RANGE } from './fonts';
import { allThemes, getTheme } from './registry';
import { DEFAULT_THEME } from './themes';
import type { FontSpec, Theme, UiColours } from './types';
import { UNITS } from './units';

export type { Theme } from './types';
export { allThemes, getTheme, registerTheme } from './registry';
export { DEFAULT_THEME };

/** The player's chosen theme id (kept by Reset progress and Delete statistics). */
const THEME_KEY = `${KEY_PREFIX}theme`;
/** A copy of the boot colours in localStorage, read by index.html before any script loads. */
export const BOOT_KEY = `${KEY_PREFIX}boot-theme`;

let current: Theme = DEFAULT_THEME;
const listeners = new Set<(t: Theme) => void>();

/** The theme in use. */
export const currentTheme = (): Theme => current;

/** A number of cells in the theme's own unit: "36 m²", "1 room", "1,250 tiles". */
export const areaText = (cells: number, t: Theme = current): string =>
  `${cells.toLocaleString('en-US')} ${UNITS[t.unit][cells === 1 ? 0 : 1]}`;

/** Call fn whenever the theme changes. Returns a function that stops listening. */
export function onThemeChange(fn: (t: Theme) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The saved theme id, or the default when none is saved or it no longer exists. */
export function loadThemeId(): string {
  const id = kv.get(THEME_KEY);
  return id && getTheme(id) ? id : DEFAULT_THEME.id;
}

export function saveThemeId(id: string) {
  kv.set(THEME_KEY, id);
}

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

/**
 * The CSS custom properties for a theme: every ui colour (`textSoft` → `--text-soft`),
 * an `-rgb` channel version of every opaque one, the art colours and the font stacks.
 */
export function themeCssVars(t: Theme): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(t.ui) as [keyof UiColours, string][]) {
    v[`--${kebab(k)}`] = val;
    const p = parseColour(val);
    if (p && p[3] === 1) v[`--${kebab(k)}-rgb`] = channels(val);
  }
  v['--cta'] = t.ui.cta ?? t.ui.accent;
  v['--on-cta'] = t.ui.onCta ?? t.ui.onAccent;
  t.art.forEach((c, i) => (v[`--art-${i + 1}`] = c));
  // the art's outline piece style draws in the board's ink
  v['--board-ink'] = t.board.ink;
  v['--font-ui'] = t.fonts.ui;
  v['--font-display'] = t.fonts.display;
  return v;
}

const loadedFaces = new Map<string, Promise<unknown>>();
/** Load (once) the font files of a theme. Resolves when they are ready or have failed. */
export function loadThemeFonts(t: Theme): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined') return Promise.resolve();
  return Promise.all(
    t.fonts.files.map((s: FontSpec) => {
      const key = `${s.family}|${s.weight}|${s.url}`;
      let p = loadedFaces.get(key);
      if (!p) {
        const face = new FontFace(s.family, `url("${s.url}") format("woff2")`, { weight: s.weight, unicodeRange: LATIN_RANGE, display: 'swap' });
        document.fonts.add(face);
        p = face.load().catch(() => {});
        loadedFaces.set(key, p);
      }
      return p;
    }),
  );
}

/**
 * The game mark as a small SVG (two art tiles over a wide one, on the theme's
 * background, with its corner radius), used as the browser-tab icon.
 */
export function faviconSvg(t: Theme): string {
  const f = t.board.radius / 0.16;
  const r = (n: number) => +(n * f).toFixed(2);
  const [a, b, c] = t.art;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="${r(14)}" fill="${t.ui.bg}"/>` +
    `<rect x="11" y="11" width="20" height="20" rx="${r(4)}" fill="${a}"/>` +
    `<rect x="33" y="11" width="20" height="20" rx="${r(4)}" fill="${b}"/>` +
    `<rect x="11" y="33" width="42" height="20" rx="${r(4)}" fill="${c}"/>` +
    `</svg>`
  );
}

/** The theme id remembered for the loading screen (readable before saves load), or null. */
export function bootThemeId(): string | null {
  try {
    const id = JSON.parse(localStorage.getItem(BOOT_KEY) ?? 'null')?.id;
    return typeof id === 'string' && getTheme(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Apply a theme to the page and make it current. Unknown ids fall back to the
 * default. Returns the applied theme; its fonts start loading (see loadThemeFonts).
 */
export function applyTheme(id: string): Theme {
  const t = getTheme(id) ?? DEFAULT_THEME;
  current = t;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    for (const [k, val] of Object.entries(themeCssVars(t))) root.style.setProperty(k, val);
    root.dataset.theme = t.id;
    // art (logo, loading mark, mode cards) echoes the board's piece style; see style.css
    // the illustrated themes (src/scenes) share their own button and dialog styling
    if (t.scene) root.dataset.scene = t.scene;
    else delete root.dataset.scene;
    root.dataset.pieceStyle = t.board.pieceStyle;
    root.style.colorScheme = t.dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.ui.bg);
    document.querySelector('link[rel="icon"]')?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(faviconSvg(t))}`);
    void loadThemeFonts(t);
  }
  try {
    localStorage.setItem(
      BOOT_KEY,
      JSON.stringify({ id: t.id, bg: t.ui.bg, text: t.ui.text, dim: t.ui.dim, art: t.art, pieceStyle: t.board.pieceStyle, scheme: t.dark ? 'dark' : 'light' }),
    );
  } catch {
    /* no localStorage: the loading screen just uses the default colours */
  }
  for (const fn of listeners) fn(t);
  return t;
}

/** Every registered theme, for the picker. */
export const themeList = allThemes;
