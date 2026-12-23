import type { PersonLook } from '../../content/cast';
import { hash2 } from '../../core/math';
import { C } from '../../render/palette';
import { paintBoards, paintClouds, paintField, paintHills, paintSky, paintTreeLine, paintVerge, skyFor, stamp } from '../../render/scenery';

export type Ctx = CanvasRenderingContext2D;

const CALL_FONT = '"Rokkitt", Rockwell, Georgia, serif';

/** Screen pixels of ground kept below the feet on a side-on stage. */
const GROUND = 78;

/**
 * A side-on stage: x to the right, y up from the ground, fitted to the screen with the ground
 * low enough that thumbs rest on it rather than on the action.
 */
export class SideStage {
  vw = 1;
  vh = 1;
  dpr = 1;
  s = 1;
  ox = 0;
  /** Screen y of the ground line. */
  floorY = 0;
  /** What is in view, in stage units. */
  left = 0;
  right = 0;
  top = 0;
  bottom = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** Width of play, and the height that must stay in view above the ground. */
    readonly w: number,
    readonly h: number,
    /** Screen pixels kept clear under the floor. A stage with nothing to tap down there can ask for less. */
    private readonly ground = GROUND,
  ) {}

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.vw = w;
    this.vh = h;
    this.dpr = Math.min(2, dpr);
    if (this.canvas.width !== Math.round(w * this.dpr)) this.canvas.width = Math.round(w * this.dpr);
    if (this.canvas.height !== Math.round(h * this.dpr)) this.canvas.height = Math.round(h * this.dpr);
    const top = insetTop + 6;
    // Keep a strip of ground under everyone's feet: hints sit there, and so do thumbs.
    const room = h - top - this.ground;
    this.s = Math.min(w / this.w, room / this.h);
    this.ox = (w - this.w * this.s) / 2;
    this.floorY = top + this.h * this.s + (room - this.h * this.s) * 0.55;
    this.left = -this.ox / this.s;
    this.right = (w - this.ox) / this.s;
    this.top = this.floorY / this.s;
    this.bottom = -(h - this.floorY) / this.s;
  }

  /** Draw in stage units from here on: (x, -y) is x across, y above the ground. */
  begin(ctx: Ctx): void {
    const k = this.dpr * this.s;
    ctx.setTransform(k, 0, 0, k, this.dpr * this.ox, this.dpr * this.floorY);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
}

/** Short calls that float up off the play ("Swish!"). */
export class Calls {
  private items: { text: string; x: number; y: number; t: number; color: string; size: number }[] = [];

  add(text: string, x: number, y: number, color: string = C.barnRed, size = 20): void {
    this.items.push({ text, x, y, t: 0, color, size });
  }

  clear(): void {
    this.items = [];
  }

  update(dt: number): void {
    for (const f of this.items) f.t += dt;
    this.items = this.items.filter((f) => f.t < 1.5);
  }

  /** x and y are in whatever space the context is in; `lo` and `hi` keep the words on screen. */
  draw(ctx: Ctx, lo = -Infinity, hi = Infinity): void {
    for (const f of this.items) {
      const k = f.t / 1.5;
      ctx.save();
      ctx.globalAlpha = 1 - k * k * k;
      ctx.font = `900 ${f.size}px ${CALL_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const half = ctx.measureText(f.text).width / 2 + 4;
      const x = Math.max(lo + half, Math.min(hi - half, f.x));
      const y = f.y - (1 - (1 - k) * (1 - k)) * 26;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#fff8e9';
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
      ctx.restore();
    }
  }
}

/** Where a point in the scene sits in a person's own space, for PersonPose.hands. */
export function toLocal(L: PersonLook, px: number, py: number, faceX: number, x: number, y: number): { x: number; y: number } {
  return { x: ((x - px) * (faceX < 0 ? -1 : 1)) / L.scale, y: (y - py) / L.scale };
}

/** The reverse: a point in a person's own space, out in the scene. */
export function fromLocal(L: PersonLook, px: number, py: number, faceX: number, x: number, y: number): { x: number; y: number } {
  return { x: px + x * L.scale * (faceX < 0 ? -1 : 1), y: py + y * L.scale };
}

export function ballShadow(ctx: Ctx, x: number, groundY: number, r: number, height: number): void {
  const k = Math.max(0.35, 1 - height / 420);
  ctx.beginPath();
  ctx.ellipse(x, groundY, r * 1.15 * k, r * 0.34 * k, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(48,40,20,${0.1 + 0.16 * k})`;
  ctx.fill();
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, lw = 1.5): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
}

export function basketball(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  disc(ctx, x, y, r, '#ee8130');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.7, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(59,42,32,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.moveTo(-r * 0.75, -r);
  ctx.quadraticCurveTo(-r * 0.1, 0, -r * 0.75, r);
  ctx.moveTo(r * 0.75, -r);
  ctx.quadraticCurveTo(r * 0.1, 0, r * 0.75, r);
  ctx.stroke();
  ctx.restore();
}

export function volleyball(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  disc(ctx, x, y, r, '#fffaf0');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.7, 0, Math.PI * 2);
  ctx.clip();
  // Two coloured panels, the way a beach ball of a volleyball has them.
  ctx.fillStyle = '#f2c53d';
  ctx.beginPath();
  ctx.moveTo(-r, -r * 0.2);
  ctx.quadraticCurveTo(0, -r * 0.75, r, -r * 0.2);
  ctx.lineTo(r, -r);
  ctx.lineTo(-r, -r);
  ctx.fill();
  ctx.fillStyle = '#4c6fa8';
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.3);
  ctx.quadraticCurveTo(0, r * 0.85, r, r * 0.3);
  ctx.lineTo(r, r);
  ctx.lineTo(-r, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(59,42,32,0.7)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-r, -r * 0.2);
  ctx.quadraticCurveTo(0, -r * 0.75, r, -r * 0.2);
  ctx.moveTo(-r, r * 0.3);
  ctx.quadraticCurveTo(0, r * 0.85, r, r * 0.3);
  ctx.stroke();
  ctx.restore();
}

