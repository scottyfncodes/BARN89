import type { Light } from '../content/sky';
import type { SeasonName } from '../content/seasons';
import { hash2, Rng } from '../core/math';
import { paintTreeAt } from './foliage';
import { grain, makeCanvas, mix, ramp, type Grain } from './paint';
import { C } from './palette';

/**
 * The country round Barn 89 seen from the ground: Big Country sky, the low blue line of the
 * Callahan Divide, cedar and oak, and grass. Painted once per scene; side-on games and the title
 * screen all stand in front of the same landscape.
 */

type Ctx = CanvasRenderingContext2D;

export interface SkyLook {
  top: string;
  mid: string;
  low: string;
  /** Sunlit and shaded sides of a cloud. */
  cloudLit: string;
  cloudShade: string;
  /** The far hills, nearest the sky and nearest the ground. */
  hill: string;
  haze: string;
  /** 0 by day, 1 at night: stars out. */
  stars: number;
}

const DAY: SkyLook = { top: '#4f9ccb', mid: '#93cbe2', low: '#f3ecd0', cloudLit: '#fffdf4', cloudShade: '#a9c3d8', hill: '#7fa0b4', haze: '#c5d6c4', stars: 0 };
const GOLD: SkyLook = { top: '#6f8fb8', mid: '#f0b988', low: '#ffe0a0', cloudLit: '#ffe9bd', cloudShade: '#c88a8c', hill: '#97799a', haze: '#e6b98c', stars: 0 };
const NIGHT: SkyLook = { top: '#141b44', mid: '#2c3a72', low: '#6a6f9c', cloudLit: '#6d7bb0', cloudShade: '#333f74', hill: '#2f3963', haze: '#4a5583', stars: 1 };

/** The sky for the light there is: day, running to gold when the sun is low, running to night. */
export function skyFor(light?: Pick<Light, 'warm' | 'dark'>): SkyLook {
  const gold = Math.min(1, (light?.warm ?? 0) / 0.13);
  const dark = Math.min(1, light?.dark ?? 0);
  const pick = (k: Exclude<keyof SkyLook, 'stars'>) => hexOf(mix(hexOf(mix(DAY[k], GOLD[k], gold)), NIGHT[k], dark));
  return { top: pick('top'), mid: pick('mid'), low: pick('low'), cloudLit: pick('cloudLit'), cloudShade: pick('cloudShade'), hill: pick('hill'), haze: pick('haze'), stars: dark };
}

/** `rgb(r,g,b)` back to hex, so a mixed colour can be mixed again. */
function hexOf(rgb: string): string {
  return `#${rgb.slice(4, -1).split(',').map((v) => (+v).toString(16).padStart(2, '0')).join('')}`;
}

