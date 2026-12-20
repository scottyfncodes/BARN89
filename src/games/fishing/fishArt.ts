import { C } from '../../render/palette';
import type { Species } from './fishing';

type Ctx = CanvasRenderingContext2D;

/** Nose to tail, lightest to heaviest, in stage units. */
const LENGTH: Record<Species, [number, number]> = { bluegill: [19, 26], sunfish: [15, 19], bass: [40, 56], catfish: [48, 68] };

export function fishLength(species: Species, size: number): number {
  const [a, b] = LENGTH[species];
  return a + (b - a) * size;
}

function outline(ctx: Ctx, fill: string, lw = 1.3): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
}

function eye(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + r * 0.25, y, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = C.ink;
  ctx.fill();
}

/** A tail hinged at the back of the body, swinging with `wag` (-1..1). `fork` cuts a notch in it. */
function tail(ctx: Ctx, x: number, h: number, len: number, wag: number, fill: string, fork: number): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.transform(1, 0, 0, 1 - Math.abs(wag) * 0.25, 0, 0);
  ctx.rotate(wag * 0.32);
  ctx.beginPath();
  ctx.moveTo(1.5, -h * 0.28);
  ctx.quadraticCurveTo(-len * 0.5, -h * 0.6, -len, -h);
  ctx.quadraticCurveTo(-len * (1 - fork), 0, -len, h);
  ctx.quadraticCurveTo(-len * 0.5, h * 0.6, 1.5, h * 0.28);
  ctx.closePath();
  outline(ctx, fill, 1.2);
  ctx.restore();
}

/** A sunfish of either kind: deep-bodied, spiny on top. */
function panfish(ctx: Ctx, L: number, wag: number, green: boolean): void {
  const rx = L * 0.4;
  const ry = L * (green ? 0.22 : 0.29);
  const back = green ? '#5f8f7a' : '#7d9a5a';
  const fin = green ? '#f2b33a' : '#5d7a44';
  tail(ctx, -rx + 1, ry * 0.7, L * 0.24, wag, green ? '#6f9a7c' : '#6d8a4e', 0.72);
  // Spiny dorsal, soft anal fin.
  ctx.beginPath();
  ctx.moveTo(rx * 0.35, -ry * 0.86);
  for (let i = 0; i < 5; i++) {
    const x = rx * 0.3 - i * rx * 0.24;
    ctx.lineTo(x, -ry - L * 0.1);
    ctx.lineTo(x - rx * 0.12, -ry * 0.98);
  }
  ctx.lineTo(-rx * 0.8, -ry * 0.55);
  ctx.closePath();
  outline(ctx, fin, 1);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.1, ry * 0.9);
  ctx.quadraticCurveTo(-rx * 0.5, ry + L * 0.1, -rx * 0.78, ry * 0.5);
  ctx.closePath();
  outline(ctx, fin, 1);
  // Body.
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  outline(ctx, back);
  ctx.save();
  ctx.clip();
  // Breast: orange on a bluegill, yellow on a green sunfish.
  ctx.beginPath();
  ctx.ellipse(rx * 0.25, ry * 0.75, rx * 0.8, ry * 0.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = green ? '#d9c56a' : '#e89a4a';
  ctx.fill();
  if (green) {
    // Turquoise streaks across the cheek.
    ctx.strokeStyle = '#6fd0d6';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(rx * 0.3, -ry * 0.05);
    ctx.lineTo(rx * 0.8, ry * 0.05);
    ctx.moveTo(rx * 0.25, ry * 0.3);
    ctx.lineTo(rx * 0.75, ry * 0.35);
    ctx.stroke();
  } else {
    // Faint bars down the side.
    ctx.strokeStyle = 'rgba(59,72,40,0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const bx of [-0.5, -0.2, 0.1]) {
      ctx.moveTo(rx * bx, -ry);
      ctx.lineTo(rx * bx, ry * 0.3);
    }
    ctx.stroke();
  }
  ctx.restore();
  // The dark ear flap, eye and mouth.
  ctx.beginPath();
  ctx.ellipse(rx * 0.42, -ry * 0.08, L * 0.045, L * 0.06, 0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#1f2a33';
  ctx.fill();
  eye(ctx, rx * 0.68, -ry * 0.22, L * 0.055);
  ctx.beginPath();
  ctx.moveTo(rx * 0.99, ry * 0.08);
  ctx.lineTo(rx * (green ? 0.7 : 0.82), ry * 0.2);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1;
  ctx.stroke();
  // Pectoral fin, fanning.
  ctx.beginPath();
  ctx.moveTo(rx * 0.25, ry * 0.2);
  ctx.quadraticCurveTo(rx * 0.05, ry * 0.75 + wag * 1.2, -rx * 0.12, ry * 0.3);
  ctx.closePath();
  outline(ctx, 'rgba(255,250,240,0.55)', 0.8);
}

