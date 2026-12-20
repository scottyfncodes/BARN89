import type { DogDef, DonkeyDef } from '../content/cast';
import { C } from './palette';

type Ctx = CanvasRenderingContext2D;

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

function fillStroke(ctx: Ctx, fill: string, lw = 1.5): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
}

function limb(ctx: Ctx, x: number, y: number, angle: number, len: number, w: number, fill: string, hoof?: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -1, w, len, w / 2);
  fillStroke(ctx, fill, 1.3);
  if (hoof) {
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 0.5, len - 3, w + 1, 4, 1.5);
    fillStroke(ctx, hoof, 1.1);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------------------------------ */
/* Dogs                                                                                         */
/* ------------------------------------------------------------------------------------------ */

export type DogPose = 'stand' | 'walk' | 'run' | 'sit' | 'lie';

export interface DogLook {
  x: number;
  y: number;
  faceX: number;
  pose: DogPose;
  phase: number;
  clock: number;
  /** Tail wag intensity 0..1. */
  wag: number;
  ball?: boolean;
  ghost?: boolean;
  /** Hat Day: Annie's party hat, Axle's tiny top hat. */
  hat?: 'party' | 'topper';
  /** A hot summer afternoon: tongue out, panting. */
  pant?: boolean;
}

function drawDogRight(ctx: Ctx, d: DogDef, s: DogLook): void {
  const run = s.pose === 'run';
  const moving = s.pose === 'walk' || run;
  const sw = moving ? Math.sin(s.phase) * (run ? 0.75 : 0.45) : 0;
  const bob = moving ? Math.abs(Math.sin(s.phase)) * (run ? 2.5 : 1.2) : 0;
  const sit = s.pose === 'sit';
  const lie = s.pose === 'lie';
  const bodyY = lie ? -7 : sit ? -13 : -16 - bob;
  const fluffy = d.kind === 'collie';
  // Axle: Mini Schnauzer coat and beard on a Frenchie's short face and bat ears.
  const schnauzer = d.kind === 'schnauzerFrenchie';
  // Annie: Labradoodle curls on a big black Rottweiler-mix frame.
  const doodle = d.kind === 'doodleRottie';
  const tan = doodle ? d.points : undefined;
  const chi = d.kind === 'chihuahua';
  // Chihuahuas: matchstick legs. Axle: Frenchie-stocky.
  const lw = chi ? 3.2 : schnauzer ? 5 : 4.5;

  // Tail.
  const wag = Math.sin(s.clock * (8 + s.wag * 12)) * (4 + s.wag * 7);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const tx = sit ? -11 : -14;
  const ty = sit ? -6 : bodyY - 3;
  ctx.moveTo(tx + 2, ty + 1);
  ctx.quadraticCurveTo(tx - 8, ty - 4, tx - 9 + wag * 0.5, ty - 12 + Math.abs(wag) * 0.2);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = fluffy || doodle ? 8 : 6;
  ctx.stroke();
  ctx.strokeStyle = d.base;
  ctx.lineWidth = fluffy || doodle ? 6 : 4;
  ctx.stroke();
  if (fluffy) {
    ellipse(ctx, tx - 9 + wag * 0.5, ty - 12, 2.6, 2.6);
    ctx.fillStyle = d.patch;
    ctx.fill();
  }

  if (lie) {
    ellipse(ctx, 0, bodyY, 16, 6.5);
    fillStroke(ctx, d.base, 1.5);
    if (schnauzer) wiryCoat(ctx, d, 0, bodyY, 16, 6.5);
    if (doodle) curlyCoat(ctx, d, 0, bodyY, 16, 6.5);
    limb(ctx, 10, -3, -1.5, 9, lw, d.base, tan);
  } else if (sit) {
    // Haunch and straight front legs.
    ellipse(ctx, -4, -8, 10, 8);
    fillStroke(ctx, d.base, 1.5);
    ellipse(ctx, 4, -14, 7, 10, -0.5);
    fillStroke(ctx, d.base, 1.5);
    if (doodle) curlyCoat(ctx, d, 4, -14, 7, 10);
    if (tan) {
      ellipse(ctx, 8.5, -13, 2.6, 3.4);
      ctx.fillStyle = tan;
      ctx.fill();
    }
    limb(ctx, 6, -10, 0, 10, lw, d.base, tan);
    limb(ctx, 9, -10, 0, 10, lw, d.kind === 'collie' ? d.patch : d.base, tan);
  } else {
    limb(ctx, 9, bodyY + 4, -sw, 13 + bob, lw, d.base, tan);
    limb(ctx, -9, bodyY + 4, sw, 13 + bob, lw, d.base, tan);
    ellipse(ctx, 0, bodyY, 15, schnauzer ? 8.2 : 7.5);
    fillStroke(ctx, d.base, 1.6);
    if (schnauzer) wiryCoat(ctx, d, 0, bodyY, 15, 8.2);
    if (doodle) curlyCoat(ctx, d, 0, bodyY, 15, 7.5);
    if (tan) {
      ellipse(ctx, 12, bodyY + 3, 3, 3.6);
      ctx.fillStyle = tan;
      ctx.fill();
    }
    if (d.kind === 'collie') {
      ellipse(ctx, 8, bodyY + 2, 7, 5.5);
      ctx.fillStyle = d.patch;
      ctx.fill();
    }
    limb(ctx, 11, bodyY + 5, sw, 12 + bob, lw, d.kind === 'collie' ? d.patch : d.base, tan);
    limb(ctx, -7, bodyY + 5, -sw, 12 + bob, lw, d.base, tan);
  }

  // Head.
  const hx = lie ? 15 : sit ? 9 : 15;
  const hy = lie ? -11 : sit ? -26 : bodyY - 8 + (moving ? Math.sin(s.phase * 2) * 0.8 : 0);
  ellipse(ctx, hx, hy, 7.5, 7);
  fillStroke(ctx, d.base, 1.5);
  // Snout.
  if (chi) {
    // Short little snout on an apple head.
    ellipse(ctx, hx + 5.5, hy + 2.6, 3.8, 2.7);
    fillStroke(ctx, d.base, 1.3);
    ellipse(ctx, hx + 8.8, hy + 1.8, 1.5, 1.3);
  } else if (schnauzer) {
    // Short, square Frenchie muzzle.
    ellipse(ctx, hx + 6, hy + 2.8, 4.3, 3.9);
    fillStroke(ctx, d.base, 1.3);
    ellipse(ctx, hx + 9.8, hy + 1.6, 1.8, 1.5);
  } else {
    ellipse(ctx, hx + 7, hy + 2.5, 5.5, 3.6);
    fillStroke(ctx, tan ?? d.patch, 1.3);
    ellipse(ctx, hx + 11.6, hy + 1.2, 1.8, 1.5);
  }
  ctx.fillStyle = C.ink;
  ctx.fill();
  if (d.kind === 'collie') {
    // White blaze.
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy - 7);
    ctx.lineTo(hx + 3, hy - 7);
    ctx.lineTo(hx + 5, hy + 1);
    ctx.lineTo(hx + 1.5, hy + 1);
    ctx.closePath();
    ctx.fillStyle = d.patch;
    ctx.fill();
    // Perky ears with folded tips.
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - 5);
    ctx.lineTo(hx - 3, hy - 13);
    ctx.lineTo(hx + 1.5, hy - 6);
    ctx.closePath();
    fillStroke(ctx, d.base, 1.2);
  } else if (chi) {
    // Two enormous upright ears, flared out.
    for (const [ex, lean] of [[-5, -5], [0.5, 3.5]] as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(hx + ex - 3.5, hy - 4);
      ctx.lineTo(hx + ex + lean, hy - 19);
      ctx.lineTo(hx + ex + 4.5, hy - 5);
      ctx.closePath();
      fillStroke(ctx, d.base, 1.2);
      ctx.beginPath();
      ctx.moveTo(hx + ex - 1.2, hy - 6);
      ctx.lineTo(hx + ex + lean * 0.8, hy - 15);
      ctx.lineTo(hx + ex + 2.4, hy - 6.5);
      ctx.closePath();
      ctx.fillStyle = d.patch;
      ctx.fill();
    }
  } else if (schnauzer) {
    // Frenchie bat ears: wide, upright, rounded at the top.
    for (const ex of [-4.5, 0]) {
      ctx.beginPath();
      ctx.moveTo(hx + ex - 3, hy - 4);
      ctx.lineTo(hx + ex - 3.8, hy - 11);
      ctx.quadraticCurveTo(hx + ex + 0.2, hy - 18, hx + ex + 3.9, hy - 11);
      ctx.lineTo(hx + ex + 3, hy - 4.5);
      ctx.closePath();
      fillStroke(ctx, d.base, 1.2);
    }
    ctx.beginPath();
    ctx.moveTo(hx - 1.6, hy - 6);
    ctx.lineTo(hx - 2, hy - 10.5);
    ctx.quadraticCurveTo(hx + 0.2, hy - 14.5, hx + 2.2, hy - 10.5);
    ctx.lineTo(hx + 1.8, hy - 6);
    ctx.closePath();
    ctx.fillStyle = '#b98582';
    ctx.fill();
    // Schnauzer beard and eyebrows.
    ctx.strokeStyle = shadeHex(d.base, 1.6);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const bx = hx + 3.5 + i * 1.3;
      ctx.moveTo(bx, hy + 4.5);
      ctx.lineTo(bx - 0.6 + (i % 2), hy + 8.5 + (i % 3));
    }
    ctx.moveTo(hx + 1.5, hy - 4);
    ctx.lineTo(hx + 5.5, hy - 5.5);
    ctx.stroke();
  } else {
    if (doodle) {
      // Curly topknot.
      for (const [cx, cy, cr] of [[-2.5, -6, 2.8], [0.8, -7, 3], [4, -6.2, 2.4]] as [number, number, number][]) {
        ellipse(ctx, hx + cx, hy + cy, cr, cr * 0.85);
        fillStroke(ctx, d.base, 1.1);
      }
    }
    // Floppy ear.
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy - 5);
    ctx.quadraticCurveTo(hx - 8, hy - 2, hx - 5, hy + 6 + Math.sin(s.clock * 3) * 0.6);
    ctx.quadraticCurveTo(hx - 1, hy + 3, hx + 1, hy - 4);
    ctx.closePath();
    fillStroke(ctx, doodle ? d.base : d.patch, 1.2);
    if (tan) {
      // Rottweiler brow spot.
      ellipse(ctx, hx + 3.6, hy - 4.3, 1.4, 0.95);
      ctx.fillStyle = tan;
      ctx.fill();
    }
  }
  // Eye.
  ellipse(ctx, hx + 3.5, hy - 1.5, chi ? 1.9 : 1.3, chi ? 2.2 : 1.6);
  ctx.fillStyle = chi ? '#120f12' : C.ink;
  ctx.fill();
  ellipse(ctx, hx + 3.9, hy - 2.1, 0.5, 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  if (s.ball) {
    ellipse(ctx, hx + 10, hy + 5, 3.6, 3.6);
    fillStroke(ctx, '#d9e64a', 1.1);
  } else if (s.pant) {
    // Hot: a long tongue, going with each pant.
    const k = Math.abs(Math.sin(s.clock * 9));
    ellipse(ctx, hx + 7, hy + 7.5 + k, 1.9, 3.4 + k);
    fillStroke(ctx, '#ef7d8f', 0.9);
  } else if (run || s.wag > 0.6) {
    // Happy tongue.
    ellipse(ctx, hx + 7, hy + 6.5, 1.8, 2.6);
    fillStroke(ctx, '#ef7d8f', 0.9);
  }
  // Collar.
  if (!lie) {
    ctx.strokeStyle = d.collar ?? (d.kind === 'collie' ? '#d9434f' : '#8a8f96');
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hx - 5, hy + 4);
    ctx.lineTo(hx - 1, hy + 6.5);
    ctx.stroke();
  }
  if (s.hat === 'party') {
    ctx.save();
    ctx.translate(hx - 1, hy - 6);
    ctx.rotate(-0.25);
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(0, -15);
    ctx.lineTo(5, 0);
    ctx.closePath();
    fillStroke(ctx, '#3d7fd6', 1.2);
    ctx.fillStyle = '#f2c53d';
    for (const [dx, dy] of [
      [-1.5, -4],
      [1.6, -7],
      [-0.4, -10],
    ])
      ctx.fillRect(dx - 0.9, dy - 0.9, 1.8, 1.8);
    ellipse(ctx, 0, -15.5, 2.2, 2.2);
    fillStroke(ctx, '#ef5d84', 0.9);
    ctx.restore();
  } else if (s.hat === 'topper') {
    ctx.save();
    ctx.translate(hx - 1, hy - 6.5);
    ctx.rotate(0.12);
    ellipse(ctx, 0, 0, 6.5, 1.8);
    fillStroke(ctx, '#2b2a30', 1.1);
    ctx.beginPath();
    ctx.rect(-4, -10, 8, 10);
    fillStroke(ctx, '#2b2a30', 1.1);
    ctx.fillStyle = '#d9434f';
    ctx.fillRect(-4, -3.2, 8, 2);
    ctx.restore();
  }
}

