import { pieceDef, type Restored } from '../content/blueStar';
import type { SeasonTouch } from '../content/seasons';
import { mixHex, type Light, type Weather } from '../content/sky';
import { DONKEYS } from '../content/cast';
import { clamp, damp, hash2 } from '../core/math';
import type { BuildingDef, PropDef, RanchMap, TreeDef } from '../world/mapTypes';
import { drawChicken, drawDonkey } from './animals';
import { heartPath, star } from './characters';
import { drawPiece } from './furniture';
import { isHidden, type Cover } from './occlusion';
import { makeCanvas } from './paint';
import { C } from './palette';
import { BuildingSprites, drawBuilding, fixtures, lightWindows } from './buildings';
import { drawTree, GrassSprites, treeCanopy, TreeSprites, type GrassClump } from './foliage';
import { drawPorchFlag, drawPumpkin, festoonBulbs, propCover, propIsFlat, FenceSprites, PropSprites, splitFence, type FencePiece } from './sprites';
import { grassClumps, LightMap, setSun, ShadowSheet, sunFrom, type Casters, type Lamp } from './sunlight';
import { GROUND, openGrass, TerrainTiles, TILE } from './terrain';
import type { SeasonName } from '../content/seasons';

type Ctx = CanvasRenderingContext2D;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface DrawItem {
  y: number;
  draw: () => void;
}

export interface Particle {
  kind: 'dust' | 'heart' | 'note' | 'spark' | 'confetti' | 'text' | 'ring' | 'leaf' | 'grass' | 'chip';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  text?: string;
  rot?: number;
  /** Screen-space particle (confetti). */
  screen?: boolean;
}

/** Everything painted once for the map and stamped after that. */
export interface SharedCaches {
  tiles: TerrainTiles;
  trees: TreeSprites;
  buildings: BuildingSprites;
  props: PropSprites;
}

type Static =
  | { type: 'grass'; y: number; g: GrassClump; box: Box }
  | { type: 'tree'; y: number; t: TreeDef; box: Box }
  | { type: 'building'; y: number; b: BuildingDef; box: Box }
  | { type: 'prop'; y: number; p: PropDef; box: Box }
  | { type: 'fence'; y: number; f: FencePiece; box: Box };

/** One frame's scene-specific content, layered into the shared world pipeline. */
export interface FrameSpec {
  clock: number;
  /** The character the camera follows; trees and roofs in front of it fade. */
  focus: { x: number; y: number } | null;
  ground?: (ctx: Ctx, v: Box) => void;
  actors?: (items: DrawItem[], v: Box) => void;
  /** Characters behind trees, roofs and the like, shown faintly through them (see seeThrough). Only for whoever `hidden` says is out of sight. */
  ghosts?: (ctx: Ctx, v: Box, hidden: (x: number, y: number, tall: number) => boolean) => void;
  overlay?: (ctx: Ctx, v: Box) => void;
  screen?: (ctx: Ctx, left: number, top: number, zoom: number) => void;
}

/** Light-up decorations unlocked as rewards. */
export interface Decor {
  /** Evening at Barn 89 (a reward): the string lights glow and the light stays golden all day. */
  evening: boolean;
  /** How the light falls right now (the day going round); daylight if left out. */
  light?: Light;
  /** The weather (the homestead only; games are played in fine weather). */
  weather?: Weather;
  /** Every old bulb on the Barn 89 string lights works again. */
  fixedBulbs: boolean;
  /** Christmas lights on the houses and barn, and a little snow. */
  holiday: boolean;
  /** Board under the old venue sign once the family picks the barn's next chapter. */
  sign?: string | null;
  /** Furniture restored in the Blue Star workshop, set out front of the shop. */
  restored?: Record<string, Restored>;
  /** This month's small decoration (real calendar). */
  touch?: SeasonTouch;
}

/** Where the month's decorations go: by the farm stand and on Grandpa's porch steps. */
const PUMPKINS = [
  { x: 604, y: 152, s: 1.45 },
  { x: 620, y: 160, s: 1 },
  { x: 678, y: 154, s: 1.2 },
  { x: 1678, y: 708, s: 1.4 },
  { x: 1664, y: 714, s: 1 },
];
const FLAG = { x: 1652, y: 700 };

/** World units per piece unit for restored furniture (the cabinet is 26 wide, like the old prop). */
const PIECE_SCALE = 0.25;

/** Most particles on screen at once (taps, splashes, confetti). */
export const MAX_PARTICLES = 240;

/**
 * Soft round glows (lit windows, string lights, fireflies, cloud shadows), baked once per colour
 * and drawn as images, so a frame doesn't build a fresh gradient for every one of them.
 */
const GLOWS = new Map<string, HTMLCanvasElement>();
function glowSprite(rgb: string, size = 64): HTMLCanvasElement {
  const key = `${rgb}|${size}`;
  let c = GLOWS.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    const h = size / 2;
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    GLOWS.set(key, c);
  }
  return c;
}

const RGB = new Map<string, string>();
/** A `#rrggbb` colour as the `r,g,b` the glow sprites go by. */
function rgbOf(c: string): string {
  let v = RGB.get(c);
  if (!v) RGB.set(c, (v = `${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)}`));
  return v;
}

/** The Christmas flurry, as a share of real snowfall: a flake here and there. */
const HOLIDAY_FLURRY = 0.5;
const HOLIDAY = ['#e2483c', '#3fae5a', '#f2c53d', '#3d7fd6', '#f28aa0'];

/**
 * Draws the homestead: baked terrain, y-sorted trees/buildings/fences/props, ambient animals,
 * weather, decorations and particles. Scenes add their own characters through a FrameSpec.
 */
export class WorldView {
  protected ctx: Ctx;
  readonly tiles: TerrainTiles;
  private trees: TreeSprites;
  private buildings: BuildingSprites;
  private props: PropSprites;
  private fences = new FenceSprites(1);
  private clumps = new GrassSprites(1);
  private shadows = new ShadowSheet();
  private lightMap = new LightMap();
  private casters: Casters = { trees: [], buildings: [], props: [], fences: [] };
  private lamps: Lamp[] = [];
  private sheet: { c: HTMLCanvasElement; ctx: Ctx } | null = null;
  private statics: Static[] = [];
  protected particles: Particle[] = [];
  cam = { x: 0, y: 0, zoom: 1 };
  protected vw = 1;
  protected vh = 1;
  protected dpr = 1;
  protected shake = 0;
  private driftT = 0;
  /** Extra space (CSS px) covered by HUD at the top/bottom, so the camera keeps the player clear of it. */
  insets = { top: 0, bottom: 0 };
  /** Debug view: fit the whole map on screen (?overview). */
  overview = false;
  /** Zoom multiplier per scene (Yard Boss pulls back a little). */
  zoomScale = 1;
  ambient = { chickens: true, donkeys: true };
  decor: Decor = { evening: false, fixedBulbs: false, holiday: false };
  /** Flat props to hide (Yard Boss draws its own flower beds). */
  hideFlat = false;
  private flakes: { x: number; y: number; s: number; v: number }[] = [];
  /** The time of year (grass, leaves, fireflies). */
  season: SeasonName = 'summer';
  /** Frost on the ground on a winter morning, 0..1. */
  frost = 0;
  private drops: { x: number; y: number; l: number; v: number }[] = [];
  /** Reduced motion: no lightning flashes, gentler rain. */
  calm = false;

