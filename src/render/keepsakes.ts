import { hash2 } from '../core/math';
import { C } from './palette';

/**
 * Things Natalie and Jay make on their adventures, in the same storybook style as the rest: ink
 * outlines, flat fills, drawn at their ground point. `k` is how far along it is (0..1) while
 * they're still at it; 1 once it's done.
 */
type Ctx = CanvasRenderingContext2D;

function fs(ctx: Ctx, fill: string, lw = 1): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,30,20,0.18)';
  ctx.fill();
}

const STONES = ['#b9b1a4', '#9c8f80', '#cfc6b6', '#8e8478', '#b4a58e', '#a69c8d', '#c4b9a5'];

/** A stack of creek rocks, flattest at the bottom, a little lean to it. */
export function drawRockTower(ctx: Ctx, x: number, y: number, stones: number): void {
  const n = Math.max(1, stones);
  shadow(ctx, x + 2, y + 1, 15, 4);
  let top = y;
  for (let i = 0; i < n; i++) {
    const w = 13 - i * 1.3 + hash2(i, 3, 5) * 2;
    const h = 4.2 + hash2(i, 4, 5) * 1.4;
    const lean = Math.sin(i * 1.7) * 1.6 + i * 0.35;
    ctx.beginPath();
    ctx.ellipse(x + lean, top - h, w, h, 0, 0, Math.PI * 2);
    fs(ctx, STONES[i % STONES.length], 1.1);
    ctx.beginPath();
    ctx.ellipse(x + lean - w * 0.3, top - h * 1.45, w * 0.35, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    top -= h * 1.75;
  }
}

/** A bark-and-twig house at the oak's roots: grows a door, a moss roof, a pebble path, a fence. */
export function drawFairyHouse(ctx: Ctx, x: number, y: number, times: number, k = 1): void {
  shadow(ctx, x, y + 1, 20, 5);
  const level = Math.min(4, times) + (k < 1 ? k : 0);
  // Walls: bark slabs.
  ctx.beginPath();
  ctx.rect(x - 11, y - 16 * Math.min(1, k * 2), 22, 16 * Math.min(1, k * 2));
  fs(ctx, '#8a6340', 1.1);
  if (k < 0.5) return;
  // Moss roof.
  ctx.beginPath();
  ctx.moveTo(x - 15, y - 15);
  ctx.lineTo(x, y - 28);
  ctx.lineTo(x + 15, y - 15);
  ctx.closePath();
  fs(ctx, level >= 1.5 ? '#6f9a3c' : '#6b4a2e', 1.1);
  // A bark door with an acorn-cap knob.
  ctx.beginPath();
  ctx.moveTo(x - 4, y);
  ctx.lineTo(x - 4, y - 8);
  ctx.quadraticCurveTo(x, y - 12, x + 4, y - 8);
  ctx.lineTo(x + 4, y);
  fs(ctx, '#4e3420', 0.9);
  ctx.fillStyle = '#c99a4a';
  ctx.fillRect(x + 1.5, y - 5, 1.6, 1.6);
  // A round window.
  ctx.beginPath();
  ctx.arc(x + 8, y - 10, 2.4, 0, Math.PI * 2);
  fs(ctx, '#f2df9a', 0.8);
  if (level >= 2) {
    // Pebble path.
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(x + 2 + i * 3, y + 4 + i * 3, 2.2, 1.3, 0, 0, Math.PI * 2);
      fs(ctx, STONES[i], 0.6);
    }
  }
  if (level >= 3) {
    // A twig fence round a garden of one flower.
    ctx.strokeStyle = '#6b4a2e';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 24 + i * 4, y + 2);
      ctx.lineTo(x - 24 + i * 4, y - 5);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x - 25, y - 3);
    ctx.lineTo(x - 11, y - 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 18, y - 7, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#f28aa0';
    ctx.fill();
  }
  if (level >= 4) {
    // A bottle-cap chimney.
    ctx.beginPath();
    ctx.rect(x + 5, y - 27, 4, 6);
    fs(ctx, '#c94a3a', 0.8);
  }
}

