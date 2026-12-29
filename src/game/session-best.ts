import type { Race } from './race';

export interface Attempt {
  time: number;
  splitTimes: readonly number[];
}

export type Outcome = 'first' | 'best' | 'slower' | 'penalised';

/** Best attempts while the page is open. Saved records arrive in stage 6. */
export class SessionBest {
  readonly #attempts = new Map<string, Attempt>();

  get(stage: string): Attempt | undefined {
    return this.#attempts.get(stage);
  }

  /** Keeps a finished race when it is clean and faster than the current best. */
  record(stage: string, race: Race): Outcome {
    if (!race.clean) return 'penalised';
    const best = this.get(stage);
    if (best && best.time <= race.time) return 'slower';
    this.#attempts.set(stage, { time: race.time, splitTimes: [...race.splitTimes] });
    return best ? 'best' : 'first';
  }
}

/** Time spent in each sector: between consecutive splits, and from the last one to the finish. */
export function sectorTimes({ time, splitTimes }: Attempt): number[] {
  const marks = [...splitTimes, time];
  return marks.map((mark, i) => mark - (marks[i - 1] ?? 0));
}
