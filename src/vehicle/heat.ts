import { ramp } from '../core/vec';
import type { VehicleSpec } from './spec';

/** Temperatures in °C. */
const AIR = 25;
/** The thermostat keeps a warm engine here while the radiator is enough. */
const ENGINE_WARM = 90;
const ENGINE_WEAKENS = 110;
const ENGINE_WEAKEST = 135;
/** Heat that reaches the coolant for each joule at the crankshaft. */
const COOLANT_SHARE = 0.55;
/** Interval above the fade temperature in which the pads reach their weakest. */
const FADE_INTERVAL = 250;

/** Coolant of the engine. Without enough radiator the engine protects itself and loses torque. */
export class EngineHeat {
  temperature = ENGINE_WARM;
  #energy = 0;

  constructor(private readonly spec: VehicleSpec) {}

  reset(): void {
    this.temperature = ENGINE_WARM;
    this.#energy = 0;
  }

  /** Part of the torque that remains. */
  get strength(): number {
    return 1 - 0.45 * ramp(this.temperature, ENGINE_WEAKENS, ENGINE_WEAKEST);
  }

  /** Work done by the combustion, in joules. */
  add(work: number): void {
    this.#energy += work * COOLANT_SHARE;
  }

  /** Once per step. The fan does part of the work of the wind when the car is slow. */
  update(dt: number, speed: number): void {
    const { heatCapacity, conductance } = this.spec.engine.cooling;
    const lost = conductance * (0.35 + 0.65 * ramp(speed, 0, 30)) * (this.temperature - AIR) * dt;
    this.temperature = Math.max(
      ENGINE_WARM,
      this.temperature + (this.#energy - lost) / heatCapacity,
    );
    this.#energy = 0;
  }
}

/** Discs of one axle. Each axle has a share of the discs equal to its share of the braking. */
export class BrakeHeat {
  temperature = AIR;
  #energy = 0;

  constructor(
    private readonly spec: VehicleSpec,
    private readonly front: boolean,
  ) {}

  reset(): void {
    this.temperature = AIR;
    this.#energy = 0;
  }

  /** Part of the braking force that remains. */
  get strength(): number {
    const { fadeTemperature } = this.spec.brakes;
    return 1 - 0.6 * ramp(this.temperature, fadeTemperature, fadeTemperature + FADE_INTERVAL);
  }

  /** Work done by the pads, in joules. */
  add(work: number): void {
    this.#energy += work;
  }

  update(dt: number, speed: number): void {
    const { heatCapacity, conductance, frontShare } = this.spec.brakes;
    const share = this.front ? frontShare : 1 - frontShare;
    const lost =
      share * conductance * (0.3 + 0.7 * ramp(speed, 0, 30)) * (this.temperature - AIR) * dt;
    this.temperature += (this.#energy - lost) / (share * heatCapacity);
    this.#energy = 0;
  }
}
