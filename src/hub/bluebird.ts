import { clamp, dist, type Rng, type Vec } from '../core/math';
import type { RanchMap } from '../world/mapTypes';
import { splitFence } from '../render/sprites';

/**
 * A little bluebird that keeps whoever is exploring company. It never comes when called and is
 * never pointed out: it is simply there, on a fence post or in a tree a little way off, and when
 * you wander on it turns up again somewhere near where you are going. Nothing scares it, nothing
 * counts it, and nothing on screen says a word about it.
 *
 * It is there for Apple.
 */
export interface Perch {
  /** The ground point under the perch, and how high up it is. */
  x: number;
  y: number;
  z: number;
  kind: 'post' | 'tree' | 'roof' | 'star' | 'ground';
}

export interface Bluebird {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  faceX: number;
  state: 'perched' | 'flying';
  perch: Perch;
  /** A flight in progress: where from, how far along (seconds), and how long it takes. */
  from: { x: number; y: number; z: number };
  t: number;
  T: number;
  /** Seconds the explorer has been out of its sight, and how long it waits before following. */
  apart: number;
  lag: number;
  /** Seconds until it next shifts to another perch of its own accord. */
  restless: number;
  /** Seconds left of a small move: settling its wings after landing, a flick of the tail. */
  act: number;
  /** Seconds until the next glance about. */
  glance: number;
  phase: number;
}

/** It keeps a respectful distance: never closer than this when it chooses where to sit. */
export const KEEP_OFF = 85;
/** And never further than this from where it expects you to be. */
export const KEEP_NEAR = 270;
/** Past this far across or up and down the screen it has lost sight of you. */
export const SIGHT = { x: 215, y: 340 };
/** Past this it does not fly the whole way: it turns up from just out of view. */
const LOST = 900;
/** How long a small move takes: wings settling after it lands, a flick of the tail. */
export const SETTLE = 0.45;
const FLY_SPEED = 330;
/** How far ahead of you it aims, in seconds of your walking. */
const LEAD = 1.5;

const POST_Z = { rail: 22, round: 20 } as const;

/** Everywhere a small bird would sit: fence posts, the tops of trees, roof ridges, and the blue star. */
export function perchesFor(map: RanchMap): Perch[] {
  const out: Perch[] = [];
  for (const f of map.fences) {
    if (f.style === 'picket') continue;
    // The same posts the fence is drawn with.
    for (const p of splitFence(f.points, f.style, 34)) {
      out.push({ x: p.ax, y: p.ay, z: POST_Z[f.style], kind: 'post' });
      if (p.postB) out.push({ x: p.bx, y: p.by, z: POST_Z[f.style], kind: 'post' });
    }
  }
  for (const t of map.trees) {
    if (t.variant === 'bush') continue;
    // The very tip of a pine; up in the crown of an oak or a willow, to one side.
    if (t.variant === 'pine') out.push({ x: t.x, y: t.y, z: t.r * 2.18, kind: 'tree' });
    else out.push({ x: t.x + (t.seed % 2 ? 1 : -1) * t.r * 0.3, y: t.y, z: t.r * 1.84, kind: 'tree' });
  }
  for (const b of map.buildings) {
    if (b.gable === 'front' || b.style === 'barn') continue;
    // Along the ridge, a third of the way in from either end (see paintBuilding for the roof).
    const roofTop = -b.wall * 0.15;
    const ridge = roofTop + (b.h - b.wall - roofTop) * 0.42;
    const base = b.y + b.h;
    for (const k of [0.3, 0.7]) out.push({ x: b.x + b.w * k, y: base, z: base - (b.y + ridge), kind: 'roof' });
    // The star on the front of the workshop: on its top point.
    if (b.star) {
      const dw = Math.min(110, b.w * 0.55);
      const top = b.y + b.h - b.wall + 30 - 16;
      out.push({ x: b.x + 14 + dw / 2, y: base, z: base - top, kind: 'star' });
    }
  }
  return out;
}

export function createBluebird(perches: Perch[], you: Vec, rng: Rng): Bluebird {
  const perch = choosePerch(perches, you, null, null, rng);
  return {
    x: perch.x,
    y: perch.y,
    z: perch.z,
    px: perch.x,
    py: perch.y,
    pz: perch.z,
    faceX: you.x >= perch.x ? 1 : -1,
    state: 'perched',
    perch,
    from: { x: perch.x, y: perch.y, z: perch.z },
    t: 0,
    T: 0,
    apart: 0,
    lag: 2,
    restless: rng.range(20, 40),
    act: 0,
    glance: rng.range(2, 5),
    phase: 0,
  };
}

/**
 * The best place to sit near a point: a comfortable way off, in view on a phone held upright,
 * somewhere other than where it is now. The blue star wins whenever it is in reach, and it
 * leans toward wherever `dear` is standing.
 */