export function baseball(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  disc(ctx, x, y, r, '#fffaf0', 1.2);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.strokeStyle = C.barnRed;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(-r * 1.1, 0, r * 0.9, -0.75, 0.75);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 1.1, 0, r * 0.9, Math.PI - 0.75, Math.PI + 0.75);
  ctx.stroke();
  ctx.restore();
}

/** A football seen from the side or from above: pointed at both ends, laces along the top. */
export function football(ctx: Ctx, x: number, y: number, len: number, angle: number): void {
  const w = len * 0.31;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.quadraticCurveTo(0, -w * 1.9, len / 2, 0);
  ctx.quadraticCurveTo(0, w * 1.9, -len / 2, 0);
  ctx.closePath();
  ctx.fillStyle = '#8a4f2b';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
  ctx.strokeStyle = '#fffaf0';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-len * 0.16, -w * 0.25);
  ctx.lineTo(len * 0.16, -w * 0.25);
  for (const lx of [-0.1, 0, 0.1]) {
    ctx.moveTo(len * lx, -w * 0.55);
    ctx.lineTo(len * lx, w * 0.05);
  }
  ctx.stroke();
  ctx.restore();
}

/** A baseball bat from the grip at (x, y), pointing along `angle`. */
export function bat(ctx: Ctx, x: number, y: number, angle: number, len = 30): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-3, -1.3);
  ctx.lineTo(len * 0.45, -1.7);
  ctx.quadraticCurveTo(len * 0.8, -3.6, len, -3);
  ctx.quadraticCurveTo(len + 2.4, 0, len, 3);
  ctx.quadraticCurveTo(len * 0.8, 3.6, len * 0.45, 1.7);
  ctx.lineTo(-3, 1.3);
  ctx.closePath();
  ctx.fillStyle = '#d9a866';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-3.4, 0, 1.5, 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8c5a35';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * The arena seen from inside it: sky, the tree line beyond, the board fence, and sand to stand on.
 * Fills the whole view; the ground line is y = 0. Made to be painted once, behind a Backdrop.
 */
