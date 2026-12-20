import { clamp, Rng } from '../../core/math';

/**
 * Fishing at the creek hole, seen from the side with the water cut away. Tap the water to drop the
 * worm there, tap again when the bobber goes under, then hold to reel and ease off when the fish
 * runs. Where the worm sits decides who finds it: sunfish near the top, bass in the middle,
 * catfish on the bottom.
 *
 * Distances are stage units: x across from the bank, depth down from the surface.
 */
export type Species = 'bluegill' | 'sunfish' | 'bass' | 'catfish';

export interface SpeciesDef {
  name: string;
  /** Lightest and heaviest, in ounces. */
  oz: [number, number];
  /** Where it cruises, as a share of the water under it (0 the surface, 1 the bed). */
  band: [number, number];
  speed: number;
  /** How far across, and how far up or down, it will come for a worm. */
  reach: [number, number];
  /** How keen it is: chances per second of going for a worm it can reach. */
  keen: number;
  /** Nibbles before it takes the worm, fewest and most. */
  nibbles: [number, number];
  /** Seconds the bobber stays under before the worm is gone. */
  window: number;
  /** A bobber landing this close overhead sends it off (0: it does not care). */
  shy: number;
  /** Pull when it rests and when it runs, lightest to heaviest. Over about 0.7 a held reel will snap the line. */
  rest: number;
  run: [number, number];
  /** Half its length, roughly: how much room it needs off the shelving bank. */
  half: number;
  /** Seconds each run lasts, seconds between runs, and seconds of fight in it. */
  runFor: [number, number];
  restFor: [number, number];
  stamina: number;
}

export const SPECIES: Record<Species, SpeciesDef> = {
  bluegill: { name: 'Bluegill', oz: [5, 11], band: [0.12, 0.42], speed: 26, reach: [64, 30], keen: 1.1, nibbles: [1, 3], window: 0.7, shy: 0, half: 12, rest: 0.12, run: [0.4, 0.55], runFor: [0.5, 0.9], restFor: [0.8, 1.4], stamina: 3 },
  sunfish: { name: 'Green sunfish', oz: [3, 6], band: [0.1, 0.5], speed: 34, reach: [74, 36], keen: 2.4, nibbles: [0, 1], window: 0.5, shy: 0, half: 9, rest: 0.1, run: [0.35, 0.45], runFor: [0.4, 0.7], restFor: [0.6, 1.1], stamina: 2 },
  bass: { name: 'Largemouth bass', oz: [24, 64], band: [0.4, 0.72], speed: 22, reach: [84, 34], keen: 0.75, nibbles: [1, 2], window: 0.6, shy: 34, half: 26, rest: 0.26, run: [0.84, 1], runFor: [0.7, 1.2], restFor: [1.1, 2], stamina: 9 },
  catfish: { name: 'Channel catfish', oz: [40, 104], band: [0.9, 0.97], speed: 13, reach: [56, 22], keen: 0.6, nibbles: [2, 3], window: 0.9, shy: 0, half: 32, rest: 0.36, run: [0.8, 0.96], runFor: [1.5, 2.5], restFor: [1.4, 2.4], stamina: 14 },
};

export interface FishingRound {
  id: string;
  name: string;
  worms: number;
  /** Lightest fish that goes on the stringer, in ounces (0: everything counts). */
  keeper: number;
  /** Who lives in the hole. A sunfish or bluegill that is caught is soon replaced; the big fish are all there are. */
  fish: Species[];
  /** Leans the weights toward the heavy end (0 none, 1 a lot). */
  big: number;
  /** Multiplies how long the bobber stays under. */
  window: number;
  /** Ounces on the stringer for one, two and three stars. */
  stars: [number, number, number];
  seed: number;
}

