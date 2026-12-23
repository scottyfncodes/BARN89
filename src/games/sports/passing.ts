import { clamp } from '../../core/math';

/**
 * Go Long: football on the old venue lawn, seen from above. Two receivers run their routes; tap
 * the spot where the ball should come down. A long throw hangs in the air longer, so throw to
 * where the receiver is going. The dogs trot back and forth across the lawn, and a ball that
 * lands near a dog belongs to the dog.
 */
export type RouteName = 'go' | 'out' | 'slant' | 'post' | 'curl' | 'corner';

export interface PassingRound {
  id: string;
  name: string;
  /** Each play: the left receiver's route, then the right one's. */
  plays: [RouteName, RouteName][];
  speed: number;
  dogs: { y: number; reach: number; period: number; phase: number }[];
  /** Catches for one, two and three stars. */
  stars: [number, number, number];
}

export const PASSING_ROUNDS: PassingRound[] = [
  {
    id: 'passing-1',
    name: 'Go Long',
    plays: [['go', 'curl'], ['out', 'go'], ['slant', 'out'], ['curl', 'post'], ['go', 'slant'], ['post', 'curl'], ['corner', 'go'], ['out', 'post']],
    speed: 96,
    dogs: [{ y: 205, reach: 112, period: 5.2, phase: 0 }],
    stars: [4, 6, 7],
  },
  {
    id: 'passing-2',
    name: 'Two Dogs Deep',
    plays: [['post', 'out'], ['go', 'corner'], ['slant', 'slant'], ['curl', 'go'], ['corner', 'post'], ['out', 'curl'], ['go', 'go'], ['slant', 'corner'], ['post', 'post'], ['corner', 'out']],
    speed: 122,
    dogs: [
      { y: 180, reach: 112, period: 4.4, phase: 0 },
      { y: 300, reach: 96, period: 3.3, phase: 1.7 },
    ],
    stars: [6, 8, 9],
  },
];

export const FIELD = { halfW: 150, length: 420, line: 70, endZone: 372 };
export const QB = { x: 0, y: 22 };
export const CATCH_R = 20;
export const DOG_R = 22;
const START_X = 82;
const HUDDLE = 1.3;

/** Waypoints for a route from (sx, the line), mirrored for the left and right side. */
export function routePoints(route: RouteName, sx: number): { x: number; y: number }[] {
  const m = Math.sign(sx) || 1;
  const L = FIELD.line;
  switch (route) {
    case 'go':
      return [{ x: sx, y: L }, { x: sx, y: 402 }];
    case 'out':
      return [{ x: sx, y: L }, { x: sx, y: 232 }, { x: m * 138, y: 240 }];
    case 'slant':
      return [{ x: sx, y: L }, { x: sx, y: 128 }, { x: -m * 44, y: 296 }];
    case 'post':
      return [{ x: sx, y: L }, { x: sx, y: 226 }, { x: 0, y: 392 }];
    case 'curl':
      return [{ x: sx, y: L }, { x: sx, y: 276 }, { x: sx - m * 12, y: 232 }];
    case 'corner':
      return [{ x: sx, y: L }, { x: sx * 0.7, y: 214 }, { x: m * 136, y: 388 }];
  }
}

/** Where someone is after running a route for `dist` units (they stop at the end of it). */
export function alongRoute(pts: { x: number; y: number }[], dist: number): { x: number; y: number; done: boolean } {
  let left = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= seg) return { x: a.x + ((b.x - a.x) * left) / seg, y: a.y + ((b.y - a.y) * left) / seg, done: false };
    left -= seg;
  }
  const end = pts[pts.length - 1];
  return { x: end.x, y: end.y, done: true };
}

