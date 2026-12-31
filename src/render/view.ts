import * as THREE from 'three';
import { type Atmosphere, CLEAR } from './atmosphere';

/** Above this pixel ratio the cost grows much faster than the visible gain. */
const MAX_PIXEL_RATIO = 1.5;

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
  }

  render(focus: { x: number; y: number; z: number }): void {
    this.#sun.target.position.copy(focus);
    this.#sun.position.copy(focus).addScaledVector(this.#sunDirection, 100);
    this.#renderer.render(this.scene, this.camera);
  }

  /** Also called while the weather changes. */
  light({ sky, fog, far, sun, ambient }: Atmosphere): void {
    this.#sky.set(sky);
    this.#fog.color.set(sky);
    [this.#fog.near, this.#fog.far] = fog;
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
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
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
