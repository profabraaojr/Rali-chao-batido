import RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';

/** Standard gravity, in m/s². */
export const GRAVITY = 9.81;

const GROUND_HALF_THICKNESS = 0.5;

/** Solid with constant side profile, extruded along X. See terrain/proving-ground.ts. */
interface PrismShape {
  x: number;
  z: number;
  width: number;
  profile: readonly (readonly [number, number])[];
}

/** Loads Rapier and creates a world whose flat ground has its surface at y = 0. */
export async function createPhysicsWorld(
  groundHalfSize: number,
  prisms: readonly PrismShape[] = [],
): Promise<RAPIER.World> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(
      groundHalfSize,
      GROUND_HALF_THICKNESS,
      groundHalfSize,
    ).setTranslation(0, -GROUND_HALF_THICKNESS, 0),
  );

  for (const { x, z, width, profile } of prisms) {
    const points = profile.flatMap(([pz, py]) => [-width / 2, py, pz, width / 2, py, pz]);
    const shape = RAPIER.ColliderDesc.convexHull(new Float32Array(points));
    if (!shape) throw new Error(`Prism at ${x}, ${z} has no volume`);
    world.createCollider(shape.setTranslation(x, 0, z));
  }

  // The first step makes the static shapes visible to ray casts.
  world.step();
  return world;
}

/** Height of the highest static solid at a point. */
export function groundHeight(world: RAPIER.World, x: number, z: number): number {
  const top = 100;
  const ray = new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 });
  const hit = world.castRay(ray, top * 2, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC);
  return hit ? top - hit.timeOfImpact : 0;
}
