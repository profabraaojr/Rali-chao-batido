import { compareWithExample } from '../core/validate';
import { clamp } from '../core/vec';
import { SURFACE_NAMES, type SurfaceName } from '../terrain/surfaces';

export interface AxleSuspension {
  travel: number;
  /** Compression that the spring needs to carry the load of the wheel. Defines its rate. */
  staticCompression: number;
  /** Ride height above the original, in metres, from the seat of the spring. */
  lift: number;
  /** Damper rates, in N·s/m. */
  compressionDamping: number;
  reboundDamping: number;
  /** Force per metre of difference between the two sides, in N/m. */
  antiRollBar: number;
}

/** Limited slip differential: constant part (N·m) and part proportional to the torque. */
export interface Differential {
  preload: number;
  lock: number;
}

/** What a tyre changes on one surface, as factors of the original tyre. */
export interface TireOnSurface {
  grip: number;
  rollingResistance: number;
  /** Slip of the peak force. Less slip answers sooner; more slip forgives more. */
  peakSlip: number;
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
    /** Surfaces that are not listed behave as with the original tyre. */
    surfaces?: Partial<Record<SurfaceName, TireOnSurface>>;
  };
  suspension: {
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
    turbo: {
      /** Torque added to the curve at full pressure, as a fraction of it. */
      boost: number;
      /** Time constant of the pressure, with the engine at `fullRpm` or more. */
      spoolSeconds: number;
      /** Lowest engine speed that gives full pressure. */
      fullRpm: number;
    };
    /** Heat stored per degree (J/K) and lost per degree at speed (W/K). */
    cooling: { heatCapacity: number; conductance: number };
  };
  transmission: {
    gears: number[];
    reverse: number;
    final: number;
    efficiency: number;
    clutchTorque: number;
    /** Highest torque that the driver lets through while slipping the clutch at the start. */
    launchTorque: number;
    shiftSeconds: number;
    /** Part of the torque sent to the front axle: 1 is front wheel drive, 0 is rear wheel drive. */
    frontShare: number;
    frontDifferential: Differential;
    /** Only used by the cars that drive both axles. */
    centerDifferential: Differential;
    rearDifferential: Differential;
  };
  brakes: {
    torque: number;
    frontShare: number;
    handbrakeTorque: number;
    /** Of all the discs together: heat stored per degree (J/K) and lost per degree (W/K). */
    heatCapacity: number;
    conductance: number;
    /** The pads lose strength above this temperature, in °C. */
    fadeTemperature: number;
  };
  steering: { lockDegrees: number; highSpeedDegrees: number };
  aerodynamics: { dragArea: number };
}

/** Values that may be zero or negative. Every other number must be positive. */
const FREE_NUMBERS = new Set([
  'centerOfMass.z',
  'tire.loadSensitivity',
  'suspension.front.antiRollBar',
  'suspension.rear.antiRollBar',
  'suspension.front.lift',
  'suspension.rear.lift',
  'engine.turbo.boost',
  'transmission.frontShare',
  ...['front', 'center', 'rear'].flatMap((place) => [
    `transmission.${place}Differential.preload`,
    `transmission.${place}Differential.lock`,
  ]),
]);

/** Checks external vehicle data and returns an independent copy. Throws listing every problem. */
export function parseVehicleSpec(data: unknown): VehicleSpec {
  const problems: string[] = [];
  compareWithExample(data, EXAMPLE, FREE_NUMBERS, problems);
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
    for (const axle of ['front', 'rear'] as const) {
      const { staticCompression, lift, travel } = spec.suspension[axle];
      const rest = staticCompression - lift;
      if (rest <= 0 || rest >= travel) {
        problems.push(`suspension.${axle}: expected to rest inside the travel`);
      }
    }
    for (const [surface, tire] of Object.entries(spec.tire.surfaces ?? {})) {
      if (!SURFACE_NAMES.includes(surface as SurfaceName)) {
        problems.push(`tire.surfaces.${surface}: unknown surface`);
      }
      compareWithExample(tire, NEUTRAL_TIRE, new Set(), problems, `tire.surfaces.${surface}`);
    }
    const { frontShare } = spec.transmission;
    if (frontShare < 0 || frontShare > 1) {
      problems.push('transmission.frontShare: expected a value from 0 to 1');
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

const NEUTRAL_TIRE: TireOnSurface = { grip: 1, rollingResistance: 1, peakSlip: 1 };

/** Factors of the tyre on a surface. */
export const tireOn = ({ tire }: VehicleSpec, surface: SurfaceName): TireOnSurface =>
  tire.surfaces?.[surface] ?? NEUTRAL_TIRE;

const axle: AxleSuspension = {
  travel: 1,
  staticCompression: 1,
  lift: 0,
  compressionDamping: 1,
  reboundDamping: 1,
  antiRollBar: 1,
};
const differential: Differential = { preload: 0, lock: 0 };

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
  suspension: { front: axle, rear: axle },
  engine: {
    torqueCurve: [],
    idleRpm: 1,
    limiterRpm: 1,
    frictionTorque: 1,
    inertia: 1,
    turbo: { boost: 0, spoolSeconds: 1, fullRpm: 1 },
    cooling: { heatCapacity: 1, conductance: 1 },
  },
  transmission: {
    gears: [],
    reverse: 1,
    final: 1,
    efficiency: 1,
    clutchTorque: 1,
    launchTorque: 1,
    shiftSeconds: 1,
    frontShare: 0,
    frontDifferential: differential,
    centerDifferential: differential,
    rearDifferential: differential,
  },
  brakes: {
    torque: 1,
    frontShare: 1,
    handbrakeTorque: 1,
    heatCapacity: 1,
    conductance: 1,
    fadeTemperature: 1,
  },
  steering: { lockDegrees: 1, highSpeedDegrees: 1 },
  aerodynamics: { dragArea: 1 },
};
