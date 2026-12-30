import type { VehicleState } from '../vehicle/vehicle';
import { element } from './dom';
import type { Text } from './text';

/** What the instruments show, taken from the activity that is running. */
export interface Instruments {
  car: VehicleState;
  /** Metres to the finish of a race. */
  remaining?: number;
  /** Centre line of the road, seen from above, as [x, z] pairs. */
  road?: readonly (readonly [number, number])[];
}

const SVG = 'http://www.w3.org/2000/svg';
/** The scales go from the lower left to the lower right, three quarters of a turn. */
const FIRST = 135;
const SWEEP = 270;
const HOT_ENGINE = 105;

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

/** Round gauge with marks, a needle and a large reading in the middle. */
class Gauge {
  readonly svg = shape('svg', { viewBox: '0 0 100 100', class: 'gauge' });
  readonly #needle = shape('line', { x1: 50, y1: 50, x2: 50, y2: 14, class: 'needle' });
  readonly value: SVGElement;

  constructor(
    private readonly top: number,
    marks: number,
    label: (mark: number) => string,
    unit: string,
    red = 1,
  ) {
    this.svg.append(
      shape('circle', { cx: 50, cy: 50, r: 48, class: 'face' }),
      shape('path', { d: arc(0, red, 45), class: 'scale' }),
    );
    if (red < 1) this.svg.append(shape('path', { d: arc(red, 1, 45), class: 'scale red' }));
    for (let i = 0; i <= marks; i += 1) {
      const [x, y] = on(i / marks, 36);
      this.svg.append(shape('text', { x, y, class: 'mark' }, label((i / marks) * top)));
    }
    this.value = shape('text', { x: 50, y: 55, class: 'value' });
    this.svg.append(
      this.#needle,
      shape('circle', { cx: 50, cy: 50, r: 17, class: 'hub' }),
      this.value,
      shape('text', { x: 50, y: 82, class: 'unit' }, unit),
    );
  }

  set(amount: number): void {
    const share = Math.min(1, Math.max(0, amount / this.top));
    this.#needle.setAttribute('transform', `rotate(${FIRST + SWEEP * share + 90} 50 50)`);
  }
}

/** Instrument panel above the steering buttons: engine, road and speed. */
export class Cluster {
  readonly root = element('div');
  readonly #engine: Gauge;
  readonly #speed: Gauge;
  readonly #map = shape('svg', { class: 'map', preserveAspectRatio: 'xMidYMid meet' });
  readonly #line = shape('polyline', { class: 'road' });
  readonly #car = shape('circle', { class: 'here' });
  readonly #first = element('span');
  readonly #second = element('span');
  #road: Instruments['road'];

  constructor(
    private readonly text: Text,
    private readonly locale: string,
  ) {
    this.root.className = 'cluster';
    this.#engine = new Gauge(8000, 8, (rpm) => String(rpm / 1000), 'rpm x1000', 0.82);
    this.#speed = new Gauge(240, 6, String, text.speed);
    this.#engine.value.dataset.testid = 'cluster-gear';
    this.#speed.value.dataset.testid = 'cluster-speed';
    this.#map.append(this.#line, this.#car);
    const middle = element('div', '', this.#first);
    middle.append(this.#map, this.#second);
    middle.className = 'middle';
    this.root.append(this.#engine.svg, middle, this.#speed.svg);
  }

  update({ car, remaining, road }: Instruments): void {
    this.#engine.set(car.rpm);
    write(this.#engine.value, car.gear < 0 ? 'R' : String(car.gear));
    const speed = Math.abs(car.forwardSpeed * 3.6);
    this.#speed.set(speed);
    write(this.#speed.value, speed.toFixed(0));

    const temperature = `${car.engineTemperature.toFixed(0)} °C`;
    write(this.#second, temperature);
    this.#second.classList.toggle('hot', car.engineTemperature > HOT_ENGINE);
    write(
      this.#first,
      remaining === undefined
        ? `Turbo ${(car.boost * 100).toFixed(0)}%`
        : `${(remaining / 1000).toLocaleString(this.locale, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })} km`,
    );
    this.#first.title = remaining === undefined ? this.text.boost : this.text.race.remaining;
    this.#drawRoad(road, car);
  }

  /** The whole road, fitted to the middle of the panel, and where the car is. */
  #drawRoad(road: Instruments['road'], { position }: VehicleState): void {
    this.#map.style.visibility = road ? 'visible' : 'hidden';
    if (!road) return;
    // The game has +X to the left, and a map has it to the right.
    if (road !== this.#road) {
      this.#road = road;
      const xs = road.map(([x]) => -x);
      const zs = road.map(([, z]) => -z);
      const [left, top] = [Math.min(...xs), Math.min(...zs)];
      const [width, height] = [Math.max(...xs) - left, Math.max(...zs) - top];
      const size = Math.max(width, height);
      const margin = size * 0.08;
      this.#map.setAttribute(
        'viewBox',
        `${left - margin} ${top - margin} ${width + 2 * margin} ${height + 2 * margin}`,
      );
      this.#line.setAttribute('points', road.map(([x, z]) => `${-x},${-z}`).join(' '));
      this.#line.setAttribute('stroke-width', String(size * 0.03));
      this.#car.setAttribute('r', String(size * 0.06));
    }
    this.#car.setAttribute('cx', (-position.x).toFixed(0));
    this.#car.setAttribute('cy', (-position.z).toFixed(0));
  }
}

function write(node: Element, content: string): void {
  if (node.textContent !== content) node.textContent = content;
}
