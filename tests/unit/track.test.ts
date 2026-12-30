import { describe, expect, it } from 'vitest';
import olaria from '../../content/tracks/olaria.json';
import { createTerrainWorld, groundHeight } from '../../src/physics/world';
import { Path } from '../../src/track/path';
import { Stage } from '../../src/track/stage';
import { roadSurface } from '../../src/track/terrain';
import { parseTrack, type TrackPoint } from '../../src/track/track';
import { course } from '../support/course';

const point = (x: number, z: number): TrackPoint => ({ x, z, width: 6, lift: 0, bank: 0 });

describe('parseTrack', () => {
  it('reports every problem at once', () => {
    const broken = structuredClone(olaria) as Record<string, unknown> & typeof olaria;
    broken.runOff = -1;
    broken.surface = 'cheese';
    broken.splits.forward = [800, 700, 2400];
    expect(() => parseTrack(broken)).toThrow(/runOff/);
    broken.runOff = 80;
    expect(() => parseTrack(broken)).toThrow(/cheese[\s\S]*splits\.forward/);
  });

  it('names the item of a list that is wrong', () => {
    const broken = structuredClone(olaria);
    (broken.points[2] as { x: unknown }).x = 'far';
    expect(() => parseTrack(broken)).toThrow('points[2].x: expected a number');
  });
});

it('changes the surface of the road only inside a section', () => {
  const track = parseTrack(olaria);
  track.sections = [{ from: 100, to: 200, surface: 'gravel' }];
  expect([99, 100, 199, 200].map((distance) => roadSurface(track, distance))).toEqual([
    'packedDirt',
    'gravel',
    'gravel',
    'packedDirt',
  ]);
});

describe('Path', () => {
  const straight = new Path([point(0, 0), point(0, 100), point(0, 200), point(0, 300)]);

  it('measures length and position', () => {
    expect(straight.length).toBeCloseTo(300, 6);
    const place = straight.locate(2, 125);
    expect(place.distance).toBeCloseTo(125, 6);
    // Left of +Z is +X.
    expect(place.lateral).toBeCloseTo(2, 6);
  });

  it('is off the road beyond its ends', () => {
    expect(Math.abs(straight.locate(0, 340).lateral)).toBeCloseTo(40, 6);
  });

  it('knows the radius and side of a curve', () => {
    const circle = Array.from({ length: 13 }, (_, i) => {
      const angle = (i / 12) * Math.PI;
      // Starts facing +Z and turns left, towards +X.
      return point(80 - 80 * Math.cos(angle), 80 * Math.sin(angle));
    });
    expect(1 / new Path(circle).at(120).curvature).toBeCloseTo(80, -1);
  });
});

describe('Olaria', () => {
  const { path, terrain, scenery } = course;

  it('has about 3.1 km between the lines', () => {
    expect(Math.abs(new Stage(course, 'forward').length - 3070)).toBeLessThan(60);
  });

  it('keeps gentle slopes, open curves and distant parts apart', () => {
    const heights = path.samples.map(({ x, z }) => terrain.heightAt(x, z));
    path.samples.forEach((sample, i) => {
      expect(Math.abs(sample.curvature)).toBeLessThan(1 / 35);
      if (i >= 5) {
        const climb = Math.abs((heights[i] ?? 0) - (heights[i - 5] ?? 0));
        expect(climb / (5 * path.spacing)).toBeLessThan(0.13);
      }
      for (let j = i + 80; j < path.samples.length; j += 5) {
        const other = path.samples[j];
        if (other) expect(Math.hypot(sample.x - other.x, sample.z - other.z)).toBeGreaterThan(80);
      }
    });
  });

  it('collides with the same ground that is drawn', async () => {
    const world = await createTerrainWorld(terrain, [], []);
    for (let i = 0; i < 3000; i += 1) {
      const x = Math.round(terrain.originX + 10 + ((i * 37.77) % ((terrain.columns - 12) * 2)));
      const z = Math.round(terrain.originZ + 10 + ((i * 91.13) % ((terrain.rows - 12) * 2)));
      expect(Math.abs(groundHeight(world, x, z) - terrain.heightAt(x, z))).toBeLessThan(0.01);
    }
    world.free();
  });

  it('has no solid object close to the road', () => {
    for (const { x, z } of [...scenery.trees, ...course.track.buildings]) {
      const { lateral, halfWidth } = path.locate(x, z);
      expect(Math.abs(lateral) - halfWidth).toBeGreaterThan(6.9);
    }
  });
});

it('mirrors progress and heading between directions', () => {
  const forward = new Stage(course, 'forward');
  const reverse = new Stage(course, 'reverse');
  const a = forward.at(500);
  const b = reverse.at(reverse.length - 500);
  expect(b.x).toBeCloseTo(a.x, 6);
  expect(b.z).toBeCloseTo(a.z, 6);
  expect(Math.cos(a.heading - b.heading)).toBeCloseTo(-1, 6);
  expect(b.curvature).toBeCloseTo(-a.curvature, 9);
  expect(reverse.locate(a.x, a.z).progress).toBeCloseTo(reverse.length - 500, 0);
});
