/**
 * The built-in themes. The order of registerTheme() calls is the order of the
 * picker on the Profile screen. To add a theme, see the guide at the top of
 * ./classic.ts.
 */
import { registerTheme } from '../registry';
import { countryside } from './countryside';
import { night } from './night';
import { toybox } from './toybox';
import { classic } from './classic';
import { highContrast } from './high-contrast';
import { neon } from './neon';
import { paper } from './paper';
import { tetromino } from './tetromino';
import { washi } from './washi';

registerTheme(countryside);
registerTheme(toybox);
registerTheme(night);
registerTheme(classic);
registerTheme(paper);
registerTheme(neon);
registerTheme(washi);
registerTheme(tetromino);
registerTheme(highContrast);

/** The theme for new players, and the fallback for an unknown saved id. */
export const DEFAULT_THEME = countryside;
