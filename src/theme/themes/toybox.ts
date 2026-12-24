/**
 * Toybox: chunky, glossy blocks in a tray, which wake up and smile when the board is
 * solved. Pictures: src/scenes/toybox.ts. What each token does: see ./classic.ts.
 */
import { TOYBOX_PIECES } from '../../scenes/toybox';
import { LILITA, RUBIK, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const toybox: Theme = {
  id: 'toybox',
  name: 'Toybox',
  unit: 'cubes',
  dark: false,
  scene: 'toybox',
  fonts: {
    ui: `"Rubik Variable", ${SYSTEM_STACK}`,
    display: `"Lilita One", "Rubik Variable", ${SYSTEM_STACK}`,
    numbers: `"Rubik Variable", ${SYSTEM_STACK}`,
    numbersWeight: 800,
    files: [...RUBIK, ...LILITA],
  },
  ui: {
    bg: '#8fa6ff',
    panel: 'rgba(255, 255, 255, 0.96)',
    panelSolid: '#ffffff',
    line: 'rgba(27, 31, 94, 0.16)',
    text: '#1b1f5e',
    textSoft: '#262b6c',
    textMute: '#2c3274',
    dim: '#2c3274',
    accent: '#3a45c4',
    onAccent: '#ffffff',
    danger: '#b3261e',
    bad: '#c4281c',
    ok: '#138a64',
    fg: '#1b1f5e',
    scrim: '#1b1f5e',
    shade: '#b9c7ff',
    shadow: '#1b1f5e',
    tile: '#c9d3ff',
    menuBackdrop: 'blur(12px)',
    cta: '#ffc933',
    onCta: '#1b1f5e',
  },
  art: ['#5cc8ff', '#ff8575', '#3fd0a0', '#c1a6ff', '#ffc933'],
  board: {
    bg: '#2b3596',
    cell: '#4250cf',
    cellClue: '#4c5adb',
    fog: '#303ba4',
    fogNear: '#3643b2',
    fg: '#ffffff',
    text: '#ffffff',
    textDim: 'rgba(255, 255, 255, 0.75)',
    ink: '#1b1f5e',
    solvedInk: 'rgba(27, 31, 94, 0.6)',
    accent: '#ffc933',
    invalid: '#8b93c9',
    ok: '#7df0bd',
    bad: '#ff8a7d',
    label: 'rgba(20, 24, 84, 0.96)',
    pieces: TOYBOX_PIECES,
    pieceStyle: 'block',
    radius: 0.24,
  },
};
