import { describe, expect, it } from 'vitest';
import {
  BLEND,
  DAY_SECONDS,
  DAY_SHARES,
  dayPosFor,
  FIRST_SUN,
  lightAt,
  NIGHT_ARRIVAL,
  partAt,
  phaseAt,
  Sky,
  weatherAt,
  weatherPlan,
  weatherShares,
  type Phase,
} from '../src/content/sky';

const local = (iso: string) => new Date(iso);

describe('the day on the homestead', () => {
  it('is mostly daylight: 30% morning, 45% afternoon, 15% golden hour, 10% night', () => {
    const n = 10000;
    const got: Record<Phase, number> = { morning: 0, afternoon: 0, golden: 0, night: 0 };
    for (let i = 0; i < n; i++) got[phaseAt(i / n)]++;
    for (const k of Object.keys(DAY_SHARES) as Phase[]) expect(got[k] / n).toBeCloseTo(DAY_SHARES[k], 2);
    // A whole day is a sensible length of play, and night is a couple of minutes of it.
    expect(DAY_SECONDS).toBeGreaterThanOrEqual(15 * 60);
    expect(DAY_SECONDS * DAY_SHARES.night).toBeLessThanOrEqual(150);
  });

  it('really is dark for less than a tenth of the day, and bright for most of it', () => {
    let dark = 0;
    let bright = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const l = lightAt(i / n);
      if (l.dark > 0.5) dark++;
      if (l.tint === '#ffffff' || (l.dark === 0 && l.warm < 0.1)) bright++;
    }
    expect(dark / n).toBeLessThan(0.1);
    expect(bright / n).toBeGreaterThan(0.65);
  });

  it('the light changes smoothly all the way round, through the dawn back to morning', () => {
    const lum = (c: string) => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16);
    let prev = lum(lightAt(0).tint);
    for (let i = 1; i <= 1000; i++) {
      const cur = lum(lightAt(i / 1000).tint);
      expect(Math.abs(cur - prev)).toBeLessThan(25);
      prev = cur;
    }
    // Night is still readable: never darker than a soft blue.
    for (let i = 0; i < 100; i++) expect(lum(lightAt(i / 100).tint)).toBeGreaterThan(400);
  });

  it('golden hour is warm, and the lights come on for it', () => {
    const g = lightAt(0.86);
    expect(phaseAt(0.86)).toBe('golden');
    expect(g.warm).toBeGreaterThan(0.1);
    expect(g.lamps).toBeGreaterThan(0.3);
    expect(lightAt(0.5).lamps).toBe(0);
  });

  it('picks up roughly where the real clock is', () => {
    expect(phaseAt(dayPosFor(local('2026-06-20T08:00')))).toBe('morning');
    expect(phaseAt(dayPosFor(local('2026-06-20T15:00')))).toBe('afternoon');
    expect(phaseAt(dayPosFor(local('2026-06-20T20:00')))).toBe('golden');
    expect(phaseAt(dayPosFor(local('2026-12-20T16:45')))).toBe('golden');
  });

  it('a real night drops you in near the end of the game night, so dawn comes quickly', () => {
    for (const iso of ['2026-12-20T19:00', '2026-12-20T23:30', '2026-12-21T03:00', '2026-06-20T22:00']) {
      const p = dayPosFor(local(iso));
      expect(phaseAt(p)).toBe('night');
      expect((1 - p) * DAY_SECONDS).toBeLessThanOrEqual(NIGHT_ARRIVAL * DAY_SECONDS + 1);
    }
  });

  it('time keeps passing as you play, and says hello the way the light looks', () => {
    const sky = new Sky(local('2026-06-20T11:50'));
    expect(sky.part).toBe('morning');
    for (let i = 0; i < 60 * 60; i++) sky.update(1 / 60);
    expect(sky.part).toBe('afternoon');
    expect(partAt(0.8)).toBe('evening');
    expect(partAt(0.95)).toBe('evening');
  });

  it('can be held at a time of day for trying it out', () => {
    const sky = new Sky(local('2026-06-20T11:00'), '?time=golden');
    sky.update(300);
    expect(sky.phase).toBe('golden');
  });
});

