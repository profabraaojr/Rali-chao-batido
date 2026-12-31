import * as THREE from 'three';
import { clamp } from '../core/vec';
import { SURFACES } from '../terrain/surfaces';
import type { VehicleState, WheelState } from '../vehicle/vehicle';
import { CLEAR } from './atmosphere';
import { detail } from './graphics';
import { lookOf, thrownBy } from './surface-look';

/** Weather in which the car runs, for what it throws up. */
export interface Air {
  wet: boolean;
  /** Colour of the sky, which tints the dust. */
  sky: number;
}

const KINDS = ['dust', 'clods', 'spray', 'smoke'] as const;
type Kind = (typeof KINDS)[number];

/** Dust, flying earth and tyre marks of one car. Two draw calls, whatever the amount. */
export class DrivingEffects {
  readonly group = new THREE.Group();
  readonly #particles = new Particles();
  readonly #tint = new THREE.Color();
  readonly #marks: TyreMarks;
  /** Fractions of a particle left from the previous frame, per wheel and kind. */
  readonly #owed = new Float32Array(4 * KINDS.length);
  readonly #place = new THREE.Vector3();
  readonly #color = new THREE.Color();
  readonly #rotation = new THREE.Quaternion();

  constructor(
    private readonly wheel: { radius: number; width: number },
    private readonly air: Air = { wet: false, sky: CLEAR.sky },
  ) {
    this.#tint.set(air.sky);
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
        const { trail } = lookOf(wheel.surface, this.air.wet);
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
    const look = lookOf(surface, this.air.wet);
    const rates: Record<Kind, number> = {
      ...thrownBy(look, slide, speed, index >= 2),
      // Asphalt gives smoke, and only when the tyre slides.
      smoke: surface === 'asphalt' && !this.air.wet ? Math.max(0, slide - 0.3) * 30 : 0,
    };
    KINDS.forEach((kind, k) => {
      const slot = index * KINDS.length + k;
      let owed = Math.min(
        6,
        (this.#owed[slot] ?? 0) + rates[kind] * detail.particles * elapsedSeconds,
      );
      for (; owed >= 1; owed -= 1) {
        this.#color.set(kind === 'clods' ? look.clodColor : look.dustColor);
        if (kind === 'spray') this.#color.setScalar(1).lerp(this.#tint, 0.8);
        else if (kind === 'dust') this.#color.lerp(this.#tint, 0.15);
        this.#particles.add(this.#place, velocity, this.#color, kind);
      }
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

const PARTICLES = 640;
const GRAVITY = 9.81;

/** How each kind is born, lives and disappears. Pairs are limits of a random value. */
interface Behaviour {
  life: [number, number];
  /** Upward speed, in m/s, and part of the speed of the car that it keeps. */
  rise: [number, number];
  carried: number;
  /** Sideways speed, in m/s. */
  spread: number;
  /** Size in metres when it is born, and how much it grows. */
  size: [number, number];
  growth: number;
  opacity: number;
  /** Solid pieces fall and bounce; the others float and slow down. */
  solid: boolean;
}

const BEHAVIOURS: Record<Kind, Behaviour> = {
  dust: {
    life: [2, 3.4],
    rise: [0.4, 1.1],
    carried: 0.4,
    spread: 1.4,
    size: [0.7, 1],
    growth: 3.4,
    opacity: 0.5,
    solid: false,
  },
  smoke: {
    life: [1.2, 2.2],
    rise: [0.4, 1],
    carried: 0.15,
    spread: 1,
    size: [0.4, 0.6],
    growth: 2.2,
    opacity: 0.3,
    solid: false,
  },
  spray: {
    life: [0.35, 0.7],
    rise: [0.8, 1.9],
    carried: 0.55,
    spread: 1.8,
    size: [0.35, 0.6],
    growth: 1.6,
    opacity: 0.28,
    solid: false,
  },
  // Stones leave the tread against the travel, much slower than the car.
  clods: {
    life: [0.8, 1.4],
    rise: [1.4, 4.6],
    carried: 0.5,
    spread: 2.8,
    size: [0.05, 0.14],
    growth: 0,
    opacity: 1,
    solid: true,
  },
};

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/** Fixed set of particles; a new one takes the place of the oldest. */
class Particles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly #places = new Float32Array(PARTICLES * 3);
  readonly #colors = new Float32Array(PARTICLES * 3);
  /** Size in metres, opacity, turn in radians, and 1 for the soft ones. */
  readonly #looks = new Float32Array(PARTICLES * 4);
  readonly #speeds = new Float32Array(PARTICLES * 3);
  readonly #ages = new Float32Array(PARTICLES).fill(1);
  readonly #lives = new Float32Array(PARTICLES).fill(1);
  readonly #sizes = new Float32Array(PARTICLES);
  /** Height of the ground where the particle was born. */
  readonly #grounds = new Float32Array(PARTICLES);
  readonly #kinds = new Array<Kind>(PARTICLES).fill('dust');
  #next = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    for (const [name, data, size] of [
      ['position', this.#places, 3],
      ['color', this.#colors, 3],
      ['look', this.#looks, 4],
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

  add(place: THREE.Vector3, car: VehicleState['velocity'], color: THREE.Color, kind: Kind): void {
    const i = this.#next;
    this.#next = (i + 1) % PARTICLES;
    const { life, rise, carried, spread, size, solid } = BEHAVIOURS[kind];
    const aside = (width: number) => (Math.random() - 0.5) * width;
    this.#places.set(
      [place.x + aside(0.3), place.y + (solid ? 0.08 : 0.2), place.z + aside(0.3)],
      i * 3,
    );
    this.#speeds.set(
      [car.x * carried + aside(spread), between(rise), car.z * carried + aside(spread)],
      i * 3,
    );
    color.multiplyScalar(0.8 + Math.random() * 0.32).toArray(this.#colors, i * 3);
    this.#ages[i] = 0;
    this.#lives[i] = between(life);
    this.#sizes[i] = between(size);
    this.#grounds[i] = place.y;
    this.#kinds[i] = kind;
    this.#looks.set([0, 0, Math.random() * Math.PI * 2, solid ? 0 : 1], i * 4);
  }

  update(elapsedSeconds: number): void {
    const drag = Math.exp(-1.8 * elapsedSeconds);
    for (let i = 0; i < PARTICLES; i += 1) {
      const life = this.#lives[i] ?? 1;
      const age = (this.#ages[i] ?? life) + elapsedSeconds;
      this.#ages[i] = age;
      const share = age / life;
      const look = i * 4;
      if (share >= 1) {
        this.#looks[look + 1] = 0;
        continue;
      }
      const { solid, growth, opacity } = BEHAVIOURS[this.#kinds[i] ?? 'dust'];
      if (solid) this.#fall(i, elapsedSeconds);
      for (let k = i * 3; k < i * 3 + 3; k += 1) {
        if (!solid) this.#speeds[k] = (this.#speeds[k] ?? 0) * drag;
        this.#places[k] = (this.#places[k] ?? 0) + (this.#speeds[k] ?? 0) * elapsedSeconds;
      }
      this.#looks[look] = (this.#sizes[i] ?? 0) + growth * Math.sqrt(share);
      this.#looks[look + 1] = solid
        ? 1 - share ** 4
        : opacity * (1 - share) ** 1.5 * Math.min(1, age * 12);
      this.#looks[look + 2] = (this.#looks[look + 2] ?? 0) + elapsedSeconds * (solid ? 14 : 0.3);
    }
    for (const attribute of Object.values(this.points.geometry.attributes)) {
      if (attribute instanceof THREE.BufferAttribute) attribute.needsUpdate = true;
    }
  }

  /** Gravity, and a short bounce when the stone meets the ground. */
  #fall(i: number, elapsedSeconds: number): void {
    const [x, y, z] = [i * 3, i * 3 + 1, i * 3 + 2];
    const speed = (this.#speeds[y] ?? 0) - GRAVITY * elapsedSeconds;
    const ground = this.#grounds[i] ?? 0;
    if (speed < 0 && (this.#places[y] ?? 0) <= ground) {
      this.#places[y] = ground;
      this.#speeds[x] = (this.#speeds[x] ?? 0) * 0.55;
      this.#speeds[y] = speed * -0.35;
      this.#speeds[z] = (this.#speeds[z] ?? 0) * 0.55;
    } else this.#speeds[y] = speed;
  }
}

const PARTICLE_VERTEX = `
attribute vec3 color;
attribute vec4 look;
uniform float height;
varying vec3 vColor;
varying float vAlpha;
varying float vSoft;
varying float vTurn;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = look.y > 0.0 ? clamp(look.x * projectionMatrix[1][1] * height * 0.5 / max(-mvPosition.z, 0.1), 1.0, height * 0.5) : 0.0;
  vColor = color;
  // Dust right in front of the lens would hide the road.
  vAlpha = look.y * smoothstep(0.6, 2.5, -mvPosition.z);
  vSoft = look.w;
  vTurn = look.z;
  #include <fog_vertex>
}`;

const PARTICLE_FRAGMENT = `
varying vec3 vColor;
varying float vAlpha;
varying float vSoft;
varying float vTurn;
#include <fog_pars_fragment>
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  p = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * p;
  float d = length(p);
  // Clouds have uneven edges; stones are angular, with a lighter side.
  float angle = atan(p.y, p.x);
  float uneven = d * (1.0 + 0.16 * sin(angle * 3.0) + 0.1 * sin(angle * 5.0 + 1.7));
  float cloud = exp(-3.0 * uneven * uneven) * smoothstep(1.0, 0.65, d);
  float stone = step(max(abs(p.x) + 0.35 * p.y, abs(p.y) * 1.25 + 0.3 * abs(p.x)), 0.68);
  float alpha = vAlpha * mix(stone, cloud, vSoft);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vColor * mix(0.75 + 0.5 * step(0.0, p.x + p.y), 1.0, vSoft), alpha);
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
