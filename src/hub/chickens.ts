import { dist, Rng, type Vec } from '../core/math';
import type { Phase, Weather } from '../content/sky';
import type { CollisionWorld } from '../world/collision';
import type { NavGrid } from '../world/navgrid';
import { CHICKEN_RUN } from '../world/ranch';

/**
 * The hens and their rooster. They spend the day free-ranging in the clearing south of the run,
 * pecking, scratching and dust-bathing, wander back through the gate, and roost in the coop at
 * night or in a storm. They scatter from anything fast, mob whoever scatters feed and trail after
 * them for a bit, follow Grandpa about (he keeps scratch grains in his pocket), and now and then a
 * hen lays an egg wherever she happens to be standing. Nobody has to feed them: they're fine.
 */

/** The run's gate, on the south side (see ranch.ts), just inside and just outside. */
export const RUN_GATE = {
  in: { x: CHICKEN_RUN.x, y: CHICKEN_RUN.y + CHICKEN_RUN.r - 22 },
  out: { x: CHICKEN_RUN.x, y: CHICKEN_RUN.y + CHICKEN_RUN.r + 24 },
};
/** In front of the coop's little door. */
export const COOP_DOOR = { x: CHICKEN_RUN.x, y: CHICKEN_RUN.y + 34 };
/** The patch of the clearing they free-range over. */
export const RANGE = { x: CHICKEN_RUN.x + 10, y: CHICKEN_RUN.y + 196, rx: 150, ry: 70 };
/** Never more eggs lying about than this. */
export const MAX_EGGS = 3;
/** How close a scatter of feed draws them from. */
export const FEED_PULL = 280;

export type HenState = 'peck' | 'walk' | 'scratch' | 'dust' | 'run' | 'follow' | 'feed' | 'roost';

export interface Hen {
  rooster: boolean;
  brown: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  faceX: number;
  state: HenState;
  t: number;
  /** Waypoints to wherever it's off to (through the gate if need be). */
  route: Vec[];
  /** Who it's tagging along after. */
  lead: Vec | null;
  /** Wing-flap left (running, crowing, the egg song). */
  flap: number;
  /** Seconds stuck against something. */
  stuckT: number;
}

export interface Egg {
  x: number;
  y: number;
  brown: boolean;
}

export interface Mover extends Vec {
  vx: number;
  vy: number;
}

export interface FlockInput {
  /** The explorer and the family out and about. */
  people: Mover[];
  dogs: Mover[];
  grandpa: Vec | null;
  phase: Phase;
  weather: Weather;
  /** A hot summer afternoon. */
  hot?: boolean;
}

export type FlockEvent = { type: 'cluck' | 'crow' | 'lay' | 'scatter'; x: number; y: number };

const inRun = (p: Vec) => dist(p, CHICKEN_RUN) < CHICKEN_RUN.r - 8;

export class Flock {
  hens: Hen[];
  eggs: Egg[] = [];
  /** Feed on the ground: where, how long it lasts, and who threw it (they follow them after). */
  feed: { x: number; y: number; t: number; by: Vec } | null = null;
  /** Seconds until the next egg. */
  layT = 60;
  private crowT = 20;
  private cluckT = 4;
  private scatterT = 0;
  private lastPhase: Phase | null = null;

  constructor(
    private readonly world: CollisionWorld,
    private readonly nav: NavGrid,
    private readonly rng: Rng,
  ) {
    const looks: [boolean, boolean][] = [
      [true, true],
      [false, false],
      [false, true],
      [false, false],
      [false, true],
      [false, false],
    ];
    this.hens = looks.map(([rooster, brown], i) => {
      const a = (i / looks.length) * Math.PI * 2;
      const x = CHICKEN_RUN.x + Math.cos(a) * 36;
      const y = CHICKEN_RUN.y + 40 + Math.sin(a) * 16;
      return { rooster, brown, x, y, px: x, py: y, faceX: i % 2 ? 1 : -1, state: 'peck', t: 1 + i * 0.7, route: [], lead: null, flap: 0, stuckT: 0 };
    });
  }

  /** Roosting time: night, or a proper storm. */
  roosting(input: Pick<FlockInput, 'phase' | 'weather'>): boolean {
    return input.phase === 'night' || input.weather.storm > 0.4;
  }

  /** Feed scattered at someone's feet: every bird in earshot comes running. */
  scatterFeed(by: Vec): number {
    this.feed = { x: by.x, y: by.y + 14, t: 7, by };
    let n = 0;
    for (const h of this.hens) {
      if (h.state === 'roost' || dist(h, this.feed) > FEED_PULL) continue;
      h.state = 'feed';
      h.t = 7 + this.rng.range(0, 1.5);
      h.route = this.routeTo(h, this.feedSpot());
      n++;
    }
    return n;
  }

