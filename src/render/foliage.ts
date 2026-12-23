/**
 * Trees, painted the way you would in gouache: a mass of shade first, then leaf marks built up
 * toward the light, clump over clump, so each crown has a lit side, a dark side and depth.
 * Every tree is painted once per variety and stamped after that.
 */
import { Rng } from '../core/math';
import type { SeasonName } from '../content/seasons';
import type { TreeDef } from '../world/mapTypes';
import { leafDab, makeCanvas, ramp } from './paint';

type Ctx = CanvasRenderingContext2D;

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Anchor (ground point) in sprite pixels at scale 1. */
  ax: number;
  ay: number;
  w: number;
  h: number;
  scale: number;
}

const REF_R = 60;

/** Leaf paint from deepest shade to where the sun lands, or null for bare branches. */
type Leaves = readonly string[] | null;
const PECAN: readonly string[] = ['#24401f', '#33592a', '#4a7a33', '#6b9a3f', '#94b950', '#c3d873'];
const ELM: Leaves = ['#203d28', '#2e5832', '#447638', '#659642', '#8db552', '#bcd576'];
const LIVE_OAK: Leaves = ['#1f3a2a', '#2c5236', '#3f6d3f', '#5b8947', '#82a756', '#b0c67a'];
const SPRING_LEAF: Leaves = ['#2c4f24', '#417031', '#5f9540', '#86b84f', '#aed368', '#d9ec93'];
const LEAVES: Record<SeasonName, Leaves[]> = {
  summer: [PECAN, ELM, LIVE_OAK, PECAN],
  spring: [SPRING_LEAF, SPRING_LEAF, LIVE_OAK, SPRING_LEAF],
  autumn: [
    ['#5a3514', '#855018', '#b5761f', '#d99b2d', '#efbd48', '#fbdf85'],
    ['#5c2413', '#8a3a1a', '#b85524', '#db7a2f', '#ee9f49', '#fbca80'],
    LIVE_OAK,
    ['#4b1d16', '#73291c', '#9c3c22', '#c1572b', '#da7c40', '#f0ab6c'],
  ],
  // Live oaks keep their leaves; the rest stand bare.
  winter: [null, ['#26392c', '#37503a', '#4d6a46', '#698452', '#8da067', '#b9c492'], null, ['#26392c', '#37503a', '#4d6a46', '#698452', '#8da067', '#b9c492']],
};
const JUNIPER: readonly string[] = ['#17332a', '#214636', '#2f5f42', '#477c4c', '#6b9a58', '#9dbd77'];
const JUNIPER_WINTER: readonly string[] = ['#1b332c', '#274638', '#395f48', '#527850', '#76925f', '#a5b684'];
const SHRUB: Record<SeasonName, readonly string[][]> = {
  summer: [['#274621', '#38632b', '#528336', '#76a344', '#9fc159', '#cadd80']],
  spring: [['#2c4f24', '#417031', '#5f9540', '#86b84f', '#aed368', '#d9ec93']],
  autumn: [['#3a4320', '#56602a', '#778036', '#9aa047', '#bcbd61', '#dcd98d'], ['#4d1f16', '#73301f', '#9c472a', '#bf653a', '#d98a56', '#eeb788']],
  winter: [['#34402a', '#4a5839', '#64724a', '#83905d', '#a5ae7a', '#c8cba0']],
};

const BARK = { deep: '#3a261b', shade: '#553a28', mid: '#775339', lit: '#a37a54', hi: '#c89f73' };

interface Lobe {
  x: number;
  y: number;
  r: number;
}

