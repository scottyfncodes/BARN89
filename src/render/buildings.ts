/**
 * The houses, barns and sheds. Each is painted once at the screen's scale and stamped after that,
 * so the paint can be as patient as it likes: courses of shingle, seams of tin, boards with a
 * shadow under every lap. Light comes from the upper left, as it does everywhere on the place.
 */
import type { SeasonName } from '../content/seasons';
import { hash2 } from '../core/math';
import type { BuildingDef } from '../world/mapTypes';
import type { Sprite } from './foliage';
import { makeCanvas, mix, ramp } from './paint';
import { C } from './palette';

type Ctx = CanvasRenderingContext2D;

const LINE = '#33241c';
/** Mix with a hex colour that may be any of the map's own paints. */
const darker = (c: string, k: number) => mix(c, '#1d1626', k);
const lighter = (c: string, k: number) => mix(c, '#fff3d6', k);

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, line = 1.3): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  if (line) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = line;
    ctx.strokeRect(x, y, w, h);
  }
}

/** A soft band of shade (or light) from one edge to nothing. */
function fade(ctx: Ctx, x: number, y: number, w: number, h: number, rgb: string, a: number, up = false): void {
  const g = ctx.createLinearGradient(0, up ? y + h : y, 0, up ? y : y + h);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}
const SHADE = '30,20,40';

/* ---------------------------------------------------------------- Roofs */

/** Asphalt shingles laid in courses: every tab its own tone, a shadow under every butt. */
function shingleField(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed: number, lightTop: number, lightBottom: number): void {
  const row = 7;
  const tab = 13;
  const tones = ramp([darker(color, 0.3), color, lighter(color, 0.2)].map(rgbHex));
  for (let j = 0; j * row < h; j++) {
    const yy = y + j * row;
    const hh = Math.min(row, y + h - yy);
    const base = lightTop + (lightBottom - lightTop) * ((j * row) / h);
    for (let i = -1; (i - 1) * tab < w; i++) {
      const xx = x + i * tab + (j % 2 ? tab / 2 : 0);
      const v = hash2(i, j, seed);
      const l = Math.max(x, xx);
      const r = Math.min(x + w, xx + tab);
      if (r <= l) continue;
      ctx.fillStyle = tones(base + (v - 0.5) * 0.3 + (v > 0.93 ? 0.16 : 0));
      ctx.fillRect(l, yy, r - l + 0.4, hh + 0.4);
      if (xx >= x && xx < x + w) {
        ctx.fillStyle = 'rgba(20,16,28,0.28)';
        ctx.fillRect(xx, yy + 0.8, 0.9, hh - 0.8);
      }
    }
    ctx.fillStyle = 'rgba(20,16,28,0.34)';
    ctx.fillRect(x, yy + hh - 1.1, w, 1.1);
    ctx.fillStyle = 'rgba(255,244,214,0.13)';
    ctx.fillRect(x, yy, w, 0.9);
  }
}

function rgbHex(c: string): string {
  if (c[0] === '#') return c;
  const [r, g, b] = c.match(/\d+/g)!.map(Number);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The board along the eave with its gutter, and the shade it throws on the wall. */
function eave(ctx: Ctx, x: number, y: number, w: number, wallX: number, wallW: number, trim = '#f4ecdc'): void {
  ctx.fillStyle = `rgba(${SHADE},0.42)`;
  ctx.fillRect(wallX, y + 3, wallW, 5);
  fade(ctx, wallX, y + 8, wallW, 13, SHADE, 0.3);
  rect(ctx, x, y - 2, w, 5.4, trim, 1.2);
  ctx.fillStyle = 'rgba(70,56,60,0.35)';
  ctx.fillRect(x + 0.6, y + 1.2, w - 1.2, 1.6);
}

/** A side-gabled roof seen from above and in front: back slope, ridge, long front slope. */
function gableRoof(ctx: Ctx, b: BuildingDef, wallTop: number, roofTop: number, over: number): void {
  const w = b.w;
  const ridge = roofTop + (wallTop - roofTop) * 0.42;
  const bottom = wallTop + 4;
  const seed = Math.round(b.x + b.y);
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(-over, bottom);
    ctx.lineTo(w + over, bottom);
    ctx.lineTo(w + over * 0.75, ridge);
    ctx.lineTo(w + over * 0.45, roofTop);
    ctx.lineTo(-over * 0.45, roofTop);
    ctx.lineTo(-over * 0.75, ridge);
    ctx.closePath();
  };
  ctx.save();
  outline();
  ctx.clip();
  if (tinRoof(b)) {
    tinField(ctx, -over, roofTop, w + over * 2, ridge - roofTop, b.roof, seed, 0.1);
    tinField(ctx, -over, ridge, w + over * 2, bottom - ridge, b.roof, seed + 1, -0.03);
  } else {
    shingleField(ctx, -over, roofTop, w + over * 2, ridge - roofTop, b.roof, seed, 0.34, 0.5);
    shingleField(ctx, -over, ridge, w + over * 2, bottom - ridge, b.roof, seed + 1, 0.72, 0.46);
  }
  // The front slope turns to the light just under the ridge and falls away toward the eave.
  fade(ctx, -over, ridge, w + over * 2, 26, '255,238,200', 0.2);
  fade(ctx, -over, bottom - 34, w + over * 2, 34, SHADE, 0.2, true);
  sweep(ctx, -over, roofTop, w + over * 2, bottom - roofTop);
  ctx.restore();
  outline();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  // Ridge cap.
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  line(ctx, -over * 0.72, ridge, w + over * 0.72, ridge);
  ctx.strokeStyle = lighter(b.roof, 0.34);
  ctx.lineWidth = 2.6;
  line(ctx, -over * 0.72, ridge - 0.3, w + over * 0.72, ridge - 0.3);
  eave(ctx, -over, bottom, w + over * 2, 0, w);
}

const tinRoof = (b: BuildingDef) => b.style === 'shed' || b.style === 'coop';

