import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../../src/core/fixed-step';
import { length } from '../../src/core/vec';
import { PRISMS, type Prism } from '../../src/terrain/proving-ground';
import type { SurfaceName } from '../../src/terrain/surfaces';
import { createCar } from '../support/drive';

const KMH = 1 / 3.6;
const G = 9.81;

/** One of the proving ground solids, moved in front of the car. */
function solid(name: Prism['name'], z: number): Prism {
  const found = PRISMS.find((prism) => prism.name === name);
  if (!found) throw new Error(`No prism called ${name}`);
  return { ...found, x: 0, z };
}

async function brakingDistance(surface: SurfaceName, antiLock = true) {
  const car = await createCar(surface);
  car.vehicle.assists.antiLock = antiLock;
  car.launch(100 * KMH);
  const start = car.vehicle.state().position.z;
  car.run(60, { brake: 1 }, () => car.speed() < 0.3);
  return car.vehicle.state().position.z - start;
}

describe('at rest', () => {
  it('has the calculated load on each axle, within 2%', async () => {
    const car = await createCar();
    const { mass, wheelbase, centerOfMass } = car.vehicle.spec;
    const front = (mass * G * (wheelbase / 2 + centerOfMass.z)) / wheelbase / 2;
    const rear = (mass * G * (wheelbase / 2 - centerOfMass.z)) / wheelbase / 2;
    const loads = car.vehicle.state().wheels.map((wheel) => wheel.load);
    [front, front, rear, rear].forEach((expected, i) => {
      expect(Math.abs((loads[i] ?? 0) / expected - 1)).toBeLessThan(0.02);
    });
    expect(car.vehicle.state().position.y).toBeCloseTo(0, 3);
  });

  it('does not shake or slide', async () => {
    const car = await createCar('ice');
    const before = car.vehicle.state().position;
    let fastest = 0;
    car.run(10, () => {
      fastest = Math.max(fastest, length(car.vehicle.state().velocity));
      return {};
    });
    const after = car.vehicle.state().position;
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.001);
    expect(fastest).toBeLessThan(0.002);
  });

  it('holds on a 20 degree hill with the brakes and rolls back without them', async () => {
    const hill = solid('steepHill', 20);
    const car = await createCar('packedDirt', [hill]);
    car.vehicle.assists.automatic = false;
    car.vehicle.place(0, 3.2, 8, 0);
    car.run(4, { brake: 1 });
    const held = car.vehicle.state().position.z;
    car.run(5, { brake: 1 });
    expect(Math.abs(car.vehicle.state().position.z - held)).toBeLessThan(0.02);
    car.run(2);
    expect(car.vehicle.state().position.z).toBeLessThan(held - 0.5);
  });
});

describe('performance on packed dirt', () => {
  it('reaches 100 km/h in 9 to 12 s', async () => {
    const car = await createCar();
    const time = car.run(30, { throttle: 1 }, () => car.speed() > 100 * KMH);
    expect(time).toBeGreaterThan(9);
    expect(time).toBeLessThan(12);
  });

  it('has a top speed of 160 to 185 km/h', async () => {
    const car = await createCar();
    car.run(80, { throttle: 1 });
    expect(car.speed() / KMH).toBeGreaterThan(160);
    expect(car.speed() / KMH).toBeLessThan(185);
  });

  it('stops from 100 km/h in 50 to 65 m, with and without antilock', async () => {
    for (const antiLock of [true, false]) {
      const distance = await brakingDistance('packedDirt', antiLock);
      expect(distance).toBeGreaterThan(50);
      expect(distance).toBeLessThan(65);
    }
  });

  it('stops later as grip falls', async () => {
    const distances = [];
    for (const surface of ['asphalt', 'packedDirt', 'gravel', 'wetDirt', 'snow', 'ice'] as const) {
      distances.push(await brakingDistance(surface));
    }
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });
});

describe('weight transfer', () => {
  it('moves load to the front under braking and to the outside in a corner', async () => {
    const car = await createCar();
    const load = (i: number) => car.vehicle.state().wheels[i]?.load ?? 0;
    const rest = load(0);
    car.launch(20);
    car.run(0.6, { brake: 0.6 });
    expect(load(0)).toBeGreaterThan(rest * 1.15);

    const corner = await createCar();
    corner.launch(15);
    corner.run(1.2, { steer: 1 });
    const wheels = corner.vehicle.state().wheels.map((wheel) => wheel.load);
    // Turning left loads the right side.
    expect(wheels[1]).toBeGreaterThan((wheels[0] ?? 0) * 1.3);
  });
});

