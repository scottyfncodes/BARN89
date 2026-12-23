import { clamp, lerp, Rng } from '../../core/math';

/**
 * Arena Volleyball: one against one on the arena sand. Side view, the net at x = 0, you on the
 * left. You only move; the bump happens by itself when the ball comes down within reach. Where
 * the ball meets you decides where it goes: right overhead is a high, safe return to mid court;
 * out in front of you it goes long and flat; behind you it drops short over the net. A ball sent
 * straight back is a free one, and they will jump and smash it, so placing it is the game.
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
  /** How often the other side aims for the sand you are not standing on, rather than anywhere. */
  oppAim: number;
  /** A ball sent straight to them is one they can jump for and hit hard: how often they do, and how fast it comes. */
  oppSpike: number;
  spikeFlight: [number, number];
  /** Most points you can give away and still get three stars, and two. */
  allow: [number, number];
  seed: number;
}

export const VOLLEY_ROUNDS: VolleyRound[] = [
  { id: 'volley-1', name: 'First to Five', to: 5, oppSpeed: 80, oppReact: 0.26, oppFlight: [0.98, 1.25], oppSlip: 0.08, oppAim: 0.55, oppSpike: 0.35, spikeFlight: [0.58, 0.68], allow: [0, 2], seed: 11 },
  { id: 'volley-2', name: 'First to Seven', to: 7, oppSpeed: 92, oppReact: 0.18, oppFlight: [0.84, 1.05], oppSlip: 0.03, oppAim: 0.85, oppSpike: 0.75, spikeFlight: [0.44, 0.5], allow: [1, 3], seed: 23 },
];

export const HALF = 200;
export const NET_H = 64;
export const BALL_R = 8;
/** Ball height when it reaches a player's arms. */
export const HIT_Y = 48;
export const REACH = 32;
/** This far off centre is already as long (or as short) as a return goes: the rest of the reach is a margin for error. */
export const AIM_R = 24;
const OPP_REACH = 22;
export const PLAYER_SPEED = 112;
const HOME = 110;
/** A ball that lands within this of where they already stand can be spiked, from this high. */
const SPIKE_R = 30;
const SPIKE_Y = 108;
const G = 430;

export type Side = 'you' | 'them';

export type VolleyEvent =
  | { type: 'serve'; by: Side }
  | { type: 'hit'; by: Side; clean: boolean; hard?: boolean }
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
  /** How far they had to go for the ball now on its way to them. */
  private oppRan = 0;
  private rng: Rng;
  private events: VolleyEvent[] = [];

  constructor(readonly round: VolleyRound) {
    this.rng = new Rng(round.seed);
    this.reset();
  }

  reset(seed = this.round.seed): void {
    this.rng = new Rng(seed);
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

  /** Where your return would land if you met the ball from where you are standing now (null: it is not yours to hit). */
  get returnX(): number | null {
    if (this.phase !== 'rally' || this.lastHit === 'you' || this.landingX >= 0 || Math.abs(this.landingX - this.you.x) > REACH) return null;
    return VolleyGame.placed(this.landingX - this.you.x);
  }

  /** Where a ball that meets you `off` from centre comes down: short behind you, long in front. */
  private static placed(off: number): number {
    return lerp(38, 188, (clamp(off / AIM_R, -1, 1) + 1) / 2);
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
      // Positive: the ball is on the net side of you. From the mark itself, so the return goes where the cross said.
      const off = this.landingX - this.you.x;
      const o = clamp(off / AIM_R, -1, 1);
      this.launch(VolleyGame.placed(off), lerp(1.3, 0.92, Math.abs(o)));
      this.events.push({ type: 'hit', by: 'you', clean: Math.abs(o) < 0.35 });
    } else {
      // They look for open sand: deep if you have crept up to the net, short if you are hanging back.
      const r = this.round;
      const away = this.rng.next() < r.oppAim;
      const tx = !away ? this.rng.range(40, 186) : this.you.x > -HOME ? this.rng.range(160, 188) : this.rng.range(36, 62);
      // A ball that came straight to them, they jump for and hit hard.
      const hard = this.oppRan < SPIKE_R && this.rng.next() < r.oppSpike;
      if (hard) b.y = SPIKE_Y;
      this.launch(-tx, hard ? this.rng.range(r.spikeFlight[0], r.spikeFlight[1]) : this.rng.range(r.oppFlight[0], r.oppFlight[1]));
      this.events.push({ type: 'hit', by: 'them', clean: true, hard });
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
      this.oppRan = Math.abs(this.oppTarget - this.them.x);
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
    const [three, two] = this.round.allow;
    const stars = !won ? 0 : them <= three ? 3 : them <= two ? 2 : 1;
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