describe('the weather', () => {
  it('always starts sunny', () => {
    for (let seed = 1; seed < 40; seed++) {
      const plan = weatherPlan(seed);
      expect(plan[0].kind).toBe('sunny');
      expect(plan[0].end).toBeGreaterThanOrEqual(FIRST_SUN[0]);
      expect(weatherAt(plan, 10).rain).toBe(0);
    }
  });

  it('is predominantly sunny, with storms rare and short', () => {
    let total = { sunny: 0, cloudy: 0, rain: 0, storm: 0 };
    for (let seed = 1; seed < 60; seed++) {
      const plan = weatherPlan(seed, 4 * 3600);
      const sh = weatherShares(plan, 0, 4 * 3600);
      total = { sunny: total.sunny + sh.sunny, cloudy: total.cloudy + sh.cloudy, rain: total.rain + sh.rain, storm: total.storm + sh.storm };
      for (const s of plan) if (s.kind === 'storm') expect(s.end - s.start).toBeLessThanOrEqual(75);
    }
    const all = total.sunny + total.cloudy + total.rain + total.storm;
    expect(total.sunny / all).toBeGreaterThan(0.6);
    expect((total.rain + total.storm) / all).toBeLessThan(0.2);
    expect(total.storm / all).toBeLessThan(0.05);
  });

  it('every rain and storm clears back to sunshine, and storms tail off through rain', () => {
    const plan = weatherPlan(7, 10 * 3600);
    plan.forEach((s, i) => {
      const next = plan[i + 1];
      if (!next) return;
      if (s.kind === 'storm') expect(next.kind).toBe('rain');
      if (s.kind === 'rain') expect(next.kind).toBe('sunny');
    });
  });

  it('rolls in and clears gradually, never all at once', () => {
    const plan = weatherPlan(11, 6 * 3600);
    let prev = weatherAt(plan, 0);
    for (let t = 0.5; t < 6 * 3600; t += 0.5) {
      const w = weatherAt(plan, t);
      expect(Math.abs(w.rain - prev.rain)).toBeLessThan((0.5 / BLEND) * 2);
      expect(Math.abs(w.cloud - prev.cloud)).toBeLessThan((0.5 / BLEND) * 2);
      prev = w;
    }
  });

  it('rain leaves the place wet for a while, then it dries out', () => {
    const plan = weatherPlan(3, 10 * 3600);
    const rain = plan.find((s) => s.kind === 'rain')!;
    expect(weatherAt(plan, rain.end - 1).wet).toBeGreaterThan(0.5);
    expect(weatherAt(plan, rain.end + 60).wet).toBeGreaterThan(0.2);
    const after = plan.find((s) => s.start >= rain.end && s.kind === 'sunny' && s.end - rain.end > 400);
    if (after) expect(weatherAt(plan, rain.end + 400).wet).toBeLessThan(weatherAt(plan, rain.end + 30).wet);
  });

  it('lightning only in a storm', () => {
    const plan = weatherPlan(5, 20 * 3600);
    let flashes = 0;
    for (let t = 0; t < 20 * 3600; t += 0.05) {
      const w = weatherAt(plan, t);
      if (w.flash > 0) {
        flashes++;
        expect(w.kind).toBe('storm');
      }
    }
    expect(flashes).toBeGreaterThan(0);
  });

  it('a rainbow sometimes follows the rain, and fades', () => {
    let seen = false;
    for (let seed = 1; seed < 20 && !seen; seed++) {
      const plan = weatherPlan(seed, 6 * 3600);
      const i = plan.findIndex((s, j) => j > 0 && s.kind === 'sunny' && plan[j - 1].kind === 'rain' && plan[j - 1].rainbow);
      if (i < 0) continue;
      seen = weatherAt(plan, plan[i].start + 30).rainbow > 0.5 && weatherAt(plan, plan[i].start + 200).rainbow === 0;
    }
    expect(seen).toBe(true);
  });

  it('?weather= holds one kind of weather for trying it out', () => {
    expect(new Sky(local('2026-06-20T11:00'), '?weather=rain').weather.rain).toBeGreaterThan(0.5);
    expect(new Sky(local('2026-06-20T11:00'), '?weather=storm').weather.storm).toBe(1);
  });
});
