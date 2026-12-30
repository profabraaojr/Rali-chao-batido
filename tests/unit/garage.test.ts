import { describe, expect, it } from 'vitest';
import { CARS, findCar } from '../../src/app/car-catalog';
import { peakPower, peakTorque, ratings } from '../../src/game/car-sheet';
import { createCar } from '../support/drive';

const HUNDRED = 100 / 3.6;

describe('catalogue', () => {
  it('starts with the Tiziu and has no repeated car', () => {
    expect(CARS.map((car) => car.id)).toEqual(['tiziu', 'rx-01', 'xt-01']);
    expect(CARS.map((car) => car.spec.name)).toEqual([
      'Tiziu',
      'Chão Batido RX-01',
      'Chão Batido XT-01',
    ]);
  });

  it('describes the RX-01 as requested', () => {
    const { spec, sheet } = CARS[1] ?? CARS[0];
    expect(peakPower(spec)).toBeGreaterThan(315);
    expect(peakPower(spec)).toBeLessThan(325);
    expect(peakTorque(spec)).toBe(450);
    expect(spec.mass).toBe(1250);
    expect(spec.transmission.gears).toHaveLength(6);
    expect(spec.transmission.frontShare).toBe(0.5);
    expect(sheet).toMatchObject({ topSpeed: 220, zeroToHundred: 4.2 });
  });

  // The garage must not promise what the simulation does not do.
  it.each(CARS)('shows what the simulation of the $id delivers', async ({ spec, sheet }) => {
    const fast = await createCar('asphalt', [], structuredClone(spec));
    const time = fast.run(20, { throttle: 1 }, () => fast.speed() >= HUNDRED);
    expect(Math.abs(time - sheet.zeroToHundred)).toBeLessThan(0.1);
    fast.run(60, { throttle: 1 });
    expect(Math.abs(fast.speed() * 3.6 - sheet.topSpeed)).toBeLessThan(3);

    const stopping = await createCar('packedDirt', [], structuredClone(spec));
    stopping.launch(HUNDRED);
    const start = stopping.vehicle.state().position.z;
    stopping.run(10, { brake: 1 }, () => stopping.speed() < 0.3);
    const distance = stopping.vehicle.state().position.z - start;
    expect(Math.abs(distance - sheet.brakingDistance)).toBeLessThan(1);

    const turning = await createCar('packedDirt', [], structuredClone(spec));
    turning.launch(15);
    turning.run(4, { steer: 1, throttle: 0.3 });
    const lateral = (turning.speed() * turning.yawRate()) / 9.81;
    expect(Math.abs(lateral - sheet.cornering)).toBeLessThan(0.03);

    for (const value of Object.values(ratings(sheet))) {
      expect(value).toBeGreaterThan(0.3);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

it('uses the first car in place of one that does not exist', () => {
  expect(findCar('rx-01').id).toBe('rx-01');
  expect(findCar('unknown').id).toBe('tiziu');
  expect(findCar(null).id).toBe('tiziu');
});
