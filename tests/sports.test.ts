import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { BATTING_ROUNDS, BattingGame, gradeSwing, SWING_T, WINDOWS } from '../src/games/sports/batting';
import { BALL_R, COURT_W, HOOPS_ROUNDS, HoopsGame, RIM, SPOTS, type HoopsEvent } from '../src/games/sports/hoops';
import { alongRoute, CATCH_R, FIELD, hangTime, PASSING_ROUNDS, PassingGame, routeLength, routePoints, type PassingEvent, type RouteName } from '../src/games/sports/passing';
import { AIM_R, HALF, NET_H, REACH, VOLLEY_ROUNDS, VolleyGame, type VolleyEvent } from '../src/games/sports/volley';

const DT = 1 / 60;
/** The phase as plain text: these loops step the game, so TypeScript's narrowing would be wrong. */
const ph = (g: { phase: string }): string => g.phase;

/* ------------------------------------------------------------------------------------------ */
describe('Barn Hoops', () => {
  /** One shot from a spot, played to the end: did it go in, and was it a swish? */
  function shot(spot: number, deg: number, power: number): { made: boolean; swish: boolean } {
    const g = new HoopsGame(HOOPS_ROUNDS[0]);
    g.spot = spot;
    const a = (deg * Math.PI) / 180;
    g.shoot(Math.cos(a), Math.sin(a), power);
    let made = false;
    let swish = false;
    for (let i = 0; i < 600 && g.phase === 'flight'; i++) {
      g.step(DT);
      for (const e of g.drainEvents()) if (e.type === 'make') { made = true; swish = e.swish; }
    }
    return { made, swish };
  }

  it('can be made from every spot, with room for error, and swished', () => {
    SPOTS.forEach((_, spot) => {
      let makes = 0;
      let swishes = 0;
      for (let deg = 40; deg <= 80; deg += 2) for (let p = 0; p <= 1.0001; p += 0.02) {
        const r = shot(spot, deg, p);
        if (r.made) makes++;
        if (r.swish) swishes++;
      }
      expect(makes, `spot ${spot} makes`).toBeGreaterThan(14);
      expect(swishes, `spot ${spot} swishes`).toBeGreaterThan(3);
    });
  });

  it('scores on an ordinary arc from every spot, with a thumb-sized window to find it', () => {
    // The joystick: 56 px of travel past a 6 px dead zone, with a response curve of 1.25.
    const power = (px: number): number => Math.pow((px - 6) / 50, 1.25);
    SPOTS.forEach((_, spot) => {
      for (const deg of [55, 60, 65]) {
        let px = 0;
        for (let d = 6; d <= 56; d += 0.5) if (shot(spot, deg, power(d)).made) px += 0.5;
        expect(px, `spot ${spot} at ${deg} degrees`).toBeGreaterThanOrEqual(8);
      }
    });
  });

  it('misses when thrown at the floor or over the backboard', () => {
    expect(shot(2, 5, 0.3).made).toBe(false);
    expect(shot(0, 60, 1).made).toBe(false);
  });

  it('keeps the hoop on the court and the far spots worth three', () => {
    expect(RIM.x + RIM.half).toBeLessThan(COURT_W);
    expect(RIM.half * 2).toBeGreaterThan(BALL_R * 2 + 8);
    expect(SPOTS.map((s) => s.points)).toEqual([2, 2, 2, 3, 3]);
    for (let i = 1; i < SPOTS.length; i++) expect(SPOTS[i].x).toBeLessThan(SPOTS[i - 1].x);
  });

  it('Around the Barn is two balls from each of five spots', () => {
    const g = new HoopsGame(HOOPS_ROUNDS[0]);
    const spots: number[] = [];
    for (let n = 0; n < 40 && g.phase !== 'complete'; n++) {
      spots.push(g.spot);
      g.shoot(1, 0.1, 0.2);
      for (let i = 0; i < 900 && ph(g) !== 'aim' && ph(g) !== 'complete'; i++) g.step(DT);
    }
    expect(spots).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(g.result).toMatchObject({ stars: 0, makes: 0, shots: 10 });
  });

  it('gives stars for makes, and a swish is worth one more', () => {
    const g = new HoopsGame(HOOPS_ROUNDS[0]);
    // Find a make from each spot once, then use it for both balls.
    const found = SPOTS.map((_, spot) => {
      for (let deg = 50; deg <= 78; deg += 1) for (let p = 0.05; p <= 1; p += 0.01) if (shot(spot, deg, p).swish) return { deg, p };
      throw new Error(`no swish from spot ${spot}`);
    });
    const events: HoopsEvent[] = [];
    while (g.phase !== 'complete') {
      const f = found[g.spot];
      const a = (f.deg * Math.PI) / 180;
      g.shoot(Math.cos(a), Math.sin(a), f.p);
      for (let i = 0; i < 900 && ph(g) !== 'aim' && ph(g) !== 'complete'; i++) {
        g.step(DT);
        events.push(...g.drainEvents());
      }
    }
    expect(g.result!.makes).toBe(10);
    expect(g.result!.stars).toBe(3);
    expect(g.points).toBe(3 * 2 * 2 + 2 * 3 * 2 + 10);
    expect(events.filter((e) => e.type === 'spot').length).toBe(4);
  });

  it('Beat the Buzzer starts its clock on the first shot and counts a ball already in the air', () => {
    const g = new HoopsGame(HOOPS_ROUNDS[1]);
    for (let i = 0; i < 120; i++) g.step(DT);
    expect(g.timeLeft).toBe(60);
    g.shoot(1, 0.1, 0.2);
    for (let i = 0; i < 60 * 59.5; i++) g.step(DT);
    expect(g.phase).toBe('aim');
    let deg = 0;
    let p = 0;
    search: for (deg = 50; deg <= 78; deg++) for (p = 0.05; p <= 1; p += 0.01) if (shot(0, deg, p).made) break search;
    const a = (deg * Math.PI) / 180;
    g.shoot(Math.cos(a), Math.sin(a), p);
    for (let i = 0; i < 600 && g.phase !== 'complete'; i++) g.step(DT);
    expect(g.phase).toBe('complete');
    expect(g.makes).toBe(1);
  });
});

