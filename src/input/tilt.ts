import { clamp } from '../core/vec';

/** Turn of the telephone, in degrees, that gives the whole steering. */
const FULL_TURN = 30;
/** Small turns that are only the hands shaking. */
const STILL = 2.5;
/** Below this the telephone lies almost flat, and its turn cannot be told. */
const FLAT = 0.25;

/**
 * Steering from the way the telephone is held, as a wheel: from -1, right, to 1, left.
 *
 * @param beta and gamma of the orientation of the device, in degrees
 * @param screen turn of the screen in relation to the device, in degrees
 */
export function tiltSteer(beta: number, gamma: number, screen: number): number {
  const rad = Math.PI / 180;
  // Direction of gravity in the axes of the device.
  const gx = Math.cos(beta * rad) * Math.sin(gamma * rad);
  const gy = -Math.sin(beta * rad);
  const turn = screen * rad;
  // Right and up of what is seen on the screen.
  const right = gx * Math.cos(turn) - gy * Math.sin(turn);
  const up = gx * Math.sin(turn) + gy * Math.cos(turn);
  if (Math.hypot(right, up) < FLAT) return 0;
  const roll = Math.atan2(right, -up) / rad;
  const beyond = Math.max(0, Math.abs(roll) - STILL);
  return -Math.sign(roll) * clamp(beyond / (FULL_TURN - STILL), 0, 1);
}

/** Listens to the orientation of the device while it is wanted. */
export class Tilt {
  steer = 0;
  #listening = false;
  readonly #read = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return;
    this.steer = tiltSteer(beta, gamma, window.screen.orientation?.angle ?? 0);
  };

  /** Call from a touch or a click: some telephones ask the player before they tell. */
  async allow(): Promise<boolean> {
    const event = window.DeviceOrientationEvent as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    if (!event) return false;
    if (!event.requestPermission) return true;
    try {
      return (await event.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }

  use(wanted: boolean): void {
    if (wanted === this.#listening) return;
    this.#listening = wanted;
    this.steer = 0;
    if (wanted) window.addEventListener('deviceorientation', this.#read);
    else window.removeEventListener('deviceorientation', this.#read);
  }
}
