import { clamp } from '../src/core/vec';
import type { SurfaceName } from '../src/terrain/surfaces';
import type { Path } from '../src/track/path';
import type { Course } from '../src/track/stage';
import { CELL_SIZE, roadSurface } from '../src/track/terrain';
import type { TrackDocument } from './document';

export type Tool = 'move' | 'point' | 'building';

const ROAD_COLORS: Record<SurfaceName, string> = {
  asphalt: '#5d6066',
  packedDirt: '#b4572c',
  gravel: '#a89d8c',
  wetDirt: '#6b3b26',
  sand: '#dcbf85',
  snow: '#f2f5f7',
  grass: '#7f8440',
  ice: '#a6d3e6',
};
const LABEL_FONT = '600 13px system-ui, sans-serif';
/** Radius of the area that catches the pointer, in pixels. */
const GRAB = 11;
const MIN_SCALE = 0.03;
const MAX_SCALE = 12;

interface Labels {
  start: string;
  finish: string;
  split: string;
  turns: Record<'left' | 'right', string>;
  jump: string;
}

/** Map seen from above, with +Z up and +X to the left, so that curves turn the same way as in the game. */
export class TrackMap {
  tool: Tool = 'move';
  #course: Course | null = null;
  #ground: HTMLCanvasElement | null = null;
  #centerX = 0;
  #centerZ = 0;
  /** Pixels per metre. */
  #scale = 1;
  #drag: { x: number; y: number; moved: boolean; item: boolean } | null = null;
  #queued = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly document: TrackDocument,
    /** Current shape of the road, kept up to date also while dragging. */
    private readonly path: () => Path,
    private readonly labels: Labels,
    private readonly onAdd: (tool: 'point' | 'building', x: number, z: number) => void,
    private readonly onHover: (x: number, z: number) => void,
  ) {
    canvas.addEventListener('pointerdown', (event) => this.#down(event));
    canvas.addEventListener('pointermove', (event) => this.#move(event));
    canvas.addEventListener('pointerup', () => this.#end());
    canvas.addEventListener('pointercancel', () => this.#end());
    canvas.addEventListener('wheel', (event) => this.#zoom(event), { passive: false });
    new ResizeObserver(() => this.draw()).observe(canvas);
    document.onChange(() => this.draw());
  }

  /** Terrain and objects of the last track that could be built. */
  set course(course: Course) {
    this.#course = course;
    this.#ground = groundImage(course);
    this.draw();
  }

  /** Shows the whole track. */
  fit(): void {
    const { samples } = this.path();
    const xs = samples.map((s) => s.x);
    const zs = samples.map((s) => s.z);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [near, far] = [Math.min(...zs), Math.max(...zs)];
    this.#centerX = (left + right) / 2;
    this.#centerZ = (near + far) / 2;
    const { clientWidth, clientHeight } = this.canvas;
    this.#scale = clamp(
      Math.min(clientWidth / (right - left + 120), clientHeight / (far - near + 120)),
      MIN_SCALE,
      MAX_SCALE,
    );
    this.draw();
  }

  /** Draws once in the next frame, however many times it is called. */
  draw(): void {
    if (this.#queued) return;
    this.#queued = true;
    requestAnimationFrame(() => {
      this.#queued = false;
      this.#paint();
    });
  }

  #toScreen(x: number, z: number): [number, number] {
    return [
      this.canvas.clientWidth / 2 - (x - this.#centerX) * this.#scale,
      this.canvas.clientHeight / 2 - (z - this.#centerZ) * this.#scale,
    ];
  }

  #toWorld(px: number, py: number): [number, number] {
    return [
      this.#centerX - (px - this.canvas.clientWidth / 2) / this.#scale,
      this.#centerZ - (py - this.canvas.clientHeight / 2) / this.#scale,
    ];
  }

  #paint(): void {
    const { canvas } = this;
    const context = canvas.getContext('2d');
    if (!context) return;
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    context.scale(ratio, ratio);
    context.fillStyle = '#6f7340';
    context.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    this.#paintCourse(context);
    this.#paintRoad(context);
    this.#paintBuildings(context);
    this.#paintLines(context);
    this.#paintPoints(context);
  }

  #paintCourse(context: CanvasRenderingContext2D): void {
    if (!this.#course || !this.#ground) return;
    const { terrain, scenery } = this.#course;
    const [x, y] = this.#toScreen(terrain.originX, terrain.originZ);
    context.save();
    context.translate(x, y);
    context.scale(-this.#scale * CELL_SIZE, -this.#scale * CELL_SIZE);
    context.drawImage(this.#ground, -0.5, -0.5);
    context.restore();

    const dots = (items: readonly { x: number; z: number }[], color: string, size: number) => {
      context.fillStyle = color;
      const side = Math.max(1.5, size * this.#scale);
      for (const item of items) {
        const [px, py] = this.#toScreen(item.x, item.z);
        context.fillRect(px - side / 2, py - side / 2, side, side);
      }
    };
    dots(scenery.bushes, '#59632a', 1);
    dots(scenery.trees, '#34471f', 3);
    dots(scenery.posts, '#3f2c1f', 0.4);
  }

  #paintRoad(context: CanvasRenderingContext2D): void {
    const path = this.path();
    const { track } = this.document;
    const { samples, spacing } = path;
    context.lineCap = 'round';
    samples.forEach((sample, i) => {
      const next = samples[i + 1];
      if (!next) return;
      context.strokeStyle = ROAD_COLORS[roadSurface(track, i * spacing)];
      context.lineWidth = Math.max(2, sample.halfWidth * 2 * this.#scale);
      context.beginPath();
      context.moveTo(...this.#toScreen(sample.x, sample.z));
      context.lineTo(...this.#toScreen(next.x, next.z));
      context.stroke();
    });
  }

  #paintBuildings(context: CanvasRenderingContext2D): void {
    const { track, selection } = this.document;
    track.buildings.forEach((building, index) => {
      const [x, y] = this.#toScreen(building.x, building.z);
      const selected = selection?.kind === 'building' && selection.index === index;
      context.save();
      context.translate(x, y);
      context.rotate((-building.heading * Math.PI) / 180);
      const width = Math.max(6, building.width * this.#scale);
      const length = Math.max(6, building.length * this.#scale);
      context.fillStyle = '#e0a37c';
      context.strokeStyle = selected ? '#ffffff' : '#2a1a12';
      context.lineWidth = selected ? 3 : 1.5;
      context.fillRect(-width / 2, -length / 2, width, length);
      context.strokeRect(-width / 2, -length / 2, width, length);
      context.restore();
    });
  }

  /** Start, finish, splits and notes of the direction shown. */
  #paintLines(context: CanvasRenderingContext2D): void {
    const { track, direction } = this.document;
    const path = this.path();
    const length = path.length - 2 * track.runOff;
    if (length <= 0) return;
    const place = (progress: number) => {
      const along = progress + track.runOff;
      return path.at(direction === 'forward' ? along : path.length - along);
    };
    const lines: [number, string][] = [
      [0, this.labels.start],
      ...track.splits[direction].map((s, i): [number, string] => [
        s,
        `${this.labels.split} ${i + 1}`,
      ]),
      [length, this.labels.finish],
    ];
    context.font = LABEL_FONT;
    context.textBaseline = 'middle';
    for (const [progress, name] of lines) {
      const { x, z, directionX, directionZ, halfWidth } = place(progress);
      const reach = halfWidth + 8 / this.#scale;
      const from = this.#toScreen(x + directionZ * reach, z - directionX * reach);
      const to = this.#toScreen(x - directionZ * reach, z + directionX * reach);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(...from);
      context.lineTo(...to);
      context.stroke();
      label(context, name, to[0] + 6, to[1], '#1c100a', '#ffffff');
    }
    for (const note of track.notes[direction]) {
      const { x, z } = place(note.at);
      const [px, py] = this.#toScreen(x, z);
      const turn = note.turn === 'none' ? '' : `${this.labels.turns[note.turn]}${note.grade}`;
      const jump = note.details.includes('jump') ? this.labels.jump : '';
      const name = [turn, jump].filter(Boolean).join(' ') || '•';
      label(context, name, px - 30, py - 16, '#ffd9a8', '#1c100a');
    }
  }

  #paintPoints(context: CanvasRenderingContext2D): void {
    const { track, selection } = this.document;
    track.points.forEach((point, index) => {
      const [x, y] = this.#toScreen(point.x, point.z);
      const selected = selection?.kind === 'point' && selection.index === index;
      context.beginPath();
      context.arc(x, y, selected ? 8 : 5, 0, 2 * Math.PI);
      context.fillStyle = selected ? '#ffb45e' : '#fff8ef';
      context.strokeStyle = '#1c100a';
      context.lineWidth = 2;
      context.fill();
      context.stroke();
    });
  }

  /** Point or building under the pointer. Points win, because buildings are larger. */
  #hit(px: number, py: number) {
    const { points, buildings } = this.document.track;
    const near = (item: { x: number; z: number }, radius: number) => {
      const [x, y] = this.#toScreen(item.x, item.z);
      return Math.hypot(x - px, y - py) <= radius;
    };
    const point = points.findIndex((item) => near(item, GRAB));
    if (point >= 0) return { kind: 'point', index: point } as const;
    const building = buildings.findIndex((item) =>
      near(item, Math.max(GRAB, (Math.min(item.width, item.length) / 2) * this.#scale)),
    );
    return building >= 0 ? ({ kind: 'building', index: building } as const) : null;
  }

  #down(event: PointerEvent): void {
    if (event.button !== 0) return;
    const { offsetX: x, offsetY: y } = event;
    if (this.tool !== 'move') {
      this.onAdd(this.tool, ...this.#toWorld(x, y));
      return;
    }
    this.canvas.setPointerCapture(event.pointerId);
    const hit = this.#hit(x, y);
    if (hit) this.document.select(hit);
    this.#drag = { x, y, moved: false, item: hit !== null };
  }

  #move(event: PointerEvent): void {
    const { offsetX: x, offsetY: y } = event;
    this.onHover(...this.#toWorld(x, y));
    const drag = this.#drag;
    if (!drag) return;
    const dx = x - drag.x;
    const dy = y - drag.y;
    // A click with a trembling hand must not move anything.
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (drag.item) {
      const [worldX, worldZ] = this.#toWorld(x, y);
      this.document.edit((track) => {
        const { selection } = this.document;
        const list = selection?.kind === 'building' ? track.buildings : track.points;
        const item = selection && list[selection.index];
        if (item) {
          item.x = Math.round(worldX * 10) / 10;
          item.z = Math.round(worldZ * 10) / 10;
        }
      }, drag.moved);
      drag.moved = true;
    } else {
      this.#centerX += dx / this.#scale;
      this.#centerZ += dy / this.#scale;
      this.#drag = { x, y, moved: true, item: false };
      this.draw();
    }
  }

  #end(): void {
    if (this.#drag && !this.#drag.moved && !this.#drag.item) this.document.select(null);
    this.#drag = null;
  }

  /** Keeps the place under the pointer still. */
  #zoom(event: WheelEvent): void {
    event.preventDefault();
    const [x, z] = this.#toWorld(event.offsetX, event.offsetY);
    this.#scale = clamp(this.#scale * Math.exp(-event.deltaY * 0.0015), MIN_SCALE, MAX_SCALE);
    const [afterX, afterZ] = this.#toWorld(event.offsetX, event.offsetY);
    this.#centerX += x - afterX;
    this.#centerZ += z - afterZ;
    this.draw();
  }
}

function label(
  context: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  background: string,
  color: string,
): void {
  const { width } = context.measureText(name);
  context.fillStyle = background;
  context.fillRect(x - 4, y - 10, width + 8, 20);
  context.fillStyle = color;
  context.fillText(name, x, y);
}

/** Picture of the relief, one pixel per cell: height gives the tone and slope gives the shade. */
function groundImage({ terrain }: Course): HTMLCanvasElement {
  const { columns, rows, heights } = terrain;
  const image = new ImageData(columns, rows);
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const height of heights) {
    low = Math.min(low, height);
    high = Math.max(high, height);
  }
  const range = Math.max(1, high - low);
  heights.forEach((height, i) => {
    const slope = height - (heights[i % columns === 0 ? i : i - 1] ?? height);
    const tone = 0.62 + (0.4 * (height - low)) / range + clamp(slope * 0.9, -0.25, 0.25);
    image.data.set([150 * tone, 148 * tone, 84 * tone, 255], i * 4);
  });
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  canvas.getContext('2d')?.putImageData(image, 0, 0);
  return canvas;
}
