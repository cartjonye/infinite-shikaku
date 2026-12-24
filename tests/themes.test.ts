import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOOT_KEY,
  DEFAULT_THEME,
  allThemes,
  applyTheme,
  areaText,
  bootThemeId,
  currentTheme,
  faviconSvg,
  getTheme,
  loadThemeId,
  onThemeChange,
  registerTheme,
  saveThemeId,
  themeCssVars,
} from '../src/theme';
import { channels, contrast, parseColour, shade, withAlpha } from '../src/theme/colour';
import { PIECE_COUNT, _unregisterTheme, themeProblems } from '../src/theme/registry';
import { classic } from '../src/theme/themes/classic';
import type { Theme } from '../src/theme/types';
import { deleteStatistics, resetProgress } from '../src/profile';
import { mem } from './helpers';

const themes = allThemes();
/** Readable-text thresholds (WCAG): normal text 4.5:1, large text and marks 3:1; the accessibility theme asks for 7:1. */
const TEXT = (t: Theme) => (t.id === 'high-contrast' ? 7 : 4.5);
const MARK = (t: Theme) => (t.id === 'high-contrast' ? 4.5 : 3);

afterEach(() => {
  vi.unstubAllGlobals();
  applyTheme(DEFAULT_THEME.id);
});

describe('built-in themes', () => {
  it('Countryside is registered first and is the default', () => {
    expect(themes[0].id).toBe('countryside');
    expect(DEFAULT_THEME).toBe(themes[0]);
    expect(new Set(themes.map((t) => t.id)).size).toBe(themes.length);
  });

  for (const t of themes) {
    describe(`${t.name} (${t.id})`, () => {
      it('is complete and valid', () => {
        expect(themeProblems(t)).toEqual([]);
        expect(t.board.pieces).toHaveLength(PIECE_COUNT);
        expect(t.fonts.files.length).toBeGreaterThan(0);
        // every family a font file provides is named in at least one stack
        for (const f of t.fonts.files) expect([t.fonts.ui, t.fonts.display, t.fonts.numbers].join(',')).toContain(f.family);
      });

      it('menus and dialogs are readable', () => {
        const { ui } = t;
        const pairs: [string, string, string][] = [
          ['text on bg', ui.text, ui.bg],
          ['text on panelSolid', ui.text, ui.panelSolid],
          ['textSoft on panelSolid', ui.textSoft, ui.panelSolid],
          ['textMute on panelSolid', ui.textMute, ui.panelSolid],
          ['dim on panelSolid', ui.dim, ui.panelSolid],
          ['dim on bg', ui.dim, ui.bg],
          ['onAccent on accent', ui.onAccent, ui.accent],
          ['onAccent on bad', ui.onAccent, ui.bad],
          ['danger on panelSolid', ui.danger, ui.panelSolid],
          ['accent on panelSolid', ui.accent, ui.panelSolid],
          ['onCta on cta', ui.onCta ?? ui.onAccent, ui.cta ?? ui.accent],
        ];
        for (const [what, fg, bg] of pairs) expect(contrast(fg, bg), `${t.id}: ${what}`).toBeGreaterThanOrEqual(TEXT(t));
      });

      it('board numbers and marks are readable', () => {
        const { board: b } = t;
        expect(contrast(b.text, b.cellClue), `${t.id}: text on cellClue`).toBeGreaterThanOrEqual(TEXT(t));
        expect(contrast(b.text, b.label, b.bg), `${t.id}: text on label`).toBeGreaterThanOrEqual(TEXT(t));
        b.pieces.forEach((p, i) => expect(contrast(b.ink, p), `${t.id}: ink on pieces[${i}] ${p}`).toBeGreaterThanOrEqual(TEXT(t)));
        expect(contrast(b.ink, b.accent), `${t.id}: ink on accent (home badge)`).toBeGreaterThanOrEqual(MARK(t));
        expect(contrast(b.accent, b.bg), `${t.id}: accent on bg`).toBeGreaterThanOrEqual(MARK(t));
        expect(contrast(b.ok, b.cell), `${t.id}: ok on cell`).toBeGreaterThanOrEqual(MARK(t) - 1);
        expect(contrast(b.bad, b.cell), `${t.id}: bad on cell`).toBeGreaterThanOrEqual(MARK(t) - 1);
        // a cell holding a number is told apart from a plain one
        expect(b.cellClue.toLowerCase()).not.toBe(b.cell.toLowerCase());
      });
    });
  }
});

