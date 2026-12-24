/**
 * The game's languages. The device's language decides, unless the player picked one
 * on the Profile screen.
 *
 * Every file in ./languages is one language, named by its code (id.json). Adding a
 * file adds the language; nothing else needs to change. The guide is in the README.
 */
import { KEY_PREFIX, kv } from '../kv';
import en from './languages/en.json';

/** A text, or its plural forms when it depends on a count `n`. */
type Message = string | (Partial<Record<Intl.LDMLPluralRule, string>> & { other: string });
/** English is the reference: its keys are the full list of texts. */
export type MessageKey = keyof typeof en.texts;
export interface Language {
  /** Its own name for itself, shown in the picker whatever language is in use. */
  name: string;
  /** For numbers, dates and plural forms, e.g. "id-ID". */
  locale: string;
  texts: Partial<Record<MessageKey, Message>>;
}

const files = import.meta.glob<Language>('./languages/*.json', { eager: true, import: 'default' });
export const LANGUAGES: Record<string, Language> = Object.fromEntries(
  Object.entries(files).map(([path, l]) => [path.slice(path.lastIndexOf('/') + 1, -'.json'.length).toLowerCase(), l]),
);
const FALLBACK = 'en';

/** The player's pick; absent while the device decides. */
const LANGUAGE_KEY = `${KEY_PREFIX}language`;

const has = (x: string | null): x is string => !!x && Object.prototype.hasOwnProperty.call(LANGUAGES, x);

/** The first of these language tags ("pt-BR", "id") the game has, or English. A regional file (pt-br.json) wins over the plain one. */
export function matchLanguage(tags: readonly string[]): string {
  for (const tag of tags) {
    const full = tag.toLowerCase().replace(/_/g, '-');
    const base = full.split('-')[0];
    // "in" is Indonesian's old code, still sent by some Android versions
    for (const code of [full, base === 'in' ? 'id' : base]) if (has(code)) return code;
  }
  return FALLBACK;
}
export function deviceLanguage(): string {
  if (typeof navigator === 'undefined') return FALLBACK;
  return matchLanguage(navigator.languages?.length ? navigator.languages : [navigator.language ?? '']);
}

/** The language the player picked, or null while the device decides. */
export function pickedLanguage(): string | null {
  const l = kv.get(LANGUAGE_KEY);
  return has(l) ? l : null;
}

let current: string = FALLBACK;
let plural = new Intl.PluralRules(LANGUAGES[current].locale);
const listeners = new Set<() => void>();
export const currentLanguage = (): string => current;
/** Call fn after the language changes, once the page's fixed texts are updated. */
export function onLanguageChange(fn: () => void) {
  listeners.add(fn);
}

/** Use the player's pick, or else the device's language. */
export function applyLanguage() {
  const next = pickedLanguage() ?? deviceLanguage();
  const changed = next !== current;
  current = next;
  plural = new Intl.PluralRules(LANGUAGES[current].locale);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current;
    translatePage();
  }
  if (changed) for (const fn of listeners) fn();
}

/** Save the player's pick (null: follow the device) and use it. */
export function pickLanguage(l: string | null) {
  if (l) kv.set(LANGUAGE_KEY, l);
  else kv.remove(LANGUAGE_KEY);
  applyLanguage();
}

/** A text in the current language. Numbers are written the language's way. */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  const m: Message = LANGUAGES[current].texts[key] ?? en.texts[key]; // an untranslated text shows in English
  const text = typeof m === 'string' ? m : (m[plural.select(Number(params.n))] ?? m.other);
  return text.replace(/\{(\w+)\}/g, (whole, name) => {
    const v = params[name];
    return v === undefined ? whole : typeof v === 'number' ? num(v) : v;
  });
}

/** A theme's name; a theme without a translation keeps its own. */
export const themeName = (theme: { id: string; name: string }) => {
  const key = `theme.${theme.id}`;
  return key in en.texts ? t(key as MessageKey) : theme.name;
};

export const num = (n: number) => n.toLocaleString(LANGUAGES[current].locale);
export const longDate = (at: number | string) =>
  new Date(at).toLocaleDateString(LANGUAGES[current].locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** Fill the fixed texts of index.html: data-i18n (text), data-i18n-label (aria-label), data-i18n-title. */
function translatePage() {
  const each = (attr: string, set: (el: HTMLElement, text: string) => void) =>
    document.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((el) => set(el, t(el.getAttribute(attr) as MessageKey)));
  each('data-i18n', (el, text) => (el.textContent = text));
  each('data-i18n-label', (el, text) => el.setAttribute('aria-label', text));
  each('data-i18n-title', (el, text) => (el.title = text));
}