export const FISHING_ROUNDS: FishingRound[] = [
  { id: 'fishing-1', name: 'Eight Worms', worms: 8, keeper: 0, fish: ['bluegill', 'bluegill', 'bluegill', 'sunfish', 'sunfish', 'bass', 'catfish'], big: 0, window: 1, stars: [50, 130, 185], seed: 31 },
  { id: 'fishing-2', name: 'Keepers Only', worms: 6, keeper: 16, fish: ['bluegill', 'bluegill', 'sunfish', 'sunfish', 'sunfish', 'bass', 'bass', 'catfish'], big: 0.5, window: 0.85, stars: [45, 105, 207], seed: 53 },
];

/** The waterline at the bank, the far side fish turn at, and the deepest water. */
export const BANK_X = 74;
export const FAR_X = 318;
export const DEEP = 220;
/** How far out a cast can land. */
export const CAST_MIN = BANK_X + 26;
export const CAST_MAX = FAR_X - 24;
/** The old boot, sitting on the bed. */
export const BOOT_X = BANK_X + 212;

const CAST_T = 0.55;
const SINK = 110;
const REEL = 78;
/** Line a running fish strips off a slack reel, per unit of pull. */
const STRIP = 30;
/** Tension the line holds, and how long it will stand being over it. */
export const SNAP_AT = 0.95;
const SNAP_GRACE = 0.3;
/** A line this slack for this long lets the hook fall out. */
const SLACK_AT = 0.08;
const SLACK_GRACE = 1.2;
/** Warning before a run: the fish shakes its head first. */
export const SURGE_T = 0.32;
/** The far bank: as much line as a fish can take. */
export const LINE_MAX = FAR_X - BANK_X + 6;
const LAND_T = 1.5;
const WARY_T = 6;
/** How long a fish that got off keeps away from worms. */
const SORE_T = 14;
/** The little fish there are always more of. */
const RESTOCK: Species[] = ['bluegill', 'sunfish'];

/** How fast the bed falls away from the bank. */
export const BED_SLOPE = 1.4;

/** How deep the water is at x: shelving off the bank, then flat. */
export function bedAt(x: number): number {
  return clamp(24 + (x - BANK_X) * BED_SLOPE, 24, DEEP);
}

export type FishState = 'cruise' | 'approach' | 'nibble' | 'take' | 'flee' | 'hooked';

export interface Fish {
  id: number;
  species: Species;
  oz: number;
  /** 0 the lightest of its kind, 1 the heaviest. */
  size: number;
  x: number;
  d: number;
  /** Which way it faces: 1 away from the bank. */
  dir: 1 | -1;
  state: FishState;
  /** Where in its band it likes to be, 0..1. */
  level: number;
  t: number;
  nibbles: number;
  wary: number;
  phase: number;
}

export type FishingPhase = 'ready' | 'cast' | 'wait' | 'bite' | 'fight' | 'land' | 'complete';
export type Lost = 'snap' | 'thrown' | 'stolen';

export interface Catch {
  /** A fish, or the boot. */
  species: Species | 'boot';
  oz: number;
  /** Heavy enough to count. */
  kept: boolean;
}

export type FishingEvent =
  | { type: 'cast'; x: number; d: number }
  | { type: 'splash'; x: number }
  | { type: 'spook'; id: number }
  | { type: 'look'; id: number }
  | { type: 'nibble' }
  | { type: 'bite' }
  | { type: 'pulled' }
  | { type: 'hook'; species: Species | 'boot' }
  | { type: 'surge' }
  | { type: 'run' }
  | { type: 'lost'; why: Lost; species: Species }
  | { type: 'landed'; catch: Catch; total: number }
  | { type: 'done' };

export interface FishingResult {
  stars: number;
  score: number;
  ounces: number;
  catches: Catch[];
  lines: { label: string; value: string }[];
}

/** "3 lb 4 oz", the way a stringer is weighed. */
export function weight(oz: number): string {
  const r = Math.round(oz);
  const lb = Math.floor(r / 16);
  const rest = r % 16;
  return lb === 0 ? `${rest} oz` : rest === 0 ? `${lb} lb` : `${lb} lb ${rest} oz`;
}

