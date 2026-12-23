import { DOGS, DONKEYS, FAMILY } from '../content/cast';
import type { SeasonName } from '../content/seasons';
import type { Light, Weather } from '../content/sky';
import { COATS } from '../games/kitten/levels';
import { drawDog, drawDonkey } from '../render/animals';
import { barnInside, ribbedMetal } from '../render/buildings';
import { drawKittenFigure } from '../render/characters';
import { paintTreeAt } from '../render/foliage';
import { grain, makeCanvas } from '../render/paint';
import { C } from '../render/palette';
import { drawPerson } from '../render/people';
import { cloudStrip, paintField, paintHills, paintSky, paintTreeLine, paintVerge, skyFor } from '../render/scenery';

type Ctx = CanvasRenderingContext2D;

export interface HeroLook {
  light: Light;
  weather: Weather;
  season: SeasonName;
  /** Christmas lights up on the barn. */
  holiday: boolean;
}

/** The barn stands a little larger than the people in front of it would have it. */
const BARN = 1.16;

/** Where things go for this screen: the family's feet, the middle of the scene, how big a unit is. */
interface Layout {
  w: number;
  h: number;
  s: number;
  cx: number;
  ground: number;
}

/**
 * The title screen: Barn 89 across the yard with everyone out front, under whatever sky there is
 * right now. The place itself is painted once for the size of the screen; the clouds, the lights
 * and the family are what move.
 */
