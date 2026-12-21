import { MOW_LEVELS } from '../src/games/mower/levels';
import { CELL, MOWER_RADIUS, MowGame } from '../src/games/mower/mower';
import { sharedWorld } from '../src/world/shared';

const DT = 1 / 60;
const shared = sharedWorld();

/**
 * Drives back-and-forth passes over the lawn, then mops up leftover patches. `wobble` (radians)
 * makes it a sloppy thumb: the heading drifts either side of where it means to go, and it eases
 * off now and then.
 */
export function mowBot(level: (typeof MOW_LEVELS)[number], spacing = 40, maxSeconds = 400, wobble = 0) {
  const g = new MowGame(level, shared);
  // Build a list of row waypoints across the mowable cells.
  const rows: { x: number; y: number }[][] = [];
  const horiz = Math.abs(Math.cos(level.axis)) > 0.5;
  const span = horiz ? g.rows * CELL : g.cols * CELL;
  for (let off = spacing / 2; off < span; off += spacing) {
    const pts: { x: number; y: number }[] = [];
    const len = horiz ? g.cols : g.rows;
    for (let i = 0; i < len; i++) {
      const x = horiz ? g.x0 + (i + 0.5) * CELL : g.x0 + off;
      const y = horiz ? g.y0 + off : g.y0 + (i + 0.5) * CELL;
      const c = Math.floor((x - g.x0) / CELL);
      const r = Math.floor((y - g.y0) / CELL);
      if (g.cells[r * g.cols + c] && shared.world.isFree(x, y, MOWER_RADIUS)) pts.push({ x, y });
    }
    if (pts.length) rows.push(rows.length % 2 ? pts.reverse() : pts);
  }
  const plan = rows.flatMap((r) => [r[0], r[r.length - 1]]);
  let target = 0;
  let stuckT = 0;
  let lastD = Infinity;
  /** Mop-up spots the bot couldn't reach (it drives around nothing; people steer around the table). */
  const skip = new Set<number>();
  let mopCell = -1;
  for (let i = 0; i < maxSeconds * 60 && g.phase !== 'complete'; i++) {
    const m = g.mower;
    let goal = plan[target];
    if (!goal) {
      // Mop up: head for the nearest tall cell.
      let bd = Infinity;
      for (let r = 0; r < g.rows; r++)
        for (let c = 0; c < g.cols; c++) {
          if (g.cells[r * g.cols + c] !== 1 || skip.has(r * g.cols + c)) continue;
          const x = g.x0 + (c + 0.5) * CELL;
          const y = g.y0 + (r + 0.5) * CELL;
          const d = Math.hypot(x - m.x, y - m.y);
          if (d < bd) {
            bd = d;
            goal = { x, y };
            mopCell = r * g.cols + c;
          }
        }
      if (!goal) break;
    }
    const dx = goal.x - m.x;
    const dy = goal.y - m.y;
    const d = Math.hypot(dx, dy);
    if (d < 14) {
      target++;
      stuckT = 0;
      lastD = Infinity;
    } else {
      if (d > lastD - 0.5) stuckT += DT;
      else stuckT = Math.max(0, stuckT - DT);
      lastD = d;
      if (stuckT > 1.2) {
        if (target >= plan.length) {
          // Skip the stuck spot and its neighbours.
          for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) skip.add(mopCell + dr * g.cols + dc);
        }
        target++;
        stuckT = 0;
        lastD = Infinity;
      }
    }
    const t = i * DT;
    const a = Math.atan2(dy, dx) + wobble * (Math.sin(t * 1.7) * 0.6 + Math.sin(t * 4.3 + 1) * 0.4);
    const ease = wobble && Math.sin(t * 0.9) > 0.85 ? 0.5 : 1;
    g.step({ x: Math.cos(a) * ease, y: Math.sin(a) * ease }, DT);
  }
  return g;
}
