import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import olaria from '../../content/tracks/olaria.json';
import { createVegetation } from '../../src/render/vegetation';
import { buildCover } from '../../src/track/scenery';
import { parseTrack, VEGETATION_KINDS, type VegetationKind } from '../../src/track/track';
import { course } from '../support/course';

const PLAN = { perMetre: 1, gap: 1, reach: 20, backdrop: 5 };

function meshes(kind: VegetationKind): THREE.InstancedMesh[] {
  const track = { ...course.track, vegetation: { ...course.track.vegetation, kind } };
  const found: THREE.InstancedMesh[] = [];
  for (const object of createVegetation({ ...course, track })) {
    object.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) found.push(child);
    });
  }
  return found;
}

describe('cover', () => {
  it('stays out of the road, and its trees out of the reach of the car', () => {
    const { verge, low, backdrop } = buildCover(course, PLAN);
    const distance = ({ x, z }: { x: number; z: number }) => {
      const { lateral, halfWidth } = course.path.locate(x, z);
      return Math.abs(lateral) - halfWidth;
    };
    expect(low.length).toBeGreaterThan(1000);
    expect(backdrop.length).toBeGreaterThan(50);
    expect(Math.min(...verge.map(distance))).toBeGreaterThanOrEqual(PLAN.gap);
    // Tall enough to cover the camera, so farther.
    expect(Math.min(...low.map(distance))).toBeGreaterThanOrEqual(4);
    // The game brings the car back 45 metres from the road.
    expect(Math.min(...backdrop.map(distance))).toBeGreaterThan(45);
  });

  it('is always the same', () => {
    expect(buildCover(course, PLAN)).toEqual(buildCover(course, PLAN));
  });
});

describe.each(VEGETATION_KINDS)('vegetation of the %s', (kind) => {
  it('repeats few light models thousands of times', () => {
    const all = meshes(kind);
    const models = new Set(all.map((mesh) => mesh.geometry));
    expect(models.size).toBeLessThanOrEqual(12);
    for (const geometry of models) {
      expect(geometry.getAttribute('position').count / 3).toBeLessThanOrEqual(130);
    }
    expect(all.reduce((sum, mesh) => sum + mesh.count, 0)).toBeGreaterThan(3000);
    expect(new Set(all.map((mesh) => mesh.material)).size).toBe(1);
  });

  it('draws every trunk that the car can hit in its place', () => {
    const matrix = new THREE.Matrix4();
    const drawn = new Set<string>();
    const key = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`;
    for (const mesh of meshes(kind).filter(({ castShadow }) => castShadow)) {
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, matrix);
        drawn.add(key(matrix.elements[12], matrix.elements[14]));
      }
    }
    for (const { x, z } of course.scenery.trees) expect(drawn).toContain(key(x, z));
  });
});

it('refuses an unknown kind of vegetation', () => {
  const track = { ...olaria, vegetation: { ...olaria.vegetation, kind: 'moon' } };
  expect(() => parseTrack(track)).toThrow('vegetation.kind: unknown "moon"');
});