export class FishingGame {
  phase: FishingPhase = 'ready';
  worms = 0;
  fish: Fish[] = [];
  catches: Catch[] = [];
  /** Where the bobber is (or is headed), and how deep the hook is now and when it settles. */
  hook = { x: CAST_MIN, d: 0, to: 0 };
  /** 0..1 through the cast. */
  castK = 0;
  /** The fish at the worm, or on the line. */
  suitor: Fish | null = null;
  /** Seconds left to set the hook. */
  biteT = 0;
  /** The boot is still down there. */
  boot = true;
  /** The fight: line out, tension 0..1, what the fish is doing. */
  line = 0;
  tension = 0;
  mode: 'rest' | 'surge' | 'run' = 'rest';
  holding = false;
  /** What just came out of the water, while it is held up. */
  landed: Catch | null = null;
  lost = 0;
  result: FishingResult | null = null;
  private modeT = 0;
  private pull = 0;
  private over = 0;
  private slack = 0;
  private stamina = 1;
  private landT = 0;
  private nextId = 1;
  private spawns: { species: Species; t: number }[] = [];
  private rng: Rng;
  private events: FishingEvent[] = [];

  constructor(readonly round: FishingRound) {
    this.rng = new Rng(round.seed);
    this.reset();
  }

  reset(): void {
    this.rng = new Rng(this.round.seed);
    this.phase = 'ready';
    this.worms = this.round.worms;
    this.catches = [];
    this.fish = [];
    this.spawns = [];
    this.suitor = null;
    this.landed = null;
    this.result = null;
    this.boot = true;
    this.holding = false;
    this.lost = 0;
    this.nextId = 1;
    this.hook = { x: CAST_MIN, d: 0, to: 0 };
    this.events = [];
    for (const s of this.round.fish) this.fish.push(this.spawn(s, this.rng.range(BANK_X + 70, FAR_X - 10)));
  }

  drainEvents(): FishingEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Ounces on the stringer. */
  get ounces(): number {
    return this.catches.reduce((n, c) => n + (c.kept ? c.oz : 0), 0);
  }

  private spawn(species: Species, x: number): Fish {
    const def = SPECIES[species];
    const r = this.rng.next();
    // A bias toward the heavy end without ever leaving the species' range.
    const size = clamp(r + (1 - r) * this.round.big * this.rng.next(), 0, 1);
    const level = this.rng.next();
    const f: Fish = {
      id: this.nextId++,
      species,
      size,
      oz: Math.round(def.oz[0] + (def.oz[1] - def.oz[0]) * size),
      x,
      d: 0,
      dir: this.rng.next() < 0.5 ? 1 : -1,
      state: 'cruise',
      level,
      t: this.rng.range(2, 6),
      nibbles: 0,
      wary: 0,
      phase: this.rng.range(0, 6.28),
    };
    f.d = this.homeDepth(f);
    return f;
  }

  private homeDepth(f: Fish): number {
    const def = SPECIES[f.species];
    const [a, b] = def.band;
    // Measured from the shallow end of the fish, so its tail stays out of the bank.
    return bedAt(f.x - def.half) * (a + (b - a) * f.level);
  }

  /** A finger down at (x, depth): cast there, or set the hook, or start reeling. */
  press(x: number, d: number): void {
    this.holding = true;
    if (this.phase === 'bite') {
      this.setHook();
      return;
    }
    if (this.phase !== 'ready' && this.phase !== 'wait') return;
    if (this.worms <= 0) return;
    // Pulling the worm away from a fish that was only looking: it goes off in a huff.
    if (this.suitor) {
      this.scare(this.suitor, this.hook.x);
      this.suitor = null;
      this.events.push({ type: 'pulled' });
    }
    const cx = clamp(x, CAST_MIN, CAST_MAX);
    this.hook = { x: cx, d: 0, to: clamp(d, 12, bedAt(cx) - 3) };
    this.castK = 0;
    this.phase = 'cast';
    this.events.push({ type: 'cast', x: cx, d: this.hook.to });
  }

