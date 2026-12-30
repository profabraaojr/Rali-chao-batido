import { createRandom } from '../core/random';
import { SURFACE_NAMES, type SurfaceName } from './surfaces';

/** A solid with constant side profile, extruded along X. Coordinates in metres. */
export interface Prism {
  name: 'boundary' | 'hill' | 'steepHill' | 'jump' | 'bump' | 'wall' | 'workshop';
  x: number;
  z: number;
  width: number;
  /** Convex outline of the side view, as [z, y] pairs relative to the position. */
  profile: readonly (readonly [number, number])[];
}

export interface Strip {
  surface: SurfaceName;
  x: number;
  z: number;
  width: number;
  length: number;
}

/** Painted reference without collision. */
export interface Cone {
  x: number;
  z: number;
}

export interface Place {
  name: 'start' | 'strips' | 'circle' | 'slalom' | 'hills' | 'bumps' | 'jump' | 'wall';
  x: number;
  z: number;
  /** Rotation around the vertical axis, in radians. Zero faces +Z. */
  heading: number;
}

/** Half of the ground side. The longest straight allows top speed to be approached. */
export const HALF_SIZE = 400;

const STRIP_WIDTH = 14;
const STRIP_START = 0;
const STRIP_LENGTH = 220;

export const STRIPS: readonly Strip[] = SURFACE_NAMES.map((surface, index) => ({
  surface,
  x: (index - (SURFACE_NAMES.length - 1) / 2) * -STRIP_WIDTH,
  z: STRIP_START + STRIP_LENGTH / 2,
  width: STRIP_WIDTH,
  length: STRIP_LENGTH,
}));

/** Painted circle for steady cornering. */
export const CIRCLE = { x: 150, z: 60, radius: 30 } as const;

const SLALOM_X = -110;
export const CONES: readonly Cone[] = [
  ...Array.from({ length: 11 }, (_, i) => ({ x: SLALOM_X, z: -40 + i * 30 })),
  ...Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * 2 * Math.PI;
    return {
      x: CIRCLE.x + Math.cos(angle) * CIRCLE.radius,
      z: CIRCLE.z + Math.sin(angle) * CIRCLE.radius,
    };
  }),
];

/** Hill with equal slopes on both sides and a flat top. */
function hill(name: Prism['name'], x: number, z: number, degrees: number, height: number): Prism {
  const run = height / Math.tan((degrees * Math.PI) / 180);
  const top = 6;
  return {
    name,
    x,
    z,
    width: 14,
    profile: [
      [-top - run, 0],
      [-top, height],
      [top, height],
      [top + run, 0],
    ],
  };
}

const BUMP_HEIGHT = 0.07;
const BUMP_HALF_LENGTH = 0.5;
const bumpProfile = Array.from({ length: 9 }, (_, i) => {
  const t = i / 8;
  return [(t * 2 - 1) * BUMP_HALF_LENGTH, Math.sin(t * Math.PI) * BUMP_HEIGHT] as const;
});

const rectangle = (halfLength: number, height: number): Prism['profile'] => [
  [-halfLength, 0],
  [-halfLength, height],
  [halfLength, height],
  [halfLength, 0],
];

/** Building of the base, beside the start. */
export const WORKSHOP = { x: -38, z: -300, width: 16, length: 11, height: 4.5 } as const;

/** Trees of the base, each with a trunk that stops the car. */
export const TREES: readonly { x: number; z: number; scale: number }[] = plantTrees();

/** Away from the lanes and from every test area, always in the same places. */
function plantTrees() {
  const random = createRandom(31);
  const busy = (x: number, z: number) =>
    (Math.abs(x) < 70 && z < 250) ||
    Math.hypot(x - CIRCLE.x, z - CIRCLE.z) < CIRCLE.radius + 45 ||
    Math.hypot(x - WORKSHOP.x, z - WORKSHOP.z) < 22 ||
    Math.abs(x - SLALOM_X) < 25 ||
    (x > 190 && x < 320 && z > -90 && z < 100) ||
    (x > -240 && x < -165 && z > -40 && z < 100);
  const trees: { x: number; z: number; scale: number }[] = [];
  while (trees.length < 220) {
    const x = (random() * 2 - 1) * (HALF_SIZE - 12);
    const z = (random() * 2 - 1) * (HALF_SIZE - 12);
    if (!busy(x, z)) trees.push({ x, z, scale: 0.8 + random() * 0.6 });
  }
  return trees;
}

/** The solids of the trunks, for the physics. */
export const TRUNKS: readonly Pick<Prism, 'x' | 'z' | 'width' | 'profile'>[] = TREES.map(
  ({ x, z, scale }) => ({ x, z, width: 0.44 * scale, profile: rectangle(0.22 * scale, 3) }),
);

export const PRISMS: readonly Prism[] = [
  {
    name: 'workshop',
    x: WORKSHOP.x,
    z: WORKSHOP.z,
    width: WORKSHOP.width,
    profile: rectangle(WORKSHOP.length / 2, WORKSHOP.height),
  },
  hill('hill', -190, 60, 10, 4),
  hill('steepHill', -215, 60, 20, 5),
  ...Array.from(
    { length: 14 },
    (_, i): Prism => ({
      name: 'bump',
      x: 210,
      z: i * 3,
      width: 8,
      profile: bumpProfile,
    }),
  ),
  {
    name: 'jump',
    x: 250,
    z: 60,
    width: 8,
    profile: [
      [-10, 0],
      [0, 1.1],
      [0, 0],
    ],
  },
  { name: 'wall', x: 290, z: 60, width: 20, profile: rectangle(0.5, 1.4) },
  { name: 'boundary', x: 0, z: HALF_SIZE, width: HALF_SIZE * 2, profile: rectangle(1, 3) },
  { name: 'boundary', x: 0, z: -HALF_SIZE, width: HALF_SIZE * 2, profile: rectangle(1, 3) },
  { name: 'boundary', x: HALF_SIZE, z: 0, width: 2, profile: rectangle(HALF_SIZE, 3) },
  { name: 'boundary', x: -HALF_SIZE, z: 0, width: 2, profile: rectangle(HALF_SIZE, 3) },
];

export const PLACES: readonly Place[] = [
  { name: 'start', x: 0, z: -330, heading: 0 },
  { name: 'strips', x: STRIPS[1]?.x ?? 0, z: -60, heading: 0 },
  { name: 'circle', x: CIRCLE.x + CIRCLE.radius + 3, z: CIRCLE.z - 40, heading: 0 },
  { name: 'slalom', x: SLALOM_X + 3, z: -80, heading: 0 },
  { name: 'hills', x: -190, z: -20, heading: 0 },
  { name: 'bumps', x: 210, z: -60, heading: 0 },
  { name: 'jump', x: 250, z: -20, heading: 0 },
  { name: 'wall', x: 290, z: 10, heading: 0 },
];

/** Surface below a point. Everything outside the strips is dry packed dirt. */
export function surfaceAt(x: number, z: number): SurfaceName {
  const strip = STRIPS.find(
    (s) => Math.abs(x - s.x) <= s.width / 2 && Math.abs(z - s.z) <= s.length / 2,
  );
  return strip?.surface ?? 'packedDirt';
}
