import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/content/activities';
import { Rng } from '../src/core/math';
import { BANK_X, bedAt, BOOT_X, CAST_MAX, CAST_MIN, FAR_X, FISHING_ROUNDS, FishingGame, SPECIES, weight, type Fish, type FishingEvent, type FishingRound, type Species } from '../src/games/fishing/fishing';

const DT = 1 / 60;
/** The phase as plain text: these loops step the game, so TypeScript's narrowing would be wrong. */
const ph = (g: FishingGame): string => g.phase;

/** Step until something is true (or time runs out), collecting what happened. */
function until(g: FishingGame, done: () => boolean, max = 60): FishingEvent[] {
  const events: FishingEvent[] = [];
  for (let t = 0; t < max && !done(); t += DT) {
    g.step(DT);
    events.push(...g.drainEvents());
  }
  return events;
}

/** Where to put the worm for a fish: ahead of it, at its depth (on the bed for a catfish). */
function spotFor(f: Fish): { x: number; d: number } {
  const def = SPECIES[f.species];
  const x = f.x + f.dir * (def.shy ? def.shy + 30 : 20);
  return { x, d: f.species === 'catfish' ? bedAt(x) : f.species === 'bass' ? f.d + 26 : f.d };
}

/** Cast for one kind of fish until one of them takes the worm (the bobber is under). */
function hookUp(g: FishingGame, species: Species): Fish {
  for (let tries = 0; tries < 40; tries++) {
    const f = g.fish.find((q) => q.species === species && q.state === 'cruise' && q.wary <= 0);
    if (!f) {
      until(g, () => false, 1);
      continue;
    }
    const at = spotFor(f);
    g.press(at.x, at.d);
    g.release();
    until(g, () => ph(g) === 'bite' || (ph(g) === 'wait' && g.suitor !== null && g.suitor.species !== species), 7);
    if (ph(g) === 'bite' && g.suitor?.species === species) return g.suitor;
    // Someone else got there first, or nobody came: lift the worm and try again.
    if (ph(g) === 'bite') until(g, () => ph(g) !== 'bite', 3);
  }
  throw new Error(`no ${species} would bite`);
}

interface Angler {
  /** Seconds to answer the bobber, and to answer the fish on the line. */
  react: number;
  fightReact: number;
  /** Eases off when the fish runs. */
  easesOff: boolean;
}

/** A whole round played the way a person would: biggest fish first, hook set on the bite, reel between runs. */
function play(round: FishingRound, a: Angler): FishingGame {
  const g = new FishingGame(round);
  const rng = new Rng(round.seed * 7 + 3);
  let t = 0;
  let biteAt = -1;
  let releaseAt = -1;
  let holdAt = -1;
  let waited = 0;
  while (ph(g) !== 'complete' && t < 900) {
    if (ph(g) === 'ready' || (ph(g) === 'wait' && !g.suitor && waited > 5)) {
      const about = g.fish.filter((f) => f.state === 'cruise' && f.wary <= 0);
      const aim = [...about].sort((p, q) => q.oz - p.oz)[0];
      if (aim) {
        const at = spotFor(aim);
        g.press(at.x, at.d);
        g.release();
        waited = 0;
      }
    } else if (ph(g) === 'wait') {
      waited += DT;
      biteAt = -1;
    } else if (ph(g) === 'bite') {
      if (biteAt < 0) biteAt = t + a.react + rng.range(0, 0.06);
      if (t >= biteAt) {
        g.press(0, 0);
        biteAt = releaseAt = holdAt = -1;
      }
    }
    g.step(DT);
    for (const e of g.drainEvents()) if (e.type === 'surge' && a.easesOff) releaseAt = t + a.fightReact;
    if (ph(g) === 'fight') {
      if (releaseAt >= 0 && t >= releaseAt) {
        g.release();
        releaseAt = -1;
      }
      if (g.mode === 'rest' && !g.holding) {
        if (holdAt < 0) holdAt = t + a.fightReact;
        if (t >= holdAt) {
          g.press(0, 0);
          holdAt = -1;
        }
      }
    }
    t += DT;
  }
  return g;
}

const KEEN: Angler = { react: 0.22, fightReact: 0.22, easesOff: true };

