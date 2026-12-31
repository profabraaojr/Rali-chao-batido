import { smoothNoise } from '../core/random';
import { clamp, ramp } from '../core/vec';
import type { SurfaceName } from '../terrain/surfaces';
import { CROSS_SLOPE, crestShape, findBerms, SHOULDER } from './berm';
import type { Path, PathSample } from './path';
import type { Track } from './track';
import { BANK, BED, DECK_MARGIN, riverShare, riversOf, WATER } from './water';

/** Side of the terrain cells, in metres. */
export const CELL_SIZE = 2;
/** Terrain beyond the outermost points of the road. */
const MARGIN = 110;
/** Distance from the road edge at which the terrain is natural again. */
const BLEND_END = 32;
const DITCH_DEPTH = 0.4;
/** Half length of the average that smooths the road over the hills, in metres. */
const SMOOTHING = 36;
/**
 * Shift of the grid. Rapier can miss the ground when a ray falls exactly on a line between cells,
 * so the lines are kept away from round coordinates.
 */
const GRID_SHIFT = 0.1379;
/** Value of `edge` for places too far from the road to matter. */
const FAR = 1000;

/** Grid of heights around a track. Values are stored row by row: index = row * columns + column. */
export interface Terrain {
  originX: number;
  originZ: number;
  cellSize: number;
  columns: number;
  rows: number;
  heights: Float32Array;
  /** Distance from the road edge; negative on the road. */
  edge: Float32Array;
  /** Signed distance from the centre line. Only meaningful close to the road. */
  lateral: Float32Array;
  /** Distance along the centre line of the closest place of the road. */
  distance: Float32Array;
  /** Height of the hills, without the road. Also valid outside the grid. */
  naturalHeight: (x: number, z: number) => number;
  heightAt: (x: number, z: number) => number;
  /** Strength and side of the berm at a distance along the road. See berm.ts. */
  berm: (distance: number) => number;
  /** Height of the water of each river and then of each pond. */
  waterLevels: number[];
}