function shadeHex(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.min(255, Math.round(v * k));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** Loose doodle curls: little loops over the coat, a shade lighter than the base. */
function curlyCoat(ctx: Ctx, d: DogDef, x: number, y: number, rx: number, ry: number): void {
  ctx.save();
  ellipse(ctx, x, y, rx, ry);
  ctx.clip();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = shadeHex(d.base, 1.8);
  ctx.lineWidth = 1.1;
  for (const [ox, oy] of [[-0.7, -0.45], [-0.3, -0.6], [0.1, -0.4], [0.5, -0.55], [-0.5, 0.05], [0, 0.1], [0.4, 0]]) {
    ctx.beginPath();
    ctx.arc(x + ox * rx, y + oy * ry, 1.7, 0.4, Math.PI * 1.7);
    ctx.stroke();
  }
  ctx.restore();
}

/** Scruffy schnauzer coat: brindle streaks, wiry tufts along the back, white chest blaze. */
function wiryCoat(ctx: Ctx, d: DogDef, x: number, y: number, rx: number, ry: number): void {
  ctx.save();
  ellipse(ctx, x, y, rx, ry);
  ctx.clip();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = shadeHex(d.base, 1.45);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const [ox, len] of [[-9, 0.5], [-3, 0.35], [4, 0.45], [9, 0.3]]) {
    ctx.moveTo(x + ox, y - ry);
    ctx.quadraticCurveTo(x + ox + 3, y - ry * (1 - len), x + ox + 1, y - ry * (1 - len * 2));
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.strokeStyle = d.base;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  // A few wiry tufts at the shoulders and rump, not a full fringe.
  for (const i of [-4, -3, 3, 4]) {
    const tx = x + i * 2.8;
    const ty = y - ry * Math.sqrt(Math.max(0, 1 - ((i * 2.8) / rx) ** 2));
    ctx.moveTo(tx, ty + 1.5);
    ctx.lineTo(tx - 1.2, ty - 2);
  }
  ctx.stroke();
  ellipse(ctx, x + rx * 0.8, y + ry * 0.45, 2.6, 3);
  ctx.fillStyle = d.patch;
  ctx.fill();
}

export function drawDog(ctx: Ctx, d: DogDef, s: DogLook): void {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (!s.ghost) {
    ellipse(ctx, 0, 0, 16 * (d.size ?? 1), 4.5 * (d.size ?? 1));
    ctx.fillStyle = C.shadow;
    ctx.fill();
  }
  if (s.faceX < 0) ctx.scale(-1, 1);
  if (d.size) ctx.scale(d.size, d.size);
  ctx.lineJoin = 'round';
  drawDogRight(ctx, d, s);
  ctx.restore();
}

/* ------------------------------------------------------------------------------------------ */
/* Donkeys                                                                                      */
/* ------------------------------------------------------------------------------------------ */

export interface DonkeyLook {
  x: number;
  y: number;
  faceX: number;
  walking: boolean;
  phase: number;
  clock: number;
  /** Head down to graze / eat. */
  graze: boolean;
  /** Mid hee-haw: head up, mouth open. */
  bray: boolean;
  ghost?: boolean;
}

function drawDonkeyRight(ctx: Ctx, d: DonkeyDef, s: DonkeyLook): void {
  const sw = s.walking ? Math.sin(s.phase) * 0.4 : 0;
  const bob = s.walking ? Math.abs(Math.sin(s.phase)) * 1.4 : 0;
  const bodyY = -30 - bob;
  const muzzle = '#e9e1d2';

  // Tail with a tuft.
  const tsw = Math.sin(s.clock * 1.7) * 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-24, bodyY - 4);
  ctx.quadraticCurveTo(-31, bodyY + 4, -29 + tsw, bodyY + 16);
  ctx.stroke();
  ctx.strokeStyle = d.coat;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ellipse(ctx, -29 + tsw, bodyY + 18, 2.6, 4);
  fillStroke(ctx, d.dark, 1);

  // Far legs.
  limb(ctx, 14, bodyY + 6, -sw, 25 + bob, 5.5, d.dark, '#3b2a20');
  limb(ctx, -16, bodyY + 6, sw, 25 + bob, 5.5, d.dark, '#3b2a20');
  // Barrel body with a pale belly.
  ellipse(ctx, -1, bodyY, 26, 13.5);
  fillStroke(ctx, d.coat, 1.8);
  ctx.save();
  ellipse(ctx, -1, bodyY, 26, 13.5);
  ctx.clip();
  ellipse(ctx, 0, bodyY + 12, 22, 6);
  ctx.fillStyle = muzzle;
  ctx.fill();
  // Dorsal stripe and shoulder cross, a donkey trademark.
  ctx.strokeStyle = d.dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-24, bodyY - 11);
  ctx.quadraticCurveTo(0, bodyY - 15, 18, bodyY - 11);
  ctx.moveTo(12, bodyY - 13);
  ctx.lineTo(10, bodyY - 1);
  ctx.stroke();
  ctx.restore();
  // Near legs.
  limb(ctx, 17, bodyY + 7, sw, 24 + bob, 5.8, d.coat, '#3b2a20');
  limb(ctx, -13, bodyY + 7, -sw, 24 + bob, 5.8, d.coat, '#3b2a20');

  // Neck and head.
  const hx = s.graze ? 30 : 30;
  const hy = s.graze ? bodyY + 18 : s.bray ? bodyY - 22 : bodyY - 16;
  const rot = s.graze ? 1.1 : s.bray ? -0.6 : 0.35;
  ctx.beginPath();
  ctx.moveTo(14, bodyY - 10);
  ctx.quadraticCurveTo(hx - 4, hy - 6, hx - 2, hy - 2);
  ctx.lineTo(hx + 2, hy + 6);
  ctx.quadraticCurveTo(hx - 2, bodyY + 4, 18, bodyY + 4);
  ctx.closePath();
  fillStroke(ctx, d.coat, 1.6);
  // Short upright mane.
  ctx.strokeStyle = d.dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(15, bodyY - 11);
  ctx.quadraticCurveTo(hx - 6, hy - 9, hx - 4, hy - 5);
  ctx.stroke();
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(rot);
  // Ears: long, the whole point of a donkey.
  const flick = Math.sin(s.clock * 0.9 + d.coat.length) > 0.92 ? 0.35 : 0;
  for (const [ex, a] of [
    [-3, -0.45 - flick],
    [2, -0.15],
  ] as [number, number][]) {
    ctx.save();
    ctx.translate(ex, -6);
    ctx.rotate(a);
    ellipse(ctx, 0, -9, 3.6, 10);
    fillStroke(ctx, d.coat, 1.4);
    ellipse(ctx, 0, -9, 1.6, 7);
    ctx.fillStyle = d.dark;
    ctx.fill();
    ctx.restore();
  }
  // Long head with a pale muzzle.
  ellipse(ctx, 6, 2, 12, 7.5, 0.25);
  fillStroke(ctx, d.coat, 1.6);
  ellipse(ctx, 13, 5, 6.5, 5.5, 0.25);
  fillStroke(ctx, muzzle, 1.3);
  ellipse(ctx, 15.5, 3.6, 1, 1.4);
  ctx.fillStyle = C.ink;
  ctx.fill();
  if (s.bray) {
    ellipse(ctx, 15, 9, 3.4, 2.4);
    fillStroke(ctx, '#8a2f3a', 1);
  }
  // Eye with a pale ring.
  ellipse(ctx, 3, -1, 2.6, 2.4);
  ctx.fillStyle = muzzle;
  ctx.fill();
  ellipse(ctx, 3.3, -1, 1.2, 1.5);
  ctx.fillStyle = C.ink;
  ctx.fill();
  ctx.restore();
}

