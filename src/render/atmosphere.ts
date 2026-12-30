import type { TimeOfDay, VegetationKind, Weather } from '../track/track';

/** Sky, fog and sunlight. Nothing is drawn beyond the fog, so a shorter one is also faster. */
export interface Atmosphere {
  /** Sky and fog have the same colour, so that the end of the map cannot be seen. */
  sky: number;
  /** Where the fog starts and where it hides everything, in metres. */
  fog: readonly [near: number, far: number];
  /** How far the camera sees, when more than the fog: for what stands on the horizon. */
  far?: number;
  sun: { color: number; intensity: number; direction: readonly [number, number, number] };
  /** Light of the sky, from above, and its reflection on the ground. */
  ambient: { above: number; below: number; intensity: number };
}

const LIGHT: Record<TimeOfDay, Omit<Atmosphere, 'fog'>> = {
  morning: {
    sky: 0xd3d6d2,
    sun: { color: 0xffe2bd, intensity: 2.3, direction: [-60, 38, 30] },
    ambient: { above: 0xdfe6ea, below: 0x7a4a34, intensity: 1.7 },
  },
  day: {
    sky: 0xa9c4d6,
    sun: { color: 0xfff0d8, intensity: 3, direction: [40, 60, 20] },
    ambient: { above: 0xcfe3f2, below: 0x7a3b20, intensity: 1.5 },
  },
  evening: {
    sky: 0xe0b48c,
    sun: { color: 0xffb36b, intensity: 2.7, direction: [62, 32, -20] },
    ambient: { above: 0xe6cdb8, below: 0x7a3b20, intensity: 1.3 },
  },
};

/** At rally speed the driver needs to see at least six seconds ahead, about 200 metres. */
const FOG: Record<VegetationKind, Record<TimeOfDay, Atmosphere['fog']>> = {
  cerrado: { morning: [50, 380], day: [110, 520], evening: [80, 450] },
  cane: { morning: [40, 320], day: [90, 420], evening: [70, 370] },
  forest: { morning: [20, 210], day: [40, 290], evening: [30, 240] },
};

/** Clouds cover the sun: less contrast, grey sky and less to see far away. */
const OVERCAST: Record<TimeOfDay, Omit<Atmosphere, 'fog'>> = {
  morning: {
    sky: 0xb4bbbd,
    sun: { ...LIGHT.morning.sun, color: 0xe9edf0, intensity: 0.7 },
    ambient: { above: 0xd3dce0, below: 0x6b4c3c, intensity: 2.1 },
  },
  day: {
    sky: 0xa3adb3,
    sun: { ...LIGHT.day.sun, color: 0xe9edf0, intensity: 0.9 },
    ambient: { above: 0xd0dbe2, below: 0x6b4c3c, intensity: 2.2 },
  },
  evening: {
    sky: 0x9a9698,
    sun: { ...LIGHT.evening.sun, color: 0xf0d9c4, intensity: 0.7 },
    ambient: { above: 0xc9c6c8, below: 0x6b4c3c, intensity: 1.9 },
  },
};
/** The rain still leaves 200 metres to drive. */
const RAIN_FOG = 0.75;
const SHORTEST_FOG = 200;

export function atmosphereOf(
  place: VegetationKind = 'cerrado',
  time: TimeOfDay = 'day',
  weather: Weather = 'dry',
): Atmosphere {
  const [near, far] = FOG[place][time];
  if (weather === 'dry') return { ...LIGHT[time], fog: [near, far] };
  return {
    ...OVERCAST[time],
    fog: [near * RAIN_FOG, Math.max(SHORTEST_FOG, far * RAIN_FOG)],
  };
}

/** Proving ground: clear day, seen up to the mountains. */
export const OPEN_AIR: Atmosphere = { ...LIGHT.day, sky: 0xbcd2e2, fog: [250, 1500] };

/** Workshop: dark walls around and strong lamps on the car. */
export const STUDIO: Atmosphere = {
  sky: 0x1b1512,
  fog: [18, 70],
  sun: { color: 0xfff4e4, intensity: 3.2, direction: [30, 55, 40] },
  ambient: { above: 0xfff1dd, below: 0x4a3426, intensity: 1.8 },
};

/** Open view. */
export const CLEAR: Atmosphere = { ...LIGHT.day, fog: [150, 900] };
