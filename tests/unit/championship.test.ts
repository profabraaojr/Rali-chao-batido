import { describe, expect, it, vi } from 'vitest';
import { checkCourse } from '../../editor/checks';
import { CARS } from '../../src/app/car-catalog';
import { TRACKS } from '../../src/app/tracks';
import {
  gridSlot,
  isOver,
  parseChampionship,
  ROUNDS,
  score,
  skillOf,
  standings,
  startChampionship,
} from '../../src/game/championship';
import { autopilot } from '../../src/game/driver';
import { createProfile, parseProfile } from '../../src/game/profile';
import { StageRun } from '../../src/game/stage-run';
import { buildCourse, Stage } from '../../src/track/stage';

vi.setConfig({ testTimeout: 240_000 });

describe('tracks of the regions', () => {
  it.each(TRACKS)('$id has no tight, steep or crossing part', ({ track }) => {
    const course = buildCourse(track);
    expect(checkCourse(course).findings).toEqual([]);
    const sharp = Math.max(...course.path.samples.map((s) => Math.abs(s.curvature)));
    // Open curves: at least 70 m of radius.
    expect(sharp).toBeLessThan(1 / 70);
    expect(track.name).toBeTruthy();
  });

  it('are the ones of the rounds', () => {
    for (const { track } of ROUNDS) expect(TRACKS.map(({ id }) => id)).toContain(track);
  });
});

describe('rules', () => {
  it('start the player at the back, and the leader of the table behind the others', () => {
    let championship = startChampionship('tiziu', 'medium', 6);
    expect(gridSlot(championship)).toBe(5);
    championship = score(championship, [100, 110, 120, 130, 140, 150]);
    expect(championship.points).toEqual([10, 7, 5, 3, 2, 1]);
    expect(gridSlot(championship)).toBe(5);
    championship = score(championship, [200, 100, 120, 130, 140, 150]);
    expect(standings(championship)[0]).toBe(1);
    expect(standings(championship).indexOf(0)).toBe(2);
    expect(gridSlot(championship)).toBe(3);
    expect(isOver(championship)).toBe(false);
    for (let i = 2; i < ROUNDS.length; i += 1) {
      championship = score(championship, [1, 2, 3, 4, 5, 6]);
    }
    expect(isOver(championship)).toBe(true);
  });

  it('are kept in the profile only when they make sense', () => {
    const championship = startChampionship('xt-01', 'hard', 4);
    const profile = { ...createProfile(), championship };
    expect(parseProfile(structuredClone(profile)).championship).toEqual(championship);
    for (const wrong of [{ points: [1, 2] }, { difficulty: 'impossible' }, { round: -1 }]) {
      expect(parseChampionship({ ...championship, ...wrong })).toBeUndefined();
    }
  });

  it('make the hard rivals faster than the easy ones', () => {
    expect(skillOf('hard', 4).topSpeed).toBeGreaterThan(skillOf('easy', 0).topSpeed);
    expect(skillOf('medium', 0).cornering).toBeGreaterThan(skillOf('medium', 4).cornering);
  });
});

/** The player drives like a rival of the middle of the field. */
async function race(entry: (typeof TRACKS)[number], car: (typeof CARS)[number], rivals: number) {
  const stage = new Stage(buildCourse(entry.track), 'forward');
  const run = await StageRun.create(
    stage,
    structuredClone(car.spec),
    Array.from({ length: rivals }, (_, i) => ({
      spec: structuredClone(car.spec),
      skill: skillOf('medium', i),
    })),
  );
  const grid = [run.vehicle, ...run.rivals.map((r) => r.vehicle)].map((v) => v.body.translation());
  const finished = () =>
    run.race.phase === 'finished' && run.rivals.every((r) => r.race.phase === 'finished');
  const positions = new Set<number>();
  for (let i = 0; i < 120 * 320 && !finished(); i += 1) {
    run.step(autopilot(run, skillOf('medium', 2)));
    if (i % 600 === 0) positions.add(run.position);
  }
  const result = {
    finished: finished(),
    player: run.race.time,
    rivals: run.rivals.map((r) => r.race.time),
    putBack: run.rivals.reduce((sum, r) => sum + r.race.penalties.length, 0),
    positions,
    grid,
  };
  run.dispose();
  return result;
}

describe('a race against the computer', () => {
  it.each(TRACKS)(
    'is finished by the six cars on $id, without cars on top of each other',
    async (entry) => {
      const result = await race(entry, CARS[0], 5);
      for (const [i, a] of result.grid.entries()) {
        for (const b of result.grid.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3);
        }
      }
      expect(result.finished).toBe(true);
      // Being put back on the road is the exception.
      expect(result.putBack).toBeLessThanOrEqual(4);
      // The player starts last.
      expect(result.positions.has(6)).toBe(true);
    },
  );

  it.each(CARS)('works with the $id', async (car) => {
    const result = await race(TRACKS[1] as (typeof TRACKS)[number], car, 3);
    expect(result.finished).toBe(true);
    expect(result.putBack).toBeLessThanOrEqual(3);
  });
});
