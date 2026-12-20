import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/content/activities';
import { Homestead, TREEHOUSE_LADDER, type HubEvent } from '../src/hub/homestead';
import { FISHING_HOLE } from '../src/world/ranch';
import { sharedWorld } from '../src/world/shared';

// The World & Wilderness update, end to end through the homestead: the treehouse, the eggs,
// the second button, rain finds, and the fishing hole left exactly as it was.

const DT = 1 / 60;
const shared = sharedWorld();
const still = { moveX: 0, moveY: 0, whistle: false, treat: false };
const RAIN = { kind: 'rain' as const, cloud: 0.8, rain: 0.8, storm: 0, wet: 0.9, rainbow: 0, flash: 0, flashN: -1, snow: 0, cover: 0 };

function fresh(explorer: 'natalie' | 'jay' | 'grandpa' = 'natalie'): Homestead {
  return new Homestead(shared, { explorer, ornaments: [], discoveries: [], huntFound: [] });
}

function step(h: Homestead, seconds: number, act = false, alt = false): HubEvent[] {
  const out: HubEvent[] = [];
  for (let i = 0; i < Math.max(1, seconds * 60); i++) {
    h.step(still, DT, act && i === 0, alt && i === 0);
    out.push(...h.drainEvents());
  }
  return out;
}

describe('the treehouse', () => {
  it('is still the one treehouse, where it always was', () => {
    const props = shared.map.props.filter((p) => p.kind === 'treehouse');
    expect(props).toHaveLength(1);
    expect(props[0]).toMatchObject({ x: 1150, y: 960 });
    // The ladder is on that tree, not somewhere new.
    expect(Math.hypot(TREEHOUSE_LADDER.x - 1150, TREEHOUSE_LADDER.y - 960)).toBeLessThan(60);
  });

  it('offers "Climb up" at the ladder, and climbing up opens it', () => {
    const h = fresh();
    h.teleport(TREEHOUSE_LADDER.x, TREEHOUSE_LADDER.y + 8);
    step(h, 0.1);
    expect(h.action?.kind).toBe('treehouse');
    expect(h.action?.label).toBe('Climb up');
    expect(step(h, 0.1, true).some((e) => e.type === 'treehouse')).toBe(true);
  });

  it('lets grown-ups up too', () => {
    const h = fresh('grandpa');
    h.teleport(TREEHOUSE_LADDER.x, TREEHOUSE_LADDER.y + 8);
    step(h, 0.1);
    expect(h.action?.kind).toBe('treehouse');
  });
});

describe('animals around the homestead', () => {
  it('lets you pick up an egg a hen left, with feed on the second button', () => {
    const h = fresh();
    const hen = h.flock.hens[2];
    h.teleport(hen.x, hen.y + 30);
    h.flock.eggs.push({ x: h.player.x + 8, y: h.player.y, brown: true });
    step(h, 0.05);
    expect(h.action?.kind).toBe('egg');
    expect(h.alt?.kind).toBe('feed');
    const fed = step(h, 0.05, false, true);
    expect(fed.some((e) => e.type === 'feed')).toBe(true);
    const got = step(h, 0.05, true);
    expect(got.some((e) => e.type === 'egg')).toBe(true);
    expect(h.flock.eggs).toHaveLength(0);
  });

  it('never needs looking after: a long day alone leaves everyone fine', () => {
    const h = fresh();
    h.teleport(1500, 400);
    step(h, 300);
    expect(h.flock.hens).toHaveLength(6);
    expect(h.flock.eggs.length).toBeLessThanOrEqual(3);
    for (const hen of h.flock.hens) expect(shared.world.isFree(hen.x, hen.y, 4)).toBe(true);
  });
});

describe('weather on the creek', () => {
  it('shows the running creek only after rain', () => {
    const h = fresh();
    h.teleport(280, 2330);
    expect(step(h, 2).some((e) => e.type === 'discover' && e.id === 'creekRunning')).toBe(false);
    h.weather = RAIN;
    expect(step(h, 2).some((e) => e.type === 'discover' && e.id === 'creekRunning')).toBe(true);
  });
});

describe('Creek Fishing', () => {
  it('keeps its station on the bank of the same fishing hole', () => {
    const a = ACTIVITIES.find((x) => x.id === 'fishing')!;
    expect(a.station).toEqual({ x: 462, y: 2534 });
    expect(FISHING_HOLE).toEqual({ x: 470, y: 2652, rx: 150, ry: 86 });
    const h = fresh();
    h.teleport(a.station.x, a.station.y + 20);
    step(h, 0.2);
    expect(h.nearStation?.id).toBe('fishing');
  });
});
