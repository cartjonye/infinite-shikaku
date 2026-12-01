/**
 * Entry point. Shows the loading mark at once, loads saves (native storage in the
 * phone apps; instant on the web) and the bundled fonts, then starts the game,
 * which removes the loader.
 */
import './fonts.css';
import './style.css';
import { brandArt } from './art';
import { initKv } from './kv';

const art = document.querySelector('#boot .boot-art');
if (art) art.innerHTML = brandArt();

/**
 * Wait (briefly) for the fonts, so the board never paints its numbers in a fallback
 * font first. A slow or failed load just starts the game with the fallback.
 */
function fontsReady(): Promise<unknown> {
  try {
    return Promise.race([
      Promise.all([document.fonts.load('800 16px "Nunito Variable"'), document.fonts.load('700 16px "Fredoka Variable"')]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

Promise.all([
  initKv().catch(() => {
    /* storage unavailable: the game still runs, it just cannot save */
  }),
  fontsReady(),
]).then(() => import('./main'));
