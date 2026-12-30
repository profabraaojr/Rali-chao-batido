import * as THREE from 'three';
import type { VehicleState } from '../vehicle/vehicle';

const WIDTH = 512;
const HEIGHT = 256;
const LAMPS = 16;
/** Share of the limiter at which the driver should change gear. */
const SHIFT_SHARE = 0.93;

/** Display of a competition car: revolutions, gear and speed, drawn only when they change. */
export class DigitalDash {
  readonly #context: CanvasRenderingContext2D;
  readonly #texture: THREE.CanvasTexture;
  #shown = '';

  constructor(
    readonly object: THREE.Object3D,
    private readonly limiterRpm: number,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw the display of the car');
    this.#context = context;
    this.#texture = new THREE.CanvasTexture(canvas);
    this.#texture.colorSpace = THREE.SRGBColorSpace;
    // The model follows glTF, where the first row of a picture is at the top.
    this.#texture.flipY = false;
    const material = new THREE.MeshBasicMaterial({ map: this.#texture, toneMapped: false });
    object.traverse((part) => {
      if (part instanceof THREE.Mesh) part.material = material;
    });
  }

  update({ rpm, gear, forwardSpeed }: VehicleState): void {
    const lit = Math.round((rpm / this.limiterRpm) * LAMPS);
    const speed = Math.round(Math.abs(forwardSpeed) * 3.6);
    const rounded = Math.round(rpm / 100) * 100;
    const shift = rpm > this.limiterRpm * SHIFT_SHARE;
    const shown = `${lit} ${speed} ${rounded} ${gear} ${shift}`;
    if (shown === this.#shown) return;
    this.#shown = shown;

    const c = this.#context;
    c.fillStyle = shift ? '#3a0d06' : '#05080d';
    c.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < LAMPS; i += 1) {
      const color = i < LAMPS * 0.6 ? '#2fd06b' : i < LAMPS * 0.85 ? '#ffc400' : '#ff3b1f';
      c.fillStyle = i < lit ? color : '#1b222c';
      c.fillRect(16 + i * 30, 14, 24, 34);
    }
    this.#write(gear < 0 ? 'R' : String(gear), WIDTH / 2, 236, 210, '#ffffff', 'center');
    this.#write(String(speed), 172, 160, 84, '#ffc400', 'right');
    this.#write('km/h', 172, 206, 32, '#8fa3b8', 'right');
    this.#write(String(rounded), 496, 160, 58, '#7cc4ff', 'right');
    this.#write('rpm', 496, 206, 32, '#8fa3b8', 'right');
    this.#texture.needsUpdate = true;
  }

  #write(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign,
  ): void {
    this.#context.font = `700 ${size}px system-ui, sans-serif`;
    this.#context.textAlign = align;
    this.#context.fillStyle = color;
    this.#context.fillText(text, x, y);
  }
}