  nearestEgg(p: Vec, r: number): Egg | null {
    let best: Egg | null = null;
    let bd = r;
    for (const e of this.eggs) {
      const d = dist(e, p);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  takeEgg(e: Egg): void {
    this.eggs = this.eggs.filter((x) => x !== e);
  }

  update(dt: number, input: FlockInput): FlockEvent[] {
    const out: FlockEvent[] = [];
    const roost = this.roosting(input);
    // Sun's up: the rooster says so.
    if (input.phase !== this.lastPhase) {
      if (input.phase === 'morning' && this.lastPhase) this.crowT = 0.5;
      this.lastPhase = input.phase;
    }
    this.crowT -= dt;
    if (this.crowT <= 0) {
      this.crowT = input.phase === 'morning' ? this.rng.range(35, 70) : this.rng.range(90, 160);
      const r = this.hens.find((h) => h.rooster && h.state !== 'roost');
      if (r && !roost) {
        r.flap = 1.2;
        r.state = 'peck';
        r.t = 1.4;
        out.push({ type: 'crow', x: r.x, y: r.y });
      }
    }
    if (this.feed) {
      this.feed.t -= dt;
      if (this.feed.t <= 0) {
        // The feed's gone. Maybe that person has more: off after them for a bit.
        const by = this.feed.by;
        for (const h of this.hens)
          if (h.state === 'feed') {
            h.state = 'follow';
            h.lead = by;
            h.t = this.rng.range(5, 9);
          }
        this.feed = null;
      }
    }
    this.scatterT = Math.max(0, this.scatterT - dt);
    for (const h of this.hens) this.step(h, dt, input, roost, out);
    // An egg, now and then, wherever a hen happens to be.
    if (!roost) this.layT -= dt;
    if (this.layT <= 0) {
      this.layT = this.rng.range(70, 130);
      const layers = this.hens.filter((h) => !h.rooster && (h.state === 'peck' || h.state === 'scratch'));
      if (this.eggs.length < MAX_EGGS && layers.length) {
        const h = this.rng.pick(layers);
        h.flap = 1.4;
        this.eggs.push({ x: h.x - h.faceX * 8, y: h.y + 2, brown: h.brown });
        out.push({ type: 'lay', x: h.x, y: h.y });
      }
    }
    // Ambient clucking when someone's close.
    this.cluckT -= dt;
    if (this.cluckT <= 0) {
      this.cluckT = this.rng.range(5, 11);
      const p = input.people[0];
      const near = p && this.hens.find((h) => h.state !== 'roost' && dist(h, p) < 220);
      if (near) out.push({ type: 'cluck', x: near.x, y: near.y });
    }
    return out;
  }

  private step(h: Hen, dt: number, input: FlockInput, roost: boolean, out: FlockEvent[]): void {
    h.px = h.x;
    h.py = h.y;
    h.t -= dt;
    h.flap = Math.max(0, h.flap - dt);
    if (roost) {
      if (h.state === 'roost') return;
      if (h.state !== 'walk' || !h.route.length || dist(h.route[h.route.length - 1], COOP_DOOR) > 4) h.route = this.routeTo(h, COOP_DOOR);
      h.state = 'walk';
      if (this.move(h, h.route, 90, dt)) {
        h.state = 'roost';
        h.x = h.px = COOP_DOOR.x;
        h.y = h.py = COOP_DOOR.y;
      }
      return;
    }
    if (h.state === 'roost') {
      // Out of the coop again, a little ruffled.
      h.state = 'peck';
      h.t = this.rng.range(1, 3);
      h.x = h.px = COOP_DOOR.x + this.rng.range(-10, 10);
      h.y = h.py = COOP_DOOR.y + 4;
    }
    // Anything coming through fast: scatter, flapping and squawking.
    if (h.state !== 'run') {
      const fast = [...input.dogs.map((d) => ({ m: d, r: 70, v: 150 })), ...input.people.map((p) => ({ m: p, r: 52, v: 210 }))].find(
        (q) => dist(q.m, h) < q.r && Math.hypot(q.m.vx, q.m.vy) > q.v,
      );
      if (fast) {
        const d = dist(fast.m, h) || 1;
        const away = { x: h.x + ((h.x - fast.m.x) / d) * 70, y: h.y + ((h.y - fast.m.y) / d) * 50 };
        h.state = 'run';
        h.t = 0.9;
        h.flap = 0.9;
        h.route = [away];
        if (this.scatterT <= 0) {
          this.scatterT = 1.2;
          out.push({ type: 'scatter', x: h.x, y: h.y });
        }
      }
    }
    switch (h.state) {
      case 'run':
        this.move(h, h.route, 170, dt);
        if (h.t <= 0) this.idle(h, input);
        return;
      case 'feed': {
        const f = this.feed;
        if (!f) return this.idle(h, input);
        if (this.move(h, h.route, 120, dt)) {
          // Peck peck peck, shuffling about the scatter.
          if (h.t > 0 && this.rng.next() < dt * 1.2) h.route = [this.feedSpot()];
          h.faceX = f.x >= h.x ? 1 : -1;
        }
        return;
      }
      case 'follow': {
        const l = h.lead;
        if (!l || h.t <= 0 || dist(h, l) > 420) return this.idle(h, input);
        const d = dist(h, l);
        if (d > 44) this.move(h, [{ x: l.x - (h.x < l.x ? 30 : -30), y: l.y + 10 }], d > 140 ? 150 : 95, dt);
        else h.faceX = l.x >= h.x ? 1 : -1;
        return;
      }
      case 'walk':
        if (this.move(h, h.route, 42, dt) || h.t <= -8) this.idle(h, input);
        return;
      default:
        // Grandpa going by: one or two fall in behind him.
        if (input.grandpa && h.t > 0.5 && dist(h, input.grandpa) < 130 && !this.hens.some((x) => x.state === 'follow' && x.lead === input.grandpa && x !== h) && this.rng.next() < dt * 0.6) {
          h.state = 'follow';
          h.lead = input.grandpa;
          h.t = this.rng.range(8, 14);
          return;
        }
        if (h.t <= 0) this.idle(h, input);
    }
  }

  /** Pick the next thing to do: peck, scratch, a dust bath, or wander somewhere new. */
  private idle(h: Hen, input: FlockInput): void {
    h.lead = null;
    const r = this.rng.next();
    const dry = input.weather.wet < 0.15 && input.weather.rain < 0.05;
    const wet = input.weather.rain > 0.45;
    if (r < 0.35) {
      h.state = 'peck';
      h.t = this.rng.range(1.5, 4);
    } else if (r < 0.55) {
      h.state = 'scratch';
      h.t = this.rng.range(1, 2.2);
    } else if (r < (input.hot ? 0.78 : 0.62) && dry && inRun(h)) {
      // Dust baths: more of them when it's hot.
      h.state = 'dust';
      h.t = this.rng.range(4, 7);
    } else {
      // Out in the clearing most of the day; in under the coop's eaves when it's raining.
      const goal = wet ? this.nearCoop() : this.rng.next() < 0.7 ? this.rangeSpot() : this.runSpot();
      h.state = 'walk';
      h.t = 0;
      h.route = this.routeTo(h, goal);
    }
  }

  /** Walk the route. True once at the end of it. */
  private move(h: Hen, route: Vec[], speed: number, dt: number): boolean {
    while (route.length && dist(h, route[0]) < 4) route.shift();
    const goal = route[0];
    if (!goal) return true;
    const dx = goal.x - h.x;
    const dy = goal.y - h.y;
    const d = Math.hypot(dx, dy);
    const s = Math.min(d, speed * dt);
    const pos = { x: h.x + (dx / d) * s, y: h.y + (dy / d) * s };
    this.world.resolve(pos, 5);
    const moved = Math.hypot(pos.x - h.x, pos.y - h.y);
    h.stuckT = moved < s * 0.3 ? h.stuckT + dt : 0;
    h.x = pos.x;
    h.y = pos.y;
    if (Math.abs(dx) > 0.5) h.faceX = dx > 0 ? 1 : -1;
    // Wedged against the wire: give up on that and think of something else.
    if (h.stuckT > 0.8) {
      h.stuckT = 0;
      route.length = 0;
      return true;
    }
    return false;
  }

  /** Waypoints from here to there, through the gate if one end is in the run and the other isn't. */
  private routeTo(from: Vec, to: Vec): Vec[] {
    const a = inRun(from);
    const b = inRun(to);
    if (a === b) return [to];
    return a ? [RUN_GATE.in, RUN_GATE.out, to] : [RUN_GATE.out, RUN_GATE.in, to];
  }

  private walkable(pick: () => Vec): Vec {
    for (let i = 0; i < 8; i++) {
      const p = pick();
      if (this.nav.isWalkable(p.x, p.y)) return p;
    }
    return { ...RUN_GATE.out };
  }

  private rangeSpot(): Vec {
    return this.walkable(() => {
      const a = this.rng.range(0, Math.PI * 2);
      const k = Math.sqrt(this.rng.next());
      return { x: RANGE.x + Math.cos(a) * RANGE.rx * k, y: RANGE.y + Math.sin(a) * RANGE.ry * k };
    });
  }

  private runSpot(): Vec {
    return { x: CHICKEN_RUN.x + this.rng.range(-50, 50), y: CHICKEN_RUN.y + this.rng.range(34, 58) };
  }

  private nearCoop(): Vec {
    return { x: COOP_DOOR.x + this.rng.range(-26, 26), y: COOP_DOOR.y + this.rng.range(0, 10) };
  }

  private feedSpot(): Vec {
    const f = this.feed!;
    return { x: f.x + this.rng.range(-26, 26), y: f.y + this.rng.range(-10, 10) };
  }
}
