import type { SurfaceName } from '../terrain/surfaces';

/** What the tyres throw up on each surface. The amounts go from 0 to 1. */
export interface SurfaceLook {
  /** Cloud that stays in the air. */
  dust: number;
  /** Pieces that fly and fall: earth, stones, mud or snow. */
  clods: number;
  /** How dark the trail of a rolling tyre is; a sliding one is darker. */
  trail: number;
  /** How fast the body of the car gets dirty. */
  dirt: number;
  dustColor: number;
  clodColor: number;
}

export const SURFACE_LOOKS: Record<SurfaceName, SurfaceLook> = {
  asphalt: { dust: 0, clods: 0, trail: 0, dirt: 0, dustColor: 0xd8d8d8, clodColor: 0x444444 },
  packedDirt: {
    dust: 0.8,
    clods: 0.5,
    trail: 0.22,
    dirt: 0.6,
    dustColor: 0xc98a5e,
    clodColor: 0x7a3f22,
  },
  gravel: {
    dust: 0.6,
    clods: 1,
    trail: 0.2,
    dirt: 0.5,
    dustColor: 0xbfae98,
    clodColor: 0x6d6257,
  },
  wetDirt: {
    dust: 0,
    clods: 1,
    trail: 0.5,
    dirt: 1,
    dustColor: 0x8a5a3c,
    clodColor: 0x4a2716,
  },
  sand: { dust: 1, clods: 0.7, trail: 0.3, dirt: 0.5, dustColor: 0xdcc08c, clodColor: 0xb5945c },
  grass: {
    dust: 0.3,
    clods: 0.7,
    trail: 0.3,
    dirt: 0.5,
    dustColor: 0xb39a6a,
    clodColor: 0x4f4a22,
  },
  snow: { dust: 0.6, clods: 0.8, trail: 0.3, dirt: 0.1, dustColor: 0xf2f6fa, clodColor: 0xffffff },
  ice: { dust: 0, clods: 0.1, trail: 0.06, dirt: 0, dustColor: 0xffffff, clodColor: 0xe6f2ff },
};
