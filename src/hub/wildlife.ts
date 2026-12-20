import { dist, Rng, type Vec } from '../core/math';
import type { SeasonName } from '../content/seasons';
import type { Phase } from '../content/sky';
import type { SpeciesId } from '../content/wildlife';

/**
 * The wild ones: Big Country natives that live round the edges of the homestead, mostly in the
 * corners nobody else uses (the north-west paddocks, the creek woods, the meadow behind the
 * barns, the fence along Buffalo Gap Rd). Each behaves the way the real thing does: the
 * roadrunner sprints and stops, the armadillo jumps straight up when startled, the horned
 * lizard freezes, the deer flag their tails and bound off. Get close enough for a good look and
 * it goes in the field guide.
 */
export interface Wild {
  sp: SpeciesId;
  /** Where it lives; it comes back here after being scared off. */
  home: Vec;
  x: number;
  y: number;
  px: number;
  py: number;
  /** Height off the ground (perches, hops, the vultures way up). */
  z: number;
  vx: number;
  vy: number;
  faceX: number;
  state: 'idle' | 'flee' | 'away' | 'return';
  t: number;
  phase: number;
  /** Seconds left of a one-off move: the armadillo's jump, a sally, a gobble, a song. */
  act: number;
  /** Variant: a fawn beside the doe, a tom among the hens, which song the mockingbird is on. */
  tint: number;
  /** Where it's heading while idle (sprints, wandering). */
  goal: Vec | null;
}

interface Habit {
  /** How close you can get before it bolts (0: it never does). */
  scare: number;
  flee: number;
  fleeT: number;
  awayT: [number, number];
  /** How far it wanders from home while idle. */
  roam: [number, number];
  /** Walking pace while idle. */
  pace: number;
  /** How close you need to be to get a good look. */
  spot: number;
}

export const HABITS: Record<SpeciesId, Habit> = {
  roadrunner: { scare: 120, flee: 430, fleeT: 1.2, awayT: [8, 14], roam: [12, 150], pace: 230, spot: 190 },
  armadillo: { scare: 95, flee: 120, fleeT: 2.4, awayT: [10, 18], roam: [60, 40], pace: 22, spot: 150 },
  jackrabbit: { scare: 170, flee: 360, fleeT: 1.3, awayT: [12, 20], roam: [50, 40], pace: 0, spot: 220 },
  hornedLizard: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [14, 10], pace: 10, spot: 70 },
  deer: { scare: 230, flee: 330, fleeT: 1.7, awayT: [20, 32], roam: [50, 30], pace: 14, spot: 300 },
  turkey: { scare: 150, flee: 230, fleeT: 1.6, awayT: [12, 20], roam: [70, 46], pace: 26, spot: 220 },
  scissortail: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [0, 0], pace: 0, spot: 170 },
  mockingbird: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [0, 0], pace: 0, spot: 170 },
  vulture: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [0, 0], pace: 0, spot: 300 },
  monarch: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [0, 0], pace: 0, spot: 130 },
  heron: { scare: 120, flee: 170, fleeT: 2.4, awayT: [30, 50], roam: [26, 12], pace: 8, spot: 175 },
  boxTurtle: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [40, 26], pace: 6, spot: 80 },
  barnOwl: { scare: 0, flee: 0, fleeT: 0, awayT: [0, 0], roam: [0, 0], pace: 0, spot: 190 },
  bobcat: { scare: 200, flee: 240, fleeT: 1.6, awayT: [50, 80], roam: [90, 30], pace: 18, spot: 280 },
  paintedBunting: { scare: 80, flee: 190, fleeT: 0.9, awayT: [8, 14], roam: [44, 20], pace: 30, spot: 130 },
  raccoon: { scare: 110, flee: 210, fleeT: 1.6, awayT: [16, 26], roam: [34, 14], pace: 20, spot: 170 },
};

/** What the day is like, for the animals that only come out some of the time. */
export interface WildEnv {
  /** How wet the ground is (0 bone dry, 1 soaked). */
  wet: number;
  rain: number;
  phase: Phase;
  season: SeasonName;
}

const ANY_DAY: WildEnv = { wet: 0, rain: 0, phase: 'afternoon', season: 'summer' };

/** The ones that keep hours: out only when this says so (and they slip off when it stops). */
export const OUT_WHEN: Partial<Record<SpeciesId, (e: WildEnv) => boolean>> = {
  barnOwl: (e) => e.phase === 'night',
  raccoon: (e) => e.phase === 'night',
  bobcat: (e) => e.phase === 'golden' && e.rain < 0.3,
  paintedBunting: (e) => (e.season === 'spring' || e.season === 'summer') && e.phase !== 'night' && e.rain < 0.2,
};

/** How wet the ground has to be before the box turtle comes out. */
export const TURTLE_WET = 0.3;

