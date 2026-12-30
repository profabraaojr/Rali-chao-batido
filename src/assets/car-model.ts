import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Levels of detail in the file: complete, distant and very distant. */
const LEVELS = [0, 1, 2];

/** Parts that exist only in the complete car and move with the suspension. */
const GEAR = ['hub_front', 'hub_rear', 'spring', 'arm', 'shaft'] as const;
export type GearPart = (typeof GEAR)[number];

/** Parts of a car as made by tools/blender/export.py. Shared by every car on the screen. */
export interface CarModel {
  /** From the most to the least detailed. */
  readonly bodies: THREE.Object3D[];
  /** Left wheel centred on the origin, with the same levels. */
  readonly wheels: THREE.Object3D[];
  /** For a left wheel. The links go from the chassis, at the origin, down to the hub. */
  readonly gear: Record<GearPart, THREE.Object3D>;
}

export async function loadCarModel(url: string): Promise<CarModel> {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const part = (name: string): THREE.Object3D => {
    const found = scene.getObjectByName(name);
    if (!found) throw new Error(`${url} has no part named ${name}`);
    return found;
  };

  const reflections = createReflections();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = object.receiveShadow = true;
    const { material } = object;
    if (!(material instanceof THREE.MeshStandardMaterial)) return;
    material.envMap = reflections;
    material.envMapIntensity = REFLECTION_STRENGTH;
    if (material.map) material.map.anisotropy = 4;
    if (material.transparent) object.castShadow = false;
  });

  return {
    bodies: LEVELS.map((level) => part(`body_${level}`)),
    wheels: LEVELS.map((level) => part(`wheel_${level}`)),
    gear: Object.fromEntries(GEAR.map((name) => [name, part(name)])) as CarModel['gear'],
  };
}

const REFLECTION_STRENGTH = 0.6;
const SKY = new THREE.Color(0x5b8cc4);
const HORIZON = new THREE.Color(0xd5e2e8);
const GROUND = new THREE.Color(0x7a3b20);

/** Plain sky and ground for the paint, glass and metal to reflect. Stage 4 brings the real sky. */
function createReflections(): THREE.DataTexture {
  const width = 16;
  const height = 64;
  const data = new Float32Array(width * height * 4);
  const color = new THREE.Color();
  for (let row = 0; row < height; row++) {
    // Rows go from straight down to straight up.
    const up = -Math.cos((Math.PI * (row + 0.5)) / height);
    if (up < 0) color.lerpColors(HORIZON, GROUND, THREE.MathUtils.smoothstep(-up, 0, 0.12));
    else color.lerpColors(HORIZON, SKY, Math.sqrt(up));
    for (let column = 0; column < width; column++) {
      data.set([color.r, color.g, color.b, 1], (row * width + column) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}
