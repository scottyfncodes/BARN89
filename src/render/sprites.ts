import { hash2, Rng } from '../core/math';
import type { SeasonName } from '../content/seasons';
import type { BuildingDef, FenceStyle, PropDef, TreeDef } from '../world/mapTypes';
import { blobPoints } from '../world/organic';
import { heartPath, star } from './characters';
import { C } from './palette';
import { traceOutline } from './terrain';
import { drawPickup } from './vehicles';

type Ctx = CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; ctx: Ctx } {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return { c, ctx: c.getContext('2d')! };
}

function blob(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/* ------------------------------------------------------------------------------------------ */
/* Trees: a handful of pre-rendered variants scaled per tree                                    */
/* ------------------------------------------------------------------------------------------ */

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Anchor (ground point) in sprite pixels at scale 1. */
  ax: number;
  ay: number;
  w: number;
  h: number;
  scale: number;
}

const REF_R = 60;

/** Canopy colours through the year, by sprite variant (0..3): [outline, dark, mid, light], or null for bare branches. */
type Canopy = [string, string, string, string] | null;
const GREEN: Canopy = ['#2b5323', '#3f7a35', '#5f9e3f', '#8cc35a'];
const LIVE_OAK_WINTER: Canopy = ['#2e4a26', '#45683a', '#62844a', '#86a062'];
const CANOPY: Record<SeasonName, Canopy[]> = {
  summer: [GREEN, GREEN, GREEN, GREEN],
  spring: [
    ['#2b5a23', '#4a8a3a', '#72b44a', '#a6d86a'],
    ['#2b5a23', '#4a8a3a', '#72b44a', '#a6d86a'],
    GREEN,
    ['#2b5a23', '#4a8a3a', '#72b44a', '#a6d86a'],
  ],
  autumn: [
    ['#5a3a16', '#a8782a', '#d9a23a', '#f0c85a'],
    ['#5a2e14', '#a4502a', '#d9772e', '#f0a050'],
    GREEN,
    ['#4a2a16', '#8f3a24', '#bf5a2e', '#e08a4a'],
  ],
  // Live oaks keep their leaves; the rest stand bare.
  winter: [null, LIVE_OAK_WINTER, null, LIVE_OAK_WINTER],
};

function paintBare(ctx: Ctx, rng: Rng, r: number): void {
  ctx.strokeStyle = '#4a2f1b';
  ctx.lineCap = 'round';
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    ctx.lineWidth = w + 2;
    ctx.strokeStyle = '#3a2414';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.lineWidth = w;
    ctx.strokeStyle = '#7a5a3e';
    ctx.stroke();
    if (depth <= 0) return;
    branch(x2, y2, a - rng.range(0.3, 0.6), len * 0.72, w * 0.66, depth - 1);
    branch(x2, y2, a + rng.range(0.3, 0.6), len * 0.72, w * 0.66, depth - 1);
  };
  branch(0, -r * 0.7, -Math.PI / 2 - 0.5, r * 0.5, 6, 3);
  branch(0, -r * 0.7, -Math.PI / 2 + 0.45, r * 0.52, 6, 3);
  branch(0, -r * 0.8, -Math.PI / 2, r * 0.42, 5, 2);
}

function paintTree(ctx: Ctx, variant: TreeDef['variant'], seed: number, v = 0, season: SeasonName = 'summer'): void {
  const rng = new Rng(seed);
  const r = REF_R;
  ctx.lineJoin = 'round';
  if (variant === 'pine') {
    // Trunk.
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(-5, -16, 10, 18);
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const w = r * (1 - i * 0.2);
      const yb = -12 - i * r * 0.42;
      ctx.beginPath();
      ctx.moveTo(-w, yb);
      ctx.quadraticCurveTo(0, yb + 10, w, yb);
      ctx.lineTo(0, yb - r * 0.75);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#3f7a3c' : '#457f3f';
      ctx.fill();
      ctx.strokeStyle = '#25502a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w * 0.15, yb - r * 0.55);
      ctx.lineTo(-w * 0.55, yb - 2);
      ctx.strokeStyle = 'rgba(160,210,120,0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    return;
  }
  if (variant === 'bush') {
    const parts = 6;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < parts; i++) {
        const a = (i / parts) * Math.PI - Math.PI;
        const x = Math.cos(a) * r * 0.55;
        const y = -r * 0.45 + Math.sin(a) * r * 0.35;
        blob(ctx, x, y, r * 0.42 + rng.range(-4, 4));
        const [edge, fill] = season === 'autumn' && v % 2 ? ['#5a2a1a', '#a8503a'] : season === 'winter' ? ['#3a4f2a', '#6a8248'] : ['#2f5a26', '#5f9e3c'];
        ctx.fillStyle = pass ? fill : edge;
        if (pass === 0) {
          ctx.lineWidth = 6;
          ctx.strokeStyle = edge;
          ctx.stroke();
        }
        ctx.fill();
      }
    }
    blob(ctx, -r * 0.2, -r * 0.6, r * 0.3);
    ctx.fillStyle = 'rgba(170,220,110,0.5)';
    ctx.fill();
    // Berries.
    for (let i = 0; i < 7; i++) {
      blob(ctx, rng.range(-r * 0.7, r * 0.7), rng.range(-r * 0.8, -r * 0.2), 3);
      ctx.fillStyle = rng.next() < 0.5 ? '#e85d5d' : '#f2f2f2';
      ctx.fill();
    }
    return;
  }
  // Oak / willow: trunk then layered canopy.
  ctx.fillStyle = C.woodDark;
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.quadraticCurveTo(-5, -20, -6, -r * 0.8);
  ctx.lineTo(6, -r * 0.8);
  ctx.quadraticCurveTo(5, -20, 9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4a2f1b';
  ctx.lineWidth = 2;
  ctx.stroke();
  const cy = -r * 1.15;
  const canopy = CANOPY[season][v];
  if (!canopy) {
    paintBare(ctx, rng, r);
    return;
  }
  const summer = canopy === GREEN;
  const [edge, dark, mid, light] =
    variant === 'willow' && summer ? ['#2b5323', '#4d8a3a', '#77b04f', '#a2d06a'] : variant === 'willow' && season === 'winter' ? ['#3a4a26', '#6a7a3a', '#8a9a4a', '#a8b46a'] : canopy;
  const lobes: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng.range(-0.2, 0.2);
    lobes.push([Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.5, r * 0.46 + rng.range(-5, 5)]);
  }
  for (const [x, y, rr] of lobes) {
    blob(ctx, x, y, rr + 3);
    ctx.fillStyle = edge;
    ctx.fill();
  }
  for (const [x, y, rr] of lobes) {
    blob(ctx, x, y, rr);
    ctx.fillStyle = dark;
    ctx.fill();
  }
  blob(ctx, 0, cy, r * 0.62);
  ctx.fillStyle = mid;
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    blob(ctx, rng.range(-r * 0.5, r * 0.1), cy + rng.range(-r * 0.5, 0), r * rng.range(0.16, 0.26));
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (season === 'spring' && v % 2 === 0 && variant !== 'willow') {
    // Blossom.
    for (let i = 0; i < 14; i++) {
      blob(ctx, rng.range(-r * 0.7, r * 0.7), cy + rng.range(-r * 0.5, r * 0.4), 2.6);
      ctx.fillStyle = i % 3 ? '#fbe4ee' : '#f4a9c4';
      ctx.fill();
    }
  }
  if (variant === 'willow') {
    ctx.strokeStyle = summer ? '#5c9a3e' : mid;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const x = -r * 0.8 + (i / 13) * r * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, cy + r * 0.1);
      ctx.quadraticCurveTo(x + 4, cy + r * 0.5, x + 1, cy + r * 0.75);
      ctx.stroke();
    }
  } else {
    // A few apples on some oaks, summer into fall.
    if (seed % 3 === 0 && (season === 'summer' || (season === 'autumn' && summer))) {
      for (let i = 0; i < 6; i++) {
        blob(ctx, rng.range(-r * 0.6, r * 0.6), cy + rng.range(-r * 0.4, r * 0.4), 3.4);
        ctx.fillStyle = '#e04b3c';
        ctx.fill();
      }
    }
  }
}

export class TreeSprites {
  private sprites = new Map<string, Sprite>();
  private season: SeasonName = 'summer';
  constructor(private scale: number) {}

  /** Repaint for the time of year. */
  setSeason(s: SeasonName): void {
    if (s === this.season) return;
    this.season = s;
    this.sprites.clear();
  }

  setScale(s: number): void {
    if (Math.abs(s - this.scale) > 0.01) {
      this.scale = s;
      this.sprites.clear();
    }
  }

  get(t: TreeDef): Sprite {
    const v = t.seed % 4;
    const key = `${t.variant}:${v}`;
    let s = this.sprites.get(key);
    if (!s) {
      const w = REF_R * 2.8;
      const h = REF_R * 2.6;
      const k = this.scale * Math.max(1, 70 / REF_R);
      const { c, ctx } = makeCanvas(w * k, h * k);
      ctx.scale(k, k);
      ctx.translate(w / 2, h - 8);
      paintTree(ctx, t.variant, 1000 + v * 7919 + t.variant.length, v, this.season);
      s = { canvas: c, ax: w / 2, ay: h - 8, w, h, scale: k };
      this.sprites.set(key, s);
    }
    return s;
  }
}

/** Draws a tree sprite with its trunk base at (x, y). */
export function drawTree(ctx: Ctx, sprites: TreeSprites, t: TreeDef, alpha = 1, sway = 0): void {
  const s = sprites.get(t);
  const k = t.r / REF_R;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(t.x, t.y);
  if (sway) ctx.transform(1, 0, sway, 1, 0, 0);
  ctx.scale(k * (t.seed % 2 ? 1 : -1), k);
  ctx.drawImage(s.canvas, -s.ax, -s.ay, s.w, s.h);
  ctx.restore();
}

/** Visual bounds of a tree canopy for occlusion tests. */
export function treeCanopy(t: TreeDef): { x: number; y: number; w: number; h: number } {
  const k = t.r / REF_R;
  return { x: t.x - REF_R * 1.1 * k, y: t.y - REF_R * 2.0 * k, w: REF_R * 2.2 * k, h: REF_R * 2.0 * k - 6 };
}

/* ------------------------------------------------------------------------------------------ */
/* Buildings                                                                                    */
/* ------------------------------------------------------------------------------------------ */

function shingles(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let yy = y + 8; yy < y + h; yy += 8) {
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + w, yy);
    ctx.stroke();
    const off = (yy / 8) % 2 ? 0 : 7;
    ctx.beginPath();
    for (let xx = x + off; xx < x + w; xx += 14) {
      ctx.moveTo(xx, yy - 8);
      ctx.lineTo(xx, yy);
    }
    ctx.stroke();
  }
}

