/** Tiny SVG string builders shared by the scenes. All art in the scenes is original and drawn here in code. */
export const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${fill}" ${extra}/>`;
export const circle = (x: number, y: number, r: number, fill: string, extra = '') =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${extra}/>`;
export const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const line = (d: string, stroke: string, width: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const at = (x: number, y: number, body: string, scale = 1, rotate = 0) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale)}) rotate(${n(rotate)})">${body}</g>`;
/** A group with a CSS animation class (see "scenes" in style.css). */
export const anim = (cls: string, body: string) => `<g class="${cls}">${body}</g>`;
/** Round for compact markup. */
export const n = (v: number) => +v.toFixed(2);

/** Small seeded random numbers (mulberry32), so a picture is irregular but always the same. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Full-screen art is drawn for a 390×844 phone and reaches 500 further on each side for wide windows. */
export const SCREEN = { x: -500, y: 0, w: 1390, h: 844 };
export const screenSvg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SCREEN.x} ${SCREEN.y} ${SCREEN.w} ${SCREEN.h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
/** A banner across the top of a dialog. */
export const bannerSvg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${body}</svg>`;

export interface PackedZone {
  x: number;
  y: number;
  /** side length */
  s: number;
}
/**
 * Lay solved zones out for the results picture: biggest first, in rows, each square's
 * side in proportion to its grid size. Fits a box of `w` × `h`; returns the rows' own size too.
 */
export function packZones(sizes: number[], w: number, h: number, gap = 5): { zones: PackedZone[]; w: number; h: number } {
  const sorted = [...sizes].sort((a, b) => b - a);
  if (!sorted.length) return { zones: [], w: 0, h: 0 };
  const layout = (k: number) => {
    const zones: PackedZone[] = [];
    let x = 0;
    let y = 0;
    let rowH = 0;
    let maxX = 0;
    for (const size of sorted) {
      const s = size * k;
      if (x > 0 && x + s > w) {
        x = 0;
        y += rowH + gap;
        rowH = 0;
      }
      zones.push({ x, y, s });
      x += s + gap;
      maxX = Math.max(maxX, x - gap);
      rowH = Math.max(rowH, s);
    }
    return { zones, w: maxX, h: y + rowH };
  };
  // the biggest scale that fits, but no square taller than the box or wider than a third of it
  let k = Math.min(h, w / 3) / sorted[0];
  let out = layout(k);
  for (let i = 0; i < 60 && (out.h > h || out.w > w); i++) out = layout((k *= 0.93));
  return out;
}