  constructor(
    protected readonly canvas: HTMLCanvasElement,
    readonly map: RanchMap,
    shared?: SharedCaches,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.tiles = shared?.tiles ?? new TerrainTiles(map);
    this.trees = shared?.trees ?? new TreeSprites(1);
    this.buildings = shared?.buildings ?? new BuildingSprites(1);
    this.props = shared?.props ?? new PropSprites(1);
    this.buildStatics();
    this.lamps = this.buildLamps();
    for (let i = 0; i < 34; i++) this.flakes.push({ x: Math.random(), y: Math.random(), s: 1 + Math.random() ** 2 * 1.1, v: 9 + Math.random() * 11 });
    for (let i = 0; i < 140; i++) this.drops.push({ x: Math.random(), y: Math.random(), l: 9 + Math.random() * 9, v: 0.9 + Math.random() * 0.5 });
  }

  /** The lettering has loaded: paint what carries a name again. */
  repaintSigns(): void {
    this.buildings.clear();
    this.props.clear();
  }

  /** Repaint everything that grows for the time of year. */
  setSeason(s: SeasonName): void {
    this.season = s;
    this.tiles.setSeason(s);
    this.trees.setSeason(s);
    this.clumps.setSeason(s);
    this.props.setSeason(s);
    this.buildings.setSeason(s);
  }

  /** Caches shared between views of the same map, so switching scenes doesn't re-bake terrain. */
  get sharedCaches(): SharedCaches {
    return { tiles: this.tiles, trees: this.trees, buildings: this.buildings, props: this.props };
  }

  private buildStatics(): void {
    const m = this.map;
    for (const t of m.trees) {
      const c = treeCanopy(t);
      const box = { x0: c.x, y0: c.y, x1: c.x + c.w, y1: t.y + 10 };
      this.statics.push({ type: 'tree', y: t.y, t, box });
      this.casters.trees.push({ t, ...box });
    }
    for (const b of m.buildings) {
      this.statics.push({ type: 'building', y: b.y + b.h, b, box: { x0: b.x - 30, y0: b.y - b.wall * 0.15 - 60, x1: b.x + b.w + 30, y1: b.y + b.h + 20 } });
    }
    this.casters.buildings = m.buildings;
    for (const g of grassClumps(m.width, m.height, (x, y) => openGrass(m, x, y))) {
      this.statics.push({ type: 'grass', y: g.y, g, box: { x0: g.x - 18, y0: g.y - 26, x1: g.x + 18, y1: g.y + 4 } });
    }
    for (const p of m.props) {
      if (propIsFlat(p)) continue;
      this.casters.props.push(p);
      const w = p.kind === 'festoon' ? (p.w ?? 200) + 20 : (p.w ?? 40) + 40;
      const x0 = p.kind === 'festoon' ? p.x - 20 : p.x - w;
      this.statics.push({ type: 'prop', y: p.y + (p.kind === 'mouseHole' ? 2 : 0), p, box: { x0, y0: p.y - 90, x1: p.kind === 'festoon' ? p.x + w : p.x + w, y1: p.y + 20 } });
    }
    const pieces: FencePiece[] = [];
    for (const f of m.fences) pieces.push(...splitFence(f.points, f.style, 34));
    for (const pen of m.pens) {
      // Ring fences match the collision ring (28 segments, same gate gap).
      const segs = 28;
      const gateHalf = pen.gateAngle !== undefined ? (pen.gateWidth ?? 90) / pen.r / 2 : 0;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        if (pen.gateAngle !== undefined) {
          const mid = (a0 + a1) / 2;
          const d = Math.abs(((((mid - pen.gateAngle) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (d < gateHalf) continue;
        }
        pieces.push({
          ax: pen.x + Math.cos(a0) * pen.r,
          ay: pen.y + Math.sin(a0) * pen.r,
          bx: pen.x + Math.cos(a1) * pen.r,
          by: pen.y + Math.sin(a1) * pen.r,
          style: 'round',
          postA: i % 2 === 0,
          postB: true,
        });
      }
    }
    this.casters.fences = pieces;
    for (const f of pieces) {
      this.statics.push({
        type: 'fence',
        y: Math.max(f.ay, f.by),
        f,
        box: { x0: Math.min(f.ax, f.bx) - 6, y0: Math.min(f.ay, f.by) - 26, x1: Math.max(f.ax, f.bx) + 6, y1: Math.max(f.ay, f.by) + 6 },
      });
    }
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.vw = cssW;
    this.vh = cssH;
    this.dpr = Math.min(dpr, 2);
    if (this.canvas.width !== Math.round(cssW * this.dpr)) this.canvas.width = Math.round(cssW * this.dpr);
    if (this.canvas.height !== Math.round(cssH * this.dpr)) this.canvas.height = Math.round(cssH * this.dpr);
    this.cam.zoom = this.baseZoom();
    const s = clamp(this.cam.zoom * this.dpr, 1, 2);
    this.tiles.setScale(s);
    this.trees.setScale(s);
    this.buildings.setScale(s);
    this.fences.setScale(s);
    this.props.setScale(s);
    this.clumps.setScale(s);
  }

  get viewW(): number {
    return this.vw;
  }

  get viewH(): number {
    return this.vh;
  }

  baseZoom(): number {
    return clamp(Math.sqrt(this.vw * this.vh) / 660, 0.7, 1.3) * this.zoomScale;
  }

  snapTo(x: number, y: number): void {
    this.cam.x = x;
    this.cam.y = y;
    this.cam.zoom = this.baseZoom();
    this.particles = [];
    this.clampCam();
  }

  /** Smooth follow with a little look-ahead, keeping the target clear of the HUD. */
  follow(x: number, y: number, vx: number, vy: number, dt: number, zoomMul = 1, look = 0.32): void {
    if (this.overview) return this.fitAll();
    this.cam.zoom = damp(this.cam.zoom, this.baseZoom() * zoomMul, 2.5, dt);
    // Centre the target in the space between whatever is pinned to the top and the bottom.
    const lookY = vy * look + (this.insets.bottom - this.insets.top) / 2 / this.cam.zoom;
    this.cam.x = damp(this.cam.x, x + vx * look, 4.2, dt);
    this.cam.y = damp(this.cam.y, y - 20 + lookY, 4.2, dt);
    this.clampCam();
  }

  /** Lazy drift over the homestead behind title screens. */
  drift(dt: number, cx = 1300, cy = 1800, rx = 380, ry = 700): void {
    if (this.overview) return this.fitAll();
    this.driftT += dt;
    const t = this.driftT * 0.05;
    this.cam.x = cx + Math.sin(t) * rx;
    this.cam.y = cy + Math.cos(t * 0.8) * ry;
    this.cam.zoom = damp(this.cam.zoom, this.baseZoom() * 0.9, 2, dt);
    this.clampCam();
  }

  private fitAll(): void {
    const m = this.map;
    this.tiles.maxTiles = 400;
    this.cam.zoom = Math.min(this.vw / m.width, this.vh / m.height);
    this.cam.x = m.width / 2;
    this.cam.y = m.height / 2;
  }

  clampCam(): void {
    const m = this.map;
    const vw = this.vw / this.cam.zoom;
    const vh = this.vh / this.cam.zoom;
    this.cam.x = clamp(this.cam.x, vw / 2, Math.max(vw / 2, m.width - vw / 2));
    // Let the camera slide up past the map edge by the HUD's height so nothing hides under it.
    const top = vh / 2 - this.insets.top / this.cam.zoom;
    const bottom = m.height - vh / 2 + this.insets.bottom / this.cam.zoom;
    this.cam.y = clamp(this.cam.y, top, Math.max(top, bottom));
    if (vw >= m.width) this.cam.x = m.width / 2;
    if (vh >= m.height) this.cam.y = m.height / 2;
  }

  /** Pre-render terrain around a point so the first frames don't hitch. Returns tiles made. */
  warm(x: number, y: number, budget: number): number {
    const vw = this.vw / this.cam.zoom;
    const vh = this.vh / this.cam.zoom;
    let made = 0;
    const tx0 = Math.floor((x - vw / 2 - TILE) / TILE);
    const tx1 = Math.floor((x + vw / 2 + TILE) / TILE);
    const ty0 = Math.floor((y - vh / 2 - TILE) / TILE);
    const ty1 = Math.floor((y + vh / 2 + TILE) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (made >= budget) return made;
        if (tx < 0 || ty < 0 || tx * TILE >= this.map.width || ty * TILE >= this.map.height) continue;
        if (!this.tiles.has(tx, ty)) {
          this.tiles.get(tx, ty);
          made++;
        }
      }
    }
    return made;
  }

  /** Screen (CSS px) → world coordinates. */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    const z = this.cam.zoom;
    return { x: this.cam.x + (sx - this.vw / 2) / z, y: this.cam.y + (sy - this.vh / 2) / z };
  }

  /* -------------------------------------------------------------------------------------- */
  /* Particles                                                                                */
  /* -------------------------------------------------------------------------------------- */

  addShake(s: number): void {
    this.shake = Math.max(this.shake, s);
  }

  burst(kind: Particle['kind'], x: number, y: number, color: string, speed: number, n = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      const short = kind === 'dust' || kind === 'grass';
      this.particles.push({
        kind,
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (kind === 'heart' ? 40 : kind === 'grass' ? 30 : 0),
        life: short ? 0.5 : 0.9,
        max: short ? 0.5 : 0.9,
        size: kind === 'dust' ? 5 + Math.random() * 4 : kind === 'grass' ? 2 + Math.random() * 2 : 3 + Math.random() * 2,
        color,
        rot: Math.random() * 6,
      });
    }
  }

