import { describe, expect, it } from 'vitest';
import { mowBot } from './mowBot';
import { MOW_LEVELS } from '../src/games/mower/levels';
import { MOWER_RADIUS, MowGame, pointInPoly } from '../src/games/mower/mower';
import { sharedWorld } from '../src/world/shared';

const DT = 1 / 60;
const shared = sharedWorld();

describe('Yard Boss', () => {
  it('every lawn has a sizeable mowable area and a clear starting spot', () => {
    for (const l of MOW_LEVELS) {
      const g = new MowGame(l, shared);
      expect(g.total, l.id).toBeGreaterThan(900);
      expect(shared.world.isFree(l.start.x, l.start.y, MOWER_RADIUS), `${l.id} start`).toBe(true);
      expect(pointInPoly(l.start.x, l.start.y, l.lawn) || g.coverage > 0, l.id).toBe(true);
      for (const b of l.beds) expect(pointInPoly(b.x, b.y, l.lawn), `${l.id} bed`).toBe(true);
      for (const t of l.toys) expect(pointInPoly(t.x, t.y, l.lawn), `${l.id} toy`).toBe(true);
    }
  });

  it('a methodical driver can finish every lawn inside the time limit', () => {
    for (const l of MOW_LEVELS) {
      const g = mowBot(l);
      expect(g.result, l.id).not.toBeNull();
      expect(g.result!.finished, `${l.id} coverage ${g.coverage.toFixed(2)} in ${g.elapsed.toFixed(0)}s`).toBe(true);
      expect(g.result!.stars, l.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('waits for the player before starting the clock', () => {
    const g = new MowGame(MOW_LEVELS[0], shared);
    for (let i = 0; i < 120; i++) g.step({ x: 0, y: 0 }, DT);
    expect(g.phase).toBe('ready');
    expect(g.elapsed).toBe(0);
    g.step({ x: 0, y: -1 }, DT);
    expect(g.phase).toBe('playing');
  });

  it('mowing turns tall grass into stripes', () => {
    const g = new MowGame(MOW_LEVELS[0], shared);
    const before = g.cut;
    for (let i = 0; i < 90; i++) g.step({ x: 0, y: -1 }, DT);
    expect(g.cut).toBeGreaterThan(before + 50);
    let light = 0;
    let dark = 0;
    for (const v of g.cells) {
      if (v === 2) light++;
      if (v === 3) dark++;
    }
    expect(light + dark).toBe(g.cut);
  });

  it('flower beds cost time when mowed over', () => {
    const l = MOW_LEVELS[0];
    const g = new MowGame(l, shared);
    const bed = l.beds[0];
    g.mower.x = bed.x - 80;
    g.mower.y = bed.y;
    g.mower.heading = 0;
    for (let i = 0; i < 120; i++) g.step({ x: 1, y: 0 }, DT);
    expect(g.beds[0].ruined).toBe(true);
    expect(g.penalties).toBeGreaterThanOrEqual(6);
  });
});