/** Up on a post or the farm stand roof. */
export const PERCH_Z: Partial<Record<SpeciesId, number>> = { scissortail: 34, mockingbird: 46, barnOwl: 12 };
/** How high the vultures circle, and how wide. */
export const VULTURE_ALT = 300;
export const VULTURE_CIRCLE = { x: 1720, y: 1740, r: 150 };
/** The roadrunner's stretch of the access road (it sprints up and down between these). */
export const ROADRUNNER_RUN: [Vec, Vec] = [
  { x: 352, y: 840 },
  { x: 292, y: 1190 },
];

/** [species, x, y, how many]. Homes sit in the parts of the map nobody else uses much. */
export const WILD_HOMES: [SpeciesId, number, number, number][] = [
  ['roadrunner', 322, 1000, 1],
  ['armadillo', 610, 2290, 1],
  ['armadillo', 900, 2560, 1],
  ['jackrabbit', 170, 520, 1],
  ['jackrabbit', 200, 840, 1],
  ['hornedLizard', 575, 1985, 1],
  ['deer', 1010, 2660, 2],
  ['turkey', 1330, 2770, 4],
  ['scissortail', 2012, 1230, 1],
  ['scissortail', 284, 600, 1],
  ['mockingbird', 640, 120, 1],
  ['vulture', VULTURE_CIRCLE.x, VULTURE_CIRCLE.y, 2],
  ['monarch', 770, 1186, 3],
  ['heron', 612, 2694, 1],
  ['boxTurtle', 336, 2856, 1],
  // On the round pen rail, where the owl sits and listens.
  ['barnOwl', 1258, 1868, 1],
  ['bobcat', 820, 2480, 1],
  ['paintedBunting', 520, 2330, 1],
  ['raccoon', 690, 2738, 1],
];

export function createWildlife(seed = 7929): Wild[] {
  const rng = new Rng(seed);
  const out: Wild[] = [];
  for (const [sp, hx, hy, n] of WILD_HOMES)
    for (let i = 0; i < n; i++) {
      const spread = sp === 'turkey' ? 34 : sp === 'deer' ? 26 : sp === 'monarch' ? 20 : 0;
      const x = hx + (spread ? rng.range(-spread, spread) : 0);
      const y = hy + (spread ? rng.range(-spread * 0.6, spread * 0.6) : 0);
      out.push({
        sp,
        home: { x, y },
        x,
        y,
        px: x,
        py: y,
        z: PERCH_Z[sp] ?? (sp === 'vulture' ? VULTURE_ALT : 0),
        vx: 0,
        vy: 0,
        faceX: rng.next() < 0.5 ? -1 : 1,
        state: 'idle',
        t: rng.range(0.5, 3),
        phase: rng.range(0, 6) + i * Math.PI,
        act: 0,
        tint: i,
        goal: null,
      });
    }
  return out;
}

/** Where the explorer has to stand for a proper look at this one. */
export function spotPoint(w: Wild): Vec {
  return w.sp === 'vulture' ? VULTURE_CIRCLE : w;
}

/** Can you see it well enough to put it in the guide from here? */
export function canSpot(w: Wild, from: Vec): boolean {
  if (w.state === 'away') return false;
  return dist(from, spotPoint(w)) < HABITS[w.sp].spot;
}

/**
 * One step for every wild animal. `threats` are the explorer and the dogs. `wet` is how wet the
 * ground is (0 bone dry, 1 soaked): the box turtle only comes out after rain. Returns who bolted.
 */
