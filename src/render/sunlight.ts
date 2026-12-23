import type { Light } from '../content/sky';
import { hash2 } from '../core/math';
import type { BuildingDef, PropDef, TreeDef } from '../world/mapTypes';
import type { BuildingSprites } from './buildings';
import type { GrassClump, TreeSprites } from './foliage';
import { makeCanvas } from './paint';
import { C } from './palette';
import type { FencePiece, PropSprites } from './sprites';

type Ctx = CanvasRenderingContext2D;

/**
 * Where the sun is, as far as the ground is concerned. The light always comes from the upper left
 * (everything is painted that way); what changes through the day is how far a shadow reaches and
 * how strongly it falls.
 */
export interface Sun {
  /** Shadow length per unit of height. */
  reach: number;
  /** How much a shadow climbs the picture per unit of height. */
  rise: number;
  /** Darkness of the shadow, 0..1. */
  k: number;
}

/** A plain afternoon, for scenes without a sky of their own. */
const AFTERNOON = { reach: 0.62, shade: 1 };
/** How dark a shadow is in full sun. */
const FULL = 0.34;

export function sunFrom(light: Light | undefined, cloud: number, cover: number): Sun {
  const { reach, shade } = light ?? AFTERNOON;
  // Cloud scatters the light and snow throws it back up.
  const k = FULL * shade * (1 - Math.min(1, cloud) * 0.72) * (1 - Math.min(1, cover) * 0.3);
  return { reach, rise: 0.2 + reach * 0.26, k };
}

let sun: Sun | null = null;

/** The sun people and animals throw their shadows by. Set for the length of a homestead frame, null otherwise. */
export function setSun(s: Sun | null): void {
  sun = s;
}

/** A standing figure's shadow at its feet, stretched away from the sun when there is one. */
export function figureShadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (!sun || sun.k < 0.03) {
    ctx.fillStyle = C.shadow;
    ctx.fill();
    return;
  }
  const { reach, rise } = sun;
  const at = (px: number, py: number): [number, number] => [x + px + py * reach, y - py * rise];
  ctx.moveTo(...at(-w, 0));
  ctx.lineTo(...at(-w * 0.86, h * 0.62));
  ctx.bezierCurveTo(...at(-w * 0.8, h * 1.05), ...at(w * 0.8, h * 1.05), ...at(w * 0.86, h * 0.62));
  ctx.lineTo(...at(w, 0));
  ctx.closePath();
  ctx.fillStyle = `rgba(36,32,62,${Math.max(0.16, sun.k * 0.86)})`;
  ctx.fill();
}

export interface Casters {
  trees: { t: TreeDef; x0: number; x1: number; y0: number; y1: number }[];
  buildings: BuildingDef[];
  props: PropDef[];
  fences: FencePiece[];
}

const FENCE_H = { picket: 15, round: 17, rail: 19 } as Record<string, number>;
/** Resolution of the shadow sheet against the screen: soft edges are free this way. */
const SHEET_SCALE = 0.5;
/** World units kept beyond the screen, so walking a little doesn't call for a new sheet. */
const MARGIN = 150;

/**
 * The shadows of everything that stands still, drawn as one sheet laid over the ground. Overlapping
 * shadows merge the way real ones do, and the sheet is only redrawn when you walk off its edge or
 * the sun has moved enough to notice.
 */
export class ShadowSheet {
  private sheet: HTMLCanvasElement | null = null;
  private ctx: Ctx | null = null;
  private key = '';
  private x = 0;
  private y = 0;
  private w = 0;
  private h = 0;

