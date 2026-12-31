import { ramp } from '../core/vec';

/** Share of the stage where the rain of a changing day starts, and where it is at its strongest. */
const STARTS = 0.25;
const HEAVY = 0.55;
/** From this wetness the earth is mud. */
export const MUDDY = 0.5;

/** Wetness of a changing day, from 0 to 1, at a share of the stage already driven. */
export const changingWetness = (share: number): number => ramp(share, STARTS, HEAVY);
