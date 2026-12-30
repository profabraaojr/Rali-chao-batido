import { type Attempt, type Profile, type StageKey, sameStage } from './profile';
import type { Race } from './race';

export type Outcome = 'first' | 'best' | 'slower' | 'penalised';

/** Where the results are kept. */
export interface ProfileKeeper {
  readonly current: Profile;
  update(change: (profile: Profile) => void): void;
}

/** Results of one car on one stage. */
export class StageLog {
  constructor(
    private readonly keeper: ProfileKeeper,
    private readonly key: StageKey,
  ) {}

  get best(): Attempt | undefined {
    return (
      this.keeper.current.stages.find((stage) => sameStage(stage, this.key))?.best ?? undefined
    );
  }

  /** Counts a finished race, and keeps its time when it is clean and faster than the best. */
  finish({ time, splitTimes, clean }: Pick<Race, 'time' | 'splitTimes' | 'clean'>): Outcome {
    let outcome: Outcome = 'penalised';
    this.keeper.update(({ stages }) => {
      let record = stages.find((stage) => sameStage(stage, this.key));
      if (!record) {
        record = { ...this.key, finished: 0, best: null };
        stages.push(record);
      }
      record.finished += 1;
      if (!clean) return;
      if (record.best && record.best.time <= time) {
        outcome = 'slower';
        return;
      }
      outcome = record.best ? 'best' : 'first';
      record.best = { time, splitTimes: [...splitTimes] };
    });
    return outcome;
  }
}

/** Time spent in each sector: between consecutive splits, and from the last one to the finish. */
export function sectorTimes({ time, splitTimes }: Attempt): number[] {
  const marks = [...splitTimes, time];
  return marks.map((mark, i) => mark - (marks[i - 1] ?? 0));
}
