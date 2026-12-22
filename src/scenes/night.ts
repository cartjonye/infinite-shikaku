/** Night windows: rectangles are windows, and a solved board has everyone home. */
import { anim, at, bannerSvg, circle as C, line as L, packZones, path as P, rect as R, screenSvg, seeded } from './svg';
import type { Prop, Scene } from './types';

const INK = '#1C1638';
const DEEP = '#120E28';
const PANE = '#1F1A40';
/** Window lights, in the order of the theme's `pieces`. */
export const NIGHT_PIECES = ['#FFD27A', '#FFB38A', '#8FE3D6', '#F9A6C2', '#FFE9A8', '#A9C8FF', '#FFC05C', '#D3B8FF', '#BFE6A0'];

const cat = P('M-9 0C-12 -12 -6 -18 0 -18S11 -10 9 0z', INK) + C(4, -20, 7, INK) + P('M-2 -23l1 -8 5 4zM10 -23l-1 -8 -5 4z', INK) + L('M-9 -2q-9 -2 -6 -12', INK, 3.5);
const plant =
  P('M-9 -13H9L6 0H-6z', INK) +
  [-58, -28, 0, 28, 58].map((a) => `<ellipse cx="0" cy="-10" rx="4.5" ry="10.5" transform="translate(0 -13) rotate(${a})" fill="${INK}"/>`).join('');
const lamp = P('M-12 38L-7 24H7L12 38z', INK) + L('M0 24V0', INK, 2.5);
const reader =
  P('M-16 0C-16 -20 -8 -26 0 -26S16 -20 16 0z', INK) + C(0, -35, 9, INK) + C(6, -43, 5, INK) + P('M-13 -14L0 -10 13 -14V-3L0 1 -13 -3z', '#fff', 'opacity=".85"');
const cook =
  P('M-12 0V-20Q-12 -28 0 -28T12 -20V0z', INK) + C(0, -37, 8, INK) + L('M12 -18L22 -22', INK, 4) + P('M20 -26h14v7h-14z', INK) + L('M24 -31q-3 -4 0 -7M30 -31q-3 -4 0 -7', INK, 2);
const guitar =
  P('M-13 0V-20Q-13 -28 0 -28T13 -20V0z', INK) + C(-1, -37, 8, INK) + L('M2 -14L26 -28', INK, 4) + C(0, -13, 7, '#fff', 'opacity=".8"') + C(0, -13, 2.5, INK);
const PEOPLE = [reader, cook, guitar];

function building(x: number, y: number, w: number, colour: string, seed: number): string {
  const rnd = seeded(seed);
  let o = R(x, y, w, 860 - y, 3, colour) + R(x - 4, y - 6, w + 8, 9, 2, colour);
  const cols = Math.floor((w - 8) / 25);
  const gap = (w - cols * 16) / (cols + 1);
  for (let yy = y + 14; yy < 830; yy += 32)
    for (let k = 0; k < cols; k++) {
      const lit = rnd() < 0.5;
      o += R(x + gap + k * (16 + gap), yy, 16, 20, 2.5, lit ? NIGHT_PIECES[Math.floor(rnd() * 7)] : PANE);
    }
  return o;
}
function sky(moonX: number, moonY: number, id: string): string {
  const rnd = seeded(3);
  let o = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D1846"/><stop offset=".55" stop-color="#4B2E74"/><stop offset="1" stop-color="#A24D84"/></linearGradient><mask id="${id}m"><rect x="-500" width="1390" height="844" fill="#fff"/><circle cx="${moonX + 12}" cy="${moonY - 10}" r="26"/></mask></defs>`;
  o += R(-500, 0, 1390, 844, 0, `url(#${id})`);
  for (let i = 0; i < 130; i++) o += C(-500 + rnd() * 1390, rnd() * 330, [1, 1.4, 2][Math.floor(rnd() * 3)], '#fff', 'opacity=".75"');
  return o + C(moonX, moonY, 30, '#FFF0C2', `mask="url(#${id}m)"`);
}
const tram =
  R(0, -34, 170, 34, 9, '#E8536B') + [0, 1, 2, 3, 4].map((i) => R(10 + i * 31, -27, 24, 15, 3, '#FFE9A8')).join('') + [0, 2, 3].map((i) => C(22 + i * 31, -15, 5, INK)).join('') +
  R(0, -9, 170, 4, 0, '#fff', 'opacity=".7"') + C(34, 1, 5, DEEP) + C(136, 1, 5, DEEP) + L('M70 -34l14 -14 14 14', DEEP, 3);
