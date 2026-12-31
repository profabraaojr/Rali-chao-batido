import * as THREE from 'three';
import { createRandom } from '../core/random';
import { detail } from './graphics';

const DROPS = 900;
/** Box of rain that goes with the camera, in metres: side and height. */
const AREA = 36;
const HEIGHT = 16;
const FALL = 17;
const STREAK = 0.55;

/** Falling rain, as short lines around the camera. */
export function createRain(): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> & {
  fall: (seconds: number, strength: number) => void;
} {
  const random = createRandom(9);
  const positions = new Float32Array(DROPS * 6);
  const drops = Array.from({ length: DROPS }, () => ({
    x: (random() - 0.5) * AREA,
    y: random() * HEIGHT,
    z: (random() - 0.5) * AREA,
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: 0xcfdbe4, transparent: true, depthWrite: false }),
  );
  lines.frustumCulled = false;
  let time = 0;
  lines.onBeforeRender = (_renderer, _scene, camera) => {
    lines.position.copy(camera.position);
    lines.updateMatrixWorld();
    lines.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, lines.matrixWorld);
  };
  const fall = (seconds: number, strength: number) => {
    lines.visible = strength > 0.02;
    if (!lines.visible) return;
    time += seconds;
    lines.material.opacity = 0.45 * strength;
    drops.forEach(({ x, y, z }, i) => {
      const height = ((((y - time * FALL) % HEIGHT) + HEIGHT) % HEIGHT) - HEIGHT / 2;
      positions.set([x, height, z, x + 0.05, height + STREAK, z], i * 6);
    });
    // Light rain has fewer drops.
    geometry.setDrawRange(0, Math.round(DROPS * strength * detail.particles) * 2);
    (geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  };
  return Object.assign(lines, { fall });
}
