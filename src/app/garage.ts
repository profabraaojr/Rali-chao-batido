import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import { type Atmosphere, STUDIO } from '../render/atmosphere';
import { createGarageScene, WALL } from '../render/garage-scene';
import { detail } from '../render/graphics';
import { type Livery, VehicleView } from '../render/vehicle-view';
import { disposeTree } from '../render/view';
import { element } from '../ui/dom';
import { icon } from '../ui/icons';
import type { Text } from '../ui/text';
import type { VehicleSpec } from '../vehicle/spec';
import { restState } from '../vehicle/vehicle';
import type { Activity } from './activity';

const TARGET = new THREE.Vector3(0, 0.72, 0);
const DISTANCE = 6.4;
/** Turns, in radians: per pixel dragged and per second while nobody drags. */
const DRAG = 0.008;
const IDLE_TURN = 0.25;
/** Screens wider than this have the panel beside the car. The style sheet uses the same number. */
/** Screens lower than this are telephones lying down. */
const SHORT = 500;
const NEAREST = 0.55;
const FARTHEST = 1.6;

/** Ready views: angle around the car, height of the eye, distance and what is looked at. */
const VIEWS = {
  free: null,
  front: { angle: 0, height: 0.15, distance: 6.8, target: TARGET },
  rear: { angle: Math.PI, height: 0.18, distance: 6.8, target: TARGET },
  left: { angle: Math.PI / 2, height: 0.08, distance: 6.2, target: TARGET },
  right: { angle: -Math.PI / 2, height: 0.08, distance: 6.2, target: TARGET },
  wheel: { angle: 1.15, height: 0.08, distance: 2.6, target: new THREE.Vector3(0.75, 0.35, 1.2) },
  cockpit: null,
} as const;
export type GarageView = keyof typeof VIEWS;

const VIEW_ICONS = {
  front: 'front',
  rear: 'rear',
  left: 'left',
  right: 'right',
  wheel: 'wheel',
  cockpit: 'steering',
  free: 'front',
} as const;

/** The car on show, which the player turns and brings closer. The menu holds the choices. */
export class Garage implements Activity {
  readonly scenery = new THREE.Group();
  readonly atmosphere: Atmosphere = STUDIO;
  /** Buttons of the views, over the scene. */
  readonly #toolbar = element('div');
  #car: VehicleView;
  /** The car upside down under the floor, which shows as its reflection. */
  readonly #mirror = new THREE.Group();
  #view: GarageView = 'free';
  #zoom = 1;
  /** Fingers on the screen, to bring the car closer with two of them. */
  readonly #points = new Map<number, { x: number; y: number }>();
  readonly #events = new AbortController();
  #angle = 0.62;
  #height = 0.2;
  #idle = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  #last = performance.now();

  constructor(
    private readonly assets: CarAssets,
    private spec: VehicleSpec,
    private readonly camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    text: Text,
    private livery: Livery,
  ) {
    // No beam of light: on the floor of the workshop it would only hide the car.
    this.#car = new VehicleView(assets.model, restState(spec), spec, this.livery, false);
    this.scenery.add(...createGarageScene(), this.#car.group, this.#mirror);
    this.#reflect();
    this.#buildToolbar(text);

    const { signal } = this.#events;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        this.#idle = false;
        canvas.setPointerCapture(event.pointerId);
        this.#points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        const last = this.#points.get(event.pointerId);
        if (!last) return;
        const now = { x: event.clientX, y: event.clientY };
        const other = [...this.#points].find(([id]) => id !== event.pointerId)?.[1];
        this.#points.set(event.pointerId, now);
        if (other) {
          const spread = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y);
          this.#closer(spread(last) / Math.max(spread(now), 1));
          return;
        }
        // Turning leaves a ready view.
        if (this.#view !== 'free' && this.#view !== 'cockpit') this.#leaveView();
        this.#angle -= (now.x - last.x) * DRAG;
        this.#height = THREE.MathUtils.clamp(this.#height + (now.y - last.y) * DRAG, 0.05, 1.2);
      },
      { signal },
    );
    for (const end of ['pointerup', 'pointercancel'] as const) {
      canvas.addEventListener(end, (event) => this.#points.delete(event.pointerId), { signal });
    }
    canvas.addEventListener('wheel', (event) => this.#closer(event.deltaY > 0 ? 1.1 : 1 / 1.1), {
      signal,
      passive: true,
    });
  }