describe('registerTheme', () => {
  const broken = (change: (t: any) => void): Theme => {
    const t = structuredClone(classic) as any;
    t.id = 'test-theme';
    change(t);
    return t;
  };
  afterEach(() => _unregisterTheme('test-theme'));

  it('accepts a valid theme and lists it after the built-in ones', () => {
    registerTheme(broken(() => {}));
    expect(allThemes().at(-1)!.id).toBe('test-theme');
    expect(getTheme('test-theme')).toBeDefined();
  });

  it('rejects a duplicate id', () => {
    expect(() => registerTheme({ ...classic })).toThrow(/"classic" is already registered/);
  });

  it('names every problem it finds', () => {
    const t = broken((x) => {
      x.id = 'Bad Id';
      delete x.ui.textSoft;
      x.ui.bg = 'rgba(0, 0, 0, 0.5)';
      x.board.pieces = x.board.pieces.slice(0, 8);
      x.board.pieceStyle = 'sparkly';
      x.board.radius = 2;
      x.art = ['#fff'];
      x.fonts.files = [{ family: 'X' }];
    });
    let message = '';
    try {
      registerTheme(t);
    } catch (e: any) {
      message = e.message;
    }
    for (const part of [
      'id must be lowercase',
      'ui.textSoft is missing',
      'ui.bg must be opaque',
      'board.pieces must have exactly 9 colours (has 8)',
      'board.pieceStyle must be one of',
      'board.radius must be 0..0.5',
      'art must have exactly 5 colours',
      'fonts.files[0] needs family, url and weight',
    ])
      expect(message).toContain(part);
  });

  it('checks the size unit', () => {
    for (const unit of [undefined, 'acres', ['tile', 'tiles']])
      expect(themeProblems(broken((x) => (x.unit = unit)))).toEqual([expect.stringContaining('unit must be one of')]);
  });

  it('checks the scene and the main-button colours', () => {
    expect(themeProblems(broken((x) => (x.scene = 'moonbase')))).toHaveLength(1);
    expect(themeProblems(broken((x) => (x.scene = 'toybox')))).toEqual([]);
    expect(themeProblems(broken((x) => (x.ui.cta = '#ffffff')))).toHaveLength(1); // needs onCta too
  });

  it('rejects malformed colours and duplicate pieces', () => {
    expect(themeProblems(broken((x) => (x.board.ink = 'blue')))).toEqual([expect.stringContaining('board.ink is missing or not a colour')]);
    expect(themeProblems(broken((x) => (x.board.pieces[3] = x.board.pieces[0])))).toEqual([expect.stringContaining('duplicate colours')]);
  });
});