export function paintSky(ctx: Ctx, w: number, horizon: number, sky: SkyLook, sun?: { x: number; y: number }): void {
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.62, sky.mid);
  g.addColorStop(1, sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, horizon + 2);
  if (sun && sky.stars < 0.6) {
    const r = Math.max(w, horizon) * 0.75;
    const s = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, r);
    s.addColorStop(0, `rgba(255,248,214,${0.95 * (1 - sky.stars)})`);
    s.addColorStop(0.07, `rgba(255,240,190,${0.55 * (1 - sky.stars)})`);
    s.addColorStop(0.35, `rgba(255,226,160,${0.2 * (1 - sky.stars)})`);
    s.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, w, horizon + 2);
  }
  if (sky.stars > 0.2) {
    ctx.fillStyle = '#fff6dc';
    const n = Math.round((w * horizon) / 2600);
    for (let i = 0; i < n; i++) {
      const y = hash2(i, 2, 61) ** 1.5 * horizon * 0.9;
      ctx.globalAlpha = (sky.stars - 0.2) * (0.3 + hash2(i, 3, 61) * 0.7) * (1 - y / horizon);
      ctx.beginPath();
      ctx.arc(hash2(i, 1, 61) * w, y, 0.5 + hash2(i, 4, 61) ** 4 * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (sun) {
      // A moon where the sun would be.
      const m = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 90);
      m.addColorStop(0, `rgba(226,232,255,${0.4 * sky.stars})`);
      m.addColorStop(1, 'rgba(226,232,255,0)');
      ctx.fillStyle = m;
      ctx.fillRect(sun.x - 90, sun.y - 90, 180, 180);
      ctx.globalAlpha = sky.stars;
      ctx.fillStyle = '#fbf6e4';
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(176,178,204,0.5)';
      for (const [dx, dy, r] of [[-4, -3, 3], [4, 2, 2.4], [-1, 6, 1.8]] as const) {
        ctx.beginPath();
        ctx.arc(sun.x + dx, sun.y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

/** A fair-weather cloud, flat underneath and piled up on top, `w` across, its base at y. */
export function paintCloud(ctx: Ctx, x: number, y: number, w: number, sky: SkyLook, seed: number): void {
  const rng = new Rng(seed);
  const h = w * 0.3;
  const heaps: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const t = (i / 8) * 2 - 1;
    const r = w * (0.075 + 0.095 * (1 - t * t)) * rng.range(0.82, 1.2);
    heaps.push({ x: x + t * w * 0.38, y: y - r * 0.45 - (1 - t * t) * h * rng.range(0.1, 0.62), r });
  }
  const body = new Path2D();
  for (const p of heaps) {
    body.moveTo(p.x + p.r, p.y);
    body.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  }
  // Fill in under the heaps, down to the flat base.
  body.roundRect(x - w * 0.44, y - h * 0.34, w * 0.88, h * 0.34, h * 0.17);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - w, y - h * 3, w * 2, h * 3);
  ctx.clip();
  const g = ctx.createLinearGradient(x - w * 0.12, y - h * 1.25, x + w * 0.05, y);
  g.addColorStop(0, sky.cloudLit);
  g.addColorStop(0.45, sky.cloudLit);
  g.addColorStop(1, sky.cloudShade);
  ctx.fillStyle = g;
  ctx.fill(body);
  // The turn of each heap: soft shade low on its right, light on its shoulder.
  ctx.clip(body);
  for (const p of heaps) {
    const s = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.3, p.x, p.y, p.r * 1.05);
    s.addColorStop(0, alpha(sky.cloudLit, 0.85));
    s.addColorStop(0.55, alpha(sky.cloudLit, 0.25));
    s.addColorStop(1, alpha(sky.cloudShade, 0.34));
    ctx.fillStyle = s;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function alpha(hex: string, a: number): string {
  return `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
}

/** Clouds scattered over a patch of sky; the high ones are the big ones. */
export function paintClouds(ctx: Ctx, x: number, y: number, w: number, h: number, sky: SkyLook, seed: number, biggest = 150): void {
  const n = Math.max(2, Math.round(w / 150));
  for (let i = 0; i < n; i++) {
    const low = (i % 2) * 0.5 + hash2(i, 1, seed) * 0.5;
    paintCloud(ctx, x + ((i + 0.5) / n) * w + (hash2(i, 2, seed) - 0.5) * 60, y + h * (0.14 + low * 0.86), biggest * (1 - low * 0.55), sky, seed * 97 + i * 13);
  }
}

/** Clouds on their own transparent strip, so they can drift. */
export function cloudStrip(w: number, h: number, scale: number, sky: SkyLook, seed = 3): HTMLCanvasElement {
  const { c, ctx } = makeCanvas(w * scale, h * scale);
  ctx.scale(scale, scale);
  const n = Math.max(3, Math.round(w / 190));
  for (let i = 0; i < n; i++) {
    const depth = hash2(i, 1, seed);
    const cw = Math.min(w * 0.42, 70 + (1 - depth) * 130);
    const x = ((i + 0.5) / n) * w + (hash2(i, 2, seed) - 0.5) * 50;
    // Kept inside the strip, which meets its own end as it drifts.
    paintCloud(ctx, Math.max(cw * 0.55, Math.min(w - cw * 0.55, x)), h * (0.34 + depth * 0.6), cw, sky, seed * 97 + i * 13);
  }
  return c;
}

/** Two ranges of low flat-topped hills, going blue with distance. */
export function paintHills(ctx: Ctx, w: number, horizon: number, sky: SkyLook, k = 1): void {
  for (const [layer, up, amt] of [[0, 34, 0.45], [1, 19, 0.12]] as const) {
    ctx.beginPath();
    ctx.moveTo(-10, horizon + 6);
    for (let x = -10; x <= w + 10; x += 6) {
      const n = Math.sin(x * 0.0061 * (1 + layer * 0.6) + layer * 2.1 + 0.6) + Math.sin(x * 0.017 + layer) * 0.35;
      // Mesas: anything over the line is planed off.
      const y = up * (0.55 + 0.5 * Math.min(0.62, Math.max(-0.7, n)));
      ctx.lineTo(x, horizon - y * k);
    }
    ctx.lineTo(w + 10, horizon + 6);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, horizon - up * k, 0, horizon + 4);
    g.addColorStop(0, mix(sky.hill, sky.haze, amt * 0.7));
    g.addColorStop(1, sky.haze);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

/** A distant line of cedar and oak along the horizon, softened by the air in between. */
export function paintTreeLine(ctx: Ctx, w: number, y: number, r: number, season: SeasonName, sky: SkyLook, seed: number, haze = 0.42, gap?: [number, number]): void {
  const scale = ctx.getTransform().a || 1;
  const { c, ctx: g } = makeCanvas((w + 40) * scale, r * 3.4 * scale);
  g.scale(scale, scale);
  const base = r * 3;
  for (let x = -r * 0.4, i = 0; x < w + 40; i++) {
    const s = r * (0.62 + hash2(i, 1, seed) * 0.5);
    const cedar = hash2(i, 2, seed) < 0.36;
    if (!gap || x < gap[0] || x > gap[1]) paintTreeAt(g, cedar ? 'pine' : hash2(i, 3, seed) < 0.3 ? 'bush' : 'oak', x + 20, base - hash2(i, 4, seed) * r * 0.2, cedar ? s * 0.85 : s, Math.floor(hash2(i, 5, seed) * (cedar ? 4 : 8)), season);
    x += s * (0.7 + hash2(i, 6, seed) * 0.75);
  }
  g.globalCompositeOperation = 'source-atop';
  const h = g.createLinearGradient(0, base - r * 2.4, 0, base);
  h.addColorStop(0, sky.haze);
  h.addColorStop(1, sky.hill);
  g.globalAlpha = haze;
  g.fillStyle = h;
  g.fillRect(0, 0, w + 40, r * 3.4);
  ctx.drawImage(c, -20, y - base, w + 40, r * 3.4);
  c.width = c.height = 1;
}

/** Grass by season: far, near, and the paint its nap is brushed in with. */
export const FIELD: Record<SeasonName, { far: string; mid: string; near: string; light: string; dark: string; blades: readonly string[] }> = {
  summer: { far: '#b9c974', mid: '#8db850', near: '#5c9139', light: '#ecf6a8', dark: '#33672c', blades: ['#2d5427', '#447a30', '#6ea03d', '#a3c95b'] },
  spring: { far: '#c0d47c', mid: '#92c456', near: '#5f9d3d', light: '#f0faaf', dark: '#356d2e', blades: ['#2f5a29', '#4b8733', '#7ab445', '#b0d867'] },
  autumn: { far: '#dccb86', mid: '#b9b45c', near: '#84883f', light: '#f8eeb0', dark: '#6b6a2e', blades: ['#50502a', '#777536', '#a59c4a', '#d4c573'] },
  winter: { far: '#d9d0a6', mid: '#b9b07c', near: '#8f8757', light: '#f6f0d6', dark: '#6b6340', blades: ['#5a5236', '#81784d', '#aca06c', '#d6cb9c'] },
};

/** Open ground running away to the horizon: pale and fine far off, deep and rough up close. */
export function paintField(ctx: Ctx, w: number, y0: number, y1: number, season: SeasonName): void {
  const f = FIELD[season];
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, f.far);
  g.addColorStop(0.24, f.mid);
  g.addColorStop(1, f.near);
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, w, y1 - y0);
  // The nap of it, in bands that grow as they come nearer.
  const { c } = grain('grass', f.light, f.dark, 1.5);
  ctx.save();
  let y = y0;
  for (let i = 0; y < y1; i++) {
    const k = 0.26 + i * 0.24;
    const h = Math.min(y1 - y, 26 + i * 26);
    const size = 384 * k;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, w, h);
    ctx.clip();
    ctx.globalAlpha = Math.min(0.95, 0.35 + i * 0.16);
    for (let yy = y; yy < y + h; yy += size) for (let x = -((i * 71) % size); x < w; x += size) ctx.drawImage(c, x, yy, size, size);
    ctx.restore();
    y += h;
  }
  ctx.restore();
}

/** Blades standing up along a line, darkest first; a few carry flowers. */
export function paintVerge(ctx: Ctx, w: number, y: number, h: number, season: SeasonName, seed: number, density = 1): void {
  const paint = ramp(FIELD[season].blades);
  const rng = new Rng(seed);
  const n = Math.round((w / 2.1) * density);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n / 3; i++) {
      const x = rng.range(-6, w + 6);
      const drift = 0.65 + 0.35 * Math.sin(x * 0.045 + seed);
      const tall = h * rng.range(0.45, 1) * drift * (1 - pass * 0.14);
      const lean = rng.range(-0.34, 0.34) * tall;
      const bw = h * 0.045 + 0.5;
      const by = y + pass * h * 0.1;
      ctx.fillStyle = paint(0.12 + pass * 0.3 + rng.range(-0.08, 0.16));
      ctx.beginPath();
      ctx.moveTo(x - bw, by);
      ctx.quadraticCurveTo(x - bw * 0.5 + lean * 0.2, by - tall * 0.6, x + lean, by - tall);
      ctx.quadraticCurveTo(x + bw + lean * 0.25, by - tall * 0.5, x + bw, by);
      ctx.fill();
    }
  }
  if (season === 'winter') return;
  const petals = season === 'spring' ? ['#4f69cf', '#5f7bd9', '#e2582e', '#ffd34d'] : season === 'autumn' ? ['#f2a03d', '#ffd34d'] : ['#fffaf0', '#ffd34d', '#ef7f9e', '#5b74d8'];
  for (let i = 0; i < (w / 26) * density; i++) {
    const x = rng.range(0, w);
    const fy = y - h * rng.range(0.3, 0.95);
    const r = h * 0.05 + 0.8;
    ctx.fillStyle = petals[Math.floor(rng.next() * petals.length)];
    for (let j = 0; j < 5; j++) {
      ctx.beginPath();
      ctx.arc(x + Math.cos(j * 1.257) * r, fy + Math.sin(j * 1.257) * r * 0.85, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#b8752a';
    ctx.beginPath();
    ctx.arc(x, fy, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Open lawn seen from overhead, filling the view in screen pixels: brushed grass, shade at the rim, a few flowers. */
export function paintLawn(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = C.grass;
  ctx.fillRect(0, 0, w, h);
  stamp(ctx, 'grass', 0, 0, w, h, C.grassLight, C.grassDark);
  for (let i = 0; i < (w * h) / 4200; i++) {
    const x = hash2(i, 1, 71) * w;
    const y = hash2(i, 2, 71) * h;
    if (i % 5 === 0) {
      const c = ['#fffaf0', '#ffd34d', '#ef7f9e', '#7f93e8'][Math.floor(hash2(i, 3, 71) * 4)];
      ctx.fillStyle = 'rgba(34,40,62,0.2)';
      ctx.fillRect(x - 1, y + 2, 5, 1.4);
      ctx.fillStyle = c;
      for (let j = 0; j < 5; j++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(j * 1.257) * 1.9, y + Math.sin(j * 1.257) * 1.7, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#b8752a';
      ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      continue;
    }
    ctx.lineCap = 'round';
    for (let j = -2; j <= 2; j++) {
      ctx.strokeStyle = j < 0 ? C.grassLight : C.grassDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + j * 1.3, y);
      ctx.quadraticCurveTo(x + j * 1.7, y - 4, x + j * 3, y - 6 - hash2(i, j + 5, 72) * 3);
      ctx.stroke();
    }
  }
  const v = ctx.createRadialGradient(w * 0.42, h * 0.4, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  v.addColorStop(0, 'rgba(30,48,60,0)');
  v.addColorStop(1, 'rgba(30,48,60,0.34)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

/** Lay a grain over a box. */
export function stamp(ctx: Ctx, kind: Grain, x: number, y: number, w: number, h: number, light: string, dark: string, size = 384): void {
  const { c } = grain(kind, light, dark, 1.5);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let yy = y; yy < y + h; yy += size) for (let xx = x; xx < x + w; xx += size) ctx.drawImage(c, xx, yy, size, size);
  ctx.restore();
}

export interface Boards {
  /** Board width across the grain. */
  size: number;
  /** Run down the wall rather than along the floor. */
  upright?: boolean;
  /** Longest board before a joint; none when left out. */
  length?: number;
  seed?: number;
  /** How far boards differ from each other, 0..1. */
  vary?: number;
}

/** Boards side by side: each its own shade, with grain, a lit edge and a dark gap. */
export function paintBoards(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, o: Boards): void {
  const { size, upright = false, length = 0, seed = 1, vary = 0.5 } = o;
  const across = upright ? w : h;
  const along = upright ? h : w;
  const paint = ramp([hexOf(mix(color, '#2c1a22', 0.3)), color, hexOf(mix(color, '#fff0c8', 0.36))]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  // From here on: u along the boards, v across them.
  if (upright) ctx.transform(0, 1, 1, 0, x, y);
  else ctx.translate(x, y);
  for (let i = 0; i * size < across; i++) {
    const v = i * size;
    let u = length ? -hash2(i, 1, seed) * length : 0;
    for (let j = 0; u < along; j++) {
      const len = length ? length * (0.65 + hash2(i, j, seed + 1) * 0.5) : along;
      ctx.fillStyle = paint(0.5 + (hash2(i, j, seed + 2) - 0.5) * vary);
      ctx.fillRect(u, v, len, size);
      ctx.lineWidth = 0.9;
      for (let k = 0; k < 4; k++) {
        const gv = v + size * (0.18 + 0.64 * hash2(i * 9 + k, j, seed + 3));
        const gu = u + len * hash2(i * 9 + k, j, seed + 4) * 0.5;
        const gl = Math.min(len * (0.25 + 0.4 * hash2(i * 9 + k, j, seed + 5)), 190);
        ctx.strokeStyle = k % 2 ? 'rgba(255,240,206,0.2)' : 'rgba(52,28,30,0.16)';
        ctx.beginPath();
        ctx.moveTo(gu, gv);
        ctx.quadraticCurveTo(gu + gl / 2, gv + (hash2(k, i, seed + 6) - 0.5) * size * 0.24, gu + gl, gv);
        ctx.stroke();
      }
      if (length) {
        ctx.fillStyle = 'rgba(44,24,28,0.5)';
        ctx.fillRect(u + len - 1.2, v, 1.2, size);
        for (const nu of [u + 5, u + len - 6]) ctx.fillRect(nu, v + size / 2 - 0.9, 1.8, 1.8);
      }
      u += len;
    }
    ctx.fillStyle = 'rgba(255,244,214,0.26)';
    ctx.fillRect(0, v + 0.6, along, 1.1);
    ctx.fillStyle = 'rgba(44,24,28,0.42)';
    ctx.fillRect(0, v + size - 1.3, along, 1.3);
  }
  ctx.restore();
}

/** A square bale, two strings round it. (x, y) is the bottom left. */
export function paintBale(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(x, y - h, x + w * 0.3, y);
  g.addColorStop(0, '#f8e196');
  g.addColorStop(0.45, '#e6c263');
  g.addColorStop(1, '#b7873a');
  ctx.beginPath();
  ctx.roundRect(x, y - h, w, h, 3);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 0.9;
  for (let i = 0; i < (w * h) / 14; i++) {
    const sx = x + hash2(i, 1, 55) * w;
    const sy = y - hash2(i, 2, 55) * h;
    ctx.strokeStyle = i % 2 ? 'rgba(255,244,190,0.6)' : 'rgba(120,78,26,0.36)';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 3 + hash2(i, 3, 55) * 4, sy + (hash2(i, 4, 55) - 0.5) * 3);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#8c5a35';
  ctx.lineWidth = 1.3;
  for (const f of [0.3, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(x + w * f, y - h);
    ctx.lineTo(x + w * f, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(x, y - h, w, h, 3);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/**
 * The part of a scene that never moves, painted once and stamped every frame. The painter gets a
 * context with whatever transform the live one has, so it draws exactly as it would have.
 */
export class Backdrop {
  private c: HTMLCanvasElement | null = null;
  private key = '';

  draw(ctx: Ctx, paint: (ctx: Ctx) => void, key = '', alpha = 1): void {
    const { width, height } = ctx.canvas;
    const m = ctx.getTransform();
    const k = [width, height, m.a, m.b, m.e, m.f, key].join('|');
    if (k !== this.key || !this.c) {
      this.key = k;
      if (this.c) this.c.width = 1;
      const made = makeCanvas(width, height);
      this.c = made.c;
      made.ctx.setTransform(m);
      made.ctx.lineJoin = made.ctx.lineCap = 'round';
      paint(made.ctx);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.c, 0, 0);
    ctx.restore();
  }
}
