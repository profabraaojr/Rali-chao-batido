import * as THREE from 'three';
import { createRandom } from '../core/random';
import {
  CIRCLE,
  CONES,
  HALF_SIZE,
  PLACES,
  type Place,
  PRISMS,
  STRIPS,
  TREES,
  WORKSHOP,
} from '../terrain/proving-ground';
import type { SurfaceName } from '../terrain/surfaces';
import type { Plant } from '../track/scenery';
import { type Dome, OPEN_AIR } from './atmosphere';
import { createHorizon, createSky } from './landscape';
import { createPlants } from './vegetation';

/** Flat colours, only to tell the surfaces apart. Real materials arrive in stages 2 and 4. */
const COLORS: Record<SurfaceName, number> = {
  asphalt: 0x4a4c50,
  packedDirt: 0x9a4a26,
  gravel: 0x8c8378,
  wetDirt: 0x4d2716,
  sand: 0xd2b27c,
  snow: 0xf1f4f7,
  grass: 0x7f8440,
  ice: 0xa6d3e6,
};

/** Compacted earth, with grain and old tyre marks, and faint lines every ten metres. */
function earthTexture(size: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  if (context) {
    const random = createRandom(5);
    context.fillStyle = '#f2eeea';
    context.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i += 1) {
      const shade = Math.round(150 + random() * 105);
      context.fillStyle = `rgba(${shade},${shade - 8},${shade - 16},0.55)`;
      const grain = 1 + random() * 3;
      context.fillRect(random() * 512, random() * 512, grain, grain);
    }
    context.strokeStyle = 'rgba(70,35,15,0.12)';
    context.lineWidth = 9;
    for (let mark = 0; mark < 5; mark += 1) {
      const [x, y] = [random() * 512, random() * 512];
      for (const side of [0, 26]) {
        context.beginPath();
        context.moveTo(x + side, y);
        context.bezierCurveTo(
          x + 90 + side,
          y + 40,
          x + 60 + side,
          y + 150,
          x + 170 + side,
          y + 190,
        );
        context.stroke();
      }
    }
    context.strokeStyle = 'rgba(90,70,55,0.35)';
    context.lineWidth = 3;
    context.strokeRect(0, 0, 512, 512);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(size / 10, size / 10);
  texture.anisotropy = 8;
  return texture;
}

export function label(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = 'rgb(28 16 10 / 85%)';
    context.fillRect(0, 0, 512, 128);
    context.fillStyle = '#f6ece2';
    context.font = '600 56px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 256, 66, 480);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map }));
  sprite.scale.set(8, 2, 1);
  return sprite;
}

/** Signs of the test areas, beside each place of departure. */
const SIGNS: Partial<Record<Place['name'], [x: number, z: number]>> = {
  circle: [150, 100],
  slalom: [-100, -55],
  hills: [-190, 15],
  bumps: [218, -12],
  jump: [258, 40],
  wall: [290, 40],
};

/** Plants around the base: tufts inside the fence, that the car crosses, and trees outside it. */
function surroundings(): THREE.Object3D[] {
  const random = createRandom(9);
  const used = (x: number, z: number) =>
    STRIPS.some((s) => Math.abs(x - s.x) < s.width && z > -20 && z < s.length + 20) ||
    Math.hypot(x - CIRCLE.x, z - CIRCLE.z) < CIRCLE.radius + 20 ||
    (Math.abs(x) < 30 && z < 0) ||
    Math.hypot(x - WORKSHOP.x, z - WORKSHOP.z) < 20 ||
    CONES.some((cone) => Math.hypot(x - cone.x, z - cone.z) < 12) ||
    PRISMS.some(
      (p) => p.name !== 'boundary' && Math.abs(x - p.x) < p.width && Math.abs(z - p.z) < 45,
    );
  const scatter = (count: number, inner: number, outer: number): Plant[] => {
    const plants: Plant[] = [];
    while (plants.length < count) {
      const x = (random() * 2 - 1) * outer;
      const z = (random() * 2 - 1) * outer;
      if (Math.max(Math.abs(x), Math.abs(z)) < inner || (inner === 0 && used(x, z))) continue;
      plants.push({ x, y: 0, z, scale: 0.7 + random() * 0.7 });
    }
    return plants;
  };
  const beyond = HALF_SIZE + 6;
  const pasture = new THREE.Mesh(
    new THREE.RingGeometry(HALF_SIZE * 1.1, 1100, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x7b7a3c, roughness: 1 }),
  );
  pasture.position.y = -0.03;
  return [
    pasture,
    ...createPlants(
      TREES.map((tree) => ({ ...tree, y: 0 })),
      { twisted: 5, round: 3, tall: 1, palm: 0.6 },
      24,
      true,
    ),
    // Thicker grass beside the lane of departure.
    ...createPlants(
      scatter(900, 0, 130)
        .filter(({ z }) => z < 0)
        .map((plant) => ({ ...plant, z: plant.z - 220 })),
      { grass: 6, bush: 1 },
      25,
    ),
    ...createPlants(scatter(2600, 0, HALF_SIZE - 6), { grass: 8, bush: 1 }, 21),
    ...createPlants(scatter(1400, beyond, 640), { twisted: 5, round: 3, tall: 1, palm: 1 }, 22),
    ...createPlants(scatter(1500, beyond, 520), { bush: 1, grass: 2 }, 23),
  ];
}