/* ------------------------------------------------------------------------------------------ */
describe('Barn Hoops, learning the range', () => {
  it('a miss says short, long or low, and the last shot stays up to adjust from until you move', () => {
    for (const [deg, power, how] of [[55, 0.12, 'short'], [55, 1, 'long'], [20, 1, 'low']] as const) {
      const g = new HoopsGame(HOOPS_ROUNDS[0]);
      const a = (deg * Math.PI) / 180;
      g.shoot(Math.cos(a), Math.sin(a), power);
      const ev: HoopsEvent[] = [];
      for (let i = 0; i < 600 && !ev.some((e) => e.type === 'miss'); i++) {
        g.step(DT);
        ev.push(...g.drainEvents());
      }
      expect(ev.find((e) => e.type === 'miss')).toEqual({ type: 'miss', how });
      expect(g.lastShot?.power).toBe(power);
      // The second ball from here, then on to the next spot.
      for (let i = 0; i < 600 && g.phase !== 'aim'; i++) g.step(DT);
      g.shoot(Math.cos(a), Math.sin(a), power);
      for (let i = 0; i < 900 && g.spot === 0; i++) g.step(DT);
      expect(g.lastShot).toBeNull();
    }
  });
});

/* ------------------------------------------------------------------------------------------ */
describe('Arena Volleyball', () => {
  /** Plays a whole game with a rule for where to stand relative to the mark on the sand. */
  function play(round: number, stand: (g: VolleyGame, n: number) => number | null): { g: VolleyGame; events: VolleyEvent[] } {
    const g = new VolleyGame(VOLLEY_ROUNDS[round]);
    const events: VolleyEvent[] = [];
    let n = 0;
    for (let i = 0; i < 60 * 600 && g.phase !== 'complete'; i++) {
      const want = g.landingX < 0 ? stand(g, n) : -110;
      const move = want === null ? 0 : Math.max(-1, Math.min(1, (want - g.you.x) / 6));
      g.step(DT, move);
      for (const e of g.drainEvents()) {
        events.push(e);
        if (e.type === 'hit' && e.by === 'you') n++;
      }
    }
    return { g, events };
  }

  it('is lost by standing still', () => {
    const { g } = play(0, () => null);
    expect(g.result).toMatchObject({ won: false, stars: 0 });
    expect(g.score.them).toBe(5);
  });

  it('the friendly game can be won just by getting under the ball every time', () => {
    expect(play(0, (v) => v.landingX).g.result!.won).toBe(true);
  });

  it('is mastered by sending it away from them: that gives up fewer points than standing under it', () => {
    /** A player a step off the mark now and then, over many different games. */
    const conceded = (place: boolean) => {
      let them = 0;
      for (let seed = 1; seed <= 24; seed++) {
        const g = new VolleyGame(VOLLEY_ROUNDS[1]);
        g.reset(seed * 7919);
        const slip = new Rng(seed);
        let mark = 0;
        let off = 0;
        let wait = 0;
        for (let i = 0; i < 60 * 600 && g.phase !== 'complete'; i++) {
          if (g.landingX !== mark) {
            mark = g.landingX;
            off = slip.range(-7, 7);
            wait = 0.2;
          }
          wait -= DT;
          const side = place ? (g.them.x > 110 ? 0.8 : -0.8) * AIM_R : 0;
          const want = wait > 0 ? g.you.x : mark < 0 ? mark + side + off : -110;
          g.step(DT, Math.max(-1, Math.min(1, (want - g.you.x) / 6)));
        }
        them += g.score.them;
      }
      return them / 24;
    };
    const placing = conceded(true);
    expect(placing).toBeLessThan(1.5);
    expect(conceded(false)).toBeGreaterThan(placing * 1.5);
  });

  it('shows where the return will land, and that is where it lands', () => {
    for (const o of [-0.8, 0, 0.8]) {
      const g = new VolleyGame(VOLLEY_ROUNDS[0]);
      let shown: number | null = null;
      for (let i = 0; i < 60 * 30; i++) {
        const want = g.landingX < 0 ? g.landingX - o * AIM_R : g.you.x;
        const mark = g.returnX;
        g.step(DT, Math.max(-1, Math.min(1, (want - g.you.x) / 6)));
        if (g.drainEvents().some((e) => e.type === 'hit' && e.by === 'you')) {
          shown = mark;
          break;
        }
      }
      expect(shown, `o=${o}`).not.toBeNull();
      // Nobody home over there: let it drop.
      for (let i = 0; i < 60 * 5 && !g.drainEvents().some((e) => e.type === 'point'); i++) {
        g.them.x = 1000;
        g.step(DT, 0);
      }
      expect(Math.abs(g.ball.x - shown!), `o=${o}`).toBeLessThan(8);
    }
  });

  it('rewards placing the ball: long then short pulls them out of position', () => {
    const steady = play(1, (v) => v.landingX);
    const placed = play(1, (v, n) => v.landingX + (n % 2 ? 0.85 : -0.85) * REACH);
    expect(placed.g.result!.won).toBe(true);
    const rallies = (ev: VolleyEvent[]) => ev.filter((e) => e.type === 'point' && e.to === 'you').reduce((a, e) => a + (e.type === 'point' ? e.rally : 0), 0) / Math.max(1, ev.filter((e) => e.type === 'point' && e.to === 'you').length);
    expect(rallies(placed.events)).toBeLessThan(rallies(steady.events));
  });

  it('every return clears the net and lands in, wherever the ball meets you', () => {
    for (let o = -0.9; o <= 0.9001; o += 0.1) {
      const g = new VolleyGame(VOLLEY_ROUNDS[0]);
      const ev: VolleyEvent[] = [];
      let cleared = true;
      let mine = false;
      for (let i = 0; i < 60 * 30; i++) {
        const want = g.landingX < 0 ? g.landingX - o * REACH : g.you.x;
        const before = g.ball.x;
        g.step(DT, Math.max(-1, Math.min(1, (want - g.you.x) / 6)));
        const got = g.drainEvents();
        ev.push(...got);
        if (got.some((e) => e.type === 'hit' && e.by === 'you')) mine = true;
        if (mine && before < 0 && g.ball.x >= 0 && g.ball.y < NET_H + 8) cleared = false;
        if (mine && got.some((e) => e.type === 'point' || (e.type === 'hit' && e.by === 'them'))) break;
      }
      expect(mine, `o=${o.toFixed(1)} reached`).toBe(true);
      expect(cleared, `o=${o.toFixed(1)} cleared the net`).toBe(true);
      expect(ev.some((e) => e.type === 'point' && e.why === 'out'), `o=${o.toFixed(1)} in`).toBe(false);
    }
    expect(HALF).toBeGreaterThan(188);
  });

  it('hits back hard a ball sent straight to them, and has to run for one that is placed', () => {
    const hard = (ev: VolleyEvent[]) => ev.filter((e) => e.type === 'hit' && e.by === 'them' && e.hard).length;
    const theirs = (ev: VolleyEvent[]) => ev.filter((e) => e.type === 'hit' && e.by === 'them').length;
    const steady = play(1, (v) => v.landingX).events;
    const placed = play(1, (v, n) => v.landingX + (n % 2 ? 0.6 : -0.6) * REACH).events;
    expect(hard(steady) / theirs(steady)).toBeGreaterThan(0.6);
    expect(hard(placed) / Math.max(1, theirs(placed))).toBeLessThan((hard(steady) / theirs(steady)) * 0.75);
  });

  it('gives more stars the fewer points you give away', () => {
    const { g } = play(0, (v) => v.landingX);
    const { you, them } = g.score;
    expect(you).toBe(5);
    expect(g.result!.stars).toBe(them <= VOLLEY_ROUNDS[0].allow[0] ? 3 : them <= VOLLEY_ROUNDS[0].allow[1] ? 2 : 1);
  });
});