  push(p: Particle): void {
    this.particles.push(p);
  }

  floatText(x: number, y: number, text: string, color: string, size = 13): void {
    this.particles.push({ kind: 'text', x, y, vx: 0, vy: -28, life: 1.6, max: 1.6, size, color, text });
  }

  ring(x: number, y: number, r: number, color = '#ffffff'): void {
    this.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.6, max: 0.6, size: r, color });
  }

  confetti(n = 120): void {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        kind: 'confetti',
        screen: true,
        x: Math.random() * this.vw,
        y: -20 - Math.random() * this.vh * 0.6,
        vx: (Math.random() - 0.5) * 60,
        vy: 80 + Math.random() * 120,
        life: 4,
        max: 4,
        size: 5 + Math.random() * 5,
        color: ['#f2c53d', '#ef5d84', '#3d7fd6', '#6fbf4a', '#f08a24', '#ffffff'][i % 6],
        rot: Math.random() * 6,
      });
    }
  }

  clearParticles(): void {
    this.particles = [];
  }

  updateParticles(dt: number): void {
    this.shake = Math.max(0, this.shake - dt);
    for (const q of this.particles) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.kind === 'spark' || q.kind === 'heart') {
        q.vx *= 0.92;
        q.vy = q.vy * 0.92 - 6 * dt;
      } else if (q.kind === 'grass' || q.kind === 'chip') {
        q.vx *= 0.9;
        q.vy += 160 * dt;
        q.rot = (q.rot ?? 0) + dt * 8;
      } else if (q.kind === 'confetti') {
        q.vx += Math.sin(q.life * 4 + q.size) * 30 * dt;
        q.rot = (q.rot ?? 0) + dt * 5;
      }
    }
    this.particles = this.particles.filter((q) => q.life > 0);
    // A storm of taps can't pile up more than the screen needs: the oldest go first.
    if (this.particles.length > MAX_PARTICLES) this.particles.splice(0, this.particles.length - MAX_PARTICLES);
  }

  /* -------------------------------------------------------------------------------------- */
  /* Frame                                                                                    */
  /* -------------------------------------------------------------------------------------- */

  renderFrame(spec: FrameSpec): void {
    const ctx = this.ctx;
    const z = this.cam.zoom;
    const vw = this.vw / z;
    const vh = this.vh / z;
    let cx = this.cam.x;
    let cy = this.cam.y;
    const clock = spec.clock;
    if (this.shake > 0) {
      cx += Math.sin(clock * 80) * 3 * this.shake * 6;
      cy += Math.cos(clock * 73) * 2 * this.shake * 6;
    }
    const left = cx - vw / 2;
    const top = cy - vh / 2;
    const v: Box = { x0: left - 10, y0: top - 10, x1: left + vw + 10, y1: top + vh + 90 };
    const k = this.dpr * z;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = GROUND[this.tiles.season].grass;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(k, 0, 0, k, -left * k, -top * k);
    ctx.imageSmoothingEnabled = true;

    // 1. Terrain tiles (generate a few missing ones per frame).
    let budget = 3;
    const tx0 = Math.max(0, Math.floor(left / TILE));
    const ty0 = Math.max(0, Math.floor(top / TILE));
    const tx1 = Math.min(Math.ceil(this.map.width / TILE) - 1, Math.floor((left + vw) / TILE));
    const ty1 = Math.min(Math.ceil(this.map.height / TILE) - 1, Math.floor((top + vh) / TILE));
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (!this.tiles.has(tx, ty)) {
          if (budget <= 0) continue;
          budget--;
        }
        // Slight overlap hides seams from fractional scaling.
        ctx.drawImage(this.tiles.get(tx, ty), tx * TILE, ty * TILE, TILE + 0.5, TILE + 0.5);
      }
    }
    // A quiet frame paints one tile of the ring just off screen, so walking rarely waits on one.
    if (budget === 3) this.warm(cx, cy, 1);

    this.drawGlints(ctx, v, clock);

    // Snow lying on the ground, or a morning frost: a white veil over the grass, thickest in the open.
    const W0 = this.decor.weather;
    const white = Math.max(W0?.cover ?? 0, this.frost * 0.3);
    if (white > 0.01) this.drawWhite(ctx, v, white);

    // 2. Ground level: traffic, flat props, then the scene's own ground layer.
    this.drawTraffic(ctx, v, clock);
    if (!this.hideFlat) {
      for (const p of this.map.props) {
        if (!propIsFlat(p)) continue;
        if (p.x < v.x0 - 60 || p.x > v.x1 + 60 || p.y < v.y0 - 60 || p.y > v.y1 + 60) continue;
        this.props.draw(ctx, p, clock, white);
      }
    }
    spec.ground?.(ctx, v);

    // The sun: shadows laid over everything on the ground, and the same sun for whoever is walking about on it.
    const sun = sunFrom(this.decor.light, W0?.cloud ?? 0, white);
    this.shadows.draw(ctx, { x: left, y: top, w: vw, h: vh }, k, sun, this.casters, { trees: this.trees, buildings: this.buildings, props: this.props });
    setSun(sun);

    // 3. Y-sorted world.
    const items: DrawItem[] = [];
    const inView = (b: Box) => b.x1 >= v.x0 && b.x0 <= v.x1 && b.y1 >= v.y0 && b.y0 <= v.y1;
    const f = spec.focus;
    const lamps = this.skyLook().lamps;
    const covers: Cover[] = [];
    for (const s of this.statics) {
      if (!inView(s.box)) continue;
      if (s.type === 'tree') {
        const t = s.t;
        const behind = !!f && f.y < t.y && f.y > s.box.y0 + 10 && f.x > s.box.x0 + 10 && f.x < s.box.x1 - 10;
        covers.push({ x0: s.box.x0 + 10, x1: s.box.x1 - 10, y0: s.box.y0 + 10, foot: t.y });
        const sway = Math.sin(clock * 0.8 + t.seed) * 0.015;
        items.push({ y: s.y, draw: () => drawTree(ctx, this.trees, t, behind ? 0.5 : 1, sway, white) });
      } else if (s.type === 'grass') {
        const g = s.g;
        // Long grass leans in the wind, and away from anyone wading through it.
        let lean = Math.sin(clock * 1.3 + g.x * 0.02 + g.y * 0.013) * 0.09 + Math.sin(clock * 2.9 + g.x) * 0.025;
        if (f && Math.abs(f.x - g.x) < 26 && Math.abs(f.y - g.y) < 16) lean += (g.x < f.x ? 1 : -1) * 0.5 * (1 - Math.abs(f.x - g.x) / 26);
        items.push({ y: s.y, draw: () => this.clumps.draw(ctx, g, lean) });
      } else if (s.type === 'building') {
        const b = s.b;
        const behind = !!f && f.y < b.y + b.h && f.y > s.box.y0 && f.x > b.x - 10 && f.x < b.x + b.w + 10;
        covers.push({ x0: b.x - 10, x1: b.x + b.w + 10, y0: s.box.y0, foot: b.y + b.h });
        items.push({
          y: s.y,
          draw: () => {
            drawBuilding(ctx, this.buildings, b, behind ? 0.55 : 1, white);
            if (lamps > 0.02) lightWindows(ctx, b, lamps * (behind ? 0.55 : 1));
            if (this.decor.holiday) this.drawEaveLights(ctx, b, clock, behind ? 0.55 : 1);
          },
        });
      } else if (s.type === 'prop') {
        const pr = s.p;
        const cover = propCover(pr);
        if (cover) covers.push(cover);
        const over = pr.kind === 'treehouse' && !!f && !!cover && isHidden([cover], f.x, f.y, 0);
        items.push({
          y: s.y,
          draw: () => {
            // The half-painted cabinet, once it's been finished, is drawn the way it was painted.
            const done = pr.kind === 'cabinet' ? this.decor.restored?.cabinet : undefined;
            if (done) drawPiece(ctx, pieceDef('cabinet'), done, pr.x, pr.y, PIECE_SCALE);
            else this.props.draw(ctx, pr, clock, white, over ? 0.5 : 1);
            if (pr.kind === 'venueSign' && this.decor.sign) drawSignNote(ctx, pr.x, pr.y, this.decor.sign);
          },
        });
      } else {
        const fp = s.f;
        items.push({ y: s.y, draw: () => this.fences.draw(ctx, fp) });
      }
    }
    // The rest of the restored furniture, set out along the front of the shop.
    for (const [id, look] of Object.entries(this.decor.restored ?? {})) {
      const def = pieceDef(id);
      if (id === 'cabinet' || !def) continue;
      const at = def.spot;
      if (at.x < v.x0 - 60 || at.x > v.x1 + 60 || at.y < v.y0 - 60 || at.y > v.y1 + 60) continue;
      items.push({ y: at.y, draw: () => drawPiece(ctx, def, look, at.x, at.y, PIECE_SCALE) });
    }
    if (this.decor.touch === 'pumpkins') {
      for (const pk of PUMPKINS) if (pk.x > v.x0 - 30 && pk.x < v.x1 + 30 && pk.y > v.y0 - 30 && pk.y < v.y1 + 30) items.push({ y: pk.y, draw: () => drawPumpkin(ctx, pk.x, pk.y, pk.s) });
    } else if (this.decor.touch === 'flag' && FLAG.x > v.x0 - 60 && FLAG.x < v.x1 + 60 && FLAG.y > v.y0 - 80 && FLAG.y < v.y1 + 40) {
      items.push({ y: FLAG.y, draw: () => drawPorchFlag(ctx, FLAG.x, FLAG.y, clock, 1.35) });
    }
    if (this.ambient.chickens) this.addChickens(items, v, clock, f);
    if (this.ambient.donkeys) this.addDonkeys(items, v, clock);
    spec.actors?.(items, v);
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    setSun(null);

    // 4. X-ray pass, overlay, particles, cloud shadows.
    if (spec.ghosts) {
      spec.ghosts(ctx, v, (x, y, tall) => isHidden(covers, x, y, tall));
    }
    spec.overlay?.(ctx, v);
    this.drawParticles(ctx, false);
    this.drawClouds(ctx, v, clock);
    this.drawSky(ctx, v, clock, left, top, vw, vh, spec.focus);

    // 5. Screen space.
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawWeather(ctx, clock);
    const snowing = this.decor.weather?.snow ?? 0;
    if (this.decor.holiday || snowing > 0.02) this.drawSnow(ctx, clock, Math.max(this.decor.holiday ? HOLIDAY_FLURRY : 0, Math.min(1, snowing * 1.6)));
    spec.screen?.(ctx, left, top, z);
    this.drawParticles(ctx, true);
    const vg = ctx.createRadialGradient(this.vw / 2, this.vh * 0.45, Math.min(this.vw, this.vh) * 0.45, this.vw / 2, this.vh / 2, Math.max(this.vw, this.vh) * 0.75);
    vg.addColorStop(0, 'rgba(44,26,30,0)');
    vg.addColorStop(1, 'rgba(44,26,30,0.26)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.vw, this.vh);
  }

  /**
   * Draws a character standing at (x, y) faintly, as one picture: painted whole on a sheet of its
   * own first, so a rider doesn't show through the ride or an arm through a coat.
   */
  protected seeThrough(ctx: Ctx, x: number, y: number, alpha: number, draw: (ctx: Ctx) => void): void {
    const m = ctx.getTransform();
    const w = Math.ceil(200 * m.a);
    const h = Math.ceil(180 * m.d);
    const sheet = (this.sheet ??= makeCanvas(w, h));
    if (sheet.c.width !== w || sheet.c.height !== h) {
      sheet.c.width = w;
      sheet.c.height = h;
    }
    // Lined up to whole pixels, so it lands exactly over the character.
    const left = Math.round((x - 100) * m.a + m.e);
    const top = Math.round((y - 150) * m.d + m.f);
    sheet.ctx.setTransform(1, 0, 0, 1, 0, 0);
    sheet.ctx.clearRect(0, 0, w, h);
    sheet.ctx.setTransform(m.a, 0, 0, m.d, m.e - left, m.f - top);
    draw(sheet.ctx);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sheet.c, left, top);
    ctx.restore();
  }

  /* -------------------------------------------------------------------------------------- */
  /* Ambient life and decorations                                                             */
  /* -------------------------------------------------------------------------------------- */

  private drawTraffic(ctx: Ctx, v: Box, clock: number): void {
    // Traffic on Buffalo Gap Rd, safely beyond the fence.
    const road = this.map.areas.find((a) => a.kind === 'asphalt');
    if (!road || road.shape.type !== 'rect' || road.shape.x > v.x1 || road.shape.x + road.shape.w < v.x0) return;
    const s = road.shape;
    const span = this.map.height + 600;
    const cars: [number, number, number, string][] = [
      [s.x + s.w * 0.27, 1, 0, '#d9434f'],
      [s.x + s.w * 0.27, 1, 0.55, '#f2f2ee'],
      [s.x + s.w * 0.73, -1, 0.2, '#3d7fd6'],
      [s.x + s.w * 0.73, -1, 0.7, '#7a8a5a'],
    ];
    for (const [x, dir, off, col] of cars) {
      const f = (clock * 0.045 + off) % 1;
      const y = dir > 0 ? f * span - 300 : this.map.height + 300 - f * span;
      if (y < v.y0 - 80 || y > v.y1 + 80) continue;
      drawCar(ctx, x, y, dir, col);
    }
  }

  private addChickens(items: DrawItem[], v: Box, t: number, focus: { x: number; y: number } | null): void {
    const pen = this.map.pens.find((p) => p.role === 'chickens');
    if (!pen) return;
    if (pen.x + pen.r < v.x0 || pen.x - pen.r > v.x1 || pen.y + pen.r < v.y0 || pen.y - pen.r > v.y1 + 30) return;
    const ctx = this.ctx;
    for (let i = 0; i < 5; i++) {
      const a = t * 0.22 * (i % 2 ? 1 : -1) + i * 1.3 + Math.sin(t * 0.7 + i) * 0.4;
      const r = (pen.r - 30) * (0.35 + 0.6 * hash2(i, 1, 5));
      let x = pen.x + Math.cos(a) * r;
      let y = pen.y + 10 + Math.sin(a) * r * 0.8;
      let peck = Math.sin(t * 4 + i * 3) > 0.7;
      let dir = Math.cos(a + Math.PI / 2) * (i % 2 ? 1 : -1) > 0 ? 1 : -1;
      // Walk up to the wire and they shuffle off to the far side, deeply unimpressed.
      const fd = focus ? Math.hypot(x - focus.x, y - focus.y) : Infinity;
      if (focus && fd < 90) {
        const k = (90 - fd) / 90;
        x += ((x - focus.x) / (fd || 1)) * k * 34;
        y += ((y - focus.y) / (fd || 1)) * k * 26;
        const cx = x - pen.x;
        const cy = (y - pen.y - 10) / 0.8;
        const cr = Math.hypot(cx, cy);
        if (cr > pen.r - 22) {
          x = pen.x + (cx / cr) * (pen.r - 22);
          y = pen.y + 10 + (cy / cr) * (pen.r - 22) * 0.8;
        }
        peck = false;
        dir = x > focus.x ? 1 : -1;
      }
      items.push({ y, draw: () => drawChicken(ctx, x, y, dir, peck, i === 3) });
    }
  }

  /** The donkeys ambling around the round pen (the homestead scene simulates its own). */
  private addDonkeys(items: DrawItem[], v: Box, t: number): void {
    const pen = this.map.pens.find((p) => p.id === 'roundPen');
    if (!pen || pen.x + pen.r < v.x0 || pen.x - pen.r > v.x1 || pen.y + pen.r < v.y0 || pen.y - pen.r > v.y1 + 40) return;
    const ctx = this.ctx;
    DONKEYS.forEach((d, i) => {
      const at = (tt: number) => {
        // Long pauses to graze, then a slow amble.
        const cyc = tt * 0.06 + i * 0.5;
        const seg = Math.floor(cyc);
        const fr = cyc - seg;
        const k = fr < 0.6 ? 0 : (fr - 0.6) / 0.4;
        const a0 = hash2(seg, i, 7) * Math.PI * 2;
        const a1 = hash2(seg + 1, i, 7) * Math.PI * 2;
        const r0 = (pen.r - 40) * (0.2 + 0.7 * hash2(seg, i, 8));
        const r1 = (pen.r - 40) * (0.2 + 0.7 * hash2(seg + 1, i, 8));
        const e = k * k * (3 - 2 * k);
        return {
          x: pen.x + Math.cos(a0) * r0 * (1 - e) + Math.cos(a1) * r1 * e,
          y: pen.y + 14 + (Math.sin(a0) * r0 * (1 - e) + Math.sin(a1) * r1 * e) * 0.8,
          moving: k > 0 && k < 1,
        };
      };
      const p = at(t);
      const q = at(t + 0.1);
      const dir = q.x >= p.x ? 1 : -1;
      items.push({
        y: p.y,
        draw: () => drawDonkey(ctx, d, { x: p.x, y: p.y, faceX: dir, walking: p.moving, phase: t * 7, clock: t, graze: !p.moving && Math.sin(t * 0.5 + i) > -0.3, bray: false }),
      });
    });
  }

  private drawEaveLights(ctx: Ctx, b: BuildingDef, clock: number, alpha: number): void {
    const y = b.y + b.h - b.wall + (b.style === 'barn' ? 4 : 6);
    const x0 = b.x - 10;
    const x1 = b.x + b.w + 10;
    const span = 26;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#2f3a2a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0; x < x1; x += span) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + span / 2, y + 7, Math.min(x1, x + span), y);
    }
    ctx.stroke();
    let i = 0;
    for (let x = x0 + span / 4; x < x1; x += span / 2) {
      const tt = ((x - x0) % span) / span;
      const yy = y + 2 * tt * (1 - tt) * 7 + 2;
      const on = Math.sin(clock * 2 + i * 1.7) > -0.6;
      ctx.beginPath();
      ctx.arc(x, yy, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = on ? HOLIDAY[i % HOLIDAY.length] : '#6b6b6b';
      ctx.fill();
      i++;
    }
    ctx.restore();
  }

  /** The light right now: the day's tint, cloud and storm, the reward's evening glow. */
  skyLook(): { tint: string; warm: number; lamps: number; dark: number } {
    const L = this.decor.light ?? { tint: '#ffffff', warm: 0, lamps: 0, dark: 0 };
    const W = this.decor.weather;
    let { tint, warm, lamps } = L;
    // Evening at Barn 89: golden all day, string lights on.
    if (this.decor.evening) {
      const day = 1 - L.dark;
      tint = mixHex(tint, '#ffd7a4', 0.85 * day);
      warm = Math.max(warm, 0.14 * day);
      lamps = Math.max(lamps, 0.85);
    }
    if (W) {
      // Cloud cools and softens the light a little; a storm darkens it more, never to night.
      // Snow light is overcast but bright: cool white rather than grey.
      tint = mixHex(tint, mixHex('#c9cfdb', '#eef2f8', Math.min(1, W.snow * 2)), W.cloud * 0.3 + W.storm * 0.25);
      warm *= 1 - W.cloud * 0.8;
      lamps = Math.max(lamps, W.storm * 0.6);
    }
    return { tint, warm, lamps, dark: L.dark };
  }

  /** The whole scene in the light of the moment, then warm glows where lamps are lit. */
  private drawSky(ctx: Ctx, v: Box, clock: number, left: number, top: number, vw: number, vh: number, focus: { x: number; y: number } | null): void {
    const look = this.skyLook();
    ctx.save();
    if (look.lamps > 0.02 && look.dark > 0.02) {
      // After sundown the light comes from the lamps, and a little from the moon round whoever you're following.
      const lamps = this.lamps.filter((l) => l.x + l.r > v.x0 && l.x - l.r < v.x1 && l.y + l.r > v.y0 && l.y - l.r < v.y1);
      if (this.decor.holiday) {
        for (const b of this.map.buildings) lamps.push({ x: b.x + b.w / 2, y: b.y + b.h - b.wall * 0.4, r: b.w * 0.6 + 40, rgb: '104,62,50', k: 0.6 });
      }
      if (focus) lamps.push({ x: focus.x, y: focus.y - 20, r: 230, rgb: '74,70,58', k: look.dark / Math.max(0.2, look.lamps) });
      this.lightMap.draw(ctx, left, top, vw, vh, mixHex(look.tint, '#5f69b4', look.dark * 0.72), lamps, look.lamps, glowSprite);
    } else if (look.tint !== '#ffffff') {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = look.tint;
      ctx.fillRect(left - 20, top - 20, vw + 40, vh + 40);
    }
    // Snow gives back the sky, so the low sun colours it less.
    const warm = look.warm * (1 - 0.75 * (this.decor.weather?.cover ?? 0));
    if (warm > 0.005) {
      // Low sun comes in from the upper left and tires before it reaches the far corner.
      ctx.globalCompositeOperation = 'soft-light';
      const g = ctx.createLinearGradient(left, top, left + vw * 0.8, top + vh);
      g.addColorStop(0, `rgba(255,176,74,${Math.min(1, warm * 4.4)})`);
      g.addColorStop(0.5, `rgba(255,140,70,${warm * 2})`);
      g.addColorStop(1, `rgba(150,84,120,${warm * 1.7})`);
      ctx.fillStyle = g;
      ctx.fillRect(left - 20, top - 20, vw + 40, vh + 40);
    }
    if (look.lamps > 0.02) this.drawLamps(ctx, v, clock, look.lamps);
    // Fireflies are a warm-weather thing.
    if (look.dark > 0.3 && (this.season === 'summer' || this.season === 'spring')) this.drawFireflies(ctx, v, clock, (look.dark - 0.3) / 0.7);
    ctx.restore();
    // Dust and pollen turning over in the low sun.
    const air = Math.min(1, look.warm * 7) * (1 - look.dark) * (1 - (this.decor.weather?.rain ?? 0));
    if (air > 0.05 && !this.calm) this.drawMotes(ctx, v, clock, air);
  }

  /** The fishing hole catching the light: a few slivers that come and go. */
  private drawGlints(ctx: Ctx, v: Box, clock: number): void {
    for (const a of this.map.areas) {
      if (a.kind !== 'water' || a.shape.type !== 'ellipse') continue;
      const s = a.shape;
      if (s.x + s.rx < v.x0 || s.x - s.rx > v.x1 || s.y + s.ry < v.y0 || s.y - s.ry > v.y1) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f4fbff';
      for (let i = 0; i < 12; i++) {
        const k = Math.sin(clock * (this.calm ? 0.3 : 0.9) + i * 2.4);
        if (k < 0.05) continue;
        const ang = hash2(i, 3, 88) * Math.PI * 2;
        const d = Math.sqrt(hash2(i, 4, 88)) * 0.72;
        const x = s.x + Math.cos(ang) * d * s.rx + Math.sin(clock * 0.4 + i) * 5;
        const y = s.y + Math.sin(ang) * d * s.ry;
        const w = (5 + hash2(i, 5, 88) * 11) * k;
        ctx.globalAlpha = k * 0.55;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - w, y);
        ctx.quadraticCurveTo(x, y - 1.8, x + w, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Every lamp on the place that throws a pool of light: worked out once, from what's on the map. */
  private buildLamps(): Lamp[] {
    const out: Lamp[] = [];
    for (const p of this.map.props) {
      if (p.kind === 'festoon') {
        const n = Math.max(2, Math.round((p.w ?? 200) / 70));
        for (let i = 0; i < n; i++) out.push({ x: p.x + ((i + 0.5) / n) * (p.w ?? 200), y: p.y - 6, r: 120, rgb: '150,112,62', k: 0.85 });
      } else if (p.kind === 'venueSign') out.push({ x: p.x, y: p.y - 24, r: 130, rgb: '150,112,62', k: 1 });
      else if (p.kind === 'treehouse') out.push({ x: p.x - 12, y: p.y - 80, r: 120, rgb: '150,108,56', k: 1 });
    }
    for (const b of this.map.buildings) {
      const barn = b.style === 'barn';
      for (const q of fixtures(b)) {
        out.push({ x: q.x + q.w / 2, y: q.y + q.h / 2 + (barn ? 34 : 26), r: barn ? 150 : 105, rgb: barn ? '170,124,66' : '156,108,54', k: 0.95 });
      }
      // The barns glow from the inside.
      if (barn) out.push({ x: b.x + b.w / 2, y: b.y + b.h + 4, r: 190, rgb: '160,112,56', k: 0.9 });
    }
    return out;
  }

  /** What you see of a lamp itself: lit panes, bulbs, and a little bloom round each. */
  private drawLamps(ctx: Ctx, v: Box, clock: number, k: number): void {
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x: number, y: number, r: number, rgb: string, a: number) => {
      if (x < v.x0 - r || x > v.x1 + r || y < v.y0 - r || y > v.y1 + r) return;
      ctx.globalAlpha = a * k;
      ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
    };
    for (const p of this.map.props) {
      if (p.kind === 'festoon') {
        if (p.x > v.x1 + 30 || p.x + (p.w ?? 200) < v.x0 - 30 || p.y < v.y0 - 20 || p.y - 80 > v.y1) continue;
        for (const b of festoonBulbs(p)) {
          if (b.out && !this.decor.fixedBulbs) continue;
          const flick = 0.8 + 0.2 * Math.sin(clock * 3 + b.x);
          glow(b.x, b.y + 2, 17, '255,206,120', 0.8 * flick);
          glow(b.x, b.y + 2, 5, '255,244,210', 0.9);
        }
      } else if (p.kind === 'venueSign') {
        glow(p.x, p.y - 50, 60, '255,214,140', 0.3);
      } else if (p.kind === 'treehouse') {
        // The lantern in the treehouse window.
        glow(p.x - 12, p.y - 98, 26, '255,205,120', 0.7);
      }
    }
    for (const b of this.map.buildings) {
      if (b.x > v.x1 + 40 || b.x + b.w < v.x0 - 40 || b.y > v.y1 + 40 || b.y + b.h < v.y0 - 40) continue;
      for (const q of fixtures(b)) {
        if (q.w) {
          glow(q.x + q.w / 2, q.y + q.h / 2, 40, '255,170,76', 0.34);
        } else {
          glow(q.x, q.y, 34, '255,196,110', 0.6);
          glow(q.x, q.y, 7, '255,246,214', 1);
        }
      }
      if (this.decor.holiday) {
        const y = b.y + b.h - b.wall + 8;
        for (let x = b.x; x < b.x + b.w; x += 26) glow(x, y, 18, '255,170,120', 0.25);
      }
    }
  }

  /** Specks hanging in the light of early and late sun. */
  private drawMotes(ctx: Ctx, v: Box, clock: number, k: number): void {
    const cell = 118;
    const spr = glowSprite('255,232,170');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let gy = Math.floor(v.y0 / cell); gy <= Math.floor(v.y1 / cell); gy++) {
      for (let gx = Math.floor(v.x0 / cell); gx <= Math.floor(v.x1 / cell); gx++) {
        const h = hash2(gx, gy, 941);
        if (h > 0.6) continue;
        const ph = h * 40;
        const a = 0.35 + 0.65 * Math.sin(clock * 0.7 + ph);
        if (a < 0.05) continue;
        const x = (gx + hash2(gx, gy, 942)) * cell + Math.sin(clock * 0.3 + ph) * 26;
        const y = (gy + hash2(gx, gy, 943)) * cell + Math.cos(clock * 0.22 + ph) * 16;
        const r = 1.6 + h * 3;
        ctx.globalAlpha = a * k * 0.75;
        ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.restore();
  }

  /** Fireflies over the grass after dark, blinking on and off. */
  private drawFireflies(ctx: Ctx, v: Box, clock: number, k: number): void {
    if (this.decor.weather && this.decor.weather.rain > 0.2) return;
    ctx.globalCompositeOperation = 'lighter';
    const cell = 140;
    for (let gy = Math.floor(v.y0 / cell); gy <= Math.floor(v.y1 / cell); gy++) {
      for (let gx = Math.floor(v.x0 / cell); gx <= Math.floor(v.x1 / cell); gx++) {
        if (hash2(gx, gy, 901) > 0.55) continue;
        const ph = hash2(gx, gy, 902) * 20;
        const blink = Math.max(0, Math.sin(clock * 1.7 + ph)) ** 6;
        if (blink < 0.05) continue;
        const x = gx * cell + hash2(gx, gy, 903) * cell + Math.sin(clock * 0.6 + ph) * 18;
        const y = gy * cell + hash2(gx, gy, 904) * cell + Math.cos(clock * 0.5 + ph) * 12 - 14;
        ctx.globalAlpha = 0.9 * blink * k;
        ctx.drawImage(glowSprite('230,255,140'), x - 9, y - 9, 18, 18);
      }
    }
  }

  /** Rain falling past the camera, lightning, and a rainbow once it clears (screen space). */
  private drawWeather(ctx: Ctx, clock: number): void {
    const W = this.decor.weather;
    if (!W) return;
    if (W.rain > 0.02) {
      ctx.save();
      const n = Math.floor(this.drops.length * Math.min(1, W.rain));
      ctx.strokeStyle = `rgba(215,230,245,${0.35 + W.rain * 0.25})`;
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const slant = 0.22;
      const speed = this.calm ? 380 : 620;
      for (let i = 0; i < n; i++) {
        const d = this.drops[i];
        const y = (d.y * (this.vh + 40) + clock * speed * d.v) % (this.vh + 40) - 20;
        const x = (d.x * (this.vw + 60) - y * slant + this.vw * 4) % (this.vw + 60) - 30;
        ctx.moveTo(x, y);
        ctx.lineTo(x - d.l * slant, y + d.l);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (W.rainbow > 0.01 && (this.decor.light?.dark ?? 0) < 0.3) {
      ctx.save();
      const cx = this.vw * 0.72;
      const cy = this.vh * 0.62;
      const r = Math.max(this.vw, this.vh) * 0.62;
      const bands = ['#e2483c', '#f08a24', '#f2c53d', '#6fbf4a', '#3d7fd6', '#7a5bc7'];
      ctx.globalAlpha = W.rainbow * 0.22;
      ctx.lineWidth = r * 0.028;
      bands.forEach((col, i) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r - i * ctx.lineWidth, Math.PI * 1.08, Math.PI * 1.62);
        ctx.strokeStyle = col;
        ctx.stroke();
      });
      ctx.restore();
    }
    if (W.flash > 0 && !this.calm) {
      ctx.save();
      ctx.fillStyle = `rgba(235,240,255,${W.flash * 0.32})`;
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.restore();
    }
  }

  /** Snow drifting down behind everything the screen has to say: small, slow and few. */
  private drawSnow(ctx: Ctx, clock: number, amount: number): void {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    const n = Math.ceil(this.flakes.length * amount);
    const w = this.vw + 20;
    const h = this.vh + 20;
    // It hangs in the air over the ground, so it slides by (at half pace) as you walk.
    const dx = this.cam.x * this.baseZoom() * 0.5;
    const dy = this.cam.y * this.baseZoom() * 0.5;
    const wrap = (v: number, span: number) => (((v % span) + span) % span) - 10;
    for (let i = 0; i < n; i++) {
      const f = this.flakes[i];
      ctx.globalAlpha = 0.3 + f.s * 0.16;
      ctx.beginPath();
      ctx.arc(wrap(f.x * w + Math.sin(clock * 0.5 + f.y * 20) * 14 - dx, w), wrap(f.y * h + clock * f.v - dy, h), f.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Snow cover (or frost): a white veil over the ground layer, with softer, brighter drifts in it. */
  private drawWhite(ctx: Ctx, v: Box, k: number): void {
    ctx.save();
    ctx.fillStyle = `rgba(234,241,253,${0.88 * k})`;
    ctx.fillRect(v.x0 - 20, v.y0 - 20, v.x1 - v.x0 + 40, v.y1 - v.y0 + 40);
    if (k > 0.5) {
      // Drifts, feathered so they read as deeper snow, not shapes.
      const cell = 120;
      const a = (k - 0.5) * 0.7;
      for (let gy = Math.floor(v.y0 / cell) - 1; gy <= Math.floor(v.y1 / cell) + 1; gy++) {
        for (let gx = Math.floor(v.x0 / cell) - 1; gx <= Math.floor(v.x1 / cell) + 1; gx++) {
          if (hash2(gx, gy, 611) > 0.45) continue;
          const x = gx * cell + hash2(gx, gy, 612) * cell;
          const y = gy * cell + hash2(gx, gy, 613) * cell;
          const r = 50 + hash2(gx, gy, 614) * 50;
          // Lit on the crown, blue on the side away from the sun.
          ctx.globalAlpha = a;
          ctx.drawImage(glowSprite('146,172,220'), x - r * 0.8, y - r * 0.2, r * 2.2, r);
          ctx.globalAlpha = Math.min(1, a * 2.4);
          ctx.drawImage(glowSprite('255,255,255'), x - r * 1.2, y - r * 0.6, r * 2.2, r);
        }
      }
    }
    ctx.restore();
  }

  protected drawParticles(ctx: Ctx, screen: boolean): void {
    for (const q of this.particles) {
      if (!!q.screen !== screen) continue;
      const f = q.life / q.max;
      ctx.save();
      switch (q.kind) {
        case 'dust':
          // A soft puff that opens and thins as it hangs.
          ctx.globalAlpha = f * 0.85;
          {
            const r = q.size * (2.9 - f * 1.5);
            ctx.drawImage(glowSprite(rgbOf(q.color)), q.x - r, q.y - r * 0.85, r * 2, r * 1.7);
          }
          break;
        case 'spark':
          ctx.globalAlpha = f;
          star(ctx, q.x, q.y, q.size * (0.6 + f * 0.6), q.color);
          break;
        case 'heart':
          ctx.globalAlpha = f;
          heartPath(ctx, q.x, q.y, q.size + 1);
          ctx.fillStyle = q.color;
          ctx.fill();
          break;
        case 'grass':
        case 'chip':
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot ?? 0);
          ctx.fillStyle = q.color;
          ctx.fillRect(-q.size, -q.size * 0.35, q.size * 2, q.size * 0.7);
          break;
        case 'note': {
          // An eighth note, or a beamed pair: ink on a thin paper edge, so it reads on sand, leaves and roofs alike.
          const k = q.size / 3.2;
          const pair = (q.rot ?? 0) > 3;
          ctx.globalAlpha = Math.min(1, f * 2.5, (q.max - q.life) * 5);
          ctx.translate(q.x + Math.sin((q.max - q.life) * 3 + (q.rot ?? 0)) * 3, q.y);
          ctx.rotate(Math.sin((q.max - q.life) * 2.4 + (q.rot ?? 0)) * 0.16);
          ctx.scale(k, k);
          ctx.lineJoin = ctx.lineCap = 'round';
          const heads = new Path2D();
          heads.ellipse(0, 0, 2.5, 1.8, -0.4, 0, Math.PI * 2);
          const stems = new Path2D('M2.2 -.6V-9.5');
          if (pair) {
            heads.ellipse(7, -1, 2.5, 1.8, -0.4, 0, Math.PI * 2);
            stems.addPath(new Path2D('M9.2 -1.6V-10.5'));
            heads.addPath(new Path2D('M1.8 -9.9L9.6 -10.9V-8.9L1.8 -7.9Z'));
          } else heads.addPath(new Path2D('M2 -9.8C2.6 -7.4 6.4 -7 5.6 -3.2C5.2 -5.2 3.6 -5.6 2 -6Z'));
          ctx.strokeStyle = 'rgba(255, 248, 233, 0.9)';
          ctx.lineWidth = 2.6;
          ctx.stroke(stems);
          ctx.stroke(heads);
          ctx.strokeStyle = ctx.fillStyle = q.color;
          ctx.lineWidth = 0.9;
          ctx.stroke(stems);
          ctx.fill(heads);
          break;
        }
        case 'ring': {
          const r = q.size * (1 - f * f);
          ctx.globalAlpha = f * 0.9;
          ctx.beginPath();
          ctx.ellipse(q.x, q.y, r, r * 0.55, 0, 0, Math.PI * 2);
          ctx.strokeStyle = q.color;
          ctx.lineWidth = 4 * f + 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(q.x, q.y, r * 0.8, r * 0.44, 0, 0, Math.PI * 2);
          ctx.lineWidth = 2 * f;
          ctx.stroke();
          break;
        }
        case 'text':
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.font = `800 ${q.size}px ui-rounded, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = C.ink;
          ctx.strokeText(q.text ?? '', q.x, q.y);
          ctx.fillStyle = q.color;
          ctx.fillText(q.text ?? '', q.x, q.y);
          break;
        case 'confetti':
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot ?? 0);
          ctx.fillStyle = q.color;
          ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2);
          break;
        default:
          break;
      }
      ctx.restore();
    }
  }

  private drawClouds(ctx: Ctx, v: Box, t: number): void {
    // Big soft cloud shadows drifting over the homestead: a few on a sunny day, more as it clouds over.
    const cover = this.decor.weather?.cloud ?? 0;
    const n = 4 + Math.round(cover * 4);
    // Snow on the ground bounces the light back up: the shadows go faint. After dark there is no sun
    // to cast them, and no call to spend two screenfuls of paint on them.
    const a = (0.1 + cover * 0.06) * (1 - (this.decor.weather?.cover ?? 0) * 0.6) * (1 - this.skyLook().dark);
    if (a < 0.005) return;
    for (let i = 0; i < n; i++) {
      const x = ((i * 900 + (i > 3 ? 450 : 0) + t * (14 + cover * 10)) % 3400) - 500;
      const y = 300 + (i % 4) * 720 + (i > 3 ? 360 : 0) + Math.sin(t * 0.05 + i) * 80;
      const r = 260 + i * 30;
      if (x + r < v.x0 || x - r > v.x1 || y + r < v.y0 || y - r > v.y1) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(glowSprite('30,40,60', 128), x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /* -------------------------------------------------------------------------------------- */
  /* Shared screen-space helpers                                                              */
  /* -------------------------------------------------------------------------------------- */

  /** Edge-of-screen arrow toward an off-screen world point. Returns false if it's on screen. */
  edgeMarker(
    ctx: Ctx,
    left: number,
    top: number,
    z: number,
    wx: number,
    wy: number,
    rect: { left: number; top: number; right: number; bottom: number },
    paint: (ctx: Ctx) => void,
    fill: string = C.gold,
  ): boolean {
    const sx = (wx - left) * z;
    const sy = (wy - top) * z;
    if (sx > 0 && sx < this.vw && sy > 0 && sy < this.vh) return false;
    const margin = 24;
    const L = rect.left + margin;
    const T = rect.top + margin;
    const R = (rect.right || this.vw) - margin;
    const B = (rect.bottom || this.vh) - margin;
    const cx = (L + R) / 2;
    const cy = (T + B) / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const s = Math.min((R - L) / 2 / Math.abs(dx || 1e-6), (B - T) / 2 / Math.abs(dy || 1e-6));
    const ex = cx + dx * s;
    const ey = cy + dy * s;
    const a = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(14, -9);
    ctx.lineTo(14, 9);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    paint(ctx);
    ctx.restore();
    return true;
  }

  bubbleText(ctx: Ctx, x: number, y: number, text: string, color: string = C.ink): void {
    ctx.save();
    ctx.font = 'bold 11px ui-rounded, system-ui, sans-serif';
    const w = ctx.measureText(text).width + 14;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 10, w, 20, 10);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 9.5);
    ctx.lineTo(x, y + 15);
    ctx.lineTo(x + 4, y + 9.5);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }
}

/** Fresh-painted board hung on two little chains under the Barn 89 sign. */
function drawSignNote(ctx: Ctx, x: number, y: number, text: string): void {
  ctx.save();
  ctx.font = '900 7.5px ui-rounded, system-ui, sans-serif';
  const w = Math.max(58, ctx.measureText(text).width + 12);
  ctx.strokeStyle = '#6b6b6b';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + 6, y - 30);
  ctx.lineTo(x - w / 2 + 6, y - 25);
  ctx.moveTo(x + w / 2 - 6, y - 30);
  ctx.lineTo(x + w / 2 - 6, y - 25);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 25, w, 12, 2);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = C.barnRed;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 18.6);
  ctx.restore();
}

export function drawCar(ctx: Ctx, x: number, y: number, dir: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  if (dir < 0) ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.roundRect(-17, -32, 38, 70, 10);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-20, -36, 40, 72, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#9fd3ea';
  ctx.beginPath();
  ctx.roundRect(-15, 10, 30, 13, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-15, -22, 30, 10, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(-15, -10, 30, 18);
  ctx.fillStyle = '#ffe9a0';
  ctx.fillRect(-16, 32, 8, 4);
  ctx.fillRect(8, 32, 8, 4);
  ctx.restore();
}