  draw(out: Ctx, view: { x: number; y: number; w: number; h: number }, zoom: number, s: Sun, casters: Casters, sprites: { trees: TreeSprites; buildings: BuildingSprites; props: PropSprites }): void {
    if (s.k < 0.015) return;
    const px = zoom * SHEET_SCALE;
    const reach = Math.round(s.reach * 24) / 24;
    const key = `${Math.round(px * 20)}|${reach}|${Math.round(view.w)}|${Math.round(view.h)}|${sprites.trees.stamp}`;
    const inside = view.x >= this.x && view.y >= this.y && view.x + view.w <= this.x + this.w && view.y + view.h <= this.y + this.h;
    if (key !== this.key || !inside) {
      this.key = key;
      this.x = Math.floor(view.x - MARGIN);
      this.y = Math.floor(view.y - MARGIN);
      this.w = Math.ceil(view.w + MARGIN * 2);
      this.h = Math.ceil(view.h + MARGIN * 2);
      this.paint(px, reach, casters, sprites);
    }
    out.save();
    out.globalAlpha = s.k;
    out.drawImage(this.sheet!, this.x, this.y, this.sheet!.width / px, this.sheet!.height / px);
    out.restore();
  }

  private paint(px: number, reach: number, casters: Casters, sprites: { trees: TreeSprites; buildings: BuildingSprites; props: PropSprites }): void {
    const W = Math.ceil(this.w * px);
    const H = Math.ceil(this.h * px);
    if (!this.sheet || !this.ctx) {
      const made = makeCanvas(W, H);
      this.sheet = made.c;
      this.ctx = made.ctx;
    } else if (this.sheet.width !== W || this.sheet.height !== H) {
      this.sheet.width = W;
      this.sheet.height = H;
    }
    const ctx = this.ctx;
    const rise = 0.2 + reach * 0.26;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(px, 0, 0, px, -this.x * px, -this.y * px);
    const x0 = this.x;
    const x1 = this.x + this.w;
    const y0 = this.y;
    const y1 = this.y + this.h;
    /** Lay a standing picture down along the ground. */
    const lay = (img: HTMLCanvasElement, gx: number, gy: number, ax: number, ay: number, w: number, h: number, k: number) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.transform(k, 0, -reach * k, rise * k, 0, 0);
      ctx.drawImage(img, -ax, -ay, w, h);
      ctx.restore();
    };
    for (const c of casters.trees) {
      const t = c.t;
      const tall = t.r * 2.2;
      if (c.x0 > x1 || c.x1 + tall * reach < x0 || t.y - tall * rise > y1 || t.y + 20 < y0) continue;
      const sp = sprites.trees.get(t);
      lay(sp.canvas, t.x, t.y, sp.ax, sp.ay, sp.w, sp.h, t.r / 60);
    }
    for (const p of casters.props) {
      if (p.x > x1 + 220 || p.x < x0 - 420 || p.y > y1 + 100 || p.y < y0 - 60) continue;
      const sp = sprites.props.get(p);
      if (sp) lay(sp.canvas, p.x, p.y, sp.ax, sp.ay, sp.w, sp.h, 1);
    }
    ctx.fillStyle = '#000';
    ctx.beginPath();
    for (const b of casters.buildings) {
      // The footprint, swept along by the height of the walls and the roof over them.
      const tall = b.wall * (b.style === 'barn' ? 1.15 : 1);
      const dx = tall * reach;
      const dy = -tall * rise;
      if (b.x > x1 || b.x + b.w + dx < x0 || b.y + b.h < y0 || b.y + dy > y1) continue;
      const over = 6;
      ctx.moveTo(b.x - over, b.y);
      ctx.lineTo(b.x - over, b.y + b.h + 3);
      ctx.lineTo(b.x + b.w, b.y + b.h + 3);
      ctx.lineTo(b.x + b.w + dx + over, b.y + b.h + dy);
      ctx.lineTo(b.x + b.w + dx + over, b.y + dy);
      ctx.lineTo(b.x + dx, b.y + dy);
      ctx.closePath();
    }
    ctx.fill();
    // Fences: posts and rails.
    ctx.strokeStyle = '#000';
    ctx.lineCap = 'butt';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    for (const f of casters.fences) {
      if (Math.min(f.ax, f.bx) > x1 || Math.max(f.ax, f.bx) + 40 < x0 || Math.min(f.ay, f.by) > y1 + 30 || Math.max(f.ay, f.by) < y0) continue;
      const tall = FENCE_H[f.style] ?? 18;
      const post = (px0: number, py0: number) => {
        ctx.moveTo(px0, py0);
        ctx.lineTo(px0 + tall * reach, py0 - tall * rise);
      };
      if (f.style === 'picket') {
        const n = Math.max(1, Math.round(Math.hypot(f.bx - f.ax, f.by - f.ay) / 7));
        for (let i = 0; i < n; i++) post(f.ax + ((f.bx - f.ax) * i) / n, f.ay + ((f.by - f.ay) * i) / n);
      } else {
        if (f.postA) post(f.ax, f.ay);
        if (f.postB) post(f.bx, f.by);
        for (const hy of [0.42, 0.85]) {
          ctx.moveTo(f.ax + tall * hy * reach, f.ay - tall * hy * rise);
          ctx.lineTo(f.bx + tall * hy * reach, f.by - tall * hy * rise);
        }
      }
    }
    ctx.stroke();
    // One colour throughout: cool, the way open shade is.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#221f45';
    ctx.fillRect(0, 0, W, H);
  }
}

