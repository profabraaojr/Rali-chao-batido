import { expect, it } from 'vitest';
import { FrameRateMeter } from '../../src/core/frame-rate';

it('averages the frame rate over half a second', () => {
  const meter = new FrameRateMeter();
  const results: number[] = [];
  for (let i = 0; i < 64; i += 1) {
    const value = meter.sample(1 / 64);
    if (value !== null) results.push(value);
  }
  expect(results).toEqual([64, 64]);
});
