import { clamp, hash2, lerp, Rng, smoothstep } from '../core/math';
import { seasonOf, sunsetHour } from './seasons';

/**
 * The sky over the homestead: a day that keeps moving while you play, mostly sunny, and some
 * weather now and then. Nothing here is a mechanic. It only changes how the place looks and
 * sounds, and what the animals are up to.
 *
 * The day is a loop of DAY_SECONDS. Most of it is daylight: morning, a long afternoon, a warm
 * golden hour, and a short night that ends in a quick dawn. Opening the game picks up roughly
 * where the real clock is, except that a real night starts you at the tail end of the game's
 * night, so dawn is never more than a minute away.
 */

export type Phase = 'morning' | 'afternoon' | 'golden' | 'night';

/** The share of the loop each part of the day gets. */
export const DAY_SHARES: Record<Phase, number> = { morning: 0.3, afternoon: 0.45, golden: 0.15, night: 0.1 };
/** One whole day, in seconds of play. */
export const DAY_SECONDS = 1200;
/** Where each part starts, as a fraction of the loop. */
const STARTS: [Phase, number][] = [
  ['morning', 0],
  ['afternoon', DAY_SHARES.morning],
  ['golden', DAY_SHARES.morning + DAY_SHARES.afternoon],
  ['night', 1 - DAY_SHARES.night],
];
/** A real-clock night drops you in with at most this much of the loop left before dawn. */
export const NIGHT_ARRIVAL = 0.04;

const wrap = (p: number): number => ((p % 1) + 1) % 1;

export function phaseAt(pos: number): Phase {
  const p = wrap(pos);
  let out: Phase = 'morning';
  for (const [ph, s] of STARTS) if (p >= s) out = ph;
  return out;
}

/** How people say hello: golden hour and night are both "evening" to them. */
export function partAt(pos: number): 'morning' | 'afternoon' | 'evening' {
  const ph = phaseAt(pos);
  return ph === 'morning' ? 'morning' : ph === 'afternoon' ? 'afternoon' : 'evening';
}

/** Where in the loop to start, from the real clock (and the month's sunset). */
export function dayPosFor(d: Date): number {
  const h = d.getHours() + d.getMinutes() / 60;
  const sunset = sunsetHour(d.getMonth());
  const goldenAt = sunset - 1.5;
  const nightAt = sunset + 0.25;
  const dawn = 5.75;
  const [, aft] = STARTS[1];
  const [, gold] = STARTS[2];
  const [, night] = STARTS[3];
  if (h >= dawn && h < 12) return lerp(0, aft, (h - dawn) / (12 - dawn));
  if (h >= 12 && h < goldenAt) return lerp(aft, gold, (h - 12) / (goldenAt - 12));
  if (h >= goldenAt && h < nightAt) return lerp(gold, night, (h - goldenAt) / (nightAt - goldenAt));
  // Night, however late: just the last little stretch of it.
  const into = h >= nightAt ? (h - nightAt) / (24 - nightAt + dawn) : (h + 24 - nightAt) / (24 - nightAt + dawn);
  return 1 - NIGHT_ARRIVAL * (1 - clamp(into, 0, 1));
}

/** How the light falls at one moment. */
export interface Light {
  /** Multiplied over the whole scene (white leaves it alone). */
  tint: string;
  /** A warm wash on top, for sunrise and golden hour (0..1). */
  warm: number;
  /** Windows, string lights and lanterns: 0 off, 1 fully lit. */
  lamps: number;
  /** 0 in daylight, 1 at the darkest of the night. */
  dark: number;
  /** How far shadows reach per unit of height: short at midday, long at either end of the day. */
  reach: number;
  /** How firmly they fall: full in sun, faint by moonlight. */
  shade: number;
}

