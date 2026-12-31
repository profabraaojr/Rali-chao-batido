import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import olaria from '../../content/tracks/olaria.json';
import tiziu from '../../content/vehicles/tiziu.json';
import { autopilot } from '../../editor/test-driver';
import { CarCamera } from '../../src/camera/car-camera';
import { createProfile, parseProfile, type StageKey, sameStage } from '../../src/game/profile';
import { StageRun } from '../../src/game/stage-run';
import { ASSISTS } from '../../src/storage/settings';
import { Stage } from '../../src/track/stage';
import { edgePlace } from '../../src/ui/lens';
import { parseVehicleSpec } from '../../src/vehicle/spec';
import { restState, type VehicleState } from '../../src/vehicle/vehicle';
import { course } from '../support/course';

vi.setConfig({ testTimeout: 240_000 });

const wet = { ...course, track: { ...course.track, weather: 'rain' as const } };
const create = (from: typeof course) =>
  StageRun.create(new Stage(from, 'forward'), parseVehicleSpec(tiziu));

describe('rain', () => {
  it('turns the packed earth into mud and leaves the gravel', () => {
    const dry = new Stage(course, 'forward');
    const rain = new Stage(wet, 'forward');
    const seen = new Set<string>();
    for (let progress = 0; progress < dry.length; progress += 25) {
      const { x, z } = dry.at(progress);
      const before = dry.surfaceAt(x, z);
      seen.add(before);
      expect(rain.surfaceAt(x, z)).toBe(before === 'packedDirt' ? 'wetDirt' : before);
    }
    expect(seen).toContain('packedDirt');
    expect(olaria).not.toHaveProperty('weather');
  });

  it('is finished by the autopilot, later than on the dry road', async () => {
    const times: number[] = [];
    for (const from of [course, wet]) {
      const run = await create(from);
      for (let i = 0; i < 120 * 300 && run.race.phase !== 'finished'; i += 1) {
        run.step(autopilot(run, from === wet ? 26 : 33));
      }
      expect(run.race.phase).toBe('finished');
      times.push(run.race.time);
      run.dispose();
    }
    expect(times[1]).toBeGreaterThan(times[0] ?? 0);
  });

  it('keeps its best times apart, also in a stored profile', () => {
    const dry: StageKey = {
      track: 'Olaria',
      direction: 'forward',
      car: 'tiziu',
      preparation: 'original',
    };
    const rain: StageKey = { ...dry, weather: 'rain' };
    expect(sameStage(dry, rain)).toBe(false);
    const profile = createProfile();
    profile.stages.push({ ...dry, finished: 1, best: null }, { ...rain, finished: 2, best: null });
    expect(parseProfile(structuredClone(profile)).stages).toEqual(profile.stages);
  });
});

describe('levels of assistance', () => {
  it('change what the car does without changing its data', async () => {
    const reach = async (assist: keyof typeof ASSISTS) => {
      const run = await create(wet);
      Object.assign(run.vehicle.assists, ASSISTS[assist]);
      let slip = 0;
      for (let i = 0; i < 120 * 9; i += 1) {
        run.step({ throttle: 1, brake: 0, steer: 0, handbrake: 0, shift: 0 });
        slip = Math.max(slip, run.vehicle.state().wheels[0]?.slipRatio ?? 0);
      }
      run.dispose();
      return slip;
    };
    // Without traction control the front wheels spin more in the mud.
    expect(await reach('intermediate')).toBeGreaterThan(await reach('beginner'));
  });
});

describe('camera motion', () => {
  const rough = (speed: number): VehicleState => {
    const state = restState(parseVehicleSpec(tiziu));
    return {
      ...state,
      forwardSpeed: speed,
      velocity: { x: 0, y: 0, z: speed },
      wheels: state.wheels.map((wheel) => ({ ...wheel, surface: 'gravel', load: 2400 })),
    };
  };
  const heights = (speed: number, shake: boolean) => {
    const camera = new CarCamera();
    camera.shake = shake;
    return Array.from({ length: 60 }, () => {
      camera.update(rough(speed), 1 / 60);
      return camera.camera.position.y;
    });
  };
  const range = (values: number[]) => Math.max(...values) - Math.min(...values);

  it('shakes over rough ground at speed, a little, and can be turned off', () => {
    expect(range(heights(30, true))).toBeGreaterThan(0.02);
    expect(range(heights(30, true))).toBeLessThan(0.1);
    expect(range(heights(30, false))).toBe(0);
    expect(range(heights(0, true))).toBe(0);
  });

  it('tilts in a curve', () => {
    const camera = new CarCamera();
    camera.mode = 'hood';
    let tilt = 0;
    for (let i = 0; i < 90; i += 1) {
      const angle = i * 0.01;
      const state = rough(20);
      camera.update(
        { ...state, velocity: { x: 20 * Math.sin(angle), y: 0, z: 20 * Math.cos(angle) } },
        1 / 60,
      );
      tilt = new THREE.Euler().setFromQuaternion(camera.camera.quaternion, 'YXZ').z;
    }
    expect(Math.abs(tilt)).toBeGreaterThan(0.01);
    expect(Math.abs(tilt)).toBeLessThan(0.06);
  });
});

describe('dynamic and adjusted cameras', () => {
  const moving = (over: Partial<VehicleState> = {}): VehicleState => ({
    ...restState(parseVehicleSpec(tiziu)),
    forwardSpeed: 20,
    velocity: { x: 0, y: 0, z: 20 },
    ...over,
  });
  const settle = (camera: CarCamera, state: VehicleState) => {
    for (let i = 0; i < 120; i += 1) camera.update(state, 1 / 60);
    return camera.camera.position.clone();
  };

  it('follows the distance and the height of the player', () => {
    const near = new CarCamera();
    const far = new CarCamera();
    near.reach = 0.8;
    far.reach = 1.3;
    far.rise = 1.35;
    const [a, b] = [settle(near, moving()), settle(far, moving())];
    expect(-b.z).toBeGreaterThan(-a.z + 2);
    expect(b.y).toBeGreaterThan(a.y);
  });

  it('swings to the outside of a slide', () => {
    const camera = new CarCamera();
    camera.mode = 'dynamic';
    camera.shake = false;
    const straight = settle(camera, moving());
    // The car travels to its left of where the nose points.
    const sliding = settle(camera, moving({ velocity: { x: 8, y: 0, z: 18 } }));
    expect(Math.abs(sliding.x - straight.x)).toBeGreaterThan(1.5);
  });
});

it('keeps the middle of the screen free of mud', () => {
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 500; i += 1) {
    const [x, y] = edgePlace(random, i % 2 === 0);
    expect(((x - 0.5) / 0.34) ** 2 + ((y - 0.55) / 0.34) ** 2).toBeGreaterThan(1);
  }
});
