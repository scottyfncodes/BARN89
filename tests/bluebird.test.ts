import { describe, expect, it } from 'vitest';
import { Rng, dist } from '../src/core/math';
import { choosePerch, createBluebird, KEEP_NEAR, KEEP_OFF, perchesFor, SIGHT, updateBluebird, type Bluebird } from '../src/hub/bluebird';
import { Homestead, type HubEvent } from '../src/hub/homestead';
import { PLAYER_RADIUS } from '../src/games/kitten/player';
import { NavGrid } from '../src/world/navgrid';
import { sharedWorld } from '../src/world/shared';

const DT = 1 / 60;
const shared = sharedWorld();
const perches = perchesFor(shared.map);
const nav = new NavGrid(shared.world, 16, PLAYER_RADIUS);

const inSight = (b: Bluebird, you: { x: number; y: number }): boolean => Math.abs(b.x - you.x) <= SIGHT.x && Math.abs(b.y - b.z * 0.5 - you.y) <= SIGHT.y;

/** Everywhere you can stand, on a coarse grid. */
function standingSpots(step = 120): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 100; y < shared.map.height - 100; y += step) for (let x = 100; x < shared.map.width - 100; x += step) if (nav.isWalkable(x, y)) out.push({ x, y });
  return out;
}

describe('the bluebird', () => {
  it('has fence posts, treetops, roof ridges and the blue star to sit on', () => {
    const kinds = new Set(perches.map((p) => p.kind));
    expect([...kinds].sort()).toEqual(['post', 'roof', 'star', 'tree']);
    expect(perches.length).toBeGreaterThan(300);
    // The star is on the front of the workshop, which is the building with a star.
    const shop = shared.map.buildings.find((b) => b.star)!;
    const star = perches.filter((p) => p.kind === 'star');
    expect(star).toHaveLength(1);
    expect(star[0].x).toBeGreaterThan(shop.x);
    expect(star[0].x).toBeLessThan(shop.x + shop.w);
    expect(star[0].y - star[0].z).toBeGreaterThan(shop.y);
    expect(star[0].y - star[0].z).toBeLessThan(shop.y + shop.h);
  });

  it('always finds somewhere near you, and never right on top of you', () => {
    const rng = new Rng(5);
    const spots = standingSpots();
    expect(spots.length).toBeGreaterThan(150);
    for (const you of spots) {
      const p = choosePerch(perches, you, null, null, rng);
      const d = dist(p, you);
      expect(d, `at ${you.x},${you.y}`).toBeGreaterThanOrEqual(KEEP_OFF);
      expect(d, `at ${you.x},${you.y}`).toBeLessThanOrEqual(KEEP_NEAR);
    }
  });

  it('chooses the blue star when you are at the workshop', () => {
    const rng = new Rng(11);
    const star = perches.find((p) => p.kind === 'star')!;
    for (let i = 0; i < 20; i++) expect(choosePerch(perches, { x: star.x + 20, y: star.y + 110 }, null, null, rng)).toBe(star);
  });

  it('keeps up as you walk the length of the place, and is in view whenever you stop', () => {
    const rng = new Rng(21);
    const route = [
      { x: 1180, y: 520 },
      { x: 1500, y: 900 },
      { x: 1100, y: 1500 },
      { x: 1670, y: 2000 },
      { x: 1670, y: 2850 },
      { x: 600, y: 2300 },
      { x: 400, y: 900 },
    ];
    const you = { ...route[0], vx: 0, vy: 0 };
    const b = createBluebird(perches, you, rng);
    let seen = 0;
    let frames = 0;
    for (let leg = 1; leg < route.length; leg++) {
      const to = route[leg];
      while (dist(you, to) > 5) {
        const d = dist(you, to);
        you.vx = ((to.x - you.x) / d) * 260;
        you.vy = ((to.y - you.y) / d) * 260;
        you.x += you.vx * DT;
        you.y += you.vy * DT;
        updateBluebird(b, perches, you, null, DT, rng);
        frames++;
        if (inSight(b, you)) seen++;
      }
      // Stop for a breather: within a few seconds it has settled somewhere you can see it.
      you.vx = you.vy = 0;
      for (let i = 0; i < 6 * 60; i++) updateBluebird(b, perches, you, null, DT, rng);
      expect(b.state, `stop ${leg}`).toBe('perched');
      expect(inSight(b, you), `stop ${leg}`).toBe(true);
    }
    // On the move it comes and goes: often in view, never glued to you.
    expect(seen / frames).toBeGreaterThan(0.33);
    expect(seen / frames).toBeLessThan(0.9);
  });

  it('stays put on its perch when you walk right up to it', () => {
    const rng = new Rng(31);
    const you = { x: 1500, y: 1700, vx: 0, vy: 0 };
    const b = createBluebird(perches, you, rng);
    expect(b.perch.kind).not.toBe('ground');
    const perch = b.perch;
    you.x = perch.x + 6;
    you.y = perch.y + 14;
    for (let i = 0; i < 10 * 60; i++) updateBluebird(b, perches, you, null, DT, rng);
    expect(b.perch).toBe(perch);
    expect(b.state).toBe('perched');
  });

  it('settles nearer Grandpa when he is about', () => {
    const you = { x: 1500, y: 1700, vx: 0, vy: 0 };
    const grandpa = { x: 1500, y: 1500 };
    let withHim = 0;
    let without = 0;
    for (let seed = 1; seed <= 60; seed++) {
      withHim += dist(choosePerch(perches, you, null, grandpa, new Rng(seed)), grandpa);
      without += dist(choosePerch(perches, you, null, null, new Rng(seed)), grandpa);
    }
    expect(withHim).toBeLessThan(without);
  });

  it('turns up again after a long jump across the map', () => {
    const rng = new Rng(41);
    const you = { x: 1180, y: 520, vx: 0, vy: 0 };
    const b = createBluebird(perches, you, rng);
    you.x = 1670;
    you.y = 2850;
    for (let i = 0; i < 4 * 60; i++) updateBluebird(b, perches, you, null, DT, rng);
    expect(b.state).toBe('perched');
    expect(inSight(b, you)).toBe(true);
  });

  it('lives on the homestead without a word: no prompt, no event, nothing to collect', () => {
    const h = new Homestead(shared, { explorer: 'natalie', ornaments: [], discoveries: [], huntFound: [] });
    const still = { moveX: 0, moveY: 0, whistle: false, treat: false };
    const before: HubEvent[] = [];
    for (let i = 0; i < 120; i++) {
      h.step(still, DT, false);
      before.push(...h.drainEvents());
    }
    expect(inSight(h.bluebird, h.player)).toBe(true);
    h.teleport(1670, 2850);
    const types = new Set<string>();
    for (let i = 0; i < 5 * 60; i++) {
      h.step(still, DT, false);
      for (const e of h.drainEvents()) types.add(e.type);
    }
    expect(inSight(h.bluebird, h.player)).toBe(true);
    expect([...types].some((t) => /bird|blue/i.test(t))).toBe(false);
  });
});
