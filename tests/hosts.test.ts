import { describe, expect, it } from 'vitest';
import { ACTIVITIES, activity, companion, hostFor, hostNames, hosts, onlooker, type GameId } from '../src/content/activities';
import { FAMILY_ORDER, type FamilyId } from '../src/content/cast';
import { GRANDPA_CHEER, GRANDPA_RAIN, GRANDPA_THANKS } from '../src/content/explorers';
import { CLEAR, Sky, type Weather, weatherAt, weatherPlan } from '../src/content/sky';
import { CREEK_SPOT, SPORTS, SPORT_SPOTS } from '../src/hub/family';
import { Homestead } from '../src/hub/homestead';
import { sharedWorld } from '../src/world/shared';

// Who runs what, and what Grandpa says when it finally rains.

const DT = 1 / 60;
const shared = sharedWorld();
const still = { moveX: 0, moveY: 0, whistle: false, treat: false };
const as = (explorer: FamilyId) => new Homestead(shared, { explorer, ornaments: [], discoveries: [], huntFound: [] });
const npc = (h: Homestead, who: FamilyId) => h.npcs.find((n) => n.who === who)!;

describe('whose game it is', () => {
  it('goes to the right people', () => {
    const want: Partial<Record<GameId, FamilyId[]>> = {
      fishing: ['jason'],
      batting: ['jason', 'jay'],
      passing: ['jay', 'jason'],
      volley: ['natalie', 'megan'],
      hoops: ['natalie'],
      putt: ['grandpa'],
    };
    for (const [id, who] of Object.entries(want)) expect(hosts(activity(id as GameId)), id).toEqual(who);
    expect(hostNames(activity('volley'))).toBe('Natalie and Mom');
    expect(hostNames(activity('batting'))).toBe('Dad and Jay');
  });

  it('Dad comes fishing with everyone else', () => {
    for (const c of activity('fishing').challenges) for (const who of FAMILY_ORDER) expect(companion(c.id, who), who).toBe(who === 'jason' ? 'jay' : 'jason');
  });

  it('nobody plays opposite themselves, and the two who run a game are both in it', () => {
    for (const id of ['hoops', 'volley', 'batting'] as const) {
      const a = activity(id);
      for (const c of a.challenges)
        for (const who of FAMILY_ORDER) {
          const other = companion(c.id, who);
          expect(other, `${c.id} ${who}`).not.toBe(who);
          if (!a.also) continue;
          expect(hosts(a)).toContain(other);
          expect([who, other, onlooker(c.id, who)]).toEqual(expect.arrayContaining(hosts(a)));
        }
    }
    expect(companion('volley-1', 'jay')).toBe('natalie');
    expect(companion('volley-2', 'jay')).toBe('megan');
    expect(companion('batting-1', 'natalie')).toBe('jason');
    expect(companion('batting-2', 'natalie')).toBe('jay');
    expect(companion('hoops-1', 'megan')).toBe('natalie');
  });

  it('when one of a pair is exploring, the other one asks', () => {
    expect(hostFor(activity('volley'), 'natalie')).toBe('megan');
    expect(hostFor(activity('batting'), 'jason')).toBe('jay');
    expect(hostFor(activity('passing'), 'jay')).toBe('jason');
    expect(hostFor(activity('fishing'), 'jason')).toBe('jason');
    for (const a of ACTIVITIES) expect(hostFor(a, 'grandpa')).toBe(a.who);
  });

  it('Dad and Jay practise all three sports together', () => {
    expect([...SPORTS].sort()).toEqual(['baseball', 'football', 'soccer']);
    expect(Object.keys(SPORT_SPOTS).sort()).toEqual(['jason', 'jay']);
    const h = as('natalie');
    h.teleport(2100, 2900);
    const seen = new Set<string>();
    for (let i = 0; i < 900 * 60 && seen.size < 3; i++) {
      h.step(still, DT, false);
      if (h.family.sport?.phase === 'play') seen.add(h.family.sport.sport);
    }
    expect(seen.size).toBe(3);
  });

  it('Dad goes down to the creek; walking up to him there is fishing, and the woodpile stays open', () => {
    const h = as('natalie');
    h.teleport(2100, 2900);
    const dad = npc(h, 'jason');
    const there = () => dad.stop.id === 'creek' && !dad.target && !dad.outing;
    let i = 0;
    for (; i < 900 * 60 && !there(); i++) h.step(still, DT, false);
    expect(there()).toBe(true);
    expect(Math.hypot(dad.x - CREEK_SPOT.x, dad.y - CREEK_SPOT.y)).toBeLessThan(3);
    h.teleport(dad.x - 40, dad.y);
    for (let k = 0; k < 20; k++) h.step(still, DT, false);
    expect(h.nearStation?.id).toBe('fishing');
    const wood = activity('woodpile');
    expect(h.stationPos(wood)).toEqual(wood.station);
    h.teleport(wood.station.x, wood.station.y + 40);
    for (let k = 0; k < 20; k++) h.step(still, DT, false);
    expect(h.nearStation?.id).toBe('woodpile');
  });
});

