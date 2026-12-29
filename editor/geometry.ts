import type { Path } from '../src/track/path';
import type { Track, TrackPoint } from '../src/track/track';

/** Length of the road when it is new, in metres. */
const NEW_LENGTH = 1200;

/** Straight road that works as the beginning of a new track. */
export function newTrack(name: string): Track {
  const count = 7;
  const quarter = (NEW_LENGTH - 160) / 4;
  const splits = [quarter, 2 * quarter, 3 * quarter];
  return {
    name,
    points: Array.from({ length: count }, (_, i) => ({
      x: 0,
      z: (i * NEW_LENGTH) / (count - 1),
      width: 6.6,
      lift: 0,
      bank: 0,
    })),
    runOff: 80,
    surface: 'packedDirt',
    sections: [],
    splits: { forward: splits, reverse: [...splits] },
    notes: { forward: [], reverse: [] },
    terrain: { seed: 1, hillHeight: 20, hillSize: 260 },
    vegetation: { seed: 1, trees: 5, bushes: 14 },
    fences: [],
    buildings: [],
  };
}

/**
 * Adds a point where the person clicked: between its neighbours along the road, or as the new
 * first or last point when the place is beyond the ends. Returns its index.
 */
export function insertPoint(track: Track, path: Path, x: number, z: number): number {
  const { distance } = path.locate(x, z);
  const round = (value: number) => Math.round(value * 10) / 10;
  const point: TrackPoint = {
    x: round(x),
    z: round(z),
    width: round(path.at(distance).halfWidth * 2),
    lift: 0,
    bank: 0,
  };
  let index: number;
  if (distance <= 0) index = 0;
  else if (distance >= path.length) index = track.points.length;
  else index = track.points.filter((p) => path.locate(p.x, p.z).distance < distance).length;
  track.points.splice(index, 0, point);
  return index;
}
