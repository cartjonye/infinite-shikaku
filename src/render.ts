/** Canvas renderer for the infinite board. World units are cells. */
import type { ZoneCache } from './zones';
import { World, sideScore, type SideState } from './world';
import { rectContains, type Puzzle, type Rect } from './types';
import { t } from './i18n';
import { hashInts } from './rng';
import { SIDES, diagonalZones, edgeNeighbours, sharedSpan, type Side, type Zone } from './layouts';
import { currentTheme, onThemeChange } from './theme';
import { SCENES } from './scenes';
import { SceneRaster, TILE_PX, UNITS } from './scenes/raster';
import { seeded } from './scenes/svg';
import { shade, withAlpha } from './theme/colour';
import type { PieceStyle } from './theme/types';

export interface Camera {
  x: number; // world cell coordinate at screen centre
  y: number;
  zoom: number; // pixels per cell
}

export interface Preview {
  zone: Zone;
  rect: Rect;
}

const FADE_MS = 700;
/** how long a wrong attempt stays visible while fading out */
const FAIL_FADE_MS = 1000;
/** Solving in an illustrated theme: pictures pop up one after another, while petals or confetti fall. */
const POP_MS = 380;
const POP_STAGGER_MS = 55;
const CONFETTI_MS = 1900;
const stillMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
/** Ease out with a little overshoot, 0..1. */
const pop = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2));

/** Below this many pixels per cell the clue numbers are hidden and the board is not playable. */
export const MIN_PLAY_ZOOM = 9;
/** The theme's board colours and its numbers font, e.g. "800 12px Nunito". */
const board = () => currentTheme().board;
const numFont = (px: number) => {
  const f = currentTheme().fonts;
  return `${f.numbersWeight} ${px}px ${f.numbers}`;
};
/** Below this, zones are drawn in a simplified style. */
const FAR_ZOOM = 7;

