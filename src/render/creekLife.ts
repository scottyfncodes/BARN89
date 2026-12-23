import { hash2, type Vec } from '../core/math';
import type { Pt } from '../world/mapTypes';
import { blobPoints } from '../world/organic';
import { C } from './palette';
import { traceOutline, tracePath } from './terrain';

/**
 * The little creek things and the hens' leavings, in the same storybook style as the rest: ink
 * outlines, flat fills. Everything is drawn at its ground point.
 */
type Ctx = CanvasRenderingContext2D;

function fs(ctx: Ctx, fill: string, lw = 1): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** Water over the red rocks once it has rained: wider and faster the wetter it is. */
export function drawRunningCreek(ctx: Ctx, lines: Pt[][], wet: number, clock: number): void {
  if (wet < 0.04) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pl of lines) {
    ctx.beginPath();
    tracePath(ctx, pl);
    ctx.strokeStyle = `rgba(63,147,189,${0.35 + wet * 0.45})`;
    ctx.lineWidth = 5 + wet * 21;
    ctx.stroke();
    ctx.strokeStyle = `rgba(95,182,214,${0.4 + wet * 0.45})`;
    ctx.lineWidth = 3 + wet * 14;
    ctx.stroke();
    // Glints sliding downstream.
    ctx.setLineDash([3, 22, 6, 31]);
    ctx.lineDashOffset = -clock * (20 + wet * 50);
    ctx.strokeStyle = `rgba(235,248,252,${0.25 + wet * 0.5})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** A shallow pool in the creek bed, tadpoles and all. They dart off when someone's close. */
export function drawPool(ctx: Ctx, p: { x: number; y: number; rx: number; ry: number }, clock: number, near: Vec | null, wet: number): void {
  const grow = 1 + wet * 0.35;
  const rx = p.rx * grow;
  const ry = p.ry * grow;
  ctx.save();
  ctx.beginPath();
  traceOutline(ctx, blobPoints(p.x, p.y + 1.5, rx + 5, ry + 4, p.x));
  ctx.fillStyle = 'rgba(120,64,36,0.55)';
  ctx.fill();
  ctx.beginPath();
  traceOutline(ctx, blobPoints(p.x, p.y, rx * 1.05, ry * 1.05, p.x));
  ctx.fillStyle = '#76aab4';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(p.x - rx * 0.25, p.y - ry * 0.2, rx * 0.4, ry * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(214,238,244,0.45)';
  ctx.fill();
  const scared = near ? Math.max(0, 1 - Math.hypot(near.x - p.x, near.y - p.y) / (p.rx + 60)) : 0;
  ctx.fillStyle = '#3a3a2a';
  ctx.strokeStyle = '#3a3a2a';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 8; i++) {
    const a = clock * (0.5 + hash2(i, 3, 7) * 0.6) * (i % 2 ? 1 : -1) + i * 0.8;
    let x = p.x + Math.cos(a) * rx * (0.25 + hash2(i, 4, 7) * 0.5);
    let y = p.y + Math.sin(a * 1.3) * ry * 0.55;
    if (scared > 0 && near) {
      // Off to the far side in a wriggling hurry.
      const dx = x - near.x;
      const dy = y - near.y;
      const d = Math.hypot(dx, dy) || 1;
      x += (dx / d) * rx * 0.5 * scared;
      y += (dy / d) * ry * 0.4 * scared;
    }
    const dir = Math.cos(a) > 0 ? -1 : 1;
    const wig = Math.sin(clock * (14 + scared * 20) + i) * 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.7, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + dir * 1.5, y);
    ctx.quadraticCurveTo(x + dir * 3.5, y + wig, x + dir * 5.5, y - wig * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

/** One of the flat stepping stones across the creek. */
export function drawStone(ctx: Ctx, s: Vec, i: number): void {
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 1.5, 7.5, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,30,20,0.3)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, 7, 3.8, (i % 2 ? 0.2 : -0.15), 0, Math.PI * 2);
  fs(ctx, i === 2 ? '#a9a39a' : '#bdb6aa', 0.9);
  ctx.beginPath();
  ctx.ellipse(s.x - 2, s.y - 1, 3, 1.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fill();
}

/** A flat rock on the bank; tipped up on its edge for a moment after you turn it over. */
export function drawRock(ctx: Ctx, r: Vec, flipped: number): void {
  if (flipped > 0) {
    // A dark damp patch where it sat, and the rock leaning beside it, underside showing.
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 9, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#6b3d22';
    ctx.fill();
    ctx.save();
    ctx.translate(r.x + 11, r.y - 4);
    ctx.rotate(-0.9);
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2);
    fs(ctx, '#77706a', 1);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.ellipse(r.x + 1, r.y + 2, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,30,20,0.25)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r.x - 9, r.y + 1);
  ctx.quadraticCurveTo(r.x - 8, r.y - 5, r.x, r.y - 5.5);
  ctx.quadraticCurveTo(r.x + 9, r.y - 5, r.x + 9.5, r.y + 1);
  ctx.quadraticCurveTo(r.x, r.y + 4, r.x - 9, r.y + 1);
  fs(ctx, '#a79f92', 1);
  ctx.beginPath();
  ctx.ellipse(r.x - 2.5, r.y - 3, 3.4, 1.2, -0.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
}

/** Something just showing in the bank: a little hump of turned earth, and a glint now and then. */
export function drawDigSpot(ctx: Ctx, d: Vec, washed: boolean, clock: number, i: number): void {
  ctx.beginPath();
  ctx.ellipse(d.x, d.y, washed ? 11 : 8, washed ? 5 : 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = washed ? 'rgba(150,80,44,0.65)' : 'rgba(120,72,40,0.45)';
  ctx.fill();
  ctx.fillStyle = 'rgba(80,46,26,0.6)';
  for (let k = 0; k < 4; k++) ctx.fillRect(d.x - 6 + k * 4, d.y - 1 + (k % 2), 2, 1.4);
  const g = (clock * 0.45 + i * 0.37) % 1;
  if (g < 0.16) {
    const a = Math.sin((g / 0.16) * Math.PI);
    ctx.save();
    ctx.translate(d.x + 2, d.y - 2);
    ctx.fillStyle = `rgba(255,250,225,${0.9 * a})`;
    ctx.beginPath();
    ctx.moveTo(0, -4 * a);
    ctx.lineTo(0.9, 0);
    ctx.lineTo(0, 4 * a);
    ctx.lineTo(-0.9, 0);
    ctx.closePath();
    ctx.moveTo(-4 * a, 0);
    ctx.lineTo(0, 0.9);
    ctx.lineTo(4 * a, 0);
    ctx.lineTo(0, -0.9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** A frog on the bank (or mid-hop), throat puffing when it croaks. Under water, only its eyes. */
export function drawFrog(ctx: Ctx, x: number, y: number, z: number, faceX: number, state: 'sit' | 'hop' | 'under', croak: number): void {
  ctx.save();
  ctx.translate(x, y);
  if (state === 'under') {
    ctx.fillStyle = '#5b8a3a';
    for (const ex of [-2.2, 2.2]) {
      ctx.beginPath();
      ctx.arc(ex, -0.5, 1.4, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.ellipse(0, 1, 5.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fill();
  ctx.translate(0, -z);
  ctx.scale(faceX, 1);
  ctx.lineJoin = 'round';
  const hop = state === 'hop';
  // Back legs: folded when sitting, flung out behind mid-hop.
  ctx.beginPath();
  if (hop) {
    ctx.moveTo(-3, -2);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-11, -1);
  } else {
    ctx.moveTo(-4, -1);
    ctx.quadraticCurveTo(-7, -4, -3, -1);
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = '#6a9a3e';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (croak > 0) {
    ctx.beginPath();
    ctx.arc(3, -1.5, 2.4 + Math.sin(croak * 20) * 0.6, 0, Math.PI * 2);
    fs(ctx, '#f1e6a8', 0.7);
  }
  ctx.beginPath();
  ctx.ellipse(0, -3, hop ? 6 : 5, hop ? 2.6 : 3.2, hop ? -0.2 : -0.1, 0, Math.PI * 2);
  fs(ctx, '#6a9a3e', 1);
  for (const ex of [1.6, 4]) {
    ctx.beginPath();
    ctx.arc(ex, -5.6, 1.5, 0, Math.PI * 2);
    fs(ctx, '#7aae49', 0.7);
    ctx.beginPath();
    ctx.arc(ex + 0.3, -5.8, 0.6, 0, Math.PI * 2);
    ctx.fillStyle = C.ink;
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(40,70,20,0.5)';
  ctx.fillRect(-2.5, -4.4, 1.2, 1);
  ctx.fillRect(-0.5, -3.2, 1, 0.9);
  ctx.restore();
}

/** What was under the rock, making off. */
export function drawScuttle(ctx: Ctx, kind: string, x: number, y: number, faceX: number, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (kind) {
    case 'crawdad': {
      // Backing away, claws up and open.
      ctx.scale(faceX, 1);
      const snip = Math.sin(clock * 10) * 0.25;
      ctx.beginPath();
      ctx.ellipse(0, -2, 5, 2.2, 0, 0, Math.PI * 2);
      fs(ctx, '#b4432c', 0.8);
      ctx.beginPath();
      ctx.moveTo(-5, -2);
      ctx.lineTo(-8, -3.5);
      ctx.lineTo(-8, -0.5);
      ctx.closePath();
      fs(ctx, '#a33a26', 0.7);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(4.5, -3 + s * 1.2);
        ctx.rotate(-0.9 + s * 0.2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(4, 0);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(5.5, -0.8 - snip, 2, 1, -0.4, 0, Math.PI * 2);
        fs(ctx, '#c24d33', 0.7);
        ctx.beginPath();
        ctx.ellipse(5.5, 0.8 + snip, 2, 0.9, 0.4, 0, Math.PI * 2);
        fs(ctx, '#c24d33', 0.7);
        ctx.restore();
      }
      ctx.fillStyle = C.ink;
      ctx.fillRect(3.5, -4, 0.9, 0.9);
      break;
    }
    case 'skink': {
      ctx.scale(faceX, 1);
      const w = Math.sin(clock * 30) * 1.2;
      ctx.beginPath();
      ctx.moveTo(6, -1);
      ctx.quadraticCurveTo(0, -2.5 + w, -5, -1);
      ctx.strokeStyle = '#6b5236';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, -1);
      ctx.quadraticCurveTo(-9, -1 - w, -13, -0.5);
      ctx.strokeStyle = '#3f7fd0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }
    case 'worm': {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const px = -6 + i * 1.5;
        const py = -1 + Math.sin(clock * 4 + i * 0.9) * 1.2;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.strokeStyle = '#c87a78';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    }
    case 'rolyPoly': {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-5 + i * 3.4 + hash2(i, 1, 3) * 1.5, -1 + hash2(i, 2, 3) * 2, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = '#5c5f66';
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

/** Rings spreading on the water: a frog's plop, or rain. */
export function drawRipple(ctx: Ctx, x: number, y: number, t: number, big: boolean): void {
  const k = t / 1.4;
  const r = (big ? 4 : 2) + k * (big ? 16 : 8);
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(240,250,255,${(1 - k) * (big ? 0.85 : 0.55)})`;
  ctx.lineWidth = big ? 1.4 : 1;
  ctx.stroke();
}

