/**
 * High contrast: an accessibility theme. Pure black and white, strong borders, a
 * bright yellow accent, and pieces drawn with a dark outline so neighbours separate by
 * edge as well as by colour. What each token does: see ./classic.ts.
 *
 * Text pairs reach at least 7:1 (WCAG AAA); tests/themes.test.ts holds it to that.
 * The piece colours start from the Okabe–Ito palette, which stays distinct for the
 * common kinds of colour blindness, lightened where needed so black numbers read at 7:1.
 * Atkinson Hyperlegible was designed by the Braille Institute for low-vision readers.
 */
import { ATKINSON, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const highContrast: Theme = {
  id: 'high-contrast',
  name: 'High contrast',
  unit: 'squares',
  dark: true,
  fonts: {
    ui: `"Atkinson Hyperlegible", ${SYSTEM_STACK}`,
    display: `"Atkinson Hyperlegible", ${SYSTEM_STACK}`,
    numbers: `"Atkinson Hyperlegible", ${SYSTEM_STACK}`,
    numbersWeight: 700,
    files: [...ATKINSON],
  },
  ui: {
    bg: '#000000',
    panel: 'rgba(0, 0, 0, 0.94)',
    panelSolid: '#0a0a0a',
    line: 'rgba(255, 255, 255, 0.5)',
    text: '#ffffff',
    textSoft: '#ffffff',
    textMute: '#f0f0f0',
    dim: '#d9d9d9',
    accent: '#ffd400',
    onAccent: '#000000',
    danger: '#ff9e9e',
    bad: '#ff7070',
    ok: '#00e676',
    fg: '#ffffff',
    scrim: '#000000',
    shade: '#000000',
    shadow: '#000000',
    tile: '#333333',
    menuBackdrop: 'blur(12px) brightness(0.3) grayscale(0.6)',
  },
  art: ['#56b4e9', '#e69f00', '#3ccf9e', '#e68fc2', '#f0e442'],
  board: {
    bg: '#000000',
    cell: '#1a1a1a',
    cellClue: '#383838',
    fog: '#0d0d0d',
    fogNear: '#161616',
    fg: '#ffffff',
    text: '#ffffff',
    textDim: 'rgba(255, 255, 255, 0.65)',
    ink: '#000000',
    solvedInk: 'rgba(0, 0, 0, 0.75)',
    accent: '#ffd400',
    invalid: '#808080',
    ok: '#00e676',
    bad: '#ff5252',
    label: 'rgba(0, 0, 0, 0.94)',
    // Okabe–Ito based: orange, sky blue, bluish green, yellow, blue, vermilion, reddish purple; then white and grey
    pieces: ['#e69f00', '#56b4e9', '#3ccf9e', '#f0e442', '#7fb2f0', '#ff8a3d', '#e68fc2', '#ffffff', '#b8b8b8'],
    pieceStyle: 'outline',
    radius: 0.1,
  },
};
