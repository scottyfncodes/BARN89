import { dist, Rng, type Vec } from '../core/math';
import type { Phase, Weather } from '../content/sky';
import type { TreasureId } from '../content/treasures';
import { CLEARING, CREEK, CREEK_W, FISHING_HOLE } from '../world/ranch';

/**
 * Creek life: the little things down in the creek woods. Frogs on the bank plop into the water
 * when you come close, tadpoles wriggle in the shallow pools, there are rocks worth turning over
 * (a crawdad backs out with its claws up), stepping stones across, and odd old things buried along
 * the banks. Rain sets the creek running and washes a few more things loose. Nothing here is a
 * checklist: it's just there to find.
 */

/** Shallow pools in the creek bed, where the tadpoles are. */
export const POOLS = [
  { x: 200, y: 2098, rx: 28, ry: 12 },
  { x: 296, y: 2376, rx: 26, ry: 11 },
  { x: 690, y: 2754, rx: 30, ry: 12 },
];

/** The stepping stones where the trail crosses the creek. */
export const STONES: Vec[] = [
  { x: 228, y: 2199 },
  { x: 241, y: 2192 },
  { x: 254, y: 2200 },
  { x: 267, y: 2193 },
];

/** Flat rocks on the banks worth turning over. */
export const ROCKS: Vec[] = [
  { x: 122, y: 2029 },
  { x: 232, y: 2253 },
  { x: 318, y: 2341 },
  { x: 306, y: 2464 },
  { x: 397, y: 2544 },
  { x: 674, y: 2776 },
  { x: 780, y: 2836 },
  { x: 813, y: 2985 },
];

export interface Dig extends Vec {
  treasure: TreasureId;
  /** Only shows once rain has washed it loose. */
  rain: boolean;
}

/** Things buried along the banks (and one in the clearing). */
export const DIGS: Dig[] = [
  { x: 284, y: 2150, treasure: 'arrowhead', rain: false },
  { x: 340, y: 2420, treasure: 'bottleCap', rain: false },
  { x: 790, y: 2500, treasure: 'toyTruck', rain: false },
  { x: CLEARING.x + 16, y: CLEARING.y + 10, treasure: 'marble', rain: false },
  { x: 700, y: 2706, treasure: 'spur', rain: true },
  { x: 772, y: 2872, treasure: 'blueBottle', rain: true },
  { x: 168, y: 2000, treasure: 'geode', rain: true },
];

/** How wet the ground needs to be before the rain has washed the hidden ones loose. */
export const WASH_OUT = 0.45;
/** How close you need to be to flip a rock or dig. */
export const REACH = 40;

export type RockFind = 'crawdad' | 'rolyPoly' | 'worm' | 'skink' | 'mud' | 'fossil';

export const ROCK_LINES: Record<RockFind, string[]> = {
  crawdad: ['A crawdad! It backs away with both claws up, very offended.', 'A crawdad, claws up, scooting backward for the water.'],
  rolyPoly: ['Roly-polies. Every one of them curls up at once.'],
  worm: ['One big earthworm, not happy about the daylight.'],
  skink: ['A little skink with a bright blue tail. Gone in a blink.'],
  mud: ['Just cool mud underneath. Smells like rain.', 'Nothing under this one but a beetle in a hurry.'],
  fossil: ["Something stuck in the mud under it, curled like a toenail. A fossil!"],
};

export interface Frog {
  /** Where it sits on the bank, and where it plops in. */
  bank: Vec;
  water: Vec;
  x: number;
  y: number;
  px: number;
  py: number;
  z: number;
  faceX: number;
  state: 'sit' | 'hop' | 'under';
  t: number;
  /** Throat puffed out mid-croak. */
  croak: number;
}

