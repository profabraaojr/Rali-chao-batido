import { describe, expect, it } from 'vitest';
import { newTrack } from '../../editor/geometry';
import { draftNotes, gradeOf } from '../../src/track/notes';
import { buildCourse, Stage } from '../../src/track/stage';
import { parseTrack, type Track, type TrackPoint } from '../../src/track/track';
import { course } from '../support/course';

const point = (x: number, z: number, lift = 0): TrackPoint => ({ x, z, width: 6, lift, bank: 0 });

/** Flat track, 200 m straight before and after a turn of 90 degrees to the left. */
function withCurve(radius: number): Track {
  const arc = Array.from({ length: 7 }, (_, i) => {
    const angle = (i / 6) * (Math.PI / 2);
    return point(radius - radius * Math.cos(angle), 200 + radius * Math.sin(angle));
  });
  const track = newTrack('Test');
  track.points = [
    ...[0, 50, 100, 150, 180].map((z) => point(0, z)),
    ...arc,
    ...[20, 50, 100, 150, 200].map((x) => point(radius + x, 200 + radius)),
  ];
  track.terrain.hillHeight = 0;
  track.vegetation = { seed: 1, trees: 0, bushes: 0 };
  track.splits = { forward: [20, 40, 60], reverse: [20, 40, 60] };
  return track;
}
const notes = (track: Track, direction: 'forward' | 'reverse') =>
  draftNotes(new Stage(buildCourse(parseTrack(track)), direction));

describe('draftNotes', () => {
  it('grades from 1, very tight, to 6, almost straight', () => {
    expect([10, 20, 35, 60, 90, 150, 500].map(gradeOf)).toEqual([1, 2, 3, 4, 5, 6, 6]);
  });

  it.each([
    [20, 2],
    [55, 4],
    [90, 5],
  ])('describes one curve of %i m with one note, mirrored in the other direction', (r, grade) => {
    const track = withCurve(r);
    const [forward, ...others] = notes(track, 'forward');
    expect(others).toEqual([]);
    expect(forward).toMatchObject({ turn: 'left', grade });
    expect(Math.abs((forward?.at ?? 0) - (200 - track.runOff))).toBeLessThan(25);
    const reverse = notes(track, 'reverse');
    expect(reverse).toHaveLength(1);
    expect(reverse[0]).toMatchObject({ turn: 'right', grade });
  });

  it('says nothing about a straight, and warns of a sharp crest', () => {
    const track = newTrack('Test');
    track.terrain.hillHeight = 0;
    track.points = Array.from({ length: 61 }, (_, i) => point(0, i * 20));
    expect(notes(track, 'forward')).toEqual([]);
    const crest = track.points[20];
    if (crest) crest.lift = 1.5;
    expect(notes(track, 'forward')).toEqual([
      { at: expect.closeTo(400 - track.runOff, -1), turn: 'none', grade: 6, details: ['jump'] },
    ]);
  });
});

it.each(['forward', 'reverse'] as const)('has Olaria notes that match its curves: %s', (d) => {
  const stage = new Stage(course, d);
  const written = course.track.notes[d];
  expect(written.length).toBeGreaterThan(5);
  for (const { at, turn } of written) {
    expect(Math.sign(stage.at(at + 10).curvature)).toBe(turn === 'left' ? 1 : -1);
  }
  expect(written).toEqual(draftNotes(stage));
});
