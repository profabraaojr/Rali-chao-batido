import { describe, expect, it } from 'vitest';
import rx01 from '../../content/vehicles/rx-01.json';
import { rotate } from '../../src/core/vec';
import type { SurfaceName } from '../../src/terrain/surfaces';
import { createCar } from '../support/drive';

const create = (surface?: Parameters<typeof createCar>[0]) => createCar(surface, [], rx01);

describe('RX-01', () => {
  it('pushes with the four wheels', async () => {
    const car = await create('wetDirt');
    car.run(0.5, { throttle: 1 });
    for (const wheel of car.vehicle.state().wheels) expect(wheel.slipRatio).toBeGreaterThan(0.02);
  });

  it('goes through the six gears', async () => {
    const car = await create('asphalt');
    const gears = new Set<number>();
    car.run(60, { throttle: 1 }, () => {
      gears.add(car.vehicle.state().gear);
      return car.vehicle.state().gear === 6;
    });
    expect([...gears]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('loses grip from asphalt to mud', async () => {
    const results: { time: number; stop: number }[] = [];
    for (const surface of ['asphalt', 'packedDirt', 'gravel', 'wetDirt'] as SurfaceName[]) {
      const car = await create(surface);
      const time = car.run(20, { throttle: 1 }, () => car.speed() > 100 / 3.6);
      const start = car.vehicle.state().position.z;
      car.run(20, { brake: 1 }, () => car.speed() < 0.3);
      results.push({ time, stop: car.vehicle.state().position.z - start });
    }
    for (const [i, result] of results.entries()) {
      const before = results[i - 1];
      if (!before) continue;
      expect(result.time).toBeGreaterThan(before.time);
      expect(result.stop).toBeGreaterThan(before.stop);
    }
  });

  it('moves its weight to the front under braking and to the rear under power', async () => {
    const front = (car: Awaited<ReturnType<typeof create>>) => {
      const loads = car.vehicle.state().wheels.map((wheel) => wheel.load);
      const total = loads.reduce((sum, load) => sum + load, 0);
      return ((loads[0] ?? 0) + (loads[1] ?? 0)) / total;
    };
    const car = await create();
    const still = front(car);
    car.run(1.2, { throttle: 1 });
    expect(front(car)).toBeLessThan(still - 0.04);
    car.run(0.6, { brake: 1 });
    expect(front(car)).toBeGreaterThan(still + 0.04);
  });

  it('slides with the handbrake and is caught by the driver', async () => {
    const car = await create();
    car.launch(17);
    car.run(0.4, { steer: 1 });
    car.run(0.5, { steer: 1, handbrake: 1 });
    expect(Math.abs(car.driftAngle())).toBeGreaterThan(10);
    // Steers against the slide, as a player would.
    car.run(4, () => ({
      steer: Math.max(-1, Math.min(1, car.driftAngle() / 20 - car.yawRate() * 0.4)),
      throttle: 0.3,
    }));
    expect(Math.abs(car.driftAngle())).toBeLessThan(8);
    expect(car.speed()).toBeGreaterThan(5);
  });

  it('moves each suspension on its own', async () => {
    // A low step under the left wheels only.
    const step = {
      x: 1.8,
      z: 30,
      width: 3,
      profile: [
        [-20, 0],
        [-19, 0.08],
        [20, 0.08],
        [20, 0],
      ],
    } as const;
    const car = await createCar('packedDirt', [step], rx01);
    car.run(20, { throttle: 0.3 }, () => car.vehicle.state().position.z > 11);
    const [left, right] = car.vehicle.state().wheels;
    // The front left wheel is on the step, and its hub is higher in the arch.
    expect((left?.position.y ?? 0) - (right?.position.y ?? 0)).toBeGreaterThan(0.03);
    expect(rotate(car.vehicle.state().rotation, { x: 0, y: 1, z: 0 }).y).toBeGreaterThan(0.98);
  });
});
