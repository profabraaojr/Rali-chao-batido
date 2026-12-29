import { describe, expect, it } from 'vitest';
import { STEP_SECONDS } from '../../src/core/fixed-step';
import { COUNTDOWN_SECONDS, Race } from '../../src/game/race';
import { SessionBest, sectorTimes } from '../../src/game/session-best';

const LENGTH = 1000;
const SPLITS = [250, 500, 750];

/** Race whose car moves along the road at a constant speed, in m/s. */
function create() {
  const race = new Race(LENGTH, SPLITS);
  let progress = -3;
  const drive = (seconds: number, speed: number, beyondEdge = -3) => {
    for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i += 1) {
      progress += speed * STEP_SECONDS;
      race.step({ progress, beyondEdge }, Math.abs(speed) * STEP_SECONDS);
    }
  };
  const jump = (to: number, beyondEdge = -3) => {
    progress = to;
    race.step({ progress, beyondEdge }, 0);
  };
  return { race, drive, jump };
}

describe('Race', () => {
  it('counts down before the clock starts', () => {
    const { race, drive } = create();
    drive(COUNTDOWN_SECONDS - 0.5, 0);
    expect(race.phase).toBe('countdown');
    expect(race.time).toBe(0);
    drive(1, 0);
    expect(race.phase).toBe('running');
    expect(race.time).toBeCloseTo(0.5, 6);
  });

  it('times splits and finish at the exact crossing, not at the end of the step', () => {
    const { race, drive } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(60, 23.7);
    expect(race.phase).toBe('finished');
    SPLITS.forEach((line, i) => {
      expect(race.splitTimes[i]).toBeCloseTo((line + 3) / 23.7, 6);
    });
    expect(race.time).toBeCloseTo((LENGTH + 3) / 23.7, 6);
    expect(race.clean).toBe(true);
  });

  it('does not punish running wide', () => {
    const { race, drive } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(5, 20);
    drive(3, 20, 4);
    expect(race.offRoad).toBe(true);
    drive(1, 20);
    expect(race.offRoad).toBe(false);
    expect(race.penalties).toEqual([]);
  });

  it('punishes a shortcut with the time saved plus two seconds, and counts the splits', () => {
    const { race, drive, jump } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(10, 20);
    drive(1, 0, 10);
    jump(597);
    expect(race.penalties).toHaveLength(1);
    // 400 m saved, at the average of 20 m/s before leaving the road; the stop lowers it a little.
    expect(race.penaltySeconds).toBeGreaterThan(400 / 20 + 2);
    expect(race.penaltySeconds).toBeLessThan(400 / 17 + 2);
    expect(race.splitTimes).toHaveLength(2);
    expect(race.clean).toBe(false);
  });

  it('does not finish across the pasture', () => {
    const { race, drive } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(20, 40);
    drive(10, 40, 8);
    expect(race.phase).toBe('running');
    drive(0.1, 40);
    expect(race.phase).toBe('finished');
  });

  it('adds five seconds when the car is put back, never ahead of where it left', () => {
    const { race, drive, jump } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(10, 20);
    jump(600, 20);
    expect(race.returnProgress).toBeCloseTo(197, 0);
    race.reposition({ progress: race.returnProgress, beyondEdge: -3 });
    expect(race.penaltySeconds).toBe(5);
    expect(race.offRoad).toBe(false);
  });

  it('stops after the finish', () => {
    const { race, drive } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(60, 30);
    const { time } = race;
    drive(5, 30, 20);
    race.reposition({ progress: 0, beyondEdge: 0 });
    expect(race.time).toBe(time);
  });
});

describe('SessionBest', () => {
  const finish = (speed: number, wideJump = false) => {
    const { race, drive, jump } = create();
    drive(COUNTDOWN_SECONDS, 0);
    drive(5, speed);
    if (wideJump) {
      jump(400, 10);
      jump(401);
    }
    drive(100, speed);
    return race;
  };

  it('keeps only the fastest clean attempt of each stage', () => {
    const best = new SessionBest();
    expect(best.record('a', finish(20))).toBe('first');
    expect(best.record('a', finish(18))).toBe('slower');
    expect(best.record('a', finish(40, true))).toBe('penalised');
    expect(best.record('a', finish(25))).toBe('best');
    expect(best.get('a')?.time).toBeCloseTo((LENGTH + 3) / 25, 6);
    expect(best.get('b')).toBeUndefined();
  });

  it('splits the time into four sectors', () => {
    const sectors = sectorTimes({ time: 100, splitTimes: [20, 50, 80] });
    expect(sectors).toEqual([20, 30, 30, 20]);
  });
});
