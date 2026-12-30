import { clamp, ramp } from '../core/vec';
import { slideShare } from '../render/driving-effects';
import type { SurfaceName } from '../terrain/surfaces';
import type { VehicleState } from '../vehicle/vehicle';

/*
 * What the car sounds like, as numbers. No sound is made here, so that it can be tested: the
 * graph of the browser only takes these values.
 */

export interface EngineVoice {
  /** Frequency of the firing of the cylinders, in Hz. */
  frequency: number;
  /** Frequency up to which the sound passes, which opens with the pedal. */
  brightness: number;
  level: number;
  /** Whistle of the turbo. */
  whistle: number;
  whistleFrequency: number;
}

/** A four stroke engine of four cylinders fires twice in each turn. */
export function engineVoice(rpm: number, throttle: number, boost: number): EngineVoice {
  const turning = ramp(rpm, 800, 7500);
  return {
    frequency: Math.max(20, rpm / 30),
    brightness: 260 + 1500 * turning + 2200 * throttle,
    level: 0.22 + 0.3 * turning + 0.34 * throttle,
    whistle: 0.09 * boost * boost,
    whistleFrequency: 1900 + 4200 * boost,
  };
}

export interface RoadVoice {
  /** Rolling noise of the tyres: stones and earth are loud, asphalt is quiet. */
  roll: number;
  rollFrequency: number;
  /** Tyres sliding on loose ground, and on asphalt. */
  skid: number;
  squeal: number;
  wind: number;
  brake: number;
}

const ROLL: Record<SurfaceName, [level: number, frequency: number]> = {
  asphalt: [0.12, 420],
  packedDirt: [0.34, 700],
  gravel: [0.62, 1500],
  wetDirt: [0.3, 380],
  sand: [0.4, 520],
  grass: [0.38, 950],
  snow: [0.25, 600],
  ice: [0.1, 900],
};

export function roadVoice({ wheels, forwardSpeed, braking }: VehicleState): RoadVoice {
  const speed = Math.abs(forwardSpeed);
  const moving = ramp(speed, 0.5, 30);
  let roll = 0;
  let frequency = 0;
  let skid = 0;
  let squeal = 0;
  let touching = 0;
  for (const wheel of wheels) {
    if (!wheel.surface) continue;
    touching += 1;
    const [level, tone] = ROLL[wheel.surface];
    roll += level;
    frequency += tone;
    const slide = slideShare(wheel) * ramp(speed, 1, 8);
    if (wheel.surface === 'asphalt') squeal = Math.max(squeal, slide);
    else skid = Math.max(skid, slide);
  }
  return {
    roll: touching === 0 ? 0 : (roll / touching) * moving,
    rollFrequency: touching === 0 ? 600 : frequency / touching,
    skid: 0.7 * skid,
    squeal: 0.35 * squeal,
    wind: 0.5 * ramp(speed, 10, 55) ** 1.5,
    brake: braking ? 0.05 * ramp(speed, 2, 10) * (1 - ramp(speed, 14, 30)) : 0,
  };
}

/** Strength of a blow, from 0 to 1, from what changed in the car between two frames. */
export class Impacts {
  #velocity: VehicleState['velocity'] | null = null;
  #load = 0;

  clear(): void {
    this.#velocity = null;
  }

  update({ velocity, wheels }: VehicleState): number {
    const load = wheels.reduce((sum, wheel) => sum + wheel.load, 0);
    const before = this.#velocity;
    const usual = this.#load;
    this.#velocity = { ...velocity };
    this.#load = before ? usual + (load - usual) * 0.2 : load;
    if (!before) return 0;
    // A crash changes the speed at once; a landing puts a load far above the usual one.
    const crash = Math.hypot(velocity.x - before.x, velocity.z - before.z);
    const landing = usual > 0 ? load / usual - 1.8 : 0;
    return clamp(Math.max((crash - 1.2) / 6, landing), 0, 1);
  }
}