/** A creature from under a rock, making off: a crawdad backing into the water, a skink darting. */
export interface Scuttle {
  kind: RockFind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

export interface Ripple {
  x: number;
  y: number;
  t: number;
  big: boolean;
}

const FROG_SPOTS: [number, number, number, number][] = [
  [228, 2088, 206, 2097],
  [320, 2368, 298, 2377],
  [716, 2746, 692, 2755],
  [604, 2616, 580, 2634],
  [346, 2632, 372, 2648],
  [482, 2756, 478, 2728],
  [286, 2250, 262, 2252],
];

export type CreekEvent =
  | { type: 'plop'; x: number; y: number }
  | { type: 'croak'; x: number; y: number }
  | { type: 'stone'; x: number; y: number; n: number };

/** Distance from a point to the creek's centreline. */
export function creekDist(x: number, y: number): number {
  let best = Infinity;
  for (const pl of CREEK)
    for (let i = 0; i + 1 < pl.length; i++) {
      const [ax, ay] = pl[i];
      const [bx, by] = pl[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
    }
  return best;
}

export function inCreek(x: number, y: number): boolean {
  return creekDist(x, y) < CREEK_W / 2 - 3;
}

export function onStone(p: Vec): number {
  return STONES.findIndex((s) => dist(s, p) < 9);
}

export class Creek {
  frogs: Frog[];
  /** Seconds left showing its underside, per rock. */
  flipped: number[] = ROCKS.map(() => 0);
  /** Seconds before each rock has anything new under it. */
  cool: number[] = ROCKS.map(() => 0);
  scuttles: Scuttle[] = [];
  ripples: Ripple[] = [];
  /** Hidden finds the rain has washed loose this visit (they stay found once seen). */
  washed = new Set<TreasureId>();
  flips = 0;
  private croakT = 3;
  private stone = -1;
  private rainT = 0;

  constructor(private readonly rng: Rng) {
    this.frogs = FROG_SPOTS.map(([bx, by, wx, wy], i) => ({
      bank: { x: bx, y: by },
      water: { x: wx, y: wy },
      x: bx,
      y: by,
      px: bx,
      py: by,
      z: 0,
      faceX: wx > bx ? 1 : -1,
      state: 'sit',
      t: i,
      croak: 0,
    }));
  }

  /** The buried things you could dig up right now (not already found, and washed loose if they need rain). */
  digs(found: ReadonlySet<string>): Dig[] {
    return DIGS.filter((d) => !found.has(d.treasure) && (!d.rain || this.washed.has(d.treasure)));
  }

  nearestRock(p: Vec): number {
    let best = -1;
    let bd = REACH;
    ROCKS.forEach((r, i) => {
      const d = dist(r, p);
      if (d < bd && this.flipped[i] <= 0) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  nearestDig(p: Vec, found: ReadonlySet<string>): Dig | null {
    let best: Dig | null = null;
    let bd = REACH;
    for (const d of this.digs(found)) {
      const dd = dist(d, p);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    return best;
  }

  /** Turn a rock over and see what's under it. The fossil turns up once, after a few tries. */
  flipRock(i: number, haveFossil: boolean): RockFind {
    const r = ROCKS[i];
    this.flips++;
    this.flipped[i] = 3.2;
    let find: RockFind;
    if (this.cool[i] > 0) find = 'mud';
    else if (!haveFossil && this.flips >= 4 && this.rng.next() < 0.5) find = 'fossil';
    else {
      const x = this.rng.next();
      find = x < 0.42 ? 'crawdad' : x < 0.6 ? 'rolyPoly' : x < 0.74 ? 'worm' : x < 0.86 ? 'skink' : 'mud';
    }
    this.cool[i] = 25;
    if (find === 'crawdad' || find === 'skink') {
      // Away toward the water (the crawdad goes backward, claws up).
      const water = this.nearestWater(r);
      const d = dist(water, r) || 1;
      const sp = find === 'skink' ? 160 : 34;
      const dir = find === 'skink' ? -1 : 1;
      this.scuttles.push({ kind: find, x: r.x, y: r.y + 2, vx: ((water.x - r.x) / d) * sp * dir, vy: ((water.y - r.y) / d) * sp * dir, t: find === 'skink' ? 0.6 : 2.4 });
    } else if (find === 'rolyPoly' || find === 'worm') this.scuttles.push({ kind: find, x: r.x, y: r.y + 2, vx: 0, vy: 0, t: 3 });
    return find;
  }

  update(dt: number, movers: (Vec & { vx: number; vy: number })[], weather: Weather, phase: Phase, explorer: Vec): CreekEvent[] {
    const out: CreekEvent[] = [];
    const wet = weather.wet;
    for (let i = 0; i < ROCKS.length; i++) {
      this.flipped[i] = Math.max(0, this.flipped[i] - dt);
      this.cool[i] = Math.max(0, this.cool[i] - dt);
    }
    for (const s of this.scuttles) {
      s.t -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.scuttles = this.scuttles.filter((s) => s.t > 0);
    for (const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter((r) => r.t < 1.4);
    // Rain: rings all over the pools and the hole.
    if (weather.rain > 0.05) {
      this.rainT -= dt * weather.rain * 14;
      while (this.rainT <= 0) {
        this.rainT += 1;
        const pool = this.rng.next() < 0.6 ? FISHING_HOLE : this.rng.pick(POOLS);
        const a = this.rng.range(0, Math.PI * 2);
        const k = Math.sqrt(this.rng.next()) * 0.85;
        this.ripples.push({ x: pool.x + Math.cos(a) * pool.rx * k, y: pool.y + Math.sin(a) * pool.ry * k, t: 0, big: false });
      }
    }
    if (wet >= WASH_OUT) for (const d of DIGS) if (d.rain) this.washed.add(d.treasure);
    // Frogs.
    for (const f of this.frogs) {
      f.px = f.x;
      f.py = f.y;
      f.t -= dt;
      f.croak = Math.max(0, f.croak - dt);
      if (f.state === 'sit') {
        const near = movers.some((m) => dist(m, f) < 70 || (dist(m, f) < 120 && Math.hypot(m.vx, m.vy) > 160));
        if (near) {
          f.state = 'hop';
          f.t = 0.42;
          f.faceX = f.water.x >= f.bank.x ? 1 : -1;
        }
      } else if (f.state === 'hop') {
        const k = 1 - Math.max(0, f.t) / 0.42;
        f.x = f.bank.x + (f.water.x - f.bank.x) * k;
        f.y = f.bank.y + (f.water.y - f.bank.y) * k;
        f.z = Math.sin(Math.PI * k) * 14;
        if (f.t <= 0) {
          f.state = 'under';
          f.z = 0;
          // Back up on the bank sooner when it's wet out: frogs love the rain.
          f.t = wet > 0.3 ? this.rng.range(4, 8) : this.rng.range(9, 16);
          this.ripples.push({ x: f.water.x, y: f.water.y, t: 0, big: true });
          out.push({ type: 'plop', x: f.water.x, y: f.water.y });
        }
      } else if (f.t <= 0 && !movers.some((m) => dist(m, f.bank) < 130)) {
        f.state = 'sit';
        f.x = f.px = f.bank.x;
        f.y = f.py = f.bank.y;
        f.faceX = this.rng.next() < 0.5 ? -1 : 1;
      }
    }
    // Croaking: on and off all day, a proper chorus in the evening and in the rain.
    this.croakT -= dt;
    if (this.croakT <= 0) {
      const chorus = weather.rain > 0.2 || wet > 0.5 || phase === 'golden' || phase === 'night';
      this.croakT = chorus ? this.rng.range(1.2, 3) : this.rng.range(5, 10);
      const sitting = this.frogs.filter((f) => f.state === 'sit' && dist(f, explorer) < 420);
      if (sitting.length) {
        const f = this.rng.pick(sitting);
        f.croak = 0.6;
        out.push({ type: 'croak', x: f.x, y: f.y });
      }
    }
    // Hopping the stepping stones.
    const s = onStone(explorer);
    if (s >= 0 && s !== this.stone) out.push({ type: 'stone', x: STONES[s].x, y: STONES[s].y, n: s });
    this.stone = s;
    return out;
  }

  private nearestWater(p: Vec): Vec {
    // Straight down the bank to the creek's middle.
    let best: Vec = p;
    let bd = Infinity;
    for (const pl of CREEK)
      for (let i = 0; i + 1 < pl.length; i++) {
        const [ax, ay] = pl[i];
        const [bx, by] = pl[i + 1];
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy)));
        const q = { x: ax + dx * t, y: ay + dy * t };
        const d = dist(q, p);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
    return best;
  }
}
