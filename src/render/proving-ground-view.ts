import * as THREE from 'three';
import { CIRCLE, CONES, HALF_SIZE, PRISMS, STRIPS } from '../terrain/proving-ground';
import type { SurfaceName } from '../terrain/surfaces';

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

/** Squares of one metre, with a stronger line every ten, to judge speed and distance. */
function gridTexture(size: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 512, 512);
    context.strokeStyle = '#d9d2cb';
    context.lineWidth = 1;
    for (let i = 1; i < 10; i += 1) {
      const p = i * 51.2;
      context.strokeRect(p, -1, 1000, 1000);
      context.strokeRect(-1, p, 1000, 1000);
    }
    context.strokeStyle = '#a89c92';
    context.lineWidth = 6;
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

/** Provisional image of the proving ground, built from the same data as the collisions. */
export function createProvingGroundView(names: Record<SurfaceName, string>): THREE.Group {
  const group = new THREE.Group();
  const size = HALF_SIZE * 2;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: COLORS.packedDirt,
      map: gridTexture(size),
      roughness: 0.95,
    }),
  );
  ground.receiveShadow = true;
  group.add(ground);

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
