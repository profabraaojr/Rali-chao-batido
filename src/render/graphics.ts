/*
 * How much is drawn. The high level is the whole game; the others give up what costs most on a
 * telephone. Nothing that the car can hit is ever left out, so times stay comparable.
 */

export const LEVELS = ['low', 'medium', 'high'] as const;
export type Level = (typeof LEVELS)[number];

export interface Graphics {
  resolution: Level;
  shadows: Level;
  distance: Level;
  vegetation: Level;
  particles: Level;
  /** The car mirrored by the floor of the garage. */
  reflection: boolean;
  /** Blur of the edges at high speed. */
  blur: boolean;
}

export const PRESETS: Record<Level, Graphics> = {
  low: {
    resolution: 'low',
    shadows: 'low',
    distance: 'low',
    vegetation: 'low',
    particles: 'low',
    reflection: false,
    blur: false,
  },
  medium: {
    resolution: 'medium',
    shadows: 'medium',
    distance: 'medium',
    vegetation: 'medium',
    particles: 'medium',
    reflection: true,
    blur: true,
  },
  high: {
    resolution: 'high',
    shadows: 'high',
    distance: 'high',
    vegetation: 'high',
    particles: 'high',
    reflection: true,
    blur: true,
  },
};

/** Largest pixels of the screen for each point of the page. */
export const PIXEL_RATIO: Record<Level, number> = { low: 0.85, medium: 1.15, high: 1.5 };
/** Side of the shadow image, in pixels; 0 draws no shadow. */
export const SHADOW_MAP: Record<Level, number> = { low: 0, medium: 512, high: 1024 };
/** Part of the distance of the fog. */
export const SIGHT: Record<Level, number> = { low: 0.6, medium: 0.8, high: 1 };
/** Part of the plants that are only scenery, and of the dust, mud and rain. */
export const SHARE: Record<Level, number> = { low: 0.3, medium: 0.6, high: 1 };

/** A driver needs to see this far ahead, in metres, whatever the level. */
const SHORTEST_SIGHT = 200;

/** End of the fog at a level. Closed places, which end nearer, are not changed. */
export function sightAt(far: number, level: Level): number {
  return Math.max(Math.min(SHORTEST_SIGHT, far), far * SIGHT[level]);
}

/** The preset that the choices are, or null when the player mixed them. */
export function presetOf(graphics: Graphics): Level | null {
  const same = (level: Level) =>
    (Object.keys(PRESETS[level]) as (keyof Graphics)[]).every(
      (key) => PRESETS[level][key] === graphics[key],
    );
  return LEVELS.find(same) ?? null;
}

/** What is read while the game runs by the parts that draw. Set by the view. */
export const detail = { particles: 1, reflection: true };
