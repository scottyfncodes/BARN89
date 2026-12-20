import { describe, expect, it } from 'vitest';
import { dist, Rng } from '../src/core/math';
import { weatherAt, type Phase, type Weather } from '../src/content/sky';
import { COOP_DOOR, Flock, MAX_EGGS, type FlockEvent, type FlockInput, type Mover } from '../src/hub/chickens';
import { CHICKEN_RUN } from '../src/world/ranch';
import { sharedWorld } from '../src/world/shared';

const shared = sharedWorld();
const DT = 1 / 60;
const SUN: Weather = weatherAt([{ kind: 'sunny', start: 0, end: 1e9, rainbow: false }], 10);
const STORM: Weather = { ...SUN, kind: 'storm', cloud: 1, rain: 1, storm: 1, wet: 1 };

function flock(seed = 7): Flock {
  return new Flock(shared.world, shared.nav, new Rng(seed));
}

function input(over: Partial<FlockInput> = {}): FlockInput {
  return { people: [], dogs: [], grandpa: null, phase: 'afternoon' as Phase, weather: SUN, ...over };
}

function run(f: Flock, seconds: number, inp: FlockInput | (() => FlockInput)): FlockEvent[] {
  const out: FlockEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) out.push(...f.update(DT, typeof inp === 'function' ? inp() : inp));
  return out;
}

describe('the chickens', () => {
  it('has the rooster and five hens', () => {
    const f = flock();
    expect(f.hens.filter((h) => h.rooster)).toHaveLength(1);
    expect(f.hens).toHaveLength(6);
  });

  it('wander, peck and scratch on their own, and stay out of the trees', () => {
    const f = flock();
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 90; i++) {
      f.update(DT, input());
      for (const h of f.hens) seen.add(h.state);
    }
    expect(seen.has('peck')).toBe(true);
    expect(seen.has('walk')).toBe(true);
    expect(seen.has('scratch')).toBe(true);
    for (const h of f.hens) {
      expect(shared.world.isFree(h.x, h.y, 4), `hen stuck at ${Math.round(h.x)},${Math.round(h.y)}`).toBe(true);
      expect(dist(h, CHICKEN_RUN)).toBeLessThan(CHICKEN_RUN.r + 320);
    }
  });

  it('lay an egg now and then, never more than a few lying about', () => {
    const f = flock();
    const ev = run(f, 600, input());
    expect(ev.filter((e) => e.type === 'lay').length).toBeGreaterThan(0);
    expect(f.eggs.length).toBeLessThanOrEqual(MAX_EGGS);
    const e = f.eggs[0];
    f.takeEgg(e);
    expect(f.eggs).not.toContain(e);
  });

  it('go in to roost at night and in a storm, and come back out after', () => {
    const f = flock();
    run(f, 40, input({ phase: 'night' }));
    for (const h of f.hens) expect(h.state).toBe('roost');
    expect(run(f, 5, input({ phase: 'night' })).some((e) => e.type === 'lay')).toBe(false);
    run(f, 2, input());
    expect(f.hens.every((h) => h.state !== 'roost')).toBe(true);
    const g = flock(3);
    run(g, 40, input({ weather: STORM }));
    expect(g.hens.every((h) => h.state === 'roost' && dist(h, COOP_DOOR) < 1)).toBe(true);
  });

  it('crow when morning comes', () => {
    const f = flock();
    run(f, 1, input({ phase: 'night' }));
    const ev = run(f, 3, input({ phase: 'morning' }));
    expect(ev.some((e) => e.type === 'crow')).toBe(true);
  });

  it('scatter from a dog running through, and settle again', () => {
    const f = flock();
    run(f, 2, input());
    const h = f.hens[1];
    const dog: Mover = { x: h.x - 30, y: h.y, vx: 300, vy: 0 };
    const ev = run(f, 0.1, input({ dogs: [dog] }));
    expect(ev.some((e) => e.type === 'scatter')).toBe(true);
    expect(h.state).toBe('run');
    run(f, 3, input());
    expect(h.state).not.toBe('run');
  });

  it('come running for feed, then follow whoever threw it for a while', () => {
    const f = flock();
    const me = { x: CHICKEN_RUN.x, y: CHICKEN_RUN.y + 150 };
    const n = f.scatterFeed(me);
    expect(n).toBeGreaterThan(3);
    run(f, 6, input());
    const close = f.hens.filter((h) => dist(h, me) < 80);
    expect(close.length).toBeGreaterThan(2);
    run(f, 2, input());
    expect(f.feed).toBeNull();
    expect(f.hens.some((h) => h.state === 'follow' && h.lead === me)).toBe(true);
    // And then they lose interest: no one owns them.
    run(f, 12, input());
    expect(f.hens.every((h) => h.state !== 'follow')).toBe(true);
  });

  it('sometimes fall in behind Grandpa', () => {
    const f = flock();
    const grandpa = { x: CHICKEN_RUN.x + 20, y: CHICKEN_RUN.y + 60 };
    let followed = false;
    for (let i = 0; i < 60 * 40 && !followed; i++) {
      f.update(DT, input({ grandpa }));
      followed = f.hens.some((h) => h.state === 'follow' && h.lead === grandpa);
    }
    expect(followed).toBe(true);
  });
});
