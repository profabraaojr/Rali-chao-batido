import { describe, expect, it } from 'vitest';
import { autopilot } from '../../editor/test-driver';
import type { StageRun } from '../../src/game/stage-run';
import type { Controls } from '../../src/vehicle/vehicle';
import { createRun } from '../support/course';

const IDLE: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, shift: 0 };

function run(stage: StageRun, seconds: number, controls: (run: StageRun) => Controls = () => IDLE) {
  for (let i = 0; i < seconds * 120; i += 1) stage.step(controls(stage));
}

describe('start', () => {
  it('holds the car until the signal, even with the throttle pressed', async () => {
    const stage = await createRun();
    const before = stage.location().progress;
    run(stage, 4.9, () => ({ ...IDLE, throttle: 1 }));
    expect(Math.abs(stage.location().progress - before)).toBeLessThan(0.05);
    run(stage, 3, () => ({ ...IDLE, throttle: 1 }));
    expect(stage.location().progress).toBeGreaterThan(before + 5);
    stage.dispose();
  });

  it('restarts from zero with the same result', async () => {
    const stage = await createRun();
    const attempt = () => {
      run(stage, 15, autopilot);
      const { x, z } = stage.vehicle.state().position;
      return [x, z];
    };
    const first = attempt();
    stage.restart();
    expect(stage.race.phase).toBe('countdown');
    expect(stage.race.time).toBe(0);
    const second = attempt();
    expect(second[0]).toBeCloseTo(first[0] ?? 0, 1);
    expect(second[1]).toBeCloseTo(first[1] ?? 0, 1);
    stage.dispose();
  });
});

describe('off the road', () => {
  it('offers help after three seconds stopped and puts the car back with a penalty', async () => {
    const stage = await createRun();
    run(stage, 15, autopilot);
    run(stage, 14, () => ({ ...IDLE, handbrake: 1 }));
    expect(stage.stuck).toBe(true);
    stage.reposition();
    expect(stage.stuck).toBe(false);
    expect(stage.race.penaltySeconds).toBe(5);
    expect(stage.location().beyondEdge).toBeLessThan(-2);
    stage.dispose();
  });

  it('brings back a car that drives away across the pasture', async () => {
    const stage = await createRun();
    run(stage, 12, autopilot);
    run(stage, 25, () => ({ ...IDLE, throttle: 0.6 }));
    expect(stage.race.penalties.some(({ kind }) => kind === 'reposition')).toBe(true);
    stage.dispose();
  });

  it('finds grass beside the road', async () => {
    const stage = await createRun();
    const surfaceAt = (progress: number, side: number) => {
      const { x, z, heading } = stage.stage.at(progress);
      return stage.stage.surfaceAt(x + Math.cos(heading) * side, z - Math.sin(heading) * side);
    };
    expect(surfaceAt(300, 0)).toBe('packedDirt');
    expect(surfaceAt(300, 8)).toBe('grass');
    stage.dispose();
  });
});
