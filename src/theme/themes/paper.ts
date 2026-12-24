/**
 * Paper: a light theme. Warm off-white like a puzzle book, ink-dark text and a
 * burnt-orange accent. What each token does: see ./classic.ts.
 *
 * Light-theme notes: `fg` and `ui.fg` are a dark ink (overlays darken instead of
 * lighten), `shade` is light (the menu backdrop is washed out, not darkened), and the
 * accent is deep enough to read as text on the paper (pills, stats).
 */
import { FREDOKA, NUNITO, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const paper: Theme = {
  id: 'paper',
  name: 'Paper',
  unit: 'squares',
  dark: false,
  fonts: {
    ui: `"Nunito Variable", ${SYSTEM_STACK}`,
    display: `"Fredoka Variable", "Nunito Variable", ${SYSTEM_STACK}`,
    numbers: `"Nunito Variable", ${SYSTEM_STACK}`,
    numbersWeight: 800,
    files: [...NUNITO, ...FREDOKA],
  },
  ui: {
    bg: '#f4efe6',
    panel: 'rgba(255, 252, 246, 0.9)',
    panelSolid: '#fffaf2',
    line: 'rgba(40, 34, 26, 0.14)',
    text: '#1f1b16',
    textSoft: '#3a342c',
    textMute: '#4a4339',
    dim: '#685f53',
    accent: '#a4540f',
    onAccent: '#ffffff',
    danger: '#b42318',
    bad: '#c4321f',
    ok: '#2f8f5b',
    fg: '#2a241b',
    scrim: '#7a6d58',
    shade: '#f7f2ea',
    shadow: '#000000',
    tile: '#e4dccd',
    menuBackdrop: 'blur(12px) brightness(1.04) saturate(0.7) opacity(0.5)',
  },
  art: ['#6fa8dc', '#e8896f', '#6fbf95', '#a98bdc', '#e8b54a'],
  board: {
    bg: '#efe8dc',
    cell: '#e2d9c9',
    cellClue: '#d6cbb6',
    fog: '#e9e1d3',
    fogNear: '#e3dacb',
    fg: '#2a241b',
    text: '#1f1b16',
    textDim: 'rgba(31, 27, 22, 0.45)',
    ink: '#1f1b16',
    solvedInk: 'rgba(31, 27, 22, 0.5)',
    accent: '#b4621a',
    invalid: '#9a917f',
    ok: '#2f8f5b',
    bad: '#d0342c',
    label: 'rgba(255, 252, 246, 0.94)',
    pieces: ['#f2a48c', '#f3cf6b', '#8fd1ae', '#8dbbeb', '#bea3ee', '#ef9bc0', '#a9d77a', '#7fcfd3', '#efb88a'],
    pieceStyle: 'flat',
    radius: 0.16,
  },
};
