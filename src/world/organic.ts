import { clamp, hash2 } from '../core/math';
import type { AreaDef, Pt, RanchMap } from './mapTypes';

/**
 * Natural edges for the ground: the map keeps its simple centrelines and shapes (collision, races
 * and pathfinding read those), and these turn them into what the weather and a lot of boots would
 * have left. Everything is hashed on world position, so it is the same every time it is drawn.
 */

/** Smooth value noise, -1..1. */
export function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed) * (1 - u) + hash2(ix + 1, iy, seed) * u;
  const b = hash2(ix, iy + 1, seed) * (1 - u) + hash2(ix + 1, iy + 1, seed) * u;
  return (a * (1 - v) + b * v) * 2 - 1;
}

/** The same Catmull-Rom curve tracePath draws, sampled about every `step` units. */
export function sampleCurve(pts: readonly Pt[], step: number, loop = false): Pt[] {
  const n = pts.length;
  const get = (i: number): Pt => (loop ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  const out: Pt[] = [];
  const segs = loop ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const [p0, p1, p2, p3] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const k = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const at = (d: 0 | 1) =>
        0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t);
      out.push([at(0), at(1)]);
    }
  }
  if (!loop) out.push(pts[n - 1]);
  return out;
}

/** One step along a road: where the middle is, which way is left, and how far each side reaches. */
export interface RoadSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  left: number;
  right: number;
  /** Distance to the nearer end that runs into another road (Infinity if neither does). */
  toJoin: number;
}

const STEP = 10;

function distTo(line: readonly Pt[], x: number, y: number): number {
  let best = Infinity;
  for (const [px, py] of line) best = Math.min(best, Math.hypot(px - x, py - y));
  return best;
}

/**
 * A road as it has worn in: wandering a little off its centreline, wider here and narrower there,
 * opening out where it meets another road and thinning away where it just stops.
 */
export function roadSamples(map: Pick<RanchMap, 'roads'>, index: number): RoadSample[] {
  const r = map.roads[index];
  const line = sampleCurve(r.points, STEP, r.loop);
  const others = map.roads.filter((o, i) => i !== index && o.kind !== 'creek').map((o) => ({ half: o.width / 2, line: sampleCurve(o.points, STEP, o.loop) }));
  /** Half the width of the road this end runs into, or 0 if it ends on its own. */
  const joins = ([x, y]: Pt): number => {
    if (r.kind === 'creek') return 1;
    const hit = others.find((o) => distTo(o.line, x, y) < o.half + STEP);
    // The gate in the north-west corner and the two entrances on Buffalo Gap Rd.
    return hit ? hit.half : y <= 0 || x >= 2185 ? 1 : 0;
  };
  const start = r.loop ? 1 : joins(line[0]);
  const end = r.loop ? 1 : joins(line[line.length - 1]);
  const total = (line.length - 1) * STEP;
  const wander = Math.min(7, r.width * 0.14);
  const seed = 300 + index * 7;
  return line.map(([x, y], i) => {
    const a = line[r.loop ? (i - 1 + line.length) % line.length : Math.max(0, i - 1)];
    const b = line[r.loop ? (i + 1) % line.length : Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const s = i * STEP;
    const fromEnd = Math.min(s, total - s);
    const off = r.loop ? 0 : wander * noise2(s / 130, 0, seed) * clamp(fromEnd / 90, 0, 1);
    let half = r.width / 2;
    let toJoin = Infinity;
    if (!r.loop)
      for (const [d, joined] of [[s, start], [total - s, end]]) {
        if (!joined) half *= 0.45 + 0.55 * clamp(d / 70, 0, 1);
        else if (r.kind !== 'creek') {
          toJoin = Math.min(toJoin, d);
          half += r.width * 0.42 * (d < joined ? d / joined : clamp(1 - (d - joined) / 48, 0, 1) ** 2);
        }
      }
    const swell = (side: number) => half * (1 + 0.2 * noise2(s / 85, side * 9, seed + 1) + 0.07 * noise2(s / 24, side * 9, seed + 2));
    return { x: x + nx * off, y: y + ny * off, nx, ny, left: swell(1), right: swell(2), toJoin };
  });
}

/** The outline of a road `grow` units beyond its worn edge, roughened by up to `rough`. */
export function ribbon(samples: readonly RoadSample[], grow: number, rough: number, seed: number): Pt[] {
  const left: Pt[] = [];
  const right: Pt[] = [];
  const edge = (q: RoadSample, dir: number, reach: number): Pt => {
    const x = q.x + q.nx * dir * reach;
    const y = q.y + q.ny * dir * reach;
    const d = rough * (0.65 * noise2(x / 26, y / 26, seed) + 0.35 * noise2(x / 9, y / 9, seed + 1));
    return [x + q.nx * dir * d, y + q.ny * dir * d];
  };
  for (const q of samples) {
    left.push(edge(q, 1, Math.max(0.5, q.left + grow)));
    right.push(edge(q, -1, Math.max(0.5, q.right + grow)));
  }
  const cap = (q: RoadSample, dir: number): Pt[] => {
    const out: Pt[] = [];
    // Along the road is the normal turned a quarter.
    const tx = q.ny * dir;
    const ty = -q.nx * dir;
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      const r = Math.max(0.5, (dir > 0 ? q.left : q.right) * (1 - i / 6) + (dir > 0 ? q.right : q.left) * (i / 6) + grow);
      const c = Math.cos(a) * r * dir;
      const s = Math.sin(a) * r;
      out.push([q.x + q.nx * c + tx * s, q.y + q.ny * c + ty * s]);
    }
    return out;
  };
  return [...left, ...cap(samples[samples.length - 1], 1), ...right.reverse(), ...cap(samples[0], -1)];
}

