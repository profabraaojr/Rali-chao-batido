import { clamp, ramp } from '../core/vec';
import { fullThrottleTorque, type VehicleSpec } from './spec';

const RPM_TO_RAD = Math.PI / 30;

/** Pause between automatic shifts, in seconds. Avoids hunting between two gears. */
const AUTO_SHIFT_PAUSE = 0.5;

/**
 * Engine, automatic clutch, gearbox and limited slip differential.
 * The clutch and the differential are friction couplings: each step applies the torque that would
 * equalise the two sides, limited by their capacity. This stays stable without a tiny time step.
 */
export class Drivetrain {
  /** 1 to n; -1 is reverse. */
  gear = 1;
  #engineSpeed: number;
  #shiftTimer = 0;
  #sinceShift = AUTO_SHIFT_PAUSE;
  #fuelCut = false;

  constructor(private readonly spec: VehicleSpec) {
    this.#engineSpeed = spec.engine.idleRpm * RPM_TO_RAD;
  }

  get rpm(): number {
    return this.#engineSpeed / RPM_TO_RAD;
  }

  get shifting(): boolean {
    return this.#shiftTimer > 0;
  }

  /** Engine turns per wheel turn. Negative in reverse. */
  get ratio(): number {
    return this.#ratioOf(this.gear);
  }

  reset(): void {
    this.gear = 1;
    this.#engineSpeed = this.spec.engine.idleRpm * RPM_TO_RAD;
    this.#shiftTimer = 0;
    this.#sinceShift = AUTO_SHIFT_PAUSE;
    this.#fuelCut = false;
  }

  shiftTo(gear: number): void {
    if (gear === this.gear || this.shifting) return;
    if (gear !== -1 && (gear < 1 || gear > this.spec.transmission.gears.length)) return;
    this.gear = gear;
    this.#shiftTimer = this.spec.transmission.shiftSeconds;
    this.#sinceShift = 0;
  }

  /** Advances shift timers and, in automatic mode, chooses the forward gear. Once per step. */
  updateGear(dt: number, automatic: boolean, throttle: number, forwardSpeed: number): void {
    this.#shiftTimer = Math.max(0, this.#shiftTimer - dt);
    this.#sinceShift += dt;
    if (!automatic || this.gear < 1 || this.shifting) return;
    if (this.#sinceShift < AUTO_SHIFT_PAUSE) return;

    // Road speed decides, not engine speed: wheelspin on loose ground must not cause a shift.
    const { limiterRpm } = this.spec.engine;
    const wheelRpm = Math.max(0, forwardSpeed) / this.spec.wheel.radius / RPM_TO_RAD;
    // Lifting off or braking keeps the gear, for engine braking and to be ready for the exit.
    const upAt = limiterRpm * (throttle > 0.1 ? 0.5 + 0.42 * throttle : 0.92);
    const downAt = limiterRpm * (0.3 + 0.42 * throttle);
    if (wheelRpm * this.ratio > upAt) this.shiftTo(this.gear + 1);
    else if (this.gear > 1 && wheelRpm * this.#ratioOf(this.gear - 1) < downAt) {
      this.shiftTo(this.gear - 1);
    }
  }

  /** Runs one substep and returns the torque on the left and right driven wheels. */
  drive(dt: number, throttle: number, left: number, right: number): [number, number] {
    const { engine, transmission, wheel } = this.spec;
    const ratio = this.ratio;
    const gearboxSpeed = ((left + right) / 2) * ratio;

    if (this.rpm > engine.limiterRpm) this.#fuelCut = true;
    else if (this.rpm < engine.limiterRpm - 150) this.#fuelCut = false;

    // The idle controller opens the throttle by itself when the engine is about to stall.
    const idle = clamp((engine.idleRpm + 100 - this.rpm) / 200, 0, 1) * 0.6;
    const opening = this.#fuelCut || this.shifting ? 0 : Math.max(throttle, idle);
    const friction = engine.frictionTorque * (0.35 + 0.65 * (this.rpm / engine.limiterRpm));
    const engineTorque =
      opening * fullThrottleTorque(engine.torqueCurve, this.rpm) - (1 - opening) * friction;

    // The driver slips the clutch at low speed, as in a standing start.
    const biteEnd = 2000 + 1200 * throttle;
    const bite = Math.max(
      ramp(this.rpm, 1000, biteEnd) * (throttle > 0.02 ? 1 : 0),
      ramp(gearboxSpeed / RPM_TO_RAD, 900, 2200),
    );
    const capacity = this.shifting ? 0 : transmission.clutchTorque * bite;
    const wheelSideInertia = (2 * wheel.inertia) / (ratio * ratio);
    const matching =
      (this.#engineSpeed - gearboxSpeed) / (dt * (1 / engine.inertia + 1 / wheelSideInertia));
    const clutchTorque = clamp(matching, -capacity, capacity);
    this.#engineSpeed = Math.max(
      0,
      this.#engineSpeed + (dt * (engineTorque - clutchTorque)) / engine.inertia,
    );

    const axleTorque = clutchTorque * ratio * transmission.efficiency;
    const lockLimit =
      transmission.differentialPreload + transmission.differentialLock * Math.abs(axleTorque);
    const transfer = clamp(((left - right) * wheel.inertia) / (2 * dt), -lockLimit, lockLimit);
    return [axleTorque / 2 - transfer, axleTorque / 2 + transfer];
  }

  #ratioOf(gear: number): number {
    const { gears, reverse, final } = this.spec.transmission;
    return gear < 0 ? -reverse * final : (gears[gear - 1] ?? 1) * final;
  }
}
