const WINDOW_SECONDS = 0.5;

/** Average frame rate, refreshed twice per second so that the number stays readable. */
export class FrameRateMeter {
  #frames = 0;
  #seconds = 0;

  /** Returns a new average when one is ready, otherwise null. */
  sample(elapsedSeconds: number): number | null {
    this.#frames += 1;
    this.#seconds += elapsedSeconds;
    if (this.#seconds < WINDOW_SECONDS) return null;

    const average = this.#frames / this.#seconds;
    this.#frames = 0;
    this.#seconds = 0;
    return average;
  }
}