/** One clump of leaves: ragged shade behind, then marks laid from dark to light. */
function clump(ctx: Ctx, rng: Rng, l: Lobe, paint: (v: number) => string, lit: (x: number, y: number) => number, dab: number, count: number): void {
  ctx.fillStyle = paint(0.13);
  ctx.beginPath();
  ctx.arc(l.x, l.y, l.r * 0.93, 0, Math.PI * 2);
  for (let i = 0; i < l.r * 0.8; i++) {
    const a = rng.range(0, Math.PI * 2);
    leafDab(ctx, l.x + Math.cos(a) * l.r * 0.93, l.y + Math.sin(a) * l.r * 0.93, dab, a);
  }
  ctx.fill();
  const marks: { x: number; y: number; v: number; a: number; r: number }[] = [];
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = Math.sqrt(rng.next()) * l.r * 0.98;
    const nx = (Math.cos(a) * d) / l.r;
    const ny = (Math.sin(a) * d) / l.r;
    const x = l.x + nx * l.r;
    const y = l.y + ny * l.r;
    const own = 0.5 - nx * 0.36 - ny * 0.52;
    const v = own * 0.62 + lit(x, y) * 0.42 - 0.06 + rng.range(-0.09, 0.09);
    if (v > 0.16) marks.push({ x, y, v, a: a + rng.range(-0.7, 0.7), r: dab * rng.range(0.72, 1.08) });
  }
  marks.sort((p, q) => p.v - q.v);
  for (const m of marks) {
    ctx.beginPath();
    leafDab(ctx, m.x, m.y, m.r, m.a);
    ctx.fillStyle = paint(m.v);
    ctx.fill();
  }
}

/** The dark, leaf-edged silhouette a crown sits on, so it reads against grass of any colour. */
function edge(ctx: Ctx, rng: Rng, lobes: Lobe[], color: string, dab: number, grow: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const l of lobes) {
    ctx.moveTo(l.x + l.r + grow, l.y);
    ctx.arc(l.x, l.y, l.r + grow * 0.5, 0, Math.PI * 2);
    for (let i = 0; i < l.r * 1.1; i++) {
      const a = rng.range(0, Math.PI * 2);
      leafDab(ctx, l.x + Math.cos(a) * l.r, l.y + Math.sin(a) * l.r, dab + grow, a);
    }
  }
  ctx.fill();
}

/** A limb with a lit side and a shaded one, tapering from w0 to w1. */
function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, bend = 0): void {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  const mx = (x0 + x1) / 2 + nx * bend;
  const my = (y0 + y1) / 2 + ny * bend;
  const body = (grow: number, shift: number) => {
    const a = w0 / 2 + grow;
    const b = w1 / 2 + grow * 0.8;
    const m = (a + b) / 2;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * a + shift, y0 + ny * a);
    ctx.quadraticCurveTo(mx + nx * m + shift, my + ny * m, x1 + nx * b + shift, y1 + ny * b);
    ctx.lineTo(x1 - nx * b + shift, y1 - ny * b);
    ctx.quadraticCurveTo(mx - nx * m + shift, my - ny * m, x0 - nx * a + shift, y0 - ny * a);
    ctx.closePath();
  };
  body(0.9, 0);
  ctx.fillStyle = BARK.deep;
  ctx.fill();
  body(-0.1, 0);
  ctx.fillStyle = BARK.shade;
  ctx.fill();
  if (Math.min(w0, w1) > 1.2) {
    ctx.save();
    ctx.clip();
    body(-w0 * 0.12, -w0 * 0.2);
    ctx.fillStyle = BARK.mid;
    ctx.fill();
    body(-w0 * 0.34, -w0 * 0.3);
    ctx.fillStyle = BARK.lit;
    ctx.fill();
    ctx.restore();
  }
}

/** The bole, flaring into roots, with furrowed bark. */
function trunk(ctx: Ctx, rng: Rng, top: number, w: number): void {
  const flare = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(-w * 1.75 * k, 1.5);
    ctx.quadraticCurveTo(-w * 0.72 * k, -5, -w * 0.62 * k, -22);
    ctx.quadraticCurveTo(-w * 0.52 * k, top * 0.6, -w * 0.6 * k, top);
    ctx.lineTo(w * 0.6 * k, top);
    ctx.quadraticCurveTo(w * 0.5 * k, top * 0.6, w * 0.64 * k, -20);
    ctx.quadraticCurveTo(w * 0.78 * k, -5, w * 1.6 * k, 2);
    ctx.quadraticCurveTo(w * 0.7 * k, -1, w * 0.35, 3.4 * k);
    ctx.quadraticCurveTo(0, 0.6, -w * 0.45, 3.2 * k);
    ctx.quadraticCurveTo(-w * 0.8 * k, -1, -w * 1.75 * k, 1.5);
    ctx.closePath();
  };
  flare(1.14);
  ctx.fillStyle = BARK.deep;
  ctx.fill();
  flare(1);
  ctx.save();
  ctx.clip();
  const g = ctx.createLinearGradient(-w * 0.8, 0, w * 0.8, 0);
  g.addColorStop(0, BARK.lit);
  g.addColorStop(0.45, BARK.mid);
  g.addColorStop(1, BARK.deep);
  ctx.fillStyle = g;
  ctx.fillRect(-w * 2, top - 2, w * 4, -top + 8);
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = rng.range(-w * 0.55, w * 0.55);
    const y = rng.range(top, -5);
    ctx.strokeStyle = i % 3 ? 'rgba(42,26,18,0.5)' : 'rgba(214,176,132,0.42)';
    ctx.lineWidth = rng.range(0.7, 1.4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + rng.range(-1.4, 1.4), y + 5, x + rng.range(-1, 1), y + rng.range(7, 13));
    ctx.stroke();
  }
  // The crown throws its shade down the bole.
  const s = ctx.createLinearGradient(0, top, 0, top * 0.4);
  s.addColorStop(0, 'rgba(24,18,28,0.62)');
  s.addColorStop(1, 'rgba(24,18,28,0)');
  ctx.fillStyle = s;
  ctx.fillRect(-w * 2, top - 2, w * 4, -top);
  ctx.restore();
}

