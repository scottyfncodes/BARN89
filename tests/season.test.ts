import { describe, expect, it } from 'vitest';
import { REWARDS, rewardUnlocked, unlockedRewards } from '../src/content/activities';
import { christmasSeason, christmasSwitch, christmasYear } from '../src/content/season';
import { freshSave } from '../src/core/save';

/** A local date (months from 1, like a calendar). */
const on = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

describe('Christmas at Barn 89', () => {
  it('runs from the first of December through Twelfth Night', () => {
    expect(christmasSeason(on(2026, 11, 30))).toBe(false);
    expect(christmasSeason(on(2026, 12, 1))).toBe(true);
    expect(christmasSeason(on(2026, 12, 25))).toBe(true);
    expect(christmasSeason(on(2027, 1, 6))).toBe(true);
    expect(christmasSeason(on(2027, 1, 7))).toBe(false);
    expect(christmasSeason(on(2027, 7, 4))).toBe(false);
  });

  it('counts early January as last year\'s Christmas', () => {
    expect(christmasYear(on(2026, 12, 25))).toBe(2026);
    expect(christmasYear(on(2027, 1, 3))).toBe(2026);
  });

  it('puts the lights up once each season and never fights the switch after that', () => {
    const seen: string[] = [];
    const up = christmasSwitch(seen, on(2026, 12, 19));
    expect(up).toEqual({ on: true, note: 'xmas-2026' });
    seen.push(up!.note);
    // Somebody turns them off on Boxing Day: they stay off.
    expect(christmasSwitch(seen, on(2026, 12, 26))).toBeNull();
    expect(christmasSwitch(seen, on(2027, 1, 2))).toBeNull();
  });

  it('packs them away once when the season is over', () => {
    const seen = ['xmas-2026'];
    const away = christmasSwitch(seen, on(2027, 1, 10));
    expect(away).toEqual({ on: false, note: 'xmas-2026-away' });
    seen.push(away!.note);
    // Lights earned with stars and switched back on in March are left alone.
    expect(christmasSwitch(seen, on(2027, 3, 1))).toBeNull();
    expect(christmasSwitch(seen, on(2027, 11, 30))).toBeNull();
    // And they go up again next December.
    expect(christmasSwitch(seen, on(2027, 12, 1))).toEqual({ on: true, note: 'xmas-2027' });
  });

  it('leaves a save that never saw Christmas alone out of season', () => {
    expect(christmasSwitch([], on(2027, 6, 1))).toBeNull();
    expect(christmasSwitch(['gift'], on(2027, 1, 20))).toBeNull();
  });

  it('gives everyone the Christmas lights in season, stars or no stars', () => {
    const s = freshSave();
    const lights = REWARDS.find((r) => r.id === 'holiday')!;
    expect(rewardUnlocked(s, lights, on(2027, 7, 4))).toBe(false);
    expect(rewardUnlocked(s, lights, on(2026, 12, 25))).toBe(true);
    expect(unlockedRewards(s, on(2026, 12, 25))).toEqual(new Set(['holiday']));
    expect(unlockedRewards(s, on(2027, 7, 4)).size).toBe(0);
    // Earned the usual way, they are there all year.
    for (const id of ['mower-1', 'mower-2', 'kitten-1', 'kitten-2', 'woodpile-1']) s.stars[id] = 3;
    expect(rewardUnlocked(s, lights, on(2027, 7, 4))).toBe(true);
  });
});
