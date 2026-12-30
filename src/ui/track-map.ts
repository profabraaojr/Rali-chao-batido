import { element } from './dom';

const SVG = 'http://www.w3.org/2000/svg';

function shape(name: string, className: string): SVGElement {
  const node = document.createElementNS(SVG, name);
  node.setAttribute('class', className);
  return node;
}

/** Small map of a race: the course, the part already driven, where the car is and how far it went. */
export class TrackMap {
  readonly root = element('div');
  readonly #done = shape('polyline', 'done');
  readonly #car = shape('circle', 'here');
  readonly #distance = element('b');
  /** Points of the road on the map, from the start line to the finish. */
  readonly #points: string[];
  #driven = -1;
  /** A dot for each of the other cars. */
  readonly #others: SVGElement[] = [];
  readonly #drawing: SVGElement;
  readonly #dot: number;

  /** @param road centre line from start to finish, as [x, z] pairs of the game */
  constructor(
    road: readonly (readonly [number, number])[],
    private readonly locale: string,
  ) {
    // The game has +X to the left, and a map has it to the right.
    const xs = road.map(([x]) => -x);
    const zs = road.map(([, z]) => -z);
    const [left, top] = [Math.min(...xs), Math.min(...zs)];
    const [width, height] = [Math.max(...xs) - left, Math.max(...zs) - top];
    const size = Math.max(width, height);
    const margin = size * 0.08;
    this.#points = road.map(([x, z]) => `${-x},${-z}`);

    const drawing = shape('svg', 'drawing');
    drawing.setAttribute(
      'viewBox',
      `${left - margin} ${top - margin} ${width + 2 * margin} ${height + 2 * margin}`,
    );
    const course = shape('polyline', 'road');
    course.setAttribute('points', this.#points.join(' '));
    course.setAttribute('stroke-width', String(size * 0.03));
    this.#done.setAttribute('stroke-width', String(size * 0.045));
    this.#car.setAttribute('r', String(size * 0.06));
    drawing.append(course, this.#done, this.#car);
    this.#drawing = drawing;
    this.#dot = size * 0.045;

    this.#distance.dataset.testid = 'travelled';
    this.root.className = 'track-map';
    this.root.dataset.testid = 'track-map';
    this.root.append(drawing, this.#distance);
  }

  /**
   * @param share part of the course already covered, from 0 to 1
   * @param length metres from the start line to the finish
   */
  update(
    position: { x: number; z: number },
    share: number,
    length: number,
    others: readonly { x: number; z: number }[] = [],
  ): void {
    others.forEach((other, i) => {
      let dot = this.#others[i];
      if (!dot) {
        dot = shape('circle', 'other');
        dot.setAttribute('r', String(this.#dot));
        this.#others.push(dot);
        this.#drawing.insertBefore(dot, this.#car);
      }
      dot.setAttribute('cx', (-other.x).toFixed(0));
      dot.setAttribute('cy', (-other.z).toFixed(0));
    });
    const part = Math.min(1, Math.max(0, share));
    const driven = Math.round(part * (this.#points.length - 1));
    if (driven !== this.#driven) {
      this.#driven = driven;
      this.#done.setAttribute('points', this.#points.slice(0, driven + 1).join(' '));
    }
    this.#car.setAttribute('cx', (-position.x).toFixed(0));
    this.#car.setAttribute('cy', (-position.z).toFixed(0));
    const km = ((part * length) / 1000).toLocaleString(this.locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    const text = `${km} km`;
    if (this.#distance.textContent !== text) this.#distance.textContent = text;
  }
}