function bass(ctx: Ctx, L: number, wag: number): void {
  const rx = L * 0.42;
  const ry = L * 0.15;
  tail(ctx, -rx + 2, ry * 0.95, L * 0.2, wag, '#5f8a4a', 0.8);
  // Two dorsal fins, one spiny and one soft; anal fin.
  ctx.beginPath();
  ctx.moveTo(rx * 0.25, -ry * 0.9);
  ctx.lineTo(rx * 0.12, -ry - L * 0.07);
  ctx.lineTo(-rx * 0.05, -ry - L * 0.03);
  ctx.lineTo(-rx * 0.2, -ry - L * 0.08);
  ctx.quadraticCurveTo(-rx * 0.5, -ry - L * 0.07, -rx * 0.62, -ry * 0.6);
  ctx.closePath();
  outline(ctx, '#4f7a3f', 1);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.25, ry * 0.85);
  ctx.quadraticCurveTo(-rx * 0.45, ry + L * 0.08, -rx * 0.62, ry * 0.5);
  ctx.closePath();
  outline(ctx, '#7fa35f', 1);
  // Long body with a deep head.
  ctx.beginPath();
  ctx.moveTo(rx, ry * 0.1);
  ctx.quadraticCurveTo(rx * 0.75, -ry * 1.05, rx * 0.1, -ry);
  ctx.quadraticCurveTo(-rx * 0.6, -ry * 0.85, -rx, -ry * 0.3);
  ctx.lineTo(-rx, ry * 0.3);
  ctx.quadraticCurveTo(-rx * 0.5, ry * 0.95, rx * 0.2, ry);
  ctx.quadraticCurveTo(rx * 0.8, ry * 0.95, rx, ry * 0.1);
  ctx.closePath();
  outline(ctx, '#6f9a4f');
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#eef0d8';
  ctx.fillRect(-rx, ry * 0.3, rx * 2, ry);
  // The dark stripe down the side that names it.
  ctx.strokeStyle = '#2f4a2a';
  ctx.lineWidth = ry * 0.34;
  ctx.setLineDash([L * 0.09, L * 0.035]);
  ctx.beginPath();
  ctx.moveTo(rx * 0.55, -ry * 0.02);
  ctx.lineTo(-rx, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  // The big mouth: the jaw runs back past the eye.
  ctx.beginPath();
  ctx.moveTo(rx * 0.99, ry * 0.18);
  ctx.quadraticCurveTo(rx * 0.78, ry * 0.55, rx * 0.56, ry * 0.34);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  eye(ctx, rx * 0.7, -ry * 0.3, L * 0.03 + 0.8);
  ctx.beginPath();
  ctx.moveTo(rx * 0.3, ry * 0.25);
  ctx.quadraticCurveTo(rx * 0.12, ry * 0.9 + wag * 1.5, -rx * 0.02, ry * 0.3);
  ctx.closePath();
  outline(ctx, 'rgba(255,250,240,0.5)', 0.8);
}