/* ------------------------------------------------------------------------------------------ */
describe('Batting Practice', () => {
  /** Swings every pitch `error` seconds off the plate (0 is dead on). null never swings. */
  function bat(round: number, error: number | null): BattingGame {
    const g = new BattingGame(BATTING_ROUNDS[round]);
    for (let i = 0; i < 60 * 120 && g.phase !== 'complete'; i++) {
      if (error !== null && g.phase === 'pitch' && g.swingAt === null && g.t + DT / 2 >= g.travel + error - SWING_T) g.swing();
      g.step(DT);
    }
    return g;
  }

  it('grades a swing by how close it is to the plate, early or late alike', () => {
    expect(gradeSwing(0)).toBe('homer');
    expect(gradeSwing(-WINDOWS.homer + 0.001)).toBe('homer');
    expect(gradeSwing(0.05)).toBe('triple');
    expect(gradeSwing(-0.07)).toBe('double');
    expect(gradeSwing(0.1)).toBe('single');
    expect(gradeSwing(-0.15)).toBe('foul');
    expect(gradeSwing(0.3)).toBe('miss');
  });

  it('dead-on timing clears the fence every pitch, in both rounds', () => {
    const a = bat(0, 0);
    expect(a.homers).toBe(10);
    expect(a.result).toMatchObject({ stars: 3, bases: 40 });
    expect(bat(1, 0).result).toMatchObject({ stars: 3, homers: 12 });
  });

  it('a tenth of a second off still puts the ball in play', () => {
    const g = bat(0, 0.1);
    expect(g.hits).toBe(10);
    expect(g.homers).toBe(0);
    // Ten singles: on base every time, which is one star and no more.
    expect(g.result!.stars).toBe(1);
  });

  it('pitches the same set in a new order each go, so it is the timing that gets learned', () => {
    const order = (seed: number) => {
      const g = new BattingGame(BATTING_ROUNDS[0]);
      g.reset(seed);
      const kinds: string[] = [];
      let n = -1;
      for (let i = 0; i < 60 * 120 && g.phase !== 'complete'; i++) {
        if (g.phase === 'pitch' && g.pitch !== n) {
          n = g.pitch;
          kinds.push(g.kind);
        }
        g.step(DT);
      }
      return kinds;
    };
    const a = order(1);
    const b = order(2);
    expect(a).toHaveLength(10);
    expect(a).not.toEqual(b);
    expect([...a].sort()).toEqual([...b].sort());
    expect([...a].sort().join()).toBe('change,change,change,change,fast,fast,fast,fast,lob,lob');
  });

  it('never swinging is ten strikes and no stars', () => {
    const g = bat(0, null);
    expect(g.result).toMatchObject({ stars: 0, bases: 0 });
    expect(g.pitch).toBe(10);
  });

  it('Over the Fence only counts home runs', () => {
    const g = bat(1, 0.08);
    expect(g.hits).toBe(12);
    expect(g.result).toMatchObject({ stars: 0, homers: 0 });
  });

  it('throws fastballs, changeups and the odd lob, and a swing before the pitch does not count', () => {
    const kinds = new Set<string>();
    const g = new BattingGame(BATTING_ROUNDS[0]);
    g.swing();
    expect(g.swingAt).toBe(null);
    for (let i = 0; i < 60 * 120 && g.phase !== 'complete'; i++) {
      g.step(DT);
      for (const e of g.drainEvents()) if (e.type === 'pitch') kinds.add(e.kind);
    }
    expect([...kinds].sort()).toEqual(['change', 'fast', 'lob']);
  });
});

