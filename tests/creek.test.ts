import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { weatherAt, type Weather } from '../src/content/sky';
import { TREASURES, TREASURE_COUNT } from '../src/content/treasures';
import { Creek, DIGS, inCreek, onStone, POOLS, ROCKS, STONES, WASH_OUT } from '../src/hub/creek';
import { PLAYER_RADIUS } from '../src/games/kitten/player';
import { NavGrid } from '../src/world/navgrid';
import { CLEARING, CREEK, CREEK_TRAILS, FISHING_HOLE, HOLLOW_OAK } from '../src/world/ranch';
import { sharedWorld } from '../src/world/shared';

const shared = sharedWorld();
const nav = new NavGrid(shared.world, 16, PLAYER_RADIUS);
const DRY: Weather = weatherAt([{ kind: 'sunny', start: 0, end: 1e9, rainbow: false }], 10);
const WET: Weather = { ...DRY, kind: 'rain', cloud: 0.8, rain: 0.9, wet: 0.9 };

describe('the creek woods', () => {
  const start = { x: 1180, y: 1100 };
  const reach = (label: string, p: { x: number; y: number }, within: number) => {
    const spot = nav.isWalkable(p.x, p.y) ? p : nav.nearestWalkable(p.x, p.y, 6);
    expect(spot, `${label} has no walkable spot`).not.toBeNull();
    expect(Math.hypot(spot!.x - p.x, spot!.y - p.y), `${label} too far from walkable ground`).toBeLessThan(within);
    expect(nav.reachable(start, spot!), `${label} unreachable`).toBe(true);
  };

  it('puts every rock, dig, pool and stepping stone where you can walk to it', () => {
    ROCKS.forEach((r, i) => reach(`rock ${i}`, r, 36));
    for (const d of DIGS) reach(d.treasure, d, 36);
    POOLS.forEach((p, i) => reach(`pool ${i}`, p, 60));
    STONES.forEach((s, i) => reach(`stone ${i}`, s, 30));
  });

  it('opens the hidden clearing and the hollow oak along the trails', () => {
    reach('clearing', CLEARING, 30);
    for (const t of CREEK_TRAILS) {
      const [x, y] = t[t.length - 1];
      reach('trail end', { x, y }, 40);
    }
    expect(shared.map.trees.some((t) => Math.hypot(t.x - HOLLOW_OAK.x, t.y - HOLLOW_OAK.y) < 10)).toBe(true);
    expect(shared.map.trees.every((t) => Math.hypot(t.x - CLEARING.x, (t.y - CLEARING.y) / 0.85) > CLEARING.r)).toBe(true);
  });

  it('never runs the creek bed through the fishing hole', () => {
    expect(inCreek(FISHING_HOLE.x, FISHING_HOLE.y)).toBe(false);
    for (const line of CREEK) expect(line.length).toBeGreaterThan(1);
  });

  it('counts the stepping stones as you cross', () => {
    expect(onStone(STONES[2])).toBe(2);
    expect(onStone({ x: STONES[2].x + 200, y: STONES[2].y })).toBe(-1);
    const c = new Creek(new Rng(4));
    const me = { x: STONES[0].x, y: STONES[0].y, vx: 0, vy: 0 };
    const ev = c.update(1 / 60, [me], DRY, 'afternoon', me);
    expect(ev.some((e) => e.type === 'stone' && e.n === 0)).toBe(true);
    // Standing still on the same stone doesn't tock again.
    expect(c.update(1 / 60, [me], DRY, 'afternoon', me).some((e) => e.type === 'stone')).toBe(false);
  });
});

describe('creek life', () => {
  it('sends frogs plopping into the water when someone walks up, and they come back', () => {
    const c = new Creek(new Rng(9));
    const f = c.frogs[0];
    const me = { x: f.bank.x + 20, y: f.bank.y, vx: 0, vy: 0 };
    const events: { type: string }[] = [];
    for (let i = 0; i < 120; i++) events.push(...c.update(1 / 60, [me], DRY, 'afternoon', me));
    expect(events.some((e) => e.type === 'plop')).toBe(true);
    expect(f.state).toBe('under');
    const away = { x: 1200, y: 1000, vx: 0, vy: 0 };
    for (let i = 0; i < 60 * 40 && c.frogs[0].state !== 'sit'; i++) c.update(1 / 60, [away], DRY, 'afternoon', away);
    expect(c.frogs[0].state).toBe('sit');
  });

  it('turns over rocks: something different underneath, and a fossil after a few tries', () => {
    const c = new Creek(new Rng(3));
    const finds = new Set<string>();
    for (let k = 0; k < 40; k++) {
      const i = k % ROCKS.length;
      finds.add(c.flipRock(i, false));
      for (let s = 0; s < 60 * 30; s += 60) c.update(1, [], DRY, 'afternoon', { x: 0, y: 0 });
    }
    expect(finds.has('crawdad')).toBe(true);
    expect(finds.has('fossil')).toBe(true);
    expect(finds.size).toBeGreaterThan(3);
    // A rock just turned over can't be turned again right away.
    const c2 = new Creek(new Rng(3));
    c2.flipRock(0, false);
    expect(c2.nearestRock(ROCKS[0])).not.toBe(0);
  });

  it('only washes the rain finds loose once the creek has run', () => {
    const c = new Creek(new Rng(1));
    const none = new Set<string>();
    const rainy = DIGS.filter((d) => d.rain);
    expect(rainy.length).toBeGreaterThan(0);
    expect(c.digs(none).some((d) => d.rain)).toBe(false);
    const me = { x: 0, y: 0, vx: 0, vy: 0 };
    c.update(1 / 60, [], { ...WET, wet: WASH_OUT + 0.1 }, 'afternoon', me);
    expect(c.digs(none).filter((d) => d.rain).length).toBe(rainy.length);
    // Found things stay found.
    expect(c.digs(new Set([DIGS[0].treasure])).some((d) => d.treasure === DIGS[0].treasure)).toBe(false);
  });

  it('keeps every dig a treasure for the treehouse shelf', () => {
    const ids = new Set(TREASURES.map((t) => t.id));
    for (const d of DIGS) expect(ids.has(d.treasure)).toBe(true);
    expect(TREASURE_COUNT).toBe(TREASURES.length);
  });
});
