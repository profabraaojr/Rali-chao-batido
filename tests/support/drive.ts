import tiziu from '../../content/vehicles/tiziu.json';
import { STEP_SECONDS } from '../../src/core/fixed-step';
import { rotate } from '../../src/core/vec';
import { createPhysicsWorld } from '../../src/physics/world';
import type { SurfaceName } from '../../src/terrain/surfaces';
import { parseVehicleSpec } from '../../src/vehicle/spec';
import { type Controls, Vehicle } from '../../src/vehicle/vehicle';

type WorldOptions = Parameters<typeof createPhysicsWorld>;

/** Car on an endless flat ground, or among the given solids, advanced by hand. */
export async function createCar(
  surface: SurfaceName | ((x: number, z: number) => SurfaceName) = 'packedDirt',
  prisms: WorldOptions[1] = [],
  data: unknown = tiziu,
) {
  const world = await createPhysicsWorld(20_000, prisms);
  const vehicle = new Vehicle(
    world,
    parseVehicleSpec(data),
    typeof surface === 'string' ? () => surface : surface,
  );
  vehicle.place(0, 0, 0, 0);

  const car = {
    world,
    vehicle,
    seconds: 0,
    step(controls: Partial<Controls> = {}) {
      vehicle.step({ throttle: 0, brake: 0, steer: 0, handbrake: 0, shift: 0, ...controls });
      world.step();
      car.seconds += STEP_SECONDS;
    },
    /** Runs for a time, or until the condition holds. Returns the elapsed time. */
    run(
      seconds: number,
      controls: Partial<Controls> | (() => Partial<Controls>) = {},
      until: () => boolean = () => false,
    ): number {
      const start = car.seconds;
      while (car.seconds - start < seconds - STEP_SECONDS / 2 && !until()) {
        car.step(typeof controls === 'function' ? controls() : controls);
      }
      return car.seconds - start;
    },
    speed: () => vehicle.state().forwardSpeed,
    /** Starts rolling at a speed with the wheels already turning. */
    launch(speed: number) {
      vehicle.body.setLinvel({ x: 0, y: 0, z: speed }, true);
      car.run(0.3);
      vehicle.body.setLinvel({ x: 0, y: 0, z: speed }, true);
    },
    yawRate: () => vehicle.body.angvel().y,
    /** Angle between heading and travel, in degrees. */
    driftAngle() {
      const { rotation, velocity } = vehicle.state();
      const forward = rotate(rotation, { x: 0, y: 0, z: 1 });
      const left = rotate(rotation, { x: 1, y: 0, z: 0 });
      const along = velocity.x * forward.x + velocity.z * forward.z;
      const side = velocity.x * left.x + velocity.z * left.z;
      return (Math.atan2(side, along) * 180) / Math.PI;
    },
  };
  car.run(2);
  return car;
}
