import { describe, expect, it } from 'vitest';
import tiziu from '../../content/vehicles/tiziu.json';
import { fullThrottleTorque, parseVehicleSpec } from '../../src/vehicle/spec';

describe('parseVehicleSpec', () => {
  it('accepts the Tiziu and returns an independent copy', () => {
    const spec = parseVehicleSpec(tiziu);
    spec.mass = 1;
    expect(tiziu.mass).toBe(980);
  });

  it('reports every problem at once', () => {
    const { wheelbase: _, ...rest } = structuredClone(tiziu);
    const broken = { ...rest, mass: -5, brakes: { ...rest.brakes, torque: 'strong' } };
    expect(() => parseVehicleSpec(broken)).toThrow(/mass[\s\S]*wheelbase[\s\S]*brakes\.torque/);
  });

  it('rejects gears out of order', () => {
    const broken = structuredClone(tiziu);
    broken.transmission.gears = [2, 3];
    expect(() => parseVehicleSpec(broken)).toThrow('transmission.gears');
  });
});

it('interpolates the torque curve and holds its ends', () => {
  const curve: [number, number][] = [
    [1000, 100],
    [3000, 200],
  ];
  expect(fullThrottleTorque(curve, 500)).toBe(100);
  expect(fullThrottleTorque(curve, 2000)).toBe(150);
  expect(fullThrottleTorque(curve, 9000)).toBe(200);
});

it('delivers close to 120 hp', () => {
  const { torqueCurve } = parseVehicleSpec(tiziu).engine;
  const power = torqueCurve.map(([rpm, torque]) => (torque * rpm * Math.PI) / 30 / 735.5);
  expect(Math.max(...power)).toBeGreaterThan(116);
  expect(Math.max(...power)).toBeLessThan(124);
});