/** Sunlight sliding across a whole roof from the left. */
function sweep(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(x, y, x + w, y + h * 0.5);
  g.addColorStop(0, 'rgba(255,240,206,0.2)');
  g.addColorStop(0.5, 'rgba(255,240,206,0)');
  g.addColorStop(1, `rgba(${SHADE},0.2)`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** Standing-seam tin: panels a shade apart, a bright and a dark side to every seam, a little rust. */
function tinField(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed: number, lift: number): void {
  const pan = 9;
  const tones = ramp([darker(color, 0.28), color, lighter(color, 0.4)].map(rgbHex));
  for (let i = 0; i * pan < w; i++) {
    const v = hash2(i, 3, seed);
    const xx = x + i * pan;
    ctx.fillStyle = tones(0.52 + lift + (v - 0.5) * 0.2);
    ctx.fillRect(xx, y, pan + 0.4, h);
    ctx.fillStyle = 'rgba(22,20,38,0.3)';
    ctx.fillRect(xx + pan - 1.5, y, 1.1, h);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(xx, y, 0.9, h);
    if (v > 0.62) {
      // Weather running down from a screw head.
      const top = y + h * hash2(i, 4, seed) * 0.8;
      const g = ctx.createLinearGradient(0, top, 0, y + h);
      g.addColorStop(0, `rgba(146,84,48,${0.12 + v * 0.18})`);
      g.addColorStop(1, 'rgba(146,84,48,0)');
      ctx.fillStyle = g;
      ctx.fillRect(xx + 2 + v * 3, top, 1.8, y + h - top);
    }
  }
}

/* ---------------------------------------------------------------- Walls */

/** Lapped boards: each catches light along its top edge and shades the one below. */
function clapboard(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  for (let j = 0; j * 6 < h; j++) {
    const yy = y + j * 6;
    const v = hash2(j, 7, seed);
    ctx.fillStyle = v > 0.5 ? `rgba(255,250,232,${(v - 0.5) * 0.32})` : `rgba(120,88,60,${(0.5 - v) * 0.16})`;
    ctx.fillRect(x, yy, w, 6);
    ctx.fillStyle = 'rgba(94,66,60,0.32)';
    ctx.fillRect(x, yy + 5, w, 1);
    ctx.fillStyle = 'rgba(255,255,246,0.5)';
    ctx.fillRect(x, yy, w, 0.8);
  }
}

/** Shade gathering at the foot of a wall, over a course of stone. */
function footing(ctx: Ctx, w: number, h: number, seed: number): void {
  for (let i = 0, x = 0; x < w; i++) {
    const s = 7 + hash2(i, 2, seed) * 8;
    ctx.fillStyle = ['#a59b8d', '#b9ae9c', '#958b80'][Math.floor(hash2(i, 3, seed) * 3)];
    ctx.fillRect(x, h - 5, Math.min(s, w - x), 5);
    ctx.fillStyle = 'rgba(40,30,40,0.5)';
    ctx.fillRect(x, h - 5, 0.8, 5);
    x += s;
  }
  ctx.fillStyle = 'rgba(255,248,230,0.4)';
  ctx.fillRect(0, h - 5, w, 0.9);
  fade(ctx, 0, h - 20, w, 20, SHADE, 0.24, true);
}

/** Rounds a wall off from left (lit) to right (turned away), with corner boards. */
function wallFinish(ctx: Ctx, w: number, wallTop: number, h: number, corner = '#fffaf0'): void {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255,240,206,0.18)');
  g.addColorStop(0.45, 'rgba(255,240,206,0)');
  g.addColorStop(1, `rgba(${SHADE},0.14)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, wallTop, w, h - wallTop);
  if (corner) {
    ctx.fillStyle = corner;
    ctx.fillRect(0, wallTop, 4, h - wallTop);
    ctx.fillRect(w - 4, wallTop, 4, h - wallTop);
    ctx.fillStyle = 'rgba(70,50,50,0.32)';
    ctx.fillRect(4, wallTop, 1, h - wallTop);
    ctx.fillRect(w - 5, wallTop, 1, h - wallTop);
  }
}

function windowAt(ctx: Ctx, x: number, y: number, w: number, h: number, shutters = '#4f7097', box: false | 'bloom' | 'winter' = false): void {
  // Shutters first: louvred, with a shadow where they stand off the wall.
  if (shutters) {
    for (const sx of [x - 11, x + w + 4]) {
      ctx.fillStyle = `rgba(${SHADE},0.26)`;
      ctx.fillRect(sx + 1.4, y - 1.4, 7, h + 6);
      rect(ctx, sx, y - 3, 7, h + 6, shutters, 1.1);
      for (let yy = y - 0.4; yy < y + h + 1; yy += 2.8) {
        ctx.fillStyle = 'rgba(16,18,40,0.35)';
        ctx.fillRect(sx + 1.4, yy + 1, 4.2, 0.9);
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(sx + 1.4, yy, 4.2, 0.8);
      }
    }
  }
  ctx.fillStyle = `rgba(${SHADE},0.28)`;
  ctx.fillRect(x - 1.6, y - 1, w + 6, h + 6.4);
  rect(ctx, x - 3, y - 3, w + 6, h + 6, '#fff9ec', 1.2);
  // The room behind the glass, curtains drawn back, then the sky lying across it.
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2d4a63');
  g.addColorStop(0.55, '#47718c');
  g.addColorStop(1, '#6d9db0');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,244,220,0.62)';
  for (const [a, b, c] of [[x, x + w * 0.27, x + w * 0.1], [x + w, x + w * 0.73, x + w * 0.9]]) {
    ctx.beginPath();
    ctx.moveTo(a, y);
    ctx.lineTo(b, y);
    ctx.quadraticCurveTo(b, y + h * 0.55, c, y + h * 0.74);
    ctx.lineTo(a, y + h * 0.78);
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (const [o, ww, a] of [[0.12, 0.26, 0.42], [0.5, 0.1, 0.34]]) {
    ctx.fillStyle = `rgba(214,240,250,${a})`;
    ctx.beginPath();
    ctx.moveTo(x + w * o, y + h);
    ctx.lineTo(x + w * (o + 0.42), y);
    ctx.lineTo(x + w * (o + 0.42 + ww), y);
    ctx.lineTo(x + w * (o + ww), y + h);
    ctx.fill();
  }
  fade(ctx, x, y, w, 4, SHADE, 0.6);
  ctx.restore();
  ctx.fillStyle = '#fff9ec';
  ctx.fillRect(x + w / 2 - 0.9, y, 1.8, h);
  ctx.fillRect(x, y + h / 2 - 0.9, w, 1.8);
  ctx.strokeStyle = 'rgba(40,30,40,0.55)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x, y, w, h);
  if (!box) {
    rect(ctx, x - 5, y + h + 3, w + 10, 2.8, '#fff9ec', 1);
    return;
  }
  // A window box: planted full, or filled with cedar cuttings and berries for the winter.
  const winter = box === 'winter';
  ctx.fillStyle = `rgba(${SHADE},0.3)`;
  ctx.fillRect(x - 3, y + h + 9, w + 8, 3);
  rect(ctx, x - 5, y + h + 3, w + 10, 6.6, '#8a5b38', 1.1);
  ctx.fillStyle = 'rgba(255,226,180,0.35)';
  ctx.fillRect(x - 4.4, y + h + 3.6, w + 8.8, 1.1);
  for (let i = 0; i < 13; i++) {
    const px = x - 3 + (i / 12) * (w + 6);
    ctx.beginPath();
    ctx.ellipse(px, y + h + 2 + hash2(i, 1, 6) * 2.6, 2.6, 1.9, i, 0, Math.PI * 2);
    ctx.fillStyle = winter ? (i % 2 ? '#2f5638' : '#4a7449') : i % 2 ? '#4d7f38' : '#6b9f47';
    ctx.fill();
  }
  if (winter) {
    ctx.strokeStyle = '#4a7449';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) {
      const px = x - 2 + (i / 7) * (w + 4);
      ctx.beginPath();
      ctx.moveTo(px, y + h + 2);
      ctx.lineTo(px + (hash2(i, 2, 6) - 0.5) * 6, y + h - 2.4 - hash2(i, 3, 6) * 2);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 9; i++) {
    if (winter && i % 2) continue;
    ctx.beginPath();
    ctx.arc(x - 1 + (i / 8) * (w + 2), y + h + 0.4 + (i % 3) * 1.4, winter ? 1.3 : 1.7, 0, Math.PI * 2);
    ctx.fillStyle = winter ? '#c8352f' : ['#ee5d78', '#ffd55a', '#fff4ea'][i % 3];
    ctx.fill();
  }
}

/** A panelled front door in its casing, with a wreath and a stone step. */
function door(ctx: Ctx, x: number, h: number, color = '#b93a32'): void {
  const w = 26;
  const top = h - 49;
  ctx.fillStyle = `rgba(${SHADE},0.3)`;
  ctx.fillRect(x - 2, top - 2, w + 8, 51);
  rect(ctx, x - 4, top - 4, w + 8, 53, '#fff9ec', 1.2);
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, lighter(color, 0.2));
  g.addColorStop(1, darker(color, 0.24));
  ctx.fillStyle = g;
  ctx.fillRect(x, top, w, 49);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x, top, w, 49);
  for (const [px, py, ph] of [[3.4, 5, 16], [14.6, 5, 16], [3.4, 26, 17], [14.6, 26, 17]]) {
    ctx.fillStyle = 'rgba(40,8,16,0.36)';
    ctx.fillRect(x + px, top + py, 8, ph);
    ctx.fillStyle = 'rgba(255,196,170,0.28)';
    ctx.fillRect(x + px + 1, top + py + 1, 7, ph - 1);
    ctx.fillStyle = color;
    ctx.fillRect(x + px + 1.6, top + py + 1.6, 5.8, ph - 2.6);
  }
  ctx.beginPath();
  ctx.arc(x + 22.4, h - 23, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c552';
  ctx.fill();
  // Wreath.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + 13 + Math.cos(a) * 6, h - 36 + Math.sin(a) * 6, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = a > 2.4 && a < 5.4 ? '#5f9a48' : '#35662f';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x + 13, h - 29.6, 1.9, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c552';
  ctx.fill();
  fade(ctx, x, top, w, 9, SHADE, 0.45);
  rect(ctx, x - 6, h - 1, w + 12, 4.4, '#b9ae9c', 1.1);
}

function plaque(ctx: Ctx, cx: number, y: number, label: string): void {
  ctx.font = 'bold 7px ui-rounded, system-ui, sans-serif';
  const pw = Math.max(30, ctx.measureText(label).width + 9);
  ctx.fillStyle = `rgba(${SHADE},0.3)`;
  ctx.fillRect(cx - pw / 2 + 1.4, y + 1.6, pw, 11);
  rect(ctx, cx - pw / 2, y, pw, 11, '#8a5b38', 1);
  ctx.fillStyle = 'rgba(255,226,180,0.3)';
  ctx.fillRect(cx - pw / 2 + 0.6, y + 0.6, pw - 1.2, 1);
  ctx.fillStyle = '#fff6e2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, cx, y + 8.1);
}

function chimney(ctx: Ctx, x: number, roofTop: number): void {
  const y = roofTop - 22;
  // Its shade on the shingles.
  ctx.fillStyle = `rgba(${SHADE},0.3)`;
  ctx.beginPath();
  ctx.moveTo(x + 22, y + 24);
  ctx.lineTo(x + 40, y + 34);
  ctx.lineTo(x + 40, y + 48);
  ctx.lineTo(x + 22, y + 40);
  ctx.fill();
  ctx.fillStyle = '#8f4433';
  ctx.fillRect(x, y, 22, 40);
  for (let j = 0; j < 10; j++)
    for (let i = -1; i < 4; i++) {
      const l = Math.max(x + 0.5, x + i * 7.4 + (j % 2 ? 3.7 : 0));
      const r = Math.min(x + 21.5, x + i * 7.4 + (j % 2 ? 3.7 : 0) + 6.6);
      if (r <= l) continue;
      ctx.fillStyle = ['#b9604a', '#a7503d', '#c5715a', '#9d4938'][Math.floor(hash2(i, j, 5) * 4)];
      ctx.fillRect(l, y + j * 4 + 0.5, r - l, 3.2);
    }
  const g = ctx.createLinearGradient(x, 0, x + 22, 0);
  g.addColorStop(0, 'rgba(255,226,186,0.22)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(${SHADE},0.42)`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, 22, 40);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, 22, 40);
  rect(ctx, x - 3, y - 4, 28, 6.5, '#8d8378', 1.3);
  ctx.fillStyle = 'rgba(255,246,226,0.45)';
  ctx.fillRect(x - 2.4, y - 3.4, 26.8, 1.4);
  ctx.fillStyle = '#241a1c';
  ctx.fillRect(x + 5, y - 6, 12, 2.4);
}

