/** Countryside: rectangles are fields, and a solved board comes alive. */
import { anim, at, bannerSvg, circle as C, line as L, packZones, path as P, rect as R, screenSvg, seeded } from './svg';
import type { Prop, Scene } from './types';

const WOOD = '#7A5230';
const DARK = '#4A3A33';

const treeArt = (leaf = '#4E9A45') =>
  R(-2.5, -13, 5, 13, 2, WOOD) + C(0, -23, 12, leaf) + C(-8, -17, 8, leaf) + C(8, -17, 8, leaf) + C(-4, -26, 4, '#fff', 'opacity=".22"');
const tree = (x: number, y: number, s = 1, leaf?: string) => at(x, y, anim('sc-sway', treeArt(leaf)), s);
const mill = (cls = '') =>
  P('M-13 0L-8 -50H8L13 0z', '#FFF7EA') +
  P('M-10 -50A10 10 0 0 1 10 -50z', '#D65A4A') +
  R(-4, -14, 8, 14, 3, WOOD) +
  at(0, -40, `<g class="${cls}">${[20, 110, 200, 290].map((a) => `<g transform="rotate(${a})">${R(-2, -34, 4, 34, 1, WOOD)}${R(2, -33, 9, 22, 1, '#fff', 'stroke="#C9B79A"')}</g>`).join('')}${C(0, 0, 34, 'none')}</g>${C(0, 0, 4, WOOD)}`);
const cow =
  R(-12, -19, 22, 14, 6, '#fff') + C(-5, -14, 4, DARK) + C(4, -10, 3, DARK) + R(8, -23, 9, 10, 4, '#fff') + R(10, -16, 8, 5, 2.5, '#F3B3A6') +
  C(13, -19, 1.2, '#222') + R(-10, -6, 3, 6, 1, DARK) + R(5, -6, 3, 6, 1, DARK);
const sheep =
  R(-7, -7, 3, 7, 1, DARK) + R(3, -7, 3, 7, 1, DARK) + C(-6, -11, 6, '#fff') + C(0, -14, 7, '#fff') + C(6, -11, 6, '#fff') + C(0, -9, 7, '#fff') + C(10, -13, 4.5, DARK);
const duck = P('M-9 -7h14a7 7 0 0 1 -14 4z', '#fff') + C(6, -11, 4.5, '#fff') + P('M10 -12l5 1.500 -5 1.500z', '#F29A2E') + C(7, -12, 1, '#222');
const barn =
  P('M-20 0V-18L0 -34 20 -18V0z', '#C94F43') + P('M-24 -16L0 -36 24 -16', 'none', 'stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"') +
  R(-7, -14, 14, 14, 1, '#fff') + L('M-6 -13l12 12M6 -13l-12 12', '#C94F43', 2);
const scarecrow =
  R(-1.5, -24, 3, 24, 1, WOOD) + R(-13, -22, 26, 3, 1, WOOD) + R(-8, -23, 16, 14, 3, '#4F86C6') + C(0, -30, 7, '#F5D9A8') + P('M-11 -33H11L5 -35 3 -42H-3L-5 -35z', '#C98A2E');
const cloud = (x: number, y: number, s = 1) =>
  at(x, y, `<g opacity=".92">${C(0, 0, 16, '#fff')}${C(18, -6, 20, '#fff')}${C(38, 0, 15, '#fff')}${R(-14, 0, 66, 15, 8, '#fff')}</g>`, s);
const train = (() => {
  let o = '';
  ['#D65A4A', '#F0A13A', '#F0A13A'].forEach((c, i) => {
    const x = -i * 46;
    o += R(x, -22, 42, 22, 6, c) + R(x + 5, -17, 9, 9, 2, '#E9F7FF') + R(x + 17, -17, 9, 9, 2, '#E9F7FF') + R(x + 29, -17, 8, 9, 2, '#E9F7FF');
    o += C(x + 10, 1, 4, '#33413A') + C(x + 32, 1, 4, '#33413A') + (i < 2 ? R(x - 5, -6, 6, 3, 1, '#33413A') : '');
  });
  return o;
})();

/** Field colours, in the order of the theme's `pieces`, with the colour of what grows on them. */
const FIELDS: [string, string][] = [
  ['#F5CE57', '#CF9A22'], // wheat
  ['#F7A8B8', '#D9566F'], // tulips
  ['#A9D98A', '#5DAA4E'], // orchard
  ['#84CDEA', '#D8F2FB'], // pond
  ['#C9B4F2', '#8E6FD0'], // lavender
  ['#F6B27A', '#D97C35'], // carrots
  ['#D5E47C', '#7C9A2B'], // cabbages
  ['#F59C8C', '#C83F3A'], // strawberries
  ['#EAD9A8', '#B48A4A'], // hay
];
export const COUNTRYSIDE_PIECES = FIELDS.map((f) => f[0]);
const POND = 3;
const ORCHARD = 2;

