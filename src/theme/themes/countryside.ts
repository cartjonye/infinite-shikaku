/**
 * Countryside: the default. Rectangles are fields seen from above under a clear sky,
 * and a solved board fills with animals. The pictures live in src/scenes/countryside.ts;
 * what each token does: see ./classic.ts.
 */
import { COUNTRYSIDE_PIECES } from '../../scenes/countryside';
import { BRICOLAGE, NUNITO, SYSTEM_STACK } from '../fonts';
import type { Theme } from '../types';

export const countryside: Theme = {
  id: 'countryside',
  name: 'Countryside',
  unit: 'm2',
  dark: false,
  scene: 'countryside',
  fonts: {
    ui: `"Nunito Variable", ${SYSTEM_STACK}`,
    display: `"Bricolage Grotesque Variable", "Nunito Variable", ${SYSTEM_STACK}`,
    numbers: `"Nunito Variable", ${SYSTEM_STACK}`,
    numbersWeight: 900,
    files: [...NUNITO, ...BRICOLAGE],
  },
  ui: {
    bg: '#cdebf7',
    panel: 'rgba(255, 255, 255, 0.95)',
    panelSolid: '#ffffff',
    line: 'rgba(31, 58, 28, 0.16)',
    text: '#1f3a1c',
    textSoft: '#2c4a28',
    textMute: '#3a5636',
    dim: '#3f5a3c',
    accent: '#b83222',
    onAccent: '#ffffff',
    danger: '#a8261a',
    bad: '#c0281c',
    ok: '#2e7d32',
    fg: '#1f3a1c',
    scrim: '#1f3a1c',
    shade: '#e9f5dc',
    shadow: '#1f3a1c',
    tile: '#d8e8b8',
    menuBackdrop: 'blur(12px)',
  },
  art: ['#84cdea', '#f7a8b8', '#8fcb6b', '#c9b4f2', '#f5ce57'],
  board: {
    bg: '#bfe09a',
    cell: '#eaf3d0',
    cellClue: '#f8fbea',
    fog: '#a9d282',
    fogNear: '#b4d98e',
    fg: '#1f3a1c',
    text: '#12220e',
    textDim: 'rgba(18, 34, 14, 0.75)',
    ink: '#12220e',
    solvedInk: 'rgba(18, 34, 14, 0.6)',
    accent: '#c8402e',
    invalid: '#a9a08c',
    ok: '#2e7d32',
    bad: '#c8321f',
    label: 'rgba(255, 255, 255, 0.97)',
    pieces: COUNTRYSIDE_PIECES,
    pieceStyle: 'field',
    radius: 0.18,
  },
};