/** The porch: boards underfoot, turned posts, and a roof that keeps the wall behind it in shade. */
function porch(ctx: Ctx, p0: number, p1: number, h: number, roof: string): void {
  const w = p1 - p0;
  ctx.fillStyle = `rgba(${SHADE},0.3)`;
  ctx.fillRect(p0 + 6, h - 44, w - 10, 44);
  fade(ctx, p0 + 6, h - 44, w - 10, 20, SHADE, 0.36);
  // Deck.
  rect(ctx, p0, h - 1, w, 6, '#b08c66', 1.2);
  ctx.fillStyle = 'rgba(60,34,24,0.4)';
  for (let x = p0 + 7; x < p1; x += 7) ctx.fillRect(x, h - 0.4, 0.9, 5);
  ctx.fillStyle = 'rgba(255,240,206,0.42)';
  ctx.fillRect(p0 + 0.6, h - 0.4, w - 1.2, 1.1);
  for (const x of [p0 + 4, (p0 + p1) / 2, p1 - 4]) {
    rect(ctx, x - 2.8, h - 44, 5.6, 44, '#fffaf0', 1.1);
    ctx.fillStyle = 'rgba(90,72,90,0.34)';
    ctx.fillRect(x + 0.5, h - 43, 1.8, 42);
    rect(ctx, x - 4, h - 46, 8, 4, '#fffaf0', 1);
    rect(ctx, x - 4, h - 4, 8, 4, '#fffaf0', 1);
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0 + 9, h - 62);
  ctx.lineTo(p1 - 9, h - 62);
  ctx.lineTo(p1 + 2, h - 44);
  ctx.lineTo(p0 - 2, h - 44);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  shingleField(ctx, p0 - 2, h - 62, w + 4, 18, roof, Math.round(p0), 0.74, 0.5);
  sweep(ctx, p0 - 2, h - 62, w + 4, 18);
  ctx.restore();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  rect(ctx, p0 - 3, h - 46, w + 6, 4, '#fff9ec', 1.1);
}

