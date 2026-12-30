import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import { VehicleView } from '../render/vehicle-view';
import type { VehicleSpec } from '../vehicle/spec';
import { restState } from '../vehicle/vehicle';
import type { Activity } from './activity';

const TARGET = new THREE.Vector3(0, 0.72, 0);
const DISTANCE = 6.4;
/** Turns, in radians: per pixel dragged and per second while nobody drags. */
const DRAG = 0.008;
const IDLE_TURN = 0.25;
/** Screens wider than this have the panel beside the car. The style sheet uses the same number. */
const WIDE_SCREEN = 800;

/** The car on show, which the player turns by dragging. The menu holds the choices. */
export class Garage implements Activity {
  readonly scenery = new THREE.Group();
  readonly #events = new AbortController();
  #angle = 0.62;
  #height = 0.2;
  #idle = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  #last = performance.now();

  constructor(
    car: CarAssets,
    spec: VehicleSpec,
    private readonly camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement,
  ) {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x9c5a38, roughness: 1 }),
    );
    floor.receiveShadow = true;
    this.scenery.add(floor, new VehicleView(car.model, restState(spec), spec).group);

    const { signal } = this.#events;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        this.#idle = false;
        canvas.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (!canvas.hasPointerCapture(event.pointerId)) return;
        this.#angle -= event.movementX * DRAG;
        this.#height = THREE.MathUtils.clamp(this.#height + event.movementY * DRAG, 0.05, 1.2);
      },
      { signal },
    );
  }

  step(): void {}

  frame(): THREE.Vector3 {
    const now = performance.now();
    if (this.#idle) this.#angle += (IDLE_TURN * Math.min(now - this.#last, 100)) / 1000;
    this.#last = now;

    const { innerWidth: width, innerHeight: height } = window;
    const wide = width >= WIDE_SCREEN;
    // Narrow views need more distance to hold the whole car.
    const free = wide ? (width - 400) / height : width / (height * 0.45);
    const distance = DISTANCE * Math.max(1, 1.35 / free) * (wide ? 1 : 1.7);
    const flat = Math.cos(this.#height) * distance;
    this.camera.position.set(
      TARGET.x + Math.sin(this.#angle) * flat,
      TARGET.y + Math.sin(this.#height) * distance,
      TARGET.z + Math.cos(this.#angle) * flat,
    );
    this.camera.lookAt(TARGET);
    this.camera.fov = 40;
    // Centres the car in the area that the panel leaves free.
    this.camera.setViewOffset(
      width,
      height,
      wide ? 200 : 0,
      wide ? 0 : height * 0.27,
      width,
      height,
    );
    return TARGET;
  }

  updateStatus(): void {}
  command(): void {}
  setVisible(): void {}

  dispose(): void {
    this.#events.abort();
    this.camera.clearViewOffset();
  }
}
