import type RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';
import { clamp, length, rotate } from '../core/vec';
import type { Stage, StageLocation } from '../track/stage';
import type { VehicleSpec } from '../vehicle/spec';
import { type Controls, Vehicle } from '../vehicle/vehicle';
import { autopilot } from './driver';
import { Race } from './race';

/** How one computer driver drives. */
export interface Skill {
  /** Highest speed, in m/s. */
  topSpeed: number;
  /** Sideways acceleration accepted in the curves, in m/s². */
  cornering: number;
}

/** Where a car is, seen from the others. */
export interface Place {
  progress: number;
  /** Distance to the left of the middle of the road, in the direction of the race. */
  side: number;
  speed: number;
}

const STUCK_SECONDS = 3;
/** Farther than this outside the road a computer car is put back. */
const LOST = 12;
/** Distance ahead at which a slower car is passed, and width that two cars need. */
const SIGHT = 16;
const ROOM = 2.4;
const COASTING: Controls = { throttle: 0, brake: 0.5, steer: 0, handbrake: 0, shift: 0 };
const HELD: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: 1, shift: 0 };

export function placeOf(stage: Stage, vehicle: Vehicle): Place {
  const { x, z } = vehicle.body.translation();
  const { progress } = stage.locate(x, z);
  const centre = stage.at(progress);
  const side =
    (x - centre.x) * Math.cos(centre.heading) - (z - centre.z) * Math.sin(centre.heading);
  const velocity = vehicle.body.linvel();
  return { progress, side, speed: Math.hypot(velocity.x, velocity.z) };
}

/** A car driven by the computer, in the same world as the player and with the same physics. */
export class Rival {
  readonly vehicle: Vehicle;
  race: Race;
  #stuckSeconds = 0;
  /** Incremented when the car is moved, so that the image does not fly there. */
  moves = 0;

  constructor(
    world: RAPIER.World,
    readonly stage: Stage,
    spec: VehicleSpec,
    private readonly skill: Skill,
    /** Side of the road that this driver prefers, in m. */
    private readonly lane: number,
  ) {
    this.vehicle = new Vehicle(world, spec, (x, z) => stage.surfaceAt(x, z));
    this.race = new Race(stage.length, stage.splits);
  }

  location(): StageLocation {
    const { x, z } = this.vehicle.body.translation();
    return this.stage.locate(x, z);
  }

  restart(progress: number, side: number): void {
    this.race = new Race(this.stage.length, this.stage.splits);
    this.#put(progress, side);
  }

  /** Chooses the controls and applies the forces. The world steps afterwards, once for all. */
  drive(others: readonly Place[]): void {
    let controls = HELD;
    if (this.race.phase === 'finished') {
      // Braking a stopped car with the automatic gearbox would select reverse.
      controls = this.vehicle.state().forwardSpeed > 3 ? COASTING : HELD;
    } else if (this.race.phase === 'running') controls = this.#controls(others);
    this.vehicle.step(controls);
  }

  /** Call after the world has stepped. */
  follow(): void {
    const location = this.location();
    this.race.step(location, length(this.vehicle.body.linvel()) * STEP_SECONDS);
    if (this.race.phase !== 'running') return;
    const upright = rotate(this.vehicle.body.rotation(), { x: 0, y: 1, z: 0 }).y > 0.4;
    const stopped = length(this.vehicle.body.linvel()) < 0.8;
    this.#stuckSeconds = stopped || !upright ? this.#stuckSeconds + STEP_SECONDS : 0;
    if (this.#stuckSeconds >= STUCK_SECONDS || location.beyondEdge > LOST) {
      this.#put(this.race.returnProgress, this.lane);
      this.race.reposition(this.location());
    }
  }

  #put(progress: number, side: number): void {
    const { x, z, heading } = this.stage.at(progress);
    const px = x + Math.cos(heading) * side;
    const pz = z - Math.sin(heading) * side;
    this.vehicle.place(px, this.stage.course.terrain.heightAt(px, pz), pz, heading);
    this.#stuckSeconds = 0;
    this.moves += 1;
  }

  /** The lane of the driver, or the free side of a car that is close ahead. */
  #controls(others: readonly Place[]): Controls {
    const me = placeOf(this.stage, this.vehicle);
    const room = Math.max(0, this.stage.at(me.progress).halfWidth - 1.2);
    let offset = clamp(this.lane, -room, room);
    let { topSpeed } = this.skill;
    for (const other of others) {
      const gap = other.progress - me.progress;
      if (gap <= 0.5 || gap > SIGHT || Math.abs(other.side - offset) > ROOM) continue;
      offset = clamp(other.side + (other.side > 0 ? -ROOM : ROOM), -room, room);
      // Right behind, without room yet: not faster than the car in front.
      if (gap < 7 && Math.abs(other.side - me.side) < 1.8) {
        topSpeed = Math.min(topSpeed, other.speed + 1);
      }
    }
    return autopilot(this, { topSpeed, cornering: this.skill.cornering, offset });
  }
}
