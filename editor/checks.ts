import type { Course } from '../src/track/stage';

/** Limits outside which a stage deserves a second look. They warn, but do not forbid. */
const MIN_RADIUS = 12;
const MAX_SLOPE = 0.18;
const SLOPE_REACH = 10;
/** The ground between two parts of the road closer than this cannot follow both. */
const MIN_SEPARATION = 70;
/** Parts closer than this along the road are the same curve. */
const SAME_PART = 180;
const MIN_BUILDING_GAP = 3;

export interface CourseSummary {
  /** Between the lines. */
  length: number;
  minRadius: number;
  maxSlope: number;
}

export type Finding =
  | { kind: 'tight' | 'steep' | 'close'; at: number; value: number }
  | { kind: 'building'; at: number; value: number }
  | { kind: 'notesOutside' | 'notesOrder' | 'notesMissing'; direction: 'forward' | 'reverse' };

/** Measures a course and lists what could spoil it. `at` is the distance along the centre line. */
export function checkCourse({ path, terrain, track }: Course): {
  summary: CourseSummary;
  findings: Finding[];
} {
  const { samples, spacing } = path;
  const heights = samples.map(({ x, z }) => terrain.heightAt(x, z));
  const reach = Math.round(SLOPE_REACH / spacing);
  const tight = { at: 0, value: Number.POSITIVE_INFINITY };
  const steep = { at: 0, value: 0 };
  const close = { at: 0, value: Number.POSITIVE_INFINITY };
  const stride = Math.max(1, Math.round(6 / spacing));

  samples.forEach((sample, i) => {
    const at = i * spacing;
    const radius = 1 / Math.max(Math.abs(sample.curvature), 1e-6);
    if (radius < tight.value) Object.assign(tight, { at, value: radius });
    if (i >= reach) {
      const slope = Math.abs((heights[i] ?? 0) - (heights[i - reach] ?? 0)) / (reach * spacing);
      if (slope > steep.value) Object.assign(steep, { at, value: slope });
    }
    if (i % stride !== 0) return;
    for (let j = i + Math.round(SAME_PART / spacing); j < samples.length; j += stride) {
      const other = samples[j];
      if (!other) continue;
      const distance = Math.hypot(sample.x - other.x, sample.z - other.z);
      if (distance < close.value) Object.assign(close, { at, value: distance });
    }
  });

  const findings: Finding[] = [];
  if (tight.value < MIN_RADIUS) findings.push({ kind: 'tight', ...tight });
  if (steep.value > MAX_SLOPE) findings.push({ kind: 'steep', ...steep });
  if (close.value < MIN_SEPARATION) findings.push({ kind: 'close', ...close });
  track.buildings.forEach((building, index) => {
    const { lateral, halfWidth, distance } = path.locate(building.x, building.z);
    const size = Math.hypot(building.width, building.length) / 2;
    const gap = Math.abs(lateral) - halfWidth - size;
    if (gap < MIN_BUILDING_GAP) findings.push({ kind: 'building', at: distance, value: index + 1 });
  });

  const length = path.length - 2 * track.runOff;
  for (const direction of ['forward', 'reverse'] as const) {
    const notes = track.notes[direction];
    if (notes.length === 0) findings.push({ kind: 'notesMissing', direction });
    if (notes.some(({ at }) => at < 0 || at > length)) {
      findings.push({ kind: 'notesOutside', direction });
    }
    if (notes.some(({ at }, i) => at < (notes[i - 1]?.at ?? at))) {
      findings.push({ kind: 'notesOrder', direction });
    }
  }
  return { summary: { length, minRadius: tight.value, maxSlope: steep.value }, findings };
}
