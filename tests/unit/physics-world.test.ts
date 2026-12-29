import RAPIER from '@dimforge/rapier3d-compat';
import { expect, it } from 'vitest';
import { FixedStepClock } from '../../src/core/fixed-step';
import { createPhysicsWorld } from '../../src/physics/world';

/** Drops a tilted 1 m box for five seconds and returns its final position and rotation. */
async function dropBox(fps: number) {
  const world = await createPhysicsWorld(200);
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 4, 0)
      .setLinvel(3, 0, 1)
      .setRotation({ x: 0.2, y: 0, z: 0, w: Math.sqrt(1 - 0.04) }),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5), body);
  const clock = new FixedStepClock(() => world.step());
  for (let i = 0; i < fps * 5; i += 1) clock.advance(1 / fps);
  const { x, y, z } = body.translation();
  const q = body.rotation();
  world.free();
  return [x, y, z, q.x, q.y, q.z, q.w];
}

it('gives identical results at 30, 60 and 144 FPS', async () => {
  const reference = await dropBox(60);
  expect(await dropBox(30)).toEqual(reference);
  expect(await dropBox(144)).toEqual(reference);
  // The box fell, moved and came to rest on the ground surface.
  expect(reference[0]).toBeGreaterThan(0.5);
  expect(reference[1]).toBeCloseTo(0.5, 2);
});
