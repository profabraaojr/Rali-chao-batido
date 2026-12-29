import { describe, expect, it } from 'vitest';
import olaria from '../../content/tracks/olaria.json';
import { checkCourse } from '../../editor/checks';
import { TrackDocument } from '../../editor/document';
import { insertPoint, newTrack } from '../../editor/geometry';
import { removeSelected } from '../../editor/panel';
import { driveStage } from '../../editor/test-driver';
import { Path } from '../../src/track/path';
import { buildCourse, Stage } from '../../src/track/stage';
import { parseTrack, type Track } from '../../src/track/track';
import { course, createRun } from '../support/course';

const kinds = (track: Track) =>
  checkCourse(buildCourse(parseTrack(track))).findings.map(({ kind }) => kind);

describe('checkCourse', () => {
  it('approves Olaria', () => {
    const { summary, findings } = checkCourse(course);
    expect(findings).toEqual([]);
    expect(summary.length).toBeCloseTo(3231, 0);
  });

  it('finds a steep crest, a building on the road and wrong notes', () => {
    const track = parseTrack(olaria);
    const point = track.points[10];
    if (point) point.lift = 10;
    const { x, z } = course.path.at(1000);
    track.buildings.push({ x, z, heading: 0, width: 5, length: 5, height: 3 });
    track.notes.forward = [];
    track.notes.reverse = [
      { at: 9000, turn: 'left', grade: 3, details: [] },
      { at: 10, turn: 'left', grade: 3, details: [] },
    ];
    expect(kinds(track)).toEqual([
      'steep',
      'building',
      'notesMissing',
      'notesOutside',
      'notesOrder',
    ]);
  });

  it('finds tight curves and parts of the road that are too close', () => {
    const track = newTrack('Test');
    track.points = [
      [0, 0],
      [0, 150],
      [0, 300],
      [12, 306],
      [20, 295],
      [22, 150],
      [22, 0],
    ].map(([x = 0, z = 0]) => ({ x, z, width: 6, lift: 0, bank: 0 }));
    track.splits = { forward: [50, 100, 150], reverse: [50, 100, 150] };
    expect(kinds(track)).toEqual(expect.arrayContaining(['tight', 'close']));
  });
});

describe('TrackDocument', () => {
  it('undoes a drag as one change, and redoes it', () => {
    const model = new TrackDocument(newTrack('Test'));
    const x = () => model.track.points[1]?.x;
    for (const [i, value] of [1, 2, 3].entries()) {
      model.edit((track) => Object.assign(track.points[1] ?? {}, { x: value }), i > 0);
    }
    expect(x()).toBe(3);
    model.undo();
    expect(x()).toBe(0);
    expect(model.canUndo).toBe(false);
    model.redo();
    expect(x()).toBe(3);
    model.undo();
    model.edit((track) => Object.assign(track, { name: 'Other' }));
    expect(model.canRedo).toBe(false);
  });

  it('removes the selected item, but keeps the four points that a road needs', () => {
    const model = new TrackDocument(newTrack('Test'));
    for (let i = 0; i < 10; i += 1) {
      model.select({ kind: 'point', index: 0 });
      removeSelected(model);
    }
    expect(model.track.points).toHaveLength(4);
  });
});

describe('insertPoint', () => {
  it.each([
    ['between two points', 30, 500, 3],
    ['before the first', 0, -100, 0],
    ['after the last', 0, 1400, 7],
  ])('adds a point %s', (_, x, z, index) => {
    const track = newTrack('Test');
    expect(insertPoint(track, new Path(track.points), x, z)).toBe(index);
    expect(track.points[index]).toMatchObject({ x, z, width: 6.6 });
  });
});

it('creates a new track that can be built in both directions', () => {
  const built = buildCourse(parseTrack(newTrack('Test')));
  expect(new Stage(built, 'forward').length).toBeCloseTo(1040, 0);
  expect(new Stage(built, 'reverse').splits).toHaveLength(3);
});

it('stops the test driver when the track changes', async () => {
  const run = await createRun();
  expect(await driveStage(run, () => false)).toBeNull();
  run.dispose();
});

it('refuses tracks that would freeze the page or have unknown notes', () => {
  const track = newTrack('Test');
  Object.assign(track.points[3] ?? {}, { x: 99_999 });
  track.vegetation.trees = 5000;
  track.notes.forward = [{ at: 1, turn: 'left', grade: 9, details: [] }];
  expect(() => parseTrack(track)).toThrow(/along x[\s\S]*trees[\s\S]*notes\.forward\[0\]/);
});
