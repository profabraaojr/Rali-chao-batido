import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import { STEP_SECONDS } from '../core/fixed-step';
import type { Vec3 } from '../core/vec';
import { skillOf } from '../game/championship';
import { autopilot } from '../game/driver';
import { StageRun } from '../game/stage-run';
import { type Atmosphere, atmosphereOf } from '../render/atmosphere';
import { DrivingEffects } from '../render/driving-effects';
import { createHorizon, createSky } from '../render/landscape';
import { createTrackView } from '../render/track-view';
import { type Livery, VehicleView } from '../render/vehicle-view';
import type { Stage } from '../track/stage';
import type { Text } from '../ui/text';
import { interpolate } from '../vehicle/interpolate';
import type { VehicleSpec } from '../vehicle/spec';
import type { VehicleState } from '../vehicle/vehicle';
import type { Activity } from './activity';
import { FieldDisplay } from './field';

/** Seconds of each shot. */
const SHOT = 4.5;
const SHOTS = ['roadside', 'low', 'above', 'front'] as const;

/** The film of the opening: cars driven by the computer, seen as in a broadcast of a rally. */
export class Attract implements Activity {
  readonly scenery = new THREE.Group();
  readonly atmosphere: Atmosphere;
  readonly #view: VehicleView;
  readonly #effects: DrivingEffects;
  readonly #field: FieldDisplay;
  #previous: VehicleState;
  #current: VehicleState;
  #seconds = 0;
  #shot = -1;
  readonly #stand = new THREE.Vector3();

  private constructor(
    private readonly run: StageRun,
    assets: CarAssets,
    spec: VehicleSpec,
    livery: Livery,
    private readonly camera: THREE.PerspectiveCamera,
    text: Text,
  ) {
    // Late afternoon, the best light of the region.
    this.atmosphere = { ...atmosphereOf('cerrado', 'sunset'), far: 1500 };
    this.#previous = this.#current = run.vehicle.state();
    this.#view = new VehicleView(assets.model, this.#current, spec, livery, false);
    this.#effects = new DrivingEffects(spec.wheel, { wet: false, sky: this.atmosphere.sky });
    const colours = ['#ffd100', '#c8102e'];
    this.#field = new FieldDisplay(run.rivals, {
      slot: 0,
      rivals: colours.map((body) => ({
        skill: skillOf('medium', 0),
        livery: { zones: livery.zones, job: { colors: { body } } },
        spec,
        assets,
      })),
    });
    this.scenery.add(
      createTrackView(run.stage, text.race, this.atmosphere.sky),
      ...(this.atmosphere.dome
        ? [createSky(this.atmosphere.sky, this.atmosphere.dome, this.atmosphere.sun.direction)]
        : []),
      ...createHorizon(this.atmosphere.sky, true, 0.75),
      this.#view.group,
      this.#effects.group,
      this.#field.scenery,
    );
  }

  static async create(
    stage: Stage,
    spec: VehicleSpec,
    assets: CarAssets,
    livery: Livery,
    camera: THREE.PerspectiveCamera,
    text: Text,
  ): Promise<Attract> {
    const rivals = [0, 1].map((i) => ({
      spec: structuredClone(spec),
      skill: skillOf('medium', i),
    }));
    const run = await StageRun.create(stage, structuredClone(spec), rivals, 0);
    // The film starts with the cars already at speed, well after the start.
    for (let i = 0; i < 14 / STEP_SECONDS; i += 1) run.step(autopilot(run, skillOf('medium', 1)));
    return new Attract(run, assets, spec, livery, camera, text);
  }

  step(): void {
    this.run.step(autopilot(this.run, skillOf('medium', 1)));
    if (this.run.race.phase === 'finished') this.run.restart();
    this.#previous = this.#current;
    this.#current = this.run.vehicle.state();
    this.#field.capture();
  }

  frame(alpha: number, elapsedSeconds: number): Vec3 {
    const car = interpolate(this.#previous, this.#current, alpha);
    this.#view.update(car);
    this.#effects.update(car, elapsedSeconds);
    this.#film(car, this.#field.frame(alpha), elapsedSeconds);
    return car.position;
  }

  updateStatus(): void {}
  command(): void {}
  setVisible(): void {}

  dispose(): void {
    this.run.dispose();
  }

  #film(car: VehicleState, others: VehicleState['position'][], elapsedSeconds: number): void {
    this.#seconds += elapsedSeconds;
    const shot = Math.floor(this.#seconds / SHOT) % SHOTS.length;
    const { position, rotation } = car;
    const q = new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w);
    const at = (x: number, y: number, z: number) =>
      new THREE.Vector3(x, y, z).applyQuaternion(q).add(position);
    const ground = this.run.stage.course.terrain.heightAt;
    if (shot !== this.#shot) {
      this.#shot = shot;
      // A camera standing beside the road, a little ahead of the car.
      this.#stand.copy(at(7, 1, 34));
      this.#stand.y = ground(this.#stand.x, this.#stand.z) + 1.1;
    }
    const eye = this.camera.position;
    const t = (this.#seconds % SHOT) / SHOT;
    let fov = 50;
    if (SHOTS[shot] === 'roadside') {
      eye.copy(this.#stand);
      fov = 40;
    } else if (SHOTS[shot] === 'low') {
      eye.copy(at(-4.5 + t, 1.2, -7.5));
      fov = 55;
    } else if (SHOTS[shot] === 'above') {
      const angle = t * 1.6;
      eye.set(position.x + Math.sin(angle) * 11, position.y + 7, position.z + Math.cos(angle) * 11);
    } else {
      eye.copy(at(3.4, 1.2, 9 - t * 2));
      fov = 55;
    }
    eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 0.5);
    // Never inside another car: the camera rises over it.
    for (const other of others) {
      if (Math.hypot(other.x - eye.x, other.z - eye.z) < 4.5) eye.y = Math.max(eye.y, other.y + 4);
    }
    this.camera.lookAt(position.x, position.y + 0.7, position.z);
    if (Math.abs(this.camera.fov - fov) > 0.1) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
