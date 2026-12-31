import { STEP_SECONDS } from '../core/fixed-step';
import { approach, clamp } from '../core/vec';
import type { Controls } from '../vehicle/vehicle';

/** Actions that happen once per press. */
export type Command = 'camera' | 'reset' | 'panel' | 'pause' | 'restart' | 'lights';

/** Physical key positions, so that the layout of the keyboard does not matter. */
const KEYS = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
} as const;
const HELD_KEYS = new Set<string>(Object.values(KEYS).flat());

const PRESSED_KEYS: Record<string, Command | 'shiftUp' | 'shiftDown'> = {
  KeyE: 'shiftUp',
  KeyQ: 'shiftDown',
  KeyC: 'camera',
  KeyL: 'lights',
  KeyR: 'reset',
  KeyT: 'panel',
  Escape: 'pause',
  Backspace: 'restart',
};

/** Button numbers of the standard gamepad layout. */
const PAD = {
  handbrake: 0,
  reset: 1,
  camera: 3,
  shiftDown: 4,
  shiftUp: 5,
  brake: 6,
  throttle: 7,
  restart: 8,
  pause: 9,
  lights: 12,
};
const STICK_DEAD_ZONE = 0.08;

/** The gamepad button must be held, because putting the car back costs time in a race. */
const RESET_HOLD_SECONDS = 0.4;

/** Change per second of the emulated pedals and steering wheel. */
const PEDAL_RATE = 6;
const STEER_RATE = 3;
const STEER_RETURN_RATE = 5;

/** The part of the browser Gamepad that is used. */
export interface PadState {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** Joins keyboard and gamepad. Keys become progressive, because they only know on and off. */
export class DriverInput {
  readonly #held = new Set<string>();
  readonly #pads = new Set<number>();
  #pad: PadState | null = null;
  #shift: -1 | 0 | 1 = 0;
  #steer = 0;
  /** Steering of a wheel on the screen or of the turn of the telephone, from -1 to 1. */
  analog = 0;
  #throttle = 0;
  #brake = 0;
  #resetSeconds = 0;

  constructor(private readonly onCommand: (command: Command) => void) {}

  /** Returns true when the key belongs to the game. */
  keyDown(code: string, repeat = false): boolean {
    if (HELD_KEYS.has(code)) {
      this.#held.add(code);
      return true;
    }
    const action = PRESSED_KEYS[code];
    if (!action) return false;
    if (!repeat) this.#press(action);
    return true;
  }

  keyUp(code: string): void {
    this.#held.delete(code);
  }

  /** Releases everything, for when the page loses the focus. */
  release(): void {
    this.#held.clear();
    this.#pad = null;
    this.analog = 0;
  }

  /** Reads the gamepad once per frame. */
  updatePad(pad: PadState | null): void {
    this.#pad = pad;
    for (const [name, action] of [
      ['shiftUp', 'shiftUp'],
      ['shiftDown', 'shiftDown'],
      ['camera', 'camera'],
      ['lights', 'lights'],
      ['restart', 'restart'],
      ['pause', 'pause'],
    ] as const) {
      const button = PAD[name];
      const pressed = pad?.buttons[button]?.pressed ?? false;
      if (pressed && !this.#pads.has(button)) this.#press(action);
      if (pressed) this.#pads.add(button);
      else this.#pads.delete(button);
    }
  }

  /** Controls for one simulation step. Must run in the fixed step to behave alike at any FPS. */
  step(): Controls {
    const isHeld = (codes: readonly string[]) => (codes.some((c) => this.#held.has(c)) ? 1 : 0);
    const button = (index: number) => this.#pad?.buttons[index]?.value ?? 0;

    const wasHeld = this.#resetSeconds >= RESET_HOLD_SECONDS;
    this.#resetSeconds = button(PAD.reset) > 0.5 ? this.#resetSeconds + STEP_SECONDS : 0;
    if (!wasHeld && this.#resetSeconds >= RESET_HOLD_SECONDS) this.onCommand('reset');

    const target = isHeld(KEYS.left) - isHeld(KEYS.right);
    // Faster when returning to the centre or crossing it, as when countersteering.
    const rate = target === 0 || target * this.#steer < 0 ? STEER_RETURN_RATE : STEER_RATE;
    this.#steer = approach(this.#steer, target, rate * STEP_SECONDS);
    this.#throttle = approach(this.#throttle, isHeld(KEYS.throttle), PEDAL_RATE * STEP_SECONDS);
    this.#brake = approach(this.#brake, isHeld(KEYS.brake), PEDAL_RATE * STEP_SECONDS);

    const axis = this.#pad?.axes[0] ?? 0;
    const travel = clamp((Math.abs(axis) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE), 0, 1);
    // The curve gives finer control near the centre of the stick.
    const stick = -Math.sign(axis) * travel ** 1.5;

    const shift = this.#shift;
    this.#shift = 0;
    return {
      throttle: Math.max(this.#throttle, button(PAD.throttle)),
      brake: Math.max(this.#brake, button(PAD.brake)),
      steer: clamp(this.#steer + stick + this.analog, -1, 1),
      handbrake: Math.max(isHeld(KEYS.handbrake), button(PAD.handbrake)),
      shift,
    };
  }

  #press(action: Command | 'shiftUp' | 'shiftDown'): void {
    if (action === 'shiftUp') this.#shift = 1;
    else if (action === 'shiftDown') this.#shift = -1;
    else this.onCommand(action);
  }
}

/** Connects the browser events. Form fields keep their own keys. */
export function listenToKeyboard(input: DriverInput): void {
  const inField = (event: KeyboardEvent) =>
    event.target instanceof HTMLElement && event.target.matches('input, select, textarea, button');

  window.addEventListener('keydown', (event) => {
    if (
      (inField(event) && event.code !== 'Escape') ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return;
    if (input.keyDown(event.code, event.repeat)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => input.keyUp(event.code));
  window.addEventListener('blur', () => input.release());
}

/** First connected gamepad with the standard layout. */
export function connectedPad(): PadState | null {
  return navigator.getGamepads().find((pad) => pad?.mapping === 'standard') ?? null;
}
