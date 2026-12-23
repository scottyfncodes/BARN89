import { describe, expect, it } from 'vitest';
import { isHidden, type Cover } from '../src/render/occlusion';

const tree: Cover = { x0: 100, x1: 200, y0: 50, foot: 200 };
const barrel: Cover = { x0: 0, x1: 40, y0: 176, foot: 200 };

describe('who is hidden behind what', () => {
  it('hides someone behind a tree, not in front of it or beside it', () => {
    expect(isHidden([tree], 150, 180, 64)).toBe(true);
    expect(isHidden([tree], 150, 210, 64)).toBe(false);
    expect(isHidden([tree], 230, 180, 64)).toBe(false);
  });
  it('leaves someone alone when only the top of the tree is level with their boots', () => {
    expect(isHidden([tree], 150, 60, 64)).toBe(false);
  });
  it('hides a cat behind a barrel, but not a person', () => {
    expect(isHidden([barrel], 20, 196, 22)).toBe(true);
    expect(isHidden([barrel], 20, 196, 64)).toBe(false);
  });
  it('hides nobody out in the open', () => {
    expect(isHidden([], 150, 180, 64)).toBe(false);
  });
});