export function updateWildlife(list: Wild[], threats: Vec[], dt: number, rng: Rng, env: WildEnv = ANY_DAY): Wild[] {
  const bolted: Wild[] = [];
  const wet = env.wet;
  for (const w of list) {
    w.px = w.x;
    w.py = w.y;
    w.phase += dt;
    w.act = Math.max(0, w.act - dt);
    w.t -= dt;
    const h = HABITS[w.sp];
    // Not its time of day (or year): gone once nobody's looking, back when it is.
    const when = OUT_WHEN[w.sp];
    if (when) {
      const out = when(env);
      if (!out && w.state !== 'away' && !threats.some((p) => dist(p, w) < 260)) {
        w.state = 'away';
        w.goal = null;
        w.z = PERCH_Z[w.sp] ?? 0;
      }
      if (w.state === 'away') {
        if (!out) {
          w.t = Math.max(w.t, 2);
          continue;
        }
        // The owl just appears on its post; the rest wander back in.
        if (w.sp === 'barnOwl') {
          w.state = 'idle';
          w.x = w.px = w.home.x;
          w.y = w.py = w.home.y;
          w.z = PERCH_Z.barnOwl!;
          w.t = rng.range(2, 6);
        }
      }
    }
    switch (w.sp) {
      case 'vulture': {
        // Slow wide circles, the two birds on opposite sides.
        const a = w.phase * 0.32 + w.tint * Math.PI;
        w.x = VULTURE_CIRCLE.x + Math.cos(a) * VULTURE_CIRCLE.r;
        w.y = VULTURE_CIRCLE.y + Math.sin(a) * VULTURE_CIRCLE.r * 0.6;
        w.faceX = -Math.sin(a) < 0 ? -1 : 1;
        continue;
      }
      case 'monarch': {
        // Drifting loops over the flowers, settling now and then.
        const a = w.phase * 0.7 + w.tint * 2.1;
        w.x = w.home.x + Math.cos(a) * 30 + Math.sin(w.phase * 1.7) * 8;
        w.y = w.home.y + Math.sin(a * 1.2) * 14;
        w.z = 14 + Math.sin(w.phase * 2.4 + w.tint) * 7;
        w.faceX = Math.cos(a) < 0 ? 1 : -1;
        continue;
      }
      case 'scissortail': {
        // Sits on its post, then darts out after a bug and loops back.
        if (w.act <= 0 && w.t <= 0) {
          w.act = 1.4;
          w.t = rng.range(3, 7);
          w.faceX = rng.next() < 0.5 ? -1 : 1;
        }
        const k = w.act > 0 ? Math.sin(Math.PI * (1 - w.act / 1.4)) : 0;
        w.x = w.home.x + w.faceX * k * 46;
        w.y = w.home.y + k * 10;
        w.z = (PERCH_Z.scissortail ?? 30) + k * 28;
        continue;
      }
      case 'mockingbird': {
        // Sings from the top of the farm stand, a new song every few seconds.
        if (w.t <= 0) {
          w.t = rng.range(3.5, 6);
          w.act = 2.2;
          w.tint = (w.tint + 1) % MOCK_SONGS.length;
          w.faceX = -w.faceX;
        }
        continue;
      }
      case 'boxTurtle': {
        // Tucked away while it's dry; out for a slow wander once the rain has soaked in.
        if (wet < TURTLE_WET) {
          if (w.state !== 'away' && !threats.some((p) => dist(p, w) < 260)) w.state = 'away';
        } else if (w.state === 'away') {
          w.state = 'idle';
          w.x = w.px = w.home.x;
          w.y = w.py = w.home.y;
        }
        if (w.state === 'away') continue;
        w.state = 'idle';
        // Pulls its head in and shuts up shop when you're close.
        if (threats.some((p) => dist(p, w) < 60)) {
          w.act = Math.max(w.act, 0.4);
          continue;
        }
        wander(w, h, dt, rng);
        continue;
      }
      case 'barnOwl': {
        // Sits and listens, head turning to follow you; now and then a silent swoop over the grass.
        const near = threats.find((p) => dist(p, w) < 260);
        if (near && w.act <= 0) w.faceX = near.x >= w.x ? 1 : -1;
        if (w.act <= 0 && w.t <= 0) {
          w.act = 3;
          w.t = rng.range(8, 14);
          w.faceX = rng.next() < 0.5 ? -1 : 1;
        }
        const k = w.act > 0 ? Math.sin(Math.PI * (1 - w.act / 3)) : 0;
        w.x = w.home.x + w.faceX * k * 120;
        w.y = w.home.y + k * 30;
        w.z = (PERCH_Z.barnOwl ?? 12) * (1 - k) + k * 14 + Math.sin(k * Math.PI * 3) * 4 * k;
        continue;
      }
      case 'raccoon':
        // Down at the water, washing something, between rounds of nosing about.
        if (w.state === 'idle' && !w.goal && w.act <= 0 && w.t <= 0 && rng.next() < 0.5) {
          w.act = 2.5;
          w.t = 3;
        }
        break;
      case 'paintedBunting':
        // Little hops, never a walk.
        if (w.state === 'idle') w.z = w.goal ? Math.abs(Math.sin(w.phase * 12)) * 3 : 0;
        break;
      case 'hornedLizard': {
        // Freezes and puffs up when you're close; otherwise a slow shuffle after ants.
        const near = threats.some((p) => dist(p, w) < 80);
        if (near) {
          w.act = Math.max(w.act, 0.4);
          continue;
        }
        wander(w, h, dt, rng);
        continue;
      }
      default:
        break;
    }
    const near = threats.find((p) => dist(p, w) < h.scare);
    if (w.state === 'idle') {
      if (near) {
        const d = dist(near, w) || 1;
        w.vx = ((w.x - near.x) / d) * h.flee;
        w.vy = ((w.y - near.y) / d) * h.flee;
        if (w.sp === 'roadrunner') {
          // Away down the road, the way roadrunners do.
          const [a, b] = ROADRUNNER_RUN;
          const toB = (b.y - a.y) * (w.y - near.y) + (b.x - a.x) * (w.x - near.x) > 0;
          const to = toB ? b : a;
          const dd = dist(to, w) || 1;
          w.vx = ((to.x - w.x) / dd) * h.flee;
          w.vy = ((to.y - w.y) / dd) * h.flee;
        }
        w.faceX = w.vx > 0 ? 1 : -1;
        w.state = 'flee';
        w.t = h.fleeT;
        // The armadillo's famous jump.
        if (w.sp === 'armadillo') w.act = 0.5;
        bolted.push(w);
        continue;
      }
      if (w.sp === 'roadrunner') sprint(w, h, dt, rng);
      else if (w.sp === 'jackrabbit') {
        // Sits tight; flicks an ear now and then.
        if (w.t <= 0) {
          w.t = rng.range(2, 5);
          w.act = 0.5;
        }
      } else {
        wander(w, h, dt, rng);
        if (w.sp === 'turkey' && w.t <= 0 && w.act <= 0 && rng.next() < 0.004) w.act = 1.2;
        // The heron's lightning stab at a fish.
        if (w.sp === 'heron' && w.act <= 0 && rng.next() < dt * 0.15) w.act = 1;
      }
      continue;
    }
    if (w.state === 'flee') {
      // The armadillo hangs in the air a moment before it scurries; the heron lifts off and climbs away.
      const airborne = w.sp === 'armadillo' && w.act > 0;
      if (w.sp === 'heron') w.z += dt * 70;
      else w.z = airborne ? Math.sin(Math.PI * (1 - w.act / 0.5)) * 22 : 0;
      if (!airborne) {
        w.x += w.vx * dt;
        w.y += w.vy * dt;
      }
      if (w.t <= 0) {
        w.state = 'away';
        w.t = rng.range(...h.awayT);
      }
      continue;
    }
    if (w.state === 'away') {
      if (w.t <= 0) {
        w.state = 'return';
        const a = rng.range(0, Math.PI * 2);
        w.x = w.px = w.home.x + Math.cos(a) * 140;
        w.y = w.py = w.home.y + Math.sin(a) * 90;
        w.z = 0;
      }
      continue;
    }
    // Returning, warily.
    const d = dist(w.home, w);
    if (near && d > 30) {
      w.state = 'away';
      w.t = 6;
      continue;
    }
    const sp = Math.max(40, h.pace * 3) * dt;
    if (d <= sp) {
      w.x = w.home.x;
      w.y = w.home.y;
      w.state = 'idle';
      w.t = 1;
    } else {
      w.x += ((w.home.x - w.x) / d) * sp;
      w.y += ((w.home.y - w.y) / d) * sp;
      w.faceX = w.home.x > w.x ? 1 : -1;
    }
  }
  return bolted;
}