describe('Creek Fishing', () => {
  it('has a round for each challenge on the board', () => {
    const board = ACTIVITIES.find((a) => a.id === 'fishing')!;
    expect(board.challenges.map((c) => c.id)).toEqual(FISHING_ROUNDS.map((r) => r.id));
    for (const r of FISHING_ROUNDS) {
      expect(r.stars[0]).toBeLessThan(r.stars[1]);
      expect(r.stars[1]).toBeLessThan(r.stars[2]);
      expect(r.worms).toBeGreaterThan(0);
    }
  });

  it('weighs a stringer in pounds and ounces', () => {
    expect(weight(9)).toBe('9 oz');
    expect(weight(16)).toBe('1 lb');
    expect(weight(93)).toBe('5 lb 13 oz');
    expect(weight(0)).toBe('0 oz');
  });

  it('plays the same way every time', () => {
    const a = play(FISHING_ROUNDS[0], KEEN);
    const b = play(FISHING_ROUNDS[0], KEEN);
    expect(a.result).toEqual(b.result);
    expect(a.catches.length).toBeGreaterThan(0);
  });

  it('drops the worm where it was tapped, inside the water', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    g.press(-500, 9999);
    expect(g.hook.x).toBe(CAST_MIN);
    expect(g.hook.to).toBeLessThan(bedAt(CAST_MIN));
    until(g, () => ph(g) === 'wait' && g.hook.d >= g.hook.to, 6);
    g.press(5000, -40);
    expect(g.hook.x).toBe(CAST_MAX);
    expect(g.hook.to).toBeGreaterThan(0);
    // A cast costs nothing: only a fish (or the boot) takes a worm.
    expect(g.worms).toBe(FISHING_ROUNDS[0].worms);
  });

  it('nobody chases a worm on its way down', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    const cat = g.fish.find((f) => f.species === 'catfish')!;
    const at = spotFor(cat);
    g.press(at.x, at.d);
    g.release();
    for (let t = 0; t < 8 && g.hook.d < g.hook.to; t += DT) {
      g.step(DT);
      expect(g.suitor).toBeNull();
    }
    expect(g.hook.d).toBe(g.hook.to);
  });

  it('keeps every fish in the water', () => {
    const g = new FishingGame(FISHING_ROUNDS[1]);
    const rng = new Rng(5);
    for (let i = 0; i < 60 * 90; i++) {
      // Casting about at random stirs them up: spooked fish, lookers, takers.
      if (i % 240 === 0 && (ph(g) === 'ready' || ph(g) === 'wait')) {
        g.press(rng.range(BANK_X, FAR_X), rng.range(0, 240));
        g.release();
      }
      const was = new Map(g.fish.map((f) => [f.id, f.x]));
      g.step(DT);
      for (const f of g.fish) {
        // Nothing moves in a blink, whatever just happened to it.
        if (was.has(f.id)) expect(Math.abs(f.x - was.get(f.id)!), `${f.species} ${f.state}`).toBeLessThan(4);
        expect(f.d, f.species).toBeLessThanOrEqual(bedAt(f.x) + 0.001);
        expect(f.d, f.species).toBeGreaterThan(0);
        expect(f.x, f.species).toBeGreaterThanOrEqual(BANK_X);
        expect(f.x, f.species).toBeLessThanOrEqual(FAR_X + 40);
      }
      if (ph(g) === 'complete') break;
    }
  });

  it('a tap while a fish is only looking scares it off, and keeps the worm', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    const f = g.fish.find((q) => q.species === 'bluegill')!;
    const at = spotFor(f);
    g.press(at.x, at.d);
    g.release();
    until(g, () => g.suitor !== null, 20);
    const looker = g.suitor!;
    expect(looker).not.toBeNull();
    g.press(at.x, at.d);
    g.release();
    expect(g.drainEvents().some((e) => e.type === 'pulled')).toBe(true);
    expect(looker.state).toBe('flee');
    expect(g.suitor).toBeNull();
    expect(g.worms).toBe(FISHING_ROUNDS[0].worms);
  });

  it('a bobber left under too long costs the worm, and the fish is still down there', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    const f = hookUp(g, 'bluegill');
    const worms = g.worms;
    const events = until(g, () => ph(g) !== 'bite', 3);
    expect(events).toContainEqual({ type: 'lost', why: 'stolen', species: 'bluegill' });
    expect(g.worms).toBe(worms - 1);
    expect(g.fish).toContain(f);
    expect(g.ounces).toBe(0);
  });

  it('a reel held through a bass run snaps the line', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    const bass = hookUp(g, 'bass');
    const worms = g.worms;
    g.press(0, 0);
    expect(ph(g)).toBe('fight');
    const events = until(g, () => ph(g) !== 'fight', 30);
    expect(events).toContainEqual({ type: 'lost', why: 'snap', species: 'bass' });
    expect(g.worms).toBe(worms - 1);
    // It is still in the hole, but it will not look at a worm for a while.
    expect(g.fish).toContain(bass);
    expect(bass.wary).toBeGreaterThan(8);
    // And it swims off from where it broke free.
    const x = bass.x;
    g.step(DT);
    expect(Math.abs(bass.x - x)).toBeLessThan(4);
  });

  it('a line left slack lets a bluegill throw the hook', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    hookUp(g, 'bluegill');
    g.press(0, 0);
    g.release();
    const events = until(g, () => ph(g) !== 'fight', 30);
    expect(events).toContainEqual({ type: 'lost', why: 'thrown', species: 'bluegill' });
  });

  it('easing off on the runs lands the big ones', () => {
    for (const species of ['bass', 'catfish'] as const) {
      const g = new FishingGame(FISHING_ROUNDS[0]);
      const f = hookUp(g, species);
      const worms = g.worms;
      g.press(0, 0);
      let release = -1;
      for (let t = 0; t < 90 && ph(g) === 'fight'; t += DT) {
        g.step(DT);
        for (const e of g.drainEvents()) if (e.type === 'surge') release = t + 0.2;
        if (release >= 0 && t >= release) {
          g.release();
          release = -1;
        }
        if (g.mode === 'rest' && !g.holding) g.press(0, 0);
      }
      expect(ph(g), species).toBe('land');
      expect(g.landed).toEqual({ species, oz: f.oz, kept: true });
      expect(g.ounces).toBe(f.oz);
      expect(g.worms).toBe(worms - 1);
      // The big fish are all there are: this one is on the stringer, and no other comes along.
      until(g, () => false, 30);
      expect(g.fish.some((q) => q.species === species)).toBe(false);
    }
  });

  it('more little fish come along after one is caught', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    const before = g.fish.filter((f) => f.species === 'bluegill').length;
    hookUp(g, 'bluegill');
    g.press(0, 0);
    until(g, () => ph(g) !== 'fight', 30);
    // Small enough to crank straight in.
    expect(ph(g)).toBe('land');
    expect(g.fish.filter((f) => f.species === 'bluegill').length).toBe(before - 1);
    until(g, () => false, 10);
    expect(g.fish.filter((f) => f.species === 'bluegill').length).toBe(before);
  });

  it('a bobber landing on a bass sends it off', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    const bass = g.fish.find((f) => f.species === 'bass')!;
    until(g, () => bass.x > CAST_MIN + 10 && bass.x < CAST_MAX - 10, 60);
    g.press(bass.x, bass.d);
    g.release();
    const events = until(g, () => ph(g) === 'wait', 2);
    expect(events).toContainEqual({ type: 'spook', id: bass.id });
    expect(bass.state).toBe('flee');
  });

  it('the boot takes a worm that lands on it, once', () => {
    const g = new FishingGame(FISHING_ROUNDS[0]);
    // Wait for the bed to be clear so no catfish beats the boot to it.
    until(g, () => g.fish.every((f) => f.species !== 'catfish' || Math.abs(f.x - BOOT_X) > 90), 60);
    g.press(BOOT_X, 999);
    g.release();
    until(g, () => ph(g) === 'bite', 6);
    expect(ph(g)).toBe('bite');
    expect(g.suitor).toBeNull();
    g.press(0, 0);
    g.release();
    expect(g.landed).toEqual({ species: 'boot', oz: 0, kept: false });
    expect(g.worms).toBe(FISHING_ROUNDS[0].worms - 1);
    expect(g.boot).toBe(false);
    expect(g.ounces).toBe(0);
  });

  it('Keepers Only puts back anything under a pound', () => {
    const g = new FishingGame(FISHING_ROUNDS[1]);
    hookUp(g, 'sunfish');
    g.press(0, 0);
    until(g, () => ph(g) !== 'fight', 30);
    expect(g.landed?.kept).toBe(false);
    expect(g.ounces).toBe(0);
    expect(g.catches).toHaveLength(1);
  });

  it('ends when the worms are gone, and counts the stringer', () => {
    for (const round of FISHING_ROUNDS) {
      const g = play(round, KEEN);
      expect(ph(g), round.id).toBe('complete');
      expect(g.worms).toBe(0);
      const r = g.result!;
      expect(r.ounces).toBe(g.catches.reduce((n, c) => n + (c.kept ? c.oz : 0), 0));
      expect(r.score).toBe(r.ounces);
      // No worm is unaccounted for: each one caught something or was lost.
      expect(g.catches.length + g.lost).toBe(round.worms);
    }
  });

  it('three stars are there for an angler who goes after the big fish, and not for one who never eases off', () => {
    for (const round of FISHING_ROUNDS) {
      const keen = play(round, KEEN).result!;
      expect(keen.stars, round.id).toBe(3);
      const heavy = play(round, { ...KEEN, easesOff: false }).result!;
      expect(heavy.stars, round.id).toBeLessThan(2);
      // Everything in the hole at its heaviest, with every worm landing something: the top mark is within reach but not by much.
      expect(round.stars[2]).toBeGreaterThan(round.stars[1] * 1.3);
    }
  });
});
