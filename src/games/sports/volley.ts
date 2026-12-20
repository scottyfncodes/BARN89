import { clamp, lerp, Rng } from '../../core/math';

/**
 * Arena Volleyball: one against one on the arena sand. Side view, the net at x = 0, you on the
 * left. You only move; the bump happens by itself when the ball comes down within reach. Where
 * the ball meets you decides where it goes: right overhead is a high, safe return to mid court;
 * out in front of you it goes long and flat; behind you it drops short over the net.
 */
export interface VolleyRound {
  id: string;
  name: string;
  /** First to this many points. */
  to: number;
  oppSpeed: number;
  /** Seconds before the other side starts moving to the ball. */
  oppReact: number;
  /** Hang time of the other side's shots: shorter is harder. */
  oppFlight: [number, number];
  /** Chance the other side gets to the ball and shanks it anyway, so a steady rally is winnable too. */
  oppSlip: number;
  seed: number;
}

export const VOLLEY_ROUNDS: VolleyRound[] = [
  { id: 'volley-1', name: 'First to Five', to: 5, oppSpeed: 82, oppReact: 0.3, oppFlight: [1.1, 1.4], oppSlip: 0.14, seed: 11 },
  { id: 'volley-2', name: 'First to Seven', to: 7, oppSpeed: 104, oppReact: 0.22, oppFlight: [0.92, 1.2], oppSlip: 0.07, seed: 23 },
];

export const HALF = 200;
export const NET_H = 64;
export const BALL_R = 8;
/** Ball height when it reaches a player's arms. */
export const HIT_Y = 48;
export const REACH = 30;
const OPP_REACH = 22;
export const PLAYER_SPEED = 200;
const HOME = 110;
const G = 430;

export type Side = 'you' | 'them';

export type VolleyEvent =
  | { type: 'serve'; by: Side }
  | { type: 'hit'; by: Side; clean: boolean }
  | { type: 'point'; to: Side; why: 'sand' | 'out'; rally: number }
  | { type: 'done'; won: boolean };

export interface VolleyResult {
  stars: number;
  score: number;
  won: boolean;
  lines: { label: string; value: string }[];
}

export class VolleyGame {
  phase: 'serve' | 'rally' | 'point' | 'complete' = 'serve';
  you = { x: -HOME, vx: 0 };
  them = { x: HOME, vx: 0 };
  ball = { x: 0, y: 0, vx: 0, vy: 0 };
  score = { you: 0, them: 0 };
  server: Side = 'you';
  rally = 0;
  bestRally = 0;
  /** Where the ball will come down to arm height, for the mark on the sand. */
  landingX = 0;
  result: VolleyResult | null = null;
  private lastHit: Side = 'you';
  private t = 0;
  private oppWait = 0;
  private oppTarget = HOME;
  private rng: Rng;
  private events: VolleyEvent[] = [];

  constructor(readonly round: VolleyRound) {
    this.rng = new Rng(round.seed);
    this.reset();
  }

  reset(): void {
    this.rng = new Rng(this.round.seed);
    this.you = { x: -HOME, vx: 0 };
    this.score = { you: 0, them: 0 };
    this.server = 'you';
    this.bestRally = 0;
    this.result = null;
    this.events = [];
    this.toServe();
  }

  drainEvents(): VolleyEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private toServe(): void {
    this.phase = 'serve';
    this.t = 0.9;
    this.rally = 0;
    this.them = { x: HOME, vx: 0 };
    this.oppTarget = HOME;
    const sx = this.server === 'you' ? -HOME : HOME;
    this.ball = { x: sx + (this.server === 'you' ? 10 : -10), y: HIT_Y + 14, vx: 0, vy: 0 };
    this.landingX = this.ball.x;
  }