export class Renderer {
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  dpr = 1;
  /** Width of a text at 1 px in the theme's numbers font; cleared when the theme or a font changes. */
  private widths = new Map<string, number>();
  /** The illustrated theme's bitmaps; null in a plain theme. */
  private art: SceneRaster | null = null;
  /** Called when art has loaded and the board should be drawn again. */
  onArt: () => void = () => {};

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.loadArt();
    onThemeChange(() => {
      this.widths.clear();
      this.loadArt();
    });
    document.fonts?.addEventListener?.('loadingdone', () => this.widths.clear());
  }

  private loadArt() {
    const id = currentTheme().scene;
    this.art = id ? new SceneRaster(SCENES[id], this.ctx, () => this.onArt()) : null;
    this.art?.size(this.w, this.h, this.dpr);
  }

  /**
   * The font size, at most `fs`, at which `text` fits in `maxW` pixels. Theme fonts
   * differ a lot in width (Silkscreen's "10" is far wider than Nunito's), so numbers
   * shrink instead of touching their cell's edges. Widths are measured once per text.
   */
  private fitSize(text: string, fs: number, maxW: number): number {
    let w = this.widths.get(text);
    if (w === undefined) {
      const c = this.ctx;
      c.save();
      c.font = numFont(100);
      w = c.measureText(text).width / 100;
      c.restore();
      this.widths.set(text, w);
    }
    return w > 0 ? Math.min(fs, maxW / w) : fs;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    const r = this.canvas.getBoundingClientRect();
    this.w = r.width;
    this.h = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.art?.size(this.w, this.h, this.dpr);
  }

  toScreen(cam: Camera, wx: number, wy: number): [number, number] {
    return [(wx - cam.x) * cam.zoom + this.w / 2, (wy - cam.y) * cam.zoom + this.h / 2];
  }

  toWorld(cam: Camera, sx: number, sy: number): [number, number] {
    return [(sx - this.w / 2) / cam.zoom + cam.x, (sy - this.h / 2) / cam.zoom + cam.y];
  }

  /** 0..1 progress of a side's seam disappearing (all zones on both sides solved). */
  private seam(world: World, z: Zone, side: Side, now: number): number {
    if (!world.isSolved(z)) return 0;
    const nb = edgeNeighbours(world.layout, z)[side];
    let t = world.solvedAt.get(z.key) ?? -Infinity;
    for (const n of nb) {
      if (!world.isSolved(n)) return 0;
      t = Math.max(t, world.solvedAt.get(n.key) ?? -Infinity);
    }
    return Math.min(1, Math.max(0, (now - t) / FADE_MS));
  }

  /** Screen box for a zone-local rect, with zone-edge insets applied. */
  private box(cam: Camera, z: Zone, q: Rect, inset: { l: number; r: number; t: number; b: number }) {
    const s = cam.zoom;
    const g = s * 0.07;
    const [x0, y0] = this.toScreen(cam, z.x0 + q.c, z.y0 + q.r);
    let x = x0 + g / 2;
    let y = y0 + g / 2;
    let w = q.w * s - g;
    let h = q.h * s - g;
    if (q.c === 0) { x += inset.l; w -= inset.l; }
    if (q.r === 0) { y += inset.t; h -= inset.t; }
    if (q.c + q.w === z.size) w -= inset.r;
    if (q.r + q.h === z.size) h -= inset.b;
    return { x, y, w, h };
  }

  private rr(x: number, y: number, w: number, h: number, rad: number) {
    const c = this.ctx;
    const r = Math.max(0, Math.min(rad, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /** A piece's colour: fixed by its zone and number, so it never changes between sessions or themes. */
  colorFor(z: Zone, clueIdx: number) {
    return board().pieces[this.slotFor(z, clueIdx)];
  }
  /** Which of the theme's piece colours (and textures) a piece uses. */
  private slotFor(z: Zone, clueIdx: number) {
    return hashInts(z.x0, z.y0, z.size, clueIdx) % board().pieces.length;
  }

  /**
   * A raised piece of an illustrated theme: a darker lower edge, the face, then the
   * scene's texture (field), a gloss (block) or a frame and sheen (window). Leaves the
   * face's outline as the current path.
   */
  private raisedPiece(b: { x: number; y: number; w: number; h: number }, rad: number, s: number, fill: string, style: PieceStyle, slot: number) {
    const c = this.ctx;
    const detail = s >= 14;
    if (style === 'window') {
      const e = Math.max(1, s * 0.035);
      c.fillStyle = shade(board().bg, -0.5);
      this.rr(b.x - e, b.y - e, b.w + 2 * e, b.h + 2 * e, rad + e);
      c.fill();
      const face = () => this.rr(b.x, b.y, b.w, b.h, rad);
      c.fillStyle = fill;
      face();
      c.fill();
      if (detail) {
        c.fillStyle = withAlpha('#ffffff', 0.22);
        this.rr(b.x, b.y, b.w, b.h * 0.35, rad);
        c.fill();
        face();
      }
      return;
    }
    const edge = Math.min(b.h / 4, s * (style === 'block' ? 0.14 : 0.07));
    c.fillStyle = style === 'field' ? this.art?.scene.frame[1] ?? shade(fill, -0.34) : shade(fill, -0.34);
    this.rr(b.x, b.y, b.w, b.h, rad);
    c.fill();
    const h = b.h - edge;
    c.fillStyle = fill;
    this.rr(b.x, b.y, b.w, h, rad);
    c.fill();
    if (!detail) return;
    const texture = this.art?.tiles[slot];
    if (style === 'field' && texture) {
      // the texture is anchored to the piece's own corner, one repeat per cell
      const k = s / TILE_PX;
      const g = s * 0.035;
      texture.setTransform(new DOMMatrix([k, 0, 0, k, b.x - g, b.y - g]));
      c.fillStyle = texture;
      c.fill();
      c.strokeStyle = withAlpha('#ffffff', 0.45);
      c.lineWidth = Math.max(1, s * 0.045);
      c.stroke();
    } else if (style === 'block') {
      c.fillStyle = withAlpha('#ffffff', 0.45);
      const gh = Math.min(s * 0.12, h / 4);
      this.rr(b.x + s * 0.13, b.y + s * 0.08, b.w - s * 0.26, gh, gh / 2);
      c.fill();
      this.rr(b.x, b.y, b.w, h, rad);
    }
  }

  /** The pictures on a solved piece, popping up `t` ms after its board was solved. */
  private props(z: Zone, i: number, q: Rect, slot: number, cam: Camera, t: number) {
    const art = this.art;
    if (!art) return;
    const c = this.ctx;
    const s = cam.zoom;
    const grow = pop((t - i * POP_STAGGER_MS) / POP_MS);
    if (grow <= 0) return;
    const [x0, y0] = this.toScreen(cam, z.x0 + q.c, z.y0 + q.r);
    for (const p of art.scene.props(slot, q.w, q.h, seeded(hashInts(z.x0, z.y0, z.size, i + 1000)))) {
      const img = art.sprites.get(p.sprite);
      if (!img) continue;
      const [bx, by, bw, bh] = art.scene.sprites[p.sprite].box;
      const k = (s / UNITS) * (p.scale ?? 1) * grow;
      c.drawImage(img, x0 + p.x * s + bx * k, y0 + p.y * s + by * k, bw * k, bh * k);
    }
  }

  /** Petals or confetti over a freshly solved zone, `t` ms after the solve. */
  private confetti(z: Zone, cam: Camera, t: number) {
    const c = this.ctx;
    const colours = this.art!.scene.confetti;
    const [x0, y0] = this.toScreen(cam, z.x0, z.y0);
    const w = z.size * cam.zoom;
    const rnd = seeded(hashInts(z.x0, z.y0, z.size));
    c.save();
    for (let i = 0; i < 44; i++) {
      const [px, start, speed, spin, size] = [rnd(), rnd(), rnd(), rnd(), rnd()];
      const life = (t - start * 500) / (CONFETTI_MS - 500);
      if (life <= 0 || life >= 1) continue;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.translate(x0 + (px * 1.2 - 0.1) * w + Math.sin(life * 6 + i) * 12, y0 - 60 + life * (w * (0.5 + speed * 0.7) + 60));
      c.rotate(spin * 6 + life * 5);
      c.globalAlpha = Math.min(1, (1 - life) * 3);
      c.fillStyle = colours[i % colours.length];
      const r = 4 + size * 4;
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  /**
   * Paint a piece in the theme's piece style, leaving its rounded outline as the
   * current path (the caller may stroke or flash it).
   */
  private piece(b: { x: number; y: number; w: number; h: number }, rad: number, s: number, fill: string, style: PieceStyle, slot: number) {
    if (style === 'field' || style === 'block' || style === 'window') return this.raisedPiece(b, rad, s, fill, style, slot);
    const c = this.ctx;
    c.fillStyle = fill;
    if (style === 'glow' && s >= MIN_PLAY_ZOOM) {
      c.save();
      c.shadowColor = fill;
      c.shadowBlur = s * 0.45;
      this.rr(b.x, b.y, b.w, b.h, rad);
      c.fill();
      c.restore();
    }
    this.rr(b.x, b.y, b.w, b.h, rad);
    c.fill();
    if (style === 'bevel') {
      const e = Math.max(1, Math.min(s * 0.1, b.w / 4, b.h / 4));
      c.save();
      c.clip();
      c.fillStyle = shade(fill, 0.5);
      c.fillRect(b.x, b.y, b.w, e);
      c.fillRect(b.x, b.y, e, b.h);
      c.fillStyle = shade(fill, -0.32);
      c.fillRect(b.x, b.y + b.h - e, b.w, e);
      c.fillRect(b.x + b.w - e, b.y + e, e, b.h - e);
      c.restore();
    } else if (style === 'outline') {
      c.strokeStyle = board().ink;
      c.lineWidth = Math.max(1.5, s * 0.07);
      c.stroke();
    }
  }

  draw(cam: Camera, world: World, zones: ZoneCache, preview: Preview | null, focus: Zone | null) {
    const c = this.ctx;
    const B = board();
    const now = performance.now();
    let animating = false;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = B.bg;
    c.fillRect(0, 0, this.w, this.h);
    const art = this.art;
    const single = world.layout.unlockRule === 'sequence';
    // Singles sit still in front of the scene; a World pans, so it keeps a plain ground
    if (art?.backdrop && single) c.drawImage(art.backdrop, 0, 0, this.w, this.h);

    const s = cam.zoom;
    const far = s < FAR_ZOOM;
    const [wx0, wy0] = this.toWorld(cam, 0, 0);
    const [wx1, wy1] = this.toWorld(cam, this.w, this.h);
    const zoneGap = s * 0.22;
    const rad = s * B.radius;
    const visible = world.layout.zonesInRect(wx0, wy0, wx1, wy1);
    zones.ensureCapacity(visible.length * 2);

    const drawZone = (z: Zone) => {
      const st = world.status(z);
      const k = z.key;
      const fade = {} as Record<Side, number>;
      for (const side of SIDES) {
        fade[side] = this.seam(world, z, side, now);
        if (fade[side] > 0 && fade[side] < 1) animating = true;
      }
      const inset = {
        l: (zoneGap / 2) * (1 - fade.l),
        r: (zoneGap / 2) * (1 - fade.r),
        t: (zoneGap / 2) * (1 - fade.t),
        b: (zoneGap / 2) * (1 - fade.b),
      };
      const whole = this.box(cam, z, { r: 0, c: 0, w: z.size, h: z.size }, inset);

      if (st === 'locked') {
        const nb = edgeNeighbours(world.layout, z);
        const near = SIDES.some((sd) => nb[sd].some((n) => world.status(n) !== 'locked'));
        c.fillStyle = near ? B.fogNear : B.fog;
        if (far) c.fillRect(whole.x, whole.y, whole.w, whole.h);
        else {
          this.rr(whole.x, whole.y, whole.w, whole.h, rad * 1.5);
          c.fill();
        }
        if (s >= 14) {
          c.fillStyle = withAlpha(B.fg, 0.035);
          const sprite = art?.scene.locked ? art.sprites.get(art.scene.locked) : undefined;
          if (sprite) this.scatter(cam, z, sprite, art!.scene.sprites[art!.scene.locked!].box);
          else for (let r = 0; r < z.size; r++)
            for (let cc = 0; cc < z.size; cc++) {
              const [px, py] = this.toScreen(cam, z.x0 + cc + 0.5, z.y0 + r + 0.5);
              c.beginPath();
              c.arc(px, py, s * 0.06, 0, Math.PI * 2);
              c.fill();
            }
        }
        if (near && whole.w >= 18) {
          const lockSize = Math.max(Math.min(s * 0.9, whole.w * 0.3), Math.min(whole.w * 0.12, 48));
          this.lock(whole.x + whole.w / 2, whole.y + whole.h / 2, lockSize);
          this.sideProgress(cam, world, z, whole, lockSize);
        }
        return;
      }

      const p = zones.get(z);
      if (!p) {
        // generated off the main thread; the cache calls back and triggers a redraw
        zones.request(z, st === 'open');
        if (st === 'solved') {
          c.globalAlpha *= 0.5;
          c.fillStyle = this.colorFor(z, 0);
        } else c.fillStyle = B.fogNear;
        if (far) c.fillRect(whole.x, whole.y, whole.w, whole.h);
        else {
          this.rr(whole.x, whole.y, whole.w, whole.h, rad * 1.5);
          c.fill();
        }
        return;
      }

      const solved = st === 'solved';
      if (art && single && !far) {
        // the tray or field the board lies in, with a thick lower edge
        const m = s * 0.2;
        const drop = Math.max(3, s * 0.12);
        c.fillStyle = art.scene.frame[1];
        this.rr(whole.x - m, whole.y - m + drop, whole.w + 2 * m, whole.h + 2 * m, rad * 2.2);
        c.fill();
        c.fillStyle = art.scene.frame[0];
        this.rr(whole.x - m, whole.y - m, whole.w + 2 * m, whole.h + 2 * m, rad * 2.2);
        c.fill();
      }
      if (!solved) {
        c.strokeStyle = focus === z ? withAlpha(B.accent, 0.55) : withAlpha(B.fg, 0.08);
        c.lineWidth = Math.max(1, s * 0.05);
        this.rr(whole.x - s * 0.06, whole.y - s * 0.06, whole.w + s * 0.12, whole.h + s * 0.12, rad * 2);
        c.stroke();
        if (far) {
          // far zoom: one tile instead of every cell
          c.fillStyle = B.cell;
          this.rr(whole.x, whole.y, whole.w, whole.h, rad * 2);
          c.fill();
        } else {
          const clueSet = new Set(p.clues.map((q) => q.r * z.size + q.c));
          for (let r = 0; r < z.size; r++)
            for (let cc = 0; cc < z.size; cc++) {
              const b = this.box(cam, z, { r, c: cc, w: 1, h: 1 }, inset);
              c.fillStyle = clueSet.has(r * z.size + cc) ? B.cellClue : B.cell;
              this.rr(b.x, b.y, b.w, b.h, rad);
              c.fill();
            }
        }
      }

      const flash = solved ? now - (world.solvedAt.get(k) ?? -1e9) : 1e9;
      // with reduced motion the pictures are simply there
      const since = stillMotion() ? 1e9 : flash;
      if (flash < 900) animating = true;
      const shown = world.shownRects(z, p);
      // a solved zone showing its generated solution: rectangle i belongs to clue i
      const direct = solved && shown === p.solution;
      for (let i = 0; i < shown.length; i++) {
        const q = shown[i];
        const idx = direct ? i : World.matchClue(p, q);
        const b = this.box(cam, z, q, inset);
        const slot = idx >= 0 ? this.slotFor(z, idx) : -1;
        const fill = idx >= 0 ? B.pieces[slot] : B.invalid;
        if (far) {
          c.fillStyle = fill;
          c.fillRect(b.x, b.y, b.w, b.h);
          continue;
        }
        this.piece(b, rad, s, fill, B.pieceStyle, slot);
        if (idx < 0) {
          c.strokeStyle = withAlpha(B.fg, 0.45);
          c.setLineDash([s * 0.12, s * 0.1]);
          c.lineWidth = Math.max(1, s * 0.04);
          c.stroke();
          c.setLineDash([]);
        }
        if (flash < 900) {
          c.fillStyle = withAlpha(art ? '#ffffff' : B.fg, 0.55 * (1 - flash / 900));
          c.fill();
        }
      }
      if (art && solved && s >= 14) {
        shown.forEach((q, i) => {
          const idx = direct ? i : World.matchClue(p, q);
          if (idx >= 0) this.props(z, i, q, this.slotFor(z, idx), cam, since);
        });
        if (since < Math.max(CONFETTI_MS, shown.length * POP_STAGGER_MS + POP_MS)) animating = true;
      }

      // an illustrated board drops its numbers once solved: the pictures take over
      if (s >= MIN_PLAY_ZOOM && !(art && solved && s >= 14)) {
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        for (const q of p.clues) {
          const owned = solved || shown.some((o) => rectContains(o, q.r, q.c));
          const [px, py] = this.toScreen(cam, z.x0 + q.c + 0.5, z.y0 + q.r + 0.5);
          // at most 74 % of the cell wide, whatever the font
          const fs = this.fitSize(String(q.v), s * (q.v >= 10 ? 0.46 : 0.55), s * 0.74);
          c.font = numFont(fs);
          if (solved) c.fillStyle = B.solvedInk;
          else {
            if (owned && art?.scene.signs) {
              const r = s * 0.33;
              c.fillStyle = withAlpha(B.ink, 0.25);
              this.rr(px - r, py - r + s * 0.05, r * 2, r * 2, s * 0.18);
              c.fill();
              c.fillStyle = '#ffffff';
              this.rr(px - r, py - r, r * 2, r * 2, s * 0.18);
              c.fill();
            }
            c.fillStyle = owned ? B.ink : B.text;
          }
          c.fillText(String(q.v), px, py + fs * 0.04);
        }
      }
    };
    for (const z of visible) {
      // Singles fades levels in and out while sliding between them
      const alpha = world.layout.alphaFor?.(z, now) ?? 1;
      if (alpha <= 0) continue;
      c.save();
      c.globalAlpha = alpha;
      drawZone(z);
      c.restore();
    }
    if (world.layout.animating?.()) animating = true;
    if (art && !stillMotion())
      for (const z of visible) {
        const t = now - (world.solvedAt.get(z.key) ?? -1e9);
        if (t >= 0 && t < CONFETTI_MS && s >= 14) this.confetti(z, cam, t);
      }

    // Singles shows one puzzle at a time, so there is no home to mark
    if (world.layout.unlockRule !== 'sequence') this.homeBadge(cam, world, now);

    // the last wrong attempt: a red flash that fades out over FAIL_FADE_MS
    const failed = world.failed;
    if (failed) {
      const alpha = 1 - (now - failed.at) / FAIL_FADE_MS;
      if (alpha <= 0 || world.status(failed.zone) !== 'open') world.failed = null;
      else {
        const zg = zoneGap / 2;
        const b = this.box(cam, failed.zone, failed.rect, { l: zg, r: zg, t: zg, b: zg });
        this.failMark(b, rad, s, alpha);
        animating = true;
      }
    }

    // drag preview: green = will place, red = wrong, grey = touches no number
    if (preview) {
      const p = zones.get(preview.zone);
      const zg = zoneGap / 2;
      const b = this.box(cam, preview.zone, preview.rect, { l: zg, r: zg, t: zg, b: zg });
      const kind = p ? World.classify(p, preview.rect) : 'none';
      const area = preview.rect.w * preview.rect.h;
      let label = `${preview.rect.w}×${preview.rect.h} = ${area}`;
      let color = B.text;
      if (kind === 'ok') {
        color = B.ok;
        c.fillStyle = withAlpha(B.ok, 0.45);
        this.rr(b.x, b.y, b.w, b.h, rad);
        c.fill();
        c.strokeStyle = B.ok;
        c.lineWidth = Math.max(1.5, s * 0.06);
        c.stroke();
      } else if (kind === 'fail') {
        color = B.bad;
        this.failMark(b, rad, s);
      } else {
        label = t('noNumber');
        color = B.textDim;
        c.fillStyle = withAlpha(B.fg, 0.08);
        this.rr(b.x, b.y, b.w, b.h, rad);
        c.fill();
        c.strokeStyle = withAlpha(B.fg, 0.35);
        c.setLineDash([s * 0.15, s * 0.12]);
        c.lineWidth = Math.max(1.2, s * 0.04);
        c.stroke();
        c.setLineDash([]);
      }
      const fs = Math.max(12, Math.min(22, s * 0.42));
      c.font = numFont(fs);
      const tw = c.measureText(label).width + fs;
      const lx = b.x + b.w / 2;
      const ly = b.y - fs * 1.1;
      c.fillStyle = B.label;
      this.rr(lx - tw / 2, ly - fs * 0.75, tw, fs * 1.5, fs * 0.5);
      c.fill();
      c.fillStyle = color;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, lx, ly);
    }
    return animating;
  }

  /**
   * On a locked zone: for every side with progress, light the parts whose neighbours
   * are solved (plus corner pips where a diagonal zone is needed), and show the count
   * of the side closest to unlocking.
   */
  private sideProgress(
    cam: Camera,
    world: World,
    z: Zone,
    whole: { x: number; y: number; w: number; h: number },
    lockSize: number,
  ) {
    const c = this.ctx;
    const lw = Math.max(2, cam.zoom * 0.12);
    const B = board();
    const gold = withAlpha(B.accent, 0.85);
    const dim = withAlpha(B.fg, 0.14);
    let best: SideState | null = null;
    for (const st of world.sideStates(z)) {
      if (st.solved === 0 && !(st.needsDiag && st.diagSolved)) continue;
      if (!best || sideScore(st) > sideScore(best)) best = st;
      const side = st.side;
      const vertical = side === 'l' || side === 'r';
      const edge =
        side === 'l' ? whole.x + lw : side === 'r' ? whole.x + whole.w - lw : side === 't' ? whole.y + lw : whole.y + whole.h - lw;
      c.lineCap = 'round';
      c.lineWidth = lw;
      for (const n of edgeNeighbours(world.layout, z)[side]) {
        const [a, b] = sharedSpan(z, n, side);
        c.strokeStyle = world.isSolved(n) ? gold : dim;
        c.beginPath();
        if (vertical) {
          const [, y0] = this.toScreen(cam, 0, a);
          const [, y1] = this.toScreen(cam, 0, b);
          c.moveTo(edge, Math.max(whole.y + lw * 3, y0 + lw * 2));
          c.lineTo(edge, Math.min(whole.y + whole.h - lw * 3, y1 - lw * 2));
        } else {
          const [x0] = this.toScreen(cam, a, 0);
          const [x1] = this.toScreen(cam, b, 0);
          c.moveTo(Math.max(whole.x + lw * 3, x0 + lw * 2), edge);
          c.lineTo(Math.min(whole.x + whole.w - lw * 3, x1 - lw * 2), edge);
        }
        c.stroke();
      }
      if (st.needsDiag) this.diagPips(world, z, side, vertical, edge, whole, lw, gold, dim);
    }
    if (!best) return;
    const label = best.needsDiag ? `${best.solved}/${best.total} + ${best.diagSolved ? '◆' : '◇'}` : `${best.solved}/${best.total}`;
    const fs = this.fitSize(label, Math.max(11, lockSize * 0.42), whole.w * 0.9);
    c.font = numFont(fs);
    c.fillStyle = gold;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(
      label,
      whole.x + whole.w / 2,
      whole.y + whole.h / 2 + lockSize * 0.8,
    );
  }

  /** Marks the start zone: a house badge on its corner, or a pin when it is tiny on screen. */
  private homeBadge(cam: Camera, world: World, now: number) {
    const c = this.ctx;
    const origin = world.layout.origin;
    const [x0, y0] = this.toScreen(cam, origin.x0, origin.y0);
    const w = origin.size * cam.zoom;
    if (x0 + w < -30 || y0 + w < -30 || x0 > this.w + 30 || y0 > this.h + 30) return;
    const B = board();
    const gold = B.accent;
    if (w < 44) {
      // pin
      const cx = x0 + w / 2;
      const cy = y0 + w / 2;
      c.fillStyle = withAlpha(B.accent, 0.25);
      c.beginPath();
      c.arc(cx, cy, 11, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = gold;
      c.strokeStyle = B.bg;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, 5.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      return;
    }
    // outline the home zone, with the badge straddling the middle of its top edge
    // The outline hugs the zone's tiles: it follows the same per-side inset the tiles
    // use (which shrinks to nothing where the seam to a solved neighbour has faded)
    // and runs down the middle of the gap around them.
    const half = (cam.zoom * 0.22) / 2;
    const inset = {
      l: half * (1 - this.seam(world, origin, 'l', now)),
      r: half * (1 - this.seam(world, origin, 'r', now)),
      t: half * (1 - this.seam(world, origin, 't', now)),
      b: half * (1 - this.seam(world, origin, 'b', now)),
    };
    const tiles = this.box(cam, origin, { r: 0, c: 0, w: origin.size, h: origin.size }, inset);
    const lw = Math.max(1.5, cam.zoom * 0.05);
    const pad = cam.zoom * 0.035; // half of the gap between neighbouring tiles
    c.strokeStyle = withAlpha(B.accent, 0.95);
    c.lineWidth = lw;
    this.rr(tiles.x - pad, tiles.y - pad, tiles.w + 2 * pad, tiles.h + 2 * pad, cam.zoom * B.radius + pad);
    c.stroke();
    const g = inset.t;
    const r = Math.max(10, Math.min(15, cam.zoom * 0.36));
    const cx = x0 + w / 2;
    const cy = y0 + g;
    c.fillStyle = gold;
    c.strokeStyle = B.bg;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // house glyph
    const u = r * 0.52;
    c.fillStyle = B.ink;
    c.beginPath();
    c.moveTo(cx - u * 1.15, cy - u * 0.05);
    c.lineTo(cx, cy - u * 1.1);
    c.lineTo(cx + u * 1.15, cy - u * 0.05);
    c.lineTo(cx + u * 0.8, cy - u * 0.05);
    c.lineTo(cx + u * 0.8, cy + u * 0.95);
    c.lineTo(cx - u * 0.8, cy + u * 0.95);
    c.lineTo(cx - u * 0.8, cy - u * 0.05);
    c.closePath();
    c.fill();
  }

  private diagPips(
    world: World,
    z: Zone,
    side: Side,
    vertical: boolean,
    edge: number,
    whole: { x: number; y: number; w: number; h: number },
    lw: number,
    gold: string,
    dim: string,
  ) {
    const c = this.ctx;
    const pip = Math.max(3, lw * 1.1);
    const ends: [number, number][] = vertical
      ? [[edge, whole.y + pip * 1.2], [edge, whole.y + whole.h - pip * 1.2]]
      : [[whole.x + pip * 1.2, edge], [whole.x + whole.w - pip * 1.2, edge]];
    const diags = diagonalZones(world.layout, z, side);
    ends.forEach(([x, y], i) => {
      c.fillStyle = world.isSolved(diags[i]) ? gold : dim;
      c.beginPath();
      c.moveTo(x, y - pip);
      c.lineTo(x + pip, y);
      c.lineTo(x, y + pip);
      c.lineTo(x - pip, y);
      c.closePath();
      c.fill();
    });
  }

  /** Trees over a locked zone, leaving room for the lock and its progress in the middle. */
  private scatter(cam: Camera, z: Zone, img: HTMLCanvasElement, box: [number, number, number, number]) {
    const s = cam.zoom;
    const k = s / UNITS;
    for (let r = 0; r < z.size; r++)
      for (let cc = 0; cc < z.size; cc++) {
        const h = hashInts(z.x0 + cc, z.y0 + r, 77);
        const mid = Math.max(Math.abs((cc + 0.5) / z.size - 0.5), Math.abs((r + 0.5) / z.size - 0.5));
        if (h % 5 || mid < 0.24) continue;
        const scale = k * (0.75 + ((h >>> 8) % 40) / 100);
        const [px, py] = this.toScreen(cam, z.x0 + cc + 0.5, z.y0 + r + 0.95);
        if (px < -s || py < -s || px > this.w + s || py > this.h + s) continue;
        this.ctx.drawImage(img, px + box[0] * scale, py + box[1] * scale, box[2] * scale, box[3] * scale);
      }
  }

  /** A wrong rectangle: translucent red with a red outline, scaled by alpha for the fade-out. */
  private failMark(b: { x: number; y: number; w: number; h: number }, rad: number, s: number, alpha = 1) {
    const c = this.ctx;
    c.save();
    c.globalAlpha = alpha;
    const B = board();
    c.fillStyle = withAlpha(B.bad, 0.28);
    this.rr(b.x, b.y, b.w, b.h, rad);
    c.fill();
    c.strokeStyle = B.bad;
    c.lineWidth = Math.max(1.5, s * 0.07);
    c.stroke();
    c.restore();
  }

  private lock(x: number, y: number, size: number) {
    const c = this.ctx;
    c.save();
    const B = board();
    c.strokeStyle = withAlpha(B.fg, 0.18);
    c.fillStyle = withAlpha(B.fg, 0.12);
    c.lineWidth = size * 0.1;
    c.beginPath();
    c.arc(x, y - size * 0.12, size * 0.22, Math.PI, 0);
    c.stroke();
    this.rr(x - size * 0.34, y - size * 0.12, size * 0.68, size * 0.5, size * 0.08);
    c.fill();
    c.restore();
  }
}

export type { Puzzle };
