import { clamp } from '../core/vec';
import type { TrackPoint } from './track';

export interface PathSample {
  x: number;
  z: number;
  /** Direction of the road, as a unit vector. */
  directionX: number;
  directionZ: number;
  halfWidth: number;
  lift: number;
  /** Tangent of the sideways slope; positive raises the left side. */
  bank: number;
  /** Inverse of the curve radius, in 1/m. Positive turns left. */
  curvature: number;
}

export interface PathLocation {
  /** Distance along the centre line. */
  distance: number;
  /** Signed distance from the centre line; positive is to the left of the forward direction. */
  lateral: number;
  halfWidth: number;
}

/** Desired distance between samples of the centre line, in metres. */
const SPACING = 2;
/** Side of the cells that index the samples, in metres. */
const CELL = 40;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth curve through four values, between the second and the third (Catmull-Rom). */
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Centre line of the road, sampled at equal distances. */
export class Path {
  readonly samples: readonly PathSample[];
  readonly spacing: number;
  readonly length: number;
  readonly #cells = new Map<number, number[]>();

  constructor(points: readonly TrackPoint[]) {
    const dense = densePoints(points);
    const distances = [0];
    dense.forEach((point, i) => {
      const before = dense[i - 1];
      if (before) {
        distances.push(
          (distances[i - 1] ?? 0) + Math.hypot(point.x - before.x, point.z - before.z),
        );
      }
    });
    this.length = distances.at(-1) ?? 0;
    const count = Math.max(2, Math.round(this.length / SPACING));
    this.spacing = this.length / count;

    let next = 1;
    const even = Array.from({ length: count + 1 }, (_, i) => {
      const distance = i * this.spacing;
      while (next < dense.length - 1 && (distances[next] ?? 0) < distance) next += 1;
      const start = distances[next - 1] ?? 0;
      const t = clamp((distance - start) / ((distances[next] ?? 1) - start || 1), 0, 1);
      return mixPoints(dense[next - 1] as TrackPoint, dense[next] as TrackPoint, t);
    });

    const direction = (i: number) => {
      const a = even[Math.max(0, i - 1)] as TrackPoint;
      const b = even[Math.min(count, i + 1)] as TrackPoint;
      const size = Math.hypot(b.x - a.x, b.z - a.z);
      return { x: (b.x - a.x) / size, z: (b.z - a.z) / size };
    };
    this.samples = even.map((point, i) => {
      const here = direction(i);
      const before = direction(Math.max(0, i - 1));
      const after = direction(Math.min(count, i + 1));
      // Left turns go from +Z towards +X.
      const turn = Math.asin(clamp(before.z * after.x - before.x * after.z, -1, 1));
      return {
        x: point.x,
        z: point.z,
        directionX: here.x,
        directionZ: here.z,
        halfWidth: point.width / 2,
        lift: point.lift,
        bank: Math.tan((point.bank * Math.PI) / 180),
        curvature: turn / (2 * this.spacing),
      };
    });
    this.samples.forEach(({ x, z }, i) => {
      const key = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
      const list = this.#cells.get(key);
      if (list) list.push(i);
      else this.#cells.set(key, [i]);
    });
  }

  /** Interpolated sample at a distance along the centre line. */
  at(distance: number): PathSample {
    const position = clamp(distance / this.spacing, 0, this.samples.length - 1);
    const index = Math.min(Math.floor(position), this.samples.length - 2);
    const a = this.samples[index] as PathSample;
    const b = this.samples[index + 1] as PathSample;
    const t = position - index;
    return {
      x: mix(a.x, b.x, t),
      z: mix(a.z, b.z, t),
      directionX: mix(a.directionX, b.directionX, t),
      directionZ: mix(a.directionZ, b.directionZ, t),
      halfWidth: mix(a.halfWidth, b.halfWidth, t),
      lift: mix(a.lift, b.lift, t),
      bank: mix(a.bank, b.bank, t),
      curvature: mix(a.curvature, b.curvature, t),
    };
  }

  /** Closest place of the centre line. */
  locate(x: number, z: number): PathLocation {
    let best = -1;
    let bestSquare = Number.POSITIVE_INFINITY;
    const consider = (index: number) => {
      const sample = this.samples[index] as PathSample;
      const square = (sample.x - x) ** 2 + (sample.z - z) ** 2;
      if (square < bestSquare) {
        best = index;
        bestSquare = square;
      }
    };
    const column = Math.floor(x / CELL);
    const row = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        this.#cells.get(cellKey(column + i, row + j))?.forEach(consider);
      }
    }
    // The neighbouring cells only guarantee the answer up to one cell away.
    if (bestSquare > CELL ** 2) for (let i = 0; i < this.samples.length; i += 1) consider(i);

    const sample = this.samples[best] as PathSample;
    const dx = x - sample.x;
    const dz = z - sample.z;
    const along = dx * sample.directionX + dz * sample.directionZ;
    const lateral = dx * sample.directionZ - dz * sample.directionX;
    return {
      distance: clamp(best * this.spacing + along, 0, this.length),
      // Beyond the ends there is no road beside the car, so the full distance counts.
      lateral:
        (best === 0 && along < 0) || (best === this.samples.length - 1 && along > 0)
          ? Math.sign(lateral || 1) * Math.hypot(along, lateral)
          : lateral,
      halfWidth: sample.halfWidth,
    };
  }
}

const cellKey = (column: number, row: number) => column * 65536 + row;

function mixPoints(a: TrackPoint, b: TrackPoint, t: number): TrackPoint {
  return {
    x: mix(a.x, b.x, t),
    z: mix(a.z, b.z, t),
    width: mix(a.width, b.width, t),
    lift: mix(a.lift, b.lift, t),
    bank: mix(a.bank, b.bank, t),
  };
}

function densePoints(points: readonly TrackPoint[]): TrackPoint[] {
  const PARTS = 64;
  const at = (i: number) => points[clamp(i, 0, points.length - 1)] as TrackPoint;
  const result: TrackPoint[] = [at(0)];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const curve = (key: keyof TrackPoint, t: number) => spline(a[key], b[key], c[key], d[key], t);
    for (let part = 1; part <= PARTS; part += 1) {
      const t = part / PARTS;
      result.push({
        x: curve('x', t),
        z: curve('z', t),
        width: curve('width', t),
        lift: curve('lift', t),
        bank: curve('bank', t),
      });
    }
  }
  return result;
}
