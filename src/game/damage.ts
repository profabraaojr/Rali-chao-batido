import { clamp } from '../core/vec';

/*
 * What a crash leaves on the player's car. It is only seen: it never changes how the car drives,
 * so that times stay comparable.
 */

/** A dented place, in the coordinates of the car: +Z forward, +X left. */
export interface Dent {
  x: number;
  y: number;
  z: number;
  depth: number;
}

export interface Damage {
  dents: readonly Dent[];
  /** Sum of the blows received on the front and on the rear. */
  front: number;
  rear: number;
  total: number;
}

export const MOST_DENTS = 6;
/** Change of speed in one step of the simulation, in m/s, that already marks the body. */
const LIGHT = 1.2;
/** And the one that gives the deepest mark. */
const HEAVY = 7;
/** Half width and half length of the body, and the height of the marks, in metres. */
const HALF_WIDTH = 0.85;
const HALF_LENGTH = 1.9;
const HEIGHT = 0.68;
/** Blows closer than this deepen the same dent. */
const SAME_PLACE = 0.6;
const DEEPEST = 0.22;

export const noDamage = (): Damage => ({ dents: [], front: 0, rear: 0, total: 0 });

type Vector = { x: number; y: number; z: number };

/**
 * Damage after one step, from the speeds before and after it. A blow changes the speed at once,
 * and the obstacle was on the side that the car was pushed away from. Landings, which are up and
 * down, leave no mark.
 */
export function damageFrom(
  damage: Damage,
  before: Vector,
  after: Vector,
  rotation: Vector & { w: number },
): Damage {
  const change = Math.hypot(after.x - before.x, after.z - before.z);
  if (change < LIGHT) return damage;
  const strength = clamp((change - LIGHT) / (HEAVY - LIGHT), 0.1, 1);
  const { x, z } = toCar({ x: before.x - after.x, y: 0, z: before.z - after.z }, rotation);
  const length = Math.hypot(x, z);
  if (length < 1e-6) return damage;
  // Where that direction leaves the box of the body.
  const reach = Math.min(HALF_WIDTH / Math.abs(x || 1e-9), HALF_LENGTH / Math.abs(z || 1e-9));
  const at = { x: x * reach, y: HEIGHT, z: z * reach };

  const dents = damage.dents.map((dent) => ({ ...dent }));
  const near = dents.find((dent) => Math.hypot(dent.x - at.x, dent.z - at.z) < SAME_PLACE);
  if (near) near.depth = Math.min(DEEPEST, near.depth + strength * 0.08);
  else {
    // A car already full of marks keeps the deepest ones.
    if (dents.length === MOST_DENTS) {
      dents.sort((a, b) => b.depth - a.depth).pop();
    }
    dents.push({ ...at, depth: 0.04 + strength * 0.14 });
  }
  const along = z / length;
  return {
    dents,
    front: damage.front + (along > 0.5 ? strength : 0),
    rear: damage.rear + (along < -0.5 ? strength : 0),
    total: damage.total + strength,
  };
}

export type DamageLevel = 'light' | 'medium' | 'heavy';

/** How the damage is told to the driver, or null when there is none. */
export function damageLevel({ total }: Damage): DamageLevel | null {
  if (total === 0) return null;
  return total < 0.6 ? 'light' : total < 1.8 ? 'medium' : 'heavy';
}

/** A direction of the world seen from the car: the rotation the other way round. */
function toCar(v: Vector, q: Vector & { w: number }): Vector {
  const x = -q.x;
  const y = -q.y;
  const z = -q.z;
  const tx = 2 * (y * v.z - z * v.y);
  const ty = 2 * (z * v.x - x * v.z);
  const tz = 2 * (x * v.y - y * v.x);
  return {
    x: v.x + q.w * tx + y * tz - z * ty,
    y: v.y + q.w * ty + z * tx - x * tz,
    z: v.z + q.w * tz + x * ty - y * tx,
  };
}
