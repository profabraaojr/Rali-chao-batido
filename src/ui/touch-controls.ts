import { Cluster } from './cluster';
import { element } from './dom';
import type { Text } from './text';

/** The part of the driver input that the buttons use: they act as keys of the keyboard. */
export interface Keys {
  keyDown(code: string): boolean;
  keyUp(code: string): void;
}

type Icon =
  'left' | 'right' | 'gas' | 'brake' | 'handbrake' | 'pause' | 'camera' | 'reset' | 'parts';

/** Drawn here, so that no telephone replaces them with coloured pictures. */
const PATHS: Record<Icon | 'up' | 'down', string> = {
  left: 'M15 4 6 12l9 8z',
  right: 'm9 4 9 8-9 8z',
  up: 'm4 15 8-9 8 9z',
  down: 'm4 9 8 9 8-9z',
  gas: 'M4 15 12 6l8 9h-5v4H9v-4z',
  brake: 'M6 6h12v12H6z',
  handbrake: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m-1 4h2v7h-2zm0 8h2v2h-2z',
  pause: 'M7 5h4v14H7zm6 0h4v14h-4z',
  camera: 'M4 7h4l2-2h4l2 2h4v12H4zm8 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',
  parts: 'M4 5h16v3H4zm0 6h16v3H4zm0 6h16v3H4z',
  reset: 'M12 5a7 7 0 1 1-6.7 9h2.2A5 5 0 1 0 12 7H9l3 3-1.4 1.4L5 6l5.6-5.4L12 2l-3 3z',
};

/** How many times more the drawn wheel turns than the wheels of the car. */
const WHEEL_TURNS = 2;
/** Drag, in widths of the drawn wheel, that gives the whole steering. */
const DRAG_REACH = 0.55;
const WHEEL =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="rim" cx="50" cy="50" r="42"/><path class="spoke" d="M10 50h28M62 50h28M50 62v28"/><circle class="boss" cx="50" cy="50" r="13"/><path class="mark" d="M44 8h12"/></svg>';

/**
 * Translucent buttons over the race, for screens without a keyboard. The finger may slide from one
 * button to its neighbour without lifting, and each finger counts on its own.
 */
export class TouchControls {
  readonly root = element('div');
  readonly cluster: Cluster;
  /** Drawing of a steering wheel between the arrows, which turns with the car. */
  readonly #wheel = element('div');
  /** The drawn wheel is dragged to steer. */
  dragged = 0;
  #dragging: { finger: number; x: number } | null = null;
  #draggable = false;
  /** Which key each finger holds. */
  readonly #fingers = new Map<number, string>();

