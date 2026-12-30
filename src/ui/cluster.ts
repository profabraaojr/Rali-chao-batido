import type { VehicleState } from '../vehicle/vehicle';
import { element } from './dom';
import type { Text } from './text';

/** What the instruments show, taken from the activity that is running. */
export interface Instruments {
  car: VehicleState;
}

const SVG = 'http://www.w3.org/2000/svg';
/** The scales go from the lower left to the lower right, three quarters of a turn. */
const FIRST = 135;
const SWEEP = 270;
const HOT_ENGINE = 105;
/** Thousands of turns on the dial, and where the red part starts. */
const MARKS = 8;
const RED = 0.82;

function shape(
  name: string,
  attributes: Record<string, string | number>,
  content = '',
): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  node.textContent = content;
  return node;
}

/** Point of a gauge of 100 units, at a share of the scale. */
function on(share: number, radius: number): [number, number] {
  const angle = ((FIRST + SWEEP * share) * Math.PI) / 180;
  return [50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius];
}

function arc(from: number, to: number, radius: number): string {
  const [x0, y0] = on(from, radius);
  const [x1, y1] = on(to, radius);
  return `M${x0} ${y0}A${radius} ${radius} 0 ${(to - from) * SWEEP > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/**
 * The instrument of the phone, in one dial: the needle shows the engine, with the gear and the
 * speed inside.
 */
export class Cluster {
  readonly root = element('div');
  readonly #dial = shape('svg', { viewBox: '0 0 100 100', class: 'gauge' });
  readonly #needle = shape('line', { x1: 50, y1: 50, x2: 50, y2: 13, class: 'needle' });
  readonly #gear = shape('text', { x: 70, y: 51, class: 'gear-number' });
  readonly #speed = shape('text', { x: 57, y: 69, class: 'value' });
  readonly #heat = shape('text', { x: 50, y: 92, class: 'hot' });

  constructor(text: Text) {
    this.root.className = 'cluster';
    this.#dial.append(
      shape('circle', { cx: 50, cy: 50, r: 48, class: 'face' }),
      shape('path', { d: arc(0, RED, 45), class: 'scale' }),
      shape('path', { d: arc(RED, 1, 45), class: 'scale red' }),
    );
    for (let i = 0; i <= MARKS; i += 1) {
      const [x, y] = on(i / MARKS, 36);
      this.#dial.append(shape('text', { x, y, class: 'mark' }, String(i)));
    }
    this.#gear.dataset.testid = 'cluster-gear';
    this.#speed.dataset.testid = 'cluster-speed';
    this.#dial.append(
      shape('text', { x: 50, y: 29, class: 'unit' }, 'rpm x1000'),
      this.#needle,
      shape('circle', { cx: 50, cy: 50, r: 4, class: 'hub' }),
      this.#gear,
      this.#speed,
      shape('text', { x: 62, y: 81, class: 'unit' }, text.speed),
      this.#heat,
    );
    this.root.append(this.#dial);
  }

  update({ car }: Instruments): void {
    const share = Math.min(1, Math.max(0, car.rpm / (MARKS * 1000)));
    this.#needle.setAttribute('transform', `rotate(${FIRST + SWEEP * share + 90} 50 50)`);
    write(this.#gear, car.gear < 0 ? 'R' : String(car.gear));
    write(this.#speed, Math.abs(car.forwardSpeed * 3.6).toFixed(0));
    // The temperature only takes room when it matters.
    const hot = car.engineTemperature > HOT_ENGINE;
    write(this.#heat, hot ? `${car.engineTemperature.toFixed(0)} °C` : '');
  }
}

function write(node: Element, content: string): void {
  if (node.textContent !== content) node.textContent = content;
}
