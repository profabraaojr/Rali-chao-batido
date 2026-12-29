import type RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';
import { length, rotate } from '../core/vec';
import { createTerrainWorld } from '../physics/world';
import type { Stage, StageLocation } from '../track/stage';
import type { VehicleSpec } from '../vehicle/spec';
import { type Controls, Vehicle } from '../vehicle/vehicle';
import { Race } from './race';

/** Distance from the start line to the centre of the car at the start, in metres. */
const GRID_DISTANCE = 8;
/** Time stopped or overturned before the game offers to put the car back. */
const STUCK_SECONDS = 3;
const STOPPED_SPEED = 0.5;
/** Farther than this from the road the car is put back without asking. */
const MAX_DISTANCE = 45;

const HELD: Omit<Controls, 'steer'> = { throttle: 0, brake: 0, handbrake: 1, shift: 0 };

/** One stage with its world, car and race. Runs without image, for the game and for the tests. */
export class StageRun {
  readonly vehicle: Vehicle;
  race: Race;
  /** Incremented when the car is moved, so that the camera can cut. */
  moves = 0;
  #stuckSeconds = 0;

  private constructor(
    readonly stage: Stage,
    private readonly world: RAPIER.World,
    spec: VehicleSpec,
  ) {
    this.vehicle = new Vehicle(world, spec, (x, z) => stage.surfaceAt(x, z));
    this.race = new Race(stage.length, stage.splits);
    this.restart();
  }

  static async create(stage: Stage, spec: VehicleSpec): Promise<StageRun> {
    const { terrain, scenery, track } = stage.course;
    return new StageRun(
      stage,
      await createTerrainWorld(terrain, scenery.trees, track.buildings),
      spec,
    );
  }

  /** The car has been stopped or overturned long enough to need help. */
  get stuck(): boolean {
    return this.#stuckSeconds >= STUCK_SECONDS;
  }

  /** Back to the start line with a whole car and a new race. */
  restart(): void {
    this.race = new Race(this.stage.length, this.stage.splits);
    this.#placeAt(-GRID_DISTANCE);
  }

  /** Puts the car on the middle of the road, with a time penalty. */
  reposition(): void {
    if (this.race.phase !== 'running') return;
    this.#placeAt(this.race.returnProgress);
    this.race.reposition(this.location());
  }

  step(controls: Controls): void {
    this.vehicle.step(
      this.race.phase === 'countdown' ? { ...HELD, steer: controls.steer } : controls,
    );
    this.world.step();

    const location = this.location();
    this.race.step(location, length(this.vehicle.body.linvel()) * STEP_SECONDS);
    this.#watch(location);
  }

  location(): StageLocation {
    const { x, z } = this.vehicle.body.translation();
    return this.stage.locate(x, z);
  }

  dispose(): void {
    this.world.free();
  }

  #watch(location: StageLocation): void {
    if (this.race.phase !== 'running') {
      this.#stuckSeconds = 0;
      return;
    }
    const upright = rotate(this.vehicle.body.rotation(), { x: 0, y: 1, z: 0 }).y > 0.4;
    const stopped = length(this.vehicle.body.linvel()) < STOPPED_SPEED;
    this.#stuckSeconds = stopped || !upright ? this.#stuckSeconds + STEP_SECONDS : 0;
    if (location.beyondEdge > MAX_DISTANCE) this.reposition();
  }

  #placeAt(progress: number): void {
    const { x, z, heading } = this.stage.at(progress);
    this.vehicle.place(x, this.stage.course.terrain.heightAt(x, z), z, heading);
    this.#stuckSeconds = 0;
    this.moves += 1;
  }
}
