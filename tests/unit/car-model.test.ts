import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import tiziu from '../../content/vehicles/tiziu.json';

interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[];
  accessors: { count: number; min?: number[]; max?: number[] }[];
  materials: { name: string }[];
}

function read(path: string): { size: number; gltf: Gltf } {
  const file = readFileSync(path);
  const json = file.subarray(20, 20 + file.readUInt32LE(12)).toString();
  return { size: file.length, gltf: JSON.parse(json) };
}

const car = read('content/vehicles/tiziu.glb');
const cabin = read('content/vehicles/tiziu-cabin.glb');

/** Triangles and limits of one part. */
function part(name: string, { gltf } = car) {
  const mesh = gltf.meshes[gltf.nodes.find((node) => node.name === name)?.mesh ?? -1];
  if (!mesh) throw new Error(`no part named ${name}`);
  const places = mesh.primitives.map((p) => gltf.accessors[p.attributes.POSITION]);
  const limit = (key: 'min' | 'max', axis: number) =>
    Math[key](...places.map((accessor) => accessor?.[key]?.[axis] ?? Number.NaN));
  return {
    triangles: mesh.primitives.reduce((n, p) => n + (gltf.accessors[p.indices]?.count ?? 0) / 3, 0),
    size: [0, 1, 2].map((axis) => limit('max', axis) - limit('min', axis)),
  };
}

describe('model of the Tiziu', () => {
  it('stays within the budget at every level of detail', () => {
    const wheel = (level: number) => 4 * part(`wheel_${level}`).triangles;
    const gear =
      2 * (part('hub_front').triangles + part('hub_rear').triangles + part('shaft').triangles) +
      4 * (part('spring').triangles + part('arm').triangles);
    expect(part('body_0').triangles + part('interior').triangles + wheel(0) + gear).toBeLessThan(
      60_000,
    );
    expect(part('body_1').triangles + wheel(1)).toBeLessThan(15_000);
    expect(part('body_2').triangles + wheel(2)).toBeLessThan(4_000);
    expect(car.size).toBeLessThan(3e6);
  });

  it('has a light cabin with the parts that turn', () => {
    const names = ['cabin', 'steering', 'needle_rpm', 'needle_speed'];
    const triangles = names.reduce((sum, name) => sum + part(name, cabin).triangles, 0);
    expect(triangles).toBeLessThan(15_000);
    expect(cabin.size).toBeLessThan(1e6);
  });

  it('uses four main materials, the sticker and the two lamps that light up', () => {
    const names = car.gltf.materials.map((material) => material.name).sort();
    expect(names).toEqual(['brake', 'glass', 'lens', 'paint', 'reverse', 'sticker', 'trim']);
  });

  it.each([0, 1, 2])('has wheels and body of the simulated size at level %i', (level) => {
    const [width, height, diameter] = part(`wheel_${level}`).size;
    expect(diameter).toBeCloseTo(2 * tiziu.wheel.radius, 1);
    expect(height).toBeCloseTo(2 * tiziu.wheel.radius, 1);
    expect(width).toBeCloseTo(tiziu.wheel.width, 1);
    expect(part(`body_${level}`).size[2]).toBeCloseTo(2 * tiziu.chassis.halfLength, 0);
  });
});

describe('model of the XT-01', () => {
  const buggy = read('content/vehicles/xt-01.glb');
  const triangles = (name: string) => part(name, buggy).triangles;

  it('has the driver, the optional parts and a light far version', () => {
    for (const name of ['Pilot', 'Extra_lamps', 'Extra_guards', 'Extra_decals', 'Chassis']) {
      expect(triangles(name)).toBeGreaterThan(0);
    }
    // Head and shoulders stand well above the sides of the frame.
    expect(part('Pilot', buggy).size[1]).toBeGreaterThan(1);
    expect(triangles('body_2') + 4 * triangles('wheel_2')).toBeLessThan(4_000);
    expect(buggy.size).toBeLessThan(2e6);
  });

  it('has a colour for each place of its small parts, one texel each', () => {
    const file = readFileSync('content/vehicles/xt-01.glb');
    const length = file.readUInt32LE(12);
    const json = JSON.parse(file.subarray(20, 20 + length).toString());
    const view =
      json.bufferViews[
        json.images.find((i: { name: string }) => i.name === 'xt01-palette').bufferView
      ];
    const png = file.subarray(28 + length + (view.byteOffset ?? 0));
    // Width and height in the header of the image.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([18, 1]);
  });
});
