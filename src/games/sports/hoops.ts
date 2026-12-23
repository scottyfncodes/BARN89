import { lerp } from '../../core/math';

/**
 * Barn Hoops: a hoop hung in the old wedding barn. Side view, x to the right, y up from the floor.
 * Pull back and let go to shoot (the same slingshot as Putt-Putt); the ball flies, rattles the
 * rim, kisses the backboard, and either drops through or does not.
 */
export interface HoopsRound {
  id: string;
  name: string;
  /** 'spots': a fixed number of balls from each spot. 'clock': as many as you can before the buzzer. */
  mode: 'spots' | 'clock';
  ballsPerSpot: number;
  seconds: number;
  /** Makes (spots) or points (clock) for one, two and three stars. */
  stars: [number, number, number];
}

export const HOOPS_ROUNDS: HoopsRound[] = [
  { id: 'hoops-1', name: 'Around the Barn', mode: 'spots', ballsPerSpot: 2, seconds: 0, stars: [5, 7, 9] },
  { id: 'hoops-2', name: 'Beat the Buzzer', mode: 'clock', ballsPerSpot: 0, seconds: 60, stars: [14, 26, 40] },
];

export const COURT_W = 400;
export const BALL_R = 9;
export const RIM = { x: 330, y: 132, half: 19, r: 2.5 };
export const BOARD = { x: 354, lo: 120, hi: 190 };
/** Where the shooter stands, near to far, and what a make is worth from there. */
export const SPOTS: { x: number; points: number }[] = [
  { x: 220, points: 2 },
  { x: 180, points: 2 },
  { x: 140, points: 2 },
  { x: 100, points: 3 },
  { x: 60, points: 3 },
];
/** Where the ball leaves the hands: this far in front of the shooter's feet, and this high. */
export const RELEASE_X = 20;
export const RELEASE_H = 84;
const G = 640;
const SPEED: [number, number] = [280, 540];
const STEP = 1 / 240;

export type HoopsEvent =
  | { type: 'shoot' }
  | { type: 'rim' }
  | { type: 'board' }
  | { type: 'make'; points: number; swish: boolean; streak: number }
  /** Low: it was heading past the rim but never got up over it. */
  | { type: 'miss'; how: 'short' | 'long' | 'low' }
  | { type: 'spot'; spot: number }
  | { type: 'buzzer' }
  | { type: 'done' };

export interface HoopsResult {
  stars: number;
  score: number;
  makes: number;
  shots: number;
  points: number;
  lines: { label: string; value: string }[];
}

export function shotVelocity(dx: number, dy: number, power: number): { vx: number; vy: number } {
  const d = Math.hypot(dx, dy) || 1;
  const v = lerp(SPEED[0], SPEED[1], Math.max(0, Math.min(1, power)));
  return { vx: (dx / d) * v, vy: (dy / d) * v };
}

export class HoopsGame {
  phase: 'aim' | 'flight' | 'rest' | 'complete' = 'aim';
  spot = 0;
  ballsLeft = 0;
  makes = 0;
  shots = 0;
  points = 0;
  swishes = 0;
  streak = 0;
  bestStreak = 0;
  timeLeft = 0;
  /** The clock starts with the first shot. */
  clockOn = false;
  ball = { x: 0, y: 0, vx: 0, vy: 0 };
  /** The last shot from this spot, to adjust from (null once you move). */
  lastShot: { dx: number; dy: number; power: number } | null = null;
  result: HoopsResult | null = null;
  private made = false;
  private touched = false;
  private settled = false;
  private restT = 0;
  private flightT = 0;
  /** How far across the shot got before it came back down past the rim, and whether it got up there at all. */
  private farX = 0;
  private over = false;
  private down = false;
  private events: HoopsEvent[] = [];

  constructor(readonly round: HoopsRound) {
    this.reset();
  }

  reset(): void {
    this.phase = 'aim';
    this.spot = 0;
    this.ballsLeft = this.round.ballsPerSpot;
    this.makes = this.shots = this.points = this.swishes = this.streak = this.bestStreak = 0;
    this.timeLeft = this.round.seconds;
    this.clockOn = false;
    this.lastShot = null;
    this.result = null;
    this.events = [];
    this.holdBall();
  }

  private holdBall(): void {
    this.ball = { x: SPOTS[this.spot].x + RELEASE_X, y: RELEASE_H, vx: 0, vy: 0 };
  }

  drainEvents(): HoopsEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** dx, dy: the direction of the shot (y up); power 0..1. */
  shoot(dx: number, dy: number, power: number): void {
    if (this.phase !== 'aim') return;
    const v = shotVelocity(dx, dy, power);
    this.holdBall();
    this.ball.vx = v.vx;
    this.ball.vy = v.vy;
    this.phase = 'flight';
    this.made = this.touched = this.settled = false;
    this.flightT = 0;
    this.farX = 0;
    this.over = this.down = false;
    this.lastShot = { dx, dy, power };
    this.shots++;
    this.clockOn = true;
    this.events.push({ type: 'shoot' });
  }

