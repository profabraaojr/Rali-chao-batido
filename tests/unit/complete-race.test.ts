import { describe, expect, it, vi } from 'vitest';
import rx01 from '../../content/vehicles/rx-01.json';
import { autopilot } from '../../editor/test-driver';
import { FixedStepClock } from '../../src/core/fixed-step';
import { createRun } from '../support/course';

// Each test simulates minutes of driving.
vi.setConfig({ testTimeout: 60_000 });

describe('a complete race', () => {
  it.each(['forward', 'reverse'] as const)(
    'is finished cleanly by the autopilot: %s',
    async (d) => {
      const stage = await createRun(d);
      for (let i = 0; i < 120 * 240 && stage.race.phase !== 'finished'; i += 1) {
        stage.step(autopilot(stage));
      }
      expect(stage.race.phase).toBe('finished');
      expect(stage.race.clean).toBe(true);
      expect(stage.race.splitTimes).toHaveLength(3);
      // Between two and four minutes, as planned in the design document.
      expect(stage.race.time).toBeGreaterThan(110);
      expect(stage.race.time).toBeLessThan(240);
      stage.dispose();
    },
  );

  it('is finished sooner by the RX-01', async () => {
    const stage = await createRun('forward', rx01);
    for (let i = 0; i < 120 * 240 && stage.race.phase !== 'finished'; i += 1) {
      stage.step(autopilot(stage));
    }
    expect(stage.race.phase).toBe('finished');
    expect(stage.race.clean).toBe(true);
    expect(stage.race.time).toBeGreaterThan(80);
    expect(stage.race.time).toBeLessThan(160);
    stage.dispose();
  });

  it('gives the same time at 30, 60 and 144 FPS', async () => {
    const time = async (fps: number) => {
      const stage = await createRun();
      const clock = new FixedStepClock(() => stage.step(autopilot(stage)));
      while (stage.race.splitTimes.length < 1) clock.advance(1 / fps);
      stage.dispose();
      return stage.race.splitTimes[0];
    };
    const reference = await time(60);
    expect(await time(30)).toBe(reference);
    expect(await time(144)).toBe(reference);
  });
});
