/**
 * The calendar the homestead keeps. Christmas at Barn 89 runs from the first of December
 * through Epiphany (January 6): the lights and the snow come out on their own, no stars needed.
 */
export function christmasSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6);
}

/** The Christmas a date belongs to: early January still counts as the December before it. */
export function christmasYear(now: Date = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/**
 * Whether today is a day to change the Christmas lights on their own: out once at the start of
 * each season, packed away once after it. `seen` is the save's list of one-time notes; the
 * returned note goes on that list so the family's own switch is respected afterwards.
 */
export function christmasSwitch(seen: readonly string[], now: Date = new Date()): { on: boolean; note: string } | null {
  if (christmasSeason(now)) {
    const note = `xmas-${christmasYear(now)}`;
    return seen.includes(note) ? null : { on: true, note };
  }
  const last = `xmas-${now.getFullYear() - 1}`;
  return seen.includes(last) && !seen.includes(`${last}-away`) ? { on: false, note: `${last}-away` } : null;
}