/** An egg lying in the grass where a hen left it. */
export function drawEgg(ctx: Ctx, x: number, y: number, brown: boolean): void {
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 1, 4.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y - 2.6, 3, 3.9, 0.3, 0, Math.PI * 2);
  fs(ctx, brown ? '#d9a877' : '#fbf6ea', 0.9);
  ctx.beginPath();
  ctx.ellipse(x - 1, y - 3.8, 0.9, 1.4, 0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fill();
}

/** A long grey-blue feather on the bank. */
export function drawFeather(ctx: Ctx, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y - 1);
  ctx.rotate(-0.35);
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.quadraticCurveTo(-2, -4.5, 9, -1);
  ctx.quadraticCurveTo(-1, 3, -10, 0);
  fs(ctx, '#9db0c2', 0.9);
  ctx.beginPath();
  ctx.moveTo(-12, 0.5);
  ctx.lineTo(9, -1);
  ctx.strokeStyle = '#f3f1ea';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

/** Scratch grains on the ground. */
export function drawFeed(ctx: Ctx, x: number, y: number, left: number): void {
  const n = Math.ceil(Math.min(1, left / 4) * 18);
  ctx.fillStyle = '#e8c56a';
  for (let i = 0; i < n; i++) ctx.fillRect(x - 24 + hash2(i, 7, 1) * 48, y - 8 + hash2(i, 8, 1) * 16, 1.8, 1.4);
}

