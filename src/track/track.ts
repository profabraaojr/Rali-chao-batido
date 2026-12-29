import { compareWithExample } from '../core/validate';
import { SURFACES, type SurfaceName } from '../terrain/surfaces';

export interface TrackPoint {
  x: number;
  z: number;
  /** Road width in metres. */
  width: number;
  /** Height added to the smoothed terrain, for crests and dips, in metres. */
  lift: number;
  /** Sideways slope in degrees. Positive raises the left side, seen in the forward direction. */
  bank: number;
}

/** Distances are in metres along the centre line, from the first point. */
export interface TrackSection {
  from: number;
  to: number;
  surface: SurfaceName;
}

export interface Building {
  x: number;
  z: number;
  /** Rotation around the vertical axis, in degrees. */
  heading: number;
  width: number;
  length: number;
  height: number;
}

/** Track data, loaded from content/tracks. One layout is raced in both directions. */
export interface Track {
  name: string;
  points: TrackPoint[];
  /** Distance from each end of the centre line to its start or finish line. */
  runOff: number;
  /** Surface of the road where no section says otherwise. */
  surface: SurfaceName;
  sections: TrackSection[];
  /** Distance of the three partial times from the start line of each direction. */
  splits: { forward: number[]; reverse: number[] };
  terrain: { seed: number; hillHeight: number; hillSize: number };
  /** Objects per hectare, away from the road. */
  vegetation: { seed: number; trees: number; bushes: number };
  /** Parts of the road with fences on both sides. */
  fences: { from: number; to: number }[];
  buildings: Building[];
}

export type Direction = 'forward' | 'reverse';

export const SPLIT_COUNT = 3;

const FREE_NUMBERS = new Set([
  'points[].x',
  'points[].z',
  'points[].lift',
  'points[].bank',
  'sections[].from',
  'fences[].from',
  'terrain.hillHeight',
  'vegetation.trees',
  'vegetation.bushes',
  'buildings[].x',
  'buildings[].z',
  'buildings[].heading',
]);

const EXAMPLE: Track = {
  name: '',
  points: [{ x: 0, z: 0, width: 1, lift: 0, bank: 0 }],
  runOff: 1,
  surface: 'packedDirt',
  sections: [{ from: 0, to: 1, surface: 'packedDirt' }],
  splits: { forward: [1], reverse: [1] },
  terrain: { seed: 1, hillHeight: 1, hillSize: 1 },
  vegetation: { seed: 1, trees: 1, bushes: 1 },
  fences: [{ from: 0, to: 1 }],
  buildings: [{ x: 0, z: 0, heading: 0, width: 1, length: 1, height: 1 }],
};

/** Checks external track data and returns an independent copy. Throws listing every problem. */
export function parseTrack(data: unknown): Track {
  const problems: string[] = [];
  compareWithExample(data, EXAMPLE, FREE_NUMBERS, problems);
  if (problems.length === 0) {
    const track = data as Track;
    if (track.points.length < 4) problems.push('points: expected at least 4');
    for (const [i, { surface }] of [track, ...track.sections].entries()) {
      const where = i === 0 ? 'surface' : `sections[${i - 1}].surface`;
      if (!Object.hasOwn(SURFACES, surface)) problems.push(`${where}: unknown "${surface}"`);
    }
    for (const list of ['sections', 'fences'] as const) {
      track[list].forEach(({ from, to }, i) => {
        if (from >= to) problems.push(`${list}[${i}]: expected "from" before "to"`);
      });
    }
    for (const direction of ['forward', 'reverse'] as const) {
      const splits = track.splits[direction];
      if (splits.length !== SPLIT_COUNT || !splits.every((s, i) => s > (splits[i - 1] ?? 0))) {
        problems.push(`splits.${direction}: expected ${SPLIT_COUNT} increasing distances`);
      }
    }
  }
  if (problems.length > 0) throw new Error(`Invalid track data:\n${problems.join('\n')}`);
  return structuredClone(data as Track);
}