export function choosePerch(perches: Perch[], near: Vec, not: Perch | null, dear: Vec | null, rng: Rng): Perch {
  let best: Perch | null = null;
  let bestScore = -Infinity;
  for (const c of perches) {
    if (c === not) continue;
    const dx = Math.abs(c.x - near.x);
    const dy = Math.abs(c.y - c.z * 0.5 - near.y);
    // Somewhere it can see you from, with a little to spare.
    if (dx > SIGHT.x - 30 || dy > KEEP_NEAR) continue;
    const d = dist(c, near);
    if (d < KEEP_OFF || d > KEEP_NEAR) continue;
    let score = -Math.abs(d - 160) + rng.range(0, 45);
    if (c.kind === 'star') score += 150;
    else if (c.kind === 'post') score += 12;
    if (dear) {
      const dd = dist(c, dear);
      if (dd < 240) score += 45 * (1 - dd / 240);
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  if (best) return best;
  // Open ground: it comes down in the grass instead, off to one side.
  const a = rng.range(0, Math.PI * 2);
  const r = rng.range(120, 170);
  return { x: near.x + Math.cos(a) * r, y: near.y + Math.sin(a) * r * 0.7, z: 0, kind: 'ground' };
}

function takeOff(b: Bluebird, to: Perch): void {
  b.from = { x: b.x, y: b.y, z: b.z };
  b.perch = to;
  const d = Math.hypot(to.x - b.x, to.y - to.z - (b.y - b.z));
  b.T = clamp(d / FLY_SPEED, 0.45, 2.6);
  b.t = 0;
  b.state = 'flying';
  b.faceX = to.x >= b.x ? 1 : -1;
  b.apart = 0;
}

/** One step. `you` is the explorer; `dear` is someone it likes to settle near (Grandpa), if about. */
export function updateBluebird(b: Bluebird, perches: Perch[], you: Vec & { vx: number; vy: number }, dear: Vec | null, dt: number, rng: Rng): void {
  b.px = b.x;
  b.py = b.y;
  b.pz = b.z;
  b.phase += dt;
  b.act = Math.max(0, b.act - dt);
  // Where you will be in a moment, so it lands ahead of you rather than where you were.
  const ahead = { x: you.x + you.vx * LEAD, y: you.y + you.vy * LEAD };
  const walking = Math.hypot(you.vx, you.vy) > 60;

  if (b.state === 'flying') {
    b.t += dt;
    const k = Math.min(1, b.t / b.T);
    const e = k * k * (3 - 2 * k);
    const to = b.perch;
    b.x = b.from.x + (to.x - b.from.x) * e;
    b.y = b.from.y + (to.y - b.from.y) * e;
    const lift = Math.min(46, 14 + Math.hypot(to.x - b.from.x, to.y - b.from.y) * 0.07);
    b.z = b.from.z + (to.z - b.from.z) * e + Math.sin(Math.PI * k) * lift;
    if (k >= 1) {
      b.state = 'perched';
      b.z = to.z;
      b.act = SETTLE;
      b.lag = rng.range(1.2, 3);
      b.restless = rng.range(18, 40);
      b.glance = rng.range(1.5, 4);
      b.faceX = you.x >= b.x ? 1 : -1;
    }
    return;
  }

  const gone = dist(b, you);
  if (gone > LOST) {
    // You went a long way in a hurry (the map, a race): it turns up from just out of view.
    const a = rng.range(0, Math.PI * 2);
    b.x = b.px = you.x + Math.cos(a) * 430;
    b.y = b.py = you.y + Math.sin(a) * 430;
    b.z = b.pz = 60;
    takeOff(b, choosePerch(perches, ahead, null, dear, rng));
    return;
  }
  const lost = Math.abs(b.x - you.x) > SIGHT.x || Math.abs(b.y - b.z * 0.5 - you.y) > SIGHT.y;
  b.apart = lost ? b.apart + dt : 0;
  b.restless -= dt;
  // On the ground it gives way if you walk right up; up on a perch it stays where it is.
  const crowded = b.perch.kind === 'ground' && gone < 60;
  // It lets you get a little way off before it follows, less so while you are still on the move.
  if (b.apart > (walking ? b.lag * 0.6 : b.lag) || crowded || b.restless <= 0) {
    takeOff(b, choosePerch(perches, ahead, b.perch, dear, rng));
    return;
  }
  // Mostly it watches you; now and then it looks the other way, with a flick of the tail.
  b.glance -= dt;
  if (b.glance <= 0) {
    const toYou = you.x >= b.x ? 1 : -1;
    b.faceX = rng.next() < 0.7 ? toYou : -toYou;
    b.act = SETTLE;
    b.glance = rng.range(2, 6);
  }
}