/** The dark hollow in the old oak's trunk, and a few acorns at its foot. */
export function drawHollow(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 2);
  ctx.quadraticCurveTo(x - 8, y - 20, x, y - 21);
  ctx.quadraticCurveTo(x + 8, y - 20, x + 7, y - 2);
  ctx.closePath();
  ctx.fillStyle = '#2a1a10';
  ctx.fill();
  ctx.strokeStyle = '#7a5434';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8a5a2c';
  for (const [ax, ay] of [
    [x - 11, y + 3],
    [x + 10, y + 4],
    [x + 14, y + 1],
  ])
    ctx.fillRect(ax, ay, 2.4, 2.2);
}

/** A trail of footprints pressed into the mud, heading off at angle `a`; `fade` as the ground dries. */
export function drawTracks(ctx: Ctx, kind: 'raccoon' | 'deer' | 'turkey' | 'armadillo', x: number, y: number, a: number, fade: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.globalAlpha = Math.min(1, fade);
  ctx.fillStyle = 'rgba(70,48,30,0.55)';
  ctx.strokeStyle = 'rgba(70,48,30,0.55)';
  ctx.lineCap = 'round';
  const n = 6;
  for (let i = 0; i < n; i++) {
    const px = -30 + i * 12;
    const py = i % 2 ? 4 : -4;
    ctx.save();
    ctx.translate(px, py);
    if (kind === 'deer') {
      // Two halves of a heart, pointed forward.
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(0, s * 1.3, 2.6, 1.1, s * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'turkey') {
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (const t of [-0.6, 0, 0.6]) {
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(t) * 5, Math.sin(t) * 5);
      }
      ctx.moveTo(0, 0);
      ctx.lineTo(-2, 0);
      ctx.stroke();
    } else if (kind === 'raccoon') {
      // Little hands: a palm and five fingers.
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.8, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let f = 0; f < 5; f++) {
        const t = -0.9 + f * 0.45;
        ctx.beginPath();
        ctx.arc(Math.cos(t) * 3.4, Math.sin(t) * 3.4, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.4, 1, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const t of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.arc(Math.cos(t) * 2.4, Math.sin(t) * 2.4, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  if (kind === 'armadillo') {
    // The tail drags.
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    for (let i = 0; i <= 8; i++) ctx.lineTo(-34 + i * 8, Math.sin(i * 1.3) * 1.2);
    ctx.stroke();
  }
  ctx.restore();
}
