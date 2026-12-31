import { describe, expect, it, vi } from 'vitest';
import { autopilot } from '../../editor/test-driver';
import { CARS } from '../../src/app/car-catalog';
import { peakPower } from '../../src/game/car-sheet';
import type { SurfaceName } from '../../src/terrain/surfaces';
import {
  ADJUSTMENT_IDS,
  type AdjustmentId,
  isUseful,
  LIMITS,
  originalCar,
  PART_IDS,
  PARTS,
  type PartId,
  type Preparation,
  prepare,
  TIRE_IDS,
} from '../../src/vehicle/preparation';
import { createRun } from '../support/course';
import { createCar } from '../support/drive';

// Many of these tests simulate minutes of driving, so they run side by side.
vi.setConfig({ testTimeout: 240_000 });

type Surface = Parameters<typeof createCar>[0];
type Car = Awaited<ReturnType<typeof createCar>>;
const KMH = 1 / 3.6;
const [TIZIU, RX01] = CARS;
if (!RX01) throw new Error('The catalogue has only one car');
const EVERYTHING = Object.fromEntries(PART_IDS.map((id) => [id, PARTS[id].levels.length]));

const build = (car: typeof TIZIU, changes: Partial<Preparation> = {}) =>
  prepare(car.id, car.spec, { ...originalCar(), ...changes });

const make = (car: typeof TIZIU, changes: Partial<Preparation>, surface: Surface = 'asphalt') =>
  createCar(surface, [], build(car, changes));

/** Seconds from 0 to 150 km/h. */
const sprint = (car: Car) => car.run(40, { throttle: 1 }, () => car.speed() > 150 * KMH);

/** Spin of the front or rear wheel on ice, while the one on the other side is on asphalt. */
function spinOnIce(car: Car, wheel: 0 | 2): number {
  car.vehicle.assists.tractionControl = false;
  car.launch(14);
  car.run(0.5, { throttle: 1 });
  return car.vehicle.state().wheels[wheel]?.slipRatio ?? 0;
}

/** Speed gained in a straight line with the left wheels on ice. Negative: less is better. */
function exitSpeed(car: Car): number {
  car.vehicle.assists.tractionControl = false;
  car.vehicle.assists.stability = false;
  car.launch(8);
  car.run(2, () => ({ throttle: 1, steer: -car.driftAngle() / 20 - car.yawRate() }));
  return -car.speed();
}

function stoppingDistance(car: Car, stops: number, brake: number): number {
  let distance = 0;
  for (let i = 0; i < stops; i += 1) {
    car.vehicle.body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    car.vehicle.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    car.launch(110 * KMH);
    const start = car.vehicle.state().position.z;
    car.run(20, { brake }, () => car.speed() < 0.3);
    distance = car.vehicle.state().position.z - start;
  }
  return distance;
}

const rollAngle = (car: Car) => {
  const { x, y, z, w } = car.vehicle.state().rotation;
  return Math.abs(Math.asin(2 * (w * z + x * y)));
};

const halfIce = (x: number): SurfaceName => (x > 0 ? 'ice' : 'asphalt');

interface Measure {
  surface?: Surface;
  /** What the part needs to show its effect. */
  with?: Partial<Preparation>;
  /** Less is better. */
  read: (car: Car) => number;
}