function windowAt(ctx: Ctx, x: number, y: number, w: number, h: number, shutters = '#5b7fa8', box = false): void {
  ctx.fillStyle = '#fff8e8';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#8fc4dc';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.moveTo(x + 2, y + h - 2);
  ctx.lineTo(x + w * 0.5, y + 2);
  ctx.lineTo(x + w * 0.7, y + 2);
  ctx.lineTo(x + w * 0.2, y + h - 2);
  ctx.fill();
  ctx.strokeStyle = '#fff8e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
  if (shutters) {
    ctx.fillStyle = shutters;
    ctx.fillRect(x - 10, y - 3, 6, h + 6);
    ctx.fillRect(x + w + 4, y - 3, 6, h + 6);
    ctx.strokeRect(x - 10, y - 3, 6, h + 6);
    ctx.strokeRect(x + w + 4, y - 3, 6, h + 6);
  }
  if (box) {
    ctx.fillStyle = C.wood;
    ctx.fillRect(x - 4, y + h + 3, w + 8, 6);
    for (let i = 0; i < 4; i++) {
      blob(ctx, x + 2 + i * (w / 3), y + h + 2, 3);
      ctx.fillStyle = i % 2 ? '#f26b8a' : '#ffd34d';
      ctx.fill();
    }
  }
}

function paintBuilding(ctx: Ctx, b: BuildingDef): void {
  const w = b.w;
  const h = b.h;
  const wall = b.wall;
  // Local coordinates: footprint occupies (0..w, 0..h); the front wall rises from y=h up to y=h-wall.
  const roofTop = -wall * 0.15;
  const wallTop = h - wall;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Front wall.
  ctx.fillStyle = b.walls;
  ctx.fillRect(0, wallTop, w, wall);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;

  if (b.style === 'barn') {
    paintMetalBarn(ctx, b, wallTop, roofTop);
    return;
  }

  // Siding lines.
  ctx.strokeStyle = 'rgba(80,60,40,0.18)';
  ctx.lineWidth = 1;
  for (let y = wallTop + 7; y < h; y += 7) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  if (b.style === 'farmhouse' && b.trim) {
    const t = b.trim;
    for (const wx of t.windows ?? []) windowAt(ctx, wx, wallTop + 26, 26, 30, '#5b7fa8', true);
    if (t.door !== undefined) {
      const dx = t.door;
      ctx.fillStyle = '#c0443c';
      ctx.fillRect(dx, h - 48, 26, 48);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(dx, h - 48, 26, 48);
      blob(ctx, dx + 20, h - 24, 2);
      ctx.fillStyle = C.gold;
      ctx.fill();
      ctx.strokeStyle = '#3f7a35';
      ctx.lineWidth = 3;
      blob(ctx, dx + 13, h - 36, 6);
      ctx.stroke();
    }
  } else if (b.style === 'farmhouse') {
    windowAt(ctx, 30, wallTop + 26, 26, 30, '#5b7fa8', true);
    windowAt(ctx, w - 56, wallTop + 26, 26, 30, '#5b7fa8', true);
    windowAt(ctx, 92, wallTop + 26, 26, 30, '#5b7fa8');
    // Door.
    const dx = w / 2 + 34;
    ctx.fillStyle = '#c0443c';
    ctx.fillRect(dx, h - 48, 26, 48);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(dx, h - 48, 26, 48);
    blob(ctx, dx + 20, h - 24, 2);
    ctx.fillStyle = C.gold;
    ctx.fill();
    // Wreath with a paw-print.
    ctx.strokeStyle = '#3f7a35';
    ctx.lineWidth = 3;
    blob(ctx, dx + 13, h - 36, 6);
    ctx.stroke();
  } else if (b.style === 'cottage') {
    windowAt(ctx, 22, wallTop + 20, 22, 24, '#6f9f6a', true);
    windowAt(ctx, w - 50, wallTop + 20, 22, 24, '#6f9f6a', true);
    ctx.fillStyle = '#4f88c6';
    ctx.fillRect(w / 2 - 12, h - 42, 24, 42);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(w / 2 - 12, h - 42, 24, 42);
    ctx.beginPath();
    ctx.arc(w / 2, h - 42, 12, Math.PI, 0);
    ctx.fillStyle = '#4f88c6';
    ctx.fill();
    ctx.stroke();
  } else if (b.style === 'garage') {
    for (const gx of [10, w / 2 + 4]) {
      ctx.fillStyle = '#efe6d2';
      ctx.fillRect(gx, h - 50, w / 2 - 14, 50);
      ctx.strokeStyle = 'rgba(80,60,40,0.4)';
      for (let y = h - 44; y < h; y += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + w / 2 - 14, y);
        ctx.stroke();
      }
      ctx.strokeStyle = C.ink;
      ctx.strokeRect(gx, h - 50, w / 2 - 14, 50);
    }
  } else if (b.style === 'shop') {
    paintShopFront(ctx, b, wallTop);
  } else if (b.style === 'shed') {
    ctx.fillStyle = '#3b2418';
    ctx.fillRect(w / 2 - 20, h - 50, 40, 50);
    ctx.strokeStyle = C.white;
    ctx.lineWidth = 3;
    ctx.strokeRect(w / 2 - 20, h - 50, 40, 50);
    ctx.beginPath();
    ctx.moveTo(w / 2 - 20, h - 50);
    ctx.lineTo(w / 2 + 20, h);
    ctx.stroke();
    windowAt(ctx, 14, wallTop + 14, 18, 16, '');
  } else if (b.style === 'coop') {
    ctx.fillStyle = '#3b2418';
    ctx.fillRect(w / 2 - 7, h - 16, 14, 16);
    ctx.strokeStyle = C.wood;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 6, h);
    ctx.lineTo(w / 2 - 2, h + 12);
    ctx.moveTo(w / 2 + 6, h);
    ctx.lineTo(w / 2 + 10, h + 12);
    ctx.stroke();
  }

  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, wallTop, w, wall);

  // Gable roof seen from above: a back slope (lit) and a front slope.
  const over = b.style === 'coop' ? 5 : 12;
  const ridge = roofTop + (wallTop - roofTop) * 0.42;
  if (b.gable === 'front') {
    paintFrontGable(ctx, b, wallTop, roofTop);
    paintTrimExtras(ctx, b, roofTop);
    return;
  }
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(-over, wallTop + 6);
  ctx.lineTo(w + over, wallTop + 6);
  ctx.lineTo(w + over * 0.6, roofTop);
  ctx.lineTo(-over * 0.6, roofTop);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(-over * 0.6, roofTop, w + over * 1.2, ridge - roofTop);
  shingles(ctx, -over, roofTop, w + over * 2, wallTop + 6 - roofTop, 'rgba(0,0,0,0.16)');
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-over * 0.6, ridge);
  ctx.lineTo(w + over * 0.6, ridge);
  ctx.stroke();
  // Eave shadow on the wall.
  ctx.fillStyle = 'rgba(40,20,10,0.22)';
  ctx.fillRect(0, wallTop + 6, w, 7);

  if (b.style === 'farmhouse' && b.trim) {
    paintTrimExtras(ctx, b, roofTop);
    return;
  }
  if (b.style === 'farmhouse') {
    // Chimney.
    ctx.fillStyle = '#b5543f';
    ctx.fillRect(w - 70, roofTop - 22, 22, 40);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(w - 70, roofTop - 22, 22, 40);
    ctx.fillStyle = '#7d3527';
    ctx.fillRect(w - 73, roofTop - 26, 28, 6);
    // Front porch roof over the door side.
    const px = w / 2 - 20;
    ctx.fillStyle = '#6b7b8d';
    ctx.beginPath();
    ctx.moveTo(px, h - 58);
    ctx.lineTo(w - 8, h - 58);
    ctx.lineTo(w + 2, h - 44);
    ctx.lineTo(px - 10, h - 44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.white;
    for (const x of [px - 4, (px + w) / 2, w - 6]) {
      ctx.fillRect(x - 2.5, h - 44, 5, 44);
      ctx.strokeRect(x - 2.5, h - 44, 5, 44);
    }
  }
  if (b.label) {
    // Tiny house number / name plaque.
    ctx.font = 'bold 7px ui-rounded, system-ui, sans-serif';
    const pw = Math.max(30, ctx.measureText(b.label).width + 8);
    ctx.fillStyle = C.wood;
    ctx.fillRect(23 - pw / 2, h - 18, pw, 11);
    ctx.fillStyle = C.white;
    ctx.font = 'bold 7px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, 23, h - 10);
  }
}

/**
 * A wing or bay whose ridge runs front to back: the roof's two slopes either side of the ridge,
 * and the gable end (a triangle of wall with a little vent) facing you over the front wall.
 */
function paintFrontGable(ctx: Ctx, b: BuildingDef, wallTop: number, roofTop: number): void {
  const w = b.w;
  const over = 10;
  const gH = Math.min(w * 0.3, (wallTop - roofTop) * 0.75 + 10);
  const eave = wallTop + 6;
  // West slope catches the light; east slope is in shade.
  ctx.fillStyle = b.roof;
  ctx.fillRect(-over, roofTop, w / 2 + over, eave - roofTop);
  ctx.fillRect(w / 2, roofTop, w / 2 + over, eave - roofTop);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(-over, roofTop, w / 2 + over, eave - roofTop);
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ctx.fillRect(w / 2, roofTop, w / 2 + over, eave - roofTop);
  // Shingle courses run down each slope, away from the ridge.
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = w / 2 - 8; x > -over; x -= 8) {
    ctx.moveTo(x, roofTop);
    ctx.lineTo(x, eave);
  }
  for (let x = w / 2 + 8; x < w + over; x += 8) {
    ctx.moveTo(x, roofTop);
    ctx.lineTo(x, eave);
  }
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(-over, roofTop, w + over * 2, eave - roofTop);
  // The ridge, back to the gable peak.
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w / 2, roofTop);
  ctx.lineTo(w / 2, wallTop - gH);
  ctx.stroke();
  // Gable end: wall-coloured triangle with siding, trimmed by the roof edge.
  ctx.beginPath();
  ctx.moveTo(0, wallTop + 1);
  ctx.lineTo(w / 2, wallTop - gH);
  ctx.lineTo(w, wallTop + 1);
  ctx.closePath();
  ctx.fillStyle = b.walls;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(80,60,40,0.18)';
  ctx.lineWidth = 1;
  for (let y = wallTop - gH + 7; y < wallTop; y += 7) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
  // Attic vent.
  if (gH > 26) {
    ctx.beginPath();
    ctx.arc(w / 2, wallTop - gH * 0.42, Math.min(7, gH * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = '#e9e2d0';
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // Fascia along the gable, a strip of roof showing past the wall.
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-over * 0.7, wallTop + 6);
  ctx.lineTo(w / 2, wallTop - gH - 5);
  ctx.lineTo(w + over * 0.7, wallTop + 6);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 7.5;
  ctx.stroke();
  ctx.strokeStyle = b.roof;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  // Eave shadow on the wall.
  ctx.fillStyle = 'rgba(40,20,10,0.16)';
  ctx.fillRect(0, wallTop + 6, w, 5);
}

/** Chimney, porch and name plaque for a house drawn with explicit trim. */
function paintTrimExtras(ctx: Ctx, b: BuildingDef, roofTop: number): void {
  const t = b.trim;
  if (!t) return;
  const h = b.h;
  ctx.strokeStyle = C.ink;
  if (t.chimney !== undefined) {
    ctx.fillStyle = '#b5543f';
    ctx.fillRect(t.chimney, roofTop - 22, 22, 40);
    ctx.lineWidth = 1.8;
    ctx.strokeRect(t.chimney, roofTop - 22, 22, 40);
    ctx.fillStyle = '#7d3527';
    ctx.fillRect(t.chimney - 3, roofTop - 26, 28, 6);
  }
  if (t.porch) {
    const [p0, p1] = t.porch;
    ctx.fillStyle = '#6b7b8d';
    ctx.beginPath();
    ctx.moveTo(p0 + 10, h - 58);
    ctx.lineTo(p1 - 10, h - 58);
    ctx.lineTo(p1, h - 44);
    ctx.lineTo(p0, h - 44);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = C.white;
    for (const x of [p0 + 4, (p0 + p1) / 2, p1 - 4]) {
      ctx.fillRect(x - 2.5, h - 44, 5, 44);
      ctx.strokeRect(x - 2.5, h - 44, 5, 44);
    }
  }
  if (b.label && t.label !== undefined) {
    ctx.font = 'bold 7px ui-rounded, system-ui, sans-serif';
    const pw = Math.max(30, ctx.measureText(b.label).width + 8);
    ctx.fillStyle = C.wood;
    ctx.fillRect(t.label - pw / 2, h - 18, pw, 11);
    ctx.fillStyle = C.white;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, t.label, h - 10);
  }
}