const rings = new WeakMap<AreaDef, Pt[]>();

/** An area's edge as evenly spaced points, corners worn round (worked out once: every fade step starts from it). */
function areaRing(a: AreaDef): Pt[] {
  let ring = rings.get(a);
  if (!ring) rings.set(a, (ring = makeRing(a)));
  return ring;
}

function makeRing(a: AreaDef): Pt[] {
  const s = a.shape;
  if (s.type === 'ellipse') {
    if (s.outline) return sampleCurve(s.outline.map(([x, y]) => [s.x + x, s.y + y] as Pt), 12, true);
    const n = Math.max(20, Math.round((Math.PI * (s.rx + s.ry)) / 12));
    return Array.from({ length: n }, (_, i): Pt => [s.x + Math.cos((i / n) * Math.PI * 2) * s.rx, s.y + Math.sin((i / n) * Math.PI * 2) * s.ry]);
  }
  const corners: Pt[] = s.type === 'poly' ? s.points : [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]];
  let ring: Pt[] = [];
  corners.forEach(([x, y], i) => {
    const [bx, by] = corners[(i + 1) % corners.length];
    const k = Math.max(1, Math.round(Math.hypot(bx - x, by - y) / 12));
    for (let j = 0; j < k; j++) ring.push([x + ((bx - x) * j) / k, y + ((by - y) * j) / k]);
  });
  // Each pass rounds the corners a little more; the straights stay put.
  const radius = s.type === 'rect' ? (s.r ?? 0) : 18;
  for (let pass = Math.round((radius / 12) ** 2 * 1.5); pass > 0; pass--) {
    const from = ring;
    ring = from.map(([x, y], i) => {
      const [ax, ay] = from[(i - 1 + from.length) % from.length];
      const [bx, by] = from[(i + 1) % from.length];
      return [x / 2 + (ax + bx) / 4, y / 2 + (ay + by) / 4];
    });
  }
  return ring;
}

/** An area's outline `grow` units out from its edge, wandering by up to `rough`. */
export function areaOutline(a: AreaDef, grow: number, rough: number, seed: number): Pt[] {
  const ring = areaRing(a);
  let area = 0;
  ring.forEach(([x, y], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    area += x * by - bx * y;
  });
  const out = area > 0 ? 1 : -1;
  return ring.map(([x, y], i) => {
    const [ax, ay] = ring[(i - 1 + ring.length) % ring.length];
    const [bx, by] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const d = grow + rough * (0.75 * noise2(x / 72, y / 72, seed) + 0.25 * noise2(x / 21, y / 21, seed + 1));
    return [x + ((by - ay) / len) * out * d, y - ((bx - ax) / len) * out * d];
  });
}

/** A small irregular pool or bed: an ellipse nobody measured. */
export function blobPoints(x: number, y: number, rx: number, ry: number, seed: number): Pt[] {
  return Array.from({ length: 9 }, (_, i): Pt => {
    const a = (i / 9) * Math.PI * 2;
    const k = 0.86 + hash2(i, seed, 47) * 0.26;
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });
}
