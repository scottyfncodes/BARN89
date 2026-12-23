import type { SeasonName } from '../content/seasons';
import { hash2 } from '../core/math';
import type { FenceStyle, PropDef } from '../world/mapTypes';
import { blobPoints } from '../world/organic';
import { heartPath, star } from './characters';
import { leafMass, oldTrunk, type Sprite } from './foliage';
import type { Cover } from './occlusion';
import { formLight, leafDab, makeCanvas, ramp } from './paint';
import { C } from './palette';
import { traceOutline } from './terrain';
import { drawPickup } from './vehicles';

type Ctx = CanvasRenderingContext2D;

function blob(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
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
    // Sun along the top edge of the rail.
    ctx.strokeStyle = 'rgba(255,244,214,0.5)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(f.ax, f.ay - hy - 0.9);
    ctx.lineTo(f.bx, f.by - hy - 0.9);
    ctx.stroke();
  }
  const post = (x: number, y: number) => {
    ctx.fillStyle = railDark;
    ctx.fillRect(x - 3.2, y - H - 3, 6.4, H + 3);
    ctx.fillStyle = rail;
    ctx.fillRect(x - 2, y - H - 2, 3, H + 1);
    ctx.fillStyle = 'rgba(255,248,226,0.6)';
    ctx.fillRect(x - 3.2, y - H - 3, 6.4, 1.8);
    // The foot of the post, sunk in shade.
    ctx.fillStyle = 'rgba(40,30,46,0.3)';
    ctx.fillRect(x - 3.2, y - 4, 6.4, 4);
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

/** Straw: short strokes in a few golds, laid along `lean`. */
function straw(ctx: Ctx, x: number, y: number, w: number, h: number, lean: number, seed: number, n: number): void {
  const gold = ['#fff0b4', '#f0d27c', '#8f6424', '#d8ae4e'];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineWidth = 0.9;
  for (let i = 0; i < n; i++) {
    const sx = x + hash2(i, 1, seed) * w;
    const sy = y + hash2(i, 2, seed) * h;
    const a = lean + (hash2(i, 3, seed) - 0.5) * 0.9;
    const len = 3 + hash2(i, 4, seed) * 6;
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = gold[i % 4];
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/** The dark where a thing meets the ground. */
function contact(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
}

/** A round thing turning away from the light toward its right side. */
function shadeRight(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(255,244,206,0.12)');
  g.addColorStop(0.25, 'rgba(255,244,206,0.3)');
  g.addColorStop(0.5, 'rgba(50,30,56,0)');
  g.addColorStop(1, 'rgba(50,30,56,0.46)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Props with a moving part, or that must read as a hole in the wall behind them: painted live. */
const LIVE = new Set<PropDef['kind']>(['clothesline', 'trough', 'mouseHole', 'puttingGreen', 'doggieDoor']);
const ROUND = new Set<PropDef['kind']>(['roundBale', 'barrel', 'rock', 'trampoline', 'pricklyPear', 'flowers']);
/** How tall the taller props stand, for the light to fall across the whole of them. */
const TALL: Partial<Record<PropDef['kind'], number>> = { treehouse: 190, festoon: 78, venueSign: 72, well: 64, scarecrow: 58, tackle: 60, basketball: 90, volleyNet: 60, fingerpost: 66 };

/** The part of a standing prop that can hide someone, or null for the ones you see straight through. */
export function propCover(p: PropDef): Cover | null {
  if (p.kind === 'festoon' || p.kind === 'volleyNet' || p.kind === 'clothesline') return null;
  const tall = TALL[p.kind] ?? Math.max(24, (p.w ?? 34) * 0.7);
  const half = p.kind === 'treehouse' ? 68 : ROUND.has(p.kind) ? (p.w ?? 34) : (p.w ?? 34) / 2;
  return { x0: p.x - half, x1: p.x + half, y0: p.y - tall, foot: p.y };
}

/** Everything set down around the place that keeps still: painted once, given form by the light, stamped after that. */
export class PropSprites {
  private sprites = new Map<PropDef, Sprite>();
  private caps = new Map<PropDef, HTMLCanvasElement>();
  private winter = false;
  constructor(private scale: number) {}

  setScale(s: number): void {
    if (Math.abs(s - this.scale) > 0.01) {
      this.scale = s;
      this.clear();
    }
  }

  /** The flower beds go dormant for the winter. */
  setSeason(s: SeasonName): void {
    if (this.winter === (s === 'winter')) return;
    this.winter = s === 'winter';
    this.clear();
  }

  /** Forget them all, to be painted again when next seen. */
  clear(): void {
    for (const c of [...this.caps.values(), ...[...this.sprites.values()].map((q) => q.canvas)]) c.width = c.height = 1;
    this.sprites.clear();
    this.caps.clear();
  }

  /** The painted prop, or null for one that has to be drawn live. */
  get(p: PropDef): Sprite | null {
    if (LIVE.has(p.kind)) return null;
    let s = this.sprites.get(p);
    if (!s) {
      const span = p.w ?? 60;
      const side = ROUND.has(p.kind) ? span + 12 : span / 2 + 46;
      const left = p.kind === 'festoon' ? 16 : side;
      const right = p.kind === 'festoon' ? span + 20 : side + 14;
      const up = (TALL[p.kind] ?? Math.max(60, (p.w ?? 0) * 0.7)) + 14;
      const down = Math.max(26, (p.h ?? 0) / 2 + 12, p.kind === 'pickup' || p.kind === 'flowers' ? span * 0.8 : 0);
      const k = this.scale;
      const { c, ctx } = makeCanvas((left + right) * k, (up + down) * k);
      ctx.scale(k, k);
      ctx.translate(left - p.x, up - p.y);
      if (p.kind === 'flowers' && this.winter) dormantBed(ctx, p.x, p.y, p.w ?? 30);
      else drawProp(ctx, p, 0);
      const tall = TALL[p.kind] ?? Math.max(24, (p.w ?? 34) * 0.7);
      // Round things are measured by their radius, the rest by their width.
      const half = ROUND.has(p.kind) ? span : span / 2;
      if (p.kind !== 'flowers' && p.kind !== 'festoon') formLight(ctx, p.x - half - 4, p.y - tall, half * 2 + 8, tall + 6, 0.8);
      s = { canvas: c, ax: left, ay: up, w: c.width / k, h: c.height / k, scale: k };
      this.sprites.set(p, s);
    }
    return s;
  }

  draw(ctx: Ctx, p: PropDef, clock: number, snow = 0, alpha = 1): void {
    const s = this.get(p);
    if (!s) return drawProp(ctx, p, clock);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(s.canvas, p.x - s.ax, p.y - s.ay, s.w, s.h);
    if (snow >= 0.35) {
      ctx.globalAlpha = alpha * Math.min(1, snow);
      ctx.drawImage(this.cap(p, s), p.x - s.ax, p.y - s.ay, s.w, s.h);
    }
    ctx.restore();
  }

  /** Snow lying along everything that faces up: the prop's own shape, less the same shape let down a little. */
  private cap(p: PropDef, s: Sprite): HTMLCanvasElement {
    let c = this.caps.get(p);
    if (!c) {
      const made = makeCanvas(s.canvas.width, s.canvas.height);
      c = made.c;
      const { ctx } = made;
      if (p.kind === 'flowers') {
        // Snow drifted over the bed, with the stones and the taller stems still showing.
        const r = p.w ?? 30;
        ctx.scale(s.scale, s.scale);
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4;
          const d = i ? r * 0.44 : 0;
          ctx.fillStyle = i % 2 ? 'rgba(222,232,248,0.72)' : 'rgba(248,250,255,0.72)';
          ctx.beginPath();
          ctx.ellipse(s.ax + Math.cos(a) * d, s.ay + 1 + Math.sin(a) * d * 0.55, r * 0.46, r * 0.26, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        this.caps.set(p, c);
        return c;
      }
      ctx.drawImage(s.canvas, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#f6f9ff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'destination-out';
      // What it takes away is the hard shape, not the soft shade round its foot.
      const deep = (p.kind === 'treehouse' ? 13 : 3.2) * s.scale;
      for (const dy of [deep * 0.7, deep]) ctx.drawImage(s.canvas, 0, dy);
      ctx.fillRect(0, (s.ay - 6) * s.scale, c.width, c.height);
      this.caps.set(p, c);
    }
    return c;
  }
}

/** A bed of creek stones and turned earth: where the plants go. */
function flowerBed(ctx: Ctx, x: number, y: number, r: number): void {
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
}

/** Where each plant stands in a bed, back to front. */
function plantsIn(x: number, y: number, r: number): { x: number; y: number; i: number }[] {
  return Array.from({ length: Math.round(r / 1.5) }, (_, i) => {
    const a = hash2(i, Math.round(x), 3) * Math.PI * 2;
    const d = Math.sqrt(hash2(i, Math.round(y), 4)) * r * 0.86;
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.56, i };
  }).sort((q, w) => q.y - w.y);
}

/** A flower bed put to bed for the winter: mulched with straw, cut back, a few seed heads left for the birds. */
function dormantBed(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  flowerBed(ctx, x, y, r);
  const mulch = ['#d9bd7c', '#b8955a', '#8c6a42', '#ead6a0'];
  ctx.lineWidth = 1.1;
  for (let i = 0; i < r * 3.4; i++) {
    const a = hash2(i, 1, 91) * Math.PI * 2;
    const d = Math.sqrt(hash2(i, 2, 91)) * r * 0.88;
    const mx = x + Math.cos(a) * d;
    const my = y + Math.sin(a) * d * 0.58;
    const lie = hash2(i, 3, 91) * Math.PI;
    ctx.strokeStyle = mulch[i % 4];
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(lie) * 5, my + Math.sin(lie) * 2.4);
    ctx.stroke();
  }
  for (const f of plantsIn(x, y, r)) {
    if (f.i % 2) continue;
    if (f.i % 6 === 4) {
      // Low rosettes that stay green under the straw.
      for (let j = 0; j < 7; j++) {
        ctx.beginPath();
        leafDab(ctx, f.x + Math.cos(j * 0.9) * 2.6, f.y - 1 + Math.sin(j * 0.9) * 1.4, 2.1, j * 0.9);
        ctx.fillStyle = j % 2 ? '#6f8058' : '#8c9a6c';
        ctx.fill();
      }
      continue;
    }
    const tall = f.i % 3 === 0;
    for (let j = 0; j < 3; j++) {
      const h = tall ? 9 + hash2(f.i, j, 92) * 5 : 3 + hash2(f.i, j, 92) * 3;
      const bx = f.x + (j - 1) * 1.9;
      const tx = bx + (hash2(f.i, j, 93) - 0.5) * 5;
      ctx.strokeStyle = j % 2 ? '#8a6a45' : '#6b4d33';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, f.y);
      ctx.lineTo(tx, f.y - h);
      ctx.stroke();
      if (!tall || j === 1) continue;
      blob(ctx, tx, f.y - h, 1.7);
      ctx.fillStyle = '#54382a';
      ctx.fill();
      blob(ctx, tx - 0.5, f.y - h - 0.6, 0.7);
      ctx.fillStyle = '#a07a50';
      ctx.fill();
    }
  }
  ctx.restore();
}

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
      const seed = Math.round(x + y);
      const top = y - r * 1.5;
      contact(ctx, x + 3, y + 1, r * 1.08, r * 0.45);
      ctx.beginPath();
      ctx.moveTo(x - r, top);
      ctx.lineTo(x - r, y - 3);
      ctx.quadraticCurveTo(x, y + r * 0.42, x + r, y - 3);
      ctx.lineTo(x + r, top);
      ctx.closePath();
      ctx.fillStyle = '#c99b3c';
      ctx.fill();
      ctx.save();
      ctx.clip();
      straw(ctx, x - r, top, r * 2, r * 1.7, 0, seed, r * 5);
      // Rounded away on the right, and bound with twine.
      shadeRight(ctx, x - r, top, r * 2, r * 1.8);
      ctx.strokeStyle = 'rgba(92,60,20,0.55)';
      ctx.lineWidth = 1.1;
      for (const f of [0.4, 0.9]) {
        ctx.beginPath();
        ctx.moveTo(x - r, top + r * f);
        ctx.quadraticCurveTo(x, top + r * (f + 0.4), x + r, top + r * f);
        ctx.stroke();
      }
      ctx.restore();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, top, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ecca6c';
      ctx.fill();
      ctx.stroke();
      // Rolled up like a rug.
      for (let i = 0; i < 5; i++) {
        const k = 0.86 - i * 0.18;
        ctx.beginPath();
        ctx.ellipse(x, top, r * k, r * 0.42 * k, 0, 0.3 + i, 5.7 + i);
        ctx.strokeStyle = i % 2 ? 'rgba(255,240,180,0.8)' : 'rgba(146,100,34,0.6)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      break;
    }
    case 'squareBale': {
      const w = p.w ?? 56;
      const h = p.h ?? 30;
      const seed = Math.round(x + y);
      const top = y - h / 2 - 14;
      contact(ctx, x + 3, y + h / 2, w * 0.54, 5);
      ctx.fillStyle = '#e2bd5c';
      ctx.fillRect(x - w / 2, top, w, h);
      straw(ctx, x - w / 2, top, w, h, 0, seed, w * 1.8);
      ctx.fillStyle = '#b98a34';
      ctx.fillRect(x - w / 2, y + h / 2 - 14, w, 14);
      straw(ctx, x - w / 2, y + h / 2 - 14, w, 14, -0.5, seed + 9, w * 0.9);
      ctx.fillStyle = 'rgba(56,36,40,0.2)';
      ctx.fillRect(x - w / 2, y + h / 2 - 14, w, 14);
      ctx.strokeStyle = 'rgba(92,60,20,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const k of [-1, 1]) {
        ctx.moveTo(x + (k * w) / 5, top);
        ctx.lineTo(x + (k * w) / 5, y + h / 2);
      }
      ctx.stroke();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x - w / 2, top, w, h + 14);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y + h / 2 - 14);
      ctx.lineTo(x + w / 2, y + h / 2 - 14);
      ctx.stroke();
      break;
    }
    case 'barrel': {
      const r = p.w ?? 14;
      const red = p.y < 2100;
      contact(ctx, x + 2, y + 1, r * 1.1, r * 0.45);
      const side = () => {
        ctx.beginPath();
        ctx.moveTo(x - r * 0.9, y - r * 2);
        ctx.quadraticCurveTo(x - r * 1.14, y - r, x - r * 0.88, y - 2);
        ctx.quadraticCurveTo(x, y + r * 0.42, x + r * 0.88, y - 2);
        ctx.quadraticCurveTo(x + r * 1.14, y - r, x + r * 0.9, y - r * 2);
        ctx.closePath();
      };
      side();
      ctx.fillStyle = red ? '#cf4a40' : C.wood;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(40,20,20,0.34)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * r * 0.36, y - r * 2);
        ctx.quadraticCurveTo(x + i * r * 0.46, y - r, x + i * r * 0.35, y + 4);
        ctx.stroke();
      }
      shadeRight(ctx, x - r * 1.1, y - r * 2, r * 2.2, r * 2.4);
      for (const f of [1.5, 0.62]) {
        for (const [col, lw] of [['#4b4550', 3.8], ['#c2c4cc', 1.6]] as const) {
          ctx.beginPath();
          ctx.moveTo(x - r * 1.2, y - r * f);
          ctx.quadraticCurveTo(x, y - r * (f - 0.42), x + r * 1.2, y - r * f);
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.6;
      side();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y - r * 2, r * 0.9, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fillStyle = red ? '#e67a6c' : C.woodLight;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y - r * 2, r * 0.68, r * 0.24, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(60,30,24,0.45)';
      ctx.lineWidth = 1;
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
      flowerBed(ctx, x, y, r);
      // Planted thick: mounds of leaves, back to front, then the blooms standing over them.
      const green = ramp(['#274621', '#3f6d2c', '#649638', '#9cc255']);
      for (const f of plantsIn(x, y, r)) {
        for (let j = 0; j < 7; j++) {
          ctx.beginPath();
          leafDab(ctx, f.x + (hash2(f.i, j, 21) - 0.5) * 9, f.y - 1 - j * 0.9, 2.6, hash2(f.i, j, 22) * 6.3);
          ctx.fillStyle = green(0.12 + j * 0.12);
          ctx.fill();
        }
        if (f.i % 4 === 3) continue;
        const col = ['#f2668f', '#ffd34d', '#fffaf0', '#a980e6', '#ff8f4a'][f.i % 5];
        for (const [bx, by, br] of [[-2.6, -8.4, 2.5], [2.2, -10.4, 2.8]] as const) {
          for (let j = 0; j < 5; j++) {
            const a = (j / 5) * Math.PI * 2 + f.i;
            blob(ctx, f.x + bx + Math.cos(a) * br * 0.66, f.y + by + Math.sin(a) * br * 0.56, br * 0.62);
            ctx.fillStyle = col;
            ctx.fill();
          }
          blob(ctx, f.x + bx, f.y + by, br * 0.4);
          ctx.fillStyle = f.i % 5 === 1 ? '#a5672a' : '#f3b73c';
          ctx.fill();
        }
      }
      break;
    }
    case 'rock': {
      const r = p.w ?? 20;
      const j = (i: number) => (hash2(Math.round(x), i, 7) - 0.5) * r * 0.22;
      contact(ctx, x + 2, y + 1, r * 1.08, r * 0.36);
      const pts: [number, number][] = [
        [-r, -r * 0.12],
        [-r * 0.9 + j(1), -r * 0.66 + j(2)],
        [-r * 0.38 + j(3), -r * 1.08 + j(4)],
        [r * 0.28 + j(5), -r * 1.04 + j(6)],
        [r * 0.84 + j(7), -r * 0.6 + j(8)],
        [r, -r * 0.08],
        [r * 0.6, r * 0.14],
        [-r * 0.6, r * 0.16],
      ];
      const face = (ids: number[], extra: [number, number][], col: string) => {
        ctx.beginPath();
        for (const i of ids) ctx.lineTo(x + pts[i][0], y + pts[i][1]);
        for (const [ex, ey] of extra) ctx.lineTo(x + ex, y + ey);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
      };
      const heart: [number, number] = [r * 0.1 + j(9), -r * 0.52 + j(10)];
      face([0, 1, 2, 3, 4, 5, 6, 7], [], '#8f8a84');
      face([1, 2, 3], [heart], '#d8d1c0');
      face([0, 1], [heart, [-r * 0.3, r * 0.1]], '#b6afa2');
      face([3, 4], [heart], '#a8a29a');
      face([4, 5, 6], [heart], '#6f6a70');
      // Lichen on the lit side.
      ctx.fillStyle = 'rgba(168,178,96,0.55)';
      for (let i = 0; i < 6; i++) {
        blob(ctx, x - r * 0.5 + hash2(i, 3, Math.round(y)) * r * 0.6, y - r * 0.86 + hash2(i, 4, Math.round(y)) * r * 0.4, r * (0.04 + hash2(i, 5, Math.round(y)) * 0.06));
        ctx.fill();
      }
      ctx.beginPath();
      for (const [px, py] of pts) ctx.lineTo(x + px, y + py);
      ctx.closePath();
      ctx.stroke();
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
      const leaves = (seed: number, ...lobes: [number, number, number][]) => leafMass(ctx, lobes.map(([lx, ly, r]) => ({ x: x + lx, y: y + ly, r })), seed);
      // Canopy behind the house.
      leaves(41, [-16, -162, 24], [18, -164, 23], [0, -148, 27], [-42, -138, 21], [42, -140, 21], [-50, -114, 20], [48, -116, 20], [-26, -124, 23], [26, -126, 23]);
      // Trunk, forking under the platform.
      ctx.save();
      ctx.translate(x, y);
      oldTrunk(ctx, 76, 13, 89);
      ctx.restore();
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
      leaves(42, [-50, -98, 13], [-39, -90, 9]);
      leaves(43, [45, -104, 12], [38, -95, 8]);
      leaves(44, [-24, -140, 11], [-11, -145, 9]);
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
      ctx.font = '900 15px "Rokkitt", Rockwell, Georgia, serif';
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