  constructor(
    private readonly keys: Keys,
    text: Text,
  ) {
    this.cluster = new Cluster(text);
    const words = text.touch;
    this.root.id = 'touch';
    this.root.hidden = true;
    const steer = this.#group('steer', [
      this.#button('left', words.left, 'KeyA'),
      this.#button('right', words.right, 'KeyD'),
    ]);
    // A finger on the wheel counts for the arrow of that side.
    this.#wheel.className = 'wheel';
    this.#wheel.innerHTML = WHEEL;
    this.#wheel.addEventListener('pointerdown', (event) => {
      if (!this.#draggable) return;
      event.preventDefault();
      event.stopPropagation();
      this.#wheel.setPointerCapture(event.pointerId);
      this.#dragging = { finger: event.pointerId, x: event.clientX };
    });
    this.#wheel.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.#dragging?.finger) return;
      // Half a wheel to the side is the whole steering.
      const reach = this.#wheel.offsetWidth * DRAG_REACH;
      this.dragged = Math.max(-1, Math.min(1, (this.#dragging.x - event.clientX) / reach));
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.#wheel.addEventListener(end, (event) => {
        if (event.pointerId === this.#dragging?.finger) this.#letGo();
      });
    }
    steer.insertBefore(this.#wheel, steer.lastChild);
    const pedals = this.#group('pedals', [
      this.#button('brake', words.brake, 'KeyS', words.brake),
      this.#button('gas', words.gas, 'KeyW', words.gas),
    ]);
    const extra = this.#group('extra', [
      this.#button('handbrake', words.handbrake, 'Space', words.handbrake),
    ]);
    const gears = this.#group('gears', [
      this.#button('down', words.shiftDown, 'KeyQ'),
      this.#button('up', words.shiftUp, 'KeyE'),
    ]);
    const top = this.#group('top', [
      this.#button('pause', words.pause, 'Escape'),
      this.#button('camera', words.camera, 'KeyC'),
      // Only on the proving ground, where there are parts to install.
      this.#button('parts', words.panel, 'KeyT'),
    ]);
    const reset = this.#group('reset', [this.#button('reset', words.reset, 'KeyR', words.reset)]);
    this.root.append(this.cluster.root, steer, pedals, extra, gears, top, reset);
    // A long press must not open the menu of the browser.
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** @param angle of the front wheels of the car, in radians; positive turns left */
  turn(angle: number): void {
    const degrees = Math.round((-angle * 180 * WHEEL_TURNS) / Math.PI);
    this.#wheel.style.transform = `rotate(${degrees}deg)`;
  }

  /** Arrows, a wheel to drag, or the turn of the telephone. */
  steering(kind: 'arrows' | 'wheel' | 'tilt'): void {
    this.#draggable = kind === 'wheel';
    this.root.dataset.steering = kind;
    if (!this.#draggable) this.#letGo();
  }

  #letGo(): void {
    this.#dragging = null;
    this.dragged = 0;
  }

  show(visible: boolean): void {
    if (this.root.hidden === !visible) return;
    this.root.hidden = !visible;
    if (!visible) {
      this.#releaseAll();
      this.#letGo();
    }
  }

  #button(icon: keyof typeof PATHS, name: string, code: string, caption = ''): HTMLButtonElement {
    const button = element('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.dataset.code = code;
    button.className = icon;
    button.setAttribute('aria-label', name);
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[icon]}"/></svg>`;
    if (caption) button.append(element('span', caption));
    return button;
  }

  #group(name: string, buttons: HTMLButtonElement[]): HTMLDivElement {
    const group = element('div', '', ...buttons);
    group.className = name;
    const nearest = (event: PointerEvent) => {
      const distance = (button: HTMLElement) => {
        const { left, width, top, height } = button.getBoundingClientRect();
        return Math.hypot(event.clientX - left - width / 2, event.clientY - top - height / 2);
      };
      return buttons.reduce((a, b) => (distance(b) < distance(a) ? b : a)).dataset.code ?? '';
    };
    // Without this the telephone opens its magnifying lens over a button that is held.
    group.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    group.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      group.setPointerCapture(event.pointerId);
      this.#hold(event.pointerId, nearest(event));
    });
    group.addEventListener('pointermove', (event) => {
      if (this.#fingers.has(event.pointerId)) this.#hold(event.pointerId, nearest(event));
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      group.addEventListener(end, (event) => this.#hold(event.pointerId, null));
    }
    return group;
  }

  /** Changes the key of one finger. A key stays down while any finger holds it. */
  #hold(finger: number, code: string | null): void {
    const before = this.#fingers.get(finger) ?? null;
    if (before === code) return;
    if (code === null) this.#fingers.delete(finger);
    else this.#fingers.set(finger, code);
    const held = [...this.#fingers.values()];
    if (before !== null && !held.includes(before)) {
      this.keys.keyUp(before);
      this.#mark(before, false);
    }
    if (code !== null && held.filter((other) => other === code).length === 1) {
      this.keys.keyDown(code);
      this.#mark(code, true);
    }
  }

  #mark(code: string, pressed: boolean): void {
    this.root.querySelector(`[data-code="${code}"]`)?.toggleAttribute('data-pressed', pressed);
  }

  #releaseAll(): void {
    for (const finger of [...this.#fingers.keys()]) this.#hold(finger, null);
  }
}
