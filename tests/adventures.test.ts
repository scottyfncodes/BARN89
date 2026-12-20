import { describe, expect, it } from 'vitest';
import { ADVENTURES, ALL_FINDS, DONE_LINES, FINDS, FLOWER_JAR, KEEPSAKES, playmates, towerStones, type AdvEnv } from '../src/content/adventures';
import { CLEAR, type Weather } from '../src/content/sky';
import { TRACKS, TRACKS_WET } from '../src/content/wildlife';
import { normalize } from '../src/core/save';
import { PLAYER_RADIUS } from '../src/games/kitten/player';
import { DONKEY_SPOT, HENS_SPOT, PUPS_SPOT } from '../src/hub/family';
import { Homestead, NPC_ROUTINES, type HubEvent } from '../src/hub/homestead';
import { NavGrid } from '../src/world/navgrid';
import { sharedWorld } from '../src/world/shared';

const DT = 1 / 60;
const still = { moveX: 0, moveY: 0, whistle: false, treat: false };

const shared = sharedWorld();

function hub(opts: Partial<ConstructorParameters<typeof Homestead>[1]> = {}): Homestead {
  return new Homestead(shared, { explorer: 'natalie', ornaments: [], discoveries: [], huntFound: [], ...opts });
}

function run(h: Homestead, seconds: number, act = false, alt = false): HubEvent[] {
  const out: HubEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    h.step(still, DT, act && i === 0, alt && i === 0);
    out.push(...h.drainEvents());
  }
  return out;
}

/** The explorer off somewhere quiet, out of everybody's way. */
function away(h: Homestead): void {
  h.teleport(2100, 2900);
}

const nav = new NavGrid(shared.world, 16, PLAYER_RADIUS);
const start = { x: 1180, y: 1100 };

function reach(label: string, p: { x: number; y: number }, within = 24): void {
  const spot = nav.isWalkable(p.x, p.y) ? p : nav.nearestWalkable(p.x, p.y, 6);
  expect(spot, `${label} has no walkable spot`).not.toBeNull();
  expect(Math.hypot(spot!.x - p.x, spot!.y - p.y), `${label} too far from walkable ground`).toBeLessThan(within);
  expect(nav.reachable(start, spot!), `${label} unreachable`).toBe(true);
}

describe('where the kids play', () => {
  it('puts every adventure where the kids can walk to it, and what they make on open ground', () => {
    for (const a of ADVENTURES) {
      reach(`${a.id} natalie`, a.stand.natalie);
      reach(`${a.id} jay`, a.stand.jay);
      reach(`${a.id} grandpa`, { x: a.at.x + 74, y: a.at.y + 52 }, 40);
      for (const [i, w] of (a.wander ?? []).entries()) reach(`${a.id} wander ${i}`, w);
      if (a.deliver) reach(`${a.id} deliver`, { x: a.deliver.x, y: a.deliver.y + 22 });
      if (KEEPSAKES[a.id]) expect(shared.world.isFree(a.at.x, a.at.y, 8), `${a.id} sits in something`).toBe(true);
    }
    expect(shared.world.isFree(FLOWER_JAR.x, FLOWER_JAR.y, 6)).toBe(true);
  });

  it("gives Grandpa's animal stops somewhere to stand", () => {
    reach('hens', HENS_SPOT);
    reach('donkeys', DONKEY_SPOT);
    reach('pups', PUPS_SPOT);
  });
});