/** A lean-to of long sticks against a low branch: it fills in as they build it. */
export function drawStickFort(ctx: Ctx, x: number, y: number, k = 1): void {
  shadow(ctx, x, y + 2, 34, 8);
  // The ridge pole on two forked uprights.
  ctx.strokeStyle = '#5b3d24';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 26, y);
  ctx.lineTo(x - 24, y - 30);
  ctx.moveTo(x + 26, y);
  ctx.lineTo(x + 24, y - 30);
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x - 30, y - 30);
  ctx.lineTo(x + 30, y - 31);
  ctx.stroke();
  // Sticks leaned along the ridge, as many as they've got to.
  const n = Math.round(16 * k);
  for (let i = 0; i < n; i++) {
    const t = i / 15;
    const tx = x - 26 + t * 52;
    const dx = (hash2(i, 1, 9) - 0.5) * 6;
    ctx.strokeStyle = i % 3 ? '#7a5434' : '#916644';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(tx + dx, y - 31);
    ctx.lineTo(tx + dx + 8, y + 4);
    ctx.stroke();
  }
  if (k >= 1) {
    // The dark doorway, and a sign.
    ctx.beginPath();
    ctx.moveTo(x - 6, y + 3);
    ctx.lineTo(x - 2, y - 14);
    ctx.lineTo(x + 6, y - 14);
    ctx.lineTo(x + 10, y + 3);
    ctx.fillStyle = 'rgba(40,26,14,0.75)';
    ctx.fill();
    ctx.save();
    ctx.translate(x + 30, y - 6);
    ctx.rotate(0.12);
    ctx.fillStyle = '#c9a774';
    ctx.fillRect(-9, -5, 18, 9);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-9, -5, 18, 9);
    ctx.fillStyle = '#5b3d24';
    ctx.font = 'bold 5px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N + J', 0, 1.6);
    ctx.restore();
  }
}

/** Stick drawings scratched in the packed dirt: a family holding hands, a sun, hopscotch, cats. */
export function drawDirtArt(ctx: Ctx, x: number, y: number, k = 1): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(92,58,32,0.62)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const parts = Math.ceil(5 * k);
  // The family, holding hands, tallest to smallest.
  if (parts >= 1) {
    const hs = [15, 14, 12, 10, 9];
    let fx = x - 38;
    for (let i = 0; i < hs.length; i++) {
      const h = hs[i];
      const by = y + 6;
      ctx.beginPath();
      ctx.arc(fx, by - h - 3, 3, 0, Math.PI * 2);
      ctx.moveTo(fx, by - h);
      ctx.lineTo(fx, by - 4);
      ctx.moveTo(fx, by - 4);
      ctx.lineTo(fx - 3, by);
      ctx.moveTo(fx, by - 4);
      ctx.lineTo(fx + 3, by);
      ctx.moveTo(fx - 5, by - h + 5);
      ctx.lineTo(fx + 5, by - h + 5);
      ctx.stroke();
      fx += 10;
    }
  }
  if (parts >= 2) {
    // A sun with rays.
    ctx.beginPath();
    ctx.arc(x + 24, y - 14, 5, 0, Math.PI * 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.moveTo(x + 24 + Math.cos(a) * 7, y - 14 + Math.sin(a) * 7);
      ctx.lineTo(x + 24 + Math.cos(a) * 10, y - 14 + Math.sin(a) * 10);
    }
    ctx.stroke();
  }
  if (parts >= 3) {
    // Hopscotch.
    const hx = x + 10;
    const hy = y + 12;
    for (let i = 0; i < 4; i++) ctx.strokeRect(hx + i * 8, hy, 8, 7);
    ctx.strokeRect(hx + 32, hy - 4, 8, 7);
    ctx.strokeRect(hx + 32, hy + 3, 8, 7);
  }
  if (parts >= 4) {
    // Cats: a round head with two ears, three times.
    for (let i = 0; i < 3; i++) {
      const cx = x - 30 + i * 12;
      const cy = y + 18;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
      ctx.moveTo(cx - 3, cy - 2);
      ctx.lineTo(cx - 2.4, cy - 5.6);
      ctx.lineTo(cx - 0.6, cy - 3.2);
      ctx.moveTo(cx + 3, cy - 2);
      ctx.lineTo(cx + 2.4, cy - 5.6);
      ctx.lineTo(cx + 0.6, cy - 3.2);
      ctx.stroke();
    }
  }
  if (parts >= 5) {
    ctx.fillStyle = 'rgba(92,58,32,0.62)';
    ctx.font = 'bold 8px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N + J', x - 18, y - 16);
  }
  ctx.restore();
}

/** Wildflowers in a mason jar. */
export function drawFlowerJar(ctx: Ctx, x: number, y: number): void {
  shadow(ctx, x, y + 1, 6, 2);
  const cols = ['#f2c53d', '#b9a0f0', '#e2486a', '#f2c53d', '#ffffff', '#b9a0f0', '#e98a3a'];
  ctx.strokeStyle = '#4f7d32';
  ctx.lineWidth = 1;
  for (let i = 0; i < cols.length; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.28;
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + Math.cos(a) * 13, y - 8 + Math.sin(a) * 13);
    ctx.stroke();
  }
  for (let i = 0; i < cols.length; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.28;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 13, y - 8 + Math.sin(a) * 13, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = cols[i];
    ctx.fill();
  }
  // The jar.
  ctx.beginPath();
  ctx.roundRect(x - 5, y - 11, 10, 11, 2);
  ctx.fillStyle = 'rgba(200,228,236,0.75)';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#c9b89a';
  ctx.fillRect(x - 5.5, y - 12.5, 11, 2.5);
}

