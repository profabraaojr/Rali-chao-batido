import { MUDDY } from '../game/weather';
import type { SurfaceName } from '../terrain/surfaces';
import { SHOULDER } from './berm';
import { Path, type PathLocation } from './path';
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
  /** How wet the ground is now, from 0 to 1. It changes only on a changing day. */
  wetness: number;

  constructor(
    readonly course: Course,
    readonly direction: Direction,
  ) {
    this.length = course.path.length - 2 * course.track.runOff;
    this.wetness = course.track.weather === 'rain' ? 1 : 0;
    this.splits = course.track.splits[direction];
    if ((this.splits.at(-1) ?? 0) >= this.length) {
      throw new Error(`splits.${direction}: expected distances before the finish`);
    }
  }

  locate(x: number, z: number): StageLocation {
    const { distance, lateral, halfWidth } = this.course.path.locate(x, z);
    return {
      progress: this.#mirror(distance) - this.course.track.runOff,
      beyondEdge: this.#beyond({ distance, lateral, halfWidth }),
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
    const place = this.course.path.locate(x, z);
    if (this.#beyond(place) > 0) return 'grass';
    const { distance } = place;
    const surface = roadSurface(this.course.track, distance);
    // Rain turns the packed earth into mud. Gravel drains and keeps its grip.
    return this.wetness > MUDDY && surface === 'packedDirt' ? 'wetDirt' : surface;
  }

  /** Distance outside the road, counting the shoulder of the berms as part of it. */
  #beyond({ distance, lateral, halfWidth }: PathLocation): number {
    const berm = this.course.terrain.berm(distance);
    const shoulder = lateral * berm > 0 ? Math.abs(berm) * SHOULDER : 0;
    return Math.abs(lateral) - halfWidth - shoulder;
  }

  #mirror(distance: number): number {
    return this.direction === 'forward' ? distance : this.course.path.length - distance;
  }
}
