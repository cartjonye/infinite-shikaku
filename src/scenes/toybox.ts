/** Toybox: rectangles are chunky blocks that wake up and smile when the board is solved. */
import { anim, at, bannerSvg, circle as C, line as L, packZones, path as P, rect as R, screenSvg, seeded } from './svg';
import type { Scene } from './types';

const NAVY = '#1B1F5E';
/** Block colours, in the order of the theme's `pieces`, with their shaded lower edge. */
const BLOCKS: [string, string][] = [
  ['#FF8575', '#C8402F'],
  ['#FFC933', '#CC8A00'],
  ['#3FD0A0', '#138A64'],
  ['#5CC8FF', '#1583C4'],
  ['#C1A6FF', '#7650D6'],
  ['#FF9F43', '#C7660A'],
  ['#FF8CC6', '#CC4590'],
  ['#A6E04B', '#639A12'],
  ['#FFE3B8', '#D0A35F'],
];
export const TOYBOX_PIECES = BLOCKS.map((b) => b[0]);

type Mood = 'happy' | 'open' | 'wink' | 'sleep';
function face(mood: Mood): string {
  const eyes = {
    happy: L('M-11 -3q3 -5 6 0M5 -3q3 -5 6 0', NAVY, 2.8),
    open: C(-8, -4, 3.4, NAVY) + C(8, -4, 3.4, NAVY) + C(-7, -5.2, 1.2, '#fff') + C(9, -5.2, 1.2, '#fff'),
    wink: C(-8, -4, 3.4, NAVY) + L('M5 -4h6', NAVY, 2.8),
    sleep: L('M-11 -4q3 4 6 0M5 -4q3 4 6 0', NAVY, 2.6),
  }[mood];
  const smile = L('M-5 4q5 5 10 0', NAVY, 2.8);
  const mouth = { happy: P('M-6 3h12a6 6 0 0 1 -12 0z', NAVY), open: smile, wink: smile, sleep: C(0, 5, 2.2, NAVY) }[mood];
  return eyes + mouth + C(-14, 3, 3, '#fff', 'opacity=".45"') + C(14, 3, 3, '#fff', 'opacity=".45"');
}
const block = (x: number, y: number, w: number, h: number, i: number, mood?: Mood, r = 14) =>
  R(x, y, w, h, r, BLOCKS[i][1]) + R(x, y, w, h - 7, r, BLOCKS[i][0]) + R(x + 6, y + 4, w - 12, Math.min(8, h / 5), 4, '#fff', 'opacity=".5"') +
  (mood ? at(x + w / 2, y + (h - 7) / 2 + 3, face(mood)) : '');

const BG = '#8FA6FF';
const ground = () => {
  const rnd = seeded(5);
  let o = R(-500, 0, 1390, 844, 0, BG);
  for (let i = 0; i < 16; i++) {
    const s = 110 + rnd() * 120;
    const x = -500 + i * 88;
    const y = 100 + rnd() * 680;
    o += R(x, y, s, s, s * 0.24, '#fff', `opacity=".12" transform="rotate(${(rnd() * 40 - 20).toFixed(0)} ${x + s / 2} ${y + s / 2})"`);
  }
  return o;
};

export const toybox: Scene = {
  id: 'toybox',
  backdrop: () => screenSvg(ground()),
  menu: () => {
    const hop = (d: number, body: string) => `<g class="sc-hop" style="animation-delay:-${d}s">${body}</g>`;
    let o = ground();
    let shelf = '';
    // a shelf of blocks across the whole width
    shelf += hop(0.2, block(20, 250, 112, 64, 3, 'happy')) + hop(0.9, block(140, 210, 70, 104, 1, 'open')) + hop(0.5, block(218, 262, 132, 52, 0, 'wink') + block(232, 204, 56, 58, 2, 'sleep') + block(296, 224, 48, 38, 4));
    for (const [x, m] of [[-480, 'happy'], [-250, 'wink'], [400, 'open'], [640, 'happy']] as [number, Mood][])
      shelf += hop(x % 7 / 5 + 1, block(x, 240, 120, 74, Math.abs(x) % 9, m) + block(x + 128, 266, 90, 48, (Math.abs(x) + 4) % 9, 'open'));
    shelf += R(-500, 314, 1390, 12, 0, '#6F88EE');
    o += at(0, 48, shelf);
    return screenSvg(o);
  },
  pause: () => {
    const z = (x: number, y: number, s: number) => L(`M${x} ${y}h${s}l-${s} ${s}h${s}`, NAVY, 3.4);
    return bannerSvg(R(0, 0, 350, 130, 0, BG) + block(40, 74, 90, 60, 3, 'sleep') + block(138, 46, 64, 88, 1, 'sleep') + block(210, 82, 110, 52, 6, 'sleep') + anim('sc-glow', z(216, 48, 11) + z(238, 30, 8)));
  },
  results: (sizes) => {
    const { zones, w, h } = packZones(sizes, 300, 140, 4);
    const x0 = 175 - w / 2;
    const moods: Mood[] = ['happy', 'open', 'wink'];
    // stacked: the biggest row at the bottom
    const o = zones.map((z, i) => block(x0 + z.x, 8 + h - z.y - z.s, z.s, z.s, (i * 2 + 2) % 9, z.s > 38 ? moods[i % 3] : undefined, Math.min(12, z.s / 4))).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 ${(h + 18).toFixed(0)}" aria-hidden="true">${o}</svg>`;
  },
  tiles: BLOCKS.map(() => ''),
  sprites: Object.fromEntries((['happy', 'open', 'wink'] as Mood[]).map((m) => [m, { box: [-18, -12, 36, 24], body: face(m) }])),
  props: (_slot, w, h, rnd) => [{ sprite: ['happy', 'open', 'wink'][Math.floor(rnd() * 3)], x: w / 2, y: h / 2, scale: Math.min(1.7, Math.max(1, Math.min(w, h) * 0.8)) }],
  signs: false,
  frame: ['#3541B8', '#232B87'],
  solved: 'Perfect fit!',
  confetti: TOYBOX_PIECES.slice(0, 8),
};
