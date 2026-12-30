import data from '../../content/parts/parts.json';
import { type Differential, parseVehicleSpec, type VehicleSpec } from './spec';

/**
 * Parts and adjustments that turn an original car into a prepared one. The catalogue is data, in
 * content/parts; every effect that it names changes a value that the simulation uses.
 */

export type PartId = keyof typeof data.parts;
export type TireId = keyof typeof data.tires;
export type AdjustmentId = keyof typeof data.adjustments;
/** Driven axles, when they are not the original ones. */
export type Conversion = 'rear' | 'four';

/** What the player installed. Everything that is missing is original. */
export interface Preparation {
  /** Level of each part, from 1. */
  parts: Partial<Record<PartId, number>>;
  conversion?: Conversion | undefined;
  tires?: TireId | undefined;
  /** Values inside the limits of the catalogue. Each one needs the part that allows it. */
  adjustments: Partial<Record<AdjustmentId, number>>;
}

export interface Adjustment {
  min: number;
  max: number;
  step: number;
  /** Part, and its lowest level, that allows the adjustment. */
  part: PartId;
  level: number;
}

type Change = (spec: VehicleSpec, value: number) => void;

/** Torque changes along the engine speed: `low` acts at idle and `high` at the limiter. */
function scaleTorque({ engine }: VehicleSpec, low: number, high: number): void {
  const end = engine.torqueCurve.at(-1)?.[0] ?? 1;
  engine.torqueCurve = engine.torqueCurve.map(([rpm, torque]) => [
    rpm,
    torque * (low + ((high - low) * rpm) / end),
  ]);
}

/** A heavier car also turns and tips with more effort. */
function addMass(spec: VehicleSpec, kilograms: number): void {
  const factor = (spec.mass + kilograms) / spec.mass;
  spec.mass += kilograms;
  for (const axis of ['pitch', 'yaw', 'roll'] as const) spec.inertia[axis] *= factor;
}

/** Each stiffer spring needs less compression to carry the same car. The bump travel stays. */
function stiffen(spec: VehicleSpec, axle: 'front' | 'rear', factor: number): void {
  const suspension = spec.suspension[axle];
  const bump = suspension.travel - suspension.staticCompression;
  suspension.staticCompression /= factor;
  suspension.travel = bump + suspension.staticCompression;
}

/** Half of the torque moved to one side is a locked differential; more would change nothing. */
function closer(differential: Differential, part: number): void {
  differential.lock += Math.max(0, FULL_LOCK - differential.lock) * part;
}

const FULL_LOCK = 0.5;
const AXLES = ['front', 'rear'] as const;

