/**
 * Entry point. Shows the loading mark at once, loads saves (native storage in the
 * phone apps; instant on the web), applies the player's theme and waits briefly for
 * its fonts, then starts the game, which removes the loader.
 */
import './style.css';
import { brandArt } from './art';
import { initKv } from './kv';
import { applyLanguage } from './i18n';
import { applyTheme, bootThemeId, loadThemeFonts, loadThemeId } from './theme';

applyLanguage();
// the loading mark in the last theme used (its colours were already set by index.html)
const remembered = bootThemeId();
if (remembered) applyTheme(remembered);
const art = document.querySelector('#boot .boot-art');
if (art) art.innerHTML = brandArt();

/** Wait at most 1.5 s, so a slow or failed font load never keeps the game from starting. */
const briefly = (p: Promise<unknown>) => Promise.race([p.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 1500))]);

initKv()
  .catch(() => {
    /* storage unavailable: the game still runs, it just cannot save */
  })
  .then(() => {
    // the saved language and theme are known only once storage is loaded (native storage is async)
    applyLanguage();
    const theme = applyTheme(loadThemeId());
    // so the board never paints its numbers in a fallback font first
    return briefly(loadThemeFonts(theme));
  })
  .then(() => import('./main'));
