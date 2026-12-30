import * as THREE from 'three';
import { clamp } from '../core/vec';
import { SURFACES } from '../terrain/surfaces';
import type { VehicleState, WheelState } from '../vehicle/vehicle';
import { SURFACE_LOOKS } from './surface-look';

/** Dust, flying earth and tyre marks of one car. Two draw calls, whatever the amount. */
export class DrivingEffects {
  readonly group = new THREE.Group();
  readonly #particles = new Particles();
  readonly #marks: TyreMarks;
  /** Fractions of a particle left from the previous frame, per wheel and kind. */
  readonly #owed = new Float32Array(8);
  readonly #place = new THREE.Vector3();
  readonly #rotation = new THREE.Quaternion();

  constructor(private readonly wheel: { radius: number; width: number }) {
    this.#marks = new TyreMarks(wheel.width);
    this.group.add(this.#marks.mesh, this.#particles.points);
  }

  /** Forgets the last position, for when the car is moved. */
  cut(): void {
    this.#marks.lift();
  }

  update(state: VehicleState, elapsedSeconds: number): void {
    const { position, rotation, velocity, wheels, forwardSpeed } = state;
    this.#rotation.set(rotation.x, rotation.y, rotation.z, rotation.w);
    if (elapsedSeconds > 0) {
      wheels.forEach((wheel, index) => {
        if (!wheel.surface || wheel.load <= 0) {
          this.#marks.lift(index);
          return;
        }
        this.#place
          .set(wheel.position.x, wheel.position.y - this.wheel.radius, wheel.position.z)
          .applyQuaternion(this.#rotation)
          .add(position);
        const slide = slideShare(wheel);
        const { trail } = SURFACE_LOOKS[wheel.surface];
        this.#marks.roll(index, this.#place, Math.min(0.55, trail * 0.7 + slide * 0.4));
        this.#throw(wheel, index, slide, Math.abs(forwardSpeed), velocity, elapsedSeconds);
      });
    }
    this.#particles.update(elapsedSeconds);
  }

  #throw(
    { surface }: WheelState,
    index: number,
    slide: number,
    speed: number,
    velocity: VehicleState['velocity'],
    elapsedSeconds: number,
  ): void {
    if (!surface) return;
    const look = SURFACE_LOOKS[surface];
    // The cloud comes from the rear wheels, which run in the wake of the car.
    const rear = index >= 2;
    const dustRate = rear ? look.dust * (clamp(speed / 28, 0, 1) * 26 + slide * 22) : 0;
    const clodRate = look.clods * (slide * 34 + clamp((speed - 8) / 30, 0, 1) * (rear ? 9 : 4));
    // Asphalt gives smoke, and only when the tyre slides.
    const smokeRate = surface === 'asphalt' ? Math.max(0, slide - 0.3) * 30 : 0;
    const kinds = [
      { rate: dustRate + smokeRate, clod: false, color: look.dustColor },
      { rate: clodRate, clod: true, color: look.clodColor },
    ];
    kinds.forEach(({ rate, clod, color }, kind) => {
      const slot = index * 2 + kind;
      let owed = Math.min(6, (this.#owed[slot] ?? 0) + rate * elapsedSeconds);
      for (; owed >= 1; owed -= 1) this.#particles.add(this.#place, velocity, color, clod);
      this.#owed[slot] = owed;
    });
  }
}

/** 0 while the tyre grips, 1 when it slides completely. */
export function slideShare({ surface, slipRatio, slipAngle }: WheelState): number {
  if (!surface) return 0;
  const slip = Math.hypot(slipRatio, Math.tan(slipAngle)) / SURFACES[surface].peakSlip;
  return clamp((slip - 0.7) / 1.8, 0, 1);
}

const PARTICLES = 420;
const GRAVITY = 9.81;

/** Fixed set of particles; a new one takes the place of the oldest. */
class Particles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly #places = new Float32Array(PARTICLES * 3);
  readonly #colors = new Float32Array(PARTICLES * 3);
  /** Size in metres and opacity. */
  readonly #looks = new Float32Array(PARTICLES * 2);
  readonly #speeds = new Float32Array(PARTICLES * 3);
  readonly #ages = new Float32Array(PARTICLES).fill(1);
  readonly #lives = new Float32Array(PARTICLES).fill(1);
  readonly #clods = new Uint8Array(PARTICLES);
  readonly #color = new THREE.Color();
  #next = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    for (const [name, data, size] of [
      ['position', this.#places, 3],
      ['color', this.#colors, 3],
      ['look', this.#looks, 2],
    ] as const) {
      geometry.setAttribute(
        name,
        new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage),
      );
    }
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { height: { value: 720 } }]),
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      const height = material.uniforms.height;
      if (height) height.value = renderer.getDrawingBufferSize(size).y;
    };
  }

  add(place: THREE.Vector3, car: VehicleState['velocity'], color: number, clod: boolean): void {
    const i = this.#next;
    this.#next = (i + 1) % PARTICLES;
    const spread = (size: number) => (Math.random() - 0.5) * size;
    this.#places.set(
      [place.x + spread(0.3), place.y + (clod ? 0.08 : 0.25), place.z + spread(0.3)],
      i * 3,
    );
    // Clods leave the tread against the travel; dust is dragged along for a moment.
    const carried = clod ? 0.35 : 0.22;
    const wide = clod ? 2.6 : 1.2;
    this.#speeds.set(
      [
        car.x * carried + spread(wide),
        clod ? 1.5 + Math.random() * 3 : 0.4 + Math.random() * 0.7,
        car.z * carried + spread(wide),
      ],
      i * 3,
    );
    this.#color.set(color).multiplyScalar(0.85 + Math.random() * 0.25);
    this.#color.toArray(this.#colors, i * 3);
    this.#ages[i] = 0;
    this.#lives[i] = clod ? 0.7 + Math.random() * 0.4 : 1.6 + Math.random() * 1.2;
    this.#clods[i] = clod ? 1 : 0;
  }

  update(elapsedSeconds: number): void {
    const drag = Math.exp(-1.8 * elapsedSeconds);
    for (let i = 0; i < PARTICLES; i += 1) {
      const life = this.#lives[i] ?? 1;
      const age = (this.#ages[i] ?? life) + elapsedSeconds;
      this.#ages[i] = age;
      const share = age / life;
      if (share >= 1) {
        this.#looks[i * 2 + 1] = 0;
        continue;
      }
      const clod = this.#clods[i] === 1;
      for (let axis = 0; axis < 3; axis += 1) {
        const k = i * 3 + axis;
        let speed = this.#speeds[k] ?? 0;
        if (clod) speed -= axis === 1 ? GRAVITY * elapsedSeconds : 0;
        else speed *= drag;
        this.#speeds[k] = speed;
        this.#places[k] = (this.#places[k] ?? 0) + speed * elapsedSeconds;
      }
      this.#looks[i * 2] = clod ? 0.07 : 0.5 + 2.6 * Math.sqrt(share);
      this.#looks[i * 2 + 1] = clod ? 1 - share ** 4 : 0.34 * (1 - share) * Math.min(1, share * 12);
    }
    for (const attribute of Object.values(this.points.geometry.attributes)) {
      if (attribute instanceof THREE.BufferAttribute) attribute.needsUpdate = true;
    }
  }
}