/** Shed with a roof of two slopes and a wide door, and piles of old tyres beside it. */
function workshop(): THREE.Object3D[] {
  const { x, z, width, length, height } = WORKSHOP;
  const part = (
    geometry: THREE.BufferGeometry,
    color: number,
    px: number,
    py: number,
    pz: number,
  ) => {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
    );
    mesh.position.set(px, py, pz);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const roof = (side: number) => {
    const slope = part(
      new THREE.BoxGeometry(width + 1.2, 0.18, length / 2 + 0.9),
      0x8d3b22,
      x,
      height + 0.7,
      z + (side * length) / 4,
    );
    slope.rotation.x = side * 0.26;
    return slope;
  };
  const tyre = new THREE.TorusGeometry(0.42, 0.17, 8, 14).rotateX(Math.PI / 2);
  const piles = [-3, -1.6, 0, 1.4].flatMap((offset, i) =>
    Array.from({ length: 2 + (i % 2) }, (_, level) =>
      part(tyre, 0x1d1b1a, x + width / 2 + 1.6, 0.18 + level * 0.34, z + offset),
    ),
  );
  return [
    part(new THREE.BoxGeometry(width, height, length), 0xd9cdb8, x, height / 2, z),
    roof(1),
    roof(-1),
    part(new THREE.BoxGeometry(0.1, 3.2, 6), 0x2b2b2e, x + width / 2 + 0.02, 1.6, z),
    part(new THREE.BoxGeometry(0.12, 0.45, 6.4), 0xffc400, x + width / 2 + 0.02, 3.5, z),
    ...piles,
  ];
}

/** Image of the proving ground, built from the same data as the collisions. */
export function createProvingGroundView(
  names: Record<SurfaceName, string>,
  places: Record<Place['name'], string>,
  haze: number,
): THREE.Group {
  const group = new THREE.Group();
  const size = HALF_SIZE * 2;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: COLORS.packedDirt,
      map: earthTexture(size),
      roughness: 0.95,
    }),
  );
  ground.receiveShadow = true;
  group.add(ground);
  group.add(
    createSky(haze, OPEN_AIR.dome as Dome, OPEN_AIR.sun.direction),
    ...createHorizon(haze),
    ...surroundings(),
    ...workshop(),
  );
  for (const place of PLACES) {
    const at = SIGNS[place.name];
    if (!at) continue;
    const sign = label(places[place.name]);
    sign.position.set(at[0], 4, at[1]);
    group.add(sign);
  }

  // Paint lies on the ground without fighting for the same depth.
  const paint = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

  for (const strip of STRIPS) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(strip.width, strip.length).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        ...paint,
        color: COLORS[strip.surface],
        roughness: strip.surface === 'ice' ? 0.2 : 0.95,
      }),
    );
    mesh.position.set(strip.x, 0.005, strip.z);
    mesh.receiveShadow = true;
    const sign = label(names[strip.surface]);
    sign.position.set(strip.x, 3.5, strip.z - strip.length / 2);
    group.add(mesh, sign);
  }

  const circle = new THREE.Mesh(
    new THREE.RingGeometry(CIRCLE.radius - 0.15, CIRCLE.radius + 0.15, 96).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ ...paint, color: 0xf6ece2 }),
  );
  circle.position.set(CIRCLE.x, 0.005, CIRCLE.z);
  group.add(circle);

  const cones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.25, 0.9, 12).translate(0, 0.45, 0),
    new THREE.MeshStandardMaterial({ color: 0xff6a1a }),
    CONES.length,
  );
  const matrix = new THREE.Matrix4();
  CONES.forEach(({ x, z }, index) => {
    cones.setMatrixAt(index, matrix.makeTranslation(x, 0, z));
  });
  cones.castShadow = true;
  // The bounds of an instanced mesh would otherwise be computed from a single cone.
  cones.computeBoundingSphere();
  group.add(cones);

  for (const { name, x, z, width, profile } of PRISMS) {
    // The workshop has its own image.
    if (name === 'workshop') continue;
    // The shape is drawn as (z, y) and extruded, then turned so that the extrusion follows X.
    const shape = new THREE.Shape(profile.map(([pz, py]) => new THREE.Vector2(-pz, py)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
      .translate(0, 0, -width / 2)
      .rotateY(Math.PI / 2);
    const solid = name === 'wall' || name === 'boundary';
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: solid ? 0xcfc6bb : 0xb5673f, roughness: 0.9 }),
    );
    mesh.position.set(x, 0, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