function catfish(ctx: Ctx, L: number, wag: number): void {
  const rx = L * 0.42;
  const ry = L * 0.13;
  tail(ctx, -rx + 2, ry * 1.25, L * 0.2, wag, '#6b7a84', 0.45);
  // Dorsal spine up front, the little fatty fin behind, a long anal fin.
  ctx.beginPath();
  ctx.moveTo(rx * 0.22, -ry * 0.9);
  ctx.lineTo(rx * 0.12, -ry - L * 0.1);
  ctx.quadraticCurveTo(-rx * 0.05, -ry - L * 0.04, -rx * 0.1, -ry * 0.9);
  ctx.closePath();
  outline(ctx, '#5f6e78', 1);
  ctx.beginPath();
  ctx.ellipse(-rx * 0.6, -ry * 0.72, L * 0.035, L * 0.022, -0.5, 0, Math.PI * 2);
  outline(ctx, '#5f6e78', 0.9);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.2, ry * 0.9);
  ctx.quadraticCurveTo(-rx * 0.5, ry + L * 0.07, -rx * 0.8, ry * 0.45);
  ctx.closePath();
  outline(ctx, '#8a98a0', 1);
  // Broad flat head tapering to the tail.
  ctx.beginPath();
  ctx.moveTo(rx, 0);
  ctx.quadraticCurveTo(rx * 0.9, -ry, rx * 0.4, -ry);
  ctx.quadraticCurveTo(-rx * 0.5, -ry * 0.8, -rx, -ry * 0.28);
  ctx.lineTo(-rx, ry * 0.28);
  ctx.quadraticCurveTo(-rx * 0.4, ry * 0.9, rx * 0.4, ry);
  ctx.quadraticCurveTo(rx * 0.92, ry * 0.95, rx, 0);
  ctx.closePath();
  outline(ctx, '#7b8a94');
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#e9e5d6';
  ctx.fillRect(-rx, ry * 0.35, rx * 2, ry);
  // A scatter of small dark spots.
  ctx.fillStyle = 'rgba(40,48,56,0.55)';
  for (let i = 0; i < 9; i++) {
    const sx = rx * (0.3 - i * 0.14);
    const sy = ry * (((i * 37) % 10) / 10 - 0.7) * 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  eye(ctx, rx * 0.72, -ry * 0.35, L * 0.022 + 0.7);
  // Whiskers: two long, two short.
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(rx * 0.95, -ry * 0.1);
  ctx.quadraticCurveTo(rx * 1.15, -ry * 1.4, rx * 0.8 + wag, -ry * 1.9);
  ctx.moveTo(rx * 0.93, ry * 0.3);
  ctx.quadraticCurveTo(rx * 1.2, ry * 1.2, rx * 0.86 - wag, ry * 2.2);
  ctx.moveTo(rx * 0.86, ry * 0.5);
  ctx.quadraticCurveTo(rx * 0.92, ry * 1.2, rx * 0.72, ry * 1.6);
  ctx.moveTo(rx * 0.78, ry * 0.55);
  ctx.quadraticCurveTo(rx * 0.8, ry * 1.1, rx * 0.62, ry * 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx * 0.35, ry * 0.25);
  ctx.quadraticCurveTo(rx * 0.2, ry * 1.1 + wag * 1.5, rx * 0.05, ry * 0.4);
  ctx.closePath();
  outline(ctx, '#8a98a0', 0.9);
}

/**
 * A fish seen from the side, centred on (x, y) in canvas units and facing `dir`. `phase` works the
 * tail, harder when it is `busy`. `tilt` noses it up or down (radians).
 */
export function drawFish(ctx: Ctx, species: Species, x: number, y: number, dir: number, size: number, phase: number, busy = 0, tilt = 0): void {
  const L = fishLength(species, size);
  const wag = Math.sin(phase * (5 + busy * 12)) * (0.55 + busy * 0.45);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir < 0 ? -1 : 1, 1);
  ctx.rotate(tilt);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (species === 'bass') bass(ctx, L, wag);
  else if (species === 'catfish') catfish(ctx, L, wag);
  else panfish(ctx, L, wag, species === 'sunfish');
  ctx.restore();
}