export function arenaBackdrop(ctx: Ctx, st: SideStage, barrels: number[] = []): void {
  const x0 = st.left - 4;
  const w = st.right - st.left + 8;
  const far = 62;
  const sky = skyFor();
  ctx.save();
  ctx.translate(x0, -st.top - 4);
  const horizon = st.top + 4 - far;
  paintSky(ctx, w, horizon, sky, { x: w * 0.16, y: horizon * 0.2 });
  paintClouds(ctx, 0, horizon * 0.16, w, horizon * 0.5, sky, 9);
  paintHills(ctx, w, horizon, sky, 1.3);
  paintTreeLine(ctx, w, horizon + 3, 15, 'summer', sky, 4, 0.5);
  paintField(ctx, w, horizon, horizon + 46, 'summer');
  paintTreeLine(ctx, w, horizon + 12, 27, 'summer', sky, 23, 0.16);
  ctx.restore();
  // Sand: raked pale at the back, deeper and rougher at your feet.
  const deep = -st.bottom + 8;
  const sand = ctx.createLinearGradient(0, -30, 0, deep);
  sand.addColorStop(0, '#f3dfb0');
  sand.addColorStop(0.3, C.sand);
  sand.addColorStop(1, '#c9a368');
  ctx.fillStyle = sand;
  ctx.fillRect(x0, -30, w, 30 + deep);
  stamp(ctx, 'sand', x0, -30, w, 30 + deep, '#fff6da', '#a97d45', 260);
  // Rake lines, opening out towards you.
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    const y = -20 + i * i * 3.4 + i * 6;
    if (y > deep) break;
    for (const [dy, c] of [[0, 'rgba(150,108,58,0.24)'], [1.4, 'rgba(255,248,222,0.4)']] as const) {
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let x = x0; x <= x0 + w; x += 14) {
        const yy = y + dy + Math.sin(x * 0.021 + i * 1.3) * (1.2 + i * 0.5);
        if (x === x0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }
  // The arena's board fence, weathered grey so a white ball shows up against it.
  ctx.fillStyle = 'rgba(44,34,58,0.2)';
  ctx.fillRect(x0, -29, w, 5);
  const post0 = Math.floor(st.left / 68) - 1;
  const post1 = Math.ceil(st.right / 68) + 1;
  for (const ry of [58, 44]) {
    paintBoards(ctx, x0, -ry - 3.4, w, 6.8, '#b9ab95', { size: 6.8, length: 136, seed: ry, vary: 0.5 });
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = C.ink;
    ctx.strokeRect(x0, -ry - 3.4, w, 6.8);
  }
  for (let i = post0; i <= post1; i++) {
    const px = i * 68 + 20;
    ctx.fillStyle = 'rgba(44,34,58,0.24)';
    ctx.beginPath();
    ctx.moveTo(px + 7, -26);
    ctx.lineTo(px, -26);
    ctx.lineTo(px + 12, -17);
    ctx.lineTo(px + 20, -17);
    ctx.fill();
    const g = ctx.createLinearGradient(px, 0, px + 7.5, 0);
    g.addColorStop(0, '#e2d6bf');
    g.addColorStop(0.5, '#b5a68f');
    g.addColorStop(1, '#857768');
    ctx.fillStyle = g;
    ctx.fillRect(px, -67, 7.5, 42);
    ctx.lineWidth = 1.3;
    ctx.strokeRect(px, -67, 7.5, 42);
  }
  ctx.save();
  ctx.translate(x0, 0);
  paintVerge(ctx, w, -26, 9, 'summer', 31, 0.35);
  ctx.restore();
  // The barrels from the pattern, stood back out of the way.
  for (const bx of barrels) {
    ctx.beginPath();
    ctx.ellipse(bx + 8, -25, 20, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(44,34,58,0.26)';
    ctx.fill();
    const g = ctx.createLinearGradient(bx - 12, 0, bx + 12, 0);
    g.addColorStop(0, '#d64a40');
    g.addColorStop(0.28, '#f0796c');
    g.addColorStop(1, '#8f2a28');
    ctx.beginPath();
    ctx.roundRect(bx - 12, -52, 24, 27, 4);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillRect(bx - 12, -45, 24, 3);
    ctx.fillRect(bx - 12, -35, 24, 3);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.ink;
    ctx.beginPath();
    ctx.roundRect(bx - 12, -52, 24, 27, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(bx, -52, 12, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e8766e';
    ctx.fill();
    ctx.stroke();
  }
  // Hoof prints in the sand in front, each with a lit rim.
  const m0 = Math.floor(st.left / 74) - 1;
  const m1 = Math.ceil(st.right / 74) + 1;
  for (let i = m0; i <= m1; i++) {
    for (let j = 0; j < 5; j++) {
      const y = 18 + j * 40 + hash2(i, j, 21) * 26;
      if (y > deep) continue;
      const x = i * 74 + hash2(i, j, 22) * 60;
      const r = 2.6 + j * 0.7;
      ctx.lineWidth = r * 0.55;
      ctx.strokeStyle = 'rgba(255,248,222,0.5)';
      ctx.beginPath();
      ctx.ellipse(x + 0.8, y + 0.9, r * 1.2, r * 0.6, 0.2, 0.7, 5.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(128,88,46,0.5)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.2, r * 0.6, 0.2, 0.7, 5.5);
      ctx.stroke();
    }
  }
}