  release(): void {
    this.holding = false;
  }

  private scare(f: Fish, fromX: number): void {
    f.state = 'flee';
    f.t = 1.1;
    f.wary = WARY_T;
    f.dir = f.x >= fromX ? 1 : -1;
    // Nowhere to go but back the other way.
    if (f.dir === 1 && f.x > FAR_X - 40) f.dir = -1;
    if (f.dir === -1 && f.x < BANK_X + 70) f.dir = 1;
  }

  private setHook(): void {
    const f = this.suitor;
    if (!f) {
      // The boot.
      this.boot = false;
      this.worms--;
      this.events.push({ type: 'hook', species: 'boot' });
      this.land({ species: 'boot', oz: 0, kept: false });
      return;
    }
    const def = SPECIES[f.species];
    f.state = 'hooked';
    this.phase = 'fight';
    this.line = f.x - BANK_X;
    this.tension = 0.45;
    this.mode = 'rest';
    this.modeT = this.rng.range(0.5, 1);
    this.pull = def.rest;
    this.over = this.slack = 0;
    this.stamina = 1;
    this.events.push({ type: 'hook', species: f.species });
  }

  private land(c: Catch): void {
    this.catches.push(c);
    this.landed = c;
    this.landT = LAND_T;
    this.phase = 'land';
    this.events.push({ type: 'landed', catch: c, total: this.ounces });
  }

  /** The worm is gone and the fish is still down there, wiser. */
  private lose(why: Lost): void {
    const f = this.suitor!;
    this.worms--;
    this.lost++;
    this.suitor = null;
    this.events.push({ type: 'lost', why, species: f.species });
    this.scare(f, BANK_X);
    if (why !== 'stolen') f.wary = SORE_T;
    this.phase = 'ready';
    this.checkDone();
  }

  private checkDone(): void {
    if (this.worms > 0 || this.phase !== 'ready') return;
    this.phase = 'complete';
    const oz = this.ounces;
    const [s1, s2, s3] = this.round.stars;
    const kept = this.catches.filter((c) => c.kept);
    const best = kept.reduce<Catch | null>((b, c) => (!b || c.oz > b.oz ? c : b), null);
    const fishCaught = this.catches.filter((c) => c.species !== 'boot');
    const lines = [
      { label: this.round.keeper ? 'Keepers on the stringer' : 'Fish on the stringer', value: String(kept.length) },
      { label: 'Biggest', value: best && best.species !== 'boot' ? `${SPECIES[best.species].name}, ${weight(best.oz)}` : 'None' },
    ];
    if (this.round.keeper) lines.push({ label: 'Too small, put back', value: String(fishCaught.length - kept.length) });
    lines.push({ label: 'Got away', value: String(this.lost) });
    if (this.catches.some((c) => c.species === 'boot')) lines.push({ label: 'Boots', value: '1' });
    this.result = { stars: oz >= s3 ? 3 : oz >= s2 ? 2 : oz >= s1 ? 1 : 0, score: oz, ounces: oz, catches: this.catches, lines };
    this.events.push({ type: 'done' });
  }

