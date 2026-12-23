import { DOGS, FAMILY, type FamilyId, type HatKind } from '../../content/cast';
import { drawDog } from '../../render/animals';
import { C } from '../../render/palette';
import { drawPerson } from '../../render/people';
import { Backdrop } from '../../render/scenery';
import { arenaBackdrop, ballShadow, Calls, SideStage, volleyball, type Ctx } from './draw';
import { BALL_R, HALF, NET_H, PLAYER_SPEED, type Side, type VolleyEvent, type VolleyGame } from './volley';

const ANNIE = DOGS.find((d) => d.id === 'annie')!;
/** Play runs from -HALF to HALF; the stage starts a little to the left of that. */
const PAD = 12;
/** People are drawn large enough that the net tops out about head high. */
const FIGURE = 1.2;
/** How long their jump lasts when they hit one hard. */
const SPIKE_T = 0.42;

/** Draws Arena Volleyball: the sand from the side, a net across the middle, one player each side. */
export class VolleyView {
  insetTop = 0;
  you: FamilyId = 'jay';
  them: FamilyId = 'natalie';
  /** Back by the net post, pleased for whoever wins the point. */
  watching: FamilyId | null = null;
  hat: HatKind | undefined;
  private readonly backdrop = new Backdrop();
  private ctx: Ctx;
  private stage: SideStage;
  private calls = new Calls();
  private clock = 0;
  private spin = 0;
  private walk = { you: 0, them: 0 };
  private hitT = { you: 0, them: 0 };
  /** Seconds left of their jump for a ball hit hard. */
  private spikeT = 0;
  private cheer: Side | null = null;
  private cheerT = 0;
  private wag = 0.3;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly game: VolleyGame,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.stage = new SideStage(canvas, HALF * 2 + PAD * 2, 230);
  }

  resize(w: number, h: number, dpr: number): void {
    this.stage.resize(w, h, dpr, this.insetTop);
  }

  reset(): void {
    this.calls.clear();
    this.cheer = null;
    this.cheerT = 0;
    this.hitT = { you: 0, them: 0 };
  }

  handleEvent(e: VolleyEvent): void {
    const g = this.game;
    if (e.type === 'serve' || e.type === 'hit') this.hitT[e.by] = 0.22;
    if (e.type === 'hit' && e.hard) this.spikeT = SPIKE_T;
    else if (e.type === 'point') {
      const mine = e.to === 'you';
      this.cheer = e.to;
      this.cheerT = 1.1;
      if (mine) this.wag = 1;
      const text = e.why === 'out' ? 'Out!' : mine ? 'Point!' : `${FAMILY[this.them].name}'s point`;
      this.calls.add(text, g.ball.x, -46, mine ? C.barnRed : C.ink, 20);
    } else if (e.type === 'done') {
      this.cheer = e.won ? 'you' : 'them';
      this.cheerT = 3;
    }
  }

  update(dt: number): void {
    const g = this.game;
    this.clock += dt;
    this.calls.update(dt);
    this.cheerT = Math.max(0, this.cheerT - dt);
    this.wag = Math.max(0.3, this.wag - dt * 0.5);
    for (const side of ['you', 'them'] as const) {
      this.hitT[side] = Math.max(0, this.hitT[side] - dt);
      if (side === 'them') this.spikeT = Math.max(0, this.spikeT - dt);
      this.walk[side] += Math.abs(g[side].vx) * dt * 0.2;
    }
    if (g.phase !== 'serve') this.spin += (g.ball.vx / BALL_R) * dt * 0.35;
  }

  render(): void {
    const ctx = this.ctx;
    const g = this.game;
    const st = this.stage;
    st.begin(ctx);
    this.backdrop.draw(ctx, (c) => arenaBackdrop(c, st, [58]));
    ctx.translate(HALF + PAD, 0);
    const lo = st.left - HALF - PAD;
    const hi = st.right - HALF - PAD;

    // The court: a rope pegged into the sand.
    ctx.strokeStyle = 'rgba(59,42,32,0.5)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-HALF, 5);
    ctx.lineTo(HALF, 5);
    ctx.stroke();
    ctx.strokeStyle = C.white;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const x of [-HALF, HALF]) {
      ctx.beginPath();
      ctx.rect(x - 2, -4, 4, 10);
      ctx.fillStyle = C.barnRed;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = C.ink;
      ctx.stroke();
    }

    // Annie, watching from the back corner.
    drawDog(ctx, ANNIE, { x: HALF - 40, y: -24, faceX: -1, pose: this.wag > 0.6 ? 'sit' : 'lie', phase: 0, clock: this.clock, wag: this.wag });

    if (this.watching) drawPerson(ctx, FAMILY[this.watching].look, { x: -20, y: -26, faceX: 1, speed01: 0, walkPhase: 0, clock: this.clock + 1.7, action: this.cheerT > 0 ? 'cheer' : 'none' });

    // Far post, then the net running back to it.
    const post = (x: number, base: number, top: number) => {
      ctx.beginPath();
      ctx.roundRect(x - 2.5, -top, 5, top - base, 1.5);
      ctx.fillStyle = C.woodLight;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = C.ink;
      ctx.stroke();
    };
    const dx = 15;
    const dy = 15;
    post(dx, dy, NET_H + dy + 5);
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(0, -NET_H);
    ctx.lineTo(dx, -NET_H - dy);
    ctx.lineTo(dx, -30 - dy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,250,240,0.4)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(59,42,32,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let y = 36; y < NET_H; y += 6) {
      ctx.moveTo(0, -y);
      ctx.lineTo(dx, -y - dy);
    }
    for (let i = 1; i < 4; i++) {
      ctx.moveTo((dx * i) / 4, -30 - (dy * i) / 4);
      ctx.lineTo((dx * i) / 4, -NET_H - (dy * i) / 4);
    }
    ctx.stroke();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(0, -NET_H);
    ctx.lineTo(dx, -NET_H - dy);
    ctx.stroke();
    ctx.strokeStyle = C.white;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Where to stand: the spot the ball is coming down to.
    if (g.phase === 'rally' && g.landingX < 0 && g.ball.vx < 0) {
      const pulse = 1 + Math.sin(this.clock * 9) * 0.08;
      ctx.beginPath();
      ctx.ellipse(g.landingX, 3, 17 * pulse, 5 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(242,197,61,0.45)';
      ctx.fill();
      ctx.strokeStyle = C.goldDark;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Where your return will come down if you stay put: chalk crossed on their sand.
    const rx = g.returnX;
    if (rx !== null) {
      ctx.lineCap = 'round';
      for (const [col, w] of [[C.ink, 5.4], [C.white, 3]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(rx - 9, 0);
        ctx.lineTo(rx + 9, 7);
        ctx.moveTo(rx + 9, 0);
        ctx.lineTo(rx - 9, 7);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }

    this.drawPlayer(ctx, 'them');
    this.drawPlayer(ctx, 'you');
    post(0, 0, NET_H + 5);

    ballShadow(ctx, g.ball.x, 4, BALL_R, g.ball.y);
    volleyball(ctx, g.ball.x, -g.ball.y, BALL_R, this.spin);
    this.calls.draw(ctx, lo, hi);
  }

  private drawPlayer(ctx: Ctx, side: Side): void {
    const g = this.game;
    const p = g[side];
    const who = side === 'you' ? this.you : this.them;
    const L = FAMILY[who].look;
    const face = side === 'you' ? 1 : -1;
    const cheering = this.cheerT > 0 && this.cheer === side;
    const serving = g.phase === 'serve' && g.server === side;
    const hit = this.hitT[side] / 0.22;
    // Arms together out in front, popping up through the ball on a bump.
    // Off the sand and one arm over the top for a ball hit hard.
    const jump = side === 'them' && this.spikeT > 0 ? Math.sin(Math.PI * (1 - this.spikeT / SPIKE_T)) : 0;
    const hands = serving
      ? { front: { x: 11, y: -51 }, back: { x: 4, y: -30 } }
      : jump > 0
        ? { front: { x: 12, y: -58 }, back: { x: 6, y: -30 } }
        : { front: { x: 13 + hit * 2, y: -27 - hit * 14 }, back: { x: 10.5 + hit * 2, y: -25.5 - hit * 14 } };
    ctx.save();
    ctx.translate(p.x, -jump * 26);
    ctx.scale(FIGURE, FIGURE);
    drawPerson(ctx, L, {
      x: 0,
      y: 0,
      faceX: face,
      speed01: Math.min(1, Math.abs(p.vx) / PLAYER_SPEED),
      walkPhase: this.walk[side],
      clock: this.clock,
      hat: side === 'you' ? this.hat : undefined,
      action: cheering ? 'cheer' : 'none',
      hands: cheering ? undefined : hands,
    });
    ctx.restore();
  }
}
