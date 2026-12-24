import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGES, applyLanguage, currentLanguage, longDate, matchLanguage, onLanguageChange, pickLanguage, pickedLanguage, t, themeName, type Language, type MessageKey } from '../src/i18n';
import en from '../src/i18n/languages/en.json';
import { allThemes } from '../src/theme';

const KEYS = Object.keys(en.texts) as MessageKey[];
const forms = (m: unknown): string[] => (typeof m === 'string' ? [m] : Object.values(m as object));
const params = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join(' ');

const device = (...languages: string[]) => vi.stubGlobal('navigator', { languages, language: languages[0] });
afterEach(() => {
  vi.unstubAllGlobals();
  device('en');
  pickLanguage(null);
  vi.unstubAllGlobals();
});

describe.each(Object.entries(LANGUAGES) as [string, Language][])('language file %s.json', (_code, l) => {
  it('has a name and a valid locale', () => {
    expect(l.name.trim()).not.toBe('');
    expect(() => new Intl.NumberFormat(l.locale)).not.toThrow();
  });
  it('has exactly the texts of en.json', () => {
    const keys = Object.keys(l.texts);
    expect(KEYS.filter((k) => !keys.includes(k)), 'missing texts').toEqual([]);
    expect(keys.filter((k) => !(k in en.texts)), 'unknown texts').toEqual([]);
  });
  it('fills in the same {values}, with no empty text and no HTML', () => {
    for (const k of KEYS) {
      const want = params(forms(en.texts[k]).at(-1)!);
      const m = l.texts[k]!;
      if (typeof m !== 'string') expect(typeof m.other, `${k}: needs "other"`).toBe('string');
      for (const text of forms(m)) {
        expect(text.trim(), k).not.toBe('');
        expect(params(text), k).toBe(want);
        expect(text, k).not.toMatch(/[<>&]/);
      }
    }
  });
});

describe('index.html', () => {
  it('names only known texts, and shows the same English', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    let n = 0;
    const same = (k: string, shown: string) => {
      n++;
      expect(en.texts[k as MessageKey], k).toBe(shown);
    };
    for (const [, k, shown] of html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) same(k, shown);
    for (const [, shown, k] of html.matchAll(/aria-label="([^"]*)" data-i18n-label="([^"]+)"/g)) same(k, shown);
    for (const [, shown, k] of html.matchAll(/ title="([^"]*)" data-i18n-title="([^"]+)"/g)) same(k, shown);
    expect(n).toBe(html.match(/data-i18n[\w-]*=/g)!.length);
  });
});

describe('choosing a language', () => {
  it('takes the first device language the game has', () => {
    expect(matchLanguage(['id-ID', 'en-US'])).toBe('id');
    expect(matchLanguage(['xx', 'in_ID'])).toBe('id');
    expect(matchLanguage(['en-GB', 'id'])).toBe('en');
    expect(matchLanguage(['xx-YY'])).toBe('en');
    expect(matchLanguage(['constructor', ''])).toBe('en');
  });
  it('follows the device until the player picks one', () => {
    device('id-ID');
    applyLanguage();
    expect([currentLanguage(), pickedLanguage()]).toEqual(['id', null]);
    pickLanguage('en');
    expect([currentLanguage(), pickedLanguage()]).toEqual(['en', 'en']);
    pickLanguage(null);
    expect(currentLanguage()).toBe('id');
  });
  it('tells listeners only about a real change', () => {
    device('en');
    applyLanguage();
    const fn = vi.fn();
    onLanguageChange(fn);
    pickLanguage('en');
    expect(fn).not.toHaveBeenCalled();
    pickLanguage('id');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('texts', () => {
  it('fills in values, plurals, numbers and dates the language’s way', () => {
    expect([t('zones', { n: 1 }), t('zones', { n: 1234 })]).toEqual(['1 zone', '1,234 zones']);
    expect(longDate('2026-12-24T12:00:00')).toBe('December 24, 2026');
    pickLanguage('id');
    expect([t('zones', { n: 1 }), t('zones', { n: 1234 })]).toEqual(['1 zona', '1.234 zona']);
    expect(longDate('2026-12-24T12:00:00')).toBe('24 Desember 2026');
  });
  it('shows English where a language file misses a text', () => {
    const { undo } = LANGUAGES.id.texts;
    pickLanguage('id');
    delete LANGUAGES.id.texts.undo;
    expect(t('undo')).toBe('Undo');
    LANGUAGES.id.texts.undo = undo;
  });
  it('has a name for every built-in theme', () => {
    for (const theme of allThemes()) expect(en.texts[`theme.${theme.id}` as MessageKey], theme.id).toBe(theme.name);
  });
  it('translates theme names, and keeps the name of a theme without one', () => {
    pickLanguage('id');
    expect(themeName({ id: 'paper', name: 'Paper' })).toBe('Kertas');
    expect(themeName({ id: 'my-theme', name: 'Mine' })).toBe('Mine');
  });
});
