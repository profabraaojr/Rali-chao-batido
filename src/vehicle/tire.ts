import { clamp } from '../core/vec';
import type { Surface } from '../terrain/surfaces';

export interface TireForce {
  /** Along the wheel, positive pushes the car forward. */
  longitudinal: number;
  /** Across the wheel, positive pushes to the left. */
  lateral: number;
}

/** Slip beyond this value no longer changes the force, so the memory of the tyre stops there. */
const MAX_SLIP = 2;

/** Below this speed, in m/s, the tyre receives extra damping so that a parked car stays still. */
const DAMPED_SPEED = 3;
const DAMPING_SECONDS = 0.02;

/**
 * Share of the peak force for a normalised slip, where 1 is the slip of the peak.
 * Rises as in the brush model, then falls gently towards the sliding value.
 */
export function gripShare(slip: number, slideRatio: number): number {
  if (slip < 1) return slip * (3 - 3 * slip + slip * slip);
  const beyond = (slip - 1) / 2;
  return slideRatio + (1 - slideRatio) / (1 + beyond * beyond);
}

/**
 * Tyre with combined slip. The slip has memory (relaxation length): when rolling it converges to
 * the usual slip ratio and slip angle; at standstill it works as a spring that holds the car.
 */
export class Tire {
  /** Longitudinal slip ratio. Negative while braking. */
  slipRatio = 0;
  /** Tangent of the slip angle. */
  slipTangent = 0;

  reset(): void {
    this.slipRatio = 0;
    this.slipTangent = 0;
  }

  /**
   * @param slipSpeed speed of the tread against the ground, along the wheel (spin minus travel)
   * @param sideSpeed speed of the wheel to its left
   * @param rollSpeed speed of the wheel along its heading
   * @param friction peak friction coefficient for this surface and load
   */
  update(
    dt: number,
    slipSpeed: number,
    sideSpeed: number,
    rollSpeed: number,
    load: number,
    friction: number,
    surface: Surface,
    relaxationLength: number,
  ): TireForce {
    const gain = dt / relaxationLength;
    const decay = 1 / (1 + gain * Math.abs(rollSpeed));
    this.slipRatio = (this.slipRatio + gain * slipSpeed) * decay;
    this.slipTangent = (this.slipTangent - gain * sideSpeed) * decay;
    const size = Math.hypot(this.slipRatio, this.slipTangent);
    if (size > MAX_SLIP) {
      this.slipRatio *= MAX_SLIP / size;
      this.slipTangent *= MAX_SLIP / size;
    }

    const damping =
      DAMPING_SECONDS * clamp(1 - Math.hypot(rollSpeed, sideSpeed) / DAMPED_SPEED, 0, 1);
    const x = this.slipRatio + damping * slipSpeed;
    const y = this.slipTangent - damping * sideSpeed;
    const total = Math.hypot(x, y);
    if (total < 1e-9 || load <= 0) return { longitudinal: 0, lateral: 0 };

    const force = load * friction * gripShare(total / surface.peakSlip, surface.slideRatio);
    return { longitudinal: (force * x) / total, lateral: (force * y) / total };
  }
}
