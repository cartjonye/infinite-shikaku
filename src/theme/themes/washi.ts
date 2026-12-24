/**
 * Washi: indigo-dyed paper (aizome) with cream text and traditional Japanese colours:
 * sakura, matcha, yamabuki gold, wisteria, persimmon. A nod to Shikaku's origins in
 * Japanese puzzle magazines. What each token does: see ./classic.ts.
 *
 * Fonts: M PLUS Rounded 1c for the interface and numbers, Dela Gothic One for titles.
 * Dela has a single weight; the stylesheet turns off fake bold, so titles use it as is.
 */
import { DELA_GOTHIC, MPLUS_ROUNDED, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const washi: Theme = {
  id: 'washi',
  name: 'Washi',
  unit: 'mats',
  dark: true,
  fonts: {
    ui: `"M PLUS Rounded 1c", ${SYSTEM_STACK}`,
    display: `"Dela Gothic One", "M PLUS Rounded 1c", ${SYSTEM_STACK}`,
    numbers: `"M PLUS Rounded 1c", ${SYSTEM_STACK}`,
    numbersWeight: 800,
    files: [...MPLUS_ROUNDED, ...DELA_GOTHIC],
  },
  ui: {
    bg: '#1b2340',
    panel: 'rgba(30, 38, 68, 0.88)',
    panelSolid: '#222b4a',
    line: 'rgba(244, 236, 220, 0.12)',
    text: '#f4ecdc',
    textSoft: '#e2d8c4',
    textMute: '#d3c8b2',
    dim: '#b4aa93',
    accent: '#f2b84b',
    onAccent: '#1b2340',
    danger: '#ff9a85',
    bad: '#f0705f',
    ok: '#a8d494',
    fg: '#f4ecdc',
    scrim: '#0b1020',
    shade: '#10162b',
    shadow: '#000000',
    tile: '#2e3a5f',
    menuBackdrop: 'blur(12px) brightness(0.42) saturate(0.7)',
  },
  art: ['#a8cf93', '#f2a7b5', '#f2b84b', '#a99bd0', '#f08a62'],
  board: {
    bg: '#1b2340',
    cell: '#27315a',
    cellClue: '#303b67',
    fog: '#1f2848',
    fogNear: '#242e52',
    fg: '#f4ecdc',
    text: '#f4ecdc',
    textDim: 'rgba(244, 236, 220, 0.4)',
    ink: '#1b2340',
    solvedInk: 'rgba(27, 35, 64, 0.6)',
    accent: '#f2b84b',
    invalid: '#5d6688',
    ok: '#a8d494',
    bad: '#ff7a6b',
    label: 'rgba(12, 16, 32, 0.9)',
    // sakura, matcha, yamabuki, fuji (wisteria), kaki (persimmon), asagi, kinari, ume, moegi
    pieces: ['#f2a7b5', '#a8cf93', '#f2b84b', '#b3a6dc', '#f39a72', '#8fc8cf', '#eed9b4', '#d9a6cf', '#cfd37f'],
    pieceStyle: 'flat',
    radius: 0.22,
  },
};
