import { DOGS, FAMILY, type FamilyId, type HatKind } from '../../content/cast';
import { clamp, lerp } from '../../core/math';
import { drawDog } from '../../render/animals';
import { C } from '../../render/palette';
import { Backdrop, paintLawn, stamp } from '../../render/scenery';
import { drawPerson } from '../../render/people';
import { Calls, football, type Ctx } from './draw';
import { CATCH_R, FIELD, QB, type PassingEvent, type PassingGame } from './passing';

const FIELD_DOGS = [DOGS.find((d) => d.id === 'annie')!, DOGS.find((d) => d.id === 'axle')!];
/** Lawn left around the field. */
const PAD = 14;
const BOX_W = FIELD.halfW * 2 + PAD * 2;
const BOX_H = FIELD.length + PAD * 2;
/** People are drawn a little small so the field reads as a field. */
const FIGURE = 0.8;

/** Draws Go Long: the venue lawn from above, chalked up as a football field. */
export class PassingView {
  insetTop = 0;
  passer: FamilyId = 'natalie';
  receivers: [FamilyId, FamilyId] = ['jay', 'jason'];
  hat: HatKind | undefined;
  private readonly backdrop = new Backdrop();
  private ctx: Ctx;
  private vw = 1;
  private vh = 1;
  private dpr = 1;
  private s = 1;
  private ox = 0;
  private oy = 0;
  /** In landscape the field runs left to right instead of up the screen. */
  private wide = false;
  private calls = new Calls();
  private clock = 0;
  private throwT = 9;
  private faceX = 1;
  private cheer = -1;
  private cheerT = 0;
  private dogHas = -1;
  private facing = [1, 1];
  private last: { x: number; y: number }[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly game: PassingGame,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(w: number, h: number, dpr: number): void {
    this.vw = w;
    this.vh = h;
    this.dpr = Math.min(2, dpr);
    if (this.canvas.width !== Math.round(w * this.dpr)) this.canvas.width = Math.round(w * this.dpr);
    if (this.canvas.height !== Math.round(h * this.dpr)) this.canvas.height = Math.round(h * this.dpr);
    const top = this.insetTop + 4;
    const availH = h - top - 6;
    this.wide = w > h * 1.1;
    const bw = this.wide ? BOX_H : BOX_W;
    const bh = this.wide ? BOX_W : BOX_H;
    this.s = Math.min(w / bw, availH / bh);
    this.ox = (w - bw * this.s) / 2;
    this.oy = top + (availH - bh * this.s) / 2;
  }

  /** Field to screen (CSS pixels). */
  private at(fx: number, fy: number): { x: number; y: number } {
    return this.wide
      ? { x: this.ox + (fy + PAD) * this.s, y: this.oy + (fx + FIELD.halfW + PAD) * this.s }
      : { x: this.ox + (fx + FIELD.halfW + PAD) * this.s, y: this.oy + (FIELD.length + PAD - fy) * this.s };
  }

  /** Screen (CSS pixels) to field. */
  toField(x: number, y: number): { x: number; y: number } {
    return this.wide
      ? { x: (y - this.oy) / this.s - FIELD.halfW - PAD, y: (x - this.ox) / this.s - PAD }
      : { x: (x - this.ox) / this.s - FIELD.halfW - PAD, y: FIELD.length + PAD - (y - this.oy) / this.s };
  }

  reset(): void {
    this.calls.clear();
    this.throwT = 9;
    this.cheer = this.dogHas = -1;
    this.cheerT = 0;
    this.last = [];
  }

  handleEvent(e: PassingEvent): void {
    const g = this.game;
    const b = g.ball;
    const spot = b ? this.at(b.x, b.y) : this.at(0, 200);
    const say = (text: string, good: boolean, size = 20) => this.calls.add(text, spot.x, spot.y - 30 * this.s, good ? C.barnRed : C.ink, size);
    if (e.type === 'hike') {
      this.cheer = this.dogHas = -1;
    } else if (e.type === 'throw') {
      this.throwT = 0;
      if (b) this.faceX = this.at(b.x, b.y).x >= this.at(QB.x, QB.y).x ? 1 : -1;
    } else if (e.type === 'catch') {
      this.cheer = e.receiver;
      this.cheerT = 1.3;
      say(e.touchdown ? 'Touchdown!' : `${e.yards} ${e.yards === 1 ? 'yard' : 'yards'}`, true, e.touchdown ? 24 : 20);
    } else if (e.type === 'pick') {
      this.dogHas = e.dog;
      say(`${FIELD_DOGS[e.dog].name} has it!`, false);
    } else if (e.type === 'drop') {
      const name = FAMILY[this.receivers[e.receiver]].name;
      say(e.miss === 'behind' ? `Behind ${name}` : e.miss === 'ahead' ? `Too far ahead` : `Wide of ${name}`, false);
    }
    else if (e.type === 'late') this.calls.add('Too late', this.at(0, 150).x, this.at(0, 150).y, C.ink, 20);
    else if (e.type === 'done') this.cheerT = 2.4;
  }

  update(dt: number): void {
    const g = this.game;
    this.clock += dt;
    this.calls.update(dt);
    this.throwT += dt;
    this.cheerT = Math.max(0, this.cheerT - dt);
    g.receivers.forEach((r, i) => {
      const now = this.at(r.x, r.y);
      const was = this.last[i];
      if (was && Math.abs(now.x - was.x) > 0.05) this.facing[i] = now.x > was.x ? 1 : -1;
      this.last[i] = now;
    });
  }

  /** The field, its chalk and the lawn round it: painted once. */
  private paintField(ctx: Ctx): void {
    const s = this.s;
    paintLawn(ctx, this.vw, this.vh);
    // Everything flat on the grass is drawn in field units: x across, y up the field.
    const o = this.at(0, 0);
    if (this.wide) ctx.setTransform(0, this.dpr * s, this.dpr * s, 0, this.dpr * o.x, this.dpr * o.y);
    else ctx.setTransform(this.dpr * s, 0, 0, -this.dpr * s, this.dpr * o.x, this.dpr * o.y);
    const W = FIELD.halfW;
    ctx.fillStyle = '#7fb84a';
    ctx.fillRect(-W, 0, W * 2, FIELD.length);
    // Mowing stripes, five yards wide.
    ctx.fillStyle = 'rgba(240,255,190,0.17)';
    for (let y = 20; y < FIELD.length; y += 100) ctx.fillRect(-W, y, W * 2, 50);
    // The end zone, in barn red.
    ctx.fillStyle = '#ad4334';
    ctx.fillRect(-W, FIELD.endZone, W * 2, FIELD.length - FIELD.endZone);
    // Mown close: the nap shows through the stripes and the paint alike.
    stamp(ctx, 'grass', -W, 0, W * 2, FIELD.length, '#e6f2a0', '#3c6b2c', 300);
    // Chalk: the edge, a line every ten yards, the line everyone starts on.
    ctx.strokeStyle = 'rgba(255,250,240,0.9)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-W, 0, W * 2, FIELD.length);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const y of [FIELD.line + 100, FIELD.line + 200, FIELD.endZone]) {
      ctx.moveTo(-W, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let y = FIELD.line + 50; y < FIELD.endZone; y += 100) {
      for (const x of [-W, -50, 50, W]) {
        ctx.moveTo(x - (Math.abs(x) === W ? 0 : 6), y);
        ctx.lineTo(x + (x === -W ? 12 : x === W ? -12 : 6), y);
      }
    }
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(255,250,240,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-W, FIELD.line);
    ctx.lineTo(W, FIELD.line);
    ctx.stroke();
    ctx.restore();
  }

  render(): void {
    const ctx = this.ctx;
    const g = this.game;
    const s = this.s;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.backdrop.draw(ctx, (c) => this.paintField(c));

    // Everything flat on the grass is drawn in field units: x across, y up the field.
    const o = this.at(0, 0);
    if (this.wide) ctx.setTransform(0, this.dpr * s, this.dpr * s, 0, this.dpr * o.x, this.dpr * o.y);
    else ctx.setTransform(this.dpr * s, 0, 0, -this.dpr * s, this.dpr * o.x, this.dpr * o.y);

    const W = FIELD.halfW;
    // The play, chalked on like a page from a playbook.
    const routeAlpha = g.phase === 'huddle' ? Math.min(1, g.t * 4) : g.phase === 'live' ? 0.42 : 0;
    if (routeAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = routeAlpha;
      ctx.strokeStyle = '#fff8e9';
      ctx.fillStyle = '#fff8e9';
      for (const r of g.receivers) {
        const pts = r.route;
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        const a = pts[pts.length - 2];
        const b = pts[pts.length - 1];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(ang) * 9, b.y + Math.sin(ang) * 9);
        ctx.lineTo(b.x + Math.cos(ang + 2.4) * 8, b.y + Math.sin(ang + 2.4) * 8);
        ctx.lineTo(b.x + Math.cos(ang - 2.4) * 8, b.y + Math.sin(ang - 2.4) * 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Where the throw is coming down, closing as it arrives.
    const b = g.ball;
    if (b && g.phase === 'air') {
      const k = clamp(b.t / b.T, 0, 1);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(b.x - 6, b.y - 6);
      ctx.lineTo(b.x + 6, b.y + 6);
      ctx.moveTo(b.x - 6, b.y + 6);
      ctx.lineTo(b.x + 6, b.y - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x, b.y, lerp(CATCH_R * 1.9, CATCH_R * 0.55, k), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(59,42,32,0.6)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Standing things, drawn upright, nearest last.
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawWords(ctx);
    const things: { y: number; draw: () => void }[] = [];
    const stand = (fx: number, fy: number, scale: number, draw: () => void) => {
      const p = this.at(fx, fy);
      things.push({
        y: p.y,
        draw: () => {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(s * scale, s * scale);
          draw();
          ctx.restore();
        },
      });
    };
    for (const [cx, cy] of [[-W, FIELD.endZone], [W, FIELD.endZone], [-W, FIELD.length], [W, FIELD.length]] as const) stand(cx, cy, 1, () => cone(ctx));
    g.receivers.forEach((r, i) => {
      const cheering = this.cheerT > 0 && (this.cheer === i || g.phase === 'complete');
      stand(r.x, r.y, FIGURE, () =>
        drawPerson(ctx, FAMILY[this.receivers[i]].look, {
          x: 0,
          y: 0,
          faceX: this.facing[i],
          speed01: r.moving ? 0.9 : 0,
          walkPhase: this.clock * 13 + i * 2,
          clock: this.clock,
          action: cheering ? 'cheer' : 'none',
          hold: null,
        }),
      );
      if (g.last === 'catch' && this.cheer === i && g.phase === 'after') stand(r.x, r.y - 0.5, 1, () => football(ctx, 0, -62 * FIGURE, 13, -0.5));
    });
    g.round.dogs.forEach((_, i) => {
      const d = g.dogAt(i);
      const has = this.dogHas === i && g.phase === 'after';
      stand(d.x, d.y, FIGURE, () => {
        drawDog(ctx, FIELD_DOGS[i], { x: 0, y: 0, faceX: d.faceX, pose: 'run', phase: this.clock * (has ? 18 : 12), clock: this.clock, wag: has ? 1 : 0.6 });
        if (has) football(ctx, d.faceX * 17 * FIELD_DOGS[i].size!, -15 * FIELD_DOGS[i].size!, 12, 0.2);
      });
    });
    const throwing = this.throwT < 0.32;
    const held = g.phase === 'huddle' || g.phase === 'live';
    stand(QB.x, QB.y, FIGURE, () => {
      const L = FAMILY[this.passer].look;
      // Ball tucked in the huddle, cocked by the ear once the play is on.
      const hand = g.phase === 'live' ? { x: -5, y: -47 } : { x: 9, y: -27 };
      drawPerson(ctx, L, {
        x: 0,
        y: 0,
        faceX: this.faceX,
        speed01: 0,
        walkPhase: 0,
        clock: this.clock,
        hat: this.hat,
        action: throwing ? 'throw' : this.cheerT > 0 && g.phase === 'complete' ? 'cheer' : 'none',
        actionT: throwing ? 1 - this.throwT / 0.32 : 0,
        hands: held ? { front: hand, back: { x: 4, y: -26 } } : undefined,
      });
      if (held) football(ctx, this.faceX * (hand.x + 2) * L.scale, (hand.y - 3) * L.scale, 13, g.phase === 'live' ? -0.9 : 0.1);
    });
    things.sort((p, q) => p.y - q.y);
    for (const t of things) t.draw();

    // The ball in the air, bigger the higher it is.
    if (b && g.phase === 'air') {
      const k = clamp(b.t / b.T, 0, 1);
      const from = this.at(b.fromX, b.fromY);
      const to = this.at(b.x, b.y);
      const far = Math.hypot(b.x - b.fromX, b.y - b.fromY);
      const lift = Math.sin(Math.PI * k) * (26 + far * 0.16);
      const x = lerp(from.x, to.x, k);
      const y = lerp(from.y, to.y, k);
      ctx.beginPath();
      ctx.ellipse(x, y, 7 * s, 3 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(48,40,20,0.22)';
      ctx.fill();
      ctx.save();
      ctx.translate(x, y - (lift + 34 * FIGURE * (1 - k)) * s);
      ctx.scale(s * (1 + lift / 160), s * (1 + lift / 160));
      football(ctx, 0, 0, 14, Math.atan2(to.y - from.y, to.x - from.x) + Math.sin(this.clock * 30) * 0.08);
      ctx.restore();
    }
    this.calls.draw(ctx, 4, this.vw - 4);
  }

  /** Yard numbers and the end zone lettering, the right way up whichever way the field runs. */
  private drawWords(ctx: Ctx): void {
    const s = this.s;
    ctx.save();
    ctx.fillStyle = 'rgba(255,250,240,0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(17 * s)}px "Rokkitt", Rockwell, Georgia, serif`;
    for (const yards of [10, 20]) {
      for (const side of [-1, 1]) {
        const p = this.at(side * (FIELD.halfW - 26), FIELD.line + yards * 10 + (this.wide ? 0 : 15));
        ctx.fillText(String(yards), p.x + (this.wide ? -15 * s : 0), p.y);
      }
    }
    const mid = this.at(0, (FIELD.endZone + FIELD.length) / 2);
    ctx.translate(mid.x, mid.y);
    if (this.wide) ctx.rotate(-Math.PI / 2);
    ctx.font = `900 ${Math.round(23 * s)}px "Rokkitt", Rockwell, Georgia, serif`;
    ctx.fillStyle = 'rgba(255,250,240,0.85)';
    ctx.fillText('B A R N   8 9', 0, 1);
    ctx.restore();
  }
}

/** A little orange cone at the corner of the end zone. */
function cone(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(-5, 0);
  ctx.lineTo(-1.6, -12);
  ctx.lineTo(1.6, -12);
  ctx.lineTo(5, 0);
  ctx.closePath();
  ctx.fillStyle = '#f08a24';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
  ctx.fillStyle = C.white;
  ctx.fillRect(-2.9, -7.4, 5.8, 2.4);
}