/* ---------------------------------------------------------------- Whole buildings */

/** Where a farmhouse's porch runs along its front wall, if it has one. */
function porchSpan(b: BuildingDef): readonly [number, number] | undefined {
  if (b.style !== 'farmhouse') return undefined;
  return b.trim ? b.trim.porch : [b.w / 2 - 30, b.w + 2];
}

function paintBuilding(ctx: Ctx, b: BuildingDef, winter: boolean): void {
  const box = winter ? 'winter' : 'bloom';
  const { w, h, wall } = b;
  // Local coordinates: footprint occupies (0..w, 0..h); the front wall rises from y=h up to y=h-wall.
  const roofTop = -wall * 0.15;
  const wallTop = h - wall;
  const seed = Math.round(b.x * 3 + b.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (b.style === 'barn') {
    paintMetalBarn(ctx, b, wallTop, roofTop);
    return;
  }

  if (b.style === 'shed' || b.style === 'coop') plankWall(ctx, 0, wallTop, w, wall, b.walls, seed);
  else clapboard(ctx, 0, wallTop, w, wall, b.walls, seed);
  if (b.style !== 'coop') footing(ctx, w, h, seed);
  wallFinish(ctx, w, wallTop, h, b.style === 'coop' ? '' : '#fffaf0');

  if (b.style === 'farmhouse') {
    const wins = b.trim ? (b.trim.windows ?? []) : [30, w - 56, 92];
    wins.forEach((wx, i) => windowAt(ctx, wx, wallTop + 26, 26, 30, '#4f7097', !!b.trim || i < 2 ? box : false));
    const dx = b.trim ? b.trim.door : w / 2 + 34;
    if (dx !== undefined) door(ctx, dx, h);
  } else if (b.style === 'cottage') {
    windowAt(ctx, 22, wallTop + 20, 22, 24, '#6f9f6a', box);
    windowAt(ctx, w - 50, wallTop + 20, 22, 24, '#6f9f6a', box);
    door(ctx, w / 2 - 13, h, '#3f78b4');
  } else if (b.style === 'garage') {
    for (const gx of [10, w / 2 + 4]) rollDoor(ctx, gx, h - 50, w / 2 - 14, 50);
  } else if (b.style === 'shop') {
    paintShopFront(ctx, b, wallTop);
  } else if (b.style === 'shed') {
    barnDoor(ctx, w / 2 - 20, h - 50, 40, 50);
    windowAt(ctx, 14, wallTop + 16, 18, 16, '');
  } else if (b.style === 'coop') {
    ctx.fillStyle = '#1f1310';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 7, h - 17, 14, 17, [6, 6, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = '#d8b98a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // The hens' ramp.
    ctx.beginPath();
    ctx.moveTo(w / 2 - 6, h - 1);
    ctx.lineTo(w / 2 + 6, h - 1);
    ctx.lineTo(w / 2 + 11, h + 12);
    ctx.lineTo(w / 2 - 3, h + 12);
    ctx.closePath();
    ctx.fillStyle = '#a8794c';
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    for (let i = 1; i < 4; i++) line(ctx, w / 2 - 6 + i * 0.9, h + i * 3, w / 2 + 6 + i * 1.2, h + i * 3);
  }

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(0, wallTop, w, wall);

  if (b.gable === 'front') paintFrontGable(ctx, b, wallTop, roofTop);
  else gableRoof(ctx, b, wallTop, roofTop, b.style === 'coop' ? 5 : 12);

  if (b.style !== 'farmhouse') {
    if (b.label) plaque(ctx, 23, h - 19, b.label);
    return;
  }
  const t = b.trim;
  const smoke = t ? t.chimney : w - 70;
  if (smoke !== undefined) chimney(ctx, smoke, roofTop);
  const deck = porchSpan(b);
  if (deck) porch(ctx, deck[0], deck[1], h, b.roof);
  if (b.label && (!t || t.label !== undefined)) plaque(ctx, t?.label ?? 23, h - 19, b.label);
}

/** Upright boards, each its own piece of timber. */
function plankWall(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed: number): void {
  const tones = ramp([darker(color, 0.22), color, lighter(color, 0.3)].map(rgbHex));
  const board = 8;
  for (let i = 0; i * board < w; i++) {
    const v = hash2(i, 9, seed);
    const xx = x + i * board;
    const bw = Math.min(board, x + w - xx);
    ctx.fillStyle = tones(0.52 + (v - 0.5) * 0.34);
    ctx.fillRect(xx, y, bw + 0.4, h);
    ctx.fillStyle = 'rgba(40,24,24,0.36)';
    ctx.fillRect(xx + bw - 1, y, 1, h);
    ctx.fillStyle = 'rgba(255,248,228,0.3)';
    ctx.fillRect(xx, y, 0.9, h);
    ctx.strokeStyle = 'rgba(60,36,28,0.2)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(xx + 2 + v * 3, y);
    ctx.bezierCurveTo(xx + 5 - v * 3, y + h * 0.3, xx + 1 + v * 5, y + h * 0.7, xx + 4, y + h);
    ctx.stroke();
  }
}

/** An open doorway into a dark shed, half of a cross-braced door still across it. */
function barnDoor(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#120c10');
  g.addColorStop(1, '#3f2a20');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  plankWall(ctx, x, y, w * 0.5, h, '#c9b79a', 12);
  ctx.strokeStyle = '#fff9ec';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 1.5, y + 1.5, w * 0.5 - 3, h - 3);
  line(ctx, x + 2, y + 2, x + w * 0.5 - 2, y + h - 2);
  fade(ctx, x + w * 0.5, y, 6, h, '10,6,12', 0.6);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w * 0.5, h);
  ctx.strokeStyle = '#fff9ec';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x - 1, y + h);
  ctx.lineTo(x - 1, y - 1);
  ctx.lineTo(x + w + 1, y - 1);
  ctx.lineTo(x + w + 1, y + h);
  ctx.stroke();
}