/** A heap of raked leaves under the big tree. */
export function drawLeafPile(ctx: Ctx, x: number, y: number, k = 1, clock = 0): void {
  const s = 0.45 + 0.55 * k;
  shadow(ctx, x, y + 1, 30 * s, 7 * s);
  ctx.beginPath();
  ctx.ellipse(x, y - 6 * s, 28 * s, 12 * s, 0, Math.PI, 0);
  ctx.lineTo(x + 28 * s, y);
  ctx.lineTo(x - 28 * s, y);
  ctx.closePath();
  fs(ctx, '#c9772f', 1.1);
  const cols = ['#e3a23a', '#b94a2a', '#d9862e', '#8f5a2a', '#efc04a'];
  for (let i = 0; i < 26; i++) {
    const px = x + (hash2(i, 1, 3) - 0.5) * 50 * s;
    const py = y - hash2(i, 2, 3) * 16 * s;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(hash2(i, 3, 3) * 6 + Math.sin(clock + i) * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 1.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = cols[i % cols.length];
    ctx.fill();
    ctx.restore();
  }
}

/** What a kid carries on an adventure. */
export type KidThing = 'jar' | 'fireflies' | 'flowers' | 'stick' | 'paper';

/** A kid's thing at their front hand (already in the person's facing frame). */
export function drawKidThing(ctx: Ctx, what: KidThing, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  if (what === 'jar' || what === 'fireflies') {
    // Hanging from the hand by the lid.
    ctx.translate(0, 8);
    const glow = what === 'fireflies' ? 1 : 0;
    if (glow > 0) {
      const g = ctx.createRadialGradient(0, -3, 0, 0, -3, 12);
      g.addColorStop(0, `rgba(250,240,150,${0.55 * glow})`);
      g.addColorStop(1, 'rgba(250,240,150,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-12, -15, 24, 24);
      for (let i = 0; i < 3; i++) {
        const on = Math.sin(clock * 3 + i * 2.1) > 0;
        if (!on) continue;
        ctx.beginPath();
        ctx.arc(-2 + i * 2, -4 + (i % 2) * 2, 0.9, 0, Math.PI * 2);
        ctx.fillStyle = '#fff6a0';
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.roundRect(-3.5, -8, 7, 8, 1.5);
    ctx.fillStyle = 'rgba(200,228,236,0.55)';
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else if (what === 'flowers') {
    const cols = ['#f2c53d', '#b9a0f0', '#e2486a'];
    ctx.strokeStyle = '#4f7d32';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(1 + i * 2.5, -8 - (i % 2) * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1 + i * 2.5, -8 - (i % 2) * 2, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = cols[i];
      ctx.fill();
    }
  } else if (what === 'stick') {
    ctx.strokeStyle = '#6b4a2e';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.lineTo(10, 6);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(-1, -7, 9, 7);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-1, -7, 9, 7);
    ctx.strokeStyle = '#e2486a';
    ctx.beginPath();
    ctx.moveTo(1, -2);
    ctx.lineTo(4, -5);
    ctx.lineTo(6, -3);
    ctx.stroke();
  }
  ctx.restore();
}

/** A small, lumpy Texas snowman: three balls (two, if the snow ran out), pebble face, stick arms. */
export function drawSnowman(ctx: Ctx, x: number, y: number, k = 1): void {
  shadow(ctx, x, y + 1, 14, 4);
  const balls: [number, number][] = [
    [11, 0],
    [8, 0.4],
    [6, 0.75],
  ];
  let top = y;
  const n = k < 0.35 ? 1 : k < 0.75 ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const r = balls[i][0] * (i === n - 1 && k < 1 ? 0.7 + 0.3 * Math.min(1, (k - balls[i][1]) * 3) : 1);
    ctx.beginPath();
    ctx.arc(x + (i === 1 ? 0.8 : 0), top - r, r, 0, Math.PI * 2);
    fs(ctx, '#f6f8fb', 1.1);
    ctx.beginPath();
    ctx.arc(x - r * 0.35, top - r * 1.35, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
    top -= r * 1.8;
  }
  if (n < 3) return;
  const hy = top + 6;
  ctx.fillStyle = C.ink;
  ctx.fillRect(x - 2.6, hy - 1.5, 1.4, 1.4);
  ctx.fillRect(x + 1.4, hy - 1.5, 1.4, 1.4);
  // A carrot nose (Grandpa's), and pebble buttons.
  ctx.beginPath();
  ctx.moveTo(x, hy + 0.6);
  ctx.lineTo(x + 6, hy + 1.6);
  ctx.lineTo(x, hy + 2.4);
  ctx.closePath();
  ctx.fillStyle = '#f08a24';
  ctx.fill();
  for (let i = 0; i < 2; i++) ctx.fillRect(x - 0.7, y - 22 - i * 5, 1.5, 1.5);
  ctx.strokeStyle = '#6b4a2e';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 24);
  ctx.lineTo(x - 15, y - 31);
  ctx.moveTo(x - 12, y - 28.5);
  ctx.lineTo(x - 13, y - 32);
  ctx.moveTo(x + 7, y - 24);
  ctx.lineTo(x + 15, y - 29);
  ctx.stroke();
}
