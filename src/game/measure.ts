import { STEP_SECONDS } from '../core/fixed-step';
import { createPhysicsWorld } from '../physics/world';
import type { SurfaceName } from '../terrain/surfaces';
import type { VehicleSpec } from '../vehicle/spec';
import { type Controls, Vehicle } from '../vehicle/vehicle';
import type { CarSheet } from './car-sheet';

const HUNDRED = 100 / 3.6;

/**
 * Measures a car in the simulation itself, without image, as the sheets of the cars were measured:
 * acceleration and top speed on asphalt, braking and cornering on packed dirt.
 */
export async function measureCar(spec: VehicleSpec): Promise<CarSheet> {
  const create = async (surface: SurfaceName) => {
    const world = await createPhysicsWorld(20_000);
    const vehicle = new Vehicle(world, structuredClone(spec), () => surface);
    vehicle.place(0, 0, 0, 0);
    let seconds = 0;
    const run = (most: number, controls: Partial<Controls>, until: () => boolean = () => false) => {
      const start = seconds;
      while (seconds - start < most - STEP_SECONDS / 2 && !until()) {
        vehicle.step({ throttle: 0, brake: 0, steer: 0, handbrake: 0, shift: 0, ...controls });
        world.step();
        seconds += STEP_SECONDS;
      }
      return seconds - start;
    };
    const speed = () => vehicle.state().forwardSpeed;
    const launch = (value: number) => {
      vehicle.body.setLinvel({ x: 0, y: 0, z: value }, true);
      run(0.3, {});
      vehicle.body.setLinvel({ x: 0, y: 0, z: value }, true);
    };
    run(2, {});
    return { world, vehicle, run, speed, launch };
  };

  const fast = await create('asphalt');
  const zeroToHundred = fast.run(30, { throttle: 1 }, () => fast.speed() >= HUNDRED);
  fast.run(60, { throttle: 1 });
  const topSpeed = fast.speed() * 3.6;
  fast.world.free();

  const stopping = await create('packedDirt');
  stopping.launch(HUNDRED);
  const start = stopping.vehicle.state().position.z;
  stopping.run(15, { brake: 1 }, () => stopping.speed() < 0.3);
  const brakingDistance = stopping.vehicle.state().position.z - start;
  stopping.world.free();

  const turning = await create('packedDirt');
  turning.launch(15);
  turning.run(4, { steer: 1, throttle: 0.3 });
  const cornering = (turning.speed() * turning.vehicle.body.angvel().y) / 9.81;
  turning.world.free();

  return { topSpeed, zeroToHundred, brakingDistance, cornering };
}
