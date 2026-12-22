/**
 * Every font file a theme can use. Each `?url` import bundles the woff2 file with
 * the app (so the phone apps work offline) but the browser only downloads it when
 * a theme that lists it is applied.
 *
 * To add a font: `npm install @fontsource/<name>` (or `@fontsource-variable/<name>`
 * for a variable font), find its `files/<name>-latin-*-normal.woff2` file(s), import
 * them here with `?url`, and export a FontSpec per file.
 */
import type { FontSpec } from './types';

import nunito from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import fredoka from '@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2?url';
import bricolage from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url';
import rubik from '@fontsource-variable/rubik/files/rubik-latin-wght-normal.woff2?url';
import lilita from '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2?url';
import outfit from '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2?url';
import unbounded from '@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2?url';
import lexend from '@fontsource-variable/lexend/files/lexend-latin-wght-normal.woff2?url';
import orbitron from '@fontsource-variable/orbitron/files/orbitron-latin-wght-normal.woff2?url';
import mplus500 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-500-normal.woff2?url';
import mplus700 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-700-normal.woff2?url';
import mplus800 from '@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-800-normal.woff2?url';
import dela from '@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2?url';
import atkinson400 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2?url';
import atkinson700 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2?url';
import silkscreen400 from '@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2?url';
import silkscreen700 from '@fontsource/silkscreen/files/silkscreen-latin-700-normal.woff2?url';

/** Fallbacks appended to every stack, for the moment before a font loads (or if it never does). */
export const SYSTEM_STACK = 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif';

export const NUNITO: FontSpec[] = [{ family: 'Nunito Variable', url: nunito, weight: '200 1000' }];
export const FREDOKA: FontSpec[] = [{ family: 'Fredoka Variable', url: fredoka, weight: '300 700' }];
export const BRICOLAGE: FontSpec[] = [{ family: 'Bricolage Grotesque Variable', url: bricolage, weight: '200 800' }];
export const RUBIK: FontSpec[] = [{ family: 'Rubik Variable', url: rubik, weight: '300 900' }];
export const LILITA: FontSpec[] = [{ family: 'Lilita One', url: lilita, weight: '400' }];
export const OUTFIT: FontSpec[] = [{ family: 'Outfit Variable', url: outfit, weight: '100 900' }];
export const UNBOUNDED: FontSpec[] = [{ family: 'Unbounded Variable', url: unbounded, weight: '200 900' }];
export const LEXEND: FontSpec[] = [{ family: 'Lexend Variable', url: lexend, weight: '100 900' }];
export const ORBITRON: FontSpec[] = [{ family: 'Orbitron Variable', url: orbitron, weight: '400 900' }];
export const MPLUS_ROUNDED: FontSpec[] = [
  { family: 'M PLUS Rounded 1c', url: mplus500, weight: '500' },
  { family: 'M PLUS Rounded 1c', url: mplus700, weight: '700' },
  { family: 'M PLUS Rounded 1c', url: mplus800, weight: '800' },
];
export const DELA_GOTHIC: FontSpec[] = [{ family: 'Dela Gothic One', url: dela, weight: '400' }];
export const ATKINSON: FontSpec[] = [
  { family: 'Atkinson Hyperlegible', url: atkinson400, weight: '400' },
  { family: 'Atkinson Hyperlegible', url: atkinson700, weight: '700' },
];
export const SILKSCREEN: FontSpec[] = [
  { family: 'Silkscreen', url: silkscreen400, weight: '400' },
  { family: 'Silkscreen', url: silkscreen700, weight: '700' },
];

/** Latin unicode range, the same as @fontsource's latin subset. */
export const LATIN_RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
