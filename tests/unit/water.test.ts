import { describe, expect, it } from 'vitest';
import { TRACKS } from '../../src/app/tracks';
import { buildCourse } from '../../src/track/stage';
import { parseTrack } from '../../src/track/track';
import { inWater } from '../../src/track/water';

const crossed = TRACKS.filter(({ track }) => track.bridges?.length);

describe.each(crossed)('rivers of $id', ({ track }) => {
  const course = buildCourse(track);
  const { path, terrain, scenery } = course;

  it('runs under the road, which stays level with its rails', () => {
    for (const [i, { at }] of (track.bridges ?? []).entries()) {
      const { x, z, directionX, directionZ, halfWidth } = path.at(at);
      const water = terrain.waterLevels[i] ?? 0;
      const road = terrain.heightAt(x, z);
      expect(road).toBeGreaterThan(water + 0.7);
      for (const side of [1, -1]) {
        // Beside the road the ground is under water.
        const off = side * (halfWidth + 9);
        expect(terrain.heightAt(x + directionZ * off, z - directionX * off)).toBeLessThan(water);
        // The wheels can reach the whole width of the road.
        const edge = side * halfWidth * 0.95;
        expect(
          Math.abs(terrain.heightAt(x + directionZ * edge, z - directionX * edge) - road),
        ).toBeLessThan(0.3);
      }
    }
    expect(scenery.rails.length).toBeGreaterThan(5);
  });

  it('has no plant or post in the water', () => {
    for (const { x, z } of [...scenery.trees, ...scenery.bushes, ...scenery.posts]) {
      expect(inWater(track, path, x, z)).toBe(false);
    }
  });
});

it('are in the Pantanal and in Jaciara', () => {
  expect(crossed.map(({ id }) => id)).toEqual(['pantanal', 'jaciara']);
});

it('refuses a bridge or a pond that makes no sense', () => {
  const [{ track }] = crossed as [(typeof crossed)[number]];
  expect(() => parseTrack({ ...track, bridges: [{ at: 100, length: 500 }] })).toThrow(/bridges/);
  expect(() => parseTrack({ ...track, ponds: [{ x: 0, z: 0, radius: -1 }] })).toThrow(/ponds/);
});