export function routeLength(pts: { x: number; y: number }[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return n;
}

/** Seconds a throw from the quarterback to (x, y) spends in the air. */
export function hangTime(x: number, y: number): number {
  return 0.3 + Math.hypot(x - QB.x, y - QB.y) / 560;
}

export type PassingEvent =
  | { type: 'hike' }
  | { type: 'throw' }
  | { type: 'catch'; receiver: number; yards: number; touchdown: boolean; points: number }
  | { type: 'pick'; dog: number }
  /** Nobody there: how the ball missed whoever was nearest. */
  | { type: 'drop'; receiver: number; miss: 'behind' | 'ahead' | 'wide' }
  | { type: 'late' }
  | { type: 'done' };

export interface PassingResult {
  stars: number;
  score: number;
  catches: number;
  lines: { label: string; value: string }[];
}

export interface Receiver {
  x: number;
  y: number;
  route: { x: number; y: number }[];
  moving: boolean;
  faceX: number;
}

export class PassingGame {
  phase: 'huddle' | 'live' | 'air' | 'after' | 'complete' = 'huddle';
  play = 0;
  /** Seconds into the current phase. */
  t = 0;
  /** Seconds since the round began: the dogs never stop. */
  clock = 0;
  receivers: Receiver[] = [];
  ball: { fromX: number; fromY: number; x: number; y: number; t: number; T: number } | null = null;
  catches = 0;
  points = 0;
  touchdowns = 0;
  longest = 0;
  last: 'catch' | 'pick' | 'drop' | 'late' | null = null;
  result: PassingResult | null = null;
  private run = 0;
  private playClock = 0;
  private events: PassingEvent[] = [];

  constructor(readonly round: PassingRound) {
    this.reset();
  }

  reset(): void {
    this.play = 0;
    this.clock = 0;
    this.catches = this.points = this.touchdowns = this.longest = 0;
    this.result = null;
    this.events = [];
    this.huddle();
  }

  drainEvents(): PassingEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  dogAt(i: number, clock = this.clock): { x: number; y: number; faceX: number } {
    const d = this.round.dogs[i];
    const a = (clock / d.period) * Math.PI * 2 + d.phase;
    return { x: Math.sin(a) * d.reach, y: d.y, faceX: Math.cos(a) >= 0 ? 1 : -1 };
  }

  private huddle(): void {
    this.phase = 'huddle';
    this.t = 0;
    this.run = 0;
    this.ball = null;
    this.last = null;
    const [l, r] = this.round.plays[this.play];
    this.receivers = [routePoints(l, -START_X), routePoints(r, START_X)].map((route) => ({ x: route[0].x, y: route[0].y, route, moving: false, faceX: 1 }));
    this.playClock = Math.max(...this.receivers.map((x) => routeLength(x.route))) / this.round.speed + 0.9;
  }

  /** Tap: throw the ball to land at (x, y). */
  throwTo(x: number, y: number): void {
    if (this.phase !== 'live') return;
    const tx = clamp(x, -FIELD.halfW + 6, FIELD.halfW - 6);
    const ty = clamp(y, QB.y + 30, FIELD.length - 6);
    this.ball = { fromX: QB.x, fromY: QB.y, x: tx, y: ty, t: 0, T: hangTime(tx, ty) };
    this.phase = 'air';
    this.events.push({ type: 'throw' });
  }

  step(dt: number): void {
    if (this.phase === 'complete') return;
    this.clock += dt;
    this.t += dt;
    if (this.phase === 'huddle') {
      if (this.t >= HUDDLE) {
        this.phase = 'live';
        this.t = 0;
        this.events.push({ type: 'hike' });
      }
      return;
    }
    if (this.phase === 'live' || this.phase === 'air') {
      this.run += dt;
      for (const r of this.receivers) {
        const p = alongRoute(r.route, this.run * this.round.speed);
        if (Math.abs(p.x - r.x) > 0.01) r.faceX = p.x > r.x ? 1 : -1;
        r.x = p.x;
        r.y = p.y;
        r.moving = !p.done;
      }
    }
    if (this.phase === 'live') {
      if (this.run >= this.playClock) this.settle('late');
      return;
    }
    if (this.phase === 'air') {
      const b = this.ball!;
      b.t += dt;
      if (b.t >= b.T) this.land();
      return;
    }
    if (this.t >= 1.35) {
      this.play++;
      if (this.play >= this.round.plays.length) this.finish();
      else this.huddle();
    }
  }

  private land(): void {
    const b = this.ball!;
    let who = -1;
    let best = CATCH_R;
    this.receivers.forEach((r, i) => {
      const d = Math.hypot(r.x - b.x, r.y - b.y);
      if (d <= best) {
        best = d;
        who = i;
      }
    });
    let dog = -1;
    let near = Math.min(DOG_R, who >= 0 ? best : DOG_R);
    this.round.dogs.forEach((_, i) => {
      const p = this.dogAt(i);
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < near) {
        near = d;
        dog = i;
      }
    });
    if (dog >= 0) {
      this.events.push({ type: 'pick', dog });
      return this.settle('pick');
    }
    if (who < 0) {
      this.events.push({ type: 'drop', ...this.missed() });
      return this.settle('drop');
    }
    const yards = Math.max(1, Math.round((b.y - FIELD.line) / 10));
    const touchdown = b.y >= FIELD.endZone;
    const points = touchdown ? 20 : yards >= 15 ? 15 : 10;
    this.catches++;
    this.points += points;
    if (touchdown) this.touchdowns++;
    this.longest = Math.max(this.longest, yards);
    this.events.push({ type: 'catch', receiver: who, yards, touchdown, points });
    this.settle('catch');
  }

  /** Which runner the ball came down nearest, and whether it was behind, ahead of, or to the side of them. */
  private missed(): { receiver: number; miss: 'behind' | 'ahead' | 'wide' } {
    const b = this.ball!;
    const far = this.receivers.map((r) => Math.hypot(r.x - b.x, r.y - b.y));
    const receiver = far.indexOf(Math.min(...far));
    const r = this.receivers[receiver];
    const from = alongRoute(r.route, Math.min(this.run * this.round.speed, routeLength(r.route)) - 6);
    const l = Math.hypot(r.x - from.x, r.y - from.y) || 1;
    const ux = (r.x - from.x) / l;
    const uy = (r.y - from.y) / l;
    const along = (b.x - r.x) * ux + (b.y - r.y) * uy;
    const across = Math.abs((b.x - r.x) * -uy + (b.y - r.y) * ux);
    return { receiver, miss: across > Math.abs(along) ? 'wide' : along < 0 ? 'behind' : 'ahead' };
  }

  private settle(what: 'catch' | 'pick' | 'drop' | 'late'): void {
    if (what === 'late') this.events.push({ type: 'late' });
    this.last = what;
    this.phase = 'after';
    this.t = 0;
    for (const r of this.receivers) r.moving = false;
  }

  private finish(): void {
    const s = this.round.stars;
    const stars = this.catches >= s[2] ? 3 : this.catches >= s[1] ? 2 : this.catches >= s[0] ? 1 : 0;
    this.result = {
      stars,
      score: this.points * 20,
      catches: this.catches,
      lines: [
        { label: 'Caught', value: `${this.catches} of ${this.round.plays.length}` },
        { label: 'Touchdowns', value: String(this.touchdowns) },
        { label: 'Longest', value: this.longest ? `${this.longest} yards` : 'none' },
      ],
    };
    this.phase = 'complete';
    this.events.push({ type: 'done' });
  }
}
