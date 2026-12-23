import { describe, expect, it } from 'vitest';
import { toastSpot } from '../src/core/toastSpot';

describe('where a toast goes', () => {
  it('tucks between the corners on a phone held sideways, clear of both', () => {
    const row = { left: 232, right: 513 };
    const s = toastSpot(667, 0, 66, row);
    expect(s.top).toBe(12);
    expect(s.x - s.maxWidth / 2).toBeGreaterThanOrEqual(row.left + 8);
    expect(s.x + s.maxWidth / 2).toBeLessThanOrEqual(row.right - 8);
  });

  it('drops under the counters when they leave no room between them', () => {
    const s = toastSpot(667, 0, 74, { left: 300, right: 540 });
    expect(s).toEqual({ x: 333.5, top: 82, maxWidth: 420 });
  });

  it('sits under whatever is pinned to the top on an upright phone, inside the screen', () => {
    const s = toastSpot(375, 47, 130, null);
    expect(s.top).toBe(138);
    expect(s.x).toBe(187.5);
    expect(s.maxWidth).toBeCloseTo(345);
  });

  it('moves over for a button hanging under the counters', () => {
    const s = toastSpot(375, 0, 60, null, 321);
    expect(s.x + s.maxWidth / 2).toBeLessThanOrEqual(321 - 8);
    expect(s.x - s.maxWidth / 2).toBeCloseTo(15);
    // With room to spare it stays in the middle.
    expect(toastSpot(820, 0, 60, null, 766).x).toBe(410);
  });

  it('stays below the notch when nothing is pinned', () => {
    expect(toastSpot(390, 47, 0, null).top).toBe(55);
  });

  it('never grows wider than a comfortable line', () => {
    expect(toastSpot(1366, 0, 60, { left: 200, right: 1200 }).maxWidth).toBe(420);
  });
});
