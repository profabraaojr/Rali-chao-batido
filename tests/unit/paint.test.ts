import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CARS } from '../../src/app/car-catalog';
import { factoryPaint, parsePaint } from '../../src/game/paint';
import { createProfile, parseProfile } from '../../src/game/profile';
import { applyPaint } from '../../src/render/paint-job';

const [TIZIU, RX01] = CARS;
if (!RX01) throw new Error('The catalogue has only one car');

function part(name: string, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
  mesh.name = name;
  return mesh;
}

describe('paint of a car', () => {
  it('keeps only what it understands', () => {
    const job = parsePaint({
      colors: { body: '#ff0000', hood: 'red', wings: '#000000' },
      finish: 'chrome',
      plain: 'yes',
    });
    expect(job).toEqual({ colors: { body: '#ff0000' } });
    expect(parsePaint(null)).toEqual(factoryPaint());
  });

  it('is kept in the profile', () => {
    const profile = createProfile();
    profile.paints = { tiziu: { colors: { rims: '#c8102e' }, finish: 'matte', plain: true } };
    expect(parseProfile(structuredClone(profile)).paints).toEqual(profile.paints);
    expect(parseProfile(createProfile())).not.toHaveProperty('paints');
  });

  it('leaves a factory car untouched, and never changes the shared materials', () => {
    const shared = new THREE.MeshPhysicalMaterial({ name: 'paint' });
    const root = new THREE.Group().add(part('Body', shared));
    applyPaint(root, TIZIU.zones, factoryPaint());
    expect((root.children[0] as THREE.Mesh).material).toBe(shared);

    applyPaint(root, TIZIU.zones, { colors: {}, finish: 'matte' });
    const painted = (root.children[0] as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
    expect(painted).not.toBe(shared);
    expect(painted.roughness).toBeGreaterThan(0.8);
    expect(shared.roughness).toBe(1);
  });

  it('gives each part that the model has apart its own material', () => {
    const shared = new THREE.MeshPhysicalMaterial({ name: 'paint' });
    const carbon = new THREE.MeshPhysicalMaterial({ name: 'carbon' });
    const root = new THREE.Group().add(
      part('Body', shared),
      part('Hood', shared),
      part('Spoiler', carbon),
    );
    applyPaint(root, RX01.zones, { colors: { hood: '#ff0000', spoiler: '#00ff00' } });
    const [body, hood, wing] = root.children.map(
      (mesh) => (mesh as THREE.Mesh).material as THREE.MeshPhysicalMaterial,
    );
    expect(hood).not.toBe(body);
    expect(wing?.color.getHexString()).toBe('00ff00');
  });

  it('offers on each car only the areas that its model has', () => {
    expect(TIZIU.zones.areas).not.toContain('spoiler');
    expect(RX01.zones.areas).toHaveLength(10);
  });
});

it('keeps the wheels and stripes that exist, and drops the others', () => {
  expect(parsePaint({ wheels: 'multi', stripes: 'side' })).toEqual({
    colors: {},
    wheels: 'multi',
    stripes: 'side',
  });
  expect(parsePaint({ wheels: 'square', stripes: 'dots' })).toEqual(factoryPaint());
});
