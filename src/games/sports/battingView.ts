import { DOGS, FAMILY, type FamilyId, type HatKind } from '../../content/cast';
import { clamp, lerp } from '../../core/math';
import { drawDog } from '../../render/animals';
import { C } from '../../render/palette';
import { drawPerson } from '../../render/people';
import { SWING_T, type BattingEvent, type BattingGame, type Grade, type PitchKind } from './batting';
import { arenaBackdrop, ballShadow, baseball, bat, Calls, fromLocal, SideStage, type Ctx } from './draw';

const AXLE = DOGS.find((d) => d.id === 'axle')!;
const BATTER_X = 50;
const PITCHER_X = 246;
const FIELDER_X = 204;
/** Where bat meets ball, over the plate. */
const CONTACT = { x: 82, y: 30 };
const BALL_R = 4.6;
const G = 430;
/** How high each pitch loops on its way in. */
const ARC: Record<PitchKind, number> = { fast: 3, change: 13, lob: 46 };
/** How the ball leaves the bat: speed across, speed up. */
const OFF_BAT: Record<Grade, [number, number]> = { homer: [300, 350], triple: [380, 215], double: [330, 150], single: [290, 50], foul: [-150, 310], miss: [0, 0], take: [0, 0] };

type P = { x: number; y: number };
const mix = (a: P, b: P, t: number): P => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const ease = (t: number): number => t * t * (3 - 2 * t);

/** Draws Batting Practice: the arena from the side, the pitcher on the right, you at the plate. */
export class BattingView {
  insetTop = 0;
  batter: FamilyId = 'jay';
  pitcher: FamilyId = 'jason';
  /** Out in the field behind the pitcher, when there's a third. */
  fielder: FamilyId | null = null;
  hat: HatKind | undefined;
  private ctx: Ctx;
  private stage: SideStage;
  private calls = new Calls();
  private clock = 0;
  private spin = 0;
  /** Seconds since the swing began (a big number when the bat is back on the shoulder). */
  private swingT = 9;
  private sincePitch = 9;
  /** The ball once it has been hit, or has gone by. */
  private fly: { x: number; y: number; vx: number; vy: number; rest: boolean } | null = null;
  private cheerT = 0;
  private axle = { x: 168, to: 168, phase: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly game: BattingGame,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.stage = new SideStage(canvas, 300, 190);
  }

  resize(w: number, h: number, dpr: number): void {
    this.stage.resize(w, h, dpr, this.insetTop);
  }

  reset(): void {
    this.calls.clear();
    this.swingT = this.sincePitch = 9;
    this.fly = null;
    this.cheerT = 0;
    this.axle = { x: 168, to: 168, phase: 0 };
  }

  /** Where the pitcher lets go of the ball. */
  private release(): P {
    return fromLocal(FAMILY[this.pitcher].look, PITCHER_X, 0, -1, 14, -41);
  }

  /** The pitch on its way in (and on past the plate if nobody swings). */
  private pitchPos(): P {
    const g = this.game;
    const from = this.release();
    const p = g.progress;
    const x = lerp(from.x, CONTACT.x, p);
    const y = lerp(-from.y, CONTACT.y, Math.min(1, p)) + Math.sin(Math.PI * Math.min(1, p)) * ARC[g.kind] - Math.max(0, p - 1) * 26;
    return { x, y: -y };
  }

  handleEvent(e: BattingEvent): void {
    const g = this.game;
    if (e.type === 'windup') {
      this.fly = null;
      this.swingT = 9;
      this.axle.to = 168;
    } else if (e.type === 'pitch') this.sincePitch = 0;
    else if (e.type === 'swing') this.swingT = 0;
    else if (e.type === 'outcome') {
      const at = this.pitchPos();
      const hit = e.grade !== 'miss' && e.grade !== 'take';
      const [vx, vy] = OFF_BAT[e.grade];
      // A swing and a miss, or no swing: the ball carries on into the hay.
      this.fly = hit ? { x: CONTACT.x, y: CONTACT.y, vx, vy, rest: false } : { x: at.x, y: -at.y, vx: -(PITCHER_X - CONTACT.x) / g.travel, vy: -20, rest: false };
      const where = e.late ? 'late' : 'early';
      const text =
        e.grade === 'homer'
          ? `Home run! ${e.feet} ft`
          : e.grade === 'triple'
            ? `Triple! ${e.feet} ft`
            : e.grade === 'double'
              ? `Double! ${e.feet} ft`
              : e.grade === 'single'
                ? 'Single'
                : e.grade === 'foul'
                  ? `Foul, a touch ${where}`
                  : e.grade === 'miss'
                    ? `Too ${where}`
                    : 'No swing';
      this.calls.add(text, 150, -104, e.bases > 0 ? C.barnRed : C.ink, e.grade === 'homer' ? 24 : 20);
      if (e.bases >= 2) this.cheerT = 1.4;
      if (e.bases > 0 && e.grade !== 'homer') this.axle.to = 380;
    } else if (e.type === 'done') this.cheerT = 2.4;
  }