const far = (y: number, seed: number) => [-490, -380, -270, -160, 400, 510, 620, 730].map((x, i) => building(x, y + ((i * 37) % 60), 94, i % 2 ? '#372457' : '#4A2D66', seed + i)).join('');

export const night: Scene = {
  id: 'night',
  backdrop: () =>
    screenSvg(sky(-150, 130, 'nb') + far(520, 40) + building(-30, 600, 84, '#372457', 21) + building(330, 580, 90, '#372457', 22) + building(50, 660, 120, '#4A2D66', 23) + building(196, 644, 126, '#4A2D66', 24)),
  menu: () => {
    let o = sky(320, 96, 'nm') + far(250, 60);
    o += building(-24, 230, 84, '#372457', 1) + building(306, 210, 90, '#372457', 2) + building(66, 262, 100, '#4A2D66', 5) + building(214, 246, 92, '#4A2D66', 8) + building(140, 292, 90, '#5B3575', 11);
    o += R(-500, 344, 1390, 500, 0, '#1A1438') + R(-500, 344, 1390, 3, 0, '#E8536B') + at(196, 342, anim('sc-ride', tram));
    return screenSvg(o);
  },
  pause: () =>
    bannerSvg(R(0, 0, 350, 130, 0, '#8A5A3C') + R(20, 16, 310, 140, 6, DEEP) + R(23, 19, 304, 140, 4, '#FFD27A') + R(23, 19, 304, 44, 4, '#fff', 'opacity=".22"') + at(120, 130, reader, 1.7) + at(214, 130, plant, 1.8) + at(276, 130, cat, 1.6) + at(170, 19, lamp, 1.1)),
  results: (sizes) => {
    const { zones, w, h } = packZones(sizes, 270, 130, 6);
    const x0 = 175 - w / 2;
    let o = R(x0 - 14, 14, w + 28, h + 40, 4, '#43285F') + R(x0 - 22, 8, w + 44, 11, 3, '#6B3F7E');
    zones.forEach((z, i) => {
      const [x, y] = [x0 + z.x, 28 + z.y];
      o += R(x - 1.5, y - 1.5, z.s + 3, z.s + 3, 5, DEEP) + anim('sc-glow', R(x, y, z.s, z.s, 4, NIGHT_PIECES[(i * 4) % 9])) + R(x, y, z.s, z.s * 0.35, 4, '#fff', 'opacity=".22"');
      if (z.s > 46) o += at(x + z.s * 0.42, y + z.s, PEOPLE[i % 3], z.s / 62);
      else if (z.s > 20) o += at(x + z.s / 2, y + z.s, i % 2 ? cat : plant, z.s / 44);
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 ${(h + 54).toFixed(0)}" aria-hidden="true">${o}</svg>`;
  },
  tiles: NIGHT_PIECES.map(() => ''),
  sprites: {
    cat: { box: [-20, -34, 36, 35], body: cat },
    plant: { box: [-24, -38, 48, 39], body: plant },
    lamp: { box: [-14, -1, 28, 41], body: lamp },
    reader: { box: [-18, -50, 36, 52], body: reader },
    cook: { box: [-14, -47, 50, 48], body: cook },
    guitar: { box: [-16, -47, 46, 48], body: guitar },
  },
  props: (_slot, w, h, rnd) => {
    const floor = h - 0.06;
    const out: Prop[] = [];
    if (w >= 2 && h >= 2) {
      const who = ['reader', 'cook', 'guitar'][Math.floor(rnd() * 3)];
      const scale = Math.min(1.8, 1.05 + 0.2 * (Math.min(w, h) - 1));
      out.push({ sprite: who, x: w > 2 ? w * 0.3 : w * 0.38, y: floor, scale });
      if (w >= 3) out.push({ sprite: 'plant', x: w - 0.7, y: floor, scale: 1.3 });
      if (h >= 3 || w >= 4) out.push({ sprite: 'lamp', x: w * 0.55, y: 0.06 });
      return out;
    }
    if (h === 1 && w === 1) return rnd() < 0.5 ? [{ sprite: 'cat', x: 0.52, y: floor, scale: 0.85 }] : [];
    out.push({ sprite: rnd() < 0.5 ? 'cat' : 'plant', x: w === 1 ? 0.52 : w * (0.3 + rnd() * 0.4), y: floor, scale: 0.88 });
    if (h >= 3) out.push({ sprite: 'lamp', x: 0.5, y: 0.06, scale: 0.8 });
    return out;
  },
  signs: false,
  frame: ['#43285F', '#2C1840'],
  solved: 'Everyone’s home',
  confetti: ['#FFF0C2', '#FFD27A', '#FFFFFF'],
};