const MEASURES: Record<PartId, Measure> = {
  internals: { read: sprint },
  intake: { read: sprint },
  exhaust: { read: sprint },
  turbo: { read: sprint },
  ecu: { read: sprint },
  flywheel: { read: sprint },
  gearbox: { read: sprint },
  clutch: { read: sprint },
  cooling: {
    with: { parts: EVERYTHING, adjustments: { finalRatio: 0.8 } },
    read: (car) => {
      car.run(150, { throttle: 1 });
      return car.vehicle.state().engineTemperature;
    },
  },
  frontDifferential: { surface: halfIce, with: { parts: EVERYTHING }, read: exitSpeed },
  rearDifferential: {
    surface: halfIce,
    with: { parts: EVERYTHING, conversion: 'rear' },
    read: exitSpeed,
  },
  centerDifferential: { read: () => 0 },
  suspension: {
    surface: 'packedDirt',
    // Highest load on a wheel when landing, added for falls from several heights.
    read: (car) =>
      [0.5, 0.7, 1, 1.3].reduce((sum, height) => {
        car.vehicle.place(0, height, 0, 0);
        let load = 0;
        car.run(2, {}, () => {
          load = Math.max(load, ...car.vehicle.state().wheels.map((wheel) => wheel.load));
          return false;
        });
        return sum + load;
      }, 0),
  },
  bars: {
    read: (car) => {
      car.launch(15);
      car.run(1.5, { steer: 0.5, throttle: 0.3 });
      return rollAngle(car);
    },
  },
  discs: {
    read: (car) => {
      stoppingDistance(car, 8, 1);
      return Math.max(...car.vehicle.state().brakeTemperatures);
    },
  },
  // Enough stops for the brakes of each car to fade, without reaching their weakest.
  pads: { read: (car) => stoppingDistance(car, car.vehicle.spec.name === 'Tiziu' ? 14 : 20, 1) },
  calipers: { read: (car) => stoppingDistance(car, 1, 0.5) },
  handbrake: {
    // Time until the rear wheels lock.
    read: (car) => {
      car.launch(60 * KMH);
      const locked = () => (car.vehicle.state().wheels[2]?.slipRatio ?? 0) < -0.9;
      return car.run(2, { handbrake: 1 }, locked);
    },
  },
};

describe.each(CARS)('parts of the $id', (car) => {
  const parts = PART_IDS.filter((id) => id !== 'centerDifferential').filter((id) =>
    isUseful(id, build(car, MEASURES[id].with)),
  );
  it.concurrent.each(parts)('each level of %s improves what it promises', async (part) => {
    const { surface, with: base = {}, read } = MEASURES[part];
    const results: number[] = [];
    for (let level = 0; level <= PARTS[part].levels.length; level += 1) {
      const changes = { ...base, parts: { ...base.parts, [part]: level } };
      results.push(read(await make(car, changes, surface)));
    }
    for (const [level, result] of results.entries()) {
      if (level > 0) expect(result, `level ${level}`).toBeLessThan(results[level - 1] ?? 0);
    }
  });

  it.concurrent('the centre differential sends torque to the axle that holds', async () => {
    const base = car === TIZIU ? { conversion: 'four' as const } : {};
    const times: number[] = [];
    for (const level of [0, 1]) {
      let along = Number.POSITIVE_INFINITY;
      // Ice under the front wheels, wherever the car is.
      const surface = (_: number, z: number): SurfaceName => (z > along ? 'ice' : 'asphalt');
      const driven = await make(car, { ...base, parts: { centerDifferential: level } }, surface);
      driven.vehicle.assists.tractionControl = false;
      along = driven.vehicle.state().position.z;
      times.push(
        driven.run(15, { throttle: 1 }, () => {
          along = driven.vehicle.state().position.z;
          return driven.speed() > 40 * KMH;
        }),
      );
    }
    expect(times[1]).toBeLessThan((times[0] ?? 0) - 0.2);
  });

  it.concurrent('runs a stage with everything installed', async () => {
    const run = await createRun('forward', build(car, { parts: EVERYTHING, tires: 'packed' }));
    for (let i = 0; i < 120 * 240 && run.race.phase !== 'finished'; i += 1) {
      run.step(autopilot(run, 45));
    }
    expect(run.race.phase).toBe('finished');
    expect(run.race.clean).toBe(true);
    run.dispose();
  });

  it.concurrent('does not overheat when it is original', async () => {
    const run = await createRun('forward', build(car));
    let engine = 0;
    let brakes = 0;
    for (let i = 0; i < 120 * 240 && run.race.phase !== 'finished'; i += 1) {
      const controls = autopilot(run, 45);
      run.step({ ...controls, throttle: Math.ceil(controls.throttle) });
      const state = run.vehicle.state();
      engine = Math.max(engine, state.engineTemperature);
      brakes = Math.max(brakes, ...state.brakeTemperatures);
    }
    expect(engine).toBeLessThan(105);
    expect(brakes).toBeLessThan(car.spec.brakes.fadeTemperature - 50);
    run.dispose();
  });
});

