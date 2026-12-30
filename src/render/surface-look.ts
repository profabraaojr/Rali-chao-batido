import { clamp } from '../core/vec';
import type { SurfaceName } from '../terrain/surfaces';

/** What the tyres throw up on each surface. The amounts go from 0 to 1. */
export interface SurfaceLook {
  /** Cloud that stays in the air. */
  dust: number;
  /** Pieces that fly and fall: earth, stones, mud or snow. */
  clods: number;
  /** Low and short mist of water. */
  spray: number;
  /** How dark the trail of a rolling tyre is; a sliding one is darker. */
  trail: number;
  /** How fast the body of the car gets dirty. */
  dirt: number;
  dustColor: number;
  clodColor: number;
}

export const SURFACE_LOOKS: Record<SurfaceName, SurfaceLook> = {
  asphalt: {
    dust: 0,
    clods: 0,
    spray: 0,
    trail: 0,
    dirt: 0,
    dustColor: 0xd8d8d8,
    clodColor: 0x444444,
  },
  packedDirt: {
    dust: 0.8,
    clods: 0.5,
    spray: 0,
    trail: 0.22,
    dirt: 0.6,
    dustColor: 0xc98a5e,
    clodColor: 0x7a3f22,
  },
  gravel: {
    dust: 0.6,
    clods: 1,
    spray: 0,
    trail: 0.2,
    dirt: 0.5,
    dustColor: 0xbfae98,
    clodColor: 0x6d6257,
  },
  wetDirt: {
    dust: 0,
    clods: 1,
    spray: 0.5,
    trail: 0.5,
    dirt: 1,
    dustColor: 0x8a5a3c,
    clodColor: 0x4a2716,
  },
  sand: {
    dust: 1,
    clods: 0.7,
    spray: 0,
    trail: 0.3,
    dirt: 0.5,
    dustColor: 0xdcc08c,
    clodColor: 0xb5945c,
  },
  grass: {
    dust: 0.3,
    clods: 0.7,
    spray: 0,
    trail: 0.3,
    dirt: 0.5,
    dustColor: 0xb39a6a,
    clodColor: 0x4f4a22,
  },
  snow: {
    dust: 0.6,
    clods: 0.8,
    spray: 0,
    trail: 0.3,
    dirt: 0.1,
    dustColor: 0xf2f6fa,
    clodColor: 0xffffff,
  },
  ice: {
    dust: 0,
    clods: 0.1,
    spray: 0,
    trail: 0.06,
    dirt: 0,
    dustColor: 0xffffff,
    clodColor: 0xe6f2ff,
  },
};

/** In the rain there is no dust: the same ground gives mud and water. */
export function lookOf(surface: SurfaceName, wet: boolean): SurfaceLook {
  const look = SURFACE_LOOKS[surface];
  if (!wet || surface === 'snow' || surface === 'ice') return look;
  const { clodColor } = surface === 'packedDirt' ? SURFACE_LOOKS.wetDirt : look;
  return { ...look, dust: 0, spray: 1, clodColor };
}

/** Particles per second. */
export interface Thrown {
  dust: number;
  clods: number;
  spray: number;
}

/**
 * What one wheel throws. `slide` goes from 0 to 1 and `speed` is in m/s. The cloud comes from the
 * rear wheels, which run in the wake of the car.
 */
export function thrownBy(look: SurfaceLook, slide: number, speed: number, rear: boolean): Thrown {
  const pace = clamp(speed / 30, 0, 1);
  return {
    dust: rear ? look.dust * (34 * pace ** 1.5 + 26 * slide * clamp(speed / 4, 0.3, 1)) : 0,
    clods: look.clods * (slide * 40 + clamp((speed - 6) / 28, 0, 1) * (rear ? 16 : 6)),
    spray: look.spray * (rear ? 64 : 24) * pace,
  };
}