  step(dt: number): void {
    if (this.phase === 'complete') return;
    for (const s of this.spawns) s.t -= dt;
    for (const s of this.spawns.filter((q) => q.t <= 0)) {
      const f = this.spawn(s.species, FAR_X + 30);
      f.dir = -1;
      this.fish.push(f);
    }
    this.spawns = this.spawns.filter((q) => q.t > 0);

    if (this.phase === 'cast') {
      this.castK += dt / CAST_T;
      if (this.castK >= 1) {
        this.phase = 'wait';
        this.events.push({ type: 'splash', x: this.hook.x });
        for (const f of this.fish) {
          const shy = SPECIES[f.species].shy;
          if (shy && f.state === 'cruise' && Math.abs(f.x - this.hook.x) < shy) {
            this.scare(f, this.hook.x);
            this.events.push({ type: 'spook', id: f.id });
          }
        }
      }
    }
    if (this.phase === 'wait' || this.phase === 'bite') this.hook.d = Math.min(this.hook.to, this.hook.d + SINK * dt);

    for (const f of this.fish) this.swim(f, dt);

    if (this.phase === 'wait') this.court(dt);
    else if (this.phase === 'bite') {
      this.biteT -= dt;
      if (this.biteT <= 0 && this.suitor) this.lose('stolen');
    } else if (this.phase === 'fight') this.fight(dt);
    else if (this.phase === 'land') {
      this.landT -= dt;
      if (this.landT <= 0) {
        this.landed = null;
        this.phase = 'ready';
        this.checkDone();
      }
    }
  }

  /** Fish that can reach the worm may go for it; the boot takes anything that lands on it. */
  private court(dt: number): void {
    const h = this.hook;
    const settled = h.d >= h.to;
    // Nobody chases a worm on its way down: it has to be sitting still.
    if (!this.suitor && settled) {
      for (const f of this.fish) {
        if (f.state !== 'cruise' || f.wary > 0) continue;
        const def = SPECIES[f.species];
        if (Math.abs(f.x - h.x) > def.reach[0] || Math.abs(f.d - h.d) > def.reach[1]) continue;
        // Catfish only feed on the bottom.
        if (f.species === 'catfish' && h.to < bedAt(h.x) - 18) continue;
        if (this.rng.next() < def.keen * dt) {
          f.state = 'approach';
          this.suitor = f;
          this.events.push({ type: 'look', id: f.id });
          break;
        }
      }
    }
    if (!this.suitor && this.boot && settled && Math.abs(h.x - BOOT_X) < 14 && h.to > bedAt(h.x) - 14) {
      this.phase = 'bite';
      this.biteT = Infinity;
      this.events.push({ type: 'bite' });
    }
  }

  private swim(f: Fish, dt: number): void {
    const def = SPECIES[f.species];
    const h = this.hook;
    f.phase += dt;
    if (f.wary > 0) f.wary -= dt;
    switch (f.state) {
      case 'cruise': {
        f.t -= dt;
        if (f.t <= 0) {
          f.t = this.rng.range(3, 8);
          if (this.rng.next() < 0.5) f.dir = f.dir === 1 ? -1 : 1;
        }
        f.x += f.dir * def.speed * dt;
        if (f.x > FAR_X) f.dir = -1;
        if (f.x < BANK_X + 40 + def.half) f.dir = 1;
        const home = this.homeDepth(f) + Math.sin(f.phase * 0.7) * 4;
        f.d += clamp(home - f.d, -18 * dt, 18 * dt);
        break;
      }
      case 'approach': {
        // Nose up to the worm, from whichever side it is on.
        const tx = h.x - f.dir * 9;
        const dx = tx - f.x;
        const dd = h.d - f.d;
        const dist = Math.hypot(dx, dd);
        if (Math.abs(h.x - f.x) > 12) f.dir = h.x > f.x ? 1 : -1;
        const sp = def.speed * 1.7 * dt;
        if (dist <= sp + 1.5) {
          f.x = tx;
          f.d = h.d;
          f.nibbles = this.rng.int(def.nibbles[0], def.nibbles[1] + 1);
          f.t = this.rng.range(0.45, 0.9);
          f.state = 'nibble';
        } else {
          f.x += (dx / dist) * sp;
          f.d += (dd / dist) * sp;
        }
        break;
      }
      case 'nibble': {
        f.d = h.d;
        f.t -= dt;
        if (f.t > 0) break;
        if (f.nibbles > 0) {
          f.nibbles--;
          f.t = this.rng.range(0.5, 1.1);
          this.events.push({ type: 'nibble' });
        } else {
          f.state = 'take';
          this.phase = 'bite';
          this.biteT = def.window * this.round.window;
          this.events.push({ type: 'bite' });
        }
        break;
      }
      case 'take':
        // Off with the worm, down and away.
        f.d = Math.min(bedAt(f.x - def.half) - 6, f.d + 30 * dt);
        break;
      case 'flee': {
        f.t -= dt;
        // One let go in the shallows swims out of them; it is never moved there in a blink.
        f.x = clamp(f.x + f.dir * def.speed * 3.4 * dt, Math.min(f.x, BANK_X + 40 + def.half), FAR_X + 6);
        const home = this.homeDepth(f);
        f.d += clamp(home - f.d, -40 * dt, 40 * dt);
        if (f.t <= 0) {
          f.state = 'cruise';
          f.t = this.rng.range(2, 5);
        }
        break;
      }
      case 'hooked':
        break;
    }
  }