/** Names used in the catalogue. */
const EFFECTS = {
  torqueLow: (s, v) => scaleTorque(s, v, 1),
  torqueHigh: (s, v) => scaleTorque(s, 1, v),
  limiter: (s, v) => {
    s.engine.limiterRpm += v;
  },
  engineBraking: (s, v) => {
    s.engine.frictionTorque *= v;
  },
  engineInertia: (s, v) => {
    s.engine.inertia *= v;
  },
  boost: (s, v) => {
    s.engine.turbo.boost += v;
  },
  spool: (s, v) => {
    s.engine.turbo.spoolSeconds *= v;
  },
  fullRpm: (s, v) => {
    s.engine.turbo.fullRpm += v;
  },
  engineCooling: (s, v) => {
    s.engine.cooling.conductance *= v;
  },
  shiftSeconds: (s, v) => {
    s.transmission.shiftSeconds *= v;
  },
  /** Below 1 brings the gears closer to the last one, which stays. */
  gearSpacing: (s, v) => {
    const top = s.transmission.gears.at(-1) ?? 1;
    s.transmission.gears = s.transmission.gears.map((gear) => top * (gear / top) ** v);
  },
  efficiency: (s, v) => {
    s.transmission.efficiency *= v;
  },
  clutch: (s, v) => {
    s.transmission.clutchTorque *= v;
  },
  frontShare: (s, v) => {
    s.transmission.frontShare = v;
  },
  frontPreload: (s, v) => {
    s.transmission.frontDifferential.preload += v;
  },
  frontLock: (s, v) => {
    closer(s.transmission.frontDifferential, v);
  },
  centerPreload: (s, v) => {
    s.transmission.centerDifferential.preload += v;
  },
  centerLock: (s, v) => {
    closer(s.transmission.centerDifferential, v);
  },
  rearPreload: (s, v) => {
    s.transmission.rearDifferential.preload += v;
  },
  rearLock: (s, v) => {
    closer(s.transmission.rearDifferential, v);
  },
  travel: (s, v) => {
    for (const axle of AXLES) s.suspension[axle].travel += v;
  },
  stiffness: (s, v) => {
    for (const axle of AXLES) stiffen(s, axle, v);
  },
  damping: (s, v) => {
    for (const axle of AXLES) {
      s.suspension[axle].compressionDamping *= v;
      s.suspension[axle].reboundDamping *= v;
    }
  },
  frontBar: (s, v) => {
    s.suspension.front.antiRollBar *= v;
  },
  rearBar: (s, v) => {
    s.suspension.rear.antiRollBar *= v;
  },
  brakeTorque: (s, v) => {
    s.brakes.torque *= v;
  },
  brakeCapacity: (s, v) => {
    s.brakes.heatCapacity *= v;
  },
  brakeCooling: (s, v) => {
    s.brakes.conductance *= v;
  },
  fade: (s, v) => {
    s.brakes.fadeTemperature += v;
  },
  handbrake: (s, v) => {
    s.brakes.handbrakeTorque *= v;
  },
  mass: addMass,
  /** Moves the centre of mass; negative is closer to the rear. */
  balance: (s, v) => {
    s.centerOfMass.z += v;
  },
} satisfies Record<string, Change>;

const ADJUSTMENTS = {
  finalRatio: (s, v) => {
    s.transmission.final *= v;
  },
  frontShare: (s, v) => {
    s.transmission.frontShare = v;
  },
  frontLock: (s, v) => {
    s.transmission.frontDifferential.lock = v;
  },
  centerLock: (s, v) => {
    s.transmission.centerDifferential.lock = v;
  },
  rearLock: (s, v) => {
    s.transmission.rearDifferential.lock = v;
  },
  frontHeight: (s, v) => {
    s.suspension.front.lift = v;
  },
  rearHeight: (s, v) => {
    s.suspension.rear.lift = v;
  },
  frontStiffness: (s, v) => stiffen(s, 'front', v),
  rearStiffness: (s, v) => stiffen(s, 'rear', v),
  compression: (s, v) => {
    for (const axle of AXLES) s.suspension[axle].compressionDamping *= v;
  },
  rebound: (s, v) => {
    for (const axle of AXLES) s.suspension[axle].reboundDamping *= v;
  },
  brakeBias: (s, v) => {
    s.brakes.frontShare = v;
  },
} satisfies Record<AdjustmentId, Change>;

export interface Part {
  category: string;
  /** Effects of each level, compared with the original car and not with the level below. */
  levels: Effects[];
}
type Effects = Partial<Record<keyof typeof EFFECTS, number>>;

export const PARTS: Readonly<Record<PartId, Part>> = data.parts;
export const TIRE_IDS = Object.keys(data.tires) as TireId[];
export const PART_IDS = Object.keys(data.parts) as PartId[];
export const ADJUSTMENT_IDS = Object.keys(data.adjustments) as AdjustmentId[];
/** The limits come from a file that the compiler reads as plain text. */
export const LIMITS = data.adjustments as Readonly<Record<AdjustmentId, Adjustment>>;
const CONVERSIONS = data.conversions as Record<string, Partial<Record<Conversion, Effects>>>;

/** Nothing is installed or adjusted. */
export const isOriginal = ({ parts, conversion, tires, adjustments }: Preparation): boolean =>
  !conversion &&
  !tires &&
  Object.keys(adjustments).length === 0 &&
  Object.values(parts).every((level) => !level);

