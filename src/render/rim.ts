import * as THREE from 'three';
import type { RimStyle } from '../game/paint';

/** Radius of the rim in relation to the whole wheel. */
const RIM_SHARE = 0.66;

/**
 * Face of another wheel, laid over the factory one. It is made in the plane of the wheel, which
 * faces +X, at the distance `face` from its centre.
 */
export function createRim(
  style: RimStyle,
  wheelRadius: number,
  face: number,
  color: string,
): THREE.Group {
  const radius = wheelRadius * RIM_SHARE;
  const metal = new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.8 });
  const rim = new THREE.Group();
  rim.name = `Rim_${style}`;
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, out: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.x = face + out;
    rim.add(mesh);
    return mesh;
  };
  const disc = (size: number) => new THREE.CircleGeometry(size, 28).rotateY(Math.PI / 2);
  // It hides the factory face.
  add(disc(radius), style === 'disc' ? metal : dark, 0.004);
  add(new THREE.TorusGeometry(radius, radius * 0.07, 6, 28).rotateY(Math.PI / 2), metal, 0.008);
  const spokes = { five: [5, 0.26], multi: [14, 0.08], disc: [0, 0] } as const;
  const [count, wide] = spokes[style];
  for (let i = 0; i < count; i += 1) {
    const spoke = new THREE.BoxGeometry(0.02, radius * 0.95, radius * wide);
    spoke.translate(0, radius * 0.5, 0).rotateX((i / count) * Math.PI * 2);
    add(spoke, metal, 0.012);
  }
  if (style === 'disc') {
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2;
      const hole = add(disc(radius * 0.13), dark, 0.012);
      hole.position.y = Math.cos(angle) * radius * 0.6;
      hole.position.z = Math.sin(angle) * radius * 0.6;
    }
  }
  add(disc(radius * 0.2), metal, 0.028);
  return rim;
}
