import * as THREE from 'three';
import type { SurfaceName } from '../terrain/surfaces';
import type { VehicleState } from '../vehicle/vehicle';

/** In the order in which the camera button shows them. */
const MODES = ['chase', 'far', 'top', 'hood', 'bumper', 'cockpit'] as const;
export type CameraMode = (typeof MODES)[number];

/** Distance behind the car and height of the two cameras that follow it. */
const FOLLOWING = {
  chase: { distance: 5.6, height: 2 },
  far: { distance: 8.2, height: 2.9 },
  /** From above, looking down the road ahead. */
  top: { distance: 4.5, height: 14 },
};
/** Places of the cameras fixed to a car, in chassis coordinates. */
export type CameraMounts = Record<'hood' | 'bumper' | 'cockpit', [number, number, number]>;
/** The driver looks slightly down, so that the dials are in sight. */
const COCKPIT_PITCH = -0.09;
const LOOK_HEIGHT = 0.9;
/** How much each surface shakes the car, from 0 to 1. */
const ROUGHNESS: Record<SurfaceName, number> = {
  asphalt: 0.15,
  packedDirt: 0.5,
  gravel: 1,
  wetDirt: 0.7,
  sand: 0.8,
  grass: 1,
  snow: 0.5,
  ice: 0.1,
};
/** Largest shake, in metres, and largest tilt in a curve, in radians. Small: the road comes first. */
const SHAKE = 0.035;
const TILT = 0.035;
const MIN_CLEARANCE = 0.8;
/** Speed, in m/s, above which the camera follows the direction of travel. */
const TRAVEL_SPEED = 4;

/** Two chase cameras (the close one is the default), hood, bumper and cockpit. */
export class CarCamera {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.08, 1500);
  mode: CameraMode = 'chase';
  /** Shake over rough ground and after jumps, and tilt in curves. */
  shake = true;
  #clock = 0;
  #jolt = 0;
  #load = 0;
  #travel: number | null = null;
  #roll = 0;
  /** Of the car on the screen. */
  mounts: CameraMounts = { hood: [0, 1.2, 0.5], bumper: [0, 0.6, 2], cockpit: [0.36, 1.1, -0.2] };
  #heading: number | null = null;
  #height = 0;
  readonly #rotation = new THREE.Quaternion();
  readonly #forward = new THREE.Vector3();

  next(): void {
    this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length] ?? 'chase';
    this.cut();
  }

  /** Forgets the previous position, for when the car is moved. */
  cut(): void {
    this.#heading = null;
    this.#travel = null;
    this.#jolt = this.#roll = this.#load = 0;
  }

  /** @param groundAt height of the ground, which the camera never goes below */
  update(
    state: VehicleState,
    elapsedSeconds: number,
    groundAt: (x: number, z: number) => number = () => 0,
  ): void {
    const { position, rotation, velocity, forwardSpeed } = state;
    this.#rotation.set(rotation.x, rotation.y, rotation.z, rotation.w);
    this.#forward.set(0, 0, 1).applyQuaternion(this.#rotation);

    if (this.mode === 'hood' || this.mode === 'bumper' || this.mode === 'cockpit') {
      this.camera.position
        .set(...this.mounts[this.mode])
        .applyQuaternion(this.#rotation)
        .add(position);
      this.camera.quaternion.copy(this.#rotation).multiply(HALF_TURN);
      if (this.mode === 'cockpit') this.camera.rotateX(COCKPIT_PITCH);
    } else {
      this.#follow(FOLLOWING[this.mode], position, velocity, forwardSpeed, elapsedSeconds);
      const eye = this.camera.position;
      eye.y = Math.max(eye.y, groundAt(eye.x, eye.z) + MIN_CLEARANCE);
      this.camera.lookAt(position.x, this.#height + LOOK_HEIGHT, position.z);
    }

    if (this.shake) this.#move(state, elapsedSeconds);

    // A wider view at speed makes it easier to feel how fast the car is.
    const fov = 60 + 14 * THREE.MathUtils.smoothstep(Math.abs(forwardSpeed), 10, 50);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  #move({ wheels, velocity, forwardSpeed }: VehicleState, elapsedSeconds: number): void {
    const speed = Math.abs(forwardSpeed);
    const load = wheels.reduce((sum, wheel) => sum + wheel.load, 0);
    const rough =
      wheels.reduce((sum, wheel) => sum + (wheel.surface ? ROUGHNESS[wheel.surface] : 0), 0) / 4;
    if (elapsedSeconds > 0) {
      this.#clock += elapsedSeconds;
      // A landing is a load much higher than the usual one.
      // The first frame only learns the load of the car at rest.
      if (this.#load === 0) this.#load = load;
      else this.#jolt = Math.max(this.#jolt, Math.min(1, load / this.#load - 1.4));
      this.#load += (load - this.#load) * (1 - Math.exp(-1.5 * elapsedSeconds));
      this.#jolt *= Math.exp(-7 * elapsedSeconds);
      const travel = Math.atan2(velocity.x, velocity.z);
      const turning =
        this.#travel === null || speed < TRAVEL_SPEED
          ? 0
          : (wrap(travel - this.#travel) / elapsedSeconds) * speed;
      this.#travel = travel;
      const lean = THREE.MathUtils.clamp((turning / 9.81) * TILT, -TILT, TILT);
      this.#roll += (lean - this.#roll) * (1 - Math.exp(-5 * elapsedSeconds));
    }
    const t = this.#clock;
    const amount = rough * THREE.MathUtils.smoothstep(speed, 3, 35) + 1.5 * Math.max(0, this.#jolt);
    // The fixed cameras move less, because they are close to what they see.
    const scale = this.mode === 'chase' || this.mode === 'far' || this.mode === 'top' ? 1 : 0.4;
    this.camera.position.y +=
      SHAKE * scale * amount * (Math.sin(t * 47) * 0.6 + Math.sin(t * 29) * 0.4);
    this.camera.rotateZ(this.#roll + 0.004 * scale * amount * Math.sin(t * 37));
  }

  #follow(
    { distance, height }: { distance: number; height: number },
    position: VehicleState['position'],
    velocity: VehicleState['velocity'],
    forwardSpeed: number,
    elapsedSeconds: number,
  ): void {
    const carHeading = Math.atan2(this.#forward.x, this.#forward.z);
    // In a slide the camera looks between the nose and the direction of travel.
    const travel = Math.atan2(velocity.x, velocity.z);
    const share = 0.5 * THREE.MathUtils.smoothstep(forwardSpeed, TRAVEL_SPEED, TRAVEL_SPEED * 2);
    const target = carHeading + wrap(travel - carHeading) * share;

    if (this.#heading === null) {
      this.#heading = target;
      this.#height = position.y;
    }
    // Exponential smoothing gives the same motion at any frame rate.
    this.#heading += wrap(target - this.#heading) * (1 - Math.exp(-6 * elapsedSeconds));
    this.#height += (position.y - this.#height) * (1 - Math.exp(-10 * elapsedSeconds));

    this.camera.position.set(
      position.x - Math.sin(this.#heading) * distance,
      this.#height + height,
      position.z - Math.cos(this.#heading) * distance,
    );
  }
}

/** Three.js cameras look along -Z and the car faces +Z. */
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

/** Angle in the range from -π to π. */
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
