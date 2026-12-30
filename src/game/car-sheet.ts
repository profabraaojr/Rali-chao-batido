import { ramp } from '../core/vec';
import { fullThrottleTorque, type VehicleSpec } from '../vehicle/spec';

/** Results of a car in the simulation, checked by tests/unit/garage.test.ts. */
export interface CarSheet {
  /** On dry asphalt, in km/h. */
  topSpeed: number;
  /** From 0 to 100 km/h on dry asphalt, in seconds. */
  zeroToHundred: number;
  /** From 100 km/h on packed dirt, in metres. */
  brakingDistance: number;
  /** Sideways acceleration on packed dirt, in g. */
  cornering: number;
}

const WATTS_PER_HORSEPOWER = 735.5;

/** Full throttle with the highest pressure that the turbo keeps at this speed. */
const torqueAt = ({ torqueCurve, turbo }: VehicleSpec['engine'], rpm: number): number =>
  fullThrottleTorque(torqueCurve, rpm) *
  (1 + turbo.boost * ramp(rpm, 0.45 * turbo.fullRpm, turbo.fullRpm));

/** Highest power of the engine, in metric horsepower (cv). */
export function peakPower({ engine }: VehicleSpec): number {
  let watts = 0;
  for (let rpm = engine.idleRpm; rpm <= engine.limiterRpm; rpm += 10) {
    watts = Math.max(watts, (torqueAt(engine, rpm) * rpm * Math.PI) / 30);
  }
  return watts / WATTS_PER_HORSEPOWER;
}

export function peakTorque({ engine }: VehicleSpec): number {
  return Math.max(...engine.torqueCurve.map(([rpm]) => torqueAt(engine, rpm)));
}

/** Bars of the garage, from 0 to 1. The full bar is a car better than any that exists here. */
export function ratings(sheet: CarSheet) {
  return {
    acceleration: Math.min(1, 3.8 / sheet.zeroToHundred),
    speed: Math.min(1, sheet.topSpeed / 240),
    braking: Math.min(1, 42 / sheet.brakingDistance),
    cornering: Math.min(1, sheet.cornering / 0.78),
  };
}
