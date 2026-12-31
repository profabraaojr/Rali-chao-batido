import * as THREE from 'three';
import { type Atmosphere, CLEAR } from './atmosphere';
import {
  detail,
  type Graphics,
  PIXEL_RATIO,
  PRESETS,
  SHADOW_MAP,
  SHARE,
  sightAt,
} from './graphics';
import { blurAt, SpeedBlur } from './speed-blur';

/** Half side of the area with shadows, which follows the car. */
const SHADOW_RANGE = 25;

/** Renderer, sky colour, fog and light. The content of the scene is added by the caller. */
export class View {
  readonly scene = new THREE.Scene();
  readonly #renderer: THREE.WebGLRenderer;
  #content: THREE.Object3D | null = null;
  readonly #sun = new THREE.DirectionalLight();
  readonly #sunDirection = new THREE.Vector3();
  readonly #ambient = new THREE.HemisphereLight();
  readonly #sky = new THREE.Color();
  readonly #fog = new THREE.Fog(0);
  #graphics: Graphics = PRESETS.high;
  #atmosphere: Atmosphere = CLEAR;
  readonly #blur = new SpeedBlur();
  /** People who asked their system for less motion get no blur. */
  readonly #still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.#renderer.toneMapping = THREE.AgXToneMapping;
    this.#renderer.shadowMap.enabled = true;

    this.scene.background = this.#sky;
    this.scene.fog = this.#fog;
    this.scene.add(this.#ambient);

    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(1024, 1024);
    this.#sun.shadow.normalBias = 0.03;
    const { camera: shadow } = this.#sun.shadow;
    shadow.left = shadow.bottom = -SHADOW_RANGE;
    shadow.right = shadow.top = SHADOW_RANGE;
    shadow.far = 200;
    this.scene.add(this.#sun, this.#sun.target);

    this.light(CLEAR);
    window.addEventListener('resize', () => this.#resize());
    this.#resize();
  }

  /** Replaces the scenery and its light, and frees the memory of the previous one. */
  show(content: THREE.Object3D | null, atmosphere: Atmosphere = CLEAR): void {
    this.light(atmosphere);
    if (this.#content) {
      this.scene.remove(this.#content);
      disposeTree(this.#content);
    }
    this.#content = content;
    if (content) this.scene.add(content);
    this.#thin();
  }

  /** Changes how much is drawn, also in the middle of a race. */
  apply(graphics: Graphics): void {
    this.#graphics = graphics;
    detail.particles = SHARE[graphics.particles];
    detail.reflection = graphics.reflection;
    const size = SHADOW_MAP[graphics.shadows];
    this.#sun.castShadow = size > 0;
    const { shadow } = this.#sun;
    if (size > 0 && shadow.mapSize.width !== size) {
      shadow.mapSize.set(size, size);
      // Drawn again with the new side on the next frame.
      shadow.map?.dispose();
      shadow.map = null;
    }
    this.light(this.#atmosphere);
    this.#thin();
    this.#resize();
  }

  /** Draws only part of the plants that are just scenery. */
  #thin(): void {
    const share = SHARE[this.#graphics.vegetation];
    this.#content?.traverse((object) => {
      const full = object.userData.plants as number | undefined;
      if (full !== undefined) (object as THREE.InstancedMesh).count = Math.ceil(full * share);
    });
  }

  /** @returns how much the edges were blurred, from 0 to 1 */
  render(focus: { x: number; y: number; z: number }, speed = 0): number {
    this.#sun.target.position.copy(focus);
    this.#sun.position.copy(focus).addScaledVector(this.#sunDirection, 100);
    this.#renderer.render(this.scene, this.camera);
    const blur = this.#graphics.blur && !this.#still ? blurAt(speed) : 0;
    this.#blur.draw(this.#renderer, blur);
    return blur;
  }

  /** Also called while the weather changes. */
  light(atmosphere: Atmosphere): void {
    this.#atmosphere = atmosphere;
    const { sky, fog, far, sun, ambient } = atmosphere;
    this.#sky.set(sky);
    this.#fog.color.set(sky);
    const [near, end] = fog;
    this.#fog.far = sightAt(end, this.#graphics.distance);
    this.#fog.near = (near * this.#fog.far) / end;
    // What the fog hides completely is not sent to the graphics card.
    this.camera.far = far ?? this.#fog.far;
    this.camera.updateProjectionMatrix();
    this.#sun.color.set(sun.color);
    this.#sun.intensity = sun.intensity;
    this.#sunDirection.set(...sun.direction).normalize();
    this.#ambient.color.set(ambient.above);
    this.#ambient.groundColor.set(ambient.below);
    this.#ambient.intensity = ambient.intensity;
  }

  #resize(): void {
    const { innerWidth: width, innerHeight: height } = window;
    this.#renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, PIXEL_RATIO[this.#graphics.resolution]),
    );
    this.#renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }
}

/** Frees geometries, materials and textures of a tree. What is still in use is sent again. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
