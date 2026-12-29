import RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';

/** Standard gravity, in m/s². */
const GRAVITY = 9.81;

/** Half of the flat ground side, in metres. */
export const GROUND_HALF_SIZE = 200;

const GROUND_HALF_THICKNESS = 0.5;

/** Loads Rapier and creates a world whose flat ground has its surface at y = 0. */
export async function createPhysicsWorld(): Promise<RAPIER.World> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(
      GROUND_HALF_SIZE,
      GROUND_HALF_THICKNESS,
      GROUND_HALF_SIZE,
    ).setTranslation(0, -GROUND_HALF_THICKNESS, 0),
  );
  return world;
}
