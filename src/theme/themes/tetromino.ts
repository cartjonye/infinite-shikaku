/**
 * Tetromino: a retro block-arcade look. Square, bevelled blocks in bright primaries
 * on a deep navy night, with pixel-font titles. An original style in the spirit of
 * old falling-block cabinets, not a copy of any one game's colours or logo.
 * What each token does: see ./classic.ts.
 *
 * Fonts: Silkscreen (a pixel font) for titles and the board numbers; its digits stay
 * distinct down to 9 px. The interface uses Lexend: pixel fonts were tried there, but at
 * body sizes their 2, 3 and Z close up and read as 8 (a stat of "20 m²" looked like "80 m²").
 * `radius: 0` and `pieceStyle: 'bevel'` give the blocks.
 */
import { LEXEND, SILKSCREEN, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const tetromino: Theme = {
  id: 'tetromino',
  name: 'Tetromino',
  unit: 'blocks',
  dark: true,
  fonts: {
    ui: `"Lexend Variable", ${SYSTEM_STACK}`,
    display: `"Silkscreen", "Lexend Variable", ${SYSTEM_STACK}`,
    numbers: `"Silkscreen", ${SYSTEM_STACK}`,
    numbersWeight: 400,
    files: [...LEXEND, ...SILKSCREEN],
  },
  ui: {
    bg: '#0e0f1a',
    panel: 'rgba(20, 22, 40, 0.9)',
    panelSolid: '#171a30',
    line: 'rgba(255, 255, 255, 0.14)',
    text: '#f5f7ff',
    textSoft: '#d9ddf2',
    textMute: '#c5cae6',
    dim: '#a3a9cf',
    accent: '#ffd23f',
    onAccent: '#0e0f1a',
    danger: '#ff7a7a',
    bad: '#ff5555',
    ok: '#5ce65c',
    fg: '#ffffff',
    scrim: '#05060d',
    shade: '#070812',
    shadow: '#000000',
    tile: '#262a4a',
    menuBackdrop: 'blur(10px) brightness(0.4)',
  },
  art: ['#3fb6ff', '#ff5d5d', '#5ce65c', '#b57bff', '#ffd23f'],
  board: {
    bg: '#0e0f1a',
    cell: '#1d2038',
    cellClue: '#282c4d',
    fog: '#12142a',
    fogNear: '#181b33',
    fg: '#ffffff',
    text: '#f5f7ff',
    textDim: 'rgba(245, 247, 255, 0.4)',
    ink: '#0e0f1a',
    solvedInk: 'rgba(14, 15, 26, 0.6)',
    accent: '#ffd23f',
    invalid: '#555a80',
    ok: '#5ce65c',
    bad: '#ff5555',
    label: 'rgba(6, 7, 14, 0.9)',
    pieces: ['#ff5d5d', '#ffa23f', '#ffd23f', '#5ce65c', '#3fd9d0', '#3fb6ff', '#8c8cff', '#c77dff', '#ff7ac6'],
    pieceStyle: 'bevel',
    radius: 0,
  },
};