/** [position, tint, warm, lamps, dark, reach, shade]. Interpolated in between, and round the loop. */
const KEYS: [number, string, number, number, number, number, number][] = [
  [0.0, '#d6bccb', 0.1, 0.55, 0.45, 1.5, 0.4],
  [0.03, '#f7dfcb', 0.12, 0.1, 0.1, 1.6, 0.8],
  [0.08, '#fdf4e6', 0.04, 0, 0, 1.15, 0.95],
  [0.3, '#ffffff', 0, 0, 0, 0.42, 1],
  [0.72, '#ffffff', 0, 0, 0, 0.8, 1],
  [0.78, '#ffeccc', 0.08, 0, 0, 1.1, 1],
  [0.84, '#ffd7a4', 0.14, 0.3, 0, 1.55, 0.95],
  [0.885, '#f6b896', 0.13, 0.8, 0.15, 1.9, 0.7],
  [0.91, '#b3a6cc', 0.04, 1, 0.65, 1.7, 0.3],
  [0.935, '#8d95cc', 0, 1, 1, 0.8, 0.4],
  [0.985, '#8d95cc', 0, 1, 1, 0.8, 0.4],
  [1.0, '#d6bccb', 0.1, 0.55, 0.45, 1.5, 0.4],
];

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
export function mixHex(a: string, b: string, t: number): string {
  const A = hex(a);
  const B = hex(b);
  return `#${A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('')}`;
}

export function lightAt(pos: number): Light {
  const p = wrap(pos);
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smoothstep((p - a[0]) / (b[0] - a[0] || 1));
  return { tint: mixHex(a[1], b[1], t), warm: lerp(a[2], b[2], t), lamps: lerp(a[3], b[3], t), dark: lerp(a[4], b[4], t), reach: lerp(a[5], b[5], t), shade: lerp(a[6], b[6], t) };
}

/* ---------------------------------------------------------------------------------------- */
/* Weather                                                                                    */
/* ---------------------------------------------------------------------------------------- */

export type WeatherKind = 'sunny' | 'cloudy' | 'rain' | 'storm';

export interface Spell {
  kind: WeatherKind;
  start: number;
  end: number;
  /** A rainbow once it clears (rain and storms only). */
  rainbow: boolean;
  /** Winter: this rain comes down as snow instead (see winterPlan). */
  snow?: boolean;
}

/** How long each kind of spell lasts, in seconds. Storms are short; sunshine is long. */
export const SPELL_LEN: Record<WeatherKind, [number, number]> = { sunny: [240, 480], cloudy: [90, 170], rain: [70, 140], storm: [45, 70] };
/** Sunshine for the first few minutes of every visit. */
export const FIRST_SUN: [number, number] = [180, 300];
/** Seconds weather takes to roll in or clear. */
export const BLEND = 22;

/**
 * A run of weather spells from a seed. Sunshine turns cloudy now and then; clouds mostly clear,
 * sometimes rain, rarely a short storm. Rain and storms always clear back to sunshine.
 */
export function weatherPlan(seed: number, seconds = 4 * 3600): Spell[] {
  const rng = new Rng(seed);
  const out: Spell[] = [];
  let t = 0;
  let kind: WeatherKind = 'sunny';
  const push = (k: WeatherKind, len: number) => {
    out.push({ kind: k, start: t, end: t + len, rainbow: (k === 'rain' || k === 'storm') && rng.next() < 0.75 });
    t += len;
  };
  push('sunny', rng.range(...FIRST_SUN));
  while (t < seconds) {
    if (kind === 'sunny') kind = rng.next() < 0.7 ? 'cloudy' : 'sunny';
    else if (kind === 'cloudy') {
      const r = rng.next();
      kind = r < 0.5 ? 'sunny' : r < 0.9 ? 'rain' : 'storm';
    } else kind = 'sunny';
    push(kind, rng.range(...SPELL_LEN[kind]));
    // A storm always tails off into rain before it clears.
    if (kind === 'storm') {
      kind = 'rain';
      push('rain', rng.range(40, 60));
    }
  }
  return out;
}

/** How many of winter's quiet rains come down as snow. Snow is a treat in Texas, not a habit. */
export const SNOW_SHARE = 0.4;

/**
 * Winter's version of a plan: some of the gentle rains (never a storm's tail) fall as snow.
 * The rest of the plan is left exactly as it was.
 */
