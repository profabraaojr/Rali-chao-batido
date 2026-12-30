import { describe, expect, it } from 'vitest';
import { createPhysicsWorld, groundHeight } from '../../src/physics/world';
import {
  CIRCLE,
  CONES,
  PLACES,
  PRISMS,
  STRIPS,
  TREES,
  TRUNKS,
} from '../../src/terrain/proving-ground';

describe('the base of the proving ground', () => {
  it('keeps its trees away from the lanes, the cones and the places of departure', () => {
    for (const tree of TREES) {
      for (const point of [...PLACES, ...CONES, CIRCLE]) {
        expect(Math.hypot(tree.x - point.x, tree.z - point.z)).toBeGreaterThan(8);
      }
      for (const strip of STRIPS) {
        const inside =
          Math.abs(tree.x - strip.x) < strip.width && Math.abs(tree.z - strip.z) < strip.length / 2;
        expect(inside).toBe(false);
      }
    }
    expect(TREES.length).toBeGreaterThan(100);
  });

  it('has a solid trunk for each tree', async () => {
    const world = await createPhysicsWorld(500, [...PRISMS, ...TRUNKS]);
    const tree = TREES[0];
    if (!tree) throw new Error('No tree');
    expect(groundHeight(world, tree.x, tree.z)).toBeCloseTo(3, 1);
    expect(groundHeight(world, 0, -330)).toBeCloseTo(0, 2);
    world.free();
  });
});