export const originalCar = (): Preparation => ({ parts: {}, adjustments: {} });

/** Conversions that exist for a car. */
export const conversionsOf = (carId: string): Conversion[] =>
  Object.keys(CONVERSIONS[carId] ?? {}) as Conversion[];

/** A differential only makes sense in an axle that receives torque. */
export function isUseful(part: PartId, { transmission: { frontShare } }: VehicleSpec): boolean {
  if (part === 'frontDifferential') return frontShare > 0;
  if (part === 'rearDifferential') return frontShare < 1;
  if (part === 'centerDifferential') return frontShare > 0 && frontShare < 1;
  return true;
}

/** The part that allows the adjustment is installed and useful. */
export function isAllowed(id: AdjustmentId, spec: VehicleSpec, { parts }: Preparation): boolean {
  const { part, level } = LIMITS[id];
  return isUseful(part, spec) && (parts[part] ?? 0) >= level;
}

/** Value of an adjustment that the player did not touch, for a car without adjustments. */
export function neutralValue(id: AdjustmentId, { transmission, brakes }: VehicleSpec): number {
  switch (id) {
    case 'frontShare':
      return transmission.frontShare;
    case 'frontLock':
      return transmission.frontDifferential.lock;
    case 'centerLock':
      return transmission.centerDifferential.lock;
    case 'rearLock':
      return transmission.rearDifferential.lock;
    case 'brakeBias':
      return brakes.frontShare;
    case 'frontHeight':
    case 'rearHeight':
      return 0;
    default:
      return 1;
  }
}

/**
 * Builds the prepared car. The original data are not changed. Parts without use after a conversion,
 * and adjustments without their part, stay in the preparation but have no effect.
 */
export function prepare(
  carId: string,
  original: VehicleSpec,
  preparation: Preparation,
): VehicleSpec {
  const problems = findProblems(carId, preparation);
  if (problems.length > 0) throw new Error(`Invalid preparation:\n${problems.join('\n')}`);

  const spec = structuredClone(original);
  const { conversion, tires } = preparation;
  if (conversion) apply(spec, CONVERSIONS[carId]?.[conversion] ?? {});
  for (const id of PART_IDS) {
    const level = preparation.parts[id] ?? 0;
    if (level > 0 && isUseful(id, spec)) apply(spec, PARTS[id].levels[level - 1] ?? {});
  }
  if (tires) spec.tire.surfaces = structuredClone(data.tires[tires]);
  for (const id of ADJUSTMENT_IDS) {
    const value = preparation.adjustments[id];
    if (value !== undefined && isAllowed(id, spec, preparation)) ADJUSTMENTS[id](spec, value);
  }
  return parseVehicleSpec(spec);
}

function apply(spec: VehicleSpec, effects: Effects): void {
  for (const [name, value] of Object.entries(effects)) {
    EFFECTS[name as keyof typeof EFFECTS](spec, value);
  }
}

export function findProblems(
  carId: string,
  { parts, conversion, tires, adjustments }: Preparation,
) {
  const problems: string[] = [];
  for (const [id, level] of Object.entries(parts)) {
    const highest = PARTS[id as PartId]?.levels.length;
    if (highest === undefined) problems.push(`parts.${id}: unknown part`);
    else if (!Number.isInteger(level) || level < 0 || level > highest) {
      problems.push(`parts.${id}: expected a level from 0 to ${highest}`);
    }
  }
  if (conversion && !conversionsOf(carId).includes(conversion)) {
    problems.push(`conversion: ${conversion} does not exist for this car`);
  }
  if (tires && !TIRE_IDS.includes(tires)) problems.push(`tires: ${tires} is unknown`);
  for (const [id, value] of Object.entries(adjustments)) {
    const limits = LIMITS[id as AdjustmentId];
    if (!limits) problems.push(`adjustments.${id}: unknown adjustment`);
    else if (!(value >= limits.min && value <= limits.max)) {
      problems.push(`adjustments.${id}: expected from ${limits.min} to ${limits.max}`);
    }
  }
  return problems;
}
