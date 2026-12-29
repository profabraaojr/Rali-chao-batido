import { createRandom } from '../core/random';
import type { Path } from './path';
import type { Terrain } from './terrain';
import { CELL_SIZE } from './terrain';
import type { Track } from './track';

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
}

/** Clear space between the road edge and each kind of object, in metres. */
const TREE_GAP = 7;
const BUSH_GAP = 4;
const FENCE_GAP = 5.5;
const POST_SPACING = 5;
const BUILDING_GAP = 3;

/** Places the objects. The same track always gives the same scenery. */
export function buildScenery(track: Track, path: Path, terrain: Terrain): Scenery {
  const width = (terrain.columns - 1) * CELL_SIZE;
  const length = (terrain.rows - 1) * CELL_SIZE;
  const hectares = (width * length) / 10_000;
  const random = createRandom(track.vegetation.seed);

  const isFree = (x: number, z: number, gap: number) => {
    const { lateral, halfWidth } = path.locate(x, z);
    if (Math.abs(lateral) - halfWidth < gap) return false;
    return track.buildings.every(
      (b) => Math.hypot(x - b.x, z - b.z) > Math.hypot(b.width, b.length) / 2 + BUILDING_GAP,
    );
  };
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
  return {
    trees: scatter(track.vegetation.trees, TREE_GAP),
    bushes: scatter(track.vegetation.bushes, BUSH_GAP),
    posts,
  };
}
