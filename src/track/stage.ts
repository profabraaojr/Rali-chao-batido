import type { SurfaceName } from '../terrain/surfaces';
import { Path } from './path';
import { buildScenery, type Scenery } from './scenery';
import { buildTerrain, roadSurface, type Terrain } from './terrain';
import type { Direction, Track } from './track';

/** Track with everything that is computed from its data. Shared by both directions. */
export interface Course {
  track: Track;
  path: Path;
  terrain: Terrain;
  scenery: Scenery;
}

export function buildCourse(track: Track): Course {
  const path = new Path(track.points);
  const terrain = buildTerrain(track, path);
  return { track, path, terrain, scenery: buildScenery(track, path, terrain) };
}

/** Place on a stage, measured in the direction of the race. */
export interface StageLocation {
  /** Distance after the start line. Negative before it. */
  progress: number;
  /** Distance outside the road edge. Negative on the road. */
  beyondEdge: number;
}

/** A course raced in one direction. */
export class Stage {
  /** Distance between the start and finish lines. */
  readonly length: number;
  readonly splits: readonly number[];

  constructor(
    readonly course: Course,
    readonly direction: Direction,
  ) {
    this.length = course.path.length - 2 * course.track.runOff;
    this.splits = course.track.splits[direction];
    if ((this.splits.at(-1) ?? 0) >= this.length) {
      throw new Error(`splits.${direction}: expected distances before the finish`);
    }
  }

  locate(x: number, z: number): StageLocation {
    const { distance, lateral, halfWidth } = this.course.path.locate(x, z);
    return {
      progress: this.#mirror(distance) - this.course.track.runOff,
      beyondEdge: Math.abs(lateral) - halfWidth,
    };
  }

  /** Position, heading (0 faces +Z), width and curvature at a distance after the start line. */
  at(progress: number) {
    const sample = this.course.path.at(this.#mirror(progress + this.course.track.runOff));
    const sign = this.direction === 'forward' ? 1 : -1;
    return {
      x: sample.x,
      z: sample.z,
      heading: Math.atan2(sample.directionX * sign, sample.directionZ * sign),
      halfWidth: sample.halfWidth,
      curvature: sample.curvature * sign,
    };
  }

  surfaceAt(x: number, z: number): SurfaceName {
    const { distance, lateral, halfWidth } = this.course.path.locate(x, z);
    if (Math.abs(lateral) > halfWidth) return 'grass';
    const surface = roadSurface(this.course.track, distance);
    // Rain turns the packed earth into mud. Gravel drains and keeps its grip.
    return this.course.track.weather === 'rain' && surface === 'packedDirt' ? 'wetDirt' : surface;
  }

  #mirror(distance: number): number {
    return this.direction === 'forward' ? distance : this.course.path.length - distance;
  }
}
