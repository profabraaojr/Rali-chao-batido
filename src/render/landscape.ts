import * as THREE from 'three';
import { createRandom } from '../core/random';
import type { Dome } from './atmosphere';

/** The dome is small and drawn first, without depth: it is always behind everything. */
const SKY_RADIUS = 60;

type Direction = readonly [number, number, number];

/** Sky, haze at the horizon, the sun and soft clouds, painted once. */
function skyTexture(haze: number, look: Dome, sunAt: Direction): THREE.CanvasTexture {
  const [width, height] = [1024, 512];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) {
    const air = `#${new THREE.Color(haze).getHexString()}`;
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, look.top);
    sky.addColorStop(0.6, look.middle);
    sky.addColorStop(0.9, air);
    sky.addColorStop(1, air);
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    const glow = (x: number, y: number, radius: number, inner: string, outer: string) => {
      // Drawn again on each side, so that the seam does not show.
      for (const cx of [x - width, x, x + width]) {
        const soft = context.createRadialGradient(cx, y, 0, cx, y, radius);
        soft.addColorStop(0, inner);
        soft.addColorStop(1, outer);
        context.fillStyle = soft;
        context.fillRect(cx - radius, y - radius, radius * 2, radius * 2);
      }
    };
    if (look.sun) {
      // The same direction as the light, in the coordinates of the sphere.
      const [sx, sy, sz] = sunAt;
      const around = (Math.atan2(sz, -sx) / (Math.PI * 2) + 1) % 1;
      const down = Math.acos(sy / Math.hypot(sx, sy, sz)) / (Math.PI * 0.52);
      const [x, y] = [around * width, down * height];
      glow(x, y, 150, `${look.sun}aa`, `${look.sun}00`);
      glow(x, y, 26, look.sun, `${look.sun}00`);
      glow(x, y, 13, '#ffffff', look.sun);
    }
    const random = createRandom(7);
    for (let cloud = 0; cloud < Math.round(84 * look.cover); cloud += 1) {
      const x = random() * width;
      const y = height * (0.28 + random() * 0.55);
      // Clouds near the horizon look smaller and flatter.
      const size = 70 * (1 - y / height) + 14;
      for (let puff = 0; puff < 9; puff += 1) {
        const px = x + (random() - 0.5) * size * 3;
        const py = y + (random() - 0.6) * size * 0.5;
        const radius = size * (0.35 + random() * 0.55);
        glow(px, py, radius, `rgba(${look.cloud},0.8)`, `rgba(${look.cloud},0)`);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** @param over a second sky, drawn over the first one as much as its opacity says */
export function createSky(haze: number, look: Dome, sunAt: Direction, over = false): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_RADIUS, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshBasicMaterial({
      map: skyTexture(haze, look, sunAt),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      depthTest: false,
      // The colours of the sky are already the ones to be seen.
      toneMapped: false,
    }),
  );
  dome.renderOrder = over ? -0.5 : -1;
  if (over) {
    // Mixed with the sky behind, but still drawn before the scenery.
    Object.assign(dome.material, {
      opacity: 0,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
  }
  dome.frustumCulled = false;
  dome.onBeforeRender = (_renderer, _scene, camera) => {
    dome.position.copy(camera.position);
    dome.updateMatrixWorld();
    dome.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, dome.matrixWorld);
  };
  return dome;
}

interface Ridge {
  radius: number;
  height: number;
  /** Colour of the foot and of the cliff at the top. */
  foot: number;
  top: number;
  /** How much of the colour of the air it takes, from 0 to 1. */
  distance: number;
  seed: number;
}

/**
 * Table mountains all around, as those of the region: flat tops, steep cliffs below them and a
 * slope that reaches the plain. Each ridge has its own outline.
 */
function ridge(
  { radius, height, foot, top, distance, seed }: Ridge,
  haze: number,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const random = createRandom(seed);
  const steps = 180;
  const heights: number[] = [];
  let level = random();
  for (let i = 0; i < steps; i += 1) {
    if (random() < 0.09) level = random();
    heights.push(height * (level > 0.35 ? 0.35 + level * 0.65 : 0.12 + level * 0.3));
  }
  const air = new THREE.Color(haze);
  const tone = (hex: number) => new THREE.Color(hex).lerp(air, distance);
  const bands = [tone(foot), tone(foot), tone(top), tone(top).multiplyScalar(0.8)];
  const positions: number[] = [];
  const colors: number[] = [];
  const point = (i: number, band: number) => {
    const angle = (i / steps) * Math.PI * 2;
    const h = (heights[i % steps] ?? 0) * (band === 0 ? 0 : ([0.55, 0.9, 1][band - 1] ?? 1));
    // The higher bands stand a little farther, which makes the slope.
    const r = radius + ([0, 40, 52, 70][band] ?? 0) * (height / 90);
    positions.push(Math.cos(angle) * r, h - (band === 0 ? 4 : 0), Math.sin(angle) * r);
    const shade = 0.9 + 0.2 * (((i * 7) % 5) / 5);
    const color = bands[band] ?? air;
    colors.push(color.r * shade, color.g * shade, color.b * shade);
  };
  for (let i = 0; i < steps; i += 1) {
    for (let band = 0; band < 3; band += 1) {
      for (const [di, db] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ] as const) {
        point(i + di, band + db);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
  );
}

/** Two ranges of table mountains, the farther one bluer. */
/** @param light part of their colour that the hour leaves; low at dusk, for shapes against the sky */
export function createHorizon(haze: number, follow = false, light = 1): THREE.Mesh[] {
  const ridges = [
    ridge(
      { radius: 1000, height: 175, foot: 0x35514c, top: 0x96605a, distance: 0.42, seed: 3 },
      haze,
    ),
    ridge(
      { radius: 760, height: 95, foot: 0x4c5e28, top: 0xb4552c, distance: 0.14, seed: 11 },
      haze,
    ),
  ];
  for (const mesh of ridges) mesh.material.color.setScalar(light);
  // Around a long stage the mountains go with the camera, as the sky does.
  if (follow) for (const mesh of ridges) followCamera(mesh);
  return ridges;
}

function followCamera(mesh: THREE.Mesh): void {
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.position.set(camera.position.x, 0, camera.position.z);
    mesh.updateMatrixWorld();
  };
}
