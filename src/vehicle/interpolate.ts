import type { Quat, Vec3 } from '../core/vec';
import type { VehicleState } from './vehicle';

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const mixVec = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  z: mix(a.z, b.z, t),
});

/** Normalised linear interpolation; enough for the tiny rotation of one step. */
function mixRotation(a: Quat, b: Quat, t: number): Quat {
  const sign = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  const q = {
    x: mix(a.x, b.x * sign, t),
    y: mix(a.y, b.y * sign, t),
    z: mix(a.z, b.z * sign, t),
    w: mix(a.w, b.w * sign, t),
  };
  const size = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / size, y: q.y / size, z: q.z / size, w: q.w / size };
}

/** Shortest way between two angles. */
function mixAngle(a: number, b: number, t: number): number {
  const turn = 2 * Math.PI;
  const difference = ((((b - a + Math.PI) % turn) + turn) % turn) - Math.PI;
  return a + difference * t;
}

/** State between two steps, so that motion looks smooth at any frame rate. */
export function interpolate(from: VehicleState, to: VehicleState, t: number): VehicleState {
  return {
    ...to,
    position: mixVec(from.position, to.position, t),
    rotation: mixRotation(from.rotation, to.rotation, t),
    velocity: mixVec(from.velocity, to.velocity, t),
    wheels: to.wheels.map((wheel, index) => {
      const before = from.wheels[index] ?? wheel;
      return {
        ...wheel,
        position: mixVec(before.position, wheel.position, t),
        spin: mixAngle(before.spin, wheel.spin, t),
        steer: mix(before.steer, wheel.steer, t),
      };
    }),
  };
}