function paintBare(ctx: Ctx, rng: Rng, r: number): void {
  const twig = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len * 0.94;
    if (depth > 0) {
      const n = depth > 2 ? 3 : 2;
      for (let i = 0; i < n; i++) twig(x2, y2, a + (i - (n - 1) / 2) * rng.range(0.55, 0.85) + rng.range(-0.14, 0.14), len * rng.range(0.62, 0.8), w * 0.62, depth - 1);
    }
    limb(ctx, x, y, x2, y2, w, w * 0.64, rng.range(-3, 3));
  };
  twig(0, -r * 0.62, -Math.PI / 2 - 0.62, r * 0.42, 7, 4);
  twig(0, -r * 0.62, -Math.PI / 2 + 0.58, r * 0.44, 7, 4);
  twig(0, -r * 0.7, -Math.PI / 2 + 0.02, r * 0.42, 6.5, 4);
  trunk(ctx, rng, -r * 0.68, 9);
}

function paintConifer(ctx: Ctx, rng: Rng, r: number, leaves: readonly string[], snow: boolean): void {
  const paint = ramp(snow ? SNOW : leaves);
  if (!snow) trunk(ctx, rng, -28, 6.5);
  const tiers = 6;
  const top = -r * 2.1;
  const base = -13;
  interface Bough {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    w: number;
    v: number;
  }
  // Boughs in whorls, each tier hung over the one below; in a tier, the ones facing us come last.
  const all: Bough[][] = [];
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const y = base + (top + r * 0.3 - base) * f ** 0.94;
    const half = r * (1.02 - f * 0.8) * rng.range(0.93, 1.05);
    const n = 9 - Math.round(f * 4);
    const tier: Bough[] = [];
    for (let j = 0; j < n; j++) {
      const t = (j / (n - 1)) * 2 - 1 + rng.range(-0.07, 0.07);
      const y1 = y + r * 0.13 * (1 - t * t) * (1 - f * 0.5) + rng.range(-2, 2);
      tier.push({ x0: t * half * 0.12, y0: y - r * (0.52 - f * 0.12), x1: t * half, y1, w: half * (0.3 + 0.12 * (1 - Math.abs(t))), v: 0.56 - t * 0.3 + f * 0.1 });
    }
    all.push(tier.sort((p, q) => Math.abs(q.x1) - Math.abs(p.x1)));
  }
  const shape = (b: Bough, grow: number) => {
    const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
    const ux = (b.x1 - b.x0) / len;
    const uy = (b.y1 - b.y0) / len;
    const w = b.w / 2 + grow;
    const at = (f: number, side: number): [number, number] => [b.x0 + ux * len * f - uy * side, b.y0 + uy * len * f + ux * side];
    ctx.beginPath();
    ctx.moveTo(b.x0 - ux * grow, b.y0 - uy * grow);
    ctx.quadraticCurveTo(...at(0.45, w * 0.9), ...at(0.74, w));
    ctx.lineTo(...at(0.8, w * 0.55));
    ctx.lineTo(...at(0.92, w * 0.5));
    ctx.lineTo(b.x1 + ux * (grow + 2), b.y1 + uy * (grow + 2));
    ctx.lineTo(...at(0.92, -w * 0.5));
    ctx.lineTo(...at(0.8, -w * 0.55));
    ctx.lineTo(...at(0.74, -w));
    ctx.quadraticCurveTo(...at(0.45, -w * 0.9), b.x0 - ux * grow, b.y0 - uy * grow);
    ctx.closePath();
  };
  if (!snow) {
    ctx.fillStyle = leaves[0];
    for (const tier of all)
      for (const b of tier) {
        shape(b, 1.7);
        ctx.fill();
      }
  }
  for (const tier of all) {
    for (const b of tier) {
      if (!snow) {
        shape(b, 0);
        ctx.fillStyle = paint(0.1 + b.v * 0.14);
        ctx.fill();
      }
      // Needles, thickest and lightest along the top of the bough toward its tip.
      const marks = Math.round(9 + b.w * 0.55);
      for (let j = 0; j < marks; j++) {
        const f = 0.4 + (j / marks) * 0.58;
        const side = rng.range(-0.38, 0.38) * b.w * (0.5 + f * 0.4);
        const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
        const x = b.x0 + (b.x1 - b.x0) * f - ((b.y1 - b.y0) / len) * side;
        const y = b.y0 + (b.y1 - b.y0) * f + ((b.x1 - b.x0) / len) * side;
        const v = b.v * 0.6 + ((f - 0.4) / 0.58) ** 1.4 * 0.56 - 0.2 - (side / b.w) * (b.x1 > 0 ? -0.2 : 0.2) + rng.range(-0.08, 0.08);
        if (snow && (f < 0.72 || rng.next() < 0.22)) continue;
        ctx.fillStyle = paint(snow ? 0.4 + b.v * 0.7 : v);
        ctx.beginPath();
        leafDab(ctx, x, y - (snow ? 1.2 : 0), snow ? 3.6 : 3.2, Math.atan2(b.y1 - b.y0, b.x1 - b.x0));
        ctx.fill();
      }
    }
  }
}