/** Builds the terrain: gentle hills, with the road cut into them, a shoulder and ditches. */
export function buildTerrain(track: Track, path: Path): Terrain {
  const { seed, hillHeight, hillSize } = track.terrain;
  const naturalHeight = (x: number, z: number) =>
    hillHeight *
    (0.75 * smoothNoise(x / hillSize, z / hillSize, seed) +
      0.2 * smoothNoise((x / hillSize) * 2.7, (z / hillSize) * 2.7, seed + 1) +
      0.05 * smoothNoise((x / hillSize) * 9, (z / hillSize) * 9, seed + 2));

  const xs = path.samples.map((s) => s.x);
  const zs = path.samples.map((s) => s.z);
  const originX = Math.floor(Math.min(...xs) - MARGIN) + GRID_SHIFT;
  const originZ = Math.floor(Math.min(...zs) - MARGIN) + GRID_SHIFT;
  const columns = Math.ceil((Math.max(...xs) + MARGIN - originX) / CELL_SIZE) + 1;
  const rows = Math.ceil((Math.max(...zs) + MARGIN - originZ) / CELL_SIZE) + 1;
  const size = columns * rows;

  const heights = new Float32Array(size);
  const edge = new Float32Array(size).fill(FAR);
  const lateral = new Float32Array(size);
  const distance = new Float32Array(size);
  const nearest = new Float32Array(size).fill(Number.POSITIVE_INFINITY);

  // Each sample of the road claims the grid points for which it is the closest.
  path.samples.forEach((sample, index) => {
    const reach = sample.halfWidth + BLEND_END + CELL_SIZE;
    const [c0, c1] = gridRange(sample.x, reach, originX, columns);
    const [r0, r1] = gridRange(sample.z, reach, originZ, rows);
    for (let row = r0; row <= r1; row += 1) {
      for (let column = c0; column <= c1; column += 1) {
        const dx = originX + column * CELL_SIZE - sample.x;
        const dz = originZ + row * CELL_SIZE - sample.z;
        const square = dx * dx + dz * dz;
        const i = row * columns + column;
        if (square >= (nearest[i] ?? 0)) continue;
        nearest[i] = square;
        const along = dx * sample.directionX + dz * sample.directionZ;
        const side = dx * sample.directionZ - dz * sample.directionX;
        lateral[i] = side;
        distance[i] = index * path.spacing + along;
        const beyondEnd =
          (index === 0 && along < 0) || (index === path.samples.length - 1 && along > 0);
        edge[i] = (beyondEnd ? Math.sqrt(square) : Math.abs(side)) - sample.halfWidth;
      }
    }
  });

  const road = roadHeights(path, naturalHeight);
  const berm = findBerms(path);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const i = row * columns + column;
      const natural = naturalHeight(originX + column * CELL_SIZE, originZ + row * CELL_SIZE);
      const beyond = edge[i] ?? FAR;
      if (beyond >= BLEND_END) {
        heights[i] = natural;
        continue;
      }
      const along = distance[i] ?? 0;
      const { bank, halfWidth } = path.at(along);
      const side = lateral[i] ?? 0;
      const slope = bank * clamp(side, -halfWidth - 2, halfWidth + 2);
      // In a sharp curve the outer side rises, and the ditch there gives way to the berm.
      const strength = berm(along);
      const outer = Math.sign(strength);
      const onOuter = side * outer > 0;
      const size = Math.abs(strength);
      const tilt = size * CROSS_SLOPE * clamp(side * outer, -halfWidth, halfWidth);
      const crest = onOuter ? size * crestShape(beyond) : 0;
      const ditch =
        beyond > 1 && beyond < 6
          ? DITCH_DEPTH * Math.sin(((beyond - 1) / 5) * Math.PI) * (onOuter ? 1 - size : 1)
          : 0;
      // The shoulder of the berm is painted as road.
      if (onOuter) edge[i] = beyond - size * SHOULDER;
      const t = ramp(beyond, 3, BLEND_END);
      const share = t * t * (3 - 2 * t);
      heights[i] = (road(along) + slope + tilt + crest - ditch) * (1 - share) + natural * share;
    }
  }

  // Water is dug out of everything except the strip of the road.
  const rivers = riversOf(track, path).map((river, i) => ({
    ...river,
    road: road(track.bridges?.[i]?.at ?? 0),
  }));
  const ponds = (track.ponds ?? []).map((pond) => ({
    ...pond,
    level: naturalHeight(pond.x, pond.z),
  }));
  if (rivers.length + ponds.length > 0) {
    for (let i = 0; i < size; i += 1) {
      if ((edge[i] ?? FAR) <= DECK_MARGIN) continue;
      const x = originX + (i % columns) * CELL_SIZE;
      const z = originZ + Math.floor(i / columns) * CELL_SIZE;
      const dig = (share: number, bed: number) => {
        const height = heights[i] ?? 0;
        if (share > 0 && bed < height) heights[i] = height + (bed - height) * share;
      };
      for (const river of rivers) dig(riverShare(river, x, z), river.road - BED);
      for (const pond of ponds) {
        const t = clamp((pond.radius + BANK - Math.hypot(x - pond.x, z - pond.z)) / BANK, 0, 1);
        dig(t * t * (3 - 2 * t), pond.level - BED);
      }
    }
  }

  const heightAt = (x: number, z: number): number => {
    const u = (x - originX) / CELL_SIZE;
    const v = (z - originZ) / CELL_SIZE;
    if (u < 0 || v < 0 || u > columns - 1 || v > rows - 1) return naturalHeight(x, z);
    const column = Math.min(Math.floor(u), columns - 2);
    const row = Math.min(Math.floor(v), rows - 2);
    const fu = u - column;
    const fv = v - row;
    const at = (c: number, r: number) => heights[(row + r) * columns + column + c] ?? 0;
    // The same two triangles that the collision and the image use.
    return fu + fv <= 1
      ? at(0, 0) + (at(1, 0) - at(0, 0)) * fu + (at(0, 1) - at(0, 0)) * fv
      : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - fu) + (at(1, 0) - at(1, 1)) * (1 - fv);
  };

  return {
    originX,
    originZ,
    cellSize: CELL_SIZE,
    columns,
    rows,
    heights,
    edge,
    lateral,
    distance,
    naturalHeight,
    heightAt,
    berm,
    waterLevels: [
      ...rivers.map((river) => river.road - WATER),
      ...ponds.map((pond) => pond.level - WATER),
    ],
  };
}

/** First and last grid index within reach of a position. */
function gridRange(center: number, reach: number, origin: number, count: number): [number, number] {
  return [
    Math.max(0, Math.ceil((center - reach - origin) / CELL_SIZE)),
    Math.min(count - 1, Math.floor((center + reach - origin) / CELL_SIZE)),
  ];
}

/** Height along the road: the hills, averaged twice so that slopes change gently, plus the lift. */
function roadHeights(path: Path, natural: (x: number, z: number) => number) {
  const reach = Math.round(SMOOTHING / path.spacing);
  const average = (values: number[]) =>
    values.map((_, i) => {
      const part = values.slice(Math.max(0, i - reach), i + reach + 1);
      return part.reduce((sum, value) => sum + value, 0) / part.length;
    });
  const smooth = average(average(path.samples.map((s) => natural(s.x, s.z))));
  const heights = smooth.map((height, i) => height + (path.samples[i] as PathSample).lift);
  return (distance: number): number => {
    const position = clamp(distance / path.spacing, 0, heights.length - 1);
    const index = Math.min(Math.floor(position), heights.length - 2);
    const a = heights[index] ?? 0;
    return a + ((heights[index + 1] ?? a) - a) * (position - index);
  };
}

/** Surface of the road at a distance along the centre line. */
export function roadSurface(track: Track, distance: number): SurfaceName {
  const section = track.sections.find(({ from, to }) => distance >= from && distance < to);
  return section?.surface ?? track.surface;
}
