/**
 * The built-in themes. The order of registerTheme() calls is the order of the
 * picker on the Profile screen. To add a theme, see the guide at the top of
 * ./classic.ts.
 */
import { registerTheme } from '../registry';
import { classic } from './classic';

registerTheme(classic);

/** The theme for new players, and the fallback for an unknown saved id. */
export const DEFAULT_THEME = classic;
