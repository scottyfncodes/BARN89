/**
 * Brushes shared by everything that is painted once and stamped after that: colour ramps, leaf
 * dabs, seamless ground grain, and the pass that gives a flat cut-out its form (lit from the
 * upper left, like the rest of the place).
 */
import { hash2 } from '../core/math';

type Ctx = CanvasRenderingContext2D;

const toRgb = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

export function mix(a: string, b: string, t: number): string {
  const A = toRgb(a);
  const B = toRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`;
}

/** A ramp of paint from shade to light, picked by value 0..1. */
export function ramp(stops: readonly string[], steps = 24): (v: number) => string {
  const lut: string[] = [];
  for (let i = 0; i < steps; i++) {
    const f = (i / (steps - 1)) * (stops.length - 1);
    const j = Math.min(stops.length - 2, Math.floor(f));
    lut.push(mix(stops[j], stops[j + 1], f - j));
  }
  return (v) => lut[Math.max(0, Math.min(steps - 1, Math.round(v * (steps - 1))))];
}

export function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; ctx: Ctx } {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return { c, ctx: c.getContext('2d')! };
}

/** A clump of three leaves, one brush mark. Adds to the current path. */
export function leafDab(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  for (let i = 0; i < 3; i++) {
    const a = turn + (i - 1) * 0.95;
    const cx = x + Math.cos(a) * r * 0.55;
    const cy = y + Math.sin(a) * r * 0.55;
    ctx.moveTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
    ctx.ellipse(cx, cy, r * 0.72, r * 0.44, a, 0, Math.PI * 2);
  }
}

/**
 * Light falling across whatever is already on the canvas: warm on the upper left, cool and dark
 * toward the lower right. Only touches painted pixels. Units are the context's own.
 */
export function formLight(ctx: Ctx, x: number, y: number, w: number, h: number, k = 1): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(x + w * 0.12, y, x + w * 0.78, y + h);
  g.addColorStop(0, `rgba(255,240,200,${0.34 * k})`);
  g.addColorStop(0.42, 'rgba(255,240,200,0)');
  g.addColorStop(0.55, 'rgba(38,28,52,0)');
  g.addColorStop(1, `rgba(38,28,52,${0.34 * k})`);
  ctx.fillStyle = g;
  // Past the box on every side, so the light never stops at an edge.
  ctx.fillRect(x - w, y - h, w * 3, h * 3);
  ctx.restore();
}

/** A tile of brush marks that repeats without a seam, for stamping over flat ground. */
export type Grain = 'grass' | 'earth' | 'sand';
const GRAIN_SIZE = 384;
const grains = new Map<string, HTMLCanvasElement>();

export function grain(kind: Grain, light: string, dark: string, scale: number): { c: HTMLCanvasElement; size: number } {
  const key = `${kind}|${light}|${dark}|${scale}`;
  let c = grains.get(key);
  if (!c) {
    const made = makeCanvas(GRAIN_SIZE * scale, GRAIN_SIZE * scale);
    c = made.c;
    made.ctx.scale(scale, scale);
    paintGrain(made.ctx, kind, light, dark);
    grains.set(key, c);
  }
  return { c, size: GRAIN_SIZE };
}

function paintGrain(ctx: Ctx, kind: Grain, light: string, dark: string): void {
  const S = GRAIN_SIZE;
  const seed = kind === 'grass' ? 300 : kind === 'earth' ? 320 : 340;
  /** Draw a mark, and again wherever it spills over an edge, so the tile meets itself. */
  const wrap = (x: number, y: number, r: number, mark: (x: number, y: number) => void) => {
    for (const ox of x < r ? [0, S] : x > S - r ? [0, -S] : [0]) for (const oy of y < r ? [0, S] : y > S - r ? [0, -S] : [0]) mark(x + ox, y + oy);
  };
  // Broad, barely-there washes first.
  const washes = kind === 'grass' ? 46 : 34;
  for (let i = 0; i < washes; i++) {
    const r = 18 + hash2(i, 1, seed) * 40;
    ctx.fillStyle = i % 2 ? light : dark;
    ctx.globalAlpha = 0.045 + hash2(i, 5, seed) * 0.05;
    wrap(hash2(i, 2, seed) * S, hash2(i, 3, seed) * S, r * 1.5, (x, y) => {
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.35, r * 0.62, (hash2(i, 4, seed) - 0.5) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (kind === 'grass') {
    // Short strokes, combed in loose drifts: the nap of the grass.
    ctx.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      const x = hash2(i, 11, seed) * S;
      const y = hash2(i, 12, seed) * S;
      const lean = Math.sin(((x + y * 0.6) / S) * Math.PI * 4) * 1.6 + (hash2(i, 13, seed) - 0.5) * 2.4;
      const h = 2.6 + hash2(i, 14, seed) * 3.6;
      ctx.strokeStyle = hash2(i, 15, seed) > 0.46 ? light : dark;
      ctx.globalAlpha = 0.14 + hash2(i, 16, seed) * 0.24;
      ctx.lineWidth = 0.9 + hash2(i, 17, seed) * 0.8;
      wrap(x, y, 8, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + lean * 0.3, py - h * 0.6, px + lean, py - h);
        ctx.stroke();
      });
    }
  } else {
    // Grit and small stones, each sitting in its own speck of shade.
    const n = kind === 'earth' ? 620 : 460;
    for (let i = 0; i < n; i++) {
      const r = 0.5 + hash2(i, 21, seed) ** 3 * (kind === 'earth' ? 2 : 1.1);
      const lit = hash2(i, 24, seed) > 0.5;
      wrap(hash2(i, 22, seed) * S, hash2(i, 23, seed) * S, 5, (x, y) => {
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(x + 0.6, y + 0.6, r * 1.25, r * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.34;
        ctx.fillStyle = lit ? light : dark;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.1, r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  ctx.globalAlpha = 1;
}
