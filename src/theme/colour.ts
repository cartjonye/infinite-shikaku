/** Small colour helpers shared by the theme runtime, the renderer and the tests. */
import type { Colour } from './types';

/** [r, g, b, a] with r, g, b in 0..255 and a in 0..1, or null if the string is not a colour we accept. */
export function parseColour(c: Colour): [number, number, number, number] | null {
  const s = c.trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/.exec(s);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if (r > 255 || g > 255 || b > 255 || a > 1) return null;
    return [r, g, b, a];
  }
  return null;
}

/** "r g b" channels for CSS `rgb(var(--x-rgb) / alpha)`. */
export function channels(c: Colour): string {
  const p = parseColour(c);
  if (!p) throw new Error(`not a colour: ${c}`);
  return `${p[0]} ${p[1]} ${p[2]}`;
}

/** The colour at the given opacity, as an rgba() string (for canvas drawing). */
export function withAlpha(c: Colour, a: number): string {
  const p = parseColour(c);
  if (!p) return c;
  return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
}

/** Mix a colour towards white (amount > 0) or black (amount < 0); amount in -1..1. */
export function shade(c: Colour, amount: number): string {
  const p = parseColour(c);
  if (!p) return c;
  const t = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const [r, g, b] = [p[0], p[1], p[2]].map((v) => Math.round(v + (t - v) * k));
  return `rgb(${r},${g},${b})`;
}

/** WCAG relative luminance of an opaque colour. */
function luminance([r, g, b]: number[]): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/**
 * WCAG contrast ratio of `fg` drawn on `bg` (1..21). A translucent `fg` is first
 * blended over `bg`; a translucent `bg` is blended over `base` (default black).
 */
export function contrast(fg: Colour, bg: Colour, base: Colour = '#000'): number {
  const blend = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const pb = parseColour(base)!;
  const pbg = parseColour(bg);
  const pfg = parseColour(fg);
  if (!pbg || !pfg) return 0;
  const B = blend(pbg, pb);
  const F = blend(pfg, B);
  const [l1, l2] = [luminance(F), luminance(B)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}