  /** Shows the car with other data, after a change in the workshop. */
  setSpec(spec: VehicleSpec, livery = this.livery): void {
    this.spec = spec;
    this.livery = livery;
    this.scenery.remove(this.#car.group);
    disposeTree(this.#car.group);
    this.#car = new VehicleView(this.assets.model, restState(spec), spec, livery, false);
    this.scenery.add(this.#car.group);
    this.#reflect();
    this.#car.setInside(this.#view === 'cockpit');
    if (this.#view !== 'cockpit') return;
    const zoom = this.#zoom;
    this.look('cockpit');
    this.#zoom = zoom;
  }

  #reflect(): void {
    this.#mirror.clear();
    this.#mirror.scale.y = -1;
    this.#mirror.add(this.#car.group.clone());
  }

  look(view: GarageView): void {
    this.#view = view;
    this.#idle = false;
    this.#zoom = 1;
    for (const button of this.#toolbar.querySelectorAll('button[data-view]')) {
      button.setAttribute('aria-pressed', String((button as HTMLElement).dataset.view === view));
    }
    const ready = VIEWS[view];
    if (ready) {
      this.#angle = ready.angle;
      this.#height = ready.height;
    }
    const inside = view === 'cockpit';
    this.#car.setInside(inside);
    this.#mirror.visible = !inside && detail.reflection;
    if (!inside) return;
    this.#angle = 0;
    const car = this.#car;
    this.assets.cabin().then(
      (cabin) => {
        if (car !== this.#car) return;
        car.setCabin(cabin);
        car.update(restState(this.spec));
      },
      (error: unknown) => console.error(error),
    );
  }

  #leaveView(): void {
    this.#view = 'free';
    for (const button of this.#toolbar.querySelectorAll('button[data-view]')) {
      button.setAttribute('aria-pressed', 'false');
    }
  }

  #closer(factor: number): void {
    this.#zoom = THREE.MathUtils.clamp(this.#zoom * factor, NEAREST, FARTHEST);
  }

  #buildToolbar(text: Text): void {
    const words = text.garage;
    const button = (label: string, run: () => void, name = label) => {
      const node = element('button', label);
      node.type = 'button';
      node.setAttribute('aria-label', name);
      node.addEventListener('click', () => {
        run();
        node.blur();
      });
      return node;
    };
    for (const view of Object.keys(VIEWS) as GarageView[]) {
      if (view === 'free') continue;
      const node = button(words.views[view], () => this.look(view));
      node.dataset.view = view;
      // The words stay in one piece, to be put under the drawing on small screens.
      node.replaceChildren(icon(VIEW_ICONS[view]), element('span', words.views[view]));
      node.setAttribute('aria-pressed', 'false');
      this.#toolbar.append(node);
    }
    this.#toolbar.append(
      button('+', () => this.#closer(1 / 1.2), words.zoomIn),
      button('−', () => this.#closer(1.2), words.zoomOut),
    );
    this.#toolbar.className = 'views';
    this.#toolbar.setAttribute('role', 'toolbar');
    this.#toolbar.setAttribute('aria-label', words.viewsName);
    document.body.append(this.#toolbar);
  }

  step(): void {}

  frame(): THREE.Vector3 {
    this.#mirror.visible = detail.reflection && this.#view !== 'cockpit';
    const now = performance.now();
    if (this.#idle) this.#angle += (IDLE_TURN * Math.min(now - this.#last, 100)) / 1000;
    this.#last = now;

    const { innerWidth: width, innerHeight: height } = window;
    // The row of cars and of choices takes the bottom; the profile of the car, the right side.
    const row = document.querySelector('#menu.beside .body > .row');
    const below = row ? Math.max(0, height - row.getBoundingClientRect().top) : height * 0.35;
    const stats = document.querySelector('#menu.beside .stats');
    // On an upright screen the profile is above the car, not beside it.
    const aside = stats && width > height ? stats.getBoundingClientRect().width : 0;
    const free = (width - aside) / Math.max(1, height - below);
    const ready = VIEWS[this.#view];
    const target = ready?.target ?? TARGET;
    // The car must fit both the width and the height that are left.
    const fit =
      Math.max(1, 1.5 / free) * Math.max(1, (0.72 * height) / Math.max(1, height - below));
    const distance = Math.min((ready?.distance ?? DISTANCE) * fit * this.#zoom, WALL - 2.5);
    // Lying telephones: closer to the car, which goes below the buttons of the views.
    const short = height < SHORT;
    const above = short ? this.#toolbar.getBoundingClientRect().bottom : 0;
    const reach = short ? distance * 0.8 : distance;
    const flat = Math.cos(this.#height) * reach;
    if (this.#view === 'cockpit') {
      // The eye of the driver; dragging turns the head.
      const [x, y, z] = this.assets.files.cameras.cockpit;
      this.camera.position.set(x, y, z);
      this.camera.lookAt(x + Math.sin(this.#angle), y - 0.1, z + Math.cos(this.#angle));
      this.camera.fov = 70 * this.#zoom;
    } else {
      this.camera.position.set(
        target.x + Math.sin(this.#angle) * flat,
        target.y + Math.sin(this.#height) * reach,
        target.z + Math.cos(this.#angle) * flat,
      );
      this.camera.lookAt(target);
      this.camera.fov = 40;
    }
    // Centres the car in the area that is left free.
    this.camera.setViewOffset(width, height, aside / 2, (below - above) / 2, width, height);
    return TARGET;
  }

  updateStatus(): void {}
  command(): void {}
  setVisible(): void {}

  dispose(): void {
    this.#events.abort();
    this.#toolbar.remove();
    this.camera.clearViewOffset();
  }
}
