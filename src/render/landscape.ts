import * as THREE from 'three';
import { createRandom } from '../core/random';

/** Radius of the sky. The camera must see farther than this. */
const SKY_RADIUS = 1200;

/** Blue above, haze at the horizon and soft clouds, painted once. */
function skyTexture(haze: number): THREE.CanvasTexture {
  const [width, height] = [1024, 512];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) {
    const air = `#${new THREE.Color(haze).getHexString()}`;
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#1f5fb8');
    sky.addColorStop(0.6, '#5b9bdc');
    sky.addColorStop(0.88, air);
    sky.addColorStop(1, air);
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    const random = createRandom(7);
    for (let cloud = 0; cloud < 42; cloud += 1) {
      const x = random() * width;
      const y = height * (0.28 + random() * 0.5);
      // Clouds near the horizon look smaller and flatter.
      const size = 70 * (1 - y / height) + 14;
      for (let puff = 0; puff < 9; puff += 1) {
        const px = x + (random() - 0.5) * size * 3;
        const py = y + (random() - 0.6) * size * 0.5;
        const radius = size * (0.35 + random() * 0.55);
        // Drawn again on the other side, so that the seam does not show.
        for (const cx of [px - width, px, px + width]) {
          const soft = context.createRadialGradient(cx, py, 0, cx, py, radius);
          soft.addColorStop(0, 'rgba(255,255,255,0.85)');
          soft.addColorStop(1, 'rgba(255,255,255,0)');
          context.fillStyle = soft;
          context.fillRect(cx - radius, py - radius, radius * 2, radius * 2);
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Dome that follows the camera, so that the sky is always equally far. */
export function createSky(haze: number): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_RADIUS, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshBasicMaterial({
      map: skyTexture(haze),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      // The colours of the sky are already the ones to be seen.
      toneMapped: false,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.onBeforeRender = (_renderer, _scene, camera) => {
    dome.position.set(camera.position.x, 0, camera.position.z);
    dome.updateMatrixWorld();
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
function ridge({ radius, height, foot, top, distance, seed }: Ridge, haze: number): THREE.Mesh {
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
export function createHorizon(haze: number, follow = false): THREE.Mesh[] {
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
