import * as THREE from 'three';
import { ramp } from '../core/vec';

/** Speeds, in m/s, at which the blur starts and reaches its strongest: about 80 and 160 km/h. */
const STARTS = 22;
const FULL = 45;

/** Strength of the blur at a speed, from 0 to 1. */
export const blurAt = (speed: number): number => ramp(Math.abs(speed), STARTS, FULL);

/**
 * Smears the edges of the picture towards the centre, as the eye does at speed. It copies what was
 * already drawn and draws over it, so it costs nothing while the car is slow.
 */
export class SpeedBlur {
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.Camera();
  readonly #material = new THREE.ShaderMaterial({
    uniforms: { picture: { value: null }, strength: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vPlace;
      void main() {
        vPlace = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    // The copy already has the final colours: they are not converted again.
    fragmentShader: /* glsl */ `
      uniform sampler2D picture;
      uniform float strength;
      varying vec2 vPlace;
      void main() {
        vec2 away = vPlace - 0.5;
        float share = smoothstep(0.22, 0.6, length(away));
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 7; i++) {
          sum += texture2D(picture, vPlace - away * strength * 0.09 * float(i) / 6.0).rgb;
        }
        gl_FragColor = vec4(sum / 7.0, share);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  #copy: THREE.FramebufferTexture | null = null;
  readonly #size = new THREE.Vector2();

  constructor() {
    // One triangle that covers the screen.
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    const mesh = new THREE.Mesh(geometry, this.#material);
    mesh.frustumCulled = false;
    this.#scene.add(mesh);
  }

  /** Call after the scene is drawn. */
  draw(renderer: THREE.WebGLRenderer, strength: number): void {
    if (strength <= 0.01) return;
    renderer.getDrawingBufferSize(this.#size);
    const { x, y } = this.#size;
    if (this.#copy?.image.width !== x || this.#copy.image.height !== y) {
      this.#copy?.dispose();
      this.#copy = new THREE.FramebufferTexture(x, y);
      this.#copy.minFilter = this.#copy.magFilter = THREE.LinearFilter;
    }
    renderer.copyFramebufferToTexture(this.#copy);
    const uniforms = this.#material.uniforms as Record<'picture' | 'strength', THREE.IUniform>;
    uniforms.picture.value = this.#copy;
    uniforms.strength.value = strength;
    renderer.autoClear = false;
    renderer.render(this.#scene, this.#camera);
    renderer.autoClear = true;
  }
}