export function drawDonkey(ctx: Ctx, d: DonkeyDef, s: DonkeyLook): void {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (!s.ghost) {
    ellipse(ctx, 0, 0, 30, 7);
    ctx.fillStyle = C.shadow;
    ctx.fill();
  }
  if (s.faceX < 0) ctx.scale(-1, 1);
  ctx.lineJoin = 'round';
  drawDonkeyRight(ctx, d, s);
  ctx.restore();
}

/* ------------------------------------------------------------------------------------------ */
/* Chickens                                                                                     */
/* ------------------------------------------------------------------------------------------ */

/**
 * A hen (or, with `rooster`, the rooster: taller comb, wattles, a sweep of dark tail feathers).
 * `low` squashes her down for a dust bath.
 */
export function drawChicken(ctx: Ctx, x: number, y: number, dir: number, peck: boolean, brown: boolean, flap = 0, rooster = false, low = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(0, 0, rooster ? 8 : 7, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.scale(dir, 1);
  if (rooster) ctx.scale(1.15, 1.15);
  if (low) {
    ctx.translate(0, 2.5);
    ctx.scale(1.12, 0.7);
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.fillStyle = '#f2b33a';
  if (!low) {
    ctx.fillRect(-2, -3, 1.4, 3);
    ctx.fillRect(1, -3, 1.4, 3);
  }
  if (rooster) {
    // The tail: a sweep of glossy dark sickle feathers.
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.quadraticCurveTo(-13, -20, -14, -9);
    ctx.quadraticCurveTo(-12, -13, -6, -5);
    ctx.closePath();
    ctx.fillStyle = '#23402f';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.quadraticCurveTo(-11, -15, -11.5, -6);
    ctx.strokeStyle = '#3f7a55';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.2;
  }
  ctx.beginPath();
  ctx.ellipse(0, -7, 7, 5.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = rooster ? '#b8562e' : brown ? '#b4683a' : '#fffaf0';
  ctx.fill();
  ctx.stroke();
  if (flap > 0) {
    ctx.beginPath();
    ctx.ellipse(-2, -10 - flap * 3, 5, 2.5, -0.6 - flap, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  const hy = peck ? -4 : -12;
  ctx.beginPath();
  ctx.arc(6, hy, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e04646';
  if (rooster) {
    // A tall serrated comb and wattles.
    ctx.beginPath();
    ctx.moveTo(3.5, hy - 3);
    ctx.lineTo(4, hy - 7.5);
    ctx.lineTo(5.5, hy - 5.5);
    ctx.lineTo(6.5, hy - 8.5);
    ctx.lineTo(7.6, hy - 5.6);
    ctx.lineTo(9, hy - 7);
    ctx.lineTo(9, hy - 3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(8.4, hy + 3, 1.3, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else ctx.fillRect(5, hy - 6, 3, 3);
  ctx.fillStyle = '#f2b33a';
  ctx.beginPath();
  ctx.moveTo(9, hy - 1);
  ctx.lineTo(12, hy);
  ctx.lineTo(9, hy + 1);
  ctx.fill();
  // Unimpressed eye.
  ctx.fillStyle = C.ink;
  ctx.fillRect(6.5, hy - 1.5, 2, 0.9);
  ctx.restore();
}