const SNOW = ['#9fb0cc', '#b9c7dd', '#d3deec', '#e8eff7', '#f8fbff', '#ffffff'];

/** Snow lying along the tops of the clumps. */
function snowOn(ctx: Ctx, rng: Rng, lobes: Lobe[], cy: number, r: number): void {
  const paint = ramp(SNOW);
  for (const l of lobes) {
    for (let i = 0; i < l.r * 1.5; i++) {
      const a = -Math.PI / 2 + rng.range(-1.15, 1.0);
      const d = rng.range(0.55, 1.0) * l.r;
      const x = l.x + Math.cos(a) * d;
      const y = l.y + Math.sin(a) * d;
      // Only where nothing hangs over it.
      if (lobes.some((o) => o !== l && o.y < l.y - 4 && Math.hypot(o.x - x, o.y - y) < o.r * 0.82)) continue;
      ctx.fillStyle = paint(0.72 - ((x / r) * 0.22 + ((y - cy) / r) * 0.2) + rng.range(-0.1, 0.1));
      ctx.beginPath();
      leafDab(ctx, x, y, rng.range(3.4, 5.4), a);
      ctx.fill();
    }
  }
}

function paintTree(ctx: Ctx, variant: TreeDef['variant'], seed: number, v: number, season: SeasonName, snow: boolean): void {
  const rng = new Rng(seed);
  const r = REF_R;
  ctx.lineJoin = 'round';
  if (variant === 'pine') {
    paintConifer(ctx, rng, r, season === 'winter' ? JUNIPER_WINTER : JUNIPER, snow);
    return;
  }
  if (variant === 'bush') {
    const looks = SHRUB[season];
    const leaves = looks[v % looks.length];
    const lobes: Lobe[] = [];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      lobes.push({ x: Math.cos(a) * r * 0.58 + rng.range(-4, 4), y: -r * 0.34 + Math.sin(a) * r * 0.36 + rng.range(-3, 3), r: r * 0.31 + rng.range(-3, 4) });
    }
    lobes.push({ x: -r * 0.16, y: -r * 0.32, r: r * 0.34 }, { x: r * 0.3, y: -r * 0.27, r: r * 0.29 });
    lobes.sort((p, q) => p.y - q.y);
    if (snow) return snowOn(ctx, rng, lobes, -r * 0.4, r);
    edge(ctx, rng, lobes, leaves[0], 4.6, 2);
    const paint = ramp(leaves);
    const lit = (x: number, y: number) => 0.5 - (x / r) * 0.4 - ((y + r * 0.42) / r) * 0.75;
    for (const l of lobes) clump(ctx, rng, l, paint, lit, 4.4, Math.round(l.r * 3.1));
    // Berries, in twos and threes.
    if (season !== 'winter' || v % 2)
      for (let i = 0; i < 5; i++) {
        const x = rng.range(-r * 0.62, r * 0.62);
        const y = rng.range(-r * 0.66, -r * 0.16);
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.arc(x + (j - 1) * 3.6, y + (j % 2) * 2.6, 1.9, 0, Math.PI * 2);
          ctx.fillStyle = j === 0 ? '#e8604f' : '#c23d38';
          ctx.fill();
        }
      }
    return;
  }

  const leaves = variant === 'willow' && season === 'summer' ? SPRING_LEAF : LEAVES[season][v % 4];
  if (!leaves) {
    if (!snow) paintBare(ctx, rng, r);
    return;
  }
  // Oaks, elms and pecans: a broad crown of clumps over forking limbs.
  const cy = -r * 1.16;
  const lobes: Lobe[] = [];
  const ring = 8;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const wide = rng.range(0.52, 0.76);
    lobes.push({ x: Math.cos(a) * r * wide, y: cy + Math.sin(a) * r * rng.range(0.4, 0.54), r: r * rng.range(0.27, 0.42) });
  }
  lobes.push({ x: -r * 0.2, y: cy - r * 0.18, r: r * 0.44 }, { x: r * 0.24, y: cy - r * 0.04, r: r * 0.42 }, { x: -r * 0.06, y: cy + r * 0.2, r: r * 0.36 });
  lobes.sort((p, q) => p.y - q.y);
  if (snow) return snowOn(ctx, rng, lobes, cy, r);
  limb(ctx, 0, -r * 0.5, -r * 0.42, cy + r * 0.24, 7, 4, -4);
  limb(ctx, 0, -r * 0.5, r * 0.44, cy + r * 0.26, 7, 4, 4);
  trunk(ctx, rng, -r * 0.86, 9);
  edge(ctx, rng, lobes, leaves[0], 5, 2.2);
  const paint = ramp(leaves);
  const lit = (x: number, y: number) => 0.5 - (x / r) * 0.36 - ((y - cy) / r) * 0.52;
  for (const l of lobes) clump(ctx, rng, l, paint, lit, 4.7, Math.round(l.r * 3.4));
  if (season === 'spring' && leaves !== LIVE_OAK && v % 4 === 0 && variant !== 'willow') {
    // Blossom, in sprays.
    for (let i = 0; i < 26; i++) {
      const l = lobes[Math.floor(rng.next() * lobes.length)];
      const x = l.x + rng.range(-0.75, 0.6) * l.r;
      const y = l.y + rng.range(-0.8, 0.4) * l.r;
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.arc(x + rng.range(-3.4, 3.4), y + rng.range(-2.4, 2.4), 1.7, 0, Math.PI * 2);
        ctx.fillStyle = j ? '#fdeaf1' : '#f2abc6';
        ctx.fill();
      }
    }
  }
  // A few apples on some of them, summer into fall.
  if (variant === 'oak' && v % 4 === 0 && (season === 'summer' || season === 'autumn')) {
    for (let i = 0; i < 7; i++) {
      const x = rng.range(-r * 0.62, r * 0.62);
      const y = cy + rng.range(-r * 0.34, r * 0.46);
      ctx.beginPath();
      ctx.arc(x, y, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = '#a92c28';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 0.6, y - 0.6, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#df4c3a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 1.1, y - 1.2, 0.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,226,206,0.9)';
      ctx.fill();
    }
  }
}

