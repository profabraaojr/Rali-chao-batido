import { clamp } from '../src/core/vec';
import { autopilot as drive } from '../src/game/driver';
import type { StageRun } from '../src/game/stage-run';
import type { Controls } from '../src/vehicle/vehicle';

/** The driver of the game, used here to try a track. */
export const autopilot = (run: StageRun, topSpeed = 33): Controls => drive(run, { topSpeed });

export interface DriveResult {
  finished: boolean;
  /** Where the car was at the end, after the start line. */
  progress: number;
  time: number;
  penalties: number;
}

const STEPS_PER_TURN = 1500;
/** Simulated time after which the driver gives up, in seconds. */
const LIMIT = 1200;

/**
 * Drives a whole stage without image, pausing often so that the page keeps responding.
 * Returns null when `onProgress` answers false.
 */
export async function driveStage(
  run: StageRun,
  onProgress: (share: number) => boolean,
): Promise<DriveResult | null> {
  const { race, stage } = run;
  const driving = () => race.phase !== 'finished' && !run.stuck && race.time < LIMIT;
  while (driving()) {
    for (let i = 0; i < STEPS_PER_TURN && driving(); i += 1) {
      run.step(autopilot(run));
    }
    await new Promise((done) => setTimeout(done));
    if (!onProgress(clamp(run.location().progress / stage.length, 0, 1))) return null;
  }
  return {
    finished: race.phase === 'finished',
    progress: run.location().progress,
    time: race.time,
    penalties: race.penalties.length,
  };
}
