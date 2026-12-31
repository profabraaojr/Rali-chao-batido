import { expect, it, vi } from 'vitest';
import { CARS } from '../../src/app/car-catalog';
import { createCar } from '../support/drive';

vi.setConfig({ testTimeout: 200_000 });

it.each(CARS)('keeps the $id close to where it points, unless unassisted', async ({ spec }) => {
  const slide = async (assisted: boolean) => {
    const car = await createCar('gravel', [], spec);
    car.vehicle.assists.stability = assisted;
    car.launch(100 / 3.6);
    let drift = 0;
    car.run(2, { steer: 1, throttle: 0.6 }, () => {
      drift = Math.max(drift, Math.abs(car.driftAngle()));
      return false;
    });
    return drift;
  };
  const assisted = await slide(true);
  expect(assisted).toBeLessThan(9);
  expect(await slide(false)).toBeGreaterThan(assisted);
});