/* ------------------------------------------------------------------------------------------ */
describe('Go Long', () => {
  const ROUTES: RouteName[] = ['go', 'out', 'slant', 'post', 'curl', 'corner'];

  /** Where to throw so the ball and receiver `i` arrive together, `after` seconds into the play. */
  function lead(g: PassingGame, i: number, after: number): { x: number; y: number } {
    const r = g.receivers[i];
    let p = alongRoute(r.route, after * g.round.speed);
    for (let k = 0; k < 8; k++) p = alongRoute(r.route, (after + hangTime(p.x, p.y)) * g.round.speed);
    return p;
  }

  function run(round: number, choose: (g: PassingGame) => { x: number; y: number } | null, at = 1.2): { g: PassingGame; events: PassingEvent[] } {
    const g = new PassingGame(PASSING_ROUNDS[round]);
    const events: PassingEvent[] = [];
    for (let i = 0; i < 60 * 240 && g.phase !== 'complete'; i++) {
      if (g.phase === 'live' && g.t >= at) {
        const to = choose(g);
        if (to) g.throwTo(to.x, to.y);
      }
      g.step(DT);
      events.push(...g.drainEvents());
    }
    return { g, events };
  }

  it('keeps every route on the lawn', () => {
    for (const r of ROUTES) for (const sx of [-82, 82]) {
      const pts = routePoints(r, sx);
      expect(pts[0]).toEqual({ x: sx, y: FIELD.line });
      for (const p of pts) {
        expect(Math.abs(p.x), `${r} x`).toBeLessThan(FIELD.halfW - 6);
        expect(p.y, `${r} y`).toBeLessThan(FIELD.length - 6);
      }
      expect(routeLength(pts)).toBeGreaterThan(150);
    }
  });

  it('a ball thrown where the receiver is going is caught; thrown where they are, it is not', () => {
    const g = new PassingGame(PASSING_ROUNDS[0]);
    while (ph(g) !== 'live') g.step(DT);
    for (let i = 0; i < 30; i++) g.step(DT);
    const here = { x: g.receivers[0].x, y: g.receivers[0].y };
    const there = lead(g, 0, 0.5);
    expect(Math.hypot(there.x - here.x, there.y - here.y)).toBeGreaterThan(CATCH_R * 1.5);
    g.throwTo(here.x, here.y);
    const ev: PassingEvent[] = [];
    while (ph(g) === 'air') { g.step(DT); ev.push(...g.drainEvents()); }
    expect(ev.some((e) => e.type === 'catch')).toBe(false);
    // And it says why, to lead them more next time.
    expect(ev.find((e) => e.type === 'drop')).toEqual({ type: 'drop', receiver: 0, miss: 'behind' });
  });

  it('leading a receiver wins the round, and every play has someone a dog cannot cover', () => {
    for (const round of [0, 1]) {
      // Try both receivers and a few moments; take the first throw no dog will be near.
      const { g, events } = run(round, (v) => {
        for (const after of [0, 0.3, 0.6]) for (const i of [0, 1]) {
          const to = lead(v, i, v.t + after);
          if (after > 0) continue;
          const T = hangTime(to.x, to.y);
          const clear = v.round.dogs.every((_, d) => { const p = v.dogAt(d, v.clock + T); return Math.hypot(p.x - to.x, p.y - to.y) > 40; });
          if (clear) return to;
        }
        return null;
      }, 0.6);
      expect(g.result!.stars, `round ${round}`).toBe(3);
      expect(events.filter((e) => e.type === 'pick').length).toBe(0);
    }
  });

  it('a ball that comes down by a dog belongs to the dog', () => {
    const g = new PassingGame(PASSING_ROUNDS[0]);
    while (ph(g) !== 'live') g.step(DT);
    // Solve for where the dog will be when the ball arrives.
    let p = g.dogAt(0);
    for (let k = 0; k < 8; k++) p = g.dogAt(0, g.clock + hangTime(p.x, p.y));
    g.throwTo(p.x, p.y);
    const ev: PassingEvent[] = [];
    while (ph(g) === 'air') { g.step(DT); ev.push(...g.drainEvents()); }
    expect(ev.some((e) => e.type === 'pick')).toBe(true);
    expect(g.catches).toBe(0);
  });

  it('holding the ball too long ends the play, and never throwing earns nothing', () => {
    const { g, events } = run(0, () => null);
    expect(events.filter((e) => e.type === 'late').length).toBe(8);
    expect(g.result).toMatchObject({ stars: 0, catches: 0 });
  });

  it('a catch in the end zone is a touchdown and scores the most', () => {
    const g = new PassingGame(PASSING_ROUNDS[0]);
    while (ph(g) !== 'live') g.step(DT);
    const ev: PassingEvent[] = [];
    // The first play sends the left receiver deep on a go route.
    for (let i = 0; i < 600 && ph(g) === 'live'; i++) {
      const to = lead(g, 0, g.t);
      const T = hangTime(to.x, to.y);
      const dog = g.dogAt(0, g.clock + T);
      if (to.y >= FIELD.endZone && Math.hypot(dog.x - to.x, dog.y - to.y) > 40) g.throwTo(to.x, to.y);
      g.step(DT);
    }
    while (ph(g) === 'air') { g.step(DT); ev.push(...g.drainEvents()); }
    expect(ev.find((e) => e.type === 'catch')).toMatchObject({ touchdown: true, points: 20 });
  });
});
