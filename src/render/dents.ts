import * as THREE from 'three';
import { type Damage, MOST_DENTS } from '../game/damage';

/** Distance around the centre of a dent that is bent, in metres. */
const RADIUS = 0.65;

/** Parts that a hard blow loosens, on the models that have them apart. */
const LOOSE: readonly {
  name: string;
  side: 'front' | 'rear';
  from: number;
  move: readonly [y: number, tilt: number];
}[] = [
  { name: 'FrontBumper', side: 'front', from: 0.6, move: [-0.11, 0.09] },
  { name: 'RearBumper', side: 'rear', from: 0.6, move: [-0.11, -0.09] },
  { name: 'Spoiler', side: 'rear', from: 1.2, move: [-0.04, 0.12] },
  { name: 'Hood', side: 'front', from: 1.2, move: [0.05, 0.035] },
];
/** Sum of blows on the front that breaks the lamps. */
export const BROKEN_LAMPS = 1;

/**
 * Bends and scratches the body of one car. The materials must be its own, already painted, because
 * what is added here is kept on top of them.
 */
export class Dents {
  readonly #places = Array.from({ length: MOST_DENTS }, () => new THREE.Vector4());
  readonly #parts: {
    object: THREE.Object3D;
    rest: THREE.Vector3;
    loose: (typeof LOOSE)[number];
  }[] = [];

  constructor(body: THREE.Object3D) {
    const materials = new Set<THREE.Material>();
    body.traverse((object) => {
      const loose = LOOSE.find(({ name }) => object.name === name);
      if (loose) this.#parts.push({ object, rest: object.position.clone(), loose });
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of [object.material].flat() as THREE.Material[]) {
        materials.add(material);
      }
    });
    for (const material of materials) this.#bend(material);
  }

  set({ dents, front, rear }: Damage): void {
    this.#places.forEach((place, i) => {
      const dent = dents[i];
      if (dent) place.set(dent.x, dent.y, dent.z, dent.depth);
      else place.set(0, 0, 0, 0);
    });
    for (const { object, rest, loose } of this.#parts) {
      const gone = (loose.side === 'front' ? front : rear) >= loose.from;
      object.position.y = rest.y + (gone ? loose.move[0] : 0);
      object.rotation.z = gone ? loose.move[1] : 0;
    }
  }

  #bend(material: THREE.Material): void {
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.uniforms.dents = { value: this.#places };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec4 dents[${MOST_DENTS}];
          varying vec3 vDentSpot;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vDentSpot = position;
          for (int i = 0; i < ${MOST_DENTS}; i++) {
            if (dents[i].w <= 0.0) continue;
            float near = 1.0 - smoothstep(0.0, ${RADIUS.toFixed(2)}, distance(position, dents[i].xyz));
            // Towards the middle of the car, unevenly, as bent metal.
            float uneven = 0.7 + 0.3 * sin(position.x * 23.0 + position.y * 31.0 + position.z * 17.0);
            transformed += normalize(vec3(0.0, 0.6, 0.0) - dents[i].xyz) * near * dents[i].w * uneven;
          }`,
        );
      // Told pixel by pixel: on large faces a value of the corners would spread over the car.
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec4 dents[${MOST_DENTS}];
          varying vec3 vDentSpot;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float hurt = 0.0;
          for (int i = 0; i < ${MOST_DENTS}; i++) {
            if (dents[i].w <= 0.0) continue;
            float near = 1.0 - smoothstep(0.1, ${RADIUS.toFixed(2)}, distance(vDentSpot, dents[i].xyz));
            hurt = max(hurt, near * min(1.0, dents[i].w * 9.0));
          }
          if (hurt > 0.0) {
            // Short scratches down to the grey of the primer, and grime in the hollow.
            vec3 cell = floor(vDentSpot * vec3(14.0, 190.0, 14.0));
            float line = step(0.955, fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 437.5));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22), line * hurt);
            diffuseColor.rgb *= 1.0 - 0.4 * hurt;
          }`,
        );
    };
    material.customProgramCacheKey = () => `dented ${key.call(material)}`;
  }
}
