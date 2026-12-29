import type { Stage } from './stage';
import type { PaceNote } from './track';

/** Largest radius of each grade, from 1 to 6, in metres. Wider curves need no note. */
const GRADE_RADIUS = [15, 25, 40, 65, 100, 180];
const STEP = 2;
/** Shorter changes of direction than this are not worth a warning, in radians. */
const MIN_ANGLE = (10 * Math.PI) / 180;
/** A curve that already began goes on while its radius is smaller than this, in metres. */
const EXIT_RADIUS = 400;
/** Gentler parts shorter than this do not end a curve that goes on to the same side, in metres. */
const PAUSE = 40;
/** A curve tightens when its last third is this many times tighter than its first. */
const TIGHTENING = 1.5;
/** Speed at which crests are judged, in m/s, and distance over which they are measured, in m. */
const JUMP_SPEED = 28;
const CREST_REACH = 6;
const GRAVITY = 9.81;
/** A crest this close to the beginning of a curve belongs to the same note, in metres. */
const SAME_NOTE = 25;

/** Grade of a curve from its smallest radius. */
export function gradeOf(radius: number): number {
  const index = GRADE_RADIUS.findIndex((limit) => radius <= limit);
  return index < 0 ? GRADE_RADIUS.length : index + 1;
}

/** First version of the notes of a stage, from the geometry of the road. A person reviews it. */
export function draftNotes(stage: Stage): PaceNote[] {
  const notes = curves(stage);
  for (const at of jumps(stage)) {
    const curve = notes.find((note) => Math.abs(note.at - at) <= SAME_NOTE);
    if (curve) curve.details.push('jump');
    else notes.push({ at, turn: 'none', grade: 6, details: ['jump'] });
  }
  return notes.sort((a, b) => a.at - b.at);
}

function curves(stage: Stage): PaceNote[] {
  const notes: PaceNote[] = [];
  const limit = 1 / (GRADE_RADIUS.at(-1) ?? 1);
  let start = 0;
  let values: number[] = [];
  let pause = 0;
  const finish = () => {
    values.length -= pause;
    pause = 0;
    const sharpest = (part: number[]) => Math.max(...part.map(Math.abs));
    const angle = Math.abs(values.reduce((sum, value) => sum + value * STEP, 0));
    if (angle >= MIN_ANGLE) {
      const third = Math.max(1, Math.floor(values.length / 3));
      const tightens =
        sharpest(values.slice(-third)) > TIGHTENING * sharpest(values.slice(0, third));
      notes.push({
        at: start,
        turn: (values[0] ?? 0) > 0 ? 'left' : 'right',
        grade: gradeOf(1 / sharpest(values)),
        details: tightens ? ['tightens'] : [],
      });
    }
    values = [];
  };
  for (let progress = 0; progress <= stage.length; progress += STEP) {
    const { curvature } = stage.at(progress);
    const curved = Math.abs(curvature) > limit;
    const turnsBack = curved && curvature * (values[0] ?? 0) < 0;
    if (values.length > 0 && (turnsBack || pause * STEP > PAUSE)) finish();
    if (curved || curvature * Math.sign(values[0] ?? 0) > 1 / EXIT_RADIUS) {
      if (values.length === 0) start = progress;
      pause = 0;
    } else if (values.length > 0) pause += 1;
    if (values.length > 0 || curved) values.push(curvature);
  }
  if (values.length > 0) finish();
  return notes;
}

/** Crests where a car at speed would leave the ground. */
function jumps(stage: Stage): number[] {
  const height = (progress: number) => {
    const { x, z } = stage.at(progress);
    return stage.course.terrain.heightAt(x, z);
  };
  const found: number[] = [];
  for (let progress = 0; progress <= stage.length; progress += STEP) {
    const bend =
      (2 * height(progress) - height(progress - CREST_REACH) - height(progress + CREST_REACH)) /
      CREST_REACH ** 2;
    const last = found.at(-1) ?? Number.NEGATIVE_INFINITY;
    if (bend * JUMP_SPEED ** 2 > GRAVITY && progress - last > SAME_NOTE) found.push(progress);
  }
  return found;
}
