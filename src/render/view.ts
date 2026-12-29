import * as THREE from 'three';

/** Above this pixel ratio the cost grows much faster than the visible gain. */
const MAX_PIXEL_RATIO = 1.5;

/** Half side of the area with shadows, which follows the car. */
const SHADOW_RANGE = 25;
const SUN_DIRECTION = new THREE.Vector3(40, 60, 20).normalize();

/** Renderer, sky colour, fog and light. The content of the scene is added by the caller. */
export class View {
  readonly scene = new THREE.Scene();
  readonly #renderer: THREE.WebGLRenderer;
  #content: THREE.Object3D | null = null;
  readonly #sun = new THREE.DirectionalLight(0xfff0d8, 3);

  constructor(
    canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.#renderer.toneMapping = THREE.AgXToneMapping;
    this.#renderer.shadowMap.enabled = true;

    const skyColor = new THREE.Color(0xa9c4d6);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(skyColor, 150, 900);
    this.scene.add(new THREE.HemisphereLight(0xcfe3f2, 0x7a3b20, 1.5));

    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(1024, 1024);
    this.#sun.shadow.normalBias = 0.03;
    const { camera: shadow } = this.#sun.shadow;
    shadow.left = shadow.bottom = -SHADOW_RANGE;
    shadow.right = shadow.top = SHADOW_RANGE;
    shadow.far = 200;
    this.scene.add(this.#sun, this.#sun.target);

    window.addEventListener('resize', () => this.#resize());
    this.#resize();
  }

  /** Replaces the scenery and frees the memory of the previous one. */
  show(content: THREE.Object3D | null): void {
    if (this.#content) {
      this.scene.remove(this.#content);
      disposeTree(this.#content);
    }
    this.#content = content;
    if (content) this.scene.add(content);
  }

  render(focus: { x: number; y: number; z: number }): void {
    this.#sun.target.position.copy(focus);
    this.#sun.position.copy(focus).addScaledVector(SUN_DIRECTION, 100);
    this.#renderer.render(this.scene, this.camera);
  }

  #resize(): void {
    const { innerWidth: width, innerHeight: height } = window;
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.#renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }
}

/** Frees geometries, materials and textures of an object and its children. */
function disposeTree(root: THREE.Object3D): void {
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
