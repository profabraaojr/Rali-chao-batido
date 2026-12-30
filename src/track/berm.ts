import { ramp } from '../core/vec';
import type { Path } from './path';

/** Curves wider than the first radius have no berm; tighter than the second, the full one. In m. */
const FIRST_RADIUS = 220;
const FULL_RADIUS = 100;
/** Half length of the average that makes each berm grow and end gradually, in metres. */
const SMOOTHING = 22;

/** Height of the crest above the road edge, and how far from the edge it is and ends. In m. */
export const CREST = 1.1;
const CREST_AT = 4.5;
const END_AT = 10;
/** Slope across the road in the curve, which raises its outer side: four and a half degrees. */
export const CROSS_SLOPE = 0.08;
/** Earth beside the outer edge that still counts as road, at full strength. */
export const SHOULDER = 2.4;

/**
 * Where the sharp curves are. One value for each sample of the road, from -1 to 1: the size is the
 * strength of the berm and the sign tells its side, positive for the left of the forward direction.
 */
export function findBerms(path: Path): (distance: number) => number {
  const raw = path.samples.map(({ curvature }) => {
    const strength = ramp(Math.abs(curvature), 1 / FIRST_RADIUS, 1 / FULL_RADIUS);
    // The outer side of a left turn is the right one.
    return -Math.sign(curvature) * strength;
  });
  const reach = Math.round(SMOOTHING / path.spacing);
  const average = (values: number[]) =>
    values.map((_, i) => {
      const part = values.slice(Math.max(0, i - reach), i + reach + 1);
      return part.reduce((sum, value) => sum + value, 0) / part.length;
    });
  // The average lowers the short curves, so the strength is raised again, up to the limit.
  const smooth = average(raw).map((value) => Math.max(-1, Math.min(1, value * 1.4)));
  return (distance) => {
    const position = Math.min(smooth.length - 1.001, Math.max(0, distance / path.spacing));
    const index = Math.floor(position);
    const a = smooth[index] ?? 0;
    return a + ((smooth[index + 1] ?? a) - a) * (position - index);
  };
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** Height of the earth of a berm of full strength at a distance beyond the road edge. */
export function crestShape(beyond: number): number {
  if (beyond <= 0 || beyond >= END_AT) return 0;
  return beyond < CREST_AT
    ? CREST * smoothstep(beyond / CREST_AT)
    : CREST * smoothstep((END_AT - beyond) / (END_AT - CREST_AT));
}
