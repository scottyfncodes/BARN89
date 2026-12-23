import { describe, expect, it } from 'vitest';
import { HitStop, HOLD } from '../src/core/hitStop';

const STEP = 1 / 60;

function stepsHeld(seconds: number): number {
  const h = new HitStop();
  h.start(seconds);
  let n = 0;
  while (h.step(STEP)) n++;
  return n;
}

describe('the beat of stillness on a great hit', () => {
  it('lets the game run when nothing has been hit', () => {
    expect(new HitStop().step(STEP)).toBe(false);
  });

  it('holds for its length and no longer, and a homer holds longest', () => {
    for (const s of Object.values(HOLD)) {
      expect(stepsHeld(s) * STEP).toBeGreaterThanOrEqual(s - 1e-6);
      expect(stepsHeld(s) * STEP).toBeLessThan(s + STEP);
      // Past about a tenth of a second it would read as a stutter.
      expect(s).toBeLessThanOrEqual(0.1);
    }
    expect(HOLD.homer).toBeGreaterThan(HOLD.triple);
  });

  it('is dropped by a restart', () => {
    const h = new HitStop();
    h.start(HOLD.homer);
    h.clear();
    expect(h.holding).toBe(false);
    expect(h.step(STEP)).toBe(false);
  });
});