/** Where smoke comes out of a house's chimney, if it has one (world units). */
export function chimneyTop(b: BuildingDef): { x: number; y: number } | null {
  if (b.style !== 'farmhouse') return null;
  const cx = b.trim ? b.trim.chimney : b.w - 70;
  if (cx === undefined) return null;
  return { x: b.x + cx + 11, y: b.y - b.wall * 0.15 - 26 };
}

/** A plain five-pointed star with a little folded-metal shading, like a star hung on a shop wall. */
export function wallStar(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.42 : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  // Each point folds along its spine: one half catches the light, the other doesn't.
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (let i = 0; i < 10; i += 2) {
    const [px, py] = pts[i];
    const [qx, qy] = pts[(i + 1) % 10];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.lineTo(qx, qy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

/** Grandpa's shop: a roll-up door, a side door and a window. */
function paintShopFront(ctx: Ctx, b: BuildingDef, wallTop: number): void {
  const w = b.w;
  const h = b.h;
  const dw = Math.min(110, w * 0.55);
  const dx = 14;
  const dTop = h - 52;
  ctx.fillStyle = '#e4e7ea';
  ctx.fillRect(dx, dTop, dw, 52);
  ctx.strokeStyle = 'rgba(70,80,90,0.35)';
  ctx.lineWidth = 1;
  for (let y = dTop + 6; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(dx, y);
    ctx.lineTo(dx + dw, y);
    ctx.stroke();
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(dx, dTop, dw, 52);
  // Side door, if there's room for one.
  if (w >= 170) {
    const sx = w - 40;
    ctx.fillStyle = '#7a8a9a';
    ctx.fillRect(sx, h - 44, 22, 44);
    ctx.strokeRect(sx, h - 44, 22, 44);
    blob(ctx, sx + 17, h - 22, 1.8);
    ctx.fillStyle = C.gold;
    ctx.fill();
  }
  // Window, with something green on the sill.
  const wx = dx + dw + 12;
  const wy = wallTop + 34;
  windowAt(ctx, wx, wy, 26, 20, '');
  ctx.fillStyle = C.woodLight;
  ctx.fillRect(wx - 5, wy + 23, 36, 4);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(wx - 5, wy + 23, 36, 4);
  grannySmith(ctx, wx + 22, wy + 19);
  if (b.star) wallStar(ctx, dx + dw / 2, wallTop + 30, 16, b.star);
}

/** One green apple. */
function grannySmith(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, 4.6, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8cc63f';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x - 1.6, y - 1.4, 1.3, 0.9, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fill();
  ctx.strokeStyle = '#5a3b22';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 0.6, y - 6.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + 2.4, y - 5.6, 2, 1, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#4f9a3a';
  ctx.fill();
}

/** Corrugated metal wall: red panels with ribs and white corner trim, like the real Barn 89. */
function metalWall(ctx: Ctx, w: number, top: number, bottom: number): void {
  ctx.strokeStyle = 'rgba(60,10,8,0.28)';
  ctx.lineWidth = 1.4;
  for (let x = 6; x < w; x += 7) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  ctx.fillStyle = C.white;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  for (const x of [0, w - 9]) {
    ctx.fillRect(x, top, 9, bottom - top);
    ctx.strokeRect(x, top, 9, bottom - top);
  }
  ctx.fillRect(0, top, w, 7);
  ctx.strokeRect(0, top, w, 7);
  // Stone skirt along the bottom.
  ctx.fillStyle = '#b9b1a3';
  ctx.fillRect(9, bottom - 6, w - 18, 6);
}

/** Standing-seam metal roof seen from above, with clear skylight strips and white edge trim. */
function metalRoof(ctx: Ctx, w: number, y0: number, y1: number, color: string, skylights: number): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.rect(-10, y0, w + 20, y1 - y0);
  ctx.fill();
  ctx.stroke();
  // Lit half and shaded half either side of the ridge.
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(-10, y0, (w + 20) / 2, y1 - y0);
  ctx.strokeStyle = 'rgba(30,40,60,0.22)';
  ctx.lineWidth = 1.2;
  for (let x = -4; x < w + 10; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, y0 + 2);
    ctx.lineTo(x, y1 - 2);
    ctx.stroke();
  }
  // Ridge cap.
  ctx.fillStyle = '#c9d1db';
  ctx.fillRect(w / 2 - 4, y0, 8, y1 - y0);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(w / 2 - 4, y0, 8, y1 - y0);
  // Skylight strips down each slope.
  ctx.fillStyle = 'rgba(240,246,250,0.85)';
  for (let i = 0; i < skylights; i++) {
    const yy = y0 + ((i + 0.5) / skylights) * (y1 - y0) - 5;
    for (const sx of [w * 0.28, w * 0.72]) ctx.fillRect(sx - 9, yy, 18, 10);
  }
  // White trim along the eave.
  ctx.fillStyle = C.white;
  ctx.fillRect(-10, y1 - 5, w + 20, 5);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-10, y1 - 5, w + 20, 5);
}

function paintMetalBarn(ctx: Ctx, b: BuildingDef, wallTop: number, roofTop: number): void {
  const w = b.w;
  const h = b.h;
  ctx.fillStyle = b.walls;
  ctx.fillRect(0, wallTop, w, h - wallTop);
  metalWall(ctx, w, wallTop, h);
  // Big sliding door, rolled open with hay inside.
  const dw = Math.min(130, w * 0.42);
  const dx = w / 2 - dw / 2;
  const dh = Math.min(96, (h - wallTop) - 34);
  const dTop = h - dh;
  ctx.fillStyle = '#2e1d14';
  ctx.fillRect(dx, dTop, dw, dh);
  ctx.fillStyle = '#e7c35d';
  ctx.beginPath();
  ctx.moveTo(dx + 6, h);
  ctx.quadraticCurveTo(dx + dw * 0.3, h - 34, dx + dw * 0.55, h - 22);
  ctx.quadraticCurveTo(dx + dw * 0.8, h - 40, dx + dw - 4, h);
  ctx.fill();
  // The slid-back door panel, white like the trim.
  ctx.fillStyle = '#e9ecef';
  ctx.fillRect(dx + dw - 6, dTop, 40, dh);
  ctx.strokeStyle = 'rgba(80,90,100,0.35)';
  ctx.lineWidth = 1;
  for (let x = dx + dw; x < dx + dw + 34; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, dTop);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(dx + dw - 6, dTop, 40, dh);
  ctx.fillStyle = C.white;
  ctx.fillRect(dx - 6, dTop - 7, dw + 52, 7);
  ctx.strokeRect(dx - 6, dTop - 7, dw + 52, 7);
  ctx.strokeRect(dx, dTop, dw, dh);
  if (b.label) {
    const sw = Math.min(150, w - 40);
    const sy = Math.max(wallTop + 12, dTop - 40);
    ctx.fillStyle = C.white;
    ctx.fillRect(w / 2 - sw / 2, sy, sw, 28);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(w / 2 - sw / 2, sy, sw, 28);
    ctx.fillStyle = C.barnRed;
    ctx.font = '900 21px Rockwell, "Roboto Slab", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, w / 2, sy + 15);
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, wallTop, w, h - wallTop);
  metalRoof(ctx, w, roofTop - 10, wallTop + 4, b.roof, Math.max(2, Math.round(h / 110)));
  // A row of round roof vents along the ridge.
  for (let i = 0; i < 3; i++) {
    const vy = roofTop + ((i + 1) / 4) * (wallTop - roofTop);
    ctx.beginPath();
    ctx.arc(w / 2, vy, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#dfe3e6';
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

export class BuildingSprites {
  private sprites = new Map<string, Sprite>();
  constructor(private scale: number) {}

  setScale(s: number): void {
    if (Math.abs(s - this.scale) > 0.01) {
      this.scale = s;
      this.sprites.clear();
    }
  }

  get(b: BuildingDef): Sprite {
    let s = this.sprites.get(b.id);
    if (!s) {
      const pad = 30;
      const top = b.wall * 0.15 + 60;
      const w = b.w + pad * 2;
      const h = b.h + top + 20;
      const k = this.scale;
      const { c, ctx } = makeCanvas(w * k, h * k);
      ctx.scale(k, k);
      ctx.translate(pad, top);
      paintBuilding(ctx, b);
      s = { canvas: c, ax: pad, ay: top, w, h, scale: k };
      this.sprites.set(b.id, s);
    }
    return s;
  }
}

export function drawBuilding(ctx: Ctx, sprites: BuildingSprites, b: BuildingDef, alpha = 1): void {
  const s = sprites.get(b);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(s.canvas, b.x - s.ax, b.y - s.ay, s.w, s.h);
  ctx.restore();
}

/* ------------------------------------------------------------------------------------------ */
/* Fences: drawn in short y-sorted pieces so characters weave in front of and behind them       */
/* ------------------------------------------------------------------------------------------ */

export interface FencePiece {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  style: FenceStyle;
  /** Draw the post at the start. */
  postA: boolean;
  postB: boolean;
}

export function splitFence(points: readonly (readonly [number, number])[], style: FenceStyle, step: number): FencePiece[] {
  const out: FencePiece[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / step));
    for (let j = 0; j < n; j++) {
      const t0 = j / n;
      const t1 = (j + 1) / n;
      out.push({
        ax: ax + (bx - ax) * t0,
        ay: ay + (by - ay) * t0,
        bx: ax + (bx - ax) * t1,
        by: ay + (by - ay) * t1,
        style,
        postA: true,
        postB: i === points.length - 2 && j === n - 1,
      });
    }
  }
  return out;
}

export function drawFencePiece(ctx: Ctx, f: FencePiece): void {
  const H = f.style === 'picket' ? 15 : f.style === 'round' ? 17 : 19;
  ctx.lineCap = 'round';
  // Shadow on the ground.
  ctx.strokeStyle = 'rgba(40,30,15,0.2)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(f.ax + 4, f.ay + 3);
  ctx.lineTo(f.bx + 4, f.by + 3);
  ctx.stroke();
  if (f.style === 'picket') {
    const len = Math.hypot(f.bx - f.ax, f.by - f.ay);
    const n = Math.max(1, Math.round(len / 7));
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = f.ax + (f.bx - f.ax) * t;
      const y = f.ay + (f.by - f.ay) * t;
      ctx.fillStyle = C.picket;
      ctx.beginPath();
      ctx.moveTo(x - 2.4, y);
      ctx.lineTo(x - 2.4, y - H + 3);
      ctx.lineTo(x, y - H);
      ctx.lineTo(x + 2.4, y - H + 3);
      ctx.lineTo(x + 2.4, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#d9cfba';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.ax, f.ay - H * 0.55);
    ctx.lineTo(f.bx, f.by - H * 0.55);
    ctx.stroke();
    return;
  }
  const rail = f.style === 'round' ? '#b9875a' : C.woodGrey;
  const railDark = f.style === 'round' ? '#7d5432' : '#6f6455';
  for (const hy of [H * 0.42, H * 0.85]) {
    ctx.strokeStyle = railDark;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(f.ax, f.ay - hy);
    ctx.lineTo(f.bx, f.by - hy);
    ctx.stroke();
    ctx.strokeStyle = rail;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  const post = (x: number, y: number) => {
    ctx.fillStyle = railDark;
    ctx.fillRect(x - 3.2, y - H - 3, 6.4, H + 3);
    ctx.fillStyle = rail;
    ctx.fillRect(x - 2, y - H - 2, 3, H + 1);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x - 3.2, y - H - 3, 6.4, 2);
  };
  if (f.postA) post(f.ax, f.ay);
  if (f.postB) post(f.bx, f.by);
}

/**
 * Fence pieces painted once and stamped after that: a straight run is the same piece over and over,
 * and a picket fence is a couple of dozen strokes every few steps.
 */
export class FenceSprites {
  private sprites = new Map<string, Sprite>();
  constructor(private scale: number) {}

  setScale(s: number): void {
    if (Math.abs(s - this.scale) > 0.01) {
      this.scale = s;
      this.sprites.clear();
    }
  }

  draw(ctx: Ctx, f: FencePiece): void {
    const dx = Math.round((f.bx - f.ax) * 10) / 10;
    const dy = Math.round((f.by - f.ay) * 10) / 10;
    const key = `${f.style}:${dx}:${dy}:${f.postA}:${f.postB}`;
    let s = this.sprites.get(key);
    if (!s) {
      // Room for the posts above and the shadow below and to the right.
      const ax = 6 - Math.min(0, dx);
      const ay = 26 - Math.min(0, dy);
      const k = this.scale;
      const { c, ctx: g } = makeCanvas((ax + Math.max(0, dx) + 9) * k, (ay + Math.max(0, dy) + 8) * k);
      g.scale(k, k);
      drawFencePiece(g, { ...f, ax, ay, bx: ax + dx, by: ay + dy });
      s = { canvas: c, ax, ay, w: c.width / k, h: c.height / k, scale: k };
      this.sprites.set(key, s);
    }
    ctx.drawImage(s.canvas, f.ax - s.ax, f.ay - s.ay, s.w, s.h);
  }
}

/* ------------------------------------------------------------------------------------------ */
/* Props                                                                                        */
/* ------------------------------------------------------------------------------------------ */

export function drawProp(ctx: Ctx, p: PropDef, clock: number): void {
  const { x, y } = p;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.6;
  switch (p.kind) {
    case 'roundBale': {
      const r = p.w ?? 24;
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 3, r, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - r, y - r * 1.5, r * 2, r * 1.5, 6);
      ctx.fillStyle = '#e5c25e';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y - r * 1.5, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#f2d67a';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,110,30,0.6)';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 1.5, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - r, y - r * 0.8);
      ctx.lineTo(x + r, y - r * 0.8);
      ctx.stroke();
      break;
    }
    case 'squareBale': {
      const w = p.w ?? 56;
      const h = p.h ?? 30;
      ctx.fillStyle = C.shadow;
      ctx.fillRect(x - w / 2 + 4, y - h / 2 + 6, w, h);
      ctx.fillStyle = '#e8c86a';
      ctx.fillRect(x - w / 2, y - h / 2 - 14, w, h);
      ctx.strokeRect(x - w / 2, y - h / 2 - 14, w, h);
      ctx.fillStyle = '#d6b04f';
      ctx.fillRect(x - w / 2, y + h / 2 - 14, w, 14);
      ctx.strokeRect(x - w / 2, y + h / 2 - 14, w, 14);
      ctx.strokeStyle = '#8a6a2a';
      ctx.beginPath();
      ctx.moveTo(x - w / 6, y - h / 2 - 14);
      ctx.lineTo(x - w / 6, y + h / 2);
      ctx.moveTo(x + w / 6, y - h / 2 - 14);
      ctx.lineTo(x + w / 6, y + h / 2);
      ctx.stroke();
      break;
    }
    case 'barrel': {
      const r = p.w ?? 14;
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 2, r, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - r, y - r * 2, r * 2, r * 2, 5);
      ctx.fillStyle = p.y < 2100 ? '#d9534a' : C.wood;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(x - r, y - r * 1.45, r * 2, 3);
      ctx.fillRect(x - r, y - r * 0.6, r * 2, 3);
      ctx.beginPath();
      ctx.ellipse(x, y - r * 2, r, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.y < 2100 ? '#e8766e' : C.woodLight;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'trough': {
      const w = p.w ?? 76;
      const h = p.h ?? 26;
      ctx.fillStyle = C.shadow;
      ctx.fillRect(x - w / 2 + 4, y - h / 2 + 4, w, h);
      ctx.fillStyle = '#8f9aa3';
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - h / 2 - 8, w, h + 8, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.water;
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 5, y - h / 2 - 4, w - 10, h - 8, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      const s = Math.sin(clock * 2) * 4;
      ctx.moveTo(x - 14 + s, y - 4);
      ctx.lineTo(x + 2 + s, y - 4);
      ctx.stroke();
      break;
    }
    case 'mailbox': {
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - 2, y - 22, 4, 22);
      ctx.beginPath();
      ctx.roundRect(x - 11, y - 34, 22, 13, [7, 7, 2, 2]);
      ctx.fillStyle = '#3d6fb0';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e04646';
      ctx.fillRect(x + 9, y - 38, 2.5, 9);
      ctx.fillStyle = C.white;
      ctx.font = 'bold 5px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N & D', x, y - 25.5);
      break;
    }
    case 'sign': {
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - 2, y - 24, 4, 24);
      const text = p.text ?? '';
      ctx.font = 'bold 8px ui-rounded, system-ui, sans-serif';
      const tw = ctx.measureText(text).width + 12;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - 38, tw, 15, 3);
      ctx.fillStyle = C.woodLight;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'center';
      ctx.fillText(text, x, y - 27.5);
      break;
    }
    case 'fingerpost': {
      const boards = (p.text ?? '').split('|');
      const top = y - 26 - boards.length * 13;
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - 2.5, top - 4, 5, y - top + 4);
      ctx.strokeRect(x - 2.5, top - 4, 5, y - top + 4);
      ctx.font = 'bold 7.5px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      boards.forEach((b, i) => {
        const left = b.startsWith('<');
        const label = b.replace(/[<>]/g, '');
        const tw = ctx.measureText(label).width + 12;
        const by = top + i * 13;
        const x0 = left ? x - tw + 4 : x - 4;
        const x1 = x0 + tw;
        ctx.beginPath();
        if (left) {
          ctx.moveTo(x0 - 6, by + 5.5);
          ctx.lineTo(x0, by);
          ctx.lineTo(x1, by);
          ctx.lineTo(x1, by + 11);
          ctx.lineTo(x0, by + 11);
        } else {
          ctx.moveTo(x0, by);
          ctx.lineTo(x1, by);
          ctx.lineTo(x1 + 6, by + 5.5);
          ctx.lineTo(x1, by + 11);
          ctx.lineTo(x0, by + 11);
        }
        ctx.closePath();
        ctx.fillStyle = i % 2 ? C.woodLight : '#d6a872';
        ctx.fill();
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = C.ink;
        ctx.fillText(label, (x0 + x1) / 2, by + 8.4);
      });
      break;
    }
    case 'scarecrow': {
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - 2, y - 40, 4, 40);
      ctx.fillRect(x - 16, y - 32, 32, 3.5);
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 32);
      ctx.lineTo(x + 9, y - 32);
      ctx.lineTo(x + 7, y - 14);
      ctx.lineTo(x - 7, y - 14);
      ctx.closePath();
      ctx.fillStyle = '#6a8fc0';
      ctx.fill();
      ctx.stroke();
      blob(ctx, x, y - 42, 7);
      ctx.fillStyle = '#f0dba0';
      ctx.fill();
      ctx.stroke();
      // Sad face (he was fired).
      ctx.beginPath();
      ctx.arc(x, y - 37, 2.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.fillRect(x - 3, y - 44, 1.5, 1.5);
      ctx.fillRect(x + 2, y - 44, 1.5, 1.5);
      ctx.beginPath();
      ctx.ellipse(x, y - 49, 11, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#b48a4a';
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(x - 6, y - 56, 12, 7);
      // A crow, perfectly unbothered.
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.ellipse(x + 14, y - 36, 4.5, 3, -0.2, 0, Math.PI * 2);
      ctx.fill();
      blob(ctx, x + 17.5, y - 39, 2.3);
      ctx.fill();
      ctx.fillStyle = '#f2b33a';
      ctx.beginPath();
      ctx.moveTo(x + 19.5, y - 39.5);
      ctx.lineTo(x + 22.5, y - 38.5);
      ctx.lineTo(x + 19.5, y - 37.8);
      ctx.fill();
      break;
    }
    case 'box': {
      ctx.fillStyle = C.shadow;
      ctx.fillRect(x - 12, y - 4, 28, 9);
      ctx.fillStyle = '#c99a5b';
      ctx.fillRect(x - 13, y - 18, 26, 18);
      ctx.strokeRect(x - 13, y - 18, 26, 18);
      ctx.fillStyle = '#b48447';
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 18);
      ctx.lineTo(x - 19, y - 25);
      ctx.lineTo(x - 5, y - 25);
      ctx.lineTo(x, y - 18);
      ctx.moveTo(x + 13, y - 18);
      ctx.lineTo(x + 19, y - 25);
      ctx.lineTo(x + 5, y - 25);
      ctx.lineTo(x, y - 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7d5a30';
      ctx.font = 'bold 5px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FRAGILE', x, y - 8);
      break;
    }
    case 'jump': {
      const half = (p.w ?? 100) / 2;
      for (const ex of [-half, half]) {
        ctx.fillStyle = C.white;
        ctx.fillRect(x + ex - 3, y - 22, 6, 22);
        ctx.strokeRect(x + ex - 3, y - 22, 6, 22);
      }
      for (const [hy, col] of [[14, '#e04646'], [7, '#ffffff']] as const) {
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x - half, y - hy);
        ctx.lineTo(x + half, y - hy);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 10]);
        ctx.stroke();
        ctx.strokeStyle = col === '#ffffff' ? '#e04646' : '#ffffff';
        ctx.lineDashOffset = 10;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
      break;
    }
    case 'clothesline': {
      const w = p.w ?? 150;
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - w / 2 - 2, y - 36, 4, 36);
      ctx.fillRect(x + w / 2 - 2, y - 36, 4, 36);
      ctx.strokeStyle = '#ddd';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y - 34);
      ctx.quadraticCurveTo(x, y - 26, x + w / 2, y - 34);
      ctx.stroke();
      const items = ['#e46f8f', '#6fa3e4', '#f2c94c', '#fff'];
      items.forEach((col, i) => {
        const ix = x - w / 2 + 22 + i * 34;
        const sway = Math.sin(clock * 2 + i) * 1.5;
        ctx.fillStyle = col;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        if (i === 1) {
          // One lonely sock.
          ctx.moveTo(ix, y - 31);
          ctx.lineTo(ix + 5, y - 31);
          ctx.lineTo(ix + 5 + sway, y - 20);
          ctx.lineTo(ix + 11 + sway, y - 18);
          ctx.lineTo(ix + 10 + sway, y - 14);
          ctx.lineTo(ix + sway, y - 16);
          ctx.closePath();
        } else {
          ctx.rect(ix + sway * 0.3, y - 31, 16, 15);
        }
        ctx.fill();
        ctx.stroke();
      });
      break;
    }
    case 'flowers': {
      const r = p.w ?? 30;
      ctx.beginPath();
      const bed = blobPoints(x, y, r * 1.04, r * 0.66, x + y);
      traceOutline(ctx, bed);
      ctx.fillStyle = '#7a5434';
      ctx.fill();
      // Edged with creek stones, set close but not in a ring.
      bed.forEach(([bx, by], i) => {
        const [cx, cy] = bed[(i + 1) % bed.length];
        const k = Math.max(1, Math.round(Math.hypot(cx - bx, cy - by) / 7));
        for (let j = 0; j < k; j++) {
          const sx = bx + ((cx - bx) * j) / k;
          const sy = by + ((cy - by) * j) / k;
          const v = hash2(i * 9 + j, Math.round(x), 5);
          ctx.beginPath();
          ctx.ellipse(sx, sy, 2.6 + v * 1.7, 1.9 + v, v, 0, Math.PI * 2);
          ctx.fillStyle = v > 0.5 ? '#d8d0c0' : '#bdb3a2';
          ctx.fill();
        }
      });
      for (let i = 0; i < Math.round(r / 2.5); i++) {
        const a = hash2(i, Math.round(x), 3) * Math.PI * 2;
        const d = Math.sqrt(hash2(i, Math.round(y), 4)) * r * 0.85;
        const fx = x + Math.cos(a) * d;
        const fy = y + Math.sin(a) * d * 0.6;
        ctx.strokeStyle = '#4f8a35';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy - 7);
        ctx.stroke();
        blob(ctx, fx, fy - 8, 3);
        ctx.fillStyle = ['#ff7aa2', '#ffd34d', '#ffffff', '#b98cf0', '#ff9a52'][i % 5];
        ctx.fill();
      }
      break;
    }
    case 'rock': {
      const r = p.w ?? 20;
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 2, r, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x - r, y - r * 1.2, x - r * 0.2, y - r * 1.1);
      ctx.quadraticCurveTo(x + r * 0.9, y - r * 1.2, x + r, y);
      ctx.closePath();
      ctx.fillStyle = '#a7a39a';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.3, y - r * 0.75, r * 0.35, r * 0.18, -0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cart': {
      ctx.fillStyle = C.shadow;
      ctx.fillRect(x - 34, y - 4, 72, 14);
      ctx.fillStyle = C.wood;
      ctx.fillRect(x - 34, y - 30, 68, 22);
      ctx.strokeRect(x - 34, y - 30, 68, 22);
      ctx.strokeStyle = C.woodDark;
      ctx.beginPath();
      ctx.moveTo(x - 34, y - 19);
      ctx.lineTo(x + 34, y - 19);
      ctx.stroke();
      ctx.fillStyle = '#e8c86a';
      ctx.beginPath();
      ctx.ellipse(x, y - 30, 30, 7, 0, Math.PI, 0);
      ctx.fill();
      for (const wx of [-22, 22]) {
        blob(ctx, x + wx, y - 6, 9);
        ctx.fillStyle = C.woodDark;
        ctx.fill();
        ctx.strokeStyle = C.ink;
        ctx.stroke();
        blob(ctx, x + wx, y - 6, 2.5);
        ctx.fillStyle = C.woodLight;
        ctx.fill();
      }
      ctx.strokeStyle = C.woodDark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 34, y - 14);
      ctx.lineTo(x + 52, y - 8);
      ctx.stroke();
      break;
    }
    case 'yarn': {
      blob(ctx, x, y - 6, 6.5);
      ctx.fillStyle = '#ef6f9a';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#c94a76';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(x + i * 2, y - 6, 5, -1, 1.4);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ef6f9a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 5, y - 2);
      ctx.bezierCurveTo(x + 14, y + 4, x + 20, y - 6, x + 28, y + 2);
      ctx.stroke();
      break;
    }
    case 'napHay': {
      const w = p.w ?? 70;
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, w / 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e8c86a';
      ctx.fill();
      ctx.strokeStyle = '#b8963c';
      ctx.stroke();
      // Tiger-shaped dent.
      ctx.beginPath();
      ctx.ellipse(x - 4, y, w * 0.3, w * 0.13, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c9a548';
      ctx.fill();
      blob(ctx, x + w * 0.28, y - 3, w * 0.09);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,138,36,0.8)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 10 + i * 5, y - 4);
        ctx.lineTo(x - 8 + i * 5, y + 3);
        ctx.stroke();
      }
      break;
    }
    case 'mouseHole': {
      ctx.beginPath();
      ctx.arc(x, y, 6, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#1e120b';
      ctx.fill();
      // Two eyes blink in the dark now and then.
      if (Math.sin(clock * 0.9) > 0.3) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - 2.5, y - 3, 1.2, 1.2);
        ctx.fillRect(x + 1.3, y - 3, 1.2, 1.2);
      }
      break;
    }
    case 'well': {
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 2, 24, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - 20, y - 22, 40, 22, 4);
      ctx.fillStyle = '#a7a39a';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(60,50,40,0.4)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 20, y - 6 - i * 6);
        ctx.lineTo(x + 20, y - 6 - i * 6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(x, y - 22, 20, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#26323a';
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.stroke();
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - 18, y - 52, 4, 30);
      ctx.fillRect(x + 14, y - 52, 4, 30);
      ctx.fillStyle = C.roofRed;
      ctx.beginPath();
      ctx.moveTo(x - 26, y - 46);
      ctx.lineTo(x, y - 62);
      ctx.lineTo(x + 26, y - 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'trampoline': {
      const r = p.w ?? 40;
      ctx.beginPath();
      ctx.ellipse(x + 6, y + 4, r, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.fillStyle = '#555';
      for (const lx of [-0.75, 0, 0.75]) ctx.fillRect(x + lx * r - 1.5, y - 14, 3, 14);
      ctx.beginPath();
      ctx.ellipse(x, y - 14, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#3d7fd6';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y - 14, r * 0.8, r * 0.33, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#222428';
      ctx.fill();
      // A single kitten paw print. Evidence of The Incident.
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x + 6, y - 12, 2.4, 0, Math.PI * 2);
      ctx.arc(x + 3, y - 16, 1, 0, Math.PI * 2);
      ctx.arc(x + 6, y - 17, 1, 0, Math.PI * 2);
      ctx.arc(x + 9, y - 16, 1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'pickup':
      drawPickup(ctx, x, y, p.angle ?? 0, p.color === 'charcoal' ? 'charcoal' : 'white', p.w ?? 100);
      break;
    case 'cabinet': {
      // A stray antique cabinet outside the workshop, one side painted, one side still bare wood.
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 1, 18, 4.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      const L = x - 13;
      const T = y - 38;
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(L, T, 26, 34);
      ctx.fillStyle = '#8fb1d6';
      ctx.fillRect(L, T, 14, 34);
      // A ragged wet edge where the paint stops.
      ctx.beginPath();
      ctx.moveTo(L + 14, T);
      for (let i = 1; i <= 6; i++) ctx.lineTo(L + 14 + (i % 2 ? 2 : -1), T + (i * 34) / 6);
      ctx.lineTo(L, T + 34);
      ctx.lineTo(L, T);
      ctx.closePath();
      ctx.fill();
      ctx.strokeRect(L, T, 26, 34);
      ctx.beginPath();
      ctx.moveTo(x, T + 3);
      ctx.lineTo(x, T + 31);
      ctx.stroke();
      ctx.fillStyle = '#c9a548';
      for (const kx of [x - 3, x + 3]) {
        ctx.beginPath();
        ctx.arc(kx, T + 17, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Little turned feet, and the top.
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(L + 1, y - 4, 3, 4);
      ctx.fillRect(L + 22, y - 4, 3, 4);
      ctx.fillStyle = '#8fb1d6';
      ctx.fillRect(L - 2, T - 3, 30, 4);
      ctx.strokeRect(L - 2, T - 3, 30, 4);
      // Paint can and brush.
      ctx.fillStyle = '#c9ced4';
      ctx.fillRect(x + 17, y - 9, 9, 9);
      ctx.strokeRect(x + 17, y - 9, 9, 9);
      ctx.fillStyle = '#8fb1d6';
      ctx.fillRect(x + 17.5, y - 9, 8, 2.5);
      ctx.strokeStyle = C.woodDark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 20, y - 8);
      ctx.lineTo(x + 25, y - 17);
      ctx.stroke();
      break;
    }
    case 'pot': {
      // A terracotta pot of geraniums.
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 1, 9, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 12);
      ctx.lineTo(x + 7, y - 12);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fillStyle = '#c9683f';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4f8a35';
      for (const [lx, ly] of [[-5, -15], [0, -18], [5, -15], [-2, -21], [3, -21]]) {
        blob(ctx, x + lx, y + ly, 3.6);
        ctx.fill();
      }
      ctx.fillStyle = '#e8424f';
      for (const [lx, ly] of [[-3, -20], [3, -22], [0, -16]]) {
        blob(ctx, x + lx, y + ly, 2.2);
        ctx.fill();
      }
      break;
    }
    case 'treehouse': {
      // The treehouse at the corner of the main house: an old oak, a platform, a little house, a ladder.
      ctx.beginPath();
      ctx.ellipse(x + 10, y + 2, 50, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      const leaves = (cx: number, cy: number, rr: number, col: string) => {
        ctx.beginPath();
        ctx.arc(x + cx, y + cy, rr, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.stroke();
      };
      // Canopy behind the house.
      leaves(-34, -118, 34, '#4f8f3a');
      leaves(32, -122, 34, '#4f8f3a');
      leaves(0, -150, 40, '#579a40');
      // Trunk, forking under the platform.
      ctx.fillStyle = C.woodDark;
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x - 7, y - 70);
      ctx.lineTo(x + 7, y - 70);
      ctx.lineTo(x + 10, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Platform and railing.
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(x - 40, y - 76, 80, 7);
      ctx.strokeRect(x - 40, y - 76, 80, 7);
      ctx.fillStyle = C.wood;
      for (const px of [-38, -20, 20, 36]) {
        ctx.fillRect(x + px, y - 90, 3, 14);
        ctx.strokeRect(x + px, y - 90, 3, 14);
      }
      ctx.fillRect(x - 40, y - 92, 80, 3);
      ctx.strokeRect(x - 40, y - 92, 80, 3);
      // The house: plank walls, a window, a doorway, a red roof.
      ctx.fillStyle = C.wood;
      ctx.fillRect(x - 26, y - 112, 50, 36);
      ctx.strokeRect(x - 26, y - 112, 50, 36);
      ctx.strokeStyle = 'rgba(59,42,32,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let py = y - 103; py < y - 77; py += 8) {
        ctx.moveTo(x - 25, py);
        ctx.lineTo(x + 23, py);
      }
      ctx.stroke();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.fillStyle = '#2b1a12';
      ctx.fillRect(x - 18, y - 104, 12, 11);
      ctx.strokeRect(x - 18, y - 104, 12, 11);
      ctx.fillStyle = '#9cc7d9';
      ctx.fillRect(x - 16.5, y - 102.5, 9, 8);
      ctx.fillStyle = '#2b1a12';
      ctx.beginPath();
      ctx.roundRect(x + 4, y - 100, 13, 24, [6, 6, 0, 0]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.roofRed;
      ctx.beginPath();
      ctx.moveTo(x - 33, y - 110);
      ctx.lineTo(x - 1, y - 132);
      ctx.lineTo(x + 31, y - 110);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Leaves in front, round the edges.
      leaves(-46, -96, 15, '#62a648');
      leaves(44, -102, 14, '#62a648');
      leaves(-20, -138, 14, '#62a648');
      // Ladder down the right side.
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x + 26, y - 70);
      ctx.lineTo(x + 34, y);
      ctx.moveTo(x + 38, y - 70);
      ctx.lineTo(x + 46, y);
      ctx.stroke();
      ctx.strokeStyle = C.woodLight;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = C.woodLight;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 1; i < 6; i++) {
        const ry = y - 70 + i * 11.5;
        const off = (i * 11.5 * 8) / 70;
        ctx.moveTo(x + 26 + off, ry);
        ctx.lineTo(x + 38 + off, ry);
      }
      ctx.stroke();
      break;
    }
    case 'puttingGreen': {
      // Grandpa's putting green: a patch of short grass, the cup, and a flag.
      const w = p.w ?? 60;
      ctx.beginPath();
      ctx.ellipse(x - 8, y, w / 2, w / 4, -0.08, 0, Math.PI * 2);
      ctx.fillStyle = '#a9da6e';
      ctx.fill();
      ctx.strokeStyle = '#7fb94c';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, 3.4, 1.7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#1f2a14';
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 26);
      ctx.stroke();
      const flap = Math.sin(clock * 3) * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 26);
      ctx.lineTo(x + 11, y - 22 + flap);
      ctx.lineTo(x, y - 18);
      ctx.closePath();
      ctx.fillStyle = C.barnRed;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }
    case 'doggieDoor': {
      // A flap in the bottom of Grandpa's back wall, just the right size for a chihuahua.
      ctx.fillStyle = '#3b3a3f';
      ctx.beginPath();
      ctx.roundRect(x - 7, y - 19, 14, 15, [4, 4, 1, 1]);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 13);
      ctx.lineTo(x + 5, y - 13);
      ctx.stroke();
      break;
    }
    case 'doghouse': {
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 2, 34, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.fillStyle = C.barnRed;
      ctx.fillRect(x - 26, y - 30, 52, 30);
      ctx.strokeRect(x - 26, y - 30, 52, 30);
      ctx.fillStyle = '#2b1a12';
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x - 10, y - 14);
      ctx.arc(x, y - 14, 10, Math.PI, 0);
      ctx.lineTo(x + 10, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#efe2c8';
      ctx.beginPath();
      ctx.moveTo(x - 32, y - 28);
      ctx.lineTo(x, y - 50);
      ctx.lineTo(x + 32, y - 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Water bowl.
      ctx.beginPath();
      ctx.ellipse(x + 34, y - 2, 8, 3.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#3d7fd6';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'woodpile': {
      const w = p.w ?? 120;
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 3, w / 2 + 6, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - w / 2 - 4, y - 42, 5, 42);
      ctx.fillRect(x + w / 2 - 1, y - 42, 5, 42);
      // Split log ends, stacked in rows.
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const cy = y - 6 - r * 9.5;
        const off = r % 2 ? 5 : 0;
        for (let lx = x - w / 2 + 5 + off; lx < x + w / 2 - 3; lx += 10) {
          const h = hash2(Math.round(lx), r, 3);
          ctx.beginPath();
          ctx.moveTo(lx - 5, cy + 4);
          ctx.lineTo(lx - 4 + h * 2, cy - 5);
          ctx.lineTo(lx + 5, cy - 3 + h * 2);
          ctx.lineTo(lx + 4, cy + 4);
          ctx.closePath();
          ctx.fillStyle = h > 0.5 ? '#e2b77a' : '#d9a865';
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(140,90,40,0.5)';
          ctx.beginPath();
          ctx.arc(lx, cy, 1.6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = C.ink;
        }
      }
      ctx.lineWidth = 1.6;
      ctx.fillStyle = '#8c9aa6';
      ctx.beginPath();
      ctx.moveTo(x - w / 2 - 10, y - 40);
      ctx.lineTo(x + w / 2 + 10, y - 40);
      ctx.lineTo(x + w / 2 + 6, y - 50);
      ctx.lineTo(x - w / 2 - 6, y - 50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'chopBlock': {
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 2, 20, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      // Wood chips.
      ctx.fillStyle = '#e8c690';
      for (let i = 0; i < 7; i++) ctx.fillRect(x - 24 + hash2(i, 1, 9) * 48, y - 3 + hash2(i, 2, 9) * 8, 4, 2);
      ctx.fillStyle = C.wood;
      ctx.fillRect(x - 14, y - 18, 28, 18);
      ctx.strokeRect(x - 14, y - 18, 28, 18);
      ctx.beginPath();
      ctx.ellipse(x, y - 18, 14, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e2b77a';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(140,90,40,0.6)';
      ctx.beginPath();
      ctx.ellipse(x, y - 18, 7, 2.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Axe resting in the block.
      ctx.strokeStyle = C.ink;
      ctx.save();
      ctx.translate(x + 2, y - 20);
      ctx.rotate(0.5);
      ctx.fillStyle = '#b07a44';
      ctx.fillRect(-1.8, -30, 3.6, 30);
      ctx.strokeRect(-1.8, -30, 3.6, 30);
      ctx.fillStyle = '#9aa5ad';
      ctx.beginPath();
      ctx.moveTo(-2, -2);
      ctx.lineTo(-11, 2);
      ctx.lineTo(-11, -8);
      ctx.lineTo(-2, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'festoon': {
      const w = p.w ?? 200;
      for (const px of [x, x + w]) {
        ctx.beginPath();
        ctx.ellipse(px + 3, y + 2, 7, 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = C.shadow;
        ctx.fill();
        ctx.fillStyle = C.woodGrey;
        ctx.fillRect(px - 3, y - 74, 6, 74);
        ctx.strokeRect(px - 3, y - 74, 6, 74);
      }
      ctx.strokeStyle = '#4a3b30';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y - 70);
      ctx.quadraticCurveTo(x + w / 2, y - 40, x + w, y - 70);
      ctx.stroke();
      for (const b of festoonBulbs(p)) {
        ctx.beginPath();
        ctx.arc(b.x, b.y + 2, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = b.out ? '#9a9488' : '#fff1b8';
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = C.ink;
        ctx.stroke();
      }
      break;
    }
    case 'venueSign': {
      // The old venue sign out by the road, sun-faded, a couple of bulbs still in the arch.
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 2, 48, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - 46, y - 62, 7, 62);
      ctx.fillRect(x + 39, y - 62, 7, 62);
      ctx.strokeRect(x - 46, y - 62, 7, 62);
      ctx.strokeRect(x + 39, y - 62, 7, 62);
      ctx.beginPath();
      ctx.moveTo(x - 44, y - 30);
      ctx.lineTo(x - 44, y - 54);
      ctx.quadraticCurveTo(x, y - 78, x + 44, y - 54);
      ctx.lineTo(x + 44, y - 30);
      ctx.closePath();
      ctx.fillStyle = '#efe4cc';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a8443a';
      ctx.font = '900 15px Rockwell, "Roboto Slab", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BARN 89', x, y - 47);
      ctx.fillStyle = 'rgba(59,42,32,0.7)';
      ctx.font = 'italic 700 7px Georgia, serif';
      ctx.fillText('celebrations', x, y - 36);
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const bx = x - 40 + t * 80;
        const by = y - 56 - Math.sin(t * Math.PI) * 14;
        ctx.beginPath();
        ctx.arc(bx, by, 2, 0, Math.PI * 2);
        ctx.fillStyle = i === 2 || i === 5 ? '#9a9488' : '#fff1b8';
        ctx.fill();
      }
      break;
    }
    case 'longTable': {
      // A long farm table with benches, set for breakfast.
      const w = p.w ?? 150;
      const x0 = x - w / 2;
      ctx.beginPath();
      ctx.ellipse(x + 6, y + 8, w / 2 + 14, 16, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      // Back bench.
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x0 + 6, y - 40, w - 12, 7);
      ctx.strokeRect(x0 + 6, y - 40, w - 12, 7);
      // Legs.
      ctx.fillStyle = C.woodDark;
      for (const lx of [x0 + 8, x0 + w - 14]) {
        ctx.fillRect(lx, y - 12, 6, 14);
        ctx.strokeRect(lx, y - 12, 6, 14);
      }
      // Top.
      ctx.beginPath();
      ctx.roundRect(x0, y - 34, w, 26, 3);
      ctx.fillStyle = '#b98a58';
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90,55,25,0.35)';
      ctx.lineWidth = 1;
      for (const py of [y - 25, y - 17]) {
        ctx.beginPath();
        ctx.moveTo(x0 + 2, py);
        ctx.lineTo(x0 + w - 2, py);
        ctx.stroke();
      }
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.6;
      ctx.fillStyle = C.wood;
      ctx.fillRect(x0, y - 8, w, 5);
      ctx.strokeRect(x0, y - 8, w, 5);
      // Checked runner down the middle.
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(x0 + 8, y - 25, w - 16, 9);
      ctx.fillStyle = 'rgba(200,68,58,0.75)';
      for (let i = 0; x0 + 8 + i * 6 < x0 + w - 8; i++) {
        ctx.fillRect(x0 + 8 + i * 6, i % 2 ? y - 25 : y - 20.5, 3, 4.5);
      }
      // Plates, mugs, and the empty cinnamon roll plate.
      for (let i = 0; i < 5; i++) {
        const px = x0 + 18 + i * ((w - 36) / 4);
        for (const py of [y - 29, y - 12]) {
          ctx.beginPath();
          ctx.ellipse(px, py, 6, 2.6, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.fillStyle = i % 2 ? '#3d7fd6' : '#d9434f';
        ctx.fillRect(px + 7, y - 33, 3.4, 4);
      }
      ctx.lineWidth = 1.6;
      ctx.fillStyle = '#e8c690';
      for (let i = 0; i < 4; i++) ctx.fillRect(x0 + w - 22 + i * 2, y - 22 + (i % 2), 1.2, 1.2);
      // Jar of wildflowers.
      ctx.fillStyle = 'rgba(190,225,240,0.9)';
      ctx.fillRect(x - 3, y - 30, 6, 8);
      ctx.strokeRect(x - 3, y - 30, 6, 8);
      for (const [fx, fy, fc] of [[-3, -34, '#f2c53d'], [1, -36, '#f26b8a'], [4, -33, '#ffffff']] as [number, number, string][]) {
        ctx.beginPath();
        ctx.arc(x + fx, y + fy, 2, 0, Math.PI * 2);
        ctx.fillStyle = fc;
        ctx.fill();
      }
      // A small Bible at the head of the table, ready for grace.
      ctx.save();
      ctx.translate(x0 + 14, y - 20);
      ctx.rotate(-0.12);
      ctx.fillStyle = '#f3ead2';
      ctx.fillRect(-5, -3.2, 10.5, 7);
      ctx.fillStyle = '#4a2c22';
      ctx.fillRect(-5.5, -3.8, 10, 7);
      ctx.lineWidth = 1;
      ctx.strokeRect(-5.5, -3.8, 10, 7);
      ctx.fillStyle = '#d9b54a';
      ctx.fillRect(-4.6, -3, 0.9, 5.4);
      ctx.fillStyle = '#b8382c';
      ctx.fillRect(1.5, 3.2, 1.2, 3.6);
      ctx.restore();
      ctx.lineWidth = 1.6;
      // Front bench.
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(x0 + 6, y + 6, w - 12, 7);
      ctx.strokeRect(x0 + 6, y + 6, w - 12, 7);
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x0 + 12, y + 13, 4, 6);
      ctx.fillRect(x0 + w - 16, y + 13, 4, 6);
      break;
    }
    case 'nameSign': {
      // A weathered plank with hand-painted letters, wired to the fence.
      const w = p.w ?? 80;
      const top = y - 34;
      ctx.strokeStyle = '#7a7f86';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + 6, top - 3);
      ctx.lineTo(x - w / 2 + 6, top + 2);
      ctx.moveTo(x + w / 2 - 6, top - 3);
      ctx.lineTo(x + w / 2 - 6, top + 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - w / 2, top);
      ctx.lineTo(x + w / 2, top - 2);
      ctx.lineTo(x + w / 2 + 1, top + 13);
      ctx.lineTo(x - w / 2 + 1, top + 15);
      ctx.closePath();
      ctx.fillStyle = '#c99a55';
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110,70,30,0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + 3, top + 4);
      ctx.lineTo(x + w / 2 - 4, top + 2.5);
      ctx.moveTo(x - w / 2 + 6, top + 11);
      ctx.lineTo(x + w / 2 - 8, top + 10);
      ctx.stroke();
      ctx.save();
      ctx.translate(x, top + 7);
      ctx.rotate(-0.02);
      ctx.font = '900 8px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff6e2';
      ctx.fillText(p.text ?? '', 0, 0.5);
      ctx.restore();
      break;
    }
    case 'farmStand': {
      // A plank table with a basket of eggs, a crate of tomatoes and a hand-painted sign.
      ctx.fillStyle = C.woodDark;
      for (const lx of [-20, 17]) ctx.fillRect(x + lx, y - 18, 3, 18);
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(x - 24, y - 22, 48, 5);
      ctx.strokeRect(x - 24, y - 22, 48, 5);
      // Basket of eggs.
      ctx.beginPath();
      ctx.ellipse(x - 11, y - 25, 9, 4, 0, 0, Math.PI);
      ctx.fillStyle = '#b8864f';
      ctx.fill();
      ctx.stroke();
      for (const [ex, ey] of [[-16, -26], [-12, -27.5], [-8, -26], [-11, -24.5]]) {
        ctx.beginPath();
        ctx.ellipse(x + ex, y + ey, 2.2, 2.8, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#fffaf0';
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      // Crate of tomatoes.
      ctx.lineWidth = 1.4;
      ctx.fillStyle = C.wood;
      ctx.fillRect(x + 2, y - 30, 16, 8);
      ctx.strokeRect(x + 2, y - 30, 16, 8);
      for (const tx of [5.5, 10, 14.5]) {
        ctx.beginPath();
        ctx.arc(x + tx, y - 31, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#d9433a';
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      // Sign on a stake.
      ctx.lineWidth = 1.4;
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x + 22, y - 34, 2.5, 34);
      ctx.fillStyle = '#f6efe0';
      ctx.fillRect(x + 12, y - 48, 24, 13);
      ctx.strokeRect(x + 12, y - 48, 24, 13);
      ctx.fillStyle = C.ink;
      ctx.font = 'bold 6px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SHARE', x + 24, y - 39.5);
      break;
    }
    case 'pricklyPear': {
      // Flat green paddles, a few yellow flowers and purple fruit along the tops.
      const r = p.w ?? 16;
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 2, r * 1.1, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      const pads: [number, number, number, number][] = [
        [-0.55, -0.9, 0.5, -0.35],
        [0.5, -1.0, 0.5, 0.3],
        [0, -1.5, 0.6, 0],
        [-0.3, -2.4, 0.45, -0.4],
        [0.45, -2.3, 0.42, 0.45],
      ];
      for (const [px, py, s, rot] of pads) {
        ctx.beginPath();
        ctx.ellipse(x + px * r, y + py * r, r * s * 0.75, r * s * 1.1, rot, 0, Math.PI * 2);
        ctx.fillStyle = '#6f9a4a';
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,250,220,0.85)';
        for (const [dx, dy] of [
          [-0.2, -0.3],
          [0.2, 0.1],
          [-0.1, 0.4],
        ])
          ctx.fillRect(x + px * r + dx * r * s - 0.6, y + py * r + dy * r * s - 0.6, 1.2, 1.2);
      }
      for (const [fx, fy, col] of [
        [-0.3, -3.3, '#f2c53d'],
        [0.75, -3.0, '#8e2f5e'],
        [0.15, -2.15, '#8e2f5e'],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x + fx * r, y + fy * r, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      break;
    }
    case 'antMound': {
      // A low dome of fine red dirt with a hole on top. It is busier than it looks.
      const r = p.w ?? 20;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#b5552f';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(59,42,32,0.6)';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y - 2, r * 0.6, r * 0.27, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c96a3e';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y - 3, 2.2, 1.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#3b2a20';
      ctx.fill();
      ctx.fillStyle = '#3b1d14';
      for (let i = 0; i < 9; i++) {
        const a = clock * (0.8 + (i % 3) * 0.3) + i * 2.1;
        const d = r * (0.25 + ((i * 37) % 10) / 14);
        ctx.fillRect(x + Math.cos(a) * d - 0.6, y + Math.sin(a) * d * 0.45 - 0.6, 1.2, 1.2);
      }
      break;
    }
    case 'basketball': {
      ctx.beginPath();
      ctx.ellipse(x + 1.5, y + 1, 8, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y - 7, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ee8130';
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x - 7.5, y - 7);
      ctx.lineTo(x + 7.5, y - 7);
      ctx.moveTo(x, y - 14.5);
      ctx.lineTo(x, y + 0.5);
      ctx.moveTo(x - 5.4, y - 12.2);
      ctx.quadraticCurveTo(x - 1.2, y - 7, x - 5.4, y - 1.8);
      ctx.moveTo(x + 5.4, y - 12.2);
      ctx.quadraticCurveTo(x + 1.2, y - 7, x + 5.4, y - 1.8);
      ctx.stroke();
      break;
    }
    case 'volleyNet': {
      const half = (p.w ?? 90) / 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, half + 6, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      // The net between the posts, with a taped top edge.
      ctx.fillStyle = 'rgba(255,250,240,0.35)';
      ctx.fillRect(x - half, y - 50, half * 2, 24);
      ctx.strokeStyle = 'rgba(59,42,32,0.4)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let nx = x - half + 6; nx < x + half; nx += 6) {
        ctx.moveTo(nx, y - 50);
        ctx.lineTo(nx, y - 26);
      }
      for (let ny = y - 44; ny < y - 26; ny += 6) {
        ctx.moveTo(x - half, ny);
        ctx.lineTo(x + half, ny);
      }
      ctx.stroke();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(x - half, y - 50);
      ctx.lineTo(x + half, y - 50);
      ctx.stroke();
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      for (const px of [x - half, x + half]) {
        ctx.beginPath();
        ctx.roundRect(px - 2.5, y - 55, 5, 55, 1.5);
        ctx.fillStyle = C.woodLight;
        ctx.fill();
        ctx.stroke();
      }
      // The ball, waiting in the sand.
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(x + half * 0.45, y + 9, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = C.white;
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#f2c53d';
      ctx.fillRect(x + half * 0.45 - 6, y + 3, 12, 3.6);
      ctx.fillStyle = '#4c6fa8';
      ctx.fillRect(x + half * 0.45 - 6, y + 11.2, 12, 4);
      ctx.restore();
      ctx.stroke();
      break;
    }
    case 'homePlate': {
      // Chalk batter's boxes either side of the plate, and the plate itself.
      ctx.strokeStyle = 'rgba(255,250,240,0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 30, y - 13, 18, 26);
      ctx.strokeRect(x + 12, y - 13, 18, 26);
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 7);
      ctx.lineTo(x + 8, y - 7);
      ctx.lineTo(x + 8, y + 1);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 8, y + 1);
      ctx.closePath();
      ctx.fillStyle = C.white;
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }
    case 'tackle': {
      ctx.beginPath();
      ctx.ellipse(x + 1, y + 2, 17, 4.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      // Two cane poles propped in a forked stick, tips out over the water.
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x - 6, y - 15);
      ctx.moveTo(x - 6, y - 15);
      ctx.lineTo(x - 10, y - 21);
      ctx.moveTo(x - 6, y - 15);
      ctx.lineTo(x - 2, y - 21);
      ctx.stroke();
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      for (const [tx, ty] of [[-40, -44], [-33, -50]] as const) {
        ctx.beginPath();
        ctx.moveTo(x + 14, y - 1);
        ctx.quadraticCurveTo(x - 8, y - 18, x + tx, y + ty);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.strokeStyle = '#d9b46a';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.strokeStyle = C.ink;
      // Tackle box, lid latched.
      ctx.beginPath();
      ctx.roundRect(x - 1, y - 9, 17, 9, 1.5);
      ctx.fillStyle = '#4f7d5a';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 1, y - 6);
      ctx.lineTo(x + 16, y - 6);
      ctx.moveTo(x + 5, y - 9);
      ctx.quadraticCurveTo(x + 7.5, y - 13, x + 10, y - 9);
      ctx.stroke();
      ctx.fillStyle = '#e8d6ad';
      ctx.fillRect(x + 6.4, y - 6.8, 2.2, 2.4);
      // Bait can.
      ctx.beginPath();
      ctx.roundRect(x - 16, y - 8, 7, 8, 1);
      ctx.fillStyle = '#b8382c';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ballBucket': {
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 2, 13, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      // A bat leaning on the bucket.
      ctx.save();
      ctx.translate(x + 9, y);
      ctx.rotate(-1.25);
      ctx.beginPath();
      ctx.moveTo(-2, -1.2);
      ctx.lineTo(14, -1.6);
      ctx.quadraticCurveTo(26, -3.4, 31, -2.8);
      ctx.quadraticCurveTo(33.4, 0, 31, 2.8);
      ctx.quadraticCurveTo(26, 3.4, 14, 1.6);
      ctx.lineTo(-2, 1.2);
      ctx.closePath();
      ctx.fillStyle = '#d9a866';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 16);
      ctx.lineTo(x + 9, y - 16);
      ctx.lineTo(x + 7, y);
      ctx.lineTo(x - 7, y);
      ctx.closePath();
      ctx.fillStyle = '#aeb7bf';
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 1.1;
      for (const [bx, by] of [[-4.5, -17], [0.5, -19.5], [5, -17]] as const) {
        ctx.beginPath();
        ctx.arc(x + bx, y + by, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = C.white;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'cones': {
      // Two cones for a goal line, and the football between them.
      const gap = p.w ?? 60;
      for (const cx of [x - gap / 2, x + gap / 2]) {
        ctx.beginPath();
        ctx.ellipse(cx + 1, y + 1, 8, 2.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = C.shadow;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 6.5, y);
        ctx.lineTo(cx - 2, y - 15);
        ctx.lineTo(cx + 2, y - 15);
        ctx.lineTo(cx + 6.5, y);
        ctx.closePath();
        ctx.fillStyle = '#f08a24';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = C.white;
        ctx.fillRect(cx - 3.6, y - 9.4, 7.2, 2.8);
      }
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 5, 9, 2.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = C.shadow;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 9, y);
      ctx.quadraticCurveTo(x, y - 9.5, x + 9, y);
      ctx.quadraticCurveTo(x, y + 9.5, x - 9, y);
      ctx.closePath();
      ctx.fillStyle = '#8a4f2b';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 1.2);
      ctx.lineTo(x + 3, y - 1.2);
      for (const lx of [-2, 0, 2]) {
        ctx.moveTo(x + lx, y - 2.8);
        ctx.lineTo(x + lx, y + 0.4);
      }
      ctx.stroke();
      break;
    }
    case 'bench': {
      const w = p.w ?? 40;
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(x - w / 2 + 3, y - 8, 3, 8);
      ctx.fillRect(x + w / 2 - 6, y - 8, 3, 8);
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(x - w / 2, y - 12, w, 5);
      ctx.strokeRect(x - w / 2, y - 12, w, 5);
      ctx.fillRect(x - w / 2, y - 22, w, 4);
      ctx.strokeRect(x - w / 2, y - 22, w, 4);
      break;
    }
  }
  ctx.restore();
}

/** Bulb positions along a festoon string (some long since burned out). */
export function festoonBulbs(p: PropDef): { x: number; y: number; out: boolean }[] {
  const w = p.w ?? 200;
  const n = Math.max(4, Math.round(w / 22));
  const out: { x: number; y: number; out: boolean }[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = p.x + t * w;
    // Quadratic sag matching the drawn wire.
    const y = p.y - 70 + 2 * t * (1 - t) * 30;
    out.push({ x, y, out: hash2(i, Math.round(p.y), 89) < 0.22 });
  }
  return out;
}

/** Things drawn flat on the ground in the dynamic layer (no height). */
export function propIsFlat(p: PropDef): boolean {
  return p.kind === 'flowers' || p.kind === 'napHay' || p.kind === 'puttingGreen' || p.kind === 'antMound' || p.kind === 'homePlate';
}

/* ------------------------------------------------------------------------------------------ */
/* Collectibles                                                                                 */
/* ------------------------------------------------------------------------------------------ */

export function drawHorseshoe(ctx: Ctx, x: number, y: number, clock: number): void {
  const bob = Math.sin(clock * 3) * 3;
  const spin = Math.cos(clock * 2.2);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.translate(x, y - 18 + bob);
  // Glow.
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
  g.addColorStop(0, 'rgba(255,230,120,0.65)');
  g.addColorStop(1, 'rgba(255,230,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-22, -22, 44, 44);
  ctx.scale(Math.max(0.25, Math.abs(spin)), 1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.arc(0, 0, 8, Math.PI * 0.8, Math.PI * 2.2);
  ctx.stroke();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 4.8;
  ctx.stroke();
  ctx.strokeStyle = '#fff3b0';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 8, Math.PI * 1.1, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
  if (Math.sin(clock * 5) > 0.8) star(ctx, x + 7, y - 26 + bob, 3, '#fffbe0');
}

export function drawTreatBag(ctx: Ctx, x: number, y: number, clock: number): void {
  const bob = Math.sin(clock * 2.5) * 1.5;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, 11, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.translate(x, y + bob * 0.3);
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.quadraticCurveTo(-13, -14, -6, -20);
  ctx.lineTo(6, -20);
  ctx.quadraticCurveTo(13, -14, 10, 0);
  ctx.closePath();
  ctx.fillStyle = '#d8b47a';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7, -20);
  ctx.lineTo(-9, -25);
  ctx.lineTo(9, -25);
  ctx.lineTo(7, -20);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#e04646';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7, -20);
  ctx.lineTo(7, -20);
  ctx.stroke();
  drawFishTreat(ctx, 0, -9, 1);
  ctx.restore();
  heartPath(ctx, x + 12, y - 28 + bob, 3.2);
  ctx.fillStyle = `rgba(239,93,132,${0.5 + 0.5 * Math.sin(clock * 4)})`;
  ctx.fill();
}

/** A little fish-shaped cookie: the treat. */
export function drawFishTreat(ctx: Ctx, x: number, y: number, s: number, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.quadraticCurveTo(0, -5.5, 5.5, 0);
  ctx.quadraticCurveTo(0, 5.5, -6, 0);
  ctx.moveTo(-5, 0);
  ctx.lineTo(-9.5, -4);
  ctx.lineTo(-9.5, 4);
  ctx.closePath();
  ctx.fillStyle = '#e8963f';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  blob(ctx, 2.5, -1, 0.9);
  ctx.fillStyle = C.ink;
  ctx.fill();
  ctx.restore();
}

/** A field pumpkin sitting on the ground at (x, y); s scales it (1 is about 16 units wide). */
export function drawPumpkin(ctx: Ctx, x: number, y: number, s = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 1, 9, 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  // Three lobes, outer ones first.
  for (const [lx, rx, col] of [[-4, 5, '#d9741f'], [4, 5, '#d9741f'], [0, 5.5, '#ec8a2a']] as const) {
    ctx.beginPath();
    ctx.ellipse(lx, -6, rx, 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.stroke();
  }
  // Stem and a curl of vine.
  ctx.fillStyle = '#6b5a2a';
  ctx.beginPath();
  ctx.moveTo(-1.2, -12);
  ctx.lineTo(-0.6, -16);
  ctx.lineTo(1.8, -15.4);
  ctx.lineTo(1.2, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#4f8a3a';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1.5, -14);
  ctx.quadraticCurveTo(5, -16.5, 5.5, -13.5);
  ctx.stroke();
  ctx.restore();
}

/** A small flag on a pole leaning out from a porch post, stirring in the breeze. */
export function drawPorchFlag(ctx: Ctx, x: number, y: number, clock: number, s = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = C.ink;
  // Bracket on the post and the pole, angled out toward the yard.
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(20, -40);
  ctx.stroke();
  ctx.fillStyle = '#e8c76a';
  ctx.beginPath();
  ctx.arc(20.5, -40.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
  // The flag hangs from the upper part of the pole and ripples a little toward the fly end.
  const h = 13;
  const pt = (u: number, v: number): [number, number] => {
    const ripple = Math.sin(clock * 3 + u * 5) * 1.3 * u;
    return [8 + u * 11 + ripple * 0.3, -26.8 - u * 12.1 + v * h + ripple];
  };
  const quad = (u0: number, u1: number, v0: number, v1: number, col: string) => {
    const a = pt(u0, v0);
    const b = pt(u1, v0);
    const c = pt(u1, v1);
    const d = pt(u0, v1);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.lineTo(d[0], d[1]);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };
  const STEPS = 6;
  for (let i = 0; i < STEPS; i++) {
    const u0 = i / STEPS;
    const u1 = (i + 1) / STEPS;
    for (let r = 0; r < 7; r++) quad(u0, u1, r / 7, (r + 1) / 7, r % 2 ? '#fff8e9' : '#c8382e');
  }
  // Blue canton by the pole, with a few white dots for stars.
  for (let i = 0; i < 3; i++) quad(i / STEPS, (i + 1) / STEPS, 0, 4 / 7, '#2f4f8f');
  ctx.fillStyle = '#fff8e9';
  for (const [u, v] of [[0.1, 0.15], [0.3, 0.15], [0.2, 0.32], [0.1, 0.48], [0.3, 0.48]]) {
    const [px, py] = pt(u, v);
    ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
  }
  // Outline.
  ctx.beginPath();
  const corners: [number, number][] = [];
  for (let i = 0; i <= STEPS; i++) corners.push(pt(i / STEPS, 0));
  for (let i = STEPS; i >= 0; i--) corners.push(pt(i / STEPS, 1));
  corners.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
  ctx.restore();
}
