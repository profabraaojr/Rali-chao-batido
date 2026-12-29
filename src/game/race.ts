import { STEP_SECONDS } from '../core/fixed-step';
import type { StageLocation } from '../track/stage';

export const COUNTDOWN_SECONDS = 5;
export const REPOSITION_PENALTY = 5;
export const CUT_PENALTY = 2;

/** The car left the road when its centre is this far outside the edge, in metres. */
const OUTSIDE = 1.5;
/** Shortcuts that save less than this are part of driving, in metres. */
const CUT_TOLERANCE = 8;
/** Lowest speed used to turn the distance saved into time, in m/s. */
const MIN_CUT_SPEED = 10;

export interface Penalty {
  kind: 'reposition' | 'cut';
  seconds: number;
}

export type RacePhase = 'countdown' | 'running' | 'finished';

/** Rules of one attempt: countdown, partial times, penalties and finish. Knows nothing of image. */
export class Race {
  #steps = 0;
  #countdownSteps = Math.round(COUNTDOWN_SECONDS / STEP_SECONDS);
  #previous: StageLocation | null = null;
  #roadMetres = 0;
  #excursion: { from: number; travelled: number } | null = null;
  #finishSeconds: number | null = null;
  readonly penalties: Penalty[] = [];
  /** Time at each split passed so far, with the penalties received until then. */
  readonly splitTimes: number[] = [];

  constructor(
    private readonly length: number,
    private readonly splits: readonly number[],
  ) {}

  get phase(): RacePhase {
    if (this.#finishSeconds !== null) return 'finished';
    return this.#countdownSteps > 0 ? 'countdown' : 'running';
  }

  /** Seconds until the start. */
  get countdown(): number {
    return this.#countdownSteps * STEP_SECONDS;
  }

  get penaltySeconds(): number {
    return this.penalties.reduce((sum, { seconds }) => sum + seconds, 0);
  }

  /** Current or final time, with penalties. */
  get time(): number {
    return (this.#finishSeconds ?? this.#steps * STEP_SECONDS) + this.penaltySeconds;
  }

  /** Only attempts without penalties can become the best time. */
  get clean(): boolean {
    return this.penalties.length === 0;
  }

  get offRoad(): boolean {
    return this.#excursion !== null;
  }

  /** Where the car returns to the road: never ahead of the point at which it left. */
  get returnProgress(): number {
    const here = this.#previous?.progress ?? 0;
    return Math.max(0, Math.min(here, this.#excursion?.from ?? here));
  }

  /** @param travelled distance covered by the car in this step, in metres */
  step(location: StageLocation, travelled: number): void {
    if (this.phase === 'finished') return;
    if (this.#countdownSteps > 0) {
      this.#countdownSteps -= 1;
      this.#previous = location;
      return;
    }
    this.#steps += 1;
    const before = this.#previous ?? location;
    this.#previous = location;

    if (this.#excursion) {
      this.#excursion.travelled += travelled;
      if (location.beyondEdge <= 0) this.#endExcursion(location.progress);
    } else if (location.beyondEdge > OUTSIDE) {
      this.#excursion = { from: before.progress, travelled };
    } else {
      this.#roadMetres += travelled;
    }
    // Lines only count from the road, after any shortcut has been judged.
    if (this.#excursion) return;

    const crossing = (line: number): number => {
      const gained = location.progress - before.progress;
      const late = gained > 0 ? Math.min(1, (location.progress - line) / gained) : 0;
      return (this.#steps - late) * STEP_SECONDS;
    };
    for (let i = this.splitTimes.length; i < this.splits.length; i += 1) {
      const line = this.splits[i] ?? 0;
      if (location.progress < line) return;
      this.splitTimes.push(crossing(line) + this.penaltySeconds);
    }
    if (location.progress >= this.length) this.#finishSeconds = crossing(this.length);
  }

  /** The car was put back on the road. */
  reposition(location: StageLocation): void {
    if (this.phase !== 'running') return;
    this.penalties.push({ kind: 'reposition', seconds: REPOSITION_PENALTY });
    this.#excursion = null;
    this.#previous = location;
  }

  #endExcursion(progress: number): void {
    const excursion = this.#excursion;
    this.#excursion = null;
    if (!excursion) return;
    const saved = progress - excursion.from - excursion.travelled;
    if (saved <= CUT_TOLERANCE) return;
    const speed = Math.max(MIN_CUT_SPEED, this.#roadMetres / (this.#steps * STEP_SECONDS));
    this.penalties.push({ kind: 'cut', seconds: saved / speed + CUT_PENALTY });
  }
}
