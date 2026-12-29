import { describe, expect, it } from 'vitest';
import { FixedStepClock, SIMULATION_HZ, STEP_SECONDS } from '../../src/core/fixed-step';

describe('FixedStepClock', () => {
  it.each([30, 60, 144])('runs the same number of steps at %i FPS', (fps) => {
    let steps = 0;
    const clock = new FixedStepClock(() => {
      steps += 1;
    });
    for (let i = 0; i < fps * 10; i += 1) clock.advance(1 / fps);
    expect(steps).toBe(SIMULATION_HZ * 10);
    expect(clock.simulatedSeconds).toBeCloseTo(10, 9);
  });

  it('reports the position between two steps', () => {
    const clock = new FixedStepClock(() => {});
    const frame = clock.advance(STEP_SECONDS * 1.25);
    expect(frame.steps).toBe(1);
    expect(frame.alpha).toBeCloseTo(0.25, 6);
    expect(frame.slowed).toBe(false);
  });

  it('slows down instead of taking longer steps on a slow computer', () => {
    const clock = new FixedStepClock(() => {});
    const frame = clock.advance(0.5);
    expect(frame).toEqual({ steps: 8, alpha: 0, slowed: true });
    expect(clock.advance(STEP_SECONDS).steps).toBe(1);
  });

  it('ignores the gap left by a suspended page', () => {
    const clock = new FixedStepClock(() => {});
    expect(clock.advance(60)).toEqual({ steps: 0, alpha: 0, slowed: false });
  });

  it('ignores zero and negative time', () => {
    const clock = new FixedStepClock(() => {});
    expect(clock.advance(0).steps).toBe(0);
    expect(clock.advance(-1).steps).toBe(0);
  });
});
