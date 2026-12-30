import * as THREE from 'three';
import type { CabinModel } from '../assets/car-model';
import type { VehicleState } from '../vehicle/vehicle';
import { DigitalDash } from './digital-dash';

/** Turns of the steering wheel for each turn of the front wheels. */
const STEERING_RATIO = 8;

/** Scale of the dials, as drawn by tools/blender/dials.py: degrees clockwise from straight down. */
const DIAL_START = 45;
const DIAL_SWEEP = 270;
const DIAL_MAXIMUM = { rpm: 8000, speed: 200 };

/** Angle, in radians, of the needle that shows a value. It stops at the ends of the scale. */
export function needleAngle(dial: keyof typeof DIAL_MAXIMUM, value: number): number {
  const share = THREE.MathUtils.clamp(value / DIAL_MAXIMUM[dial], 0, 1);
  return THREE.MathUtils.degToRad(DIAL_START + DIAL_SWEEP * share);
}

/** Inside of the car around the driver, with the steering wheel and the dials in motion. */
export class CabinView {
  readonly group = new THREE.Group();
  readonly #steering: Turning;
  readonly #rpm: Turning | null;
  readonly #speed: Turning | null;
  readonly #dash: DigitalDash | null;

  constructor(model: CabinModel, limiterRpm: number) {
    this.#steering = new Turning(model.steering.clone());
    this.#rpm = model.needle_rpm ? new Turning(model.needle_rpm.clone()) : null;
    this.#speed = model.needle_speed ? new Turning(model.needle_speed.clone()) : null;
    this.#dash = model.screen ? new DigitalDash(model.screen.clone(), limiterRpm) : null;
    this.group.add(model.cabin.clone());
    for (const part of [this.#steering, this.#rpm, this.#speed, this.#dash]) {
      if (part) this.group.add(part.object);
    }
  }

  update(state: VehicleState): void {
    const { rpm, forwardSpeed, wheels } = state;
    // Positive steering is to the left: counter-clockwise for the driver.
    this.#steering.turn(-(wheels[0]?.steer ?? 0) * STEERING_RATIO);
    this.#rpm?.turn(needleAngle('rpm', rpm));
    this.#speed?.turn(needleAngle('speed', Math.abs(forwardSpeed) * 3.6));
    this.#dash?.update(state);
  }
}

/** Part that turns in its own tilted plane. Positive angles are clockwise for the driver. */
class Turning {
  readonly #rest: THREE.Quaternion;
  readonly #turn = new THREE.Quaternion();

  constructor(readonly object: THREE.Object3D) {
    this.#rest = object.quaternion.clone();
  }

  turn(angle: number): void {
    this.#turn.setFromAxisAngle(AXIS, angle);
    this.object.quaternion.copy(this.#rest).multiply(this.#turn);
  }
}

const AXIS = new THREE.Vector3(0, 0, 1);
