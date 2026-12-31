import * as THREE from 'three';

/*
 * The workshop of the garage, made with plain shapes: dark walls with strips of blue light, tool
 * cabinets, shelves, tyres, lamps and a glossy floor with a ring of light where the car stands.
 */

const BLUE = 0x2f9bff;
/** Distance from the centre to the walls, in metres. The camera stays inside them. */
export const WALL = 15;

export function createGarageScene(): THREE.Object3D[] {
  const materials = new Map<string, THREE.Material>();
  const made = (key: string, create: () => THREE.Material) => {
    const material = materials.get(key) ?? create();
    materials.set(key, material);
    return material;
  };
  const solid = (color: number) =>
    made(`s${color}`, () => new THREE.MeshLambertMaterial({ color }));
  const light = (color: number) =>
    made(`l${color}`, () => new THREE.MeshBasicMaterial({ color, toneMapped: false }));

  // The floor lets a little of what is mirrored under it be seen.
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(WALL, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x39414f,
      roughness: 0.38,
      metalness: 0.25,
      transparent: true,
      opacity: 0.84,
    }),
  );
  floor.receiveShadow = true;

  // Seen only from inside, so that it never hides the car from a camera that goes beyond it.
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(WALL, WALL, 9, 48, 1, true),
    new THREE.MeshLambertMaterial({ color: 0x222c45, side: THREE.BackSide }),
  );
  wall.position.y = 4.5;

  const parts: THREE.Object3D[] = [floor, wall];
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    [x, y, z]: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parts.push(mesh);
    return mesh;
  };

  const ring = (radius: number, tube: number, material: THREE.Material, y: number) =>
    add(new THREE.TorusGeometry(radius, tube, 8, 96).rotateX(Math.PI / 2), material, [0, y, 0]);
  ring(2.95, 0.045, light(BLUE), 0.04);
  ring(3.08, 0.08, solid(0x141b2b), 0.03);
  ring(3.2, 0.02, light(0x1c5fb8), 0.02);
  ring(WALL - 0.1, 0.05, light(BLUE), 3.6);

  /** Something that stands against the wall, at an angle around the car. */
  const stand = (angle: number, build: (group: THREE.Group) => void) => {
    const group = new THREE.Group();
    build(group);
    group.position.set(Math.sin(angle) * (WALL - 1), 0, Math.cos(angle) * (WALL - 1));
    group.rotation.y = angle + Math.PI;
    parts.push(group);
  };
  const box = (
    group: THREE.Group,
    size: [number, number, number],
    at: [number, number, number],
    material: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...at);
    group.add(mesh);
  };
  const cabinet = (color: number) => (group: THREE.Group) => {
    box(group, [2.2, 1.5, 0.8], [0, 0.75, 0], solid(color));
    for (const y of [0.35, 0.65, 0.95, 1.25]) {
      box(group, [2.0, 0.04, 0.02], [0, y, 0.41], solid(0x9aa4b2));
    }
    box(group, [2.3, 0.08, 0.9], [0, 1.54, 0], solid(0x11151d));
  };
  const shelves = (group: THREE.Group) => {
    for (const y of [1.3, 2.4]) {
      box(group, [3, 0.08, 0.6], [0, y, 0], solid(0x2a3246));
      box(group, [2.9, 0.05, 0.05], [0, y - 0.07, 0.3], light(BLUE));
      for (let i = 0; i < 6; i += 1) {
        const tall = 0.25 + ((i * 7) % 3) * 0.12;
        box(group, [0.25, tall, 0.25], [-1.2 + i * 0.48, y + tall / 2, 0], solid(0x6c7688));
      }
    }
  };
  const tyres = (group: THREE.Group) => {
    const tyre = new THREE.TorusGeometry(0.36, 0.14, 8, 20).rotateX(Math.PI / 2);
    for (const [x, high] of [
      [-0.55, 4],
      [0.45, 3],
    ] as const) {
      for (let i = 0; i < high; i += 1) {
        const mesh = new THREE.Mesh(tyre, solid(0x0b0c0f));
        mesh.position.set(x, 0.15 + i * 0.28, 0);
        group.add(mesh);
      }
    }
  };
  const pillar = (group: THREE.Group) => {
    box(group, [0.5, 7, 0.4], [0, 3.5, 0], solid(0x10151f));
    box(group, [0.09, 4.5, 0.05], [0, 2.8, 0.22], light(0xcfe6ff));
  };

  // Behind and beside the car in the ready views, the same on every side of the workshop.
  const things = [shelves, cabinet(0x8c2320), pillar, tyres, cabinet(0x232a38)];
  for (let i = 0; i < 20; i += 1) {
    stand((i / 20) * Math.PI * 2 + 0.16, things[i % things.length] as (g: THREE.Group) => void);
  }
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    add(new THREE.CylinderGeometry(0.55, 0.7, 0.25, 20), solid(0x0d1119), [
      Math.sin(angle) * 7,
      5.4,
      Math.cos(angle) * 7,
    ]);
    add(new THREE.CircleGeometry(0.5, 20).rotateX(Math.PI / 2), light(0xeaf4ff), [
      Math.sin(angle) * 7,
      5.26,
      Math.cos(angle) * 7,
    ]);
  }
  return parts;
}
