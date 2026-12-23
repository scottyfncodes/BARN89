import { hash2 } from '../core/math';
import type { AreaDef, Pt, RanchMap, RoadDef } from '../world/mapTypes';
import { areaOutline, noise2, ribbon, roadSamples, type RoadSample } from '../world/organic';
import { treeSolidRadius } from '../world/solids';
import type { SeasonName } from '../content/seasons';
import { grain, type Grain } from './paint';
import { C } from './palette';

type Ctx = CanvasRenderingContext2D;

/**
 * The ground through a West Texas year: spring green with bluebonnets and paintbrush, summer as
 * it's always been, autumn going gold with leaves down, winter grass dormant and straw-coloured.
 */
interface GroundPal {
  grass: string;
  light: string;
  dark: string;
  lawn: string;
  meadow: string;
  woods: string;
  blotchLight: string;
  blotchDark: string;
  /** Share of grass spots that get a flower (or a fallen leaf). */
  flowers: number;
  flowerColors: string[];
  leaves: number;
}

const SUMMER: GroundPal = {
  grass: C.grass,
  light: C.grassLight,
  dark: C.grassDark,
  lawn: C.lawn,
  meadow: C.meadow,
  woods: C.woods,
  blotchLight: 'rgba(170,214,104,0.35)',
  blotchDark: 'rgba(80,140,50,0.25)',
  flowers: 0.035,
  flowerColors: ['#fff6e0', '#ffd34d', '#f59ab5', '#b9a0f0', '#ffffff'],
  leaves: 0,
};

export const GROUND: Record<SeasonName, GroundPal> = {
  summer: SUMMER,
  spring: {
    ...SUMMER,
    grass: '#8bc353',
    light: '#b0de72',
    lawn: '#96c95c',
    meadow: '#9dd060',
    blotchLight: 'rgba(186,228,112,0.38)',
    flowers: 0.07,
    flowerColors: ['#4466c8', '#4466c8', '#5a78d6', '#e2582e', '#ffd34d', '#ffffff'],
  },
  autumn: {
    ...SUMMER,
    grass: '#a3b85a',
    light: '#c3c76f',
    dark: '#82913f',
    lawn: '#9dbf5c',
    meadow: '#b9b765',
    woods: '#6c8a3e',
    blotchLight: 'rgba(214,196,104,0.35)',
    blotchDark: 'rgba(120,130,50,0.25)',
    flowers: 0.012,
    flowerColors: ['#ffd34d', '#f2a03d', '#b9a0f0'],
    leaves: 0.05,
  },
  winter: {
    ...SUMMER,
    grass: '#b5ae78',
    light: '#ccc596',
    dark: '#958e5b',
    lawn: '#a6b475',
    meadow: '#c2b783',
    woods: '#7a8455',
    blotchLight: 'rgba(222,214,170,0.35)',
    blotchDark: 'rgba(130,120,80,0.25)',
    flowers: 0,
    leaves: 0.015,
  },
};

/** The palette drawGround is painting with right now (set at the top of each call). */
let pal = SUMMER;

export const TILE = 256;