  /** moveX: -1..1, the stick. */
  step(dt: number, moveX: number): void {
    if (this.phase === 'complete') return;
    this.you.vx = clamp(moveX, -1, 1) * PLAYER_SPEED;
    this.you.x = clamp(this.you.x + this.you.vx * dt, -HALF + 8, -14);
    if (this.phase === 'serve') {
      this.t -= dt;
      if (this.t <= 0) {
        this.lastHit = this.server;
        const far = this.rng.range(60, 170);
        this.launch(this.server === 'you' ? far : -far, 1.3);
        this.phase = 'rally';
        this.events.push({ type: 'serve', by: this.server });
      }
      return;
    }
    if (this.phase === 'point') {
      this.t -= dt;
      this.fall(dt);
      if (this.t <= 0) {
        if (this.score.you >= this.round.to || this.score.them >= this.round.to) this.finish();
        else this.toServe();
      }
      return;
    }
    this.moveThem(dt);
    const b = this.ball;
    const prevY = b.y;
    b.vy -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.vy < 0 && prevY > HIT_Y && b.y <= HIT_Y && Math.abs(b.x) <= HALF + 20) {
      const side: Side = b.x < 0 ? 'you' : 'them';
      const p = side === 'you' ? this.you : this.them;
      const reach = side === 'you' ? REACH : OPP_REACH;
      const got = side !== this.lastHit && Math.abs(b.x - p.x) <= reach;
      if (got && !(side === 'them' && this.rng.next() < this.round.oppSlip)) return this.bump(side);
    }
    if (b.y <= BALL_R) {
      b.y = BALL_R;
      const out = Math.abs(b.x) > HALF;
      const landed: Side = b.x < 0 ? 'you' : 'them';
      // Out of bounds is the hitter's mistake; on the sand it is whoever let it land.
      const to: Side = out ? (this.lastHit === 'you' ? 'them' : 'you') : landed === 'you' ? 'them' : 'you';
      this.score[to]++;
      this.server = to;
      this.bestRally = Math.max(this.bestRally, this.rally);
      this.events.push({ type: 'point', to, why: out ? 'out' : 'sand', rally: this.rally });
      this.phase = 'point';
      this.t = 1.25;
      b.vy = Math.abs(b.vy) * 0.3;
      b.vx *= 0.4;
    }
  }

  /** After the point: the ball settles on the sand. */
  private fall(dt: number): void {
    const b = this.ball;
    b.vy -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y <= BALL_R) {
      b.y = BALL_R;
      b.vy = Math.abs(b.vy) * 0.3;
      b.vx *= 0.6;
    }
  }

  private bump(side: Side): void {
    const b = this.ball;
    b.y = HIT_Y;
    this.rally++;
    this.lastHit = side;
    if (side === 'you') {
      // Positive: the ball is on the net side of you.
      const o = clamp((b.x - this.you.x) / REACH, -1, 1);
      this.launch(lerp(38, 188, (o + 1) / 2), lerp(1.3, 0.92, Math.abs(o)));
      this.events.push({ type: 'hit', by: 'you', clean: Math.abs(o) < 0.35 });
    } else {
      this.launch(-this.rng.range(40, 186), this.rng.range(this.round.oppFlight[0], this.round.oppFlight[1]));
      this.events.push({ type: 'hit', by: 'them', clean: true });
    }
  }

  /** Sends the ball to land at tx after about T seconds, lobbing it higher if it would clip the net. */
  private launch(tx: number, T: number): void {
    const b = this.ball;
    for (;;) {
      b.vx = (tx - b.x) / T;
      b.vy = (BALL_R - b.y + 0.5 * G * T * T) / T;
      const tn = -b.x / b.vx;
      const yn = b.y + b.vy * tn - 0.5 * G * tn * tn;
      if (yn > NET_H + BALL_R + 8 || T > 2.4) break;
      T += 0.06;
    }
    // When and where it comes back down to arm height.
    const disc = b.vy * b.vy - 2 * G * (HIT_Y - b.y);
    const th = disc > 0 ? (b.vy + Math.sqrt(disc)) / G : T;
    this.landingX = b.x + b.vx * th;
    if (this.landingX > 0) {
      this.oppWait = this.round.oppReact;
      this.oppTarget = clamp(this.landingX + this.rng.range(-10, 10), 14, HALF - 8);
    } else {
      this.oppWait = 0;
      this.oppTarget = HOME;
    }
  }

  private moveThem(dt: number): void {
    const p = this.them;
    if (this.oppWait > 0) {
      this.oppWait -= dt;
      p.vx = 0;
      return;
    }
    // Quick to the ball, in no hurry back to the middle: that is how to pull them out of position.
    const chasing = this.landingX > 0;
    const speed = this.round.oppSpeed * (chasing ? 1 : 0.35);
    const d = this.oppTarget - p.x;
    const move = clamp(d, -speed * dt, speed * dt);
    p.x += move;
    p.vx = dt > 0 ? move / dt : 0;
  }

  private finish(): void {
    const { you, them } = this.score;
    const won = you > them;
    const to = this.round.to;
    const stars = !won ? 0 : them <= to - 4 ? 3 : them <= to - 2 ? 2 : 1;
    this.result = {
      stars,
      won,
      score: Math.max(0, you * 100 - them * 30 + this.bestRally * 20),
      lines: [
        { label: 'Final', value: `${you} to ${them}` },
        { label: 'Longest rally', value: `${this.bestRally} ${this.bestRally === 1 ? 'hit' : 'hits'}` },
      ],
    };
    this.phase = 'complete';
    this.events.push({ type: 'done', won });
  }
}
