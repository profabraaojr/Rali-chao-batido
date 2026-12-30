import { slideShare } from '../render/driving-effects';
import type { VehicleState } from '../vehicle/vehicle';
import { element } from './dom';

type Kind = 'mud' | 'water' | 'dust';

interface Splash {
  kind: Kind;
  /** Parts of the screen, from 0 to 1. */
  x: number;
  y: number;
  /** Part of the height of the screen. */
  size: number;
  age: number;
  life: number;
  shape: number;
}

const MOST = 36;
/** Half axes of the oval in the middle of the screen that stays clean, so that the road is seen. */
export const CLEAR_X = 0.34;
export const CLEAR_Y = 0.34;
const CENTER_Y = 0.55;
const LIFE: Record<Kind, number> = { mud: 2.6, water: 1.3, dust: 0.9 };

/** A random place outside the clean oval. Mud gathers below. */
export function edgePlace(random: () => number, low: boolean): [number, number] {
  for (;;) {
    const x = random();
    const y = low ? 0.45 + random() * 0.55 : random();
    if (((x - 0.5) / CLEAR_X) ** 2 + ((y - CENTER_Y) / CLEAR_Y) ** 2 > 1.1) return [x, y];
  }
}

/** Drops and splashes on the lens. Only an image over the scene: the car does not feel them. */
export class Lens {
  readonly canvas = element('canvas');
  enabled = true;
  #splashes: Splash[] = [];
  #owed: Record<Kind, number> = { mud: 0, water: 0, dust: 0 };
  #dirty = false;

  constructor(private readonly rain: boolean) {
    this.canvas.className = 'lens';
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  get count(): number {
    return this.#splashes.length;
  }

  clear(): void {
    this.#splashes = [];
    this.#draw();
  }

  update(state: VehicleState, elapsedSeconds: number): void {
    if (this.enabled) this.#spawn(state, elapsedSeconds);
    for (const splash of this.#splashes) splash.age += elapsedSeconds;
    this.#splashes = this.#splashes.filter(({ age, life }) => this.enabled && age < life);
    if (this.#splashes.length > 0 || this.#dirty) this.#draw();
  }

  #spawn({ wheels, forwardSpeed }: VehicleState, elapsedSeconds: number): void {
    const pace = Math.min(1, Math.max(0, (Math.abs(forwardSpeed) - 6) / 22));
    const muddy = wheels.filter((wheel) => wheel.surface === 'wetDirt').length / 4;
    const sliding = Math.max(0, ...wheels.map(slideShare));
    const rates: Record<Kind, number> = {
      // Rain falls on the lens even when the car is stopped.
      water: this.rain ? 3 + 7 * pace : 0,
      mud: muddy * (6 * pace + 8 * sliding),
      dust: !this.rain && muddy === 0 && sliding > 0.4 ? 8 * sliding : 0,
    };
    for (const kind of Object.keys(rates) as Kind[]) {
      this.#owed[kind] = Math.min(3, this.#owed[kind] + rates[kind] * elapsedSeconds);
      for (; this.#owed[kind] >= 1; this.#owed[kind] -= 1) {
        const [x, y] = edgePlace(Math.random, kind !== 'water');
        const size = kind === 'mud' ? 0.02 + Math.random() * 0.035 : 0.008 + Math.random() * 0.018;
        const life = LIFE[kind] * (0.7 + Math.random() * 0.6);
        this.#splashes.push({ kind, x, y, size, age: 0, life, shape: Math.random() * 6.3 });
      }
    }
    if (this.#splashes.length > MOST) this.#splashes.splice(0, this.#splashes.length - MOST);
  }

  #draw(): void {
    // Half of the window is enough for blurred shapes, and costs a quarter.
    const width = Math.ceil(window.innerWidth / 2);
    const height = Math.ceil(window.innerHeight / 2);
    const context = this.canvas.getContext('2d');
    this.#dirty = this.#splashes.length > 0;
    if (!context) return;
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    context.clearRect(0, 0, width, height);
    for (const { kind, x, y, size, age, life, shape } of this.#splashes) {
      const radius = size * height;
      const [px, py] = [x * width, y * height];
      context.globalAlpha = Math.min(1, age * 20) * (1 - (age / life) ** 2);
      if (kind === 'water') {
        const drop = context.createRadialGradient(px, py, 0, px, py, radius);
        drop.addColorStop(0, 'rgba(235,245,255,0.12)');
        drop.addColorStop(0.75, 'rgba(225,238,250,0.3)');
        drop.addColorStop(1, 'rgba(40,55,70,0.35)');
        context.fillStyle = drop;
        context.beginPath();
        // Drops run down slowly.
        context.ellipse(px, py + age * radius * 1.2, radius * 0.8, radius, 0, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      context.fillStyle = kind === 'mud' ? 'rgba(84,40,18,0.75)' : 'rgba(150,92,55,0.45)';
      context.beginPath();
      // A blot with its drops around.
      for (let i = 0; i < 6; i += 1) {
        const angle = shape + i * 1.9;
        const out = i === 0 ? 0 : radius * (0.7 + ((i * 7) % 5) * 0.22);
        const dot = i === 0 ? radius * 0.8 : radius * (0.42 - i * 0.05);
        const [cx, cy] = [px + Math.cos(angle) * out, py + Math.sin(angle) * out];
        context.moveTo(cx + dot, cy);
        context.arc(cx, cy, dot, 0, Math.PI * 2);
      }
      context.fill();
    }
    context.globalAlpha = 1;
  }
}