function rollDoor(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  rect(ctx, x - 3, y - 4, w + 6, h + 4, '#fff9ec', 1.1);
  for (let yy = y; yy < y + h; yy += 7) {
    const hh = Math.min(7, y + h - yy);
    ctx.fillStyle = '#d9dde0';
    ctx.fillRect(x, yy, w, hh);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(x, yy, w, 1.2);
    ctx.fillStyle = 'rgba(52,54,82,0.32)';
    ctx.fillRect(x, yy + hh - 1.6, w, 1.6);
  }
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(255,240,206,0.22)');
  g.addColorStop(1, `rgba(${SHADE},0.16)`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  fade(ctx, x, y, w, 9, SHADE, 0.42);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
  rect(ctx, x + w / 2 - 5, y + h - 10, 10, 2.4, '#6c6f7a', 0.8);
}

/**
 * A wing or bay whose ridge runs front to back: the roof's two slopes either side of the ridge,
 * and the gable end (a triangle of wall with a little vent) facing you over the front wall.
 */
function paintFrontGable(ctx: Ctx, b: BuildingDef, wallTop: number, roofTop: number): void {
  const w = b.w;
  const over = 10;
  const gH = Math.min(w * 0.3, (wallTop - roofTop) * 0.75 + 10);
  const bottom = wallTop + 5;
  const seed = Math.round(b.x + b.y);
  const H = bottom - roofTop;
  // The courses run along each slope, so the field is laid on its side: west lit, east in shade.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(side < 0 ? -over : w / 2, roofTop, w / 2 + over, H);
    ctx.clip();
    ctx.translate(w / 2, roofTop);
    ctx.rotate(side < 0 ? Math.PI / 2 : -Math.PI / 2);
    if (side < 0) shingleField(ctx, 0, 0, H, w / 2 + over, b.roof, seed, 0.8, 0.6);
    else shingleField(ctx, -H, 0, H, w / 2 + over, b.roof, seed + 1, 0.36, 0.26);
    ctx.restore();
  }
  const g = ctx.createLinearGradient(-over, 0, w + over, 0);
  g.addColorStop(0, 'rgba(255,238,200,0.05)');
  g.addColorStop(0.49, 'rgba(255,238,200,0.26)');
  g.addColorStop(0.5, `rgba(${SHADE},0.12)`);
  g.addColorStop(1, `rgba(${SHADE},0.3)`);
  ctx.fillStyle = g;
  ctx.fillRect(-over, roofTop, w + over * 2, H);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.7;
  ctx.strokeRect(-over, roofTop, w + over * 2, H);
  // The ridge, back to the gable peak.
  ctx.lineWidth = 4.6;
  line(ctx, w / 2, roofTop + 1, w / 2, wallTop - gH);
  ctx.strokeStyle = lighter(b.roof, 0.36);
  ctx.lineWidth = 2.6;
  line(ctx, w / 2 - 0.4, roofTop + 1, w / 2 - 0.4, wallTop - gH);
  // Gable end: wall-coloured triangle with siding, trimmed by the roof edge.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, wallTop + 7);
  ctx.lineTo(0, wallTop + 1);
  ctx.lineTo(w / 2, wallTop - gH);
  ctx.lineTo(w, wallTop + 1);
  ctx.lineTo(w, wallTop + 7);
  ctx.closePath();
  ctx.clip();
  clapboard(ctx, 0, wallTop - gH, w, gH + 7, b.walls, seed);
  // Shade tucked under both rakes.
  ctx.strokeStyle = `rgba(${SHADE},0.34)`;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(-6, wallTop + 4);
  ctx.lineTo(w / 2, wallTop - gH);
  ctx.lineTo(w + 6, wallTop + 4);
  ctx.stroke();
  ctx.restore();
  if (gH > 26) {
    const r = Math.min(7, gH * 0.16);
    const vy = wallTop - gH * 0.4;
    ctx.beginPath();
    ctx.arc(w / 2, vy, r + 1.6, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9ec';
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, vy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#4b4148';
    ctx.fillRect(w / 2 - r, vy - r, r * 2, r * 2);
    ctx.fillStyle = '#d8cfc0';
    for (let y = vy - r; y < vy + r; y += 3) ctx.fillRect(w / 2 - r, y, r * 2, 1.6);
    ctx.restore();
  }
  // Bargeboards along the rakes: painted trim under a lip of roof.
  const rake = (dy: number, color: string, lw: number) => {
    ctx.beginPath();
    ctx.moveTo(-over * 0.8, wallTop + 7 + dy);
    ctx.lineTo(w / 2, wallTop - gH - 4 + dy);
    ctx.lineTo(w + over * 0.8, wallTop + 7 + dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  rake(0, LINE, 9.4);
  rake(1.5, '#fff9ec', 4.6);
  rake(-2.4, lighter(b.roof, 0.12), 2.9);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** A lit thing on a building's front, in world units: a window's panes, or a lantern (w 0). */
export interface Fixture {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Everything on a building that is lit after dark. */
export function fixtures(b: BuildingDef): Fixture[] {
  const wallTop = b.y + b.h - b.wall;
  if (b.style === 'farmhouse') {
    const deck = porchSpan(b);
    // A window behind the porch only shows above its roof.
    return (b.trim ? (b.trim.windows ?? []) : [30, b.w - 56, 92]).map((x) => ({ x: b.x + x + 2, y: wallTop + 28, w: 22, h: deck && x + 26 > deck[0] && x < deck[1] ? Math.max(0, b.wall - 62 - 28) : 26 }));
  }
  if (b.style === 'cottage') return [22, b.w - 50].map((x) => ({ x: b.x + x + 2, y: wallTop + 22, w: 18, h: 20 }));
  if (b.style === 'shop') return [{ x: b.x + 28 + Math.min(110, b.w * 0.55), y: wallTop + 36, w: 22, h: 16 }];
  if (b.style === 'barn') {
    const d = barnDoorway(b);
    return d.lanterns.map((x) => ({ x: b.x + x, y: b.y + d.top + 16, w: 0, h: 0 }));
  }
  return [];
}

/** Somebody's home: the panes themselves, lit. Drawn with the building, so whatever stands in front still does. */
export function lightWindows(ctx: Ctx, b: BuildingDef, k: number): void {
  for (const q of fixtures(b)) {
    if (!q.w) continue;
    ctx.save();
    ctx.globalAlpha = k * 0.82;
    const g = ctx.createLinearGradient(0, q.y, 0, q.y + q.h);
    g.addColorStop(0, '#ffe9a8');
    g.addColorStop(1, '#ffb545');
    ctx.fillStyle = g;
    ctx.fillRect(q.x, q.y, q.w, q.h);
    ctx.globalAlpha = k;
    ctx.fillStyle = '#fff6df';
    ctx.fillRect(q.x + q.w / 2 - 0.9, q.y, 1.8, q.h);
    if (q.h > 14) ctx.fillRect(q.x, q.y + q.h / 2 - 0.9, q.w, 1.8);
    ctx.restore();
  }
}

/** The big sliding door on a barn's front, and the lanterns either side that fit on the wall. */
function barnDoorway(b: BuildingDef): { x: number; w: number; h: number; top: number; lanterns: number[] } {
  const w = Math.min(130, b.w * 0.42);
  const x = b.w / 2 - w / 2;
  const h = Math.min(96, b.wall - 34);
  return { x, w, h, top: b.h - h, lanterns: [x - 17, x + w + 45].filter((l) => l >= 12 && l <= b.w - 14) };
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
  for (let i = 0; i < 10; i += 2) {
    const [px, py] = pts[i];
    for (const [j, tone] of [[(i + 1) % 10, 'rgba(10,8,30,0.28)'], [(i + 9) % 10, 'rgba(255,250,230,0.24)']] as const) {
      const [qx, qy] = pts[j];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.lineTo(qx, qy);
      ctx.closePath();
      ctx.fillStyle = tone;
      ctx.fill();
    }
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

/** Grandpa's shop: a roll-up door, a side door and a window. */
function paintShopFront(ctx: Ctx, b: BuildingDef, wallTop: number): void {
  const { w, h } = b;
  const dw = Math.min(110, w * 0.55);
  const dx = 14;
  rollDoor(ctx, dx, h - 52, dw, 52);
  // Side door, if there's room for one.
  if (w >= 170) door(ctx, w - 42, h, '#6d7f92');
  // Window, with something green on the sill.
  const wx = dx + dw + 12;
  const wy = wallTop + 34;
  windowAt(ctx, wx, wy, 26, 20, '');
  grannySmith(ctx, wx + 22, wy + 19);
  if (b.star) {
    ctx.fillStyle = `rgba(${SHADE},0.24)`;
    ctx.beginPath();
    ctx.ellipse(dx + dw / 2 + 3, wallTop + 34, 13, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    wallStar(ctx, dx + dw / 2, wallTop + 31, 16, b.star);
  }
}

/** One green apple. */
function grannySmith(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, 4.6, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#7db536';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x - 1, y - 0.8, 2.8, 2.5, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#a6d450';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - 1.6, y - 1.4, 1.2, 0.8, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill();
  ctx.strokeStyle = '#5a3b22';
  ctx.lineWidth = 1;
  line(ctx, x, y - 4, x + 0.6, y - 6.4);
  ctx.beginPath();
  ctx.ellipse(x + 2.4, y - 5.6, 2, 1, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#4f9a3a';
  ctx.fill();
}

/** Corrugated metal: every rib rounds from light to shade, rust creeping up from the ground. */
export function ribbedMetal(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed: number): void {
  const tones = ramp([darker(color, 0.24), color, mix(color, '#ff8f63', 0.2)].map(rgbHex));
  const rib = 6.5;
  for (let i = 0; i * rib < w; i++) {
    const xx = x + i * rib;
    const rw = Math.min(rib, x + w - xx);
    // Sheets go up in runs, and no two runs faded alike.
    ctx.fillStyle = tones(0.5 + (hash2(Math.floor(i / 5), 1, seed) - 0.5) * 0.3 + (hash2(i, 2, seed) - 0.5) * 0.08);
    ctx.fillRect(xx, y, rw + 0.4, h);
    ctx.fillStyle = 'rgba(255,190,160,0.26)';
    ctx.fillRect(xx + 0.4, y, Math.min(1.5, rw), h);
    ctx.fillStyle = 'rgba(38,6,20,0.34)';
    ctx.fillRect(xx + rib - 2.2, y, Math.min(2, rw), h);
  }
  fade(ctx, x, y + h - h * 0.3, w, h * 0.3, '70,30,26', 0.42, true);
}

function paintMetalBarn(ctx: Ctx, b: BuildingDef, wallTop: number, roofTop: number): void {
  const { w, h } = b;
  const seed = Math.round(b.x + b.y);
  ribbedMetal(ctx, 0, wallTop, w, h - wallTop, b.walls, seed);
  footing(ctx, w, h, seed);
  wallFinish(ctx, w, wallTop, h, '');
  for (const x of [0, w - 9]) {
    rect(ctx, x, wallTop, 9, h - wallTop, '#fffaf0', 1.2);
    ctx.fillStyle = 'rgba(80,64,90,0.28)';
    ctx.fillRect(x + 6, wallTop + 1, 2.4, h - wallTop - 2);
  }
  // Big sliding door, rolled open with hay inside.
  const { x: dx, w: dw, h: dh, top: dTop, lanterns } = barnDoorway(b);
  barnInside(ctx, dx, dTop, dw, dh, seed);
  // The slid-back door panel, white like the trim, on its track.
  ctx.fillStyle = `rgba(${SHADE},0.4)`;
  ctx.fillRect(dx + dw - 2, dTop + 3, 41, dh - 3);
  ribbedMetal(ctx, dx + dw - 6, dTop, 40, dh, '#dfe2e6', seed + 4);
  ctx.strokeStyle = '#fffaf0';
  ctx.lineWidth = 3.4;
  ctx.strokeRect(dx + dw - 4.4, dTop + 1.6, 36.8, dh - 3.4);
  line(ctx, dx + dw - 3, dTop + dh - 3, dx + dw + 31, dTop + 3);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(dx + dw - 6, dTop, 40, dh);
  rect(ctx, dx - 7, dTop - 8, dw + 56, 7.4, '#fffaf0', 1.3);
  ctx.fillStyle = '#5a5560';
  ctx.fillRect(dx - 4, dTop - 2.6, dw + 50, 1.8);
  for (const px of [dx + dw + 4, dx + dw + 24]) rect(ctx, px, dTop - 4, 4, 7, '#5a5560', 0.8);
  // Lanterns either side.
  for (const lx of lanterns) {
    ctx.fillStyle = '#3a3036';
    ctx.fillRect(lx - 1, dTop + 6, 2, 5);
    ctx.beginPath();
    ctx.moveTo(lx - 6, dTop + 15);
    ctx.quadraticCurveTo(lx, dTop + 7, lx + 6, dTop + 15);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx, dTop + 16.4, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffeeb8';
    ctx.fill();
  }
  if (b.label) {
    const sw = Math.min(150, w - 40);
    const sy = Math.max(wallTop + 13, dTop - 41);
    ctx.fillStyle = `rgba(${SHADE},0.42)`;
    ctx.fillRect(w / 2 - sw / 2 + 2, sy + 3, sw, 28);
    rect(ctx, w / 2 - sw / 2, sy, sw, 28, '#fff8e8', 1.7);
    ctx.strokeStyle = 'rgba(184,56,44,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(w / 2 - sw / 2 + 3.2, sy + 3.2, sw - 6.4, 21.6);
    ctx.fillStyle = C.barnRed;
    ctx.font = '800 21px "Rokkitt", Rockwell, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, w / 2, sy + 15.4);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(0, wallTop, w, h - wallTop);
  barnRoof(ctx, w, roofTop - 10, wallTop + 4, b.roof, Math.max(2, Math.round(h / 110)), seed);
  // Round vents turning along the ridge.
  for (let i = 0; i < 3; i++) {
    const vy = roofTop + ((i + 1) / 4) * (wallTop - roofTop);
    ctx.fillStyle = `rgba(${SHADE},0.34)`;
    ctx.beginPath();
    ctx.ellipse(w / 2 + 7, vy + 3, 11, 6.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(w / 2 - 2.4, vy - 3, 1, w / 2, vy, 8);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#c7ced6');
    g.addColorStop(1, '#7c8494');
    ctx.beginPath();
    ctx.arc(w / 2, vy, 7.4, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(50,50,70,0.4)';
    ctx.lineWidth = 0.8;
    for (let a = 0; a < 6; a++) line(ctx, w / 2 + Math.cos(a) * 2, vy + Math.sin(a) * 2, w / 2 + Math.cos(a) * 6.6, vy + Math.sin(a) * 6.6);
  }
}

/** Through the big door: posts and rafters going back into the dark, hay, and light on the floor. */
export function barnInside(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#140d11');
  g.addColorStop(0.55, '#2c1b17');
  g.addColorStop(1, '#5a3b27');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // Back wall, with daylight at the cracks.
  const bx = x + w * 0.2;
  const bw = w * 0.6;
  const by = y + h * 0.12;
  const bh = h * 0.56;
  ctx.fillStyle = '#23161a';
  ctx.fillRect(bx, by, bw, bh);
  for (let i = 1; i < 9; i++) {
    ctx.fillStyle = `rgba(255,214,140,${0.1 + hash2(i, 1, seed) * 0.3})`;
    ctx.fillRect(bx + (i * bw) / 9, by + 3, 0.8, bh - 6);
  }
  ctx.strokeStyle = '#4b3022';
  ctx.lineWidth = 3;
  line(ctx, x, y, bx, by);
  line(ctx, x + w, y, bx + bw, by);
  line(ctx, bx, by, bx, by + bh);
  line(ctx, bx + bw, by, bx + bw, by + bh);
  line(ctx, bx, by, bx + bw, by);
  // Hay, loose and heaped.
  const top = (t: number) => y + h - h * (0.16 + 0.2 * Math.sin(t * Math.PI) + 0.07 * Math.sin(t * 9 + seed));
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  for (let i = 0; i <= 16; i++) ctx.lineTo(x + (i / 16) * w, top(i / 16));
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  const hay = ctx.createLinearGradient(x, y + h * 0.6, x + w * 0.3, y + h);
  hay.addColorStop(0, '#f0cf73');
  hay.addColorStop(1, '#a9782d');
  ctx.fillStyle = hay;
  ctx.fill();
  ctx.lineWidth = 0.9;
  for (let i = 0; i < w * 1.2; i++) {
    const t = hash2(i, 5, seed);
    const yy = top(t) + hash2(i, 6, seed) ** 1.5 * h * 0.34;
    const a = -0.5 + (hash2(i, 7, seed) - 0.5) * 2;
    ctx.strokeStyle = ['rgba(255,236,160,0.8)', 'rgba(140,92,34,0.7)', 'rgba(226,182,84,0.9)'][i % 3];
    line(ctx, x + t * w, yy, x + t * w + Math.cos(a) * 6, yy + Math.sin(a) * 4);
  }
  // Shade from the lintel and jambs.
  fade(ctx, x, y, w, h * 0.3, '8,5,10', 0.7);
  const s = ctx.createLinearGradient(x, 0, x + w, 0);
  s.addColorStop(0, 'rgba(8,5,10,0.5)');
  s.addColorStop(0.2, 'rgba(8,5,10,0)');
  s.addColorStop(0.86, 'rgba(8,5,10,0)');
  s.addColorStop(1, 'rgba(8,5,10,0.4)');
  ctx.fillStyle = s;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = '#fffaf0';
  ctx.lineWidth = 3;
  line(ctx, x - 1, y + h, x - 1, y);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
}

/** Standing-seam metal roof seen from above, running down either side of the ridge, with skylights. */
function barnRoof(ctx: Ctx, w: number, y0: number, y1: number, color: string, skylights: number, seed: number): void {
  const x0 = -10;
  const W = w + 20;
  const H = y1 - y0;
  ctx.fillStyle = `rgba(${SHADE},0.42)`;
  ctx.fillRect(0, y1, w, 6);
  fade(ctx, 0, y1 + 6, w, 15, SHADE, 0.36);
  // Seams run from ridge to eave, so across the screen on each slope.
  const pan = 10;
  for (const side of [-1, 1]) {
    const sx = side < 0 ? x0 : w / 2;
    const tones = ramp([darker(color, 0.3), color, lighter(color, 0.42)].map(rgbHex));
    for (let j = 0; j * pan < H; j++) {
      const yy = y0 + j * pan;
      const hh = Math.min(pan, y1 - yy);
      const v = hash2(j, side + 4, seed);
      ctx.fillStyle = tones((side < 0 ? 0.64 : 0.36) + (v - 0.5) * 0.15);
      ctx.fillRect(sx, yy, W / 2, hh + 0.4);
      ctx.fillStyle = 'rgba(20,20,44,0.3)';
      ctx.fillRect(sx, yy + hh - 1.3, W / 2, 1.2);
      ctx.fillStyle = `rgba(255,255,255,${side < 0 ? 0.42 : 0.2})`;
      ctx.fillRect(sx, yy, W / 2, 1);
      if (v > 0.6) {
        const from = sx + (side < 0 ? 0 : (W / 2) * v * 0.4);
        const len = (W / 2) * (0.3 + v * 0.3);
        const g = ctx.createLinearGradient(from, 0, from + len, 0);
        g.addColorStop(side < 0 ? 0 : 1, 'rgba(150,86,50,0.26)');
        g.addColorStop(side < 0 ? 1 : 0, 'rgba(150,86,50,0)');
        ctx.fillStyle = g;
        ctx.fillRect(from, yy + 2 + v * 4, len, 2);
      }
    }
  }
  // A long shine on the lit slope, and the far slope falling away.
  const g = ctx.createLinearGradient(x0, 0, x0 + W, 0);
  g.addColorStop(0, 'rgba(255,246,220,0)');
  g.addColorStop(0.2, 'rgba(255,246,220,0.34)');
  g.addColorStop(0.34, 'rgba(255,246,220,0.05)');
  g.addColorStop(0.49, 'rgba(255,246,220,0.26)');
  g.addColorStop(0.51, `rgba(${SHADE},0.2)`);
  g.addColorStop(1, `rgba(${SHADE},0.34)`);
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, W, H);
  // Skylight strips down each slope.
  for (let i = 0; i < skylights; i++) {
    const yy = y0 + ((i + 0.5) / skylights) * H - 5;
    for (const sx of [w * 0.26, w * 0.74]) {
      ctx.fillStyle = `rgba(${SHADE},0.3)`;
      ctx.fillRect(sx - 12, yy + 1, 28, 11);
      rect(ctx, sx - 14, yy, 28, 10, sx < w / 2 ? '#eef6f6' : '#c5d3dc', 1);
      ctx.fillStyle = 'rgba(120,160,190,0.4)';
      for (let k = 1; k < 4; k++) ctx.fillRect(sx - 14 + k * 7, yy + 1, 1, 8);
    }
  }
  // Ridge cap.
  rect(ctx, w / 2 - 4, y0, 8, H, '#cfd6df', 1.1);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(w / 2 - 3.2, y0 + 1, 2.4, H - 2);
  ctx.fillStyle = 'rgba(50,50,80,0.36)';
  ctx.fillRect(w / 2 + 1.6, y0 + 1, 2, H - 2);
  // Fascia.
  rect(ctx, x0, y1 - 6, W, 6.4, '#fffaf0', 1.3);
  ctx.fillStyle = 'rgba(80,64,90,0.3)';
  ctx.fillRect(x0 + 1, y1 - 2.2, W - 2, 2);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x0, y0, W, H);
}

/** Snow on the roof (and nowhere else), laid over the painted building as it builds up. */
function paintSnow(ctx: Ctx, b: BuildingDef): void {
  const { w, h, wall } = b;
  const barn = b.style === 'barn';
  const over = barn || b.gable === 'front' ? 10 : b.style === 'coop' ? 5 : 12;
  const top = -wall * 0.15 - (barn ? 10 : 0);
  const bottom = h - wall + (barn ? -3 : 1);
  const seed = Math.round(b.x + b.y);
  const front = b.gable === 'front';
  const gH = front ? Math.min(w * 0.3, (h - wall + wall * 0.15) * 0.75 + 10) : 0;
  ctx.beginPath();
  ctx.moveTo(-over, top - 2);
  ctx.lineTo(w + over, top - 2);
  ctx.lineTo(w + over, bottom);
  if (front) ctx.lineTo(w / 2, h - wall - gH - 5);
  else
    for (let x = w + over; x > -over; x -= 7) {
      const d = 1.5 + hash2(Math.round(x), 2, seed) * 5;
      ctx.quadraticCurveTo(x - 1, bottom + d, x - 3.5, bottom + d * 0.8);
      ctx.quadraticCurveTo(x - 6, bottom + d * 0.6, x - 7, bottom + 0.5);
    }
  ctx.lineTo(-over, bottom);
  ctx.closePath();
  const g = barn || front ? ctx.createLinearGradient(-over, 0, w + over, 0) : ctx.createLinearGradient(0, top, 0, bottom);
  const ridge = barn || front ? 0.5 : 0.42;
  g.addColorStop(0, barn || front ? '#f4f8fd' : '#d3deec');
  g.addColorStop(ridge - 0.01, barn || front ? '#ffffff' : '#c6d4e6');
  g.addColorStop(ridge + 0.01, barn || front ? '#cbd8e8' : '#ffffff');
  g.addColorStop(1, barn || front ? '#b9c8dd' : '#e4ecf5');
  ctx.fillStyle = g;
  ctx.fill();
  // Drifted and sunk a little, not a clean sheet.
  ctx.save();
  ctx.clip();
  for (let i = 0; i < (w * (bottom - top)) / 420; i++) {
    const x = hash2(i, 1, seed) * (w + over * 2) - over;
    const y = top + hash2(i, 3, seed) * (bottom - top);
    const rx = 16 + hash2(i, 4, seed) * 34;
    const ry = 2.5 + hash2(i, 5, seed) * 6;
    // Two passes, the outer one fainter, so the edges melt.
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(150,172,204,0.07)';
    for (const k of [1, 0.6]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx * k, ry * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  // The porch roof gets its share.
  const deck = porchSpan(b);
  if (deck) {
    const [p0, p1] = deck;
    ctx.beginPath();
    ctx.moveTo(p0 + 7, h - 64);
    ctx.lineTo(p1 - 7, h - 64);
    ctx.lineTo(p1 + 3, h - 46);
    for (let x = p1 + 3; x > p0 - 3; x -= 7) {
      const d = 1 + hash2(Math.round(x), 6, seed) * 3.4;
      ctx.quadraticCurveTo(x - 1, h - 46 + d, x - 3.5, h - 46 + d * 0.8);
      ctx.quadraticCurveTo(x - 6, h - 46 + d * 0.6, x - 7, h - 46);
    }
    ctx.closePath();
    const pg = ctx.createLinearGradient(0, h - 64, 0, h - 44);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(1, '#dde7f2');
    ctx.fillStyle = pg;
    ctx.fill();
  }
}

export class BuildingSprites {
  private sprites = new Map<string, Sprite>();
  private winter = false;
  constructor(private scale: number) {}

  setScale(s: number): void {
    if (Math.abs(s - this.scale) > 0.01) {
      this.scale = s;
      this.sprites.clear();
    }
  }

  /** The window boxes change for the winter. */
  setSeason(s: SeasonName): void {
    if (this.winter === (s === 'winter')) return;
    this.winter = s === 'winter';
    this.clear();
  }

  /** Forget them all, to be painted again when next seen. */
  clear(): void {
    this.sprites.clear();
  }

  get(b: BuildingDef, snow = false): Sprite {
    const key = snow ? `${b.id}:snow` : b.id;
    let s = this.sprites.get(key);
    if (!s) {
      const pad = 30;
      const top = b.wall * 0.15 + 60;
      const w = b.w + pad * 2;
      const h = b.h + top + 20;
      const k = this.scale;
      const { c, ctx } = makeCanvas(w * k, h * k);
      ctx.scale(k, k);
      ctx.translate(pad, top);
      if (snow) paintSnow(ctx, b);
      else paintBuilding(ctx, b, this.winter);
      s = { canvas: c, ax: pad, ay: top, w, h, scale: k };
      this.sprites.set(key, s);
    }
    return s;
  }
}

export function drawBuilding(ctx: Ctx, sprites: BuildingSprites, b: BuildingDef, alpha = 1, snow = 0): void {
  const s = sprites.get(b);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(s.canvas, b.x - s.ax, b.y - s.ay, s.w, s.h);
  if (snow > 0.02) {
    ctx.globalAlpha = alpha * Math.min(1, snow);
    ctx.drawImage(sprites.get(b, true).canvas, b.x - s.ax, b.y - s.ay, s.w, s.h);
  }
  ctx.restore();
}
