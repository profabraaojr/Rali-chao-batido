import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import type { CarCamera } from '../camera/car-camera';
import { DrivingEffects } from '../render/driving-effects';
import { VehicleView } from '../render/vehicle-view';
import { interpolate } from '../vehicle/interpolate';
import type { Vehicle, VehicleState } from '../vehicle/vehicle';

/** Joins the simulated car, its image and the camera. */
export class CarDisplay {
  /** The car and everything that it leaves on the ground and in the air. */
  readonly scenery = new THREE.Group();
  readonly view: VehicleView;
  readonly #effects: DrivingEffects | null;
  #headlamps = true;
  #previous: VehicleState;
  #current: VehicleState;
  #inside = false;

  constructor(
    private readonly vehicle: Vehicle,
    private readonly assets: CarAssets,
    private readonly camera: CarCamera,
    private readonly groundAt?: (x: number, z: number) => number,
  ) {
    this.#previous = this.#current = vehicle.state();
    this.view = new VehicleView(assets.model, this.#current, vehicle.spec);
    this.scenery.add(this.view.group);
    this.#effects = assets.files.effects ? new DrivingEffects(vehicle.spec.wheel) : null;
    if (this.#effects) this.scenery.add(this.#effects.group);
    camera.mounts = assets.files.cameras;
    camera.cut();
  }

  /** Call after each simulation step. */
  capture(): void {
    this.#previous = this.#current;
    this.#current = this.vehicle.state();
  }

  /** Call after the car is moved, so that it does not appear to fly to the new place. */
  cut(): void {
    this.#previous = this.#current = this.vehicle.state();
    this.camera.cut();
    this.#effects?.cut();
  }

  toggleHeadlamps(): void {
    this.#headlamps = !this.#headlamps;
    this.view.setHeadlamps(this.#headlamps);
  }

  frame(alpha: number, elapsedSeconds: number): VehicleState {
    const shown = interpolate(this.#previous, this.#current, alpha);
    this.#followCamera();
    this.view.update(shown);
    if (this.#effects) {
      this.#effects.update(shown, elapsedSeconds);
      this.view.dirt.gather(shown, elapsedSeconds);
    }
    this.camera.update(shown, elapsedSeconds, this.groundAt);
    return shown;
  }

  /** Shows the cabin to the camera inside the car, and fetches it the first time. */
  #followCamera(): void {
    const inside = this.camera.mode === 'cockpit';
    if (inside === this.#inside) return;
    this.#inside = inside;
    this.view.setInside(inside);
    if (!inside) return;
    this.assets.cabin().then(
      (cabin) => this.view.setCabin(cabin),
      // The simple inside stays on the screen; the next change of camera tries again.
      (error: unknown) => console.error(error),
    );
  }
}
