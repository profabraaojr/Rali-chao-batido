import type RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';
import { length, rotate } from '../core/vec';
import { createTerrainWorld } from '../physics/world';
import type { Stage, StageLocation } from '../track/stage';
import type { VehicleSpec } from '../vehicle/spec';
import { type Controls, Vehicle } from '../vehicle/vehicle';
import { Race } from './race';
import { placeOf, Rival, type Skill } from './rival';
import { changingWetness } from './weather';

/** A computer driver that starts with the player. */
export interface Opponent {
  spec: VehicleSpec;
  skill: Skill;
}

/** Distance from the start line to the centre of the car at the start, in metres. */
const GRID_DISTANCE = 8;
/** Time stopped or overturned before the game offers to put the car back. */
const STUCK_SECONDS = 3;
const STOPPED_SPEED = 0.5;
/** Farther than this from the road the car is put back without asking. */
const MAX_DISTANCE = 45;

/** Rows of the grid are this far apart, and the two cars of a row this far from the middle. */
const GRID_ROW = 6.5;
const GRID_SIDE = 1.7;
const GRID_STAGGER = 1.5;

const HELD: Omit<Controls, 'steer'> = { throttle: 0, brake: 0, handbrake: 1, shift: 0 };

/** One stage with its world, car and race. Runs without image, for the game and for the tests. */
export class StageRun {
  readonly vehicle: Vehicle;
  race: Race;
  /** Incremented when the car is moved, so that the camera can cut. */
  moves = 0;
  #stuckSeconds = 0;
  readonly rivals: readonly Rival[];

  private constructor(
    readonly stage: Stage,
    private readonly world: RAPIER.World,
    spec: VehicleSpec,
    opponents: readonly Opponent[],
    /** Place of the player on the grid, from 0, the front. */
    private readonly slot: number,
  ) {
    this.vehicle = new Vehicle(world, spec, (x, z) => stage.surfaceAt(x, z));
    this.race = new Race(stage.length, stage.splits);
    this.rivals = opponents.map(
      (opponent, i) =>
        new Rival(world, stage, opponent.spec, opponent.skill, i % 2 === 0 ? 1.1 : -1.1),
    );
    this.restart();
  }

  static async create(
    stage: Stage,
    spec: VehicleSpec,
    opponents: readonly Opponent[] = [],
    slot = opponents.length,
  ): Promise<StageRun> {
    const { terrain, scenery, track } = stage.course;
    return new StageRun(
      stage,
      await createTerrainWorld(terrain, scenery.trees, [...track.buildings, ...scenery.rails]),
      spec,
      opponents,
      slot,
    );
  }

  /** The car has been stopped or overturned long enough to need help. */
  get stuck(): boolean {
    return this.#stuckSeconds >= STUCK_SECONDS;
  }

  /** Back to the start line with a whole car and a new race. */
  restart(): void {
    if (this.stage.course.track.weather === 'changing') this.stage.wetness = 0;
    this.race = new Race(this.stage.length, this.stage.splits);
    if (this.rivals.length === 0) {
      this.#placeAt(-GRID_DISTANCE);
      return;
    }
    // The rivals fill the places that the player leaves.
    const places = Array.from({ length: this.rivals.length + 1 }, (_, i) => ({
      // The right car of each row stands a little behind, as on a racing grid.
      progress: -GRID_DISTANCE - Math.floor(i / 2) * GRID_ROW - (i % 2) * GRID_STAGGER,
      side: i % 2 === 0 ? GRID_SIDE : -GRID_SIDE,
    }));
    const [mine] = places.splice(this.slot, 1);
    this.#placeAt(mine?.progress ?? -GRID_DISTANCE, mine?.side);
    this.rivals.forEach((rival, i) => {
      const place = places[i];
      if (place) rival.restart(place.progress, place.side);
    });
  }

  /** Place of the player in the race, from 1. */
  get position(): number {
    const mine = this.#standing(this.race, this.location().progress);
    return (
      1 + this.rivals.filter((r) => this.#standing(r.race, r.location().progress) > mine).length
    );
  }

  /** Larger is better: finished cars by time, ahead of everyone on the road by distance. */
  #standing(race: Race, progress: number): number {
    return race.phase === 'finished' ? 1e9 - race.time : progress;
  }

  /** Puts the car on the middle of the road, with a time penalty. */
  reposition(): void {
    if (this.race.phase !== 'running') return;
    this.#placeAt(this.race.returnProgress);
    this.race.reposition(this.location());
  }

  step(controls: Controls): void {
    if (this.stage.course.track.weather === 'changing') {
      // The rain comes as the player advances, and does not go back.
      const share = this.location().progress / this.stage.length;
      this.stage.wetness = Math.max(this.stage.wetness, changingWetness(share));
    }
    this.vehicle.step(
      this.race.phase === 'countdown' ? { ...HELD, steer: controls.steer } : controls,
    );
    if (this.rivals.length > 0) {
      const me = placeOf(this.stage, this.vehicle);
      const places = this.rivals.map((rival) => placeOf(this.stage, rival.vehicle));
      this.rivals.forEach((rival, i) => {
        rival.drive([me, ...places.filter((_, other) => other !== i)]);
      });
    }
    this.world.step();
    for (const rival of this.rivals) rival.follow();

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

  #placeAt(progress: number, side = 0): void {
    const centre = this.stage.at(progress);
    const { heading } = centre;
    const x = centre.x + Math.cos(heading) * side;
    const z = centre.z - Math.sin(heading) * side;
    this.vehicle.place(x, this.stage.course.terrain.heightAt(x, z), z, heading);
    this.#stuckSeconds = 0;
    this.moves += 1;
  }
}
