import * as THREE from 'three';
import type { VehicleState } from '../vehicle/vehicle';
import { SURFACE_LOOKS } from './surface-look';

/** Distance, in metres, that covers the car on the dirtiest surface. */
const COVER_DISTANCE = 1500;
const HIGHEST = 0.85;
const EARTH = new THREE.Color(0x8a4c2c);

/** Earth that settles on the body, from the sills upwards, while the car runs. */
export class BodyDirt {
  readonly #amount = { value: 0 };

  constructor(materials: readonly THREE.MeshStandardMaterial[]) {
    for (const material of materials) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.dirt = this.#amount;
        shader.uniforms.earth = { value: EARTH };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>${DECLARATIONS}`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${COVER}`);
      };
    }
  }

  get amount(): number {
    return this.#amount.value;
  }

  gather({ forwardSpeed, wheels }: VehicleState, elapsedSeconds: number): void {
    const surface = wheels.find((wheel) => wheel.surface)?.surface;
    if (!surface) return;
    const travelled = Math.abs(forwardSpeed) * elapsedSeconds;
    const more = (travelled / COVER_DISTANCE) * SURFACE_LOOKS[surface].dirt;
    this.#amount.value = Math.min(HIGHEST, this.#amount.value + more);
  }
}

const DECLARATIONS = `
varying vec3 vPlace;
uniform float dirt;
uniform vec3 earth;
float speck(vec3 p) {
  vec3 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
  #define H(o) fract(sin(dot(i + o, vec3(12.99, 78.23, 37.72))) * 43758.55)
  return mix(
    mix(mix(H(vec3(0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
    mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1)), f.x), f.y), f.z);
}`;

/** After the roughness is known: earth is matt and hides the paint. */
const COVER = `
if (dirt > 0.0) {
  float low = 1.0 - smoothstep(0.25, 1.15, vPlace.y);
  float behind = 0.35 * smoothstep(-1.0, -1.9, vPlace.z);
  float cover = dirt * (0.18 + low + behind) * (0.45 + 0.8 * speck(vPlace * 9.0) * speck(vPlace * 31.0 + 5.0) * 2.0);
  cover = clamp(cover, 0.0, 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, earth, cover);
  roughnessFactor = mix(roughnessFactor, 0.95, cover);
}`;
