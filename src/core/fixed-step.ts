/** Simulation rate in hertz. Vehicle physics is calibrated for this value. */
export const SIMULATION_HZ = 120;

/** Duration of one simulation step, in seconds. */
export const STEP_SECONDS = 1 / SIMULATION_HZ;

/** Steps allowed in one frame. Below 15 FPS the game slows down instead of changing the physics. */
const MAX_STEPS_PER_FRAME = 8;

/** A longer gap means the page was suspended (hidden tab, sleep), not that the computer is slow. */
const SUSPENDED_SECONDS = 1;

/** Absorbs floating point error, so 1/60 + 1/60 + ... never loses a step. */
const EPSILON = 1e-9;

export interface FrameAdvance {
  /** Simulation steps executed in this frame. */
  steps: number;
  /** Position between the last two steps, from 0 to 1, used to interpolate the image. */
  alpha: number;
  /** True when time was dropped because the computer could not keep up. */
  slowed: boolean;
}

/** Turns irregular frame times into a regular sequence of simulation steps. */
export class FixedStepClock {
  #pending = 0;
  #steps = 0;

  constructor(private readonly onStep: () => void) {}

  /** Simulated time since the start, in seconds. */
  get simulatedSeconds(): number {
    return this.#steps * STEP_SECONDS;
  }

  advance(elapsedSeconds: number): FrameAdvance {
    if (elapsedSeconds > 0 && elapsedSeconds <= SUSPENDED_SECONDS) {
      this.#pending += elapsedSeconds;
    }

    let steps = 0;
    while (this.#pending + EPSILON >= STEP_SECONDS && steps < MAX_STEPS_PER_FRAME) {
      this.onStep();
      this.#pending = Math.max(0, this.#pending - STEP_SECONDS);
      this.#steps += 1;
      steps += 1;
    }

    const slowed = this.#pending + EPSILON >= STEP_SECONDS;
    if (slowed) this.#pending = 0;

    return { steps, alpha: this.#pending / STEP_SECONDS, slowed };
  }
}