describe("Natalie and Jay's adventures", () => {
  const env = (o: Partial<Omit<AdvEnv, 'weather'>> & { weather?: Partial<Weather> } = {}): AdvEnv => ({ phase: 'afternoon', season: 'summer', ...o, weather: { ...CLEAR, ...o.weather } });
  const ids = (e: AdvEnv) => ADVENTURES.filter((a) => a.when(e)).map((a) => a.id);

  it('pick things the day suits', () => {
    expect(ids(env())).toContain('rockTower');
    expect(ids(env())).not.toContain('leafPile');
    expect(ids(env({ season: 'autumn' }))).toContain('leafPile');
    expect(ids(env({ season: 'winter' }))).not.toContain('flowers');
    expect(ids(env({ phase: 'night' }))).toContain('fireflies');
    expect(ids(env({ phase: 'night', season: 'winter' }))).not.toContain('fireflies');
    expect(ids(env({ weather: { wet: 0.6, rain: 0.1 } }))).toContain('puddles');
    expect(ids(env({ weather: { wet: 0.6, rain: 0.1 } }))).not.toContain('dirtArt');
    expect(ids(env({ season: 'winter', weather: { snow: 0.6, cover: 0.5 } }))).toContain('snow');
    // Something to do any day of the year (cold nights, they're indoors).
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const)
      for (const phase of ['morning', 'afternoon', 'golden'] as const) expect(ids(env({ season, phase })).length, `${season} ${phase}`).toBeGreaterThan(0);
  });

  it('go out with whichever of them is not the one exploring', () => {
    expect(playmates('natalie')).toEqual(['jay']);
    expect(playmates('jay')).toEqual(['natalie']);
    expect(playmates('grandpa')).toEqual(['natalie', 'jay']);
  });

  it('keep their words free of em dashes', () => {
    for (const a of ADVENTURES) {
      const words = [a.ask, a.join, a.grandpa, ...Object.values(a.hello), ...a.chatter.map((c) => c[1]), ...Object.values(a.solo).flat()];
      for (const w of words) expect(w.includes('\u2014'), `${a.id}: ${w}`).toBe(false);
    }
    for (const k of Object.values(KEEPSAKES)) for (const w of [k!.name, k!.label, ...k!.lines]) expect(w.includes('\u2014')).toBe(false);
    for (const w of Object.values(DONE_LINES)) expect(w!.includes('\u2014')).toBe(false);
  });

  it('happen by themselves: walk over, play a while, leave something behind', () => {
    const h = hub({ explorer: 'grandpa' });
    away(h);
    const kids = () => h.npcs.filter((n) => n.who === 'natalie' || n.who === 'jay');
    expect(h.family.startAdventure(h.npcs, 'fort')).toBe(true);
    expect(kids().every((n) => n.outing === 'adventure')).toBe(true);
    expect(h.family.says[0]?.text).toBe(ADVENTURES.find((a) => a.id === 'fort')!.ask);
    const events = run(h, 140);
    expect(h.family.adv).toBeNull();
    expect(h.keep.made.fort).toBe(1);
    expect(h.keepsakeSpots().map((q) => q.id)).toContain('fort');
    expect(events.some((e) => e.type === 'made' && e.id === 'fort')).toBe(true);
    // Back to their own business after.
    expect(kids().every((n) => n.outing !== 'adventure')).toBe(true);
  });

  it('stop to say hello when you walk up, then get back to it; and you can join in', () => {
    const h = hub();
    away(h);
    h.family.startAdventure(h.npcs, 'rockTower');
    run(h, 40);
    const a = h.family.adv!;
    expect(a.phase).toBe('play');
    const jay = h.npcs.find((n) => n.who === 'jay')!;
    h.teleport(jay.x + 40, jay.y + 20);
    run(h, 0.5);
    expect(a.greeted).toBe(true);
    expect(h.family.says.some((b) => b.who === 'jay' && b.text === a.def.hello.natalie)).toBe(true);
    const t0 = a.t;
    run(h, 2);
    expect(a.t).toBe(t0);
    // Done saying hello: back to building, you watching or not.
    run(h, 5);
    expect(a.t).toBeGreaterThan(t0);
    expect(h.action?.kind === 'join' || h.alt?.kind === 'join').toBe(true);
    const joinBig = h.action?.kind === 'join';
    const ev = run(h, 0.1, joinBig, !joinBig);
    expect(ev.some((e) => e.type === 'join')).toBe(true);
    expect(a.joined).toBe(true);
    run(h, 60);
    // Your rock went on too: one more than the kids would have managed alone.
    expect(h.keep.made.rockTower).toBe(2);
    expect(towerStones(2)).toBe(4);
  });

  it('get called off, not abandoned, when the explorer starts a game', () => {
    const h = hub();
    away(h);
    h.family.startAdventure(h.npcs, 'dirtArt');
    run(h, 2);
    h.mission = { kind: 'hunt' } as never;
    run(h, 0.2);
    expect(h.family.adv).toBeNull();
    expect(h.npcs.every((n) => n.outing !== 'adventure')).toBe(true);
    h.mission = null;
  });

  it('bring Grandpa over for a look now and then', () => {
    let visits = 0;
    for (let seed = 0; seed < 6; seed++) {
      const h = hub();
      away(h);
      // A different moment each time round.
      h.family.advT = 1e9;
      run(h, seed * 3.7);
      for (let tries = 0; !h.family.startAdventure(h.npcs, 'rockTower') && tries < 600; tries++) run(h, 0.1);
      const adv = () => h.family.adv;
      let came = false;
      for (let i = 0; i < 90 * 60 && adv(); i++) {
        h.step(still, DT, false);
        h.drainEvents();
        if (adv()?.grandpa === 'there') came = true;
      }
      if (came) visits++;
    }
    expect(visits).toBeGreaterThan(0);
  });

  it('leave flowers for Grandpa, and he finds them', () => {
    const h = hub();
    away(h);
    h.family.startAdventure(h.npcs, 'flowers');
    run(h, 150);
    expect(h.keep.made.flowers).toBe(1);
    expect(h.keepsakeSpots().some((q) => q.id === 'flowers')).toBe(true);
  });

  it('draw in the dirt, and the rain smooths it away', () => {
    const h = hub({ keepsakes: { made: { dirtArt: 1 }, art: true, finds: [] } });
    away(h);
    expect(h.keepsakeSpots().some((q) => q.id === 'dirtArt')).toBe(true);
    h.weather = { ...CLEAR, kind: 'rain', rain: 0.8, wet: 0.7, cloud: 0.8 };
    const ev = run(h, 0.2);
    expect(h.keep.art).toBe(false);
    expect(ev.some((e) => e.type === 'washed')).toBe(true);
  });

  it('build a snowman that lasts as long as the snow', () => {
    const h = hub({ season: 'winter' });
    away(h);
    h.weather = { ...CLEAR, kind: 'rain', cloud: 0.75, snow: 0.6, cover: 0.8 };
    h.family.startAdventure(h.npcs, 'snow');
    run(h, 90);
    expect(h.keepsakeSpots().some((q) => q.id === 'snow')).toBe(true);
    h.weather = { ...CLEAR };
    run(h, 0.2);
    expect(h.keepsakeSpots().some((q) => q.id === 'snow')).toBe(false);
  });

  it('bring home something new for the nature shelf, one of each', () => {
    const h = hub({ season: 'autumn' });
    away(h);
    for (let i = 0; i < 5; i++) {
      for (let tries = 0; !h.family.startAdventure(h.npcs, 'collect') && tries < 600; tries++) run(h, 0.1);
      expect(h.family.adv?.def.id).toBe('collect');
      for (let k = 0; k < 1200 && h.family.adv; k++) run(h, 0.1);
      expect(h.family.adv).toBeNull();
      h.family.advT = 1e9;
    }
    expect(h.keep.finds.length).toBe(FINDS.autumn.length);
    expect(new Set(h.keep.finds).size).toBe(h.keep.finds.length);
    expect(h.keep.finds.every((id) => ALL_FINDS.some((f) => f.id === id))).toBe(true);
  });

  it('lets you add a rock to the tower, up to seven stones', () => {
    const h = hub({ keepsakes: { made: { rockTower: 4 }, art: false, finds: [] } });
    h.family.advT = 1e9;
    h.teleport(268, 2300);
    run(h, 0.2);
    const pressed = h.action?.kind === 'keepsake';
    expect(pressed || h.alt?.kind === 'keepsake').toBe(true);
    const ev = run(h, 0.2, pressed, !pressed);
    expect(ev.some((e) => e.type === 'keepsake')).toBe(true);
    expect(h.keep.made.rockTower).toBe(5);
    expect(towerStones(5)).toBe(7);
    run(h, 0.2);
    // It's as tall as it gets: nothing more to add.
    expect(h.action?.kind !== 'keepsake' && h.alt?.kind !== 'keepsake').toBe(true);
  });
});