/** How many differently painted trees there are of each kind (the season goes by seed % 4). */
const VARIETIES = 8;

export class TreeSprites {
  private sprites = new Map<string, Sprite>();
  private season: SeasonName = 'summer';
  /** Goes up whenever the trees are repainted, for anything drawn from them. */
  stamp = 0;
  constructor(private scale: number) {}

  /** Repaint for the time of year. */
  setSeason(s: SeasonName): void {
    if (s === this.season) return;
    this.season = s;
    this.clear();
  }

  setScale(s: number): void {
    if (Math.abs(s - this.scale) > 0.01) {
      this.scale = s;
      this.clear();
    }
  }

  private clear(): void {
    this.stamp++;
    for (const s of this.sprites.values()) s.canvas.width = s.canvas.height = 1;
    this.sprites.clear();
  }

  /** The painted tree, or just the snow lying on it. */
  get(t: TreeDef, snow = false): Sprite {
    const v = t.seed % (t.variant === 'oak' ? VARIETIES : 4);
    // The giant on the north lawn is painted at its own size, so it stays crisp.
    const big = t.r > 80;
    const key = `${t.variant}:${v}:${big}:${snow}`;
    let s = this.sprites.get(key);
    if (!s) {
      const w = REF_R * 2.8;
      const h = REF_R * 2.7;
      const k = this.scale * (big ? t.r / REF_R : 1);
      const { c, ctx } = makeCanvas(w * k, h * k);
      ctx.scale(k, k);
      ctx.translate(w / 2, h - 8);
      paintTree(ctx, t.variant, 1000 + v * 7919 + t.variant.length, v, this.season, snow);
      s = { canvas: c, ax: w / 2, ay: h - 8, w, h, scale: k };
      this.sprites.set(key, s);
    }
    return s;
  }
}