/** One 64×64 cell of a field; rows of crops line up across cells. */
function tile(i: number): string {
  const d = FIELDS[i][1];
  if (i === ORCHARD)
    return (
      C(32, 35, 21, '#2F6B2C', 'opacity=".28"') + C(32, 32, 20, '#5DAA4E') + C(26, 26, 9, '#7CC46A') +
      C(39, 36, 3.4, '#E5533D') + C(25, 41, 3.4, '#E5533D') + C(37, 22, 3.4, '#E5533D')
    );
  if (i === POND) return L('M8 20q7 -6 14 0t14 0', d, 3) + L('M30 48q7 -6 14 0t14 0', d, 3);
  let o = '';
  for (const y of [18, 39, 60]) {
    o += L(`M0 ${y}H64`, d, 2, 'opacity=".4"');
    for (const x of [8, 24, 40, 56]) {
      if (i === 0 || i === 8) o += L(`M${x} ${y}v-9M${x} ${y - 3}l-4 -5M${x} ${y - 3}l4 -5`, d, 2.4);
      else if (i === 1) o += L(`M${x} ${y}v-6`, '#5E9A48', 2) + P(`M${x - 5} ${y - 13}l2.500 2.500 2.500 -3.500 2.500 3.500 2.500 -2.500v5a5 5 0 0 1 -10 0z`, d);
      else if (i === 4) o += L(`M${x} ${y}v-9`, d, 5);
      else if (i === 5) o += L(`M${x} ${y - 5}l-4 -6M${x} ${y - 5}v-8M${x} ${y - 5}l4 -6`, '#4E8F3F', 2.2) + C(x, y - 3, 4, d);
      else if (i === 6) o += C(x, y - 5, 5.5, d) + C(x - 1, y - 6, 2.6, '#EAF3B4');
      else o += L(`M${x - 4} ${y - 10}h8`, '#4E8F3F', 2.6) + P(`M${x - 5} ${y - 9}h10l-5 8z`, d);
    }
  }
  return o;
}

const hill = (y: number, amp: number, fill: string, phase = 0) => {
  let d = `M-500 ${y}`;
  for (let x = -500, k = phase; x < 890; x += 139, k++) d += `q69.500 ${k % 2 ? amp : -amp} 139 0`;
  return P(`${d}V844H-500z`, fill);
};
const SKY = '#CDEBF7';

function patchwork(y0: number): string {
  // a quilt of fields seen from above, in rows that grow towards the viewer
  const rnd = seeded(11);
  let o = P(`M-500 ${y0}H890V844H-500z`, '#5C8A3C');
  const rows = [y0, y0 + 112, y0 + 270, 850];
  let prev = -1;
  for (let r = 0; r < 3; r++) {
    let x = -500;
    while (x < 890) {
      const w = 110 + rnd() * 90;
      let i = Math.floor(rnd() * 9);
      if (i === prev || i === POND) i = (i + 4) % 9;
      prev = i;
      const [a, b] = [rows[r] + 3, rows[r + 1] - 3];
      const lean = (x + w / 2 - 195) * 0.12;
      const pt = (px: number, py: number, k: number) => `${(px + lean * k).toFixed(0)} ${py.toFixed(0)}`;
      o += P(`M${pt(x + 3, a, 0)}L${pt(x + w - 3, a, 0)}L${pt(x + w - 3, b, 1)}L${pt(x + 3, b, 1)}z`, FIELDS[i][0], `stroke="${FIELDS[i][0]}" stroke-width="6" stroke-linejoin="round"`);
      for (let k = 1; k < 6; k++)
        o += L(`M${pt(x + (w * k) / 6, a + 4, 0)}L${pt(x + (w * k) / 6, b - 4, 1)}`, i === ORCHARD ? '#5DAA4E' : FIELDS[i][1], 3, 'opacity=".5" stroke-dasharray="3 7"');
      x += w;
    }
  }
  return o;
}

