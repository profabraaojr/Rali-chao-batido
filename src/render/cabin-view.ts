import * as THREE from 'three';
import type { CabinModel } from '../assets/car-model';
import type { VehicleState } from '../vehicle/vehicle';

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
  readonly #rpm: Turning;
  readonly #speed: Turning;

  constructor(model: CabinModel) {
    this.#steering = new Turning(model.steering.clone());
    this.#rpm = new Turning(model.needle_rpm.clone());
    this.#speed = new Turning(model.needle_speed.clone());
    const turning = [this.#steering, this.#rpm, this.#speed].map(({ object }) => object);
    this.group.add(model.cabin.clone(), ...turning);
  }

  update({ rpm, forwardSpeed, wheels }: VehicleState): void {
    // Positive steering is to the left: counter-clockwise for the driver.
    this.#steering.turn(-(wheels[0]?.steer ?? 0) * STEERING_RATIO);
    this.#rpm.turn(needleAngle('rpm', rpm));
    this.#speed.turn(needleAngle('speed', Math.abs(forwardSpeed) * 3.6));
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
