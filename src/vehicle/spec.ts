import { clamp } from '../core/vec';

export interface AxleSuspension {
  /** Damper rates, in N·s/m. */
  compressionDamping: number;
  reboundDamping: number;
  /** Force per metre of difference between the two sides, in N/m. */
  antiRollBar: number;
}

/** Vehicle data in SI units, loaded from content/vehicles. Forward is +Z and left is +X. */
export interface VehicleSpec {
  name: string;
  mass: number;
  /** `z` is measured from the middle of the wheelbase; positive is closer to the front. */
  centerOfMass: { height: number; z: number };
  inertia: { pitch: number; yaw: number; roll: number };
  chassis: { halfWidth: number; halfHeight: number; halfLength: number; clearance: number };
  wheelbase: number;
  trackWidth: number;
  wheel: { radius: number; width: number; inertia: number };
  tire: {
    /** Peak friction on dry asphalt at the static load. */
    grip: number;
    /** Friction lost when the load doubles, as a fraction. */
    loadSensitivity: number;
    /** Distance the tyre rolls until the force builds up, in metres. */
    relaxationLength: number;
  };
  suspension: {
    travel: number;
    /** Compression at rest. Defines the spring rate from the load of each wheel. */
    staticCompression: number;
    front: AxleSuspension;
    rear: AxleSuspension;
  };
  engine: {
    /** Full throttle torque as [rpm, N·m] pairs, with increasing rpm. */
    torqueCurve: [number, number][];
    idleRpm: number;
    limiterRpm: number;
    /** Engine braking torque at the limiter. */
    frictionTorque: number;
    inertia: number;
  };
  transmission: {
    gears: number[];
    reverse: number;
    final: number;
    efficiency: number;
    clutchTorque: number;
    shiftSeconds: number;
    /** Limited slip differential: constant part (N·m) and part proportional to the torque. */
    differentialPreload: number;
    differentialLock: number;
  };
  brakes: { torque: number; frontShare: number; handbrakeTorque: number };
  steering: { lockDegrees: number; highSpeedDegrees: number };
  aerodynamics: { dragArea: number };
}

/** Values that may be zero or negative. Every other number must be positive. */
const FREE_NUMBERS = new Set([
  'centerOfMass.z',
  'tire.loadSensitivity',
  'suspension.front.antiRollBar',
  'suspension.rear.antiRollBar',
  'transmission.differentialPreload',
  'transmission.differentialLock',
]);

/** Compares the data with a complete example, so that missing or misspelt fields are reported. */
function compare(data: unknown, example: unknown, path: string, problems: string[]): void {
  if (Array.isArray(example)) {
    if (!Array.isArray(data) || data.length === 0) problems.push(`${path}: expected a list`);
  } else if (typeof example === 'object' && example !== null) {
    if (typeof data !== 'object' || data === null) {
      problems.push(`${path}: expected an object`);
      return;
    }
    const prefix = path ? `${path}.` : '';
    for (const [key, value] of Object.entries(example)) {
      compare((data as Record<string, unknown>)[key], value, prefix + key, problems);
    }
  } else if (typeof data !== typeof example) {
    problems.push(`${path}: expected a ${typeof example}`);
  } else if (typeof data === 'number') {
    if (!Number.isFinite(data)) problems.push(`${path}: expected a finite number`);
    else if (data <= 0 && !FREE_NUMBERS.has(path)) problems.push(`${path}: expected more than 0`);
  }
}

/** Checks external vehicle data and returns an independent copy. Throws listing every problem. */
export function parseVehicleSpec(data: unknown): VehicleSpec {
  const problems: string[] = [];
  compare(data, EXAMPLE, '', problems);
  if (problems.length === 0) {
    const spec = data as VehicleSpec;
    const { gears } = spec.transmission;
    const curve = spec.engine.torqueCurve;
    if (!gears.every((g, i) => g > 0 && (i === 0 || g < (gears[i - 1] ?? 0)))) {
      problems.push('transmission.gears: expected decreasing positive ratios');
    }
    if (
      !curve.every(
        ([rpm, torque], i) =>
          Number.isFinite(rpm) && torque >= 0 && (i === 0 || rpm > (curve[i - 1]?.[0] ?? 0)),
      )
    ) {
      problems.push('engine.torqueCurve: expected increasing rpm and torque of 0 or more');
    }
    if (spec.suspension.staticCompression >= spec.suspension.travel) {
      problems.push('suspension.staticCompression: expected less than the travel');
    }
    if (Math.abs(spec.centerOfMass.z) >= spec.wheelbase / 2) {
      problems.push('centerOfMass.z: expected a position between the axles');
    }
  }
  if (problems.length > 0) throw new Error(`Invalid vehicle data:\n${problems.join('\n')}`);
  return structuredClone(data as VehicleSpec);
}

/** Straight line interpolation of the torque curve, constant beyond its ends. */
export function fullThrottleTorque(curve: VehicleSpec['engine']['torqueCurve'], rpm: number) {
  let previous = curve[0] ?? [0, 0];
  for (const point of curve) {
    if (rpm <= point[0]) {
      const span = point[0] - previous[0];
      const t = span > 0 ? clamp((rpm - previous[0]) / span, 0, 1) : 1;
      return previous[1] + (point[1] - previous[1]) * t;
    }
    previous = point;
  }
  return previous[1];
}

const axle: AxleSuspension = { compressionDamping: 1, reboundDamping: 1, antiRollBar: 1 };

/** Only the structure matters here. */
const EXAMPLE: VehicleSpec = {
  name: '',
  mass: 1,
  centerOfMass: { height: 1, z: 0 },
  inertia: { pitch: 1, yaw: 1, roll: 1 },
  chassis: { halfWidth: 1, halfHeight: 1, halfLength: 1, clearance: 1 },
  wheelbase: 1,
  trackWidth: 1,
  wheel: { radius: 1, width: 1, inertia: 1 },
  tire: { grip: 1, loadSensitivity: 0, relaxationLength: 1 },
  suspension: { travel: 1, staticCompression: 1, front: axle, rear: axle },
  engine: { torqueCurve: [], idleRpm: 1, limiterRpm: 1, frictionTorque: 1, inertia: 1 },
  transmission: {
    gears: [],
    reverse: 1,
    final: 1,
    efficiency: 1,
    clutchTorque: 1,
    shiftSeconds: 1,
    differentialPreload: 0,
    differentialLock: 0,
  },
  brakes: { torque: 1, frontShare: 1, handbrakeTorque: 1 },
  steering: { lockDegrees: 1, highSpeedDegrees: 1 },
  aerodynamics: { dragArea: 1 },
};