export const countryside: Scene = {
  id: 'countryside',
  backdrop: () => {
    let o = R(-500, 0, 1390, 844, 0, SKY) + cloud(22, 160, 0.8) + cloud(300, 134, 0.7) + cloud(-260, 120) + cloud(640, 150, 1.1);
    o += hill(196, 34, '#A9D6A0') + hill(224, 26, '#97CB7E', 1) + hill(640, 22, '#86C065');
    for (const [x, y, s] of [[-330, 214, 0.9], [-90, 226, 0.7], [26, 232, 0.8], [364, 226, 0.7], [560, 220, 0.9], [760, 230, 0.8], [30, 740, 1], [356, 716, 0.9], [-240, 720, 1.2], [620, 730, 1.2]])
      o += at(x, y, treeArt(x % 4 ? '#3F8A3F' : undefined), s);
    return screenSvg(o);
  },
  menu: () => {
    let o = R(-500, 0, 1390, 844, 0, SKY) + anim('sc-glow', C(318, 92, 48, '#FFD65C', 'opacity=".3"')) + C(318, 92, 34, '#FFD65C');
    o += anim('sc-drift', cloud(50, 206) + cloud(236, 190, 0.7) + cloud(-280, 130) + cloud(620, 120));
    o += hill(270, 44, '#A9D6A0') + hill(312, 36, '#97CB7E', 1) + R(-500, 316, 1390, 9, 0, '#B98F6A');
    for (let x = -500; x < 890; x += 44) o += P(`M${x} 325h44v34h-7v-6a15 15 0 0 0 -30 0v6h-7z`, '#CDA57F');
    o += at(262, 314, anim('sc-ride', train)) + hill(362, 14, '#86C065') + patchwork(386);
    o += at(52, 392, mill('sc-spin'), 0.95) + tree(332, 390, 1) + tree(364, 394, 0.75, '#3F8A3F') + tree(216, 384, 0.8) + tree(-120, 390, 1.1) + tree(520, 390, 1.1);
    return screenSvg(o);
  },
  pause: () =>
    bannerSvg(
      R(0, 0, 350, 130, 0, SKY) + C(296, 34, 18, '#FFD65C') + anim('sc-drift', cloud(70, 38, 0.7)) + P('M0 96Q90 60 190 92T350 80V130H0z', '#97CB7E') +
        tree(58, 108, 0.9) + tree(88, 110, 0.7, '#3F8A3F') + at(180, 112, barn) + at(235, 114, sheep) + at(264, 120, sheep) + at(130, 122, cow),
    ),
  results: (sizes) => {
    const { zones, w, h } = packZones(sizes, 280, 132);
    const x0 = 175 - w / 2;
    let o = R(x0 - 12, 14, w + 24, h + 28, 18, '#6B4B2C') + R(x0 - 12, 8, w + 24, h + 24, 18, '#8FBF5E');
    const stand = [mill('sc-spin'), cow, sheep, barn, treeArt(), scarecrow];
    zones.forEach((z, i) => {
      const slot = [2, 0, 1, 4, 5, 6, 7, 8][i % 8];
      const id = `rf${i}`;
      const k = 0.36;
      o += `<pattern id="${id}" width="${64 * k}" height="${64 * k}" patternUnits="userSpaceOnUse" x="${x0 + z.x}" y="${20 + z.y}"><g transform="scale(${k})">${tile(slot)}</g></pattern>`;
      o += R(x0 + z.x, 22 + z.y, z.s, z.s, 6, '#5E7B3A') + R(x0 + z.x, 20 + z.y, z.s, z.s, 6, FIELDS[slot][0]) + R(x0 + z.x, 20 + z.y, z.s, z.s, 6, `url(#${id})`);
      if (z.s > 30) o += at(x0 + z.x + z.s / 2, 20 + z.y + z.s * 0.82, stand[i % stand.length], Math.min(1.1, z.s / 62));
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 ${(h + 48).toFixed(0)}" aria-hidden="true">${o}</svg>`;
  },
  tiles: FIELDS.map((_, i) => tile(i)),
  sprites: {
    tree: { box: [-18, -38, 36, 40], body: treeArt() },
    pine: { box: [-18, -38, 36, 40], body: treeArt('#3F8A3F') },
    mill: { box: [-46, -86, 92, 88], body: mill() },
    cow: { box: [-14, -25, 34, 27], body: cow },
    sheep: { box: [-14, -23, 30, 25], body: sheep },
    duck: { box: [-12, -18, 30, 20], body: duck },
    barn: { box: [-28, -40, 56, 42], body: barn },
    scarecrow: { box: [-15, -44, 30, 46], body: scarecrow },
    lily: { box: [-12, -16, 24, 20], body: at(0, -6, P('M0 0L9 -5A10 10 0 1 1 3 -10z', '#5DAA4E') + C(-2, -1, 3, '#F7A8B8')) },
  },
  props: (slot, w, h, rnd) => {
    const mid = { x: w / 2, y: h / 2 + 0.35 };
    const one = (sprite: string, scale = 1): Prop[] => [{ sprite, ...mid, scale }];
    if (slot === POND) {
      const out: Prop[] = [{ sprite: 'lily', x: w - 0.45, y: 0.6 }];
      out.push({ sprite: 'duck', x: 0.5, y: h * 0.62 });
      if (w * h >= 6) out.push({ sprite: 'duck', x: Math.min(w - 0.5, 0.7 + rnd() * (w - 1)), y: h * 0.62 + 0.9 > h ? h * 0.4 : h * 0.62 + 0.9 });
      return out;
    }
    if (slot === ORCHARD) return w >= 3 && h >= 2 ? one('mill', 0.62) : [];
    if (w >= 2 && h >= 2) {
      const r = rnd();
      if (r < 0.25) return one('barn');
      if (r < 0.45) return one('scarecrow');
      if (r < 0.7) return [{ sprite: 'sheep', x: w * 0.36, y: h * 0.45 }, { sprite: 'sheep', x: w * 0.66, y: h * 0.8 }];
      return one('cow', 1.1);
    }
    // thin fields: about two in three get something small
    const r = rnd();
    return r < 0.25 ? one('tree', 0.9) : r < 0.45 ? one('sheep', 0.9) : r < 0.65 ? one('cow', 0.9) : [];
  },
  locked: 'pine',
  signs: true,
  frame: ['#7FB850', '#5C8A3C'],
  solved: 'Fully grown!',
  confetti: ['#F7A8B8', '#FFFFFF', '#FFD65C', '#C9B4F2'],
};