/** Draws a tree sprite with its trunk base at (x, y). */
export function drawTree(ctx: Ctx, sprites: TreeSprites, t: TreeDef, alpha = 1, sway = 0, snow = 0): void {
  const s = sprites.get(t);
  const k = t.r / REF_R;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(t.x, t.y);
  if (sway) ctx.transform(1, 0, sway, 1, 0, 0);
  // Mirrored trees would be lit from the wrong side, so variety comes from the paintings instead.
  ctx.scale(k, k);
  ctx.drawImage(s.canvas, -s.ax, -s.ay, s.w, s.h);
  if (snow > 0.02) {
    ctx.globalAlpha = alpha * Math.min(1, snow);
    ctx.drawImage(sprites.get(t, true).canvas, -s.ax, -s.ay, s.w, s.h);
  }
  ctx.restore();
}

/** Visual bounds of a tree canopy for occlusion tests. */
export function treeCanopy(t: TreeDef): { x: number; y: number; w: number; h: number } {
  const k = t.r / REF_R;
  return { x: t.x - REF_R * 1.1 * k, y: t.y - REF_R * 2.0 * k, w: REF_R * 2.2 * k, h: REF_R * 2.0 * k - 6 };
}

/** One tree on its own, for scenes drawn from the side. */
export function paintTreeAt(ctx: Ctx, variant: TreeDef['variant'], x: number, y: number, r: number, v: number, season: SeasonName = 'summer'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / REF_R, r / REF_R);
  paintTree(ctx, variant, 1000 + v * 7919 + variant.length, v, season, false);
  ctx.restore();
}

/** A trunk standing on its own at the origin, `h` tall, with a fork at the top to hold something up. */
export function oldTrunk(ctx: Ctx, h: number, w: number, seed: number): void {
  limb(ctx, 0, -h * 0.55, -w * 2, -h, w * 0.8, w * 0.5, -3);
  limb(ctx, 0, -h * 0.55, w * 1.7, -h, w * 0.8, w * 0.5, 3);
  trunk(ctx, new Rng(seed), -h, w);
}

/** A mass of leaves made of several clumps, for things built into a tree. Lit like the trees are. */
export function leafMass(ctx: Ctx, lobes: { x: number; y: number; r: number }[], seed: number): void {
  const rng = new Rng(seed);
  const leaves = PECAN;
  const x0 = Math.min(...lobes.map((l) => l.x - l.r));
  const x1 = Math.max(...lobes.map((l) => l.x + l.r));
  const y0 = Math.min(...lobes.map((l) => l.y - l.r));
  const y1 = Math.max(...lobes.map((l) => l.y + l.r));
  edge(ctx, rng, lobes, leaves[0], 4, 1.8);
  const paint = ramp(leaves);
  const lit = (x: number, y: number) => 0.86 - ((x - x0) / (x1 - x0)) * 0.34 - ((y - y0) / (y1 - y0)) * 0.5;
  for (const l of lobes) clump(ctx, rng, l, paint, lit, 4, Math.round(l.r * 3.4));
}

