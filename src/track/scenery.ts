import { createRandom } from '../core/random';
import type { Path } from './path';
import type { Terrain } from './terrain';
import { CELL_SIZE } from './terrain';
import type { Building, Track } from './track';
import { inWater } from './water';

export interface Plant {
  x: number;
  y: number;
  z: number;
  /** Size relative to the standard plant. */
  scale: number;
}

export interface Scenery {
  trees: Plant[];
  bushes: Plant[];
  posts: Omit<Plant, 'scale'>[];
  /** Rails of the bridges, which stop the car. */
  rails: Building[];
}

/** Clear space between the road edge and each kind of object, in metres. */
const TREE_GAP = 7;
const BUSH_GAP = 4;
const FENCE_GAP = 5.5;
const POST_SPACING = 5;
const BUILDING_GAP = 3;

/** Answers whether an object fits at a point, away from the road and from the buildings. */
function createFreeTest(track: Track, path: Path) {
  return (x: number, z: number, gap: number): boolean => {
    const { lateral, halfWidth } = path.locate(x, z);
    if (Math.abs(lateral) - halfWidth < gap || inWater(track, path, x, z)) return false;
    return track.buildings.every(
      (b) => Math.hypot(x - b.x, z - b.z) > Math.hypot(b.width, b.length) / 2 + BUILDING_GAP,
    );
  };
}

/** Places the objects. The same track always gives the same scenery. */
export function buildScenery(track: Track, path: Path, terrain: Terrain): Scenery {
  const width = (terrain.columns - 1) * CELL_SIZE;
  const length = (terrain.rows - 1) * CELL_SIZE;
  const hectares = (width * length) / 10_000;
  const random = createRandom(track.vegetation.seed);

  const isFree = createFreeTest(track, path);
  const scatter = (density: number, gap: number): Plant[] => {
    const plants: Plant[] = [];
    for (let i = 0; i < density * hectares; i += 1) {
      const x = terrain.originX + random() * width;
      const z = terrain.originZ + random() * length;
      const scale = 0.7 + random() * 0.7;
      if (isFree(x, z, gap)) plants.push({ x, y: terrain.heightAt(x, z), z, scale });
    }
    return plants;
  };

  const posts: Scenery['posts'] = [];
  for (const { from, to } of track.fences) {
    for (let distance = from; distance < Math.min(to, path.length); distance += POST_SPACING) {
      const { x, z, directionX, directionZ, halfWidth } = path.at(distance);
      for (const side of [1, -1]) {
        const offset = side * (halfWidth + FENCE_GAP);
        const px = x + directionZ * offset;
        const pz = z - directionX * offset;
        if (isFree(px, pz, FENCE_GAP - 1)) {
          posts.push({ x: px, y: terrain.heightAt(px, pz), z: pz });
        }
      }
    }
  }
  const rails: Scenery['rails'] = [];
  for (const { at, length } of track.bridges ?? []) {
    // In short pieces, which follow the bends of the road.
    for (let distance = at - length / 2 - 3; distance < at + length / 2 + 3; distance += 3) {
      const { x, z, directionX, directionZ, halfWidth } = path.at(distance + 1.5);
      for (const side of [1, -1]) {
        const offset = side * (halfWidth + 0.45);
        rails.push({
          x: x + directionZ * offset,
          z: z - directionX * offset,
          heading: (Math.atan2(directionX, directionZ) * 180) / Math.PI,
          width: 0.25,
          length: 3.1,
          height: 0.9,
        });
      }
    }
  }
  return {
    rails,
    trees: scatter(track.vegetation.trees, TREE_GAP),
    bushes: scatter(track.vegetation.bushes, BUSH_GAP),
    posts,
  };
}

export interface CoverPlan {
  /** Low plants for each metre of road, on both sides together. */
  perMetre: number;
  /** Clear space beside the road, and how far the plants go from there, in metres. */
  gap: number;
  reach: number;
  /** Trees per hectare in the background. */
  backdrop: number;
}

/** The game brings the car back before it gets this far, so these trees need no collision. */
const BACKDROP_GAP = 50;

/**
 * Plants that are only seen. They never change the car or the scenery that it can hit. Those of the
 * verge are so close to the road that they must be too low to cover the camera.
 */
export function buildCover(
  { track, path, terrain }: { track: Track; path: Path; terrain: Terrain },
  { perMetre, gap, reach, backdrop }: CoverPlan,
): { verge: Plant[]; low: Plant[]; backdrop: Plant[] } {
  const random = createRandom(track.vegetation.seed + 2);
  const isFree = createFreeTest(track, path);
  const width = (terrain.columns - 1) * CELL_SIZE;
  const length = (terrain.rows - 1) * CELL_SIZE;
  const plant = (x: number, z: number): Plant => ({
    x,
    y: terrain.heightAt(x, z),
    z,
    scale: 0.7 + random() * 0.7,
  });

  const verge: Plant[] = [];
  const low: Plant[] = [];
  for (let i = 0; i < path.length * perMetre; i += 1) {
    const { x, z, directionX, directionZ, halfWidth } = path.at(random() * path.length);
    // More plants close to the road, where they are seen.
    const offset = (halfWidth + gap + reach * random() ** 1.6) * (random() < 0.5 ? 1 : -1);
    const px = x + directionZ * offset;
    const pz = z - directionX * offset;
    if (isFree(px, pz, BUSH_GAP)) low.push(plant(px, pz));
    else if (isFree(px, pz, gap)) verge.push(plant(px, pz));
  }
  const far: Plant[] = [];
  for (let i = 0; i < (backdrop * width * length) / 10_000; i += 1) {
    const x = terrain.originX + random() * width;
    const z = terrain.originZ + random() * length;
    if (isFree(x, z, BACKDROP_GAP)) far.push(plant(x, z));
  }
  return { verge, low, backdrop: far };
}