  private fight(dt: number): void {
    const f = this.suitor!;
    const def = SPECIES[f.species];
    // Rest, shake its head, run; shorter and weaker as it tires.
    this.modeT -= dt;
    const tired = this.stamina <= 0;
    if (this.modeT <= 0) {
      if (this.mode === 'rest' && !tired) {
        this.mode = 'surge';
        this.modeT = SURGE_T;
        this.events.push({ type: 'surge' });
      } else if (this.mode === 'surge') {
        this.mode = 'run';
        this.modeT = this.rng.range(def.runFor[0], def.runFor[1]) * (0.55 + 0.45 * this.stamina);
        this.pull = def.run[0] + (def.run[1] - def.run[0]) * f.size;
        this.events.push({ type: 'run' });
      } else {
        this.mode = 'rest';
        this.modeT = this.rng.range(def.restFor[0], def.restFor[1]);
        this.pull = def.rest * (tired ? 0.5 : 1);
      }
    }
    if (tired && this.mode === 'rest') this.pull = def.rest * 0.5;
    this.stamina -= (dt / def.stamina) * (this.tension > 0.35 ? 1 : 0.3);

    // Tension chases what the reel and the fish are asking of the line.
    const target = this.holding ? 0.45 + this.pull * 0.75 : this.pull * 0.3;
    // A run comes on to a tight line fast.
    const rate = this.holding ? (this.mode === 'run' ? 4.5 : 3) : 2.5;
    this.tension += (target - this.tension) * (1 - Math.exp(-rate * dt));
    if (this.holding) this.line -= REEL * (1 - this.pull * 1.1) * dt;
    else this.line = Math.min(LINE_MAX, this.line + STRIP * this.pull * dt);

    this.over = this.tension >= SNAP_AT ? this.over + dt : 0;
    this.slack = this.tension <= SLACK_AT ? this.slack + dt : 0;

    // Bring the fish along with the line: out to where the line ends, and up as it comes in.
    f.x = BANK_X + Math.max(0, this.line);
    f.dir = this.mode === 'run' ? 1 : -1;
    const want = Math.min(bedAt(f.x - def.half) - 8, this.mode === 'run' ? f.d + 30 : 14 + this.line * 0.3);
    f.d += clamp(want - f.d, -50 * dt, 50 * dt);
    this.hook.x = f.x;
    this.hook.d = f.d;

    if (this.over >= SNAP_GRACE) this.lose('snap');
    else if (this.slack >= SLACK_GRACE) this.lose('thrown');
    else if (this.line <= 0) {
      this.worms--;
      this.suitor = null;
      this.fish = this.fish.filter((x) => x !== f);
      if (RESTOCK.includes(f.species)) this.spawns.push({ species: f.species, t: this.rng.range(4, 7) });
      this.land({ species: f.species, oz: f.oz, kept: f.oz >= this.round.keeper });
    }
  }
}
