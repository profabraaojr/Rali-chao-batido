import { describe, expect, it } from 'vitest';
import { DriverInput } from '../../src/input/driver-input';
import { tiltSteer } from '../../src/input/tilt';

describe('steering by turning the telephone', () => {
  // Upright in the hands: beta 90 is portrait; lying on its side, gamma takes the sign of the side.
  it('is straight when the screen is level', () => {
    expect(tiltSteer(90, 0, 0)).toBeCloseTo(0);
    expect(tiltSteer(0, -90, 90)).toBeCloseTo(0);
    expect(tiltSteer(0, 90, 270)).toBeCloseTo(0);
  });

  it('turns right when the right end goes down, and left the other way', () => {
    // Portrait, rolled clockwise as seen by the player.
    expect(tiltSteer(70, 40, 0)).toBeLessThan(0);
    expect(tiltSteer(70, -40, 0)).toBeGreaterThan(0);
    // Landscape with the top of the device to the left.
    expect(tiltSteer(20, -70, 90)).toBeLessThan(0);
    expect(tiltSteer(-20, -70, 90)).toBeGreaterThan(0);
    // And to the right.
    expect(tiltSteer(-20, 70, 270)).toBeLessThan(0);
    expect(tiltSteer(20, 70, 270)).toBeGreaterThan(0);
  });

  it('does nothing when the telephone lies flat on a table', () => {
    expect(tiltSteer(3, 4, 90)).toBe(0);
  });
});

it('adds the wheel of the screen to the steering', () => {
  const input = new DriverInput(() => {});
  input.analog = -0.6;
  expect(input.step().steer).toBeCloseTo(-0.6);
  input.release();
  expect(input.step().steer).toBe(0);
});