describe('theme runtime', () => {
  it('shows sizes in the current theme\'s unit, singular for one cell', () => {
    applyTheme('countryside');
    expect([areaText(1), areaText(1250)]).toEqual(['1 m²', '1,250 m²']);
    applyTheme('night-windows');
    expect([areaText(0), areaText(1), areaText(1250)]).toEqual(['0 rooms', '1 room', '1,250 rooms']);
  });

  it('saves the choice, and falls back to the default for unknown or missing ids', () => {
    expect(loadThemeId()).toBe(DEFAULT_THEME.id);
    mem.set('infinite-shikaku:theme', 'gone-theme');
    expect(loadThemeId()).toBe(DEFAULT_THEME.id);
    const other = themes[themes.length - 1];
    saveThemeId(other.id);
    expect(mem.get('infinite-shikaku:theme')).toBe(other.id);
    expect(loadThemeId()).toBe(other.id);
  });

  it('keeps the theme through Delete statistics and Reset progress', () => {
    saveThemeId('paper');
    deleteStatistics();
    resetProgress();
    expect(loadThemeId()).toBe('paper');
  });

  it('turns a theme into CSS custom properties', () => {
    const v = themeCssVars(classic);
    expect(v['--bg']).toBe('#12141c');
    expect(v['--text-soft']).toBe('#d4d7e3');
    expect(v['--accent-rgb']).toBe('255 207 110');
    expect(v['--panel-solid-rgb']).toBe('26 29 41');
    expect(v['--line']).toBe('rgba(255, 255, 255, 0.08)');
    expect(v['--line-rgb']).toBeUndefined(); // translucent tokens have no channel form
    expect(v['--art-5']).toBe('#f7d58b');
    expect(v['--font-display']).toContain('Fredoka Variable');
    expect(v['--menu-backdrop']).toContain('blur');
  });

  it('applies a theme to the page, remembers boot colours and tells listeners', () => {
    const props: Record<string, string> = {};
    const meta = { content: '', setAttribute: (_: string, v: string) => (meta.content = v) };
    const icon = { href: '', setAttribute: (_: string, v: string) => (icon.href = v) };
    const root = { style: { setProperty: (k: string, v: string) => (props[k] = v), colorScheme: '' }, dataset: {} as Record<string, string> };
    vi.stubGlobal('document', { documentElement: root, querySelector: (sel: string) => (sel.startsWith('link') ? icon : meta) });
    const seen: string[] = [];
    const stop = onThemeChange((t) => seen.push(t.id));
    const last = themes[themes.length - 1];
    expect(applyTheme(last.id)).toBe(last);
    expect(currentTheme()).toBe(last);
    expect(root.dataset.theme).toBe(last.id);
    expect(root.style.colorScheme).toBe(last.dark ? 'dark' : 'light');
    expect(props['--bg']).toBe(last.ui.bg);
    expect(meta.content).toBe(last.ui.bg);
    expect(root.dataset.scene).toBeUndefined(); // the last theme is a plain one
    expect(root.dataset.pieceStyle).toBe(last.board.pieceStyle);
    expect(props['--board-ink']).toBe(last.board.ink);
    expect(decodeURIComponent(icon.href)).toBe(`data:image/svg+xml,${faviconSvg(last)}`);
    // the loading screen's record: enough to paint it, and the logo, before any script runs
    expect(JSON.parse(mem.get(BOOT_KEY)!)).toEqual({
      id: last.id,
      bg: last.ui.bg,
      text: last.ui.text,
      dim: last.ui.dim,
      art: last.art,
      pieceStyle: last.board.pieceStyle,
      scheme: last.dark ? 'dark' : 'light',
    });
    expect(bootThemeId()).toBe(last.id);
    expect(applyTheme('nope').id).toBe(DEFAULT_THEME.id); // unknown: the default
    stop();
    applyTheme(last.id);
    expect(seen).toEqual([last.id, DEFAULT_THEME.id]);
  });
});

describe('brand mark', () => {
  it('the tab icon uses the theme background, art colours and corner radius', () => {
    for (const t of themes) {
      const svg = faviconSvg(t);
      expect(svg).toContain(`fill="${t.ui.bg}"`);
      for (const c of t.art.slice(0, 3)) expect(svg).toContain(`fill="${c}"`);
    }
    expect(faviconSvg(getTheme('classic')!)).toContain('rx="4"');
    expect(faviconSvg(getTheme('tetromino')!)).not.toMatch(/rx="[1-9]/);
  });

  it('remembers no boot theme when the record is missing, unreadable or unknown', () => {
    expect(bootThemeId()).toBeNull();
    mem.set(BOOT_KEY, '{nope');
    expect(bootThemeId()).toBeNull();
    mem.set(BOOT_KEY, JSON.stringify({ id: 'gone-theme' }));
    expect(bootThemeId()).toBeNull();
  });
});

describe('colour helpers', () => {
  it('parse, convert and measure colours', () => {
    expect(parseColour('#abc')).toEqual([170, 187, 204, 1]);
    expect(parseColour('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3, 0.5]);
    expect(parseColour('rgb(1,2,3)')).toEqual([1, 2, 3, 1]);
    for (const bad of ['red', '#12345', 'rgb(300, 0, 0)', 'rgba(0,0,0,2)', '']) expect(parseColour(bad)).toBeNull();
    expect(channels('#ffcf6e')).toBe('255 207 110');
    expect(withAlpha('#ffffff', 0.035)).toBe('rgba(255,255,255,0.035)');
    expect(shade('#808080', 1)).toBe('rgb(255,255,255)');
    expect(shade('#808080', -1)).toBe('rgb(0,0,0)');
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 0);
    expect(contrast('#777', '#777')).toBeCloseTo(1, 5);
    // a translucent colour is blended first: white at 0 % on black is black
    expect(contrast('rgba(255,255,255,0)', '#000')).toBeCloseTo(1, 5);
  });
});
