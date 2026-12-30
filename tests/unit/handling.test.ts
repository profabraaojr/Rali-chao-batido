import { describe, expect, it, vi } from 'vitest';
import { autopilot } from '../../editor/test-driver';
import { CARS } from '../../src/app/car-catalog';
import { StageRun } from '../../src/game/stage-run';
import { DriverInput } from '../../src/input/driver-input';
import { ASSISTS } from '../../src/storage/settings';
import type { SurfaceName } from '../../src/terrain/surfaces';
import { Stage } from '../../src/track/stage';
import { course } from '../support/course';
import { createCar } from '../support/drive';

vi.setConfig({ testTimeout: 200_000 });

const KMH = 1 / 3.6;
const wet = { ...course, track: { ...course.track, weather: 'rain' as const } };

/** A player with buttons: left, nothing or right, decided six times a second. */
async function raceWithButtons(spec: (typeof CARS)[number]['spec'], from: typeof course) {
  const run = await StageRun.create(new Stage(from, 'forward'), structuredClone(spec));
  const input = new DriverInput(() => {});
  let held = 0;
  let outside = 0;
  for (let i = 0; i < 120 * 300 && run.race.phase !== 'finished'; i += 1) {
    const wanted = autopilot(run, 22);
    if (i % 20 === 0) held = wanted.steer > 0.12 ? 1 : wanted.steer < -0.12 ? -1 : 0;
    if (held === 1) input.keyDown('KeyA');
    else input.keyUp('KeyA');
    if (held === -1) input.keyDown('KeyD');
    else input.keyUp('KeyD');
    run.step({ ...wanted, steer: input.step().steer });
    if (run.race.phase === 'running' && run.location().beyondEdge > 0) outside += 1;
  }
  const result = { phase: run.race.phase, clean: run.race.clean, outside: outside / 120 };
  run.dispose();
  return result;
}

describe.each(CARS)('handling of the $id', ({ spec }) => {
  it.each([
    ['dry', course],
    ['rain', wet],
  ] as const)('is raced to the end with buttons, on the road: %s', async (_, from) => {
    const result = await raceWithButtons(spec, from);
    expect(result).toEqual({ phase: 'finished', clean: true, outside: expect.any(Number) });
    // Seconds, in a race of more than two minutes.
    expect(result.outside).toBeLessThan(3);
  });

  it.each(['packedDirt', 'gravel', 'wetDirt'] as SurfaceName[])(
    'turns with the wheel fully held on %s, sliding but not spinning',
    async (surface) => {
      for (const speed of [50, 80, 120]) {
        const car = await createCar(surface, [], spec);
        car.launch(speed * KMH);
        let drift = 0;
        car.run(2, { steer: 1, throttle: 0.3 }, () => {
          drift = Math.max(drift, Math.abs(car.driftAngle()));
          return false;
        });
        expect(drift, `${speed} km/h`).toBeLessThan(15);
        // Sideways acceleration, in m/s²: the rate of turn alone depends on the speed kept.
        expect(car.yawRate() * car.speed(), `${speed} km/h`).toBeGreaterThan(4.5);
      }
    },
  );

  it('keeps straight on dry ground, and a short tap only changes the heading a little', async () => {
    const straight = await createCar('packedDirt', [], spec);
    straight.launch(100 * KMH);
    straight.run(3, { throttle: 0.4 });
    expect(Math.abs(straight.vehicle.state().position.x)).toBeLessThan(0.3);
    expect(Math.abs(straight.yawRate())).toBeLessThan(0.01);

    const tapped = await createCar('packedDirt', [], spec);
    tapped.launch(80 * KMH);
    const input = new DriverInput(() => {});
    input.keyDown('KeyA');
    let steps = 0;
    tapped.run(1, () => {
      if (steps++ === 12) input.keyUp('KeyA');
      return { steer: input.step().steer, throttle: 0.3 };
    });
    expect(Math.abs(tapped.vehicle.state().position.x)).toBeLessThan(0.6);
  });

  it('comes out of a fast curve straight again', async () => {
    const car = await createCar('gravel', [], spec);
    car.launch(110 * KMH);
    car.run(1.2, { steer: 0.8, throttle: 0.5 });
    car.run(2, { throttle: 0.5 });
    expect(Math.abs(car.yawRate())).toBeLessThan(0.03);
    expect(Math.abs(car.driftAngle())).toBeLessThan(3);
  });
});

it('leaves the handbrake and the professional level free to slide', async () => {
  const [tiziu] = CARS;
  const drift = async (assists: Partial<typeof ASSISTS.pro>, handbrake: number) => {
    const car = await createCar('gravel', [], tiziu.spec);
    Object.assign(car.vehicle.assists, assists);
    car.launch(60 * KMH);
    let most = 0;
    car.run(1.5, { steer: 1, handbrake }, () => {
      most = Math.max(most, Math.abs(car.driftAngle()));
      return false;
    });
    return most;
  };
  expect(await drift(ASSISTS.beginner, 1)).toBeGreaterThan(25);
  // Without the stability the car is free to rotate more.
  expect(await drift({ stability: false }, 0)).toBeGreaterThanOrEqual(await drift({}, 0));
});
