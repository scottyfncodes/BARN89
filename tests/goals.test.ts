import { describe, expect, it } from 'vitest';
import { ACTIVITIES, HOWTO } from '../src/content/activities';
import { starGoals } from '../src/content/goals';
import { PUTT_ROUNDS, puttStars } from '../src/games/putt/putt';
import { HOOPS_ROUNDS } from '../src/games/sports/hoops';
import { BARREL_STAR_TIMES, timeStars } from '../src/hub/missions';

describe('star goals', () => {
  it('every challenge says what each star takes, in a line that fits', () => {
    for (const a of ACTIVITIES)
      for (const c of a.challenges) {
        const g = starGoals(c.id);
        expect(new Set(g).size, c.id).toBe(3);
        for (const line of g) {
          expect(line, c.id).not.toMatch(/undefined|NaN|\u2014/);
          expect(line.length, `${c.id}: ${line}`).toBeLessThanOrEqual(36);
        }
      }
    for (const lines of Object.values(HOWTO)) for (const l of lines) expect(l).not.toContain('\u2014');
  });

  it('are the numbers the games score by', () => {
    for (const r of PUTT_ROUNDS) {
      const par = r.holes.reduce((n, h) => n + h.par, 0);
      const [, two, three] = starGoals(r.id).map((s) => parseInt(s, 10));
      expect([puttStars(three, par), puttStars(three + 1, par), puttStars(two, par), puttStars(two + 1, par)]).toEqual([3, 2, 2, 1]);
    }
    expect(starGoals('hoops-1')).toEqual(HOOPS_ROUNDS[0].stars.map((n) => `${n} baskets`));
    expect(starGoals('barrels-1')[2]).toBe(`In ${BARREL_STAR_TIMES[0]} seconds or less`);
  });

  it('a time that reads as the goal earns the star', () => {
    expect(timeStars(19.89, [19.8, 22.5])).toBe(3);
    expect(timeStars(19.9, [19.8, 22.5])).toBe(2);
    expect(timeStars(22.6, [19.8, 22.5])).toBe(1);
  });
});