/** A clump of long grass: where it stands, its size, which painting. */
export interface GrassClump {
  x: number;
  y: number;
  k: number;
  v: number;
}

const BLADES: Record<SeasonName, readonly string[]> = {
  summer: ['#34602a', '#4d7f33', '#74a641', '#a6cb5e', '#dbe79a'],
  spring: ['#37682b', '#569038', '#82ba49', '#b3da69', '#e2f1a2'],
  autumn: ['#5f5a28', '#857c36', '#b0a04a', '#d3c069', '#f0e3a4'],
  winter: ['#6c6238', '#8f8450', '#b4a86e', '#d2c894', '#efe8c4'],
};
const CLUMP_W = 34;
const CLUMP_H = 30;

/** Long grass, a few paintings of it, leaned about as it's drawn. */
export class GrassSprites {
  private sprites = new Map<number, HTMLCanvasElement>();
  private season: SeasonName = 'summer';
  constructor(private scale: number) {}

  setSeason(s: SeasonName): void {
    if (s === this.season) return;
    this.season = s;
    this.sprites.clear();
  }

  setScale(s: number): void {
    if (s === this.scale) return;
    this.scale = s;
    this.sprites.clear();
  }

  draw(ctx: Ctx, g: GrassClump, lean: number): void {
    let c = this.sprites.get(g.v);
    if (!c) {
      const made = makeCanvas(CLUMP_W * this.scale, CLUMP_H * this.scale);
      c = made.c;
      made.ctx.scale(this.scale, this.scale);
      made.ctx.translate(CLUMP_W / 2, CLUMP_H - 3);
      paintClump(made.ctx, new Rng(501 + g.v * 37), ramp(BLADES[this.season]), this.season, g.v);
      this.sprites.set(g.v, c);
    }
    ctx.save();
    ctx.transform(g.k, 0, lean * g.k, g.k, g.x, g.y);
    ctx.drawImage(c, -CLUMP_W / 2, 3 - CLUMP_H, CLUMP_W, CLUMP_H);
    ctx.restore();
  }
}

function paintClump(ctx: Ctx, rng: Rng, paint: (v: number) => string, season: SeasonName, v: number): void {
  ctx.fillStyle = 'rgba(30,40,24,0.26)';
  ctx.beginPath();
  ctx.ellipse(1, 0, 11, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const n = 26;
  for (let i = 0; i < n; i++) {
    // Darkest at the back, lit blades last.
    const f = i / n;
    const x = rng.range(-8.5, 8.5);
    const h = rng.range(9, 19) * (1 - Math.abs(x) / 17);
    const tip = x * 1.55 + rng.range(-3.5, 3.5);
    const w = rng.range(0.9, 1.5);
    ctx.fillStyle = paint(0.08 + f * 0.7 - x * 0.012 + rng.range(-0.05, 0.05));
    ctx.beginPath();
    ctx.moveTo(x - w, 0.8);
    ctx.quadraticCurveTo(x - w * 0.6 + (tip - x) * 0.2, -h * 0.6, tip, -h);
    ctx.quadraticCurveTo(x + w * 0.9 + (tip - x) * 0.25, -h * 0.5, x + w, 0.8);
    ctx.fill();
  }
  // Seed heads on some; a wildflower or two on others while it's warm.
  const bloom = season === 'winter' ? null : season === 'autumn' ? '#e8b23a' : ['#f7e27a', '#fffaf0', '#f08aa8', '#5b74d8'][v];
  for (let i = 0; i < 3; i++) {
    const x = rng.range(-7, 7);
    const h = rng.range(18, 24);
    const tip = x * 1.3;
    ctx.strokeStyle = paint(0.55);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x, -h * 0.6, tip, -h);
    ctx.stroke();
    if (bloom && v !== 1 && i < 2) {
      for (let j = 0; j < 5; j++) {
        ctx.beginPath();
        ctx.arc(tip + Math.cos(j * 1.257) * 1.5, -h + Math.sin(j * 1.257) * 1.3, 1.15, 0, Math.PI * 2);
        ctx.fillStyle = bloom;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(tip, -h, 0.9, 0, Math.PI * 2);
      ctx.fillStyle = '#b8752a';
      ctx.fill();
    } else {
      ctx.fillStyle = paint(0.94);
      ctx.beginPath();
      ctx.ellipse(tip, -h + 1.6, 0.9, 2.6, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
