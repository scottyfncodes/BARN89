import { describe, expect, it } from 'vitest';
import { PRIMARY_GAME } from '../src/content/hatday';
import { Game } from '../src/games/kitten/game';
import { LEVELS } from '../src/games/kitten/levels';
import { PLAYER_RADIUS } from '../src/games/kitten/player';
import { MOW_LEVELS } from '../src/games/mower/levels';
import { RACK_W, WOOD_ROUNDS, WoodGame } from '../src/games/woodpile/woodpile';
import { Homestead } from '../src/hub/homestead';
import { ROUNDS_STAR_TIMES, ROUNDS_TASKS } from '../src/hub/missions';
import { NavGrid } from '../src/world/navgrid';
import { sharedWorld } from '../src/world/shared';
import { HerdBot } from './bot';
import { mowBot } from './mowBot';

/**
 * Hat Day asks for at least a star in every challenge of five games, so none of them may be out
 * of reach for a casual player, and two stars should be within reach of a decent kid. These bots
 * play the way people do: aiming for the right moment and missing it by a reaction error,
 * steering with a wobbly thumb, pausing to read the card.
 */
const DT = 1 / 60;
const shared = sharedWorld();

/** Reaction error, in seconds: how far a tap lands from the moment it was meant for. */
const DECENT_KID = 0.07;
const CASUAL = 0.1;
/** Someone who has the timing down. */
const SHARP = 0.028;

/** Woodpile as a person plays it: tap for the sweet spot and the gap, off by about `sigma` seconds. */
function woodpile(round: (typeof WOOD_ROUNDS)[number], sigma: number, seed: number, spotRotten = 0.6) {
  const g = new WoodGame(round);
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
  let err: number | null = null;
  let tossIt: boolean | null = null;
  let phase = '';
  for (let i = 0; i < 60 * 400 && g.phase !== 'complete'; i++) {
    if (g.phase !== phase) {
      err = null;
      tossIt = null;
      phase = g.phase;
    }
    if (g.phase === 'ready' || g.phase === 'aim') {
      // Not everyone spots a rotten log; the ones they miss crumble when chopped.
      if (tossIt === null) tossIt = g.log.punky && rand() < spotRotten;
      if (tossIt) g.toss();
      else {
        const v = round.meter * 2;
        if (err === null) err = gauss() * sigma * v;
        const at = Math.min(0.995, Math.max(0.005, g.sweet + g.meterDir * err));
        if (Math.abs(g.meter - at) <= v * DT * 0.51) {
          g.tap();
          err = null;
        }
      }
    } else if (g.phase === 'slide' && g.slider) {
      const v = round.slide;
      if (err === null) err = gauss() * sigma * v;
      const at = Math.min(RACK_W - g.slider.w - 1, Math.max(g.slideLo(g.slider.w) + 1, g.rowRight + g.slider.dir * err));
      if (Math.abs(g.slider.x - at) <= v * DT * 0.51) {
        g.tap();
        err = null;
      }
    }
    g.step(DT);
  }
  return g;
}

/** Morning Rounds on foot, in the order given, at `pace` of full speed, stopping `pause` seconds after each chore. */
function rounds(order: string[], pace: number, pause: number) {
  const nav = new NavGrid(shared.world, 16, PLAYER_RADIUS);
  const h = new Homestead(shared, { explorer: 'natalie', ornaments: [], discoveries: [], huntFound: [] });
  h.startRounds();
  const tasks = order.map((id) => ROUNDS_TASKS.find((t) => t.id === id)!);
  let i = 0;
  let wait = 0;
  let path: { x: number; y: number }[] | null = null;
  for (let f = 0; f < 60 * 300; f++) {
    const t = tasks[i];
    const p = h.player;
    let input = { moveX: 0, moveY: 0, whistle: false, treat: false };
    let act = false;
    wait -= DT;
    if (wait <= 0) {
      if (Math.hypot(t.x - p.x, t.y - p.y) < 40) act = h.action?.kind === 'task';
      else {
        path ??= nav.findPath(p, t, 40000);
        while (path && path.length > 1 && Math.hypot(path[0].x - p.x, path[0].y - p.y) < 20) path.shift();
        const g = path?.[0] ?? t;
        const l = Math.hypot(g.x - p.x, g.y - p.y) || 1;
        input = { ...input, moveX: ((g.x - p.x) / l) * pace, moveY: ((g.y - p.y) / l) * pace };
      }
    }
    h.step(input, DT, act);
    for (const e of h.drainEvents()) {
      if (e.type === 'task') {
        i++;
        path = null;
        wait = pause;
      }
      if (e.type === 'roundsDone') return e;
    }
  }
  return null;
}