describe('turbo', () => {
  it('fills late, and the bigger one later', async () => {
    const seconds: number[] = [];
    for (const turbo of [1, 3]) {
      const car = await make(TIZIU, { parts: { turbo } });
      car.launch(80 * KMH);
      expect(car.vehicle.state().boost).toBeLessThan(0.1);
      seconds.push(car.run(10, { throttle: 1 }, () => car.vehicle.state().boost > 0.7));
    }
    expect(seconds[0]).toBeGreaterThan(0.3);
    expect(seconds[1]).toBeGreaterThan((seconds[0] ?? 0) * 1.3);
  });

  it('answers sooner with the electronics', async () => {
    const seconds: number[] = [];
    for (const ecu of [0, 3]) {
      const car = await make(TIZIU, { parts: { turbo: 3, ecu } });
      car.launch(80 * KMH);
      seconds.push(car.run(10, { throttle: 1 }, () => car.vehicle.state().boost > 0.7));
    }
    expect(seconds[1]).toBeLessThan(seconds[0] ?? 0);
  });
});

it('a hot engine and hot brakes lose strength', async () => {
  const hot = await make(TIZIU, { parts: { ...EVERYTHING, cooling: 0 } });
  hot.run(150, { throttle: 1 });
  expect(hot.vehicle.state().engineTemperature).toBeGreaterThan(110);
  expect(hot.vehicle.drivetrain.heat.strength).toBeLessThan(0.95);
  const cold = stoppingDistance(await make(TIZIU, {}), 1, 1);
  expect(stoppingDistance(await make(TIZIU, {}), 16, 1)).toBeGreaterThan(cold + 5);
});

describe('traction', () => {
  it('drives the four wheels only after the conversion, which weighs', async () => {
    const pushing = async (changes: Partial<Preparation>) => {
      const car = await make(TIZIU, changes, 'wetDirt');
      car.run(0.5, { throttle: 1 });
      return car.vehicle.state().wheels.map((wheel) => wheel.slipRatio > 0.02);
    };
    expect(await pushing({})).toEqual([true, true, false, false]);
    expect(await pushing({ conversion: 'rear' })).toEqual([false, false, true, true]);
    expect(await pushing({ conversion: 'four' })).toEqual([true, true, true, true]);
    expect(build(TIZIU, { conversion: 'four' }).mass).toBe(TIZIU.spec.mass + 75);
  });

  it('gains on loose ground and loses on asphalt', async () => {
    const time = async (changes: Partial<Preparation>, surface: SurfaceName) => {
      const car = await make(TIZIU, changes, surface);
      return car.run(30, { throttle: 1 }, () => car.speed() > 100 * KMH);
    };
    const four = { conversion: 'four' } as const;
    expect(await time(four, 'gravel')).toBeLessThan((await time({}, 'gravel')) - 1);
    expect(await time(four, 'asphalt')).toBeGreaterThan(await time({}, 'asphalt'));
  });
});

describe('tyres', () => {
  const stop = async (tires: Preparation['tires'], surface: SurfaceName) =>
    stoppingDistance(await make(TIZIU, tires ? { tires } : {}, surface), 1, 1);

  it.concurrent.each([
    ['sport', 'asphalt'],
    ['packed', 'packedDirt'],
    ['gravel', 'gravel'],
    ['mud', 'wetDirt'],
  ] as const)('%s is the best on %s', async (best, surface) => {
    const own = await stop(best, surface);
    for (const other of [undefined, ...TIRE_IDS.filter((id) => id !== best)]) {
      expect(await stop(other, surface), other).toBeGreaterThan(own);
    }
  });

  it.concurrent('mixed beats the original on every surface', async () => {
    for (const surface of ['asphalt', 'packedDirt', 'gravel', 'wetDirt'] as const) {
      expect(await stop('mixed', surface)).toBeLessThan(await stop(undefined, surface));
    }
  });
});

