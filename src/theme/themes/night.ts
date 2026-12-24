/**
 * Night windows: rectangles light up as the windows of an apartment block, and a solved
 * board shows who is home. Pictures: src/scenes/night.ts. Tokens: see ./classic.ts.
 */
import { NIGHT_PIECES } from '../../scenes/night';
import { OUTFIT, SYSTEM_STACK, UNBOUNDED } from '../fonts';
import type { Theme } from '../types';

export const night: Theme = {
  id: 'night-windows',
  name: 'Night windows',
  unit: 'rooms',
  dark: true,
  scene: 'night',
  fonts: {
    ui: `"Outfit Variable", ${SYSTEM_STACK}`,
    display: `"Unbounded Variable", "Outfit Variable", ${SYSTEM_STACK}`,
    numbers: `"Outfit Variable", ${SYSTEM_STACK}`,
    numbersWeight: 800,
    files: [...OUTFIT, ...UNBOUNDED],
  },
  ui: {
    bg: '#1d1846',
    panel: 'rgba(64, 53, 122, 0.94)',
    panelSolid: '#2a2257',
    line: 'rgba(255, 255, 255, 0.18)',
    text: '#ffffff',
    textSoft: '#e6e0fa',
    textMute: '#dad3f5',
    dim: '#c9c0ec',
    accent: '#ffd27a',
    onAccent: '#1c1638',
    danger: '#ff9d8f',
    bad: '#ff7a6b',
    ok: '#8fe3b0',
    fg: '#ffffff',
    scrim: '#120e28',
    shade: '#1a1438',
    shadow: '#000000',
    tile: '#3b3072',
    menuBackdrop: 'blur(12px) brightness(0.5)',
  },
  art: ['#a9c8ff', '#f9a6c2', '#8fe3d6', '#d3b8ff', '#ffd27a'],
  board: {
    bg: '#2c1f4a',
    cell: '#1f1a40',
    cellClue: '#272150',
    fog: '#33255a',
    fogNear: '#3b2b66',
    fg: '#ffffff',
    text: '#ffffff',
    textDim: 'rgba(255, 255, 255, 0.7)',
    ink: '#1c1638',
    solvedInk: 'rgba(28, 22, 56, 0.6)',
    accent: '#ffd27a',
    invalid: '#7d74a8',
    ok: '#ffd27a',
    bad: '#ff7a6b',
    label: 'rgba(18, 14, 40, 0.94)',
    pieces: NIGHT_PIECES,
    pieceStyle: 'window',
    radius: 0.1,
  },
};