/** Every order the six chores can be done in (eggs before the kitchen). */
function orders(left = ROUNDS_TASKS.map((t) => t.id as string), done: string[] = []): string[][] {
  if (!left.length) return [done];
  return left.filter((id) => id !== 'kitchen' || done.includes('eggs')).flatMap((id) => orders(left.filter((x) => x !== id), [...done, id]));
}

describe('Hat Day difficulty', () => {
  it('covers every Hat Day game', () => {
    // Kitten Cowgirl, Morning Rounds and the hunt can't be failed: finishing is a star.
    // Yard Boss and Woodpile have a clock, so they're the ones checked hardest below.
    expect(Object.values(PRIMARY_GAME).sort()).toEqual(['hunt', 'kitten', 'mower', 'rounds', 'woodpile']);
  });

  it('Woodpile: a casual player finishes every round within a few tries', () => {
    for (const r of WOOD_ROUNDS) {
      let finished = 0;
      for (let seed = 1; seed <= 20; seed++) if (woodpile(r, CASUAL, seed * 104729).result?.finished) finished++;
      expect(finished, r.id).toBeGreaterThanOrEqual(10);
    }
  });

  it('Woodpile: a decent kid can get two stars on every round', () => {
    for (const r of WOOD_ROUNDS) {
      let two = 0;
      for (let seed = 1; seed <= 20; seed++) if ((woodpile(r, DECENT_KID, seed * 104729).result?.stars ?? 0) >= 2) two++;
      expect(two, r.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('Woodpile: three stars still take sharp play', () => {
    for (const r of WOOD_ROUNDS) expect(woodpile(r, DECENT_KID, 7).result?.stars, r.id).toBeLessThan(3);
  });

  it('Woodpile: three stars are there for a sharp player on every round', () => {
    for (const r of WOOD_ROUNDS) {
      let three = 0;
      for (let seed = 1; seed <= 20; seed++) if (woodpile(r, SHARP, seed * 104729).result?.stars === 3) three++;
      expect(three, r.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('Yard Boss: the sloppiest driver still finishes every lawn, and a wobbly one gets two stars', () => {
    for (const l of MOW_LEVELS) {
      const sloppy = mowBot(l, 22, 400, 0.6);
      expect(sloppy.result?.finished, `${l.id} in ${sloppy.elapsed.toFixed(0)}s`).toBe(true);
      expect(sloppy.elapsed, l.id).toBeLessThan(l.timeLimit * 0.85);
      expect(mowBot(l, 30, 400, 0.35).result?.stars, l.id).toBeGreaterThanOrEqual(2);
    }
  }, 30000);

  it('Kitten Cowgirl: a slow, hesitant herder finishes both levels with two stars', () => {
    for (const l of LEVELS) {
      const g = new Game(l);
      const bot = new HerdBot(g);
      let t = 0;
      while (g.phase === 'playing' && t < 900) {
        const inp = bot.next(DT);
        // Three-quarter speed, and standing still a quarter of the time.
        const idle = (t % 8) / 8 < 0.25;
        g.step(idle ? { ...inp, moveX: 0, moveY: 0 } : { ...inp, moveX: inp.moveX * 0.75, moveY: inp.moveY * 0.75 }, DT);
        t += DT;
      }
      expect(g.phase, l.id).toBe('celebrating');
      expect(g.result?.stars, `${l.id} in ${t.toFixed(0)}s`).toBeGreaterThanOrEqual(2);
    }
  }, 60000);

  it("Morning Rounds: two stars in any sensible order, even taking it easy", () => {
    const orders = [
      ['eggs', 'donkeys', 'dogs', 'flowers', 'cats', 'kitchen'],
      ['eggs', 'flowers', 'dogs', 'donkeys', 'cats', 'kitchen'],
      ['cats', 'flowers', 'donkeys', 'dogs', 'eggs', 'kitchen'],
    ];
    for (const o of orders) {
      const easy = rounds(o, 0.9, 1);
      expect(easy?.type === 'roundsDone' && easy.seconds, o.join()).toBeLessThanOrEqual(ROUNDS_STAR_TIMES[1]);
      const slow = rounds(o, 0.8, 1.5);
      expect(slow?.type === 'roundsDone' && slow.stars, o.join()).toBeGreaterThanOrEqual(1);
    }
  }, 30000);

  it('Morning Rounds: three stars take a good route as well as quick feet', () => {
    // Every eighth order is plenty to tell the routes apart.
    const times = orders().filter((_, i) => i % 8 === 0).map((o) => {
      const e = rounds(o, 1, 0.3);
      return e?.type === 'roundsDone' ? e.seconds : Infinity;
    });
    const three = times.filter((t) => t <= ROUNDS_STAR_TIMES[0]).length;
    expect(three).toBeGreaterThan(0);
    expect(three).toBeLessThan(times.length / 2);
  }, 60000);
});