export function winterPlan(plan: readonly Spell[], seed: number): Spell[] {
  const rng = new Rng(seed ^ 0x5a5a);
  return plan.map((s, i) => (s.kind === 'rain' && plan[i - 1]?.kind !== 'storm' && rng.next() < SNOW_SHARE ? { ...s, snow: true, rainbow: false } : s));
}

export interface Weather {
  kind: WeatherKind;
  /** Cloud cover 0..1 (dims and cools the light a little). */
  cloud: number;
  /** Rain 0..1 (0.55 is a shower, 1 a downpour). */
  rain: number;
  /** Storm darkness 0..1. */
  storm: number;
  /** How wet the place is: rises in rain, dries out over a few minutes after. */
  wet: number;
  /** A rainbow after the rain, 0..1. */
  rainbow: number;
  /** Lightning brightness right now, 0..1, and which flash it is (for the thunder). */
  flash: number;
  flashN: number;
  /** Snow falling, 0..1 (winter only; rain is 0 while it snows). */
  snow: number;
  /** A dusting of snow on the ground, 0..1: builds while it snows, melts off after. */
  cover: number;
}

const LEVEL: Record<WeatherKind, { cloud: number; rain: number; storm: number }> = {
  sunny: { cloud: 0, rain: 0, storm: 0 },
  cloudy: { cloud: 0.7, rain: 0, storm: 0 },
  rain: { cloud: 0.9, rain: 0.55, storm: 0 },
  storm: { cloud: 1, rain: 1, storm: 1 },
};
const WET_UP = 1 / 50;
const WET_DOWN = 1 / 260;
const RAINBOW_LEN = 70;
const COVER_UP = 1 / 80;
const COVER_DOWN = 1 / 200;

export function weatherAt(plan: readonly Spell[], t: number): Weather {
  let i = plan.findIndex((s) => t < s.end);
  if (i < 0) i = plan.length - 1;
  const s = plan[i];
  const prev = plan[i - 1];
  const next = plan[i + 1];
  // Blend in from the last spell and out into the next.
  const kIn = prev ? smoothstep((t - s.start) / BLEND + 0.5) : 1;
  const kOut = next ? smoothstep((s.end - t) / BLEND + 0.5) : 1;
  // Snow spells: the rain's level, falling as snow.
  const lvl = (sp: Spell | undefined, key: 'cloud' | 'rain' | 'storm' | 'snow') =>
    !sp ? 0 : key === 'snow' ? (sp.snow ? LEVEL.rain.rain : 0) : key === 'rain' && sp.snow ? 0 : key === 'cloud' && sp.snow ? 0.75 : LEVEL[sp.kind][key];
  const lv = (key: 'cloud' | 'rain' | 'storm' | 'snow') => {
    const h = lvl(s, key);
    let v = lerp(prev ? lvl(prev, key) : h, h, kIn);
    v = lerp(next ? lvl(next, key) : h, v, kOut);
    return v;
  };
  // Wetness, worked through the spells so far.
  let wet = 0;
  let cover = 0;
  for (let j = 0; j <= i; j++) {
    const sp = plan[j];
    const end = Math.min(t, sp.end);
    const len = Math.max(0, end - sp.start);
    if (sp.snow) cover = Math.min(1, cover + len * COVER_UP);
    else if (sp.kind === 'rain' || sp.kind === 'storm') wet = Math.min(1, wet + len * WET_UP * (sp.kind === 'storm' ? 1.5 : 1));
    else {
      wet = Math.max(0, wet - len * WET_DOWN);
      cover = Math.max(0, cover - len * COVER_DOWN);
    }
  }
  // A rainbow just after rain clears.
  let rainbow = 0;
  if (s.kind === 'sunny' && prev && (prev.kind === 'rain' || prev.kind === 'storm') && prev.rainbow) {
    const since = t - s.start;
    rainbow = smoothstep(since / 12) * smoothstep((RAINBOW_LEN - since) / 15);
  }
  // Lightning: a flash every so often in a storm, each a quick double flicker.
  let flash = 0;
  let flashN = -1;
  const storm = lv('storm');
  if (s.kind === 'storm' && storm > 0.6) {
    const slot = Math.floor((t - s.start) / 9);
    const at = s.start + slot * 9 + 2 + hash2(slot, i, 31) * 5;
    const k = t - at;
    if (k >= 0 && k < 0.5) {
      flash = (k < 0.08 ? 1 : k < 0.16 ? 0.25 : k < 0.24 ? 0.7 : Math.max(0, 0.7 - (k - 0.24) * 3)) * storm;
      flashN = i * 1000 + slot;
    }
  }
  return { kind: s.kind, cloud: lv('cloud'), rain: lv('rain'), storm, wet, rainbow, flash, flashN, snow: lv('snow'), cover };
}

