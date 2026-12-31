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

export const NOTE_TURNS = ['left', 'right', 'none'] as const;
export const NOTE_DETAILS = ['tightens', 'jump', 'dontCut'] as const;

/** Warning of the co-driver. `none` is for a detail outside a curve, such as a jump. */
export interface PaceNote {
  /** Distance after the start line of its direction at which the curve begins, in metres. */
  at: number;
  turn: (typeof NOTE_TURNS)[number];
  /** From 1, very tight, to 6, almost straight. Ignored when there is no curve. */
  grade: number;
  details: (typeof NOTE_DETAILS)[number][];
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
  /** Warnings of the co-driver for each direction, in order. */
  notes: { forward: PaceNote[]; reverse: PaceNote[] };
  /** Light and fog. Day when it is missing. See render/atmosphere.ts. */
  timeOfDay?: TimeOfDay;
  /** In the rain the packed earth is mud, with less grip. Dry when it is missing. */
  weather?: Weather;
  terrain: { seed: number; hillHeight: number; hillSize: number };
  /** Objects per hectare, away from the road. */
  vegetation: {
    seed: number;
    trees: number;
    bushes: number;
    /** Species and how they fill the sides of the road. Cerrado when it is missing. */
    kind?: VegetationKind;
  };
  /** Parts of the road with fences on both sides. */
  fences: { from: number; to: number }[];
  buildings: Building[];
  /** Rivers that the road crosses, each at a distance along the centre line. */
  bridges?: { at: number; length: number }[];
  /** Still water beside the road. */
  ponds?: { x: number; z: number; radius: number }[];
}

/** Plants of each kind of place. See render/vegetation.ts. */
export const VEGETATION_KINDS = ['cerrado', 'cane', 'forest'] as const;
export type VegetationKind = (typeof VEGETATION_KINDS)[number];

export const TIMES_OF_DAY = ['dawn', 'morning', 'day', 'evening', 'sunset', 'dusk'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const WEATHERS = ['dry', 'rain', 'changing'] as const;
export type Weather = (typeof WEATHERS)[number];

export type Direction = 'forward' | 'reverse';

export const SPLIT_COUNT = 3;

/** Largest side of the area covered by the points, in metres. Protects against typing mistakes. */
const MAX_EXTENT = 5000;
const MAX_WIDTH = 30;
/** Most plants of each kind per hectare. */
const MAX_DENSITY = 200;

const FREE_NUMBERS = new Set([
  'points[].x',
  'points[].z',
  'points[].lift',
  'points[].bank',
  'sections[].from',
  'fences[].from',
  'notes.forward[].at',
  'notes.reverse[].at',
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
  notes: {
    forward: [{ at: 0, turn: 'left', grade: 1, details: ['tightens'] }],
    reverse: [{ at: 0, turn: 'left', grade: 1, details: ['tightens'] }],
  },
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
    for (const axis of ['x', 'z'] as const) {
      const values = track.points.map((point) => point[axis]);
      if (Math.max(...values) - Math.min(...values) > MAX_EXTENT) {
        problems.push(`points: expected at most ${MAX_EXTENT} m between them along ${axis}`);
      }
    }
    if (track.points.some(({ width }) => width > MAX_WIDTH)) {
      problems.push(`points: expected at most ${MAX_WIDTH} m of width`);
    }
    const { timeOfDay, weather } = track;
    if (weather !== undefined && !WEATHERS.includes(weather)) {
      problems.push(`weather: unknown "${weather}"`);
    }
    if (timeOfDay !== undefined && !TIMES_OF_DAY.includes(timeOfDay)) {
      problems.push(`timeOfDay: unknown "${timeOfDay}"`);
    }
    const { kind } = track.vegetation;
    if (kind !== undefined && !VEGETATION_KINDS.includes(kind)) {
      problems.push(`vegetation.kind: unknown "${kind}"`);
    }
    for (const kind of ['trees', 'bushes'] as const) {
      const density = track.vegetation[kind];
      if (density < 0 || density > MAX_DENSITY) {
        problems.push(`vegetation.${kind}: expected 0 to ${MAX_DENSITY}`);
      }
    }
    for (const [i, { surface }] of [track, ...track.sections].entries()) {
      const where = i === 0 ? 'surface' : `sections[${i - 1}].surface`;
      if (!Object.hasOwn(SURFACES, surface)) problems.push(`${where}: unknown "${surface}"`);
    }
    for (const [i, { at, length }] of (track.bridges ?? []).entries()) {
      if (!(at > 0 && length >= 6 && length <= 60)) {
        problems.push(`bridges[${i}]: expected a place on the road and 6 to 60 m of length`);
      }
    }
    for (const [i, { x, z, radius }] of (track.ponds ?? []).entries()) {
      if (!(Number.isFinite(x + z) && radius > 0 && radius <= 80)) {
        problems.push(`ponds[${i}]: expected a centre and up to 80 m of radius`);
      }
    }
    for (const list of ['sections', 'fences'] as const) {
      track[list].forEach(({ from, to }, i) => {
        if (from >= to) problems.push(`${list}[${i}]: expected "from" before "to"`);
      });
    }
    for (const direction of ['forward', 'reverse'] as const) {
      track.notes[direction].forEach(({ turn, grade, details }, i) => {
        const valid =
          NOTE_TURNS.includes(turn) &&
          Number.isInteger(grade) &&
          grade <= 6 &&
          details.every((detail) => NOTE_DETAILS.includes(detail));
        if (!valid) problems.push(`notes.${direction}[${i}]: unknown turn, grade or detail`);
      });
      const splits = track.splits[direction];
      if (splits.length !== SPLIT_COUNT || !splits.every((s, i) => s > (splits[i - 1] ?? 0))) {
        problems.push(`splits.${direction}: expected ${SPLIT_COUNT} increasing distances`);
      }
    }
  }
  if (problems.length > 0) throw new Error(`Invalid track data:\n${problems.join('\n')}`);
  return structuredClone(data as Track);
}
