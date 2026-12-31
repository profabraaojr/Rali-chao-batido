import { describe, expect, it, vi } from 'vitest';
import tiziu from '../../content/vehicles/tiziu.json';
import { TRACKS } from '../../src/app/tracks';
import { autopilot } from '../../src/game/driver';
import { StageRun } from '../../src/game/stage-run';
import { changingWetness } from '../../src/game/weather';
import { atmosphereOf, blendAtmosphere } from '../../src/render/atmosphere';
import { buildCourse, Stage } from '../../src/track/stage';
import { parseVehicleSpec } from '../../src/vehicle/spec';

vi.setConfig({ testTimeout: 240_000 });

describe('a changing day', () => {
  it('starts dry and ends soaked', () => {
    expect(changingWetness(0)).toBe(0);
    expect(changingWetness(0.2)).toBe(0);
    expect(changingWetness(0.4)).toBeGreaterThan(0);
    expect(changingWetness(0.4)).toBeLessThan(1);
    expect(changingWetness(0.9)).toBe(1);
  });

  it('turns the earth into mud during the race, and dries again on a restart', async () => {
    const { track } = TRACKS[0] as (typeof TRACKS)[number];
    const stage = new Stage(buildCourse({ ...track, weather: 'changing' }), 'forward');
    const run = await StageRun.create(stage, parseVehicleSpec(structuredClone(tiziu)));
    const surfaceAt = (progress: number) => {
      const { x, z } = stage.at(progress);
      return stage.surfaceAt(x, z);
    };
    const dirt = [...Array(200).keys()]
      .map((i) => i * 5)
      .find((progress) => surfaceAt(progress) === 'packedDirt');
    expect(dirt).toBeDefined();
    expect(stage.wetness).toBe(0);
    for (let i = 0; i < 120 * 200 && stage.wetness < 1; i += 1) run.step(autopilot(run));
    expect(stage.wetness).toBe(1);
    expect(surfaceAt(dirt as number)).toBe('wetDirt');
    run.restart();
    expect(stage.wetness).toBe(0);
    expect(surfaceAt(dirt as number)).toBe('packedDirt');
    run.dispose();
  });

  it('starts under a clear sky', () => {
    expect(atmosphereOf('cerrado', 'sunset', 'changing')).toEqual(
      atmosphereOf('cerrado', 'sunset'),
    );
  });

  it('goes from the light of the day to the light of the storm', () => {
    const [clear, storm] = [atmosphereOf(), atmosphereOf('cerrado', 'day', 'rain')];
    expect(blendAtmosphere(clear, storm, 0).sky).toBe(clear.sky);
    expect(blendAtmosphere(clear, storm, 1).sky).toBe(storm.sky);
    expect(blendAtmosphere(clear, storm, 1).sun.intensity).toBeCloseTo(storm.sun.intensity);
  });
});
