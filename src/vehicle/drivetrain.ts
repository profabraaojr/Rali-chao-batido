import { clamp, ramp } from '../core/vec';
import { EngineHeat } from './heat';
import { fullThrottleTorque, type VehicleSpec } from './spec';

const RPM_TO_RAD = Math.PI / 30;

/** Pause between automatic shifts, in seconds. Avoids hunting between two gears. */
const AUTO_SHIFT_PAUSE = 0.5;

const PRESSURE_DROP_SECONDS = 0.25;

/**
 * Engine, automatic clutch, gearbox and limited slip differentials: one for each driven axle and,
 * when both are driven, one between them. The clutch and the differentials are friction couplings: each step applies the torque that would
 * equalise the two sides, limited by their capacity. This stays stable without a tiny time step.
 */
export class Drivetrain {
  /** 1 to n; -1 is reverse. */
  gear = 1;
  #engineSpeed: number;
  #shiftTimer = 0;
  #sinceShift = AUTO_SHIFT_PAUSE;
  #fuelCut = false;
  #pressure = 0;
  readonly heat: EngineHeat;

  constructor(private readonly spec: VehicleSpec) {
    this.#engineSpeed = spec.engine.idleRpm * RPM_TO_RAD;
    this.heat = new EngineHeat(spec);
  }

  get rpm(): number {
    return this.#engineSpeed / RPM_TO_RAD;
  }

  /** Pressure of the turbo, from 0 to 1. Always 0 in the engines without extra pressure. */
  get boost(): number {
    return this.spec.engine.turbo.boost > 0 ? this.#pressure : 0;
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
    this.#pressure = 0;
    this.heat.reset();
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

  /** Speed at the output of the gearbox, from the speeds of the wheels: front left first. */
  outputSpeed([fl = 0, fr = 0, rl = 0, rr = 0]: readonly number[]): number {
    const { frontShare } = this.spec.transmission;
    return (frontShare * (fl + fr) + (1 - frontShare) * (rl + rr)) / 2;
  }

  /**
   * Runs one substep and returns the torque on each wheel. `openCenter` frees the centre
   * differential, as rally cars do with the handbrake, so that the rear wheels can lock.
   */
  drive(dt: number, throttle: number, speeds: readonly number[], openCenter = false): number[] {
    const { engine, transmission, wheel } = this.spec;
    const ratio = this.ratio;
    const gearboxSpeed = this.outputSpeed(speeds) * ratio;

    if (this.rpm > engine.limiterRpm) this.#fuelCut = true;
    else if (this.rpm < engine.limiterRpm - 150) this.#fuelCut = false;

    // The idle controller opens the throttle by itself when the engine is about to stall.
    const idle = clamp((engine.idleRpm + 100 - this.rpm) / 200, 0, 1) * 0.6;
    const opening = this.#fuelCut || this.shifting ? 0 : Math.max(throttle, idle);
    const friction = engine.frictionTorque * (0.35 + 0.65 * (this.rpm / engine.limiterRpm));
    this.#updatePressure(dt, opening);
    const combustion =
      opening *
      fullThrottleTorque(engine.torqueCurve, this.rpm) *
      (1 + engine.turbo.boost * this.#pressure) *
      this.heat.strength;
    this.heat.add(combustion * this.#engineSpeed * dt);
    const engineTorque = combustion - (1 - opening) * friction;

    // The driver slips the clutch at low speed, as in a standing start.
    const biteEnd = 2000 + 1200 * throttle;
    const slipping = throttle > 0.02 ? ramp(this.rpm, 1000, biteEnd) : 0;
    const closed = ramp(gearboxSpeed / RPM_TO_RAD, 900, 2200);
    const capacity = this.shifting
      ? 0
      : Math.max(transmission.launchTorque * slipping, transmission.clutchTorque * closed);
    const shares = [transmission.frontShare, 1 - transmission.frontShare];
    const shareSquares = shares.reduce((sum, share) => sum + share * share, 0);
    const wheelSideInertia = (2 * wheel.inertia) / shareSquares / (ratio * ratio);
    const matching =
      (this.#engineSpeed - gearboxSpeed) / (dt * (1 / engine.inertia + 1 / wheelSideInertia));
    const clutchTorque = clamp(matching, -capacity, capacity);
    this.#engineSpeed = Math.max(
      0,
      this.#engineSpeed + (dt * (engineTorque - clutchTorque)) / engine.inertia,
    );

    const total = clutchTorque * ratio * transmission.efficiency;
    const [fl = 0, fr = 0, rl = 0, rr = 0] = speeds;
    let toRear = 0;
    if (shares.every((share) => share > 0) && !openCenter) {
      const { preload, lock } = transmission.centerDifferential;
      const limit = preload + lock * Math.abs(total);
      toRear = clamp((((fl + fr - rl - rr) / 2) * wheel.inertia) / dt, -limit, limit);
    }
    return shares.flatMap((share, axle) => {
      if (share === 0) return [0, 0];
      const torque = total * share + (axle === 0 ? -toRear : toRear);
      const { preload, lock } =
        axle === 0 ? transmission.frontDifferential : transmission.rearDifferential;
      const limit = preload + lock * Math.abs(torque);
      const difference = axle === 0 ? fl - fr : rl - rr;
      const transfer = clamp((difference * wheel.inertia) / (2 * dt), -limit, limit);
      return [torque / 2 - transfer, torque / 2 + transfer];
    });
  }

  /** The pressure follows the throttle and the engine speed late, and drops when lifting off. */
  #updatePressure(dt: number, opening: number): void {
    const { fullRpm, spoolSeconds } = this.spec.engine.turbo;
    const target = opening * ramp(this.rpm, 0.45 * fullRpm, fullRpm);
    const seconds = target > this.#pressure ? spoolSeconds : PRESSURE_DROP_SECONDS;
    this.#pressure += (target - this.#pressure) * Math.min(1, dt / seconds);
  }

  #ratioOf(gear: number): number {
    const { gears, reverse, final } = this.spec.transmission;
    return gear < 0 ? -reverse * final : (gears[gear - 1] ?? 1) * final;
  }
}