  /** The first stretch of the arc a shot would take, for the aiming guide. */
  preview(dx: number, dy: number, power: number, seconds = 0.42, n = 9): { x: number; y: number }[] {
    const v = shotVelocity(dx, dy, power);
    const x0 = SPOTS[this.spot].x + RELEASE_X;
    const out: { x: number; y: number }[] = [];
    for (let i = 1; i <= n; i++) {
      const t = (seconds * i) / n;
      out.push({ x: x0 + v.vx * t, y: RELEASE_H + v.vy * t - 0.5 * G * t * t });
    }
    return out;
  }

  step(dt: number): void {
    if (this.phase === 'complete') return;
    if (this.round.mode === 'clock' && this.clockOn && this.timeLeft > 0) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft === 0) {
        this.events.push({ type: 'buzzer' });
        // A ball already in the air still counts.
        if (this.phase === 'aim') return this.finish();
      }
    }
    if (this.phase === 'aim') return;
    let left = dt;
    while (left > 0) {
      const h = Math.min(STEP, left);
      left -= h;
      this.fly(h);
    }
    if (this.phase === 'rest') {
      this.restT -= dt;
      if (this.restT <= 0) this.next();
    }
  }

  private fly(h: number): void {
    const b = this.ball;
    const prevY = b.y;
    b.vy -= G * h;
    b.x += b.vx * h;
    b.y += b.vy * h;
    this.flightT += h;
    // The rim: a point at the front and one at the back, where it meets the board.
    for (const px of [RIM.x - RIM.half, RIM.x + RIM.half]) {
      const nx = b.x - px;
      const ny = b.y - RIM.y;
      const d = Math.hypot(nx, ny);
      const min = BALL_R + RIM.r;
      if (d < min && d > 0) {
        const ux = nx / d;
        const uy = ny / d;
        const vn = b.vx * ux + b.vy * uy;
        if (vn < 0) {
          b.vx -= 1.4 * vn * ux;
          b.vy -= 1.4 * vn * uy;
          if (!this.settled && Math.abs(vn) > 40) this.events.push({ type: 'rim' });
          this.touched = true;
        }
        b.x = px + ux * min;
        b.y = RIM.y + uy * min;
      }
    }
    if (b.vx > 0 && b.x + BALL_R > BOARD.x && b.x < BOARD.x + BALL_R && b.y > BOARD.lo - BALL_R && b.y < BOARD.hi + BALL_R) {
      b.x = BOARD.x - BALL_R;
      b.vx *= -0.55;
      this.touched = true;
      if (!this.settled) this.events.push({ type: 'board' });
    }
    if (!this.down) {
      this.farX = Math.max(this.farX, b.x);
      this.over ||= b.y >= RIM.y;
      this.down = this.over && b.y < RIM.y;
    }
    // Through the hoop: down across the rim line, between the two rim points.
    if (!this.made && !this.settled && prevY >= RIM.y && b.y < RIM.y && b.vy < 0 && b.x > RIM.x - RIM.half && b.x < RIM.x + RIM.half) {
      this.made = true;
      b.vx *= 0.25;
      this.settle();
    }
    if (b.y < BALL_R) {
      b.y = BALL_R;
      b.vy = Math.abs(b.vy) * 0.55;
      b.vx *= 0.8;
      if (!this.settled) this.settle();
    }
    if (!this.settled && (b.x < -40 || b.x > COURT_W + 40 || this.flightT > 5)) this.settle();
  }

  /** The shot is decided: a make the moment it drops through, a miss when it reaches the floor. */
  private settle(): void {
    this.settled = true;
    const pts = SPOTS[this.spot].points;
    if (this.made) {
      const swish = !this.touched;
      this.makes++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.points += pts + (swish ? 1 : 0);
      if (swish) this.swishes++;
      this.events.push({ type: 'make', points: pts + (swish ? 1 : 0), swish, streak: this.streak });
    } else {
      this.streak = 0;
      this.events.push({ type: 'miss', how: this.farX < RIM.x ? 'short' : this.over ? 'long' : 'low' });
    }
    this.phase = 'rest';
    this.restT = this.made ? 0.75 : 0.6;
  }

  private next(): void {
    const was = this.spot;
    if (this.round.mode === 'spots') {
      this.ballsLeft--;
      if (this.ballsLeft <= 0) {
        if (this.spot === SPOTS.length - 1) return this.finish();
        this.spot++;
        this.ballsLeft = this.round.ballsPerSpot;
      }
    } else {
      if (this.timeLeft <= 0) return this.finish();
      // Every make moves you back a spot; after the far one it is back to the near one.
      if (this.made) this.spot = (this.spot + 1) % SPOTS.length;
    }
    if (this.spot !== was) {
      this.lastShot = null;
      this.events.push({ type: 'spot', spot: this.spot });
    }
    this.phase = 'aim';
    this.holdBall();
  }

  private finish(): void {
    const r = this.round;
    const measure = r.mode === 'spots' ? this.makes : this.points;
    const stars = measure >= r.stars[2] ? 3 : measure >= r.stars[1] ? 2 : measure >= r.stars[0] ? 1 : 0;
    this.result = {
      stars,
      score: this.points * 100 + this.bestStreak * 50,
      makes: this.makes,
      shots: this.shots,
      points: this.points,
      lines: [
        { label: 'Made', value: `${this.makes} of ${this.shots}` },
        { label: 'Swishes', value: String(this.swishes) },
        { label: 'Best run', value: `${this.bestStreak} in a row` },
      ],
    };
    this.phase = 'complete';
    this.events.push({ type: 'done' });
  }
}