/** Smooth Catmull-Rom curve through the points, emitted as bezier segments. */
export function tracePath(ctx: Ctx | Path2D, pts: readonly Pt[], loop = false): void {
  const n = pts.length;
  const get = (i: number): Pt => (loop ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  ctx.moveTo(pts[0][0], pts[0][1]);
  const segs = loop ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
  if (loop) ctx.closePath();
}

/** A closed outline through the points, softened between them. */
export function traceOutline(ctx: Ctx | Path2D, pts: readonly Pt[]): void {
  const n = pts.length;
  const mid = (i: number): Pt => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  ctx.moveTo(...mid(0));
  for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(pts[i % n][0], pts[i % n][1], ...mid(i));
  ctx.closePath();
}

function outlinePath(pts: readonly Pt[]): Path2D {
  const p = new Path2D();
  traceOutline(p, pts);
  return p;
}

function roadBounds(r: RoadDef) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of r.points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const pad = r.width + 60;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

function areaBounds(a: AreaDef) {
  const s = a.shape;
  const pad = 24 + EDGE[a.kind].feather + EDGE[a.kind].rough;
  if (s.type === 'poly') {
    const xs = s.points.map((p) => p[0]);
    const ys = s.points.map((p) => p[1]);
    return { minX: Math.min(...xs) - pad, minY: Math.min(...ys) - pad, maxX: Math.max(...xs) + pad, maxY: Math.max(...ys) + pad };
  }
  if (s.type === 'rect') return { minX: s.x - pad, minY: s.y - pad, maxX: s.x + s.w + pad, maxY: s.y + s.h + pad };
  return { minX: s.x - s.rx - pad, minY: s.y - s.ry - pad, maxX: s.x + s.rx + pad, maxY: s.y + s.ry + pad };
}

/** How each kind of ground gives way to the grass: how far it fades, and how much its edge wanders. */
const EDGE: Record<AreaDef['kind'], { feather: number; rough: number }> = {
  woods: { feather: 54, rough: 46 },
  meadow: { feather: 46, rough: 40 },
  clay: { feather: 36, rough: 32 },
  lawn: { feather: 12, rough: 7 },
  dirt: { feather: 9, rough: 5 },
  sand: { feather: 7, rough: 4 },
  garden: { feather: 6, rough: 3 },
  water: { feather: 10, rough: 4 },
  asphalt: { feather: 0, rough: 0 },
};

/** The mulch bed and the patio were laid out by hand, so their edges stay close to true. */
function edgeOf(a: AreaDef): { feather: number; rough: number } {
  if (a.kind === 'clay' && a.shape.type === 'poly') return { feather: 7, rough: 5 };
  return EDGE[a.kind];
}

const areaFill = (k: AreaDef['kind']): string => (k === 'lawn' ? pal.lawn : k === 'meadow' ? pal.meadow : k === 'woods' ? pal.woods : AREA_FILL[k]);

const AREA_FILL: Record<AreaDef['kind'], string> = {
  sand: C.sand,
  dirt: C.dirt,
  garden: '#8a5f3a',
  lawn: C.lawn,
  meadow: C.meadow,
  water: C.water,
  woods: C.woods,
  clay: '#c8703f',
  asphalt: '#66666b',
};

/**
 * Bakes the static ground layer (grass, paths, arena sand, pond, shadows) into cached tiles.
 * Each tile only draws features that overlap it, and procedural detail is hashed on world
 * coordinates so tiles join seamlessly.
 */
export class TerrainTiles {
  private cache = new Map<string, HTMLCanvasElement>();
  private order: string[] = [];
  private scale = 1;
  season: SeasonName = 'summer';
  private readonly roadBox: ReturnType<typeof roadBounds>[];
  private readonly areaBox: ReturnType<typeof areaBounds>[];
  private readonly shapes: GroundShapes;

  constructor(
    private readonly map: RanchMap,
    public maxTiles = 48,
  ) {
    this.roadBox = map.roads.map(roadBounds);
    this.areaBox = map.areas.map(areaBounds);
    this.shapes = groundShapes(map);
  }

  setScale(s: number): void {
    const q = Math.round(s * 4) / 4;
    if (q !== this.scale) {
      this.scale = q;
      this.cache.clear();
      this.order = [];
    }
  }

  /** Repaint for the time of year. */
  setSeason(s: SeasonName): void {
    if (s === this.season) return;
    this.season = s;
    for (const c of this.cache.values()) {
      c.width = 1;
      c.height = 1;
    }
    this.cache.clear();
    this.order = [];
  }

  get tileScale(): number {
    return this.scale;
  }

  has(tx: number, ty: number): boolean {
    return this.cache.has(`${tx},${ty}`);
  }

  get(tx: number, ty: number): HTMLCanvasElement {
    const key = `${tx},${ty}`;
    let c = this.cache.get(key);
    if (c) return c;
    c = this.render(tx, ty);
    this.cache.set(key, c);
    this.order.push(key);
    while (this.order.length > this.maxTiles) {
      const old = this.order.shift()!;
      const canvas = this.cache.get(old);
      if (canvas) {
        // Release backing store promptly on iOS.
        canvas.width = 1;
        canvas.height = 1;
      }
      this.cache.delete(old);
    }
    return c;
  }

  private render(tx: number, ty: number): HTMLCanvasElement {
    const px = Math.ceil(TILE * this.scale);
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(this.scale, 0, 0, this.scale, -tx * TILE * this.scale, -ty * TILE * this.scale);
    drawGround(ctx, this.map, tx * TILE, ty * TILE, TILE, this.roadBox, this.areaBox, this.shapes, this.season);
    return c;
  }
}

const hit = (b: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number, s: number) =>
  b.maxX >= x && b.minX <= x + s && b.maxY >= y && b.minY <= y + s;

/** How solid each step of an area's edge is, outermost first: a wide edge takes more, finer steps. */
const fadeOf = (feather: number): number[] => (feather > 20 ? [0.08, 0.1, 0.12, 0.15, 0.18, 0.22, 0.28, 0.36, 0.5, 1] : [0.22, 0.34, 0.55, 1]);

interface RoadShape {
  samples: RoadSample[];
  /** From the widest and faintest in: scuffed grass, worn verge, shoulder, surface, crown. */
  layers: Path2D[];
  tracks: Path2D | null;
}

interface GroundShapes {
  roads: RoadShape[];
  /** Each area from its faintest outer edge in to solid ground. */
  areas: Path2D[][];
}

/** Every outline on the ground, worked out once for the map and shared by all its tiles. */
function groundShapes(map: RanchMap): GroundShapes {
  return {
    roads: map.roads.map((r, i) => {
      const samples = roadSamples(map, i);
      const seed = 900 + i * 10;
      const slim = r.kind === 'footpath' ? 0.62 : 1;
      const layer = (grow: number, rough: number, k: number) => outlinePath(ribbon(samples, grow, rough, seed + k));
      const layers =
        r.kind === 'creek'
          ? [layer(15, 12, 0), layer(6, 6, 2), layer(0, 4, 4), layer(-r.width * 0.16, 5, 6)]
          : [layer(15 * slim, 13 * slim, 0), layer(7 * slim, 7 * slim, 2), layer(2.5 * slim, 3.5 * slim, 4), layer(-1, 3 * slim, 4), outlinePath(ribbon(crown(samples, r), 0, 5 * slim, seed + 6))];
      return { samples, layers, tracks: r.kind === 'creek' ? trickle(samples) : r.kind === 'footpath' ? null : wheelTracks(samples, r) };
    }),
    areas: map.areas.map((a, i) => {
      if (a.kind === 'asphalt') return [];
      const { feather, rough } = edgeOf(a);
      const seed = 1200 + i * 10;
      return fadeOf(feather).map((_, j, all) => outlinePath(areaOutline(a, feather * (1 - (1.4 * j) / (all.length - 1)), rough, seed)));
    }),
  };
}

/** The paler middle of the road, closing up before a junction so two never lie over each other. */
function crown(samples: RoadSample[], r: RoadDef): RoadSample[] {
  return samples.map((q) => {
    const k = 0.55 * Math.max(0, Math.min(1, (q.toJoin - r.width * 0.5) / 60));
    return { ...q, left: q.left * k, right: q.right * k };
  });
}

/** Two worn wheel tracks, wavering, that let go before a junction. */
function wheelTracks(samples: RoadSample[], r: RoadDef): Path2D {
  const p = new Path2D();
  for (const side of [-1, 1]) {
    let run: RoadSample[] = [];
    const flush = () => {
      if (run.length > 3) traceOutline(p, ribbon(run, 0, 1.6, 77 + side));
      run = [];
    };
    samples.forEach((q, i) => {
      // Here and there the track is faint enough to lose.
      if (q.toJoin < r.width * 0.95 || noise2(i / 14, side * 5, 78) < -0.55) return flush();
      const off = side * r.width * 0.235 + 2 * noise2(i / 11, side, 79);
      const w = r.width * 0.075 * (1 + 0.35 * noise2(i / 7, side * 3, 80));
      run.push({ ...q, x: q.x + q.nx * off, y: q.y + q.ny * off, left: w, right: w });
    });
    flush();
  }
  return p;
}

/** The water down the middle of the creek bed, finding its own way between the banks. */
function trickle(samples: RoadSample[]): Path2D {
  const line = samples.map((q, i): RoadSample => {
    const off = 5 * noise2(i / 6, 3, 91);
    const w = 2.6 + 1.3 * noise2(i / 4, 7, 92);
    return { ...q, x: q.x + q.nx * off, y: q.y + q.ny * off, left: w, right: w };
  });
  return outlinePath(ribbon(line, 0, 0.8, 93));
}

export function drawGround(
  ctx: Ctx,
  map: RanchMap,
  x0: number,
  y0: number,
  size: number,
  roadBox = map.roads.map(roadBounds),
  areaBox = map.areas.map(areaBounds),
  shapes = groundShapes(map),
  season: SeasonName = 'summer',
): void {
  pal = GROUND[season];
  ctx.fillStyle = pal.grass;
  ctx.fillRect(x0, y0, size, size);

  // Low-frequency colour blotches give the grass some life.
  const B = 160;
  for (let gy = Math.floor((y0 - B) / B); gy <= Math.floor((y0 + size + B) / B); gy++) {
    for (let gx = Math.floor((x0 - B) / B); gx <= Math.floor((x0 + size + B) / B); gx++) {
      const h = hash2(gx, gy, 1);
      const cx = gx * B + hash2(gx, gy, 2) * B;
      const cy = gy * B + hash2(gx, gy, 3) * B;
      const r = 90 + h * 110;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const col = h > 0.5 ? pal.blotchLight : pal.blotchDark;
      g.addColorStop(0, col);
      // Fade to the same colour, not to black: canvas gradients blend through whatever is named here.
      g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }

  // Grass of other kinds (woods floor, lawns, meadow); bare ground goes on after the nap.
  map.areas.forEach((a, i) => {
    if ((a.kind === 'woods' || a.kind === 'lawn' || a.kind === 'meadow') && hit(areaBox[i], x0, y0, size)) drawArea(ctx, a, shapes.areas[i], x0, y0, size);
  });

  // The nap of the grass over all of it, areas and all.
  stampGrain(ctx, 'grass', season === 'winter' ? '#f3edcf' : season === 'autumn' ? '#f4eaa6' : '#ecf6a8', season === 'winter' ? '#6e6640' : season === 'autumn' ? '#6b7030' : '#33672c', 0.9, x0, y0, size);
  map.areas.forEach((a, i) => {
    if ((a.kind === 'sand' || a.kind === 'dirt' || a.kind === 'clay' || a.kind === 'garden') && hit(areaBox[i], x0, y0, size)) drawArea(ctx, a, shapes.areas[i], x0, y0, size);
  });

  // The creek bed, then the pool over it (it runs into and out of the fishing hole), then roads and paths.
  const roads = map.roads.map((r, i) => ({ r, s: shapes.roads[i], on: hit(roadBox[i], x0, y0, size) })).filter((q) => q.on);
  for (const { r, s } of roads) if (r.kind === 'creek') drawCreek(ctx, s, x0, y0, size);
  map.areas.forEach((a, i) => {
    if (a.kind === 'water' && hit(areaBox[i], x0, y0, size)) drawPond(ctx, a, shapes.areas[i], season);
  });
  drawRoads(ctx, roads.filter((q) => q.r.kind !== 'creek'), x0, y0, size);
  for (const a of map.areas) if (a.kind === 'asphalt') drawHighway(ctx, a, x0, y0, size);

  drawGrass(ctx, map, roads.map((q) => q.s), x0, y0, size);

  // Where things meet the ground it stays dark whatever the sun is doing (the sun's own shadows are laid on live).
  for (const t of map.trees) {
    if (t.x + t.r < x0 || t.x - t.r > x0 + size || t.y + t.r < y0 || t.y - t.r > y0 + size) continue;
    pool(ctx, t.x, t.y, t.r * 0.95, t.r * 0.42, 0.2);
    pool(ctx, t.x, t.y + 1, treeSolidRadius(t) * 1.7, treeSolidRadius(t) * 0.75, 0.34);
    // Grass the mower can't reach, round the foot of the trunk.
    if (t.variant === 'bush' || !isGrassy(map, t.x, t.y + 6)) continue;
    const n = Math.round(t.r / 7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash2(i, t.seed, 44);
      const d = treeSolidRadius(t) * (0.9 + hash2(i, t.seed, 45) * 0.5);
      tuft(ctx, t.x + Math.cos(a) * d, t.y + 3 + Math.sin(a) * d * 0.45, 0.8 + hash2(i, t.seed, 46) * 0.6, 5, i % 3 ? pal.dark : pal.light);
    }
  }
  for (const b of map.buildings) {
    if (b.x + b.w + 40 < x0 || b.x - 40 > x0 + size || b.y + b.h + 40 < y0 || b.y - b.wall > y0 + size) continue;
    for (const [reach, a] of [[14, 0.07], [9, 0.09], [5, 0.13], [2.5, 0.2]] as const) {
      ctx.fillStyle = `rgba(34,28,44,${a})`;
      ctx.beginPath();
      ctx.roundRect(b.x - reach, b.y, b.w + reach * 2, b.h + reach * 0.9, reach);
      ctx.fill();
    }
  }
}

/** A soft pool of shade on the ground. */
function pool(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(34,30,44,${a})`);
  g.addColorStop(0.55, `rgba(34,30,44,${a * 0.55})`);
  g.addColorStop(1, 'rgba(34,30,44,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

/** Lay a tile of brush marks over whatever is under it, lined up with the world so tiles join. */
function stampGrain(ctx: Ctx, kind: Grain, light: string, dark: string, alpha: number, x0: number, y0: number, size: number, over?: Path2D): void {
  const { c, size: S } = grain(kind, light, dark, 1.5);
  ctx.save();
  if (over) ctx.clip(over);
  ctx.globalAlpha = alpha;
  for (let gy = Math.floor(y0 / S); gy * S < y0 + size; gy++) for (let gx = Math.floor(x0 / S); gx * S < x0 + size; gx++) ctx.drawImage(c, gx * S, gy * S, S, S);
  ctx.restore();
}

/** One clump: a few blades fanned from a root, `n` of them, `k` times the usual height. */
function tuft(ctx: Ctx, x: number, y: number, k: number, n: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const lean = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    const h = k * (7 - Math.abs(lean) * 2.4);
    ctx.moveTo(x + lean * 3, y);
    ctx.quadraticCurveTo(x + lean * 3.4, y - h * 0.6, x + lean * 5.4 * k, y - h);
  }
  ctx.stroke();
}

/** Grass in drifts rather than an even sprinkle, wildflowers among it, and tufts leaning in over the path edges. */
function drawGrass(ctx: Ctx, map: RanchMap, roads: RoadShape[], x0: number, y0: number, size: number): void {
  const near = roads.flatMap((r) => r.samples.filter((q) => q.x > x0 - 90 && q.x < x0 + size + 90 && q.y > y0 - 90 && q.y < y0 + size + 90));
  const G = 26;
  for (let gy = Math.floor(y0 / G) - 1; gy <= Math.floor((y0 + size) / G) + 1; gy++) {
    for (let gx = Math.floor(x0 / G) - 1; gx <= Math.floor((x0 + size) / G) + 1; gx++) {
      const h = hash2(gx, gy, 9);
      const x = gx * G + hash2(gx, gy, 10) * G;
      const y = gy * G + hash2(gx, gy, 11) * G;
      const thick = noise2(x / 95, y / 95, 14);
      const leaf = h > 1 - pal.leaves;
      const flower = !leaf && h > 1 - pal.leaves - pal.flowers * (1 + thick);
      if (!leaf && !flower && h < 0.74 - thick * 0.42) continue;
      if (!isGrassy(map, x, y) || near.some((q) => Math.hypot(q.x - x, q.y - y) < Math.max(q.left, q.right) + 6)) continue;
      if (leaf) {
        // A fallen leaf.
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(hash2(gx, gy, 13) * 6.3);
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.4, 1.7, 0, 0, Math.PI * 2);
        ctx.fillStyle = ['#d9862e', '#b94a2a', '#e3a23a', '#9a6a32'][Math.floor(hash2(gx, gy, 12) * 4)];
        ctx.fill();
        ctx.restore();
      } else if (flower) {
        const colors = pal.flowerColors;
        const col = colors[Math.floor(hash2(gx, gy, 12) * colors.length)];
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 1.7, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = '#e8a23a';
        ctx.fill();
      } else {
        const v = hash2(gx, gy, 15);
        tuft(ctx, x, y, 0.75 + v * 0.3 + Math.max(0, thick) * 0.5, thick > 0.25 && v > 0.4 ? 5 : 3, v > 0.55 ? pal.dark : pal.light);
      }
    }
  }
  // The verge: grass grown in over the edge of a path, thick in places and trodden bare in others.
  for (const { samples } of roads) {
    samples.forEach((q, i) => {
      if (q.x < x0 - 50 || q.x > x0 + size + 50 || q.y < y0 - 50 || q.y > y0 + size + 50) return;
      for (const side of [-1, 1]) {
        const seed = Math.round(samples[0].x) + side;
        if (hash2(i, seed, 16) > 0.42 + noise2(i / 9, side * 4, seed) * 0.5) continue;
        const out = (side > 0 ? q.left : q.right) + 1 + hash2(i, seed, 17) * 7;
        const x = q.x + q.nx * side * out + (hash2(i, seed, 18) - 0.5) * 8;
        const y = q.y + q.ny * side * out;
        if (!isGrassy(map, x, y) || near.some((o) => Math.hypot(o.x - x, o.y - y) < Math.min(o.left, o.right) - 1)) continue;
        const v = hash2(i, seed, 19);
        tuft(ctx, x, y + 2, 0.7 + v * 0.45, v > 0.6 ? 5 : 3, v > 0.35 ? pal.dark : pal.light);
      }
    });
  }
}

/** A spot for long grass to stand: rough grass, clear of paths, mown lawn, buildings and anything set down there. */
export function openGrass(map: RanchMap, x: number, y: number): boolean {
  if (!isGrassy(map, x, y)) return false;
  for (const a of map.areas) {
    if (a.kind !== 'lawn') continue;
    const b = areaBounds(a);
    if (x > b.minX && x < b.maxX && y > b.minY && y < b.maxY) return false;
  }
  for (const r of map.roads) {
    for (let i = 0; i < r.points.length - 1 + (r.loop ? 1 : 0); i++) {
      const [ax, ay] = r.points[i];
      const [bx, by] = r.points[(i + 1) % r.points.length];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      // The drawn road curves between its points, so leave it some room.
      if (Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y) < r.width / 2 + 30) return false;
    }
  }
  return !map.props.some((p) => Math.abs(p.x - x) < (p.w ?? 40) * 0.6 + 24 && Math.abs(p.y - y) < 40) && !map.buildings.some((b) => x > b.x - 24 && x < b.x + b.w + 24 && y > b.y - b.wall && y < b.y + b.h + 30) && !map.pens.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 24);
}

function isGrassy(map: RanchMap, x: number, y: number): boolean {
  for (const a of map.areas) {
    if (a.kind === 'lawn' || a.kind === 'meadow' || a.kind === 'woods') continue;
    const s = a.shape;
    if (s.type === 'poly') {
      if (pointInPoly(x, y, s.points)) return false;
    } else if (s.type === 'rect') {
      if (x > s.x - 4 && x < s.x + s.w + 4 && y > s.y - 4 && y < s.y + s.h + 4) return false;
    } else {
      // Grass creeps in over the edge of the bare red dirt.
      const over = a.kind === 'clay' ? -s.ry * 0.24 : 6;
      const dx = (x - s.x) / (s.rx + over);
      const dy = (y - s.y) / (s.ry + over);
      if (dx * dx + dy * dy < 1) return false;
      // Nor on the sand of the fishing hole's landing.
      if (a.kind === 'water' && Math.abs(x - s.x - 6) < 84 && y < s.y && y > s.y - s.ry - 50) return false;
    }
  }
  for (const b of map.buildings) {
    if (x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - b.wall && y < b.y + b.h + 6) return false;
  }
  return true;
}

function pointInPoly(x: number, y: number, pts: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A red-dirt creek bed: cut banks, a pale sandy bed, smooth rocks, a trickle finding its way down. */
function drawCreek(ctx: Ctx, s: RoadShape, x0: number, y0: number, size: number): void {
  ['rgba(140,84,50,0.3)', 'rgba(110,62,36,0.6)', '#b4643a', '#d29468'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fill(s.layers[i]);
  });
  s.samples.forEach((q, i) => {
    if (q.x < x0 - 40 || q.x > x0 + size + 40 || q.y < y0 - 40 || q.y > y0 + size + 40) return;
    // Rocks gather in bars, with bare sand between them.
    const bar = noise2(i / 5, 2, 95);
    for (let k = 0; k < 3; k++) {
      const h = hash2(i, k, 96);
      if (h > 0.45 + bar * 0.5) continue;
      const side = hash2(i, k, 97) * 2 - 1;
      const across = Math.sign(side || 1) * (6 + Math.abs(side) * 9);
      const x = q.x + q.nx * across + (hash2(i, k, 98) - 0.5) * 9;
      const y = q.y + q.ny * across + (hash2(i, k, 99) - 0.5) * 9;
      const r = 1.6 + hash2(i, k, 100) * 2.8;
      ctx.beginPath();
      ctx.ellipse(x, y + 0.8, r + 0.5, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(90,48,28,0.4)';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fillStyle = h > 0.25 ? '#e6d8c2' : '#a89c90';
      ctx.fill();
    }
  });
  if (s.tracks) {
    ctx.fillStyle = C.water;
    ctx.fill(s.tracks);
    ctx.strokeStyle = 'rgba(63,120,150,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke(s.tracks);
  }
}

const SURFACE = {
  footpath: { edge: '#c9ab74', base: C.footpath, crown: 'rgba(255,240,206,0.22)' },
  dirt: { edge: '#b48f5c', base: '#d3b07a', crown: 'rgba(255,232,190,0.16)' },
  gravel: { edge: '#c2a26a', base: '#dabf8c', crown: 'rgba(255,244,214,0.2)' },
} as const;

/**
 * Roads and paths together, a layer at a time (all the worn verges, then all the shoulders, then all the
 * surfaces), so where they meet they run into each other instead of lying one on top of the next.
 */
function drawRoads(ctx: Ctx, roads: { r: RoadDef; s: RoadShape }[], x0: number, y0: number, size: number): void {
  const kinds = ['footpath', 'dirt', 'gravel'] as const;
  const each = (draw: (s: RoadShape, look: (typeof SURFACE)[(typeof kinds)[number]], r: RoadDef) => void) => {
    for (const k of kinds) for (const { r, s } of roads) if (r.kind === k) draw(s, SURFACE[k], r);
  };
  const fill = (path: Path2D, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(path);
  };
  each((s) => fill(s.layers[0], 'rgba(196,164,106,0.2)'));
  each((s) => fill(s.layers[1], 'rgba(190,154,96,0.34)'));
  each((s, look) => fill(s.layers[2], look.edge));
  each((s, look) => fill(s.layers[3], look.base));
  each((s, look) => fill(s.layers[4], look.crown));
  each((s) => s.tracks && fill(s.tracks, 'rgba(150,108,62,0.36)'));
  // A path sits a little below the grass: shade along its sunward bank, light catching the far one.
  each((s) => {
    ctx.save();
    ctx.clip(s.layers[3]);
    ctx.translate(1.6, 2.6);
    ctx.strokeStyle = 'rgba(96,62,36,0.3)';
    ctx.lineWidth = 6;
    ctx.stroke(s.layers[3]);
    ctx.translate(-4.4, -5.4);
    ctx.strokeStyle = 'rgba(255,246,214,0.28)';
    ctx.lineWidth = 3;
    ctx.stroke(s.layers[3]);
    ctx.restore();
  });
  each((s) => stampGrain(ctx, 'earth', '#fff6dc', '#8a6238', 0.9, x0, y0, size, s.layers[2]));
  // Loose stones, a few at a time, and on the drives a little grass down the middle.
  each((s, _look, r) => {
    const seed = Math.round(r.points[0][0] + r.points[0][1]);
    s.samples.forEach((q, i) => {
      if (q.x < x0 - 60 || q.x > x0 + size + 60 || q.y < y0 - 60 || q.y > y0 + size + 60) return;
      const n = r.kind === 'footpath' ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const h = hash2(i, k, seed + 1);
        if (h > 0.5) continue;
        const across = (hash2(i, k, seed + 2) * 2 - 1) * Math.min(q.left, q.right) * 0.92;
        const x = q.x + q.nx * across + (hash2(i, k, seed + 3) - 0.5) * 10;
        const y = q.y + q.ny * across + (hash2(i, k, seed + 4) - 0.5) * 10;
        ctx.beginPath();
        ctx.ellipse(x, y, 1 + h * 2, 0.8 + h * 1.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = h > 0.27 ? 'rgba(255,248,226,0.75)' : 'rgba(142,108,64,0.45)';
        ctx.fill();
      }
      if (r.kind !== 'footpath' && q.toJoin > r.width * 1.2 && hash2(i, 5, seed) < 0.12 + noise2(i / 10, 1, seed) * 0.5) {
        const across = (hash2(i, 6, seed) - 0.5) * r.width * 0.16;
        tuft(ctx, q.x + q.nx * across, q.y + q.ny * across + 2, 0.55 + hash2(i, 7, seed) * 0.25, 3, hash2(i, 8, seed) > 0.5 ? pal.dark : pal.light);
      }
    });
  });
}

/** Where the fishing hole's reeds stand, as angles round the bank: thick in the corners, open at the landing. */
const REED_BEDS: { at: number; spread: number; n: number }[] = [
  { at: 2.5, spread: 0.34, n: 15 },
  { at: 1.05, spread: 0.3, n: 13 },
  { at: -0.62, spread: 0.2, n: 8 },
  { at: 3.35, spread: 0.16, n: 6 },
  { at: 0.3, spread: 0.12, n: 4 },
];

/** The fishing hole: a landing where the trail comes down, muddy banks, shallows shelving to deep water, reeds in the corners. */
function drawPond(ctx: Ctx, a: AreaDef, edge: Path2D[], season: SeasonName): void {
  const s = a.shape;
  if (s.type !== 'ellipse') return;
  /** The bank at an angle, `out` units past the waterline. */
  const ring = areaOutline(a, 0, 0, 0);
  const bank = (ang: number, out: number): Pt => {
    let best = ring[0];
    let score = Infinity;
    for (const p of ring) {
      const d = Math.abs(Math.atan2(Math.sin(Math.atan2((p[1] - s.y) / s.ry, (p[0] - s.x) / s.rx) - ang), Math.cos(Math.atan2((p[1] - s.y) / s.ry, (p[0] - s.x) / s.rx) - ang)));
      if (d < score) {
        score = d;
        best = p;
      }
    }
    const len = Math.hypot(best[0] - s.x, best[1] - s.y) || 1;
    return [best[0] + ((best[0] - s.x) / len) * out, best[1] + ((best[1] - s.y) / len) * out];
  };
  ctx.save();
  // The landing: pale trodden sand sloping in from the trail.
  const landing: Pt[] = [[-74, -70], [-50, -98], [-18, -110], [8, -132], [30, -112], [62, -100], [88, -72], [50, -56], [4, -52], [-40, -58]];
  for (const [k, col] of [[1.16, 'rgba(196,164,106,0.3)'], [1.07, 'rgba(190,154,96,0.45)'], [1, C.footpath]] as const) {
    ctx.beginPath();
    traceOutline(ctx, landing.map(([x, y]): Pt => [s.x + 4 + (x - 4) * k, s.y - 84 + (y + 84) * k]));
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(150,126,76,0.4)';
  ctx.fill(edge[0]);
  ctx.fillStyle = '#94784c';
  ctx.fill(edge[1]);
  // The water, shallow at the edge and deepening toward the middle.
  const water = new Path2D();
  traceOutline(water, ring);
  ctx.fillStyle = '#93c9cd';
  ctx.fill(water);
  ctx.clip(water);
  ctx.fillStyle = 'rgba(38,122,164,0.075)';
  for (let d = 3; d <= 56; d += 2) ctx.fill(outlinePath(areaOutline(a, -d, d * 0.28, 1700)));
  // Open sky lying on the near water, the trees' dark on the far side.
  const sky = ctx.createLinearGradient(s.x - s.rx * 0.5, s.y - s.ry, s.x + s.rx * 0.4, s.y + s.ry);
  sky.addColorStop(0, 'rgba(24,72,84,0.4)');
  sky.addColorStop(0.42, 'rgba(24,72,84,0)');
  sky.addColorStop(0.6, 'rgba(214,240,246,0)');
  sky.addColorStop(1, 'rgba(214,240,246,0.42)');
  ctx.fillStyle = sky;
  ctx.fillRect(s.x - s.rx * 1.3, s.y - s.ry * 1.3, s.rx * 2.6, s.ry * 2.6);
  // A few quiet ripples where the light catches.
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const wx = s.x + (hash2(i, 1, 77) - 0.5) * s.rx * 1.2;
    const wy = s.y + (hash2(i, 2, 77) - 0.5) * s.ry * 0.9;
    const w = 6 + hash2(i, 3, 77) * 12;
    ctx.beginPath();
    ctx.moveTo(wx - w, wy);
    ctx.quadraticCurveTo(wx, wy - 2.5, wx + w, wy);
    ctx.strokeStyle = `rgba(240,250,252,${0.28 + hash2(i, 4, 77) * 0.3})`;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
  // Lily pads in two drifts, in the still water out of the current.
  const cold = season === 'winter';
  for (let i = 0; i < 9; i++) {
    const [cx, cy, sx, sy] = i < 5 ? [-88, 30, 34, 20] : [84, 34, 26, 16];
    const lx = s.x + cx + (hash2(i, 5, 31) * 2 - 1) * sx;
    const ly = s.y + cy + (hash2(i, 6, 31) * 2 - 1) * sy;
    const r = 4.5 + hash2(i, 7, 31) * 4;
    const turn = hash2(i, 8, 31) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.ellipse(lx, ly, r, r * 0.72, 0, turn, turn + Math.PI * 1.75);
    ctx.closePath();
    ctx.fillStyle = cold ? '#86924f' : '#5f9e3f';
    ctx.fill();
    if (!cold && i % 3 === 0) {
      ctx.beginPath();
      ctx.arc(lx + 1.5, ly - 1.5, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffb7d0';
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.save();
  // A few stones settled into the bank, where the creek drops them.
  for (const [ang, r] of [[-2.32, 7], [-2.2, 4.5], [-2.45, 3.5], [-0.12, 6], [0.04, 4], [1.72, 5.5], [1.83, 3.5]] as const) {
    const [x, y] = bank(ang, 5);
    ctx.beginPath();
    ctx.ellipse(x + 1, y + 2, r + 1, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(60,46,24,0.3)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.66, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#b3a996';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.22, r * 0.5, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
  }
  // Reeds and cattails, back row first.
  const reeds = REED_BEDS.flatMap((bed, b) =>
    Array.from({ length: bed.n }, (_, i) => {
      const [x, y] = bank(bed.at + (hash2(i, b, 33) * 2 - 1) * bed.spread, -4 + hash2(i, b, 34) * 13);
      return { x, y, h: 11 + hash2(i, b, 35) * 13, lean: (hash2(i, b, 36) - 0.5) * 7, tail: hash2(i, b, 37) > 0.62, v: hash2(i, b, 38) };
    }),
  ).sort((p, q) => p.y - q.y);
  ctx.lineCap = 'round';
  for (const q of reeds) {
    ctx.strokeStyle = cold ? (q.v > 0.5 ? '#a8925a' : '#8a7c48') : q.v > 0.5 ? '#6c9a40' : '#4f7d32';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.quadraticCurveTo(q.x, q.y - q.h * 0.6, q.x + q.lean, q.y - q.h);
    ctx.moveTo(q.x + 2, q.y);
    ctx.quadraticCurveTo(q.x + 3, q.y - q.h * 0.4, q.x + 5 + q.lean * 0.4, q.y - q.h * 0.66);
    ctx.stroke();
    if (q.tail) {
      ctx.strokeStyle = '#7a4e2c';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(q.x + q.lean * 0.94, q.y - q.h + 1);
      ctx.lineTo(q.x + q.lean, q.y - q.h - 4.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Buffalo Gap Rd: dusty shoulders, white edge lines, dashed yellow centre line. */
function drawHighway(ctx: Ctx, a: AreaDef, x0: number, y0: number, size: number): void {
  const s = a.shape;
  if (s.type !== 'rect' || s.x - 30 > x0 + size || s.x + s.w + 30 < x0) return;
  // Gravel thrown up along both sides, over the edge of the grass.
  for (const [reach, col] of [[22, 'rgba(206,186,140,0.35)'], [11, 'rgba(216,200,160,0.8)']] as const) {
    ctx.beginPath();
    for (let y = y0 - 16; y <= y0 + size + 16; y += 8) ctx.lineTo(s.x - reach - 7 * noise2(y / 34, 1, 74 + reach), y);
    for (let y = y0 + size + 16; y >= y0 - 16; y -= 8) ctx.lineTo(s.x + s.w + reach + 7 * noise2(y / 34, 2, 74 + reach), y);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.fillStyle = areaFill('asphalt');
  ctx.fillRect(s.x, y0, s.w, size);
  ctx.fillStyle = '#d8cfae';
  ctx.fillRect(s.x, y0, 10, size);
  ctx.fillRect(s.x + s.w - 10, y0, 10, size);
  ctx.fillStyle = '#f4f1e8';
  ctx.fillRect(s.x + 14, y0, 3, size);
  ctx.fillRect(s.x + s.w - 17, y0, 3, size);
  ctx.fillStyle = '#f2c53d';
  const cx = s.x + s.w / 2;
  for (let y = Math.floor(y0 / 60) * 60; y < y0 + size; y += 60) ctx.fillRect(cx - 2, y, 4, 32);
  for (let gy = Math.floor(y0 / 12); gy < Math.ceil((y0 + size) / 12); gy++) {
    for (let gx = Math.floor(s.x / 12); gx < Math.ceil((s.x + s.w) / 12); gx++) {
      const h = hash2(gx, gy, 71);
      if (h < 0.75) continue;
      ctx.fillStyle = h > 0.9 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(gx * 12 + hash2(gx, gy, 72) * 12, gy * 12 + hash2(gx, gy, 73) * 12, 2, 2);
    }
  }
}

function drawArea(ctx: Ctx, a: AreaDef, edge: Path2D[], x0: number, y0: number, size: number): void {
  const s = a.shape;
  ctx.save();
  // Outer edges first, each fainter than the ground it surrounds, so the change comes on gradually.
  ctx.fillStyle = areaFill(a.kind);
  fadeOf(edgeOf(a).feather).forEach((alpha, i) => {
    ctx.globalAlpha = alpha;
    ctx.fill(edge[i]);
  });
  ctx.globalAlpha = 1;
  ctx.clip(edge[Math.ceil(edge.length / 2)]);

  if (a.kind === 'sand') stampGrain(ctx, 'sand', '#fffbe8', '#a9834a', 0.9, x0, y0, size);
  else if (a.kind === 'dirt') stampGrain(ctx, 'earth', '#fbe6b8', '#7d5530', 0.85, x0, y0, size);
  else if (a.kind === 'clay') stampGrain(ctx, 'earth', '#f4b487', '#7c3517', 0.9, x0, y0, size);
  if (a.kind === 'sand' && s.type === 'rect' && s.w > 300) {
    // Raked arena: soft border, rake arcs, hoof... well, paw prints.
    ctx.strokeStyle = 'rgba(207,174,111,0.45)';
    for (const w of [26, 12]) {
      ctx.lineWidth = w;
      ctx.stroke(edge[edge.length - 1]);
    }
    ctx.strokeStyle = 'rgba(255,248,225,0.6)';
    ctx.lineWidth = 1.6;
    for (let y = s.y + 40; y < s.y + s.h; y += 34) {
      if (y < y0 - 40 || y > y0 + size + 40) continue;
      ctx.beginPath();
      for (let x = s.x; x <= s.x + s.w; x += 20) {
        const yy = y + Math.sin(x * 0.02 + y * 0.1) * 6;
        if (x === s.x) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // A meandering line of tiger paw prints.
    ctx.fillStyle = 'rgba(176,140,80,0.5)';
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const px = s.x + 80 + t * (s.w - 160) + Math.sin(t * 9) * 60;
      const py = s.y + s.h - 60 - t * (s.h - 120);
      const side = i % 2 ? 7 : -7;
      paw(ctx, px + side, py);
    }
    // Sand texture speckles.
    for (let gy = Math.floor(y0 / 14); gy < Math.ceil((y0 + size) / 14); gy++) {
      for (let gx = Math.floor(x0 / 14); gx < Math.ceil((x0 + size) / 14); gx++) {
        const h = hash2(gx, gy, 21);
        if (h < 0.6) continue;
        ctx.fillStyle = h > 0.85 ? 'rgba(160,120,60,0.35)' : 'rgba(255,250,230,0.6)';
        ctx.fillRect(gx * 14 + hash2(gx, gy, 22) * 14, gy * 14 + hash2(gx, gy, 23) * 14, 1.6, 1.6);
      }
    }
  } else if (a.kind === 'clay') {
    // West Texas red dirt: speckles and a few pale cracks.
    for (let gy = Math.floor(y0 / 15); gy < Math.ceil((y0 + size) / 15); gy++) {
      for (let gx = Math.floor(x0 / 15); gx < Math.ceil((x0 + size) / 15); gx++) {
        const h = hash2(gx, gy, 81);
        if (h < 0.5) continue;
        ctx.fillStyle = h > 0.8 ? 'rgba(120,50,20,0.35)' : 'rgba(255,190,140,0.35)';
        ctx.beginPath();
        ctx.arc(gx * 15 + hash2(gx, gy, 82) * 15, gy * 15 + hash2(gx, gy, 83) * 15, 1.2 + h, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (a.kind === 'dirt') {
    for (let gy = Math.floor(y0 / 16); gy < Math.ceil((y0 + size) / 16); gy++) {
      for (let gx = Math.floor(x0 / 16); gx < Math.ceil((x0 + size) / 16); gx++) {
        const h = hash2(gx, gy, 41);
        if (h < 0.55) continue;
        ctx.fillStyle = h > 0.8 ? 'rgba(120,85,45,0.35)' : 'rgba(255,240,205,0.45)';
        ctx.beginPath();
        ctx.arc(gx * 16 + hash2(gx, gy, 42) * 16, gy * 16 + hash2(gx, gy, 43) * 16, 1.4 + h, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Scattered straw near barns.
    ctx.strokeStyle = 'rgba(240,210,120,0.8)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 40; i++) {
      const hx = hash2(i, 3, 51);
      const hy = hash2(i, 4, 51);
      if (s.type !== 'ellipse') break;
      const sx = s.x + (hx - 0.5) * s.rx * 1.6;
      const sy = s.y + (hy - 0.5) * s.ry * 1.6;
      const ang = hash2(i, 5, 51) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(ang) * 7, sy + Math.sin(ang) * 7);
      ctx.stroke();
    }
  } else if (a.kind === 'garden' && s.type === 'rect') {
    // Vegetable rows.
    for (let y = s.y + 14; y < s.y + s.h - 6; y += 22) {
      ctx.fillStyle = '#6f4a2b';
      ctx.fillRect(s.x + 6, y - 4, s.w - 12, 8);
      for (let x = s.x + 16; x < s.x + s.w - 10; x += 18) {
        const pumpkin = (x + y) % 5 === 0;
        ctx.beginPath();
        ctx.arc(x, y - 2, pumpkin ? 5 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = pumpkin ? '#ef8a2c' : (x + y) % 3 ? '#6fbf4a' : '#8fd062';
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,60,20,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  } else if (a.kind === 'lawn') {
    // Mown stripes.
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    const bb = areaBounds(a);
    for (let x = Math.floor(bb.minX / 36) * 36; x < bb.maxX; x += 72) ctx.fillRect(x, bb.minY, 36, bb.maxY - bb.minY);
  } else if (a.kind === 'woods') {
    // Leaf litter.
    for (let gy = Math.floor(y0 / 18); gy < Math.ceil((y0 + size) / 18); gy++) {
      for (let gx = Math.floor(x0 / 18); gx < Math.ceil((x0 + size) / 18); gx++) {
        const h = hash2(gx, gy, 61);
        if (h < 0.7) continue;
        ctx.fillStyle = h > 0.9 ? 'rgba(200,140,60,0.5)' : 'rgba(40,80,30,0.45)';
        ctx.beginPath();
        ctx.ellipse(gx * 18 + hash2(gx, gy, 62) * 18, gy * 18 + hash2(gx, gy, 63) * 18, 3, 1.6, h * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (a.kind === 'meadow' && s.type !== 'poly') {
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 500);
    g.addColorStop(0, 'rgba(190,225,110,0.35)');
    g.addColorStop(1, 'rgba(190,225,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, size, size);
  }
  ctx.restore();
}

function paw(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, 3.6, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(x - 4.5 + i * 3, y - 4.5 - (i === 1 || i === 2 ? 1.2 : 0), 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
