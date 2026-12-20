import { describe, expect, it } from 'vitest';
import { seasonOf } from '../src/content/seasons';
import { CLEAR, Sky, weatherAt, weatherPlan, winterPlan } from '../src/content/sky';
import { Rng } from '../src/core/math';
import { OUT_WHEN, updateWildlife, createWildlife, type WildEnv } from '../src/hub/wildlife';

describe('the year at Barn 89', () => {
  it('runs on the real calendar, Texas-style', () => {
    expect(seasonOf(new Date('2026-01-15T12:00'))).toBe('winter');
    expect(seasonOf(new Date('2026-04-10T12:00'))).toBe('spring');
    expect(seasonOf(new Date('2026-09-10T12:00'))).toBe('summer');
    expect(seasonOf(new Date('2026-10-31T12:00'))).toBe('autumn');
    expect(seasonOf(new Date('2026-12-20T12:00'))).toBe('winter');
  });

  it('turns some winter rain to snow, never after a storm and never with a rainbow', () => {
    let snowy = 0;
    for (let seed = 1; seed < 40; seed++) {
      const plan = weatherPlan(seed);
      const w = winterPlan(plan, seed);
      w.forEach((s, i) => {
        if (!s.snow) return;
        snowy++;
        expect(plan[i].kind).toBe('rain');
        expect(plan[i - 1]?.kind).not.toBe('storm');
        expect(s.rainbow).toBe(false);
      });
    }
    expect(snowy).toBeGreaterThan(0);
  });

  it('lays snow on the ground while it falls, and melts it after', () => {
    const plan = [
      { kind: 'sunny' as const, start: 0, end: 100, rainbow: false },
      { kind: 'rain' as const, start: 100, end: 400, rainbow: false, snow: true },
      { kind: 'sunny' as const, start: 400, end: 4000, rainbow: false },
    ];
    const mid = weatherAt(plan, 300);
    expect(mid.snow).toBeGreaterThan(0.3);
    expect(mid.rain).toBe(0);
    expect(mid.cover).toBeGreaterThan(0.5);
    expect(weatherAt(plan, 3000).cover).toBe(0);
  });

  it('can be asked for snow', () => {
    const w = new Sky(new Date('2026-01-10T12:00'), '?weather=snow').weather;
    expect(w.snow).toBeGreaterThan(0.3);
    expect(w.cover).toBe(1);
    expect(w.rain).toBe(0);
  });
});

describe('animals that keep hours', () => {
  const env = (o: Partial<WildEnv>): WildEnv => ({ wet: 0, rain: 0, phase: 'afternoon', season: 'summer', ...o });

  it('the owl and the raccoon come out at night, the bobcat at sunset, the bunting in the warm months', () => {
    expect(OUT_WHEN.barnOwl!(env({ phase: 'night' }))).toBe(true);
    expect(OUT_WHEN.barnOwl!(env({}))).toBe(false);
    expect(OUT_WHEN.raccoon!(env({ phase: 'night' }))).toBe(true);
    expect(OUT_WHEN.bobcat!(env({ phase: 'golden' }))).toBe(true);
    expect(OUT_WHEN.bobcat!(env({ phase: 'morning' }))).toBe(false);
    expect(OUT_WHEN.paintedBunting!(env({ season: 'spring' }))).toBe(true);
    expect(OUT_WHEN.paintedBunting!(env({ season: 'winter' }))).toBe(false);
  });

  it('slip away when it is not their time, unless you are watching, and come back when it is', () => {
    const wild = createWildlife();
    const owl = wild.find((w) => w.sp === 'barnOwl')!;
    const rng = new Rng(3);
    const step = (e: WildEnv, near: { x: number; y: number }[] = [], s = 2) => {
      for (let i = 0; i < s * 60; i++) updateWildlife(wild, near, 1 / 60, rng, e);
    };
    step(env({}));
    expect(owl.state).toBe('away');
    step(env({ phase: 'night' }), [], 0.5);
    expect(owl.state).toBe('idle');
    // Morning comes while you're looking at it: it stays until you look away.
    step(env({}), [{ x: owl.home.x + 50, y: owl.home.y }], 1);
    expect(owl.state).not.toBe('away');
    step(env({}));
    expect(owl.state).toBe('away');
  });

  it('leaves the old ones alone on a plain day', () => {
    const wild = createWildlife();
    for (let i = 0; i < 120; i++) updateWildlife(wild, [], 1 / 60, new Rng(1), { ...env({}), wet: CLEAR.wet });
    expect(wild.find((w) => w.sp === 'roadrunner')!.state).not.toBe('away');
  });
});