const PARTICLE_VERTEX = `
attribute vec3 color;
attribute vec2 look;
uniform float height;
varying vec3 vColor;
varying float vAlpha;
varying float vSoft;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = look.y > 0.0 ? clamp(look.x * projectionMatrix[1][1] * height * 0.5 / max(-mvPosition.z, 0.1), 1.0, height * 0.6) : 0.0;
  vColor = color;
  // Dust right in front of the lens would hide the road.
  vAlpha = look.y * smoothstep(0.6, 2.5, -mvPosition.z);
  vSoft = step(0.2, look.x);
  #include <fog_vertex>
}`;

const PARTICLE_FRAGMENT = `
varying vec3 vColor;
varying float vAlpha;
varying float vSoft;
#include <fog_pars_fragment>
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = vAlpha * mix(step(d, 0.9), exp(-3.0 * d * d) * smoothstep(1.0, 0.7, d), vSoft);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vColor, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const MARKS = 1400;
/** Length of each piece, and height above the ground that keeps it visible. */
const MARK_LENGTH = 0.4;
const MARK_HEIGHT = 0.018;

/** Dark strips behind the tyres. The oldest piece gives its place to a new one. */
class TyreMarks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  readonly #places = new Float32Array(MARKS * 12);
  readonly #colors = new Float32Array(MARKS * 16);
  readonly #last = [0, 1, 2, 3].map(() => ({
    down: false,
    place: new THREE.Vector3(),
    left: new THREE.Vector3(),
    right: new THREE.Vector3(),
    dark: 0,
  }));
  readonly #across = new THREE.Vector3();
  #next = 0;

  constructor(private readonly width: number) {
    const geometry = new THREE.BufferGeometry();
    const attribute = (data: Float32Array, size: number) =>
      new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', attribute(this.#places, 3));
    geometry.setAttribute('color', attribute(this.#colors, 4));
    const index = new Uint16Array(MARKS * 6);
    for (let i = 0; i < MARKS; i += 1) {
      index.set(
        [0, 1, 2, 2, 1, 3].map((corner) => i * 4 + corner),
        i * 6,
      );
    }
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: 0x2a1408,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /** The wheel left the ground, or all of them when there is no index. */
  lift(index?: number): void {
    this.#last.forEach((last, i) => {
      if (index === undefined || index === i) last.down = false;
    });
  }

  roll(index: number, place: THREE.Vector3, dark: number): void {
    const last = this.#last[index];
    if (!last) return;
    if (!last.down) {
      last.down = true;
      last.place.copy(place);
      last.dark = 0;
      last.left.copy(place).setY(place.y + MARK_HEIGHT);
      last.right.copy(last.left);
      return;
    }
    const across = this.#across.subVectors(place, last.place);
    const length = across.length();
    if (length < MARK_LENGTH) return;
    // From the direction of travel to the left of it, on the ground.
    across
      .set(across.z, 0, -across.x)
      .normalize()
      .multiplyScalar(this.width / 2);
    const i = this.#next;
    this.#next = (i + 1) % MARKS;
    last.left.toArray(this.#places, i * 12);
    last.right.toArray(this.#places, i * 12 + 3);
    last.left
      .copy(place)
      .add(across)
      .setY(place.y + MARK_HEIGHT);
    last.right
      .copy(place)
      .sub(across)
      .setY(place.y + MARK_HEIGHT);
    last.left.toArray(this.#places, i * 12 + 6);
    last.right.toArray(this.#places, i * 12 + 9);
    for (let corner = 0; corner < 4; corner += 1) {
      this.#colors.set([1, 1, 1, corner < 2 ? last.dark : dark], i * 16 + corner * 4);
    }
    last.place.copy(place);
    last.dark = dark;
    for (const [name, size] of [
      ['position', 12],
      ['color', 16],
    ] as const) {
      const attribute = this.mesh.geometry.getAttribute(name);
      if (!(attribute instanceof THREE.BufferAttribute)) continue;
      attribute.addUpdateRange(i * size, size);
      attribute.needsUpdate = true;
    }
  }
}
