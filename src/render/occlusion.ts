/** Something standing on the ground that can hide whoever is behind it: its outline, and the line its foot is on. */
export interface Cover {
  x0: number;
  y0: number;
  x1: number;
  foot: number;
}

/**
 * Is a character standing at (x, y), `tall` high, at least half hidden behind any of these?
 * Things nearer the bottom of the screen are in front, as in the drawing order.
 */
export function isHidden(covers: readonly Cover[], x: number, y: number, tall: number): boolean {
  return covers.some((c) => y < c.foot && y > c.y0 && c.y0 < y - tall / 2 && x > c.x0 && x < c.x1);
}