/** Where the mouth is, relative to the middle of the fish. */
export function mouthOffset(species: Species, size: number): number {
  return fishLength(species, size) * (species === 'bass' || species === 'catfish' ? 0.42 : 0.4);
}

/** The boot: sole down on the bed, or dripping on the end of the line. */
export function drawBoot(ctx: Ctx, x: number, y: number, tilt = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, -15);
  ctx.lineTo(2, -15);
  ctx.lineTo(2.5, -6);
  ctx.quadraticCurveTo(10, -6, 11, -1);
  ctx.lineTo(11, 0);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  outline(ctx, '#7a5234', 1.3);
  ctx.beginPath();
  ctx.rect(-6.5, -0.6, 18, 2.2);
  outline(ctx, '#3b2a20', 1);
  ctx.strokeStyle = '#d9b46a';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-4, -11);
  ctx.lineTo(1.5, -11);
  ctx.moveTo(-4, -8);
  ctx.lineTo(1.8, -8);
  ctx.stroke();
  ctx.restore();
}

/** A red and white bobber, `sunk` units under the surface line at y. */
export function drawBobber(ctx: Ctx, x: number, y: number, sunk: number, lean = 0): void {
  ctx.save();
  ctx.translate(x, y + sunk);
  ctx.rotate(lean);
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.lineTo(0, -8.5);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  outline(ctx, '#fffaf0', 1.3);
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, Math.PI, 0);
  ctx.closePath();
  outline(ctx, '#d9434f', 1.3);
  ctx.restore();
}

/** A worm on a hook, hanging from (x, y). */
export function drawWorm(ctx: Ctx, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - 3);
  ctx.lineTo(x, y + 1);
  ctx.arc(x - 2, y + 1, 2, 0, Math.PI * 0.9);
  ctx.strokeStyle = '#59606a';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  const w = Math.sin(clock * 5) * 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 0.5, y - 1);
  ctx.quadraticCurveTo(x + 3 + w, y + 1.5, x - 1, y + 4);
  ctx.quadraticCurveTo(x - 3 - w, y + 6, x + 0.5, y + 7.5);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#d98a8a';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.restore();
}

/** A red-eared slider sunning itself, facing `dir`; `tuck` 0..1 pulls the head in. */
export function drawTurtle(ctx: Ctx, x: number, y: number, dir: number, tuck = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir < 0 ? -1 : 1, 1);
  ctx.lineJoin = 'round';
  // Head and neck, with the red streak behind the eye.
  const hx = 8.5 - tuck * 4;
  ctx.beginPath();
  ctx.ellipse(hx, -3.4, 3.4, 2.3, -0.2, 0, Math.PI * 2);
  outline(ctx, '#5f7a3f', 1.1);
  ctx.beginPath();
  ctx.moveTo(hx - 0.4, -3.9);
  ctx.lineTo(hx - 2.6, -3.2);
  ctx.strokeStyle = '#d9434f';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx + 1.3, -4, 0.6, 0, Math.PI * 2);
  ctx.fillStyle = C.ink;
  ctx.fill();
  for (const fx of [-5, 4.5]) {
    ctx.beginPath();
    ctx.ellipse(fx, -0.6, 2.4, 1.4, 0, 0, Math.PI * 2);
    outline(ctx, '#5f7a3f', 1);
  }
  ctx.beginPath();
  ctx.moveTo(-8, -1);
  ctx.quadraticCurveTo(-7, -9, 0, -9);
  ctx.quadraticCurveTo(7, -9, 8, -1);
  ctx.closePath();
  outline(ctx, '#4a5f3a', 1.3);
  ctx.strokeStyle = 'rgba(217,197,106,0.75)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.quadraticCurveTo(-3, -6.5, 0, -7.5);
  ctx.moveTo(4, -2);
  ctx.quadraticCurveTo(3, -6.5, 0, -7.5);
  ctx.moveTo(0, -1.5);
  ctx.lineTo(0, -7.5);
  ctx.stroke();
  ctx.restore();
}
