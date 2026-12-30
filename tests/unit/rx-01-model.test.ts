import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import rx01 from '../../content/vehicles/rx-01.json';

interface Gltf {
  nodes: { name: string; mesh?: number; children?: number[] }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { count: number; min?: number[]; max?: number[] }[];
  materials: { name: string; emissiveFactor?: number[] }[];
}

function read(path: string): { size: number; gltf: Gltf } {
  const file = readFileSync(path);
  const json = file.subarray(20, 20 + file.readUInt32LE(12)).toString();
  return { size: file.length, gltf: JSON.parse(json) };
}

const car = read('content/vehicles/rx-01.glb');
const cabin = read('content/vehicles/rx-01-cabin.glb');

/** Triangles and limits of one part, with everything below it. */
function part(name: string, { gltf } = car) {
  const node = gltf.nodes.find((candidate) => candidate.name === name);
  if (!node) throw new Error(`no part named ${name}`);
  const nodes = [node, ...(node.children ?? []).map((index) => gltf.nodes[index])];
  const pieces = nodes.flatMap((n) => gltf.meshes[n?.mesh ?? -1]?.primitives ?? []);
  const places = pieces.map((piece) => gltf.accessors[piece.attributes.POSITION ?? -1]);
  const limit = (key: 'min' | 'max', axis: number) =>
    Math[key](...places.map((accessor) => accessor?.[key]?.[axis] ?? Number.NaN));
  return {
    pieces,
    triangles: pieces.reduce((n, p) => n + (gltf.accessors[p.indices]?.count ?? 0) / 3, 0),
    min: [0, 1, 2].map((axis) => limit('min', axis)),
    max: [0, 1, 2].map((axis) => limit('max', axis)),
  };
}

const BODY = [
  'Body',
  'Hood',
  'FrontBumper',
  'RearBumper',
  'FrontLights',
  'RearLights',
  'Windows',
  'Mirrors',
  'Spoiler',
];

describe('model of the RX-01', () => {
  it('has every named component, with normals and texture coordinates', () => {
    const names = (index: number) => car.gltf.nodes[index]?.name;
    const body = car.gltf.nodes.find((node) => node.name === 'body_0');
    expect(body?.children?.map(names).sort()).toEqual([...BODY].sort());
    for (const name of BODY) {
      const { pieces, triangles } = part(name);
      expect(triangles, name).toBeGreaterThan(100);
      for (const piece of pieces) {
        expect(Object.keys(piece.attributes).sort()).toEqual(
          expect.arrayContaining(['NORMAL', 'POSITION', 'TEXCOORD_0']),
        );
      }
    }
    for (const name of ['Interior', 'Cockpit', 'DriverSeat', 'PassengerSeat', 'steering']) {
      expect(part(name, cabin).triangles, name).toBeGreaterThan(100);
    }
    expect(part('screen', cabin).triangles).toBe(2);
  });

  it('faces +Z, with the bonnet ahead and the wing behind', () => {
    expect(part('Hood').min[2]).toBeGreaterThan(0);
    expect(part('Spoiler').max[2]).toBeLessThan(-1);
    expect(part('Spoiler').max[1]).toBeGreaterThan(1.5);
    expect(part('FrontLights').min[2]).toBeGreaterThan(1);
    expect(part('RearLights').max[2]).toBeLessThan(-1);
  });

  it('stays within the budget at every level of detail', () => {
    const wheel = (level: number) => 4 * part(`wheel_${level}`).triangles;
    const gear =
      2 * (part('hub_front').triangles + part('hub_rear').triangles) +
      4 * (part('shaft').triangles + part('spring').triangles + part('arm').triangles);
    const near = part('body_0').triangles + part('interior').triangles + wheel(0) + gear;
    expect(near).toBeLessThan(60_000);
    expect(part('body_1').triangles + wheel(1)).toBeLessThan(15_000);
    expect(part('body_2').triangles + wheel(2)).toBeLessThan(4_000);
    expect(car.size).toBeLessThan(3e6);
    expect(cabin.size).toBeLessThan(1e6);
  });

  it('has a material for each kind of surface, and lamps that shine', () => {
    const names = car.gltf.materials.map((material) => material.name).sort();
    expect(names).toEqual([
      'brake',
      'carbon',
      'glass',
      'led',
      'lens',
      'paint',
      'reverse',
      'sticker',
      'trim',
    ]);
    const led = car.gltf.materials.find((material) => material.name === 'led');
    expect(Math.max(...(led?.emissiveFactor ?? [0]))).toBeGreaterThan(0.5);
  });

  it.each([0, 1, 2])('has centred wheels of the simulated size at level %i', (level) => {
    const { min, max } = part(`wheel_${level}`);
    for (const axis of [1, 2]) {
      expect((max[axis] ?? 0) + (min[axis] ?? 0)).toBeCloseTo(0, 1);
      expect((max[axis] ?? 0) - (min[axis] ?? 0)).toBeCloseTo(2 * rx01.wheel.radius, 1);
    }
    expect((max[0] ?? 0) - (min[0] ?? 0)).toBeCloseTo(rx01.wheel.width, 1);
  });
});