/** Seconds of each kind of weather in a plan, from `from` to `to`. */
export function weatherShares(plan: readonly Spell[], from: number, to: number): Record<WeatherKind, number> {
  const out: Record<WeatherKind, number> = { sunny: 0, cloudy: 0, rain: 0, storm: 0 };
  for (const s of plan) out[s.kind] += Math.max(0, Math.min(to, s.end) - Math.max(from, s.start));
  return out;
}

/* ---------------------------------------------------------------------------------------- */
/* The running sky                                                                            */
/* ---------------------------------------------------------------------------------------- */

const TIME_PARAM: Record<string, number> = { dawn: 0.005, morning: 0.12, noon: 0.32, afternoon: 0.5, golden: 0.82, sunset: 0.88, night: 0.95 };
export const CLEAR: Weather = { kind: 'sunny', cloud: 0, rain: 0, storm: 0, wet: 0, rainbow: 0, flash: 0, flashN: -1, snow: 0, cover: 0 };

/**
 * The sky as the app runs it: the day moving round, the weather plan for today, and switches
 * for trying things out (`?time=golden`, `?weather=rain`).
 */
export class Sky {
  /** Position in the day loop, 0..1. */
  pos: number;
  /** Seconds since the weather plan started. */
  t = 0;
  readonly plan: Spell[];
  /** A fixed kind of weather (from `?weather=`), held for as long as the page is open. */
  readonly forced: WeatherKind | 'snow' | null;
  /** The time of day stays put (`?time=` given). */
  readonly frozen: boolean;

  constructor(now: Date, search = '') {
    const q = new URLSearchParams(search);
    const time = q.get('time');
    this.frozen = !!time && time in TIME_PARAM;
    this.pos = this.frozen ? TIME_PARAM[time!] : dayPosFor(now);
    const w = q.get('weather');
    this.forced = w === 'sunny' || w === 'cloudy' || w === 'rain' || w === 'storm' || w === 'snow' ? w : null;
    // Same day, same weather: the plan is seeded by the date. Winter turns some rain to snow.
    const seed = now.getFullYear() * 1000 + now.getMonth() * 40 + now.getDate();
    const plan = weatherPlan(seed);
    this.plan = seasonOf(now) === 'winter' ? winterPlan(plan, seed) : plan;
  }

  update(dt: number): void {
    if (!this.frozen) this.pos = wrap(this.pos + dt / DAY_SECONDS);
    this.t += dt;
  }

  get phase(): Phase {
    return phaseAt(this.pos);
  }

  get part(): 'morning' | 'afternoon' | 'evening' {
    return partAt(this.pos);
  }

  get light(): Light {
    return lightAt(this.pos);
  }

  get weather(): Weather {
    if (this.forced === 'snow') return { ...CLEAR, kind: 'rain', cloud: 0.75, snow: LEVEL.rain.rain, cover: 1 };
    if (this.forced) {
      const lv = LEVEL[this.forced];
      const wet = this.forced === 'rain' || this.forced === 'storm' ? 1 : 0;
      const w = weatherAt([{ kind: this.forced, start: -1e6, end: 1e9, rainbow: false }], this.t);
      return { ...CLEAR, kind: this.forced, ...lv, wet, flash: w.flash, flashN: w.flashN };
    }
    return weatherAt(this.plan, this.t);
  }
}