describe('tracks in the mud', () => {
  it('turn up after rain, where you can walk to them', () => {
    for (const t of TRACKS) reach(t.name, t, 30);
    const h = hub();
    h.family.advT = 1e9;
    const t = TRACKS[0];
    h.teleport(t.x, t.y + 10);
    run(h, 0.2);
    const has = () => h.action?.kind === 'tracks' || h.alt?.kind === 'tracks';
    expect(has()).toBe(false);
    h.weather = { ...CLEAR, wet: TRACKS_WET + 0.1 };
    run(h, 0.2);
    expect(has()).toBe(true);
  });
});

describe('saving what they made', () => {
  it('keeps keepsakes tidy from older or odd saves', () => {
    expect(normalize({}).keepsakes).toEqual({ made: {}, art: false, finds: [] });
    const s = normalize({ keepsakes: { made: { rockTower: 3, fort: -2, nope: 'x', drawing: 2.7 }, art: 'yes', finds: ['acorn', 'acorn', 7, 'pecan'] } });
    expect(s.keepsakes.made).toEqual({ rockTower: 3 });
    expect(s.keepsakes.art).toBe(false);
    expect(s.keepsakes.finds).toEqual(['acorn', 'pecan']);
  });
});

describe("Grandpa's rounds", () => {
  const visit = (stop: string, seconds = 30) => {
    const h = hub();
    h.family.advT = 1e9;
    away(h);
    const g = h.npcs.find((n) => n.who === 'grandpa')!;
    const s = NPC_ROUTINES.grandpa.find((x) => x.id === stop)!;
    g.stop = s;
    g.target = null;
    g.x = g.px = s.at.x;
    g.y = g.py = s.at.y;
    g.stayT = 999;
    return { h, g, seconds };
  };

  it('scatters feed for the hens', () => {
    const { h } = visit('hens');
    let fed = false;
    for (let i = 0; i < 30 * 60 && !fed; i++) {
      h.step(still, DT, false);
      h.drainEvents();
      fed = !!h.flock.feed;
    }
    expect(fed).toBe(true);
  });

  it('calls a donkey over to the fence', () => {
    const { h } = visit('donkeys');
    let came = false;
    for (let i = 0; i < 40 * 60 && !came; i++) {
      h.step(still, DT, false);
      h.drainEvents();
      came = h.donkeys.some((d) => d.state === 'come' || d.state === 'greet');
    }
    expect(came).toBe(true);
  });
});