/** Ambles about near home: walk to a spot, stop and feed, pick another. */
function wander(w: Wild, h: Habit, dt: number, rng: Rng): void {
  if (!w.goal) {
    if (w.t > 0) return;
    w.goal = { x: w.home.x + rng.range(-h.roam[0], h.roam[0]), y: w.home.y + rng.range(-h.roam[1], h.roam[1]) };
  }
  const d = dist(w.goal, w);
  const step = h.pace * dt;
  if (d <= step) {
    w.goal = null;
    w.t = rng.range(1.5, 4.5);
    return;
  }
  w.x += ((w.goal.x - w.x) / d) * step;
  w.y += ((w.goal.y - w.y) / d) * step;
  w.faceX = w.goal.x > w.x ? 1 : -1;
}

/** The roadrunner: a burst of speed along the road, a dead stop, tail up, look about. */
function sprint(w: Wild, h: Habit, dt: number, rng: Rng): void {
  if (!w.goal) {
    if (w.t > 0) return;
    const [a, b] = ROADRUNNER_RUN;
    const k = rng.range(0.1, 0.9);
    w.goal = { x: a.x + (b.x - a.x) * k + rng.range(-10, 10), y: a.y + (b.y - a.y) * k };
  }
  const d = dist(w.goal, w);
  const step = h.pace * dt;
  if (d <= step) {
    w.goal = null;
    w.t = rng.range(1.2, 3.4);
    // Tail cocked when it stops.
    w.act = 0.6;
    return;
  }
  w.x += ((w.goal.x - w.x) / d) * step;
  w.y += ((w.goal.y - w.y) / d) * step;
  w.faceX = w.goal.x > w.x ? 1 : -1;
}

/** What the mockingbird is singing (it does a fair barn cat). */
export const MOCK_SONGS = ['tweedle-dee!', 'meow?', 'chk chk chk', 'yip! yip!', 'wheet wheet', 'HEE-HAW'];
