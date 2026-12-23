import { describe, expect, it } from 'vitest';
import { lightAt } from '../src/content/sky';
import { fixtures } from '../src/render/buildings';
import { skyFor } from '../src/render/scenery';
import { grassClumps, sunFrom } from '../src/render/sunlight';
import { openGrass } from '../src/render/terrain';
import { createRanchMap, WORLD_H, WORLD_W } from '../src/world/ranch';

const phases = Array.from({ length: 400 }, (_, i) => lightAt(i / 400));

describe('shadows on the homestead', () => {
  it('are longest when the sun is low, and gone at night', () => {
    const golden = phases.reduce((a, b) => (b.warm > a.warm ? b : a));
    const noon = phases.reduce((a, b) => (b.reach < a.reach ? b : a));
    const night = phases.reduce((a, b) => (b.dark > a.dark ? b : a));
    expect(sunFrom(golden, 0, 0).reach).toBeGreaterThan(sunFrom(noon, 0, 0).reach * 1.5);
    expect(sunFrom(night, 0, 0).k).toBeLessThan(sunFrom(noon, 0, 0).k * 0.5);
  });

  it('never jump as the day goes round', () => {
    phases.forEach((l, i) => {
      const next = phases[(i + 1) % phases.length];
      expect(Math.abs(next.reach - l.reach)).toBeLessThan(0.2);
      expect(Math.abs(next.shade - l.shade)).toBeLessThan(0.2);
    });
  });

  it('soften under cloud and over snow', () => {
    const l = phases[100];
    expect(sunFrom(l, 1, 0).k).toBeLessThan(sunFrom(l, 0, 0).k);
    expect(sunFrom(l, 0, 1).k).toBeLessThan(sunFrom(l, 0, 0).k);
  });
});

describe('long grass', () => {
  const map = createRanchMap();
  const clumps = grassClumps(WORLD_W, WORLD_H, (x, y) => openGrass(map, x, y));
  it('grows across the pasture, the same every time', () => {
    expect(clumps.length).toBeGreaterThan(60);
    expect(grassClumps(WORLD_W, WORLD_H, (x, y) => openGrass(map, x, y))).toEqual(clumps);
  });
  it('never comes up through a building', () => {
    for (const c of clumps) for (const b of map.buildings) expect(c.x > b.x && c.x < b.x + b.w && c.y > b.y && c.y < b.y + b.h, `${b.id} at ${c.x},${c.y}`).toBe(false);
  });
});

describe('lamps', () => {
  it('every lit pane is on the front of its own building', () => {
    for (const b of createRanchMap().buildings) {
      for (const q of fixtures(b)) {
        expect(q.x).toBeGreaterThanOrEqual(b.x);
        expect(q.x + q.w).toBeLessThanOrEqual(b.x + b.w);
        expect(q.h).toBeGreaterThanOrEqual(0);
        expect(q.y + q.h).toBeLessThanOrEqual(b.y + b.h);
      }
    }
  });
});

describe('the painted sky', () => {
  it('is always made of colours that can be mixed again', () => {
    for (const l of phases.filter((_, i) => i % 20 === 0)) {
      const { stars, ...colors } = skyFor(l);
      for (const c of Object.values(colors)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(stars).toBeGreaterThanOrEqual(0);
      expect(stars).toBeLessThanOrEqual(1);
    }
  });
});