  update(dt: number): void {
    this.clock += dt;
    this.calls.update(dt);
    this.swingT += dt;
    this.sincePitch += dt;
    this.cheerT = Math.max(0, this.cheerT - dt);
    const f = this.fly;
    if (f && !f.rest) {
      f.vy -= G * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      this.spin += dt * 14;
      if (f.y < BALL_R) {
        f.y = BALL_R;
        f.vy = Math.abs(f.vy) * 0.42;
        f.vx *= 0.7;
        if (f.vy < 30) f.rest = Math.abs(f.vx) < 20;
      }
      // The hay behind the plate stops anything that gets that far.
      if (f.vx < 0 && f.x < 40 && f.y < 50) {
        f.x = 40;
        f.vx = 14;
      }
    } else if (this.game.phase === 'pitch') this.spin -= dt * 18;
    // Axle fetches anything that stays in the arena.
    const a = this.axle;
    const d = a.to - a.x;
    if (Math.abs(d) > 1) {
      a.x += Math.sign(d) * Math.min(Math.abs(d), 170 * dt);
      a.phase += dt * 16;
    }
  }

  render(): void {
    const ctx = this.ctx;
    const g = this.game;
    const st = this.stage;
    st.begin(ctx);
    arenaBackdrop(ctx, st);

    // Hay to stop the ones that get by.
    for (const [bx, by, bw] of [[-4, 0, 40], [-6, 25, 38]] as const) {
      ctx.beginPath();
      ctx.roundRect(bx, -by - 25, bw, 25, 3);
      ctx.fillStyle = '#e8c76a';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = C.ink;
      ctx.stroke();
      ctx.strokeStyle = '#9a6b42';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.3, -by - 25);
      ctx.lineTo(bx + bw * 0.3, -by);
      ctx.moveTo(bx + bw * 0.7, -by - 25);
      ctx.lineTo(bx + bw * 0.7, -by);
      ctx.stroke();
    }
    // Home plate, and a little rise for the pitcher.
    ctx.beginPath();
    ctx.ellipse(PITCHER_X, 3, 30, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.sandDark;
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(CONTACT.x - 11, 0, 22, 4.5, 1.5);
    ctx.fillStyle = C.white;
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    // A bucket of balls.
    ctx.beginPath();
    ctx.moveTo(264, -15);
    ctx.lineTo(280, -15);
    ctx.lineTo(278, 0);
    ctx.lineTo(266, 0);
    ctx.closePath();
    ctx.fillStyle = '#aeb7bf';
    ctx.fill();
    ctx.stroke();
    for (const bx of [268, 273.5, 276.5]) baseball(ctx, bx, -16.5 - (bx === 273.5 ? 2 : 0), 3.4, bx);

    // Whoever isn't pitching, back by the fence.
    if (this.fielder) drawPerson(ctx, FAMILY[this.fielder].look, { x: FIELDER_X, y: -24, faceX: -1, speed01: 0, walkPhase: 0, clock: this.clock + 1.7, action: this.cheerT > 0 ? 'cheer' : 'none' });

    // Axle, by the fence, ready to fetch.
    const a = this.axle;
    const running = Math.abs(a.to - a.x) > 1;
    drawDog(ctx, AXLE, { x: a.x, y: -21, faceX: running ? Math.sign(a.to - a.x) : -1, pose: running ? 'run' : 'sit', phase: a.phase, clock: this.clock, wag: running ? 1 : 0.4 });

    // Where to meet it.
    if (g.phase === 'windup' || g.phase === 'pitch') {
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(CONTACT.x, -CONTACT.y, 9.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,250,240,0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    this.drawPitcher(ctx);
    this.drawBatter(ctx);

    // The ball: on its way in, or on its way out.
    const f = this.fly;
    if (f) {
      ballShadow(ctx, f.x, 3, BALL_R, f.y);
      baseball(ctx, f.x, -f.y, BALL_R, this.spin);
    } else if (g.phase === 'pitch') {
      const p = this.pitchPos();
      ballShadow(ctx, p.x, 3, BALL_R, -p.y);
      baseball(ctx, p.x, p.y, BALL_R, this.spin);
    }
    this.calls.draw(ctx, st.left, st.right);
  }

  private drawPitcher(ctx: Ctx): void {
    const g = this.game;
    const L = FAMILY[this.pitcher].look;
    // Set, then the arm goes back and comes over the top.
    const set: P = { x: 6, y: -29 };
    const back: P = { x: -10, y: -47 };
    const out: P = { x: 14, y: -41 };
    const down: P = { x: 13, y: -22 };
    let hand = set;
    let holding = true;
    if (g.phase === 'windup') {
      const k = clamp(1 - g.windupLeft / 0.5, 0, 1);
      hand = k < 0.6 ? mix(set, back, ease(k / 0.6)) : mix(back, out, ease((k - 0.6) / 0.4));
    } else {
      holding = false;
      hand = mix(out, down, ease(clamp(this.sincePitch / 0.18, 0, 1)));
    }
    const cheering = this.cheerT > 0 && g.phase !== 'windup' && g.phase !== 'pitch';
    drawPerson(ctx, L, {
      x: PITCHER_X,
      y: 0,
      faceX: -1,
      speed01: 0,
      walkPhase: 0,
      clock: this.clock,
      action: cheering ? 'cheer' : 'none',
      hands: cheering ? undefined : { front: hand, back: { x: 5, y: -27 } },
    });
    if (holding && !cheering) {
      const w = fromLocal(L, PITCHER_X, 0, -1, hand.x + 1, hand.y - 2);
      baseball(ctx, w.x, w.y, BALL_R, 0);
    }
  }

  private drawBatter(ctx: Ctx): void {
    const L = FAMILY[this.batter].look;
    const t = this.swingT;
    // The bat as a line from the hands: `reach` forward of them, `lift` above them.
    const stance = { hand: { x: -2, y: -35 }, reach: -0.38, lift: 27 };
    const contact = { hand: { x: 12, y: -30 }, reach: 1, lift: 1 };
    const finish = { hand: { x: 8, y: -38 }, reach: 0.25, lift: 23 };
    let pose = stance;
    if (t < SWING_T) {
      const k = ease(t / SWING_T);
      pose = { hand: mix(stance.hand, contact.hand, k), reach: lerp(stance.reach, contact.reach, k), lift: lerp(stance.lift, contact.lift, k) };
    } else if (t < 8) {
      const k = ease(clamp((t - SWING_T) / 0.16, 0, 1));
      pose = { hand: mix(contact.hand, finish.hand, k), reach: lerp(contact.reach, finish.reach, k), lift: lerp(contact.lift, finish.lift, k) };
    }
    const cheering = this.cheerT > 0 && t > 0.5;
    drawPerson(ctx, L, {
      x: BATTER_X,
      y: 0,
      faceX: 1,
      speed01: 0,
      walkPhase: 0,
      clock: this.clock,
      hat: this.hat,
      action: cheering ? 'cheer' : 'none',
      hands: cheering ? undefined : { front: pose.hand, back: { x: pose.hand.x - 2.4, y: pose.hand.y + 1.6 } },
    });
    if (cheering) return;
    const grip = fromLocal(L, BATTER_X, 0, 1, pose.hand.x, pose.hand.y);
    const tx = pose.reach * 30;
    const ty = -pose.lift;
    bat(ctx, grip.x, grip.y, Math.atan2(ty, tx), Math.max(15, Math.hypot(tx, ty)) * Math.max(0.9, L.scale));
  }
}