describe('handling', () => {
  it('turns left and right alike', async () => {
    const paths = [];
    for (const side of [1, -1]) {
      const car = await createCar();
      car.launch(15);
      car.run(2, { steer: side * 0.6, throttle: 0.3 });
      const { x, z } = car.vehicle.state().position;
      paths.push({ x: x * side, z });
    }
    expect(paths[0]?.x).toBeGreaterThan(2);
    expect(paths[0]?.x).toBeCloseTo(paths[1]?.x ?? 0, 2);
    expect(paths[0]?.z).toBeCloseTo(paths[1]?.z ?? 0, 2);
  });

  it('rotates the car with the handbrake much more than with steering alone', async () => {
    const angles = [];
    for (const handbrake of [0, 1]) {
      const car = await createCar();
      car.launch(60 * KMH);
      car.run(1.2, { steer: 1, handbrake });
      angles.push(Math.abs(car.driftAngle()));
    }
    expect(angles[1]).toBeGreaterThan((angles[0] ?? 0) + 20);
  });

  it('recovers from a slide when the driver countersteers', async () => {
    const car = await createCar();
    car.launch(70 * KMH);
    car.run(0.75, { steer: 1, handbrake: 1 });
    expect(Math.abs(car.driftAngle())).toBeGreaterThan(8);
    car.run(3, () => ({ steer: Math.max(-1, Math.min(1, car.driftAngle() / 15)), throttle: 0.4 }));
    expect(Math.abs(car.driftAngle())).toBeLessThan(4);
  });

  it('pulls to the side with more grip when braking on two surfaces', async () => {
    const car = await createCar((x) => (x > 0 ? 'asphalt' : 'ice'));
    car.launch(20);
    car.run(0.5, { brake: 0.8 });
    expect(car.yawRate()).toBeGreaterThan(0.05);
  });
});

describe('gearbox', () => {
  it('changes up while accelerating and down while slowing, without hunting', async () => {
    const car = await createCar();
    const gears: number[] = [];
    const watch = (throttle: number, brake: number) => () => {
      const { gear } = car.vehicle.drivetrain;
      if (gears.at(-1) !== gear) gears.push(gear);
      return { throttle, brake };
    };
    car.run(18, watch(1, 0));
    expect(gears).toEqual([1, 2, 3, 4]);
    car.run(30, watch(0, 0.4), () => car.speed() < 1);
    expect(gears).toEqual([1, 2, 3, 4, 3, 2, 1]);
  });

  it('selects reverse with the brake once stopped, and first again with the throttle', async () => {
    const car = await createCar();
    car.run(3, { brake: 1 });
    expect(car.speed()).toBeLessThan(-3);
    car.run(6, { throttle: 1 });
    expect(car.vehicle.drivetrain.gear).toBeGreaterThan(0);
    expect(car.speed()).toBeGreaterThan(3);
  });

  it('obeys only the driver in manual mode and respects the limiter', async () => {
    const car = await createCar('asphalt');
    car.vehicle.assists.automatic = false;
    let highest = 0;
    car.run(12, () => {
      highest = Math.max(highest, car.vehicle.drivetrain.rpm);
      return { throttle: 1 };
    });
    expect(car.vehicle.drivetrain.gear).toBe(1);
    expect(highest).toBeLessThan(6900);
    car.step({ throttle: 1, shift: 1 });
    expect(car.vehicle.drivetrain.gear).toBe(2);
    car.run(0.5);
    car.step({ shift: -1 });
    car.run(0.5);
    car.step({ shift: -1 });
    expect(car.vehicle.drivetrain.gear).toBe(1);
  });
});

describe('proving ground', () => {
  it('climbs both hills and comes down', async () => {
    for (const name of ['hill', 'steepHill'] as const) {
      const car = await createCar('packedDirt', [solid(name, 60)]);
      let highest = 0;
      car.run(
        30,
        () => {
          highest = Math.max(highest, car.vehicle.state().position.y);
          return { throttle: car.speed() < 14 ? 1 : 0 };
        },
        () => car.vehicle.state().position.z > 120,
      );
      expect(highest).toBeGreaterThan(3.8);
      expect(car.vehicle.state().position.z).toBeGreaterThan(120);
    }
  });

  it('jumps, flies and lands on its wheels', async () => {
    const car = await createCar('packedDirt', [solid('jump', 40)]);
    car.launch(70 * KMH);
    let airborne = 0;
    car.run(6, () => {
      if (car.vehicle.state().wheels.every((wheel) => wheel.surface === null)) airborne += 1 / 120;
      return { throttle: 0.4 };
    });
    expect(airborne).toBeGreaterThan(0.3);
    expect(car.vehicle.state().wheels.every((wheel) => wheel.surface !== null)).toBe(true);
    expect(Math.abs(car.vehicle.state().position.y)).toBeLessThan(0.05);
  });

  it('stays in one piece after hitting the wall at 90 km/h', async () => {
    const car = await createCar('packedDirt', [solid('wall', 40)]);
    car.launch(90 * KMH);
    car.run(6, { throttle: 0.5 });
    const { position } = car.vehicle.state();
    expect(Number.isFinite(position.x + position.y + position.z)).toBe(true);
    expect(position.z).toBeLessThan(40);
    expect(position.y).toBeLessThan(3);
  });
});

it('drives the same course at 30, 60 and 144 FPS', async () => {
  const finish = async (fps: number) => {
    const car = await createCar('gravel');
    const clock = new FixedStepClock(() => {
      const t = clock.simulatedSeconds;
      car.step({ throttle: 1, steer: Math.sin(t) * 0.5, handbrake: t > 6 && t < 6.5 ? 1 : 0 });
    });
    for (let i = 0; i < fps * 12; i += 1) clock.advance(1 / fps);
    return car.vehicle.state().position;
  };
  const reference = await finish(60);
  expect(await finish(30)).toEqual(reference);
  expect(await finish(144)).toEqual(reference);
});