describe('adjustments', () => {
  const allowed = { parts: { ...EVERYTHING } };
  const adjusted = (id: AdjustmentId, value: number) =>
    make(
      RX01,
      { ...allowed, adjustments: { [id]: value } },
      id in SURFACE ? SURFACE[id] : 'asphalt',
    );
  const SURFACE: Partial<Record<AdjustmentId, Surface>> = {
    frontLock: halfIce,
    centerLock: 'gravel',
    rearLock: halfIce,
  };

  const READ: Record<AdjustmentId, (car: Car) => number> = {
    finalRatio: (car) => {
      car.run(60, { throttle: 1 });
      return -car.speed();
    },
    frontShare: (car) => {
      car.run(0.4, { throttle: 1 });
      return car.vehicle.state().wheels[0]?.slipRatio ?? 0;
    },
    frontLock: (car) => -spinOnIce(car, 0),
    // The front wheels turn sooner than the rear ones when they carry less load.
    centerLock: (car) => {
      car.vehicle.assists.tractionControl = false;
      car.run(0.4, { throttle: 1 });
      const [front, , rear] = car.vehicle.state().wheels;
      return -Math.abs((front?.slipRatio ?? 0) - (rear?.slipRatio ?? 0));
    },
    rearLock: (car) => -spinOnIce(car, 2),
    frontHeight: (car) => -(car.vehicle.state().wheels[0]?.position.y ?? 0),
    rearHeight: (car) => -(car.vehicle.state().wheels[2]?.position.y ?? 0),
    frontStiffness: (car) => {
      car.launch(20);
      car.run(0.5, { brake: 1 });
      return car.vehicle.state().rotation.x * -1;
    },
    rearStiffness: (car) => {
      car.run(1, { throttle: 1 });
      return car.vehicle.state().rotation.x;
    },
    // Lowest point and highest rebound of the body after a fall.
    compression: (car) => {
      car.vehicle.place(0, 0.3, 0, 0);
      let lowest = 1;
      car.run(0.6, {}, () => {
        lowest = Math.min(lowest, car.vehicle.state().position.y);
        return false;
      });
      return lowest;
    },
    rebound: (car) => {
      car.vehicle.place(0, 0.3, 0, 0);
      car.run(0.35);
      let fastest = 0;
      car.run(0.6, {}, () => {
        fastest = Math.max(fastest, car.vehicle.state().velocity.y);
        return false;
      });
      return -fastest;
    },
    brakeBias: (car) => {
      car.launch(25);
      car.run(0.3, { brake: 0.4 });
      return -(car.vehicle.state().wheels[0]?.slipRatio ?? 0);
    },
  };

  it.concurrent.each(ADJUSTMENT_IDS)('%s changes the car in its direction', async (id) => {
    const { min, max } = LIMITS[id];
    const low = READ[id](await adjusted(id, min));
    const high = READ[id](await adjusted(id, max));
    expect(high).toBeGreaterThan(low);
  });

  it('raises the body, and keeps it level when both axles rise', async () => {
    const heights = { frontHeight: 0.05, rearHeight: 0.05 };
    const car = await make(TIZIU, { ...allowed, adjustments: heights });
    const { position, rotation } = car.vehicle.state();
    expect(position.y).toBeCloseTo(0.05, 2);
    expect(Math.abs(rotation.x)).toBeLessThan(0.002);
  });

  it('does nothing without the part that allows it', () => {
    expect(build(TIZIU, { adjustments: { finalRatio: 0.8 } })).toEqual(TIZIU.spec);
  });

  it('accepts every limit in every combination of cars and extremes', () => {
    for (const car of CARS) {
      for (const end of ['min', 'max'] as const) {
        const adjustments = Object.fromEntries(ADJUSTMENT_IDS.map((id) => [id, LIMITS[id][end]]));
        expect(() => build(car, { ...allowed, adjustments })).not.toThrow();
      }
    }
  });
});

describe('prepare', () => {
  it('returns the same car when nothing is installed, and never changes the original', () => {
    const before = structuredClone(TIZIU.spec);
    expect(build(TIZIU)).toEqual(before);
    const full = build(TIZIU, { parts: EVERYTHING, conversion: 'four', tires: 'mud' });
    expect(peakPower(full)).toBeGreaterThan(190);
    expect(peakPower(full)).toBeLessThan(220);
    expect(TIZIU.spec).toEqual(before);
  });

  it('refuses what does not exist, listing every problem', () => {
    const wrong = {
      parts: { turbo: 4, wings: 1 },
      conversion: 'four',
      tires: 'square',
      adjustments: { finalRatio: 9 },
    } as unknown as Preparation;
    expect(() => prepare('rx-01', RX01.spec, wrong)).toThrow(
      /turbo[\s\S]*wings[\s\S]*conversion[\s\S]*square[\s\S]*finalRatio/,
    );
  });
});