export class Hero {
  private back: HTMLCanvasElement | null = null;
  private front: HTMLCanvasElement | null = null;
  private clouds: HTMLCanvasElement | null = null;
  private key = '';
  private at: Layout = { w: 1, h: 1, s: 1, cx: 0, ground: 0 };
  private measured = -1;
  private keepClear = { left: 0, top: 0, landscape: false };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** The buttons, which the family stands clear of. */
    private readonly controls: HTMLElement,
  ) {}

  /** Paint it afresh next frame (the lettering font has arrived). */
  reset(): void {
    this.key = '';
  }

  draw(clock: number, reduced: boolean, look: HeroLook): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.measured = -1;
    }
    // Where the buttons are, looked up now and then rather than every frame.
    if (this.measured < 0 || clock - this.measured > 1 || clock < this.measured) {
      this.measured = clock;
      const r = this.controls.getBoundingClientRect();
      this.keepClear = { left: r.left, top: r.top, landscape: w > h && h < 520 };
    }
    // The light is stepped, so the painting is redone a handful of times an hour rather than every frame.
    const L = look.light;
    const light = { warm: Math.round(L.warm * 40) / 40, dark: Math.round(L.dark * 8) / 8, lamps: Math.round(L.lamps * 5) / 5 };
    const white = Math.round(look.weather.cover * 4) / 4;
    const cloud = Math.round(look.weather.cloud * 4) / 4;
    const k = this.keepClear;
    const key = [w, h, dpr, light.warm, light.dark, light.lamps, white, cloud, look.season, look.holiday, Math.round(k.left / 4), Math.round(k.top / 4)].join('|');
    if (key !== this.key) {
      this.key = key;
      this.at = k.landscape
        ? { w, h, s: Math.min(h / 330, k.left / 400), cx: k.left / 2 + 6, ground: h * 0.9 }
        : { w, h, s: Math.min(w / 384, h / 700, 1.5), cx: w / 2, ground: Math.min(h * 0.72, k.top - 14) };
      this.paint(dpr, light, look, white, cloud);
    }

    const t = reduced ? 0 : clock;
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.back!, 0, 0, w, h);
    this.live(ctx, t, reduced, light, look);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.front!, 0, 0, w, h);
  }

  /** Sky, country, barn and yard; then the near grass, which goes in front of everyone's feet. */
  private paint(dpr: number, light: { warm: number; dark: number; lamps: number }, look: HeroLook, white: number, cloud: number): void {
    const { w, h, s, cx, ground } = this.at;
    const sky = skyFor(light);
    const { season } = look;
    const horizon = ground - 96 * s;
    const fresh = (old: HTMLCanvasElement | null) => {
      if (old) old.width = old.height = 1;
      const made = makeCanvas(w * dpr, h * dpr);
      made.ctx.scale(dpr, dpr);
      return made;
    };

    const { c, ctx: air } = fresh(this.back);
    this.back = c;
    const sunAt = { x: Math.max(40, cx - 150 * s), y: horizon * (light.warm > 0.06 ? 0.7 : 0.3) };
    paintSky(air, w, horizon, sky, cloud > 0.6 ? undefined : sunAt);
    if (this.clouds) this.clouds.width = 1;
    this.clouds = cloudStrip(Math.max(w, 420), horizon * 0.78, dpr, sky, cloud > 0.5 ? 9 : 3);
    air.drawImage(this.clouds, 0, horizon * 0.1, Math.max(w, 420), horizon * 0.78);
    paintHills(air, w, horizon, sky, 1.5 * s);
    // The land on a layer of its own, so evening can settle on it without touching the sky.
    const land = fresh(null);
    const ctx = land.ctx;
    paintTreeLine(ctx, w, horizon + 5 * s, 19 * s, season, sky, 7, 0.5);
    paintField(ctx, w, horizon, h, season);
    paintTreeLine(ctx, w, horizon + 17 * s, 33 * s, season, sky, 12, 0.2, [cx - 150 * s, cx + 140 * s]);

    // The yard in front of the barn: trodden dirt coming down to where everyone's standing.
    ctx.save();
    ctx.translate(cx, ground);
    ctx.scale(s, s);
    const yard = new Path2D();
    yard.moveTo(-58, -76);
    yard.bezierCurveTo(-96, -48, -190, -30, -212, -2);
    yard.bezierCurveTo(-120, 26, 110, 28, 206, 2);
    yard.bezierCurveTo(180, -28, 96, -46, 60, -76);
    yard.closePath();
    ctx.save();
    ctx.shadowColor = 'rgba(214,184,124,0.9)';
    ctx.shadowBlur = 16 * s * dpr;
    ctx.fillStyle = '#d6b67c';
    ctx.fill(yard);
    ctx.restore();
    ctx.save();
    ctx.clip(yard);
    const { c: grit } = grain('earth', '#fff6dc', '#8a6238', 1.5);
    for (let x = -230; x < 230; x += 154) ctx.drawImage(grit, x, -80, 154, 110);
    ctx.fillStyle = 'rgba(70,44,50,0.2)';
    ctx.fillRect(-90, -78, 190, 10);
    ctx.restore();
    ctx.save();
    ctx.translate(0, -74);
    ctx.scale(BARN, BARN);
    ctx.translate(0, 74);
    paintBarn(ctx, look.holiday, light.lamps);
    ctx.restore();
    // Big trees either side, throwing their shade across the yard to the right.
    for (const [x, y, r, v] of [[-190, -46, 74, 2], [188, -52, 66, 1]] as const) {
      ctx.fillStyle = 'rgba(34,30,62,0.24)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.7, y + 3, r * 1.15, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      paintTreeAt(ctx, 'oak', x, y, r, v, season);
    }
    const edge = Math.max(cx, w - cx) / s + 40;
    railFence(ctx, -118 - Math.ceil((edge - 118) / 34) * 34, -118, -34);
    railFence(ctx, 128, edge, -36);
    // Bales by the door.
    bale(ctx, -158, -34, 21);
    ctx.restore();

    const near = fresh(this.front);
    this.front = near.c;
    const g = near.ctx;
    // Deep grass coming up round the bottom of the picture, darker where the buttons sit on it.
    const line = ground + 20 * s;
    const f = g.createLinearGradient(0, line - 6, 0, line + 60 * s);
    f.addColorStop(0, 'rgba(38,66,32,0)');
    f.addColorStop(1, 'rgba(38,66,32,0.62)');
    g.fillStyle = f;
    g.fillRect(0, line - 6, w, h);
    paintVerge(g, w, line, 20 * s, season, 5, 0.8);
    paintVerge(g, w, line + 26 * s, 34 * s, season, 8, 0.9);
    paintVerge(g, w, line + 66 * s, 50 * s, season, 13, 0.9);
    for (let y = line + 120 * s, i = 0; y < h + 60 * s; y += 60 * s, i++) paintVerge(g, w, y, 58 * s, season, 20 + i, 0.7);
    // Settled at the foot, so what sits over it reads.
    const foot = g.createLinearGradient(0, line + 10 * s, 0, h);
    foot.addColorStop(0, 'rgba(26,34,26,0)');
    foot.addColorStop(0.5, 'rgba(26,34,26,0.4)');
    foot.addColorStop(1, 'rgba(26,34,26,0.6)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = foot;
    g.fillRect(0, line, w, h);
    g.globalCompositeOperation = 'source-over';

    for (const q of [ctx, g]) {
      if (white > 0) {
        q.save();
        q.globalCompositeOperation = 'source-atop';
        q.globalAlpha = white * 0.6;
        q.fillStyle = '#eef4fc';
        q.fillRect(0, q === ctx ? horizon + 26 * s : 0, w, h);
        q.restore();
      }
      // Evening settles over the land the way it does over the homestead: multiplied in, by its own shape.
      const dusk = Math.min(1, light.warm / 0.13);
      if (dusk > 0.1 || light.dark > 0) {
        const shape = makeCanvas(q.canvas.width, q.canvas.height);
        shape.ctx.drawImage(q.canvas, 0, 0);
        shape.ctx.globalCompositeOperation = 'source-in';
        shape.ctx.fillStyle = light.dark > 0.3 ? '#5a64b4' : '#f6c79a';
        shape.ctx.fillRect(0, 0, shape.c.width, shape.c.height);
        q.save();
        q.globalCompositeOperation = 'multiply';
        q.globalAlpha = Math.max(dusk * 0.6, light.dark);
        q.drawImage(shape.c, 0, 0, w, h);
        q.restore();
        shape.c.width = shape.c.height = 1;
      }
    }
    if (light.lamps > 0.2) {
      // Light spilling out of the big door.
      ctx.save();
      ctx.translate(cx, ground);
      ctx.scale(s, s);
      ctx.globalCompositeOperation = 'lighter';
      const spill = ctx.createRadialGradient(0, -78, 6, 0, -58, 130);
      spill.addColorStop(0, `rgba(255,190,96,${0.62 * light.lamps})`);
      spill.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = spill;
      ctx.fillRect(-140, -190, 280, 230);
      ctx.restore();
    }
    air.drawImage(land.c, 0, 0, w, h);
    land.c.width = land.c.height = 1;
  }

  private live(ctx: Ctx, t: number, reduced: boolean, light: { dark: number; lamps: number }, look: HeroLook): void {
    const { s, cx, ground } = this.at;
    ctx.save();
    ctx.translate(cx, ground);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    // String lights along the eave and out to the posts, a couple of bulbs long gone.
    const lit = 0.55 + light.lamps * 0.45;
    const holiday = ['#e2483c', '#3fae5a', '#f2c53d', '#3d7fd6'];
    const run = (x0: number, y0: number, x1: number, y1: number, sag: number, n: number, seed: number) => {
      ctx.strokeStyle = '#3f3230';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1);
      ctx.stroke();
      for (let i = 1; i < n; i++) {
        const f = i / n;
        const x = x0 + (x1 - x0) * f;
        const y = y0 + (y1 - y0) * f + 4 * f * (1 - f) * sag + 3;
        const out = (i + seed) % 7 === 3;
        const tw = 0.8 + 0.2 * Math.sin(t * 2.6 + i * 1.7 + seed);
        if (!out) {
          ctx.globalAlpha = 0.34 * lit * tw;
          ctx.fillStyle = look.holiday ? holiday[i % 4] : '#ffd27a';
          for (const r of [8, 5]) {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = out ? '#8d867c' : look.holiday ? holiday[i % 4] : '#fff3c4';
        ctx.fill();
        ctx.strokeStyle = 'rgba(59,42,32,0.7)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    };
    const eave = -74 - 77 * BARN;
    const post = 103 * BARN;
    run(-post, eave, -200, -112, 12, 7, 1);
    run(post, eave, 200, -112, 12, 7, 4);
    run(-post, eave, post, eave, 17, 16, 2);

    drawDonkey(ctx, DONKEYS[0], { x: 136, y: -30, faceX: -1, walking: false, phase: 0, clock: t, graze: false, bray: !reduced && Math.sin(t * 0.7) > 0.93 });

    const shade = (x: number, y: number, rx: number) => {
      ctx.fillStyle = 'rgba(34,30,62,0.22)';
      ctx.beginPath();
      ctx.ellipse(x + rx * 0.7, y + 0.5, rx * 1.5, rx * 0.2, -0.03, 0, Math.PI * 2);
      ctx.fill();
    };
    // The family, lined up and waving.
    const row: [keyof typeof FAMILY, number, number][] = [
      ['grandpa', -112, 1],
      ['megan', -58, -2],
      ['jason', -6, 2],
      ['jay', 48, -1],
      ['natalie', 96, 2],
    ];
    row.forEach(([id, x, y], i) => {
      const wave = !reduced && Math.sin(t * 1.3 + i * 1.7) > 0.55;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.62, 1.62);
      shade(0, 0, 14);
      drawPerson(ctx, FAMILY[id].look, { x: 0, y: 0, faceX: i <= 2 ? 1 : -1, speed01: 0, walkPhase: 0, clock: t + i, action: wave ? 'wave' : 'none', hold: id === 'megan' ? 'basket' : null });
      ctx.restore();
    });
    ctx.save();
    ctx.scale(1.2, 1.2);
    shade(116, 5, 14);
    drawDog(ctx, DOGS[0], { x: 116, y: 5, faceX: -1, pose: 'sit', phase: 0, clock: t, wag: 0.9 });
    drawDog(ctx, DOGS[1], { x: -126, y: 9, faceX: 1, pose: 'lie', phase: 0, clock: t + 2, wag: 0.4 });
    ctx.restore();
    ctx.save();
    ctx.translate(30, 10);
    ctx.scale(1.3, 1.3);
    drawKittenFigure(ctx, { x: 0, y: 0, faceX: -1, coat: COATS.orangeTabby, pose: 'sit', phase: 0, speed: 0, alarm: 0, happy: true, clock: t });
    ctx.restore();
    ctx.save();
    ctx.translate(-157, -72);
    drawKittenFigure(ctx, { x: 0, y: 0, faceX: 1, coat: COATS.tuxedo, pose: 'lie', phase: 0, speed: 0, alarm: 0, happy: false, clock: t });
    ctx.restore();
    ctx.restore();
  }
}

/** Barn 89 face on, its doorstep at (0, -72): red metal, white trim, grey roof, the big door rolled back. */
function paintBarn(ctx: Ctx, holiday: boolean, lamps: number): void {
  const by = -72;
  const half = 104;
  const eave = by - 78;
  const peak = eave - 44;
  ctx.save();
  ctx.lineJoin = 'round';
  // Its shadow, out to the right.
  ctx.fillStyle = 'rgba(34,30,62,0.26)';
  ctx.beginPath();
  ctx.moveTo(-half, by);
  ctx.lineTo(half, by);
  ctx.lineTo(half + 74, by + 8);
  ctx.lineTo(half + 40, by + 13);
  ctx.lineTo(-half + 26, by + 9);
  ctx.closePath();
  ctx.fill();
  const wall = new Path2D();
  wall.moveTo(-half, by);
  wall.lineTo(-half, eave);
  wall.lineTo(0, peak);
  wall.lineTo(half, eave);
  wall.lineTo(half, by);
  wall.closePath();
  ctx.save();
  ctx.clip(wall);
  ribbedMetal(ctx, -half, peak, half * 2, by - peak, C.barnRed, 89);
  // Lit from the left, and dark up under the eaves.
  const g = ctx.createLinearGradient(-half, 0, half, 0);
  g.addColorStop(0, 'rgba(255,214,160,0.24)');
  g.addColorStop(0.5, 'rgba(255,214,160,0)');
  g.addColorStop(1, 'rgba(40,20,56,0.36)');
  ctx.fillStyle = g;
  ctx.fillRect(-half, peak, half * 2, by - peak);
  for (const [lw, a] of [[30, 0.14], [18, 0.2]] as const) {
    ctx.beginPath();
    ctx.moveTo(-half - 6, eave + 4);
    ctx.lineTo(0, peak + 2);
    ctx.lineTo(half + 6, eave + 4);
    ctx.strokeStyle = `rgba(40,16,40,${a})`;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60,44,50,0.7)';
  ctx.fillRect(-half, by - 5, half * 2, 5);
  ctx.restore();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.stroke(wall);
  const board = (x: number, y: number, w: number, h: number, fill: string = C.white, lw = 1.5) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = lw;
    ctx.strokeRect(x, y, w, h);
  };
  for (const x of [-half, half - 9]) {
    board(x, eave, 9, by - eave);
    ctx.fillStyle = 'rgba(80,64,96,0.3)';
    ctx.fillRect(x + 6, eave + 1, 2.4, by - eave - 2);
  }
  // Roof: a grey metal edge over a white bargeboard.
  const rake = (dy: number, color: string, lw: number) => {
    ctx.beginPath();
    ctx.moveTo(-half - 13, eave + 6 + dy);
    ctx.lineTo(0, peak - 3 + dy);
    ctx.lineTo(half + 13, eave + 6 + dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  ctx.lineJoin = 'miter';
  rake(-1, C.ink, 14.5);
  rake(2, '#fffaf0', 5);
  rake(-4.4, '#8b96ab', 5.6);
  rake(-6.2, '#c9d2de', 1.8);
  ctx.lineJoin = 'round';
  // The door.
  const dw = 84;
  const dh = 62;
  barnInside(ctx, -dw / 2, by - dh, dw, dh, 5);
  if (lamps > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,160,70,${lamps * 0.42})`;
    ctx.fillRect(-dw / 2, by - dh, dw, dh);
    ctx.restore();
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-dw / 2, by - dh, dw, dh);
  ribbedMetal(ctx, dw / 2 - 2, by - dh, 34, dh, '#dfe2e6', 4);
  ctx.strokeStyle = '#fffaf0';
  ctx.lineWidth = 3;
  ctx.strokeRect(dw / 2, by - dh + 2, 30, dh - 4);
  ctx.beginPath();
  ctx.moveTo(dw / 2 + 1, by - 3);
  ctx.lineTo(dw / 2 + 29, by - dh + 3);
  ctx.stroke();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(dw / 2 - 2, by - dh, 34, dh);
  board(-dw / 2 - 6, by - dh - 7, dw + 46, 6.4);
  // Name board, up in the gable.
  ctx.fillStyle = 'rgba(40,16,40,0.36)';
  ctx.fillRect(-50, eave - 11, 104, 26);
  board(-52, eave - 14, 104, 26, '#fff8e8', 1.8);
  ctx.strokeStyle = 'rgba(184,56,44,0.7)';
  ctx.lineWidth = 0.9;
  ctx.strokeRect(-49, eave - 11, 98, 20);
  ctx.fillStyle = C.barnRed;
  ctx.font = '800 20px "Rokkitt", Rockwell, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BARN 89', 0, eave + 0.6);
  if (holiday) {
    // A wreath over the door.
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(-74 + Math.cos(a) * 9, by - 40 + Math.sin(a) * 9, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 ? '#2f6b34' : '#4d8f45';
      ctx.fill();
    }
    ctx.fillStyle = '#d23f37';
    for (const [dx, dy] of [[-3, 9], [3, 9], [0, 11]]) {
      ctx.beginPath();
      ctx.arc(-74 + dx, by - 40 + dy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function railFence(ctx: Ctx, x0: number, x1: number, y: number): void {
  ctx.fillStyle = 'rgba(34,30,62,0.2)';
  ctx.fillRect(x0, y - 1, x1 - x0 + 14, 3);
  for (const hy of [9, 19]) {
    ctx.fillStyle = '#5b4636';
    ctx.fillRect(x0, y - hy - 2.4, x1 - x0, 5);
    ctx.fillStyle = '#b39a7c';
    ctx.fillRect(x0, y - hy - 1.6, x1 - x0, 2.6);
    ctx.fillStyle = 'rgba(255,244,214,0.6)';
    ctx.fillRect(x0, y - hy - 1.8, x1 - x0, 0.9);
  }
  for (let x = x0; x <= x1; x += 34) {
    ctx.fillStyle = '#5b4636';
    ctx.fillRect(x - 3.4, y - 26, 6.8, 27);
    ctx.fillStyle = '#a98f72';
    ctx.fillRect(x - 2.4, y - 25, 3, 25);
    ctx.fillStyle = 'rgba(255,244,214,0.7)';
    ctx.fillRect(x - 3.4, y - 26, 6.8, 1.6);
  }
}

/** A round bale on its side, end on. */
function bale(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = 'rgba(34,30,62,0.24)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.6, y + 1, r * 1.5, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 1.4, r * 0.1, x, y - r, r * 1.1);
  g.addColorStop(0, '#f6dc8c');
  g.addColorStop(0.6, '#dcb350');
  g.addColorStop(1, '#a5752c');
  ctx.beginPath();
  ctx.arc(x, y - r, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(x, y - r, r * (1 - i * 0.16), i * 1.3, i * 1.3 + 4.6);
    ctx.strokeStyle = i % 2 ? 'rgba(120,78,26,0.55)' : 'rgba(255,240,180,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
