import RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';

/** Standard gravity, in m/s². */
export const GRAVITY = 9.81;

const GROUND_HALF_THICKNESS = 0.5;

/** Starting it again would leave the worlds that already exist without their memory. */
let started: Promise<void> | undefined;
const startRapier = () => {
  started ??= RAPIER.init();
  return started;
};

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
  await startRapier();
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

/** Regular grid of heights. See track/terrain.ts. */
interface HeightGrid {
  originX: number;
  originZ: number;
  /** Side of the cells, in metres. */
  cellSize: number;
  columns: number;
  rows: number;
  heights: Float32Array;
  heightAt: (x: number, z: number) => number;
}

interface BoxShape {
  x: number;
  z: number;
  /** Degrees around the vertical axis. */
  heading: number;
  width: number;
  length: number;
  height: number;
}

const TRUNK_RADIUS = 0.2;
const TRUNK_HALF_HEIGHT = 2;

/** Loads Rapier and creates a world with hills, tree trunks and buildings. */
export async function createTerrainWorld(
  grid: HeightGrid,
  trees: readonly { x: number; y: number; z: number; scale: number }[],
  buildings: readonly BoxShape[],
): Promise<RAPIER.World> {
  await startRapier();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;

  // Rapier stores the heights column by column, with rows along Z, centred on the collider.
  const { originX, originZ, cellSize, columns, rows, heights } = grid;
  const byColumn = new Float32Array(heights.length);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      byColumn[column * rows + row] = heights[row * columns + column] ?? 0;
    }
  }
  const width = (columns - 1) * cellSize;
  const length = (rows - 1) * cellSize;
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(rows - 1, columns - 1, byColumn, {
      x: width,
      y: 1,
      z: length,
    }).setTranslation(originX + width / 2, 0, originZ + length / 2),
  );

  for (const { x, y, z, scale } of trees) {
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(TRUNK_HALF_HEIGHT, TRUNK_RADIUS * scale).setTranslation(
        x,
        y + TRUNK_HALF_HEIGHT - 0.5,
        z,
      ),
    );
  }
  for (const box of buildings) {
    const half = (box.heading * Math.PI) / 360;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(box.width / 2, box.height / 2 + 1, box.length / 2)
        .setTranslation(box.x, grid.heightAt(box.x, box.z) + box.height / 2 - 1, box.z)
        .setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }),
    );
  }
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
