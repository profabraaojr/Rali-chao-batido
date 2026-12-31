import type { Path } from './path';
import type { Track } from './track';

/*
 * Rivers and ponds. A river crosses the road: the ground beside it is dug, and the road goes over
 * the channel on a narrow strip, painted as a wooden bridge and closed by rails.
 */

/** Depth of the bed below the road, and of the water surface, in metres. */
export const BED = 2.4;
export const WATER = 1.1;
/** Width of each bank, from the water to the level ground. */
export const BANK = 9;
/** How far a river goes on each side of the road. */
export const RIVER_REACH = 100;
/** The strip of the road stays this far beyond its edges, under the rails. */
export const DECK_MARGIN = 2.4;

export interface River {
  /** Centre of the crossing, and direction of the road there. */
  x: number;
  z: number;
  directionX: number;
  directionZ: number;
  /** Width of the channel along the road. */
  length: number;
}

export function riversOf(track: Track, path: Path): River[] {
  return (track.bridges ?? []).map(({ at, length }) => {
    const { x, z, directionX, directionZ } = path.at(at);
    return { x, z, directionX, directionZ, length };
  });
}

/** How much of the full depth of a river a point has, from 0, dry ground, to 1, its middle. */
export function riverShare(river: River, x: number, z: number): number {
  const dx = x - river.x;
  const dz = z - river.z;
  const along = Math.abs(dx * river.directionX + dz * river.directionZ);
  const across = Math.abs(dx * river.directionZ - dz * river.directionX);
  if (across > RIVER_REACH) return 0;
  const t = Math.min(1, Math.max(0, (river.length / 2 + BANK - along) / BANK));
  return t * t * (3 - 2 * t);
}

/** Whether something placed at a point would be in water, or on a bank. */
export function inWater(track: Track, path: Path, x: number, z: number): boolean {
  return (
    riversOf(track, path).some((river) => riverShare(river, x, z) > 0.05) ||
    (track.ponds ?? []).some((pond) => Math.hypot(x - pond.x, z - pond.z) < pond.radius + BANK)
  );
}
