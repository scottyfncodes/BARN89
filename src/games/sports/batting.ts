import { Rng } from '../../core/math';

/**
 * Batting Practice in the arena: a pitch comes in, tap to swing. It is all timing. The closer the
 * bat meets the ball to the moment it crosses the plate, the further it goes.
 */
export type PitchKind = 'fast' | 'change' | 'lob';

export interface BattingRound {
  id: string;
  name: string;
  pitches: number;
  /** Share of fastballs and of changeups; the rest are lobs. The same set every time, in a different order. */
  mix: [number, number];
  /** Multiplies how long every pitch takes to arrive (under 1 is quicker). */
  pace: number;
  /** Only balls over the fence score. */
  derby: boolean;
  /** Total bases (or home runs in a derby) for one, two and three stars. */
  stars: [number, number, number];
  seed: number;
}

export const BATTING_ROUNDS: BattingRound[] = [
  { id: 'batting-1', name: 'Ten Pitches', pitches: 10, mix: [0.4, 0.4], pace: 1, derby: false, stars: [10, 24, 32], seed: 7 },
  { id: 'batting-2', name: 'Over the Fence', pitches: 12, mix: [0.5, 0.35], pace: 0.9, derby: true, stars: [3, 6, 9], seed: 19 },
];

/** Seconds from the pitcher's hand to the plate. */
export const TRAVEL: Record<PitchKind, number> = { fast: 0.62, change: 0.95, lob: 1.3 };
/** Seconds from the tap to the bat reaching the plate. */
export const SWING_T = 0.12;
/** How far off (seconds, either way) still earns each result. */
export const WINDOWS = { homer: 0.035, triple: 0.055, double: 0.078, single: 0.105, foul: 0.16 };

export type Grade = 'homer' | 'triple' | 'double' | 'single' | 'foul' | 'miss' | 'take';

export type BattingEvent =
  | { type: 'windup' }
  | { type: 'pitch'; kind: PitchKind }
  | { type: 'swing' }
  | { type: 'outcome'; grade: Grade; bases: number; feet: number; late: boolean; streak: number }
  | { type: 'done' };

export interface BattingResult {
  stars: number;
  score: number;
  bases: number;
  homers: number;
  lines: { label: string; value: string }[];
}

/** What a swing is worth when the bat is `error` seconds off the ball (negative is early). */
export function gradeSwing(error: number): Grade {
  const e = Math.abs(error);
  if (e <= WINDOWS.homer) return 'homer';
  if (e <= WINDOWS.triple) return 'triple';
  if (e <= WINDOWS.double) return 'double';
  if (e <= WINDOWS.single) return 'single';
  if (e <= WINDOWS.foul) return 'foul';
  return 'miss';
}

const BASES: Record<Grade, number> = { homer: 4, triple: 3, double: 2, single: 1, foul: 0, miss: 0, take: 0 };
const FEET: Record<Grade, [number, number]> = { homer: [340, 430], triple: [262, 318], double: [185, 250], single: [80, 160], foul: [40, 90], miss: [0, 0], take: [0, 0] };

export class BattingGame {
  phase: 'windup' | 'pitch' | 'result' | 'complete' = 'windup';
  pitch = 0;
  kind: PitchKind = 'change';
  /** Seconds this pitch takes, and how long it has been in the air. */
  travel = 1;
  t = 0;
  /** Time (in the pitch) the bat will reach the plate, once swung. */
  swingAt: number | null = null;
  bases = 0;
  homers = 0;
  hits = 0;
  streak = 0;
  bestStreak = 0;
  longest = 0;
  last: { grade: Grade; feet: number; late: boolean } | null = null;
  result: BattingResult | null = null;
  private deck: PitchKind[] = [];
  private wait = 0;
  private rng: Rng;
  private events: BattingEvent[] = [];

  constructor(readonly round: BattingRound) {
    this.rng = new Rng(round.seed);
    this.reset();
  }

  reset(seed = this.round.seed): void {
    this.rng = new Rng(seed);
    const { pitches, mix } = this.round;
    const fast = Math.round(pitches * mix[0]);
    const change = Math.round(pitches * mix[1]);
    this.deck = Array.from({ length: pitches }, (_, i) => (i < fast ? 'fast' : i < fast + change ? 'change' : 'lob'));
    for (let i = pitches - 1; i > 0; i--) {
      const j = this.rng.int(0, i + 1);
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
    this.pitch = 0;
    this.bases = this.homers = this.hits = this.streak = this.bestStreak = this.longest = 0;
    this.last = null;
    this.result = null;
    this.events = [];
    this.windup();
  }

  drainEvents(): BattingEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** 0 at the pitcher's hand, 1 at the plate (and past it if nobody swings). */
  get progress(): number {
    return this.phase === 'pitch' ? this.t / this.travel : this.phase === 'result' ? 1 : 0;
  }

  /** Seconds until the pitcher lets go (while winding up). */
  get windupLeft(): number {
    return this.phase === 'windup' ? this.wait : 0;
  }

  private windup(): void {
    this.phase = 'windup';
    this.wait = this.rng.range(1.0, 1.6);
    this.swingAt = null;
    this.kind = this.deck[this.pitch];
    this.travel = TRAVEL[this.kind] * this.round.pace;
    this.events.push({ type: 'windup' });
  }

  /** Tap: swing. Only counts once the ball is on its way, and only once a pitch. */
  swing(): void {
    if (this.phase !== 'pitch' || this.swingAt !== null) return;
    this.swingAt = this.t + SWING_T;
    this.events.push({ type: 'swing' });
  }

  step(dt: number): void {
    if (this.phase === 'complete') return;
    if (this.phase === 'windup') {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.phase = 'pitch';
        this.t = 0;
        this.events.push({ type: 'pitch', kind: this.kind });
      }
      return;
    }
    if (this.phase === 'pitch') {
      this.t += dt;
      if (this.swingAt !== null && this.t >= this.swingAt) this.settle(gradeSwing(this.swingAt - this.travel), this.swingAt > this.travel);
      else if (this.swingAt === null && this.t > this.travel + 0.25) this.settle('take', false);
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0) {
      this.pitch++;
      if (this.pitch >= this.round.pitches) this.finish();
      else this.windup();
    }
  }

  private settle(grade: Grade, late: boolean): void {
    const bases = BASES[grade];
    const feet = Math.round(this.rng.range(FEET[grade][0], FEET[grade][1]));
    if (bases > 0) {
      this.hits++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.bases += bases;
      this.longest = Math.max(this.longest, feet);
      if (grade === 'homer') this.homers++;
    } else this.streak = 0;
    this.last = { grade, feet, late };
    this.events.push({ type: 'outcome', grade, bases, feet, late, streak: this.streak });
    this.phase = 'result';
    this.wait = grade === 'homer' ? 2.3 : bases > 0 ? 1.7 : 1.1;
  }

  private finish(): void {
    const r = this.round;
    const measure = r.derby ? this.homers : this.bases;
    const stars = measure >= r.stars[2] ? 3 : measure >= r.stars[1] ? 2 : measure >= r.stars[0] ? 1 : 0;
    this.result = {
      stars,
      score: r.derby ? this.homers * 400 + (this.bases - this.homers * 4) * 20 : this.bases * 100 + this.homers * 100,
      bases: this.bases,
      homers: this.homers,
      lines: [
        { label: 'Hits', value: `${this.hits} of ${r.pitches}` },
        { label: 'Over the fence', value: String(this.homers) },
        { label: 'Longest', value: this.longest ? `${this.longest} ft` : 'none' },
      ],
    };
    this.phase = 'complete';
    this.events.push({ type: 'done' });
  }
}