describe('Grandpa and the weather', () => {
  const RAIN: Weather = { ...CLEAR, kind: 'rain', cloud: 0.9, rain: 0.55, wet: 0.6 };
  /** Stand beside Grandpa through some weather; how many times each thing was said. */
  function listen(h: Homestead, w: Weather, seconds: number, said: Map<string, number> = new Map()): Map<string, number> {
    let last: unknown = null;
    for (let i = 0; i < seconds * 60; i++) {
      h.weather = w;
      const g = npc(h, 'grandpa');
      if (i % 30 === 0) h.teleport(g.x + 60, g.y + 40);
      h.step(still, DT, false);
      if (h.grandpaSays && h.grandpaSays !== last) said.set(h.grandpaSays.text, (said.get(h.grandpaSays.text) ?? 0) + 1);
      last = h.grandpaSays;
    }
    return said;
  }

  it('gives thanks for rain after a dry stretch, once', () => {
    const h = as('natalie');
    expect(listen(h, CLEAR, 90).has(GRANDPA_RAIN)).toBe(false);
    expect(listen(h, RAIN, 120).get(GRANDPA_RAIN)).toBe(1);
  });

  it('says nothing about it when it was wet already, or snowing, or storming, or never dry', () => {
    for (const before of [{ ...CLEAR, wet: 0.5 }, { ...CLEAR, snow: 0.5, cover: 0.5 }]) {
      const h = as('natalie');
      listen(h, before, 90);
      expect(listen(h, RAIN, 30).has(GRANDPA_RAIN)).toBe(false);
    }
    for (const now of [{ ...CLEAR, snow: 0.55 }, { ...CLEAR, kind: 'cloudy' as const, cloud: 0.7 }, { ...RAIN, kind: 'storm' as const, rain: 1, storm: 1 }]) {
      const h = as('natalie');
      listen(h, CLEAR, 90);
      expect(listen(h, now, 30).has(GRANDPA_RAIN)).toBe(false);
    }
    expect(listen(as('natalie'), RAIN, 30).has(GRANDPA_RAIN)).toBe(false);
  });

  it('waits until you are close enough to hear, and lets it go once the rain has passed', () => {
    const h = as('natalie');
    listen(h, CLEAR, 90);
    const far = (w: Weather, s: number) => {
      h.teleport(600, 2300);
      for (let i = 0; i < s * 60; i++) {
        h.weather = w;
        h.step(still, DT, false);
        expect(h.grandpaSays?.text).not.toBe(GRANDPA_RAIN);
      }
    };
    far(RAIN, 10);
    expect(listen(h, RAIN, 5).get(GRANDPA_RAIN)).toBe(1);
    const h2 = as('natalie');
    listen(h2, CLEAR, 90);
    h2.teleport(600, 2300);
    for (let i = 0; i < 600; i++) {
      h2.weather = RAIN;
      h2.step(still, DT, false);
    }
    expect(listen(h2, CLEAR, 30).has(GRANDPA_RAIN)).toBe(false);
  });

  it('comes up now and then over a long real day of weather, and only in the rain', () => {
    // Real plans, second by second: the first dry stretch to end in rain, then every third.
    for (const seed of [1, 7, 42]) {
      const plan = weatherPlan(seed, 2 * 3600);
      const h = as('natalie');
      // The watching half on its own, a second at a time: two hours of play would be slow.
      const watch = h as unknown as { watchForRain(dt: number): void; rainDue: boolean };
      let due = 0;
      let rains = 0;
      let was = false;
      for (let t = 0; t < 2 * 3600; t++) {
        h.weather = weatherAt(plan, t);
        const raining = h.weather.rain > 0.35;
        if (raining && !was) rains++;
        was = raining;
        watch.watchForRain(1);
        if (watch.rainDue) {
          expect(h.weather.rain).toBeGreaterThan(0.05);
          due++;
          watch.rainDue = false;
        }
      }
      expect(rains).toBeGreaterThan(2);
      expect(due).toBeGreaterThan(0);
      expect(due).toBeLessThanOrEqual(Math.ceil(rains / 3));
    }
  });

  it('is rarely thankful out loud, only on a fine day, and never preachy', () => {
    const h = as('natalie');
    h.phase = 'afternoon';
    const said = listen(h, CLEAR, 600);
    const thanks = GRANDPA_THANKS.reduce((n, t) => n + (said.get(t) ?? 0), 0);
    expect(thanks).toBe(1);
    for (const t of said.keys()) expect([...GRANDPA_CHEER, ...GRANDPA_THANKS]).toContain(t);
    const grey = as('natalie');
    const g = listen(grey, { ...CLEAR, kind: 'cloudy', cloud: 0.7 }, 300);
    for (const t of GRANDPA_THANKS) expect(g.has(t)).toBe(false);
    for (const t of [GRANDPA_RAIN, ...GRANDPA_THANKS]) {
      expect(t.length).toBeLessThan(45);
      expect(t).not.toMatch(/—/);
    }
  });

  it('a sky held at rain with the web address was never dry', () => {
    const h = as('natalie');
    const sky = new Sky(new Date(2026, 5, 10, 12), '?weather=rain');
    expect(listen(h, sky.weather, 20).has(GRANDPA_RAIN)).toBe(false);
  });
});
