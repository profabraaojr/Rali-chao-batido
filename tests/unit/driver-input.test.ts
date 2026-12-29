import { describe, expect, it } from 'vitest';
import { type Command, DriverInput, type PadState } from '../../src/input/driver-input';

const create = () => {
  const commands: Command[] = [];
  return { input: new DriverInput((command) => commands.push(command)), commands };
};
const steps = (input: DriverInput, count: number) => {
  let controls = input.step();
  for (let i = 1; i < count; i += 1) controls = input.step();
  return controls;
};
const pad = (axis: number, pressed: number[] = []): PadState => ({
  axes: [axis, 0],
  buttons: Array.from({ length: 16 }, (_, i) => ({
    pressed: pressed.includes(i),
    value: pressed.includes(i) ? 1 : 0,
  })),
});

describe('keyboard', () => {
  it('steers progressively, up to the limit, and returns to the centre', () => {
    const { input } = create();
    input.keyDown('KeyA');
    expect(steps(input, 12).steer).toBeCloseTo(0.3, 6);
    expect(steps(input, 60).steer).toBe(1);
    input.keyUp('KeyA');
    expect(steps(input, 60).steer).toBe(0);
  });

  it('accepts WASD and arrows, and cancels opposite directions', () => {
    const { input } = create();
    input.keyDown('ArrowUp');
    input.keyDown('KeyA');
    input.keyDown('ArrowRight');
    const controls = steps(input, 60);
    expect(controls.throttle).toBe(1);
    expect(controls.steer).toBe(0);
  });

  it('delivers each shift and command once', () => {
    const { input, commands } = create();
    input.keyDown('KeyE');
    input.keyDown('KeyE', true);
    expect(input.step().shift).toBe(1);
    expect(input.step().shift).toBe(0);
    input.keyDown('KeyC');
    input.keyDown('KeyC', true);
    expect(commands).toEqual(['camera']);
    expect(input.keyDown('KeyZ')).toBe(false);
  });

  it('puts the car back at once with the key, and after holding the gamepad button', () => {
    const { input, commands } = create();
    input.keyDown('KeyR');
    expect(commands).toEqual(['reset']);
    commands.length = 0;
    input.updatePad(pad(0, [1]));
    steps(input, 40);
    expect(commands).toEqual([]);
    steps(input, 120);
    expect(commands).toEqual(['reset']);
  });

  it('releases the pedals when the page loses the focus', () => {
    const { input } = create();
    input.keyDown('KeyW');
    steps(input, 60);
    input.release();
    expect(steps(input, 60).throttle).toBe(0);
  });
});

describe('gamepad', () => {
  it('reads stick, triggers and buttons', () => {
    const { input, commands } = create();
    input.updatePad(pad(-1, [0, 3, 7]));
    const controls = input.step();
    expect(controls).toMatchObject({ steer: 1, throttle: 1, handbrake: 1, brake: 0 });
    input.updatePad(pad(-1, [3]));
    expect(commands).toEqual(['camera']);
  });

  it('ignores a stick that rests slightly off centre', () => {
    const { input } = create();
    input.updatePad(pad(0.05));
    expect(input.step().steer).toBeCloseTo(0, 9);
  });
});