/** A lamp, window or string of bulbs: where it hangs, how far it throws, its colour. */
export interface Lamp {
  x: number;
  y: number;
  r: number;
  rgb: string;
  /** Brightness of the pool of light, 0..1. */
  k: number;
}

/** The light map is a small picture stretched over the screen: light has no hard edges to lose. */
const MAP_PX = 1 / 10;

/**
 * The scene's light after sundown: the night's own colour everywhere, with every lamp opening a
 * warm pool in it. Multiplied over the finished frame, so lamplight brings back the paint's real colours.
 */
export class LightMap {
  private c: HTMLCanvasElement | null = null;
  private ctx: Ctx | null = null;

  draw(out: Ctx, left: number, top: number, vw: number, vh: number, ambient: string, lamps: readonly Lamp[], amount: number, glow: (rgb: string) => HTMLCanvasElement): void {
    const W = Math.ceil(vw * MAP_PX) + 2;
    const H = Math.ceil(vh * MAP_PX) + 2;
    if (!this.c || !this.ctx) {
      const made = makeCanvas(W, H);
      this.c = made.c;
      this.ctx = made.ctx;
    } else if (this.c.width !== W || this.c.height !== H) {
      this.c.width = W;
      this.c.height = H;
    }
    const ctx = this.ctx;
    // Whole map pixels of the world, so pools don't shimmer as the camera glides.
    const step = 1 / MAP_PX;
    const x0 = Math.floor(left / step) * step;
    const y0 = Math.floor(top / step) * step;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(MAP_PX, 0, 0, MAP_PX, -x0 * MAP_PX, -y0 * MAP_PX);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lamps) {
      if (l.x + l.r < x0 || l.x - l.r > x0 + W * step || l.y + l.r < y0 || l.y - l.r > y0 + H * step) continue;
      ctx.globalAlpha = Math.min(1, l.k * amount);
      ctx.drawImage(glow(l.rgb), l.x - l.r, l.y - l.r * 0.8, l.r * 2, l.r * 1.6);
    }
    out.save();
    out.globalCompositeOperation = 'multiply';
    out.imageSmoothingEnabled = true;
    out.drawImage(this.c, x0, y0, W * step, H * step);
    out.restore();
  }
}

/** Where clumps of long grass stand: in drifts, away from paths and mown lawn. `open` says if a spot is free. */
export function grassClumps(width: number, height: number, open: (x: number, y: number) => boolean): GrassClump[] {
  const out: GrassClump[] = [];
  const cell = 74;
  for (let gy = 1; gy < height / cell - 1; gy++) {
    for (let gx = 1; gx < width / cell - 1; gx++) {
      // Drifts: whole neighbourhoods are thick or bare.
      const drift = hash2(Math.floor(gx / 3), Math.floor(gy / 3), 771);
      if (hash2(gx, gy, 772) > 0.12 + drift * 0.5) continue;
      const x = (gx + hash2(gx, gy, 773)) * cell;
      const y = (gy + hash2(gx, gy, 774)) * cell;
      if (!open(x, y)) continue;
      out.push({ x, y, k: 0.75 + hash2(gx, gy, 775) * 0.5, v: Math.floor(hash2(gx, gy, 776) * 4) });
    }
  }
  return out;
}
