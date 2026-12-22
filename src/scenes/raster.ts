/**
 * Turns a scene's SVG art into bitmaps the board can draw quickly: one texture per
 * piece colour, one bitmap per sprite, and the picture behind the board at window size.
 * Everything loads in the background; until a bitmap is ready the board draws without it.
 */
import { SCREEN } from './svg';
import type { Scene } from './types';

/** Pixels per texture cell. */
export const TILE_PX = 128;
/** Sprite units per cell (see Sprite.box). */
export const UNITS = 44;
/** Bitmap pixels per sprite unit: sharp up to about 90 px per cell on a 2x screen. */
const SPRITE_SCALE = 4;

const svg = (box: string, w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}">${body}</svg>`;

async function bitmap(markup: string, w: number, h: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(markup)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export class SceneRaster {
  tiles: (CanvasPattern | null)[] = [];
  sprites = new Map<string, HTMLCanvasElement>();
  backdrop: HTMLCanvasElement | null = null;
  private wanted = '';

  constructor(
    readonly scene: Scene,
    private ctx: CanvasRenderingContext2D,
    private onReady: () => void,
  ) {
    scene.tiles.forEach((body, i) => {
      this.tiles[i] = null;
      if (body) this.load(svg('0 0 64 64', TILE_PX, TILE_PX, body), TILE_PX, TILE_PX, (c) => (this.tiles[i] = this.ctx.createPattern(c, 'repeat')));
    });
    for (const [name, s] of Object.entries(scene.sprites)) {
      const [w, h] = [s.box[2] * SPRITE_SCALE, s.box[3] * SPRITE_SCALE];
      this.load(svg(s.box.join(' '), w, h, s.body), w, h, (c) => this.sprites.set(name, c));
    }
  }

  private load(markup: string, w: number, h: number, use: (c: HTMLCanvasElement) => void) {
    bitmap(markup, w, h).then(
      (c) => {
        use(c);
        this.onReady();
      },
      () => {
        /* a picture that cannot load is only decoration: the board stays playable without it */
      },
    );
  }

  /** Draw the picture behind the board at this window size as soon as it is available. */
  size(w: number, h: number, dpr: number) {
    const key = `${w}x${h}@${dpr}`;
    if (key === this.wanted || !w || !h) return;
    this.wanted = key;
    // scale the art to cover the window (SVG's own "slice" needs the size on the root)
    const k = Math.max(w / SCREEN.w, h / SCREEN.h);
    const markup = this.scene.backdrop().replace('<svg ', `<svg width="${SCREEN.w * k}" height="${SCREEN.h * k}" `);
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(markup)}`;
    img.decode().then(
      () => {
        if (key !== this.wanted) return;
        const c = document.createElement('canvas');
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        const g = c.getContext('2d')!;
        g.scale(dpr, dpr);
        g.drawImage(img, (w - SCREEN.w * k) / 2, (h - SCREEN.h * k) / 2, SCREEN.w * k, SCREEN.h * k);
        this.backdrop = c;
        this.onReady();
      },
      () => {},
    );
  }
}
