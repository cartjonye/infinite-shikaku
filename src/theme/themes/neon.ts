/**
 * Neon: near-black with saturated cyan, magenta and lime, and pieces that glow.
 * What each token does: see ./classic.ts.
 *
 * Fonts: Lexend for the interface and numbers (designed for easy reading),
 * Orbitron for titles. The glow is drawn only at playable zoom, so wide views stay fast.
 */
import { LEXEND, ORBITRON, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const neon: Theme = {
  id: 'neon',
  name: 'Neon',
  unit: 'pixels',
  dark: true,
  fonts: {
    ui: `"Lexend Variable", ${SYSTEM_STACK}`,
    display: `"Orbitron Variable", "Lexend Variable", ${SYSTEM_STACK}`,
    numbers: `"Lexend Variable", ${SYSTEM_STACK}`,
    numbersWeight: 700,
    files: [...LEXEND, ...ORBITRON],
  },
  ui: {
    bg: '#07070d',
    panel: 'rgba(16, 14, 30, 0.86)',
    panelSolid: '#110f1f',
    line: 'rgba(255, 255, 255, 0.1)',
    text: '#f2f0ff',
    textSoft: '#d6d2f0',
    textMute: '#c2bde3',
    dim: '#9c96c8',
    accent: '#2ef2ff',
    onAccent: '#07070d',
    danger: '#ff5c8a',
    bad: '#ff3d6e',
    ok: '#39ff9f',
    fg: '#ffffff',
    scrim: '#020205',
    shade: '#04040a',
    shadow: '#000000',
    tile: '#1c1a33',
    menuBackdrop: 'blur(12px) brightness(0.45) saturate(1.3)',
  },
  art: ['#2ef2ff', '#ff4fd8', '#39ff9f', '#b48cff', '#ffe14f'],
  board: {
    bg: '#07070d',
    cell: '#14122a',
    cellClue: '#1f1b3d',
    fog: '#0c0b18',
    fogNear: '#121027',
    fg: '#ffffff',
    text: '#f2f0ff',
    textDim: 'rgba(242, 240, 255, 0.4)',
    ink: '#07070d',
    solvedInk: 'rgba(7, 7, 13, 0.6)',
    accent: '#2ef2ff',
    invalid: '#4a4670',
    ok: '#39ff9f',
    bad: '#ff3d6e',
    label: 'rgba(4, 4, 10, 0.9)',
    pieces: ['#2ef2ff', '#ff4fd8', '#39ff9f', '#ffe14f', '#b48cff', '#ff8a3d', '#4fa3ff', '#c6ff3d', '#ff5c8a'],
    pieceStyle: 'glow',
    radius: 0.2,
  },
};
