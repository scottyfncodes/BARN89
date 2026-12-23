import { describe, expect, it } from 'vitest';
import type { Pt } from '../src/world/mapTypes';
import { areaOutline, ribbon, roadSamples, sampleCurve } from '../src/world/organic';
import { closestOnSegment } from '../src/world/shapes';
import { createRanchMap, FISHING_HOLE, FISHING_SHORE } from '../src/world/ranch';
import { sharedWorld } from '../src/world/shared';

const map = createRanchMap();

describe('natural ground', () => {
  it('keeps every road where the map says it runs, so what you see is what you ride on', () => {
    map.roads.forEach((r, i) => {
      const line = sampleCurve(r.points, 4, r.loop);
      for (const q of roadSamples(map, i)) {
        const off = Math.min(...line.map(([x, y]) => Math.hypot(x - q.x, y - q.y)));
        expect(off).toBeLessThan(10);
        expect(q.left + q.right).toBeGreaterThan(r.width * 0.3);
        expect(q.left + q.right).toBeLessThan(r.width * 2.2);
      }
    });
  });

  it('varies the width of a road along its length', () => {
    const long = map.roads.findIndex((r) => r.kind === 'gravel' && r.points.length > 12);
    const widths = roadSamples(map, long).filter((q) => q.toJoin > 100).map((q) => q.left + q.right);
    expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(1.15);
  });

  it('draws the same ground every time', () => {
    expect(ribbon(roadSamples(map, 0), 3, 4, 9)).toEqual(ribbon(roadSamples(map, 0), 3, 4, 9));
    expect(areaOutline(map.areas[2], 4, 20, 9)).toEqual(areaOutline(map.areas[2], 4, 20, 9));
  });

  it('grows and shrinks outlines the right way round, whichever way they were drawn', () => {
    const size = (pts: Pt[]) => Math.abs(pts.reduce((n, [x, y], i) => n + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0));
    for (const a of map.areas.filter((q) => q.kind !== 'asphalt')) expect(size(areaOutline(a, 10, 0, 1))).toBeGreaterThan(size(areaOutline(a, -10, 0, 1)));
  });

  it('gives the fishing hole a shoreline that is no circle, and that nobody can stand on', () => {
    const spread = FISHING_SHORE.map(([x, y]) => Math.hypot(x / FISHING_HOLE.rx, y / FISHING_HOLE.ry));
    expect(Math.max(...spread) - Math.min(...spread)).toBeGreaterThan(0.2);
    // The solid pool is a capsule along its long axis (see buildSolids).
    const half = FISHING_HOLE.rx - FISHING_HOLE.ry;
    for (const [x, y] of sampleCurve(FISHING_SHORE, 6, true)) {
      const q = closestOnSegment(x, y, -half, 0, half, 0);
      expect(Math.hypot(q.x - x, q.y - y)).toBeLessThan(FISHING_HOLE.ry + 5);
    }
  });

  it('keeps every path clear of anything solid', () => {
    const world = sharedWorld().world;
    for (const r of map.roads.filter((q) => q.kind === 'footpath')) for (const [x, y] of r.points.slice(1, -1)) expect(world.isFree(x, y, 6), `path blocked at ${x}, ${y}`).toBe(true);
  });
});
