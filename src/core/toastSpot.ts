/** The two groups of buttons and counters pinned to the top corners, as screen x positions. */
export interface TopRow {
  /** Right edge of the group on the left. */
  left: number;
  /** Left edge of the group on the right. */
  right: number;
}

export interface ToastSpot {
  x: number;
  top: number;
  maxWidth: number;
}

/** Clear air kept between a toast and the counters either side of it. */
const GAP = 8;
/** Narrower than this and a line of toast breaks into a column. */
const MIN_BETWEEN = 240;
const MAX_WIDTH = 420;

/**
 * Where a toast goes so it never covers a counter or a button. On a phone held sideways there is
 * little height to spare, so it tucks between the two top corners when there's room for it.
 * Anywhere else, or when the corners are too close together, it sits under whatever is pinned
 * to the top, moved over if a button hangs below that on the right (`hanging`, its left edge).
 * `row` is null when there is nothing to tuck between.
 */
export function toastSpot(screenW: number, safeTop: number, pinnedBottom: number, row: TopRow | null, hanging = Infinity): ToastSpot {
  const between = row ? row.right - row.left - GAP * 2 : 0;
  if (row && between >= MIN_BETWEEN) return { x: (row.left + row.right) / 2, top: safeTop + 12, maxWidth: Math.min(MAX_WIDTH, between) };
  const top = Math.max(pinnedBottom, safeTop) + 8;
  const margin = screenW * 0.04;
  const maxWidth = Math.min(MAX_WIDTH, screenW - margin * 2);
  if (screenW / 2 + maxWidth / 2 <= hanging - GAP) return { x: screenW / 2, top, maxWidth };
  return { x: (margin + hanging - GAP) / 2, top, maxWidth: Math.min(MAX_WIDTH, hanging - GAP - margin) };
}
