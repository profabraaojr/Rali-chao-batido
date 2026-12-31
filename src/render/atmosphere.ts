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
  /** The painted sky: its colour overhead and midway, the clouds and the disc of the sun. */
  dome?: Dome;
}

export interface Dome {
  top: string;
  middle: string;
  /** Red, green and blue of the lit side of the clouds. */
  cloud: string;
  /** How much of the sky the clouds take, from 0 to 1. */
  cover: number;
  sun?: string;
}

const BLUE_SKY: Dome = { top: '#1f5fb8', middle: '#5b9bdc', cloud: '255,255,255', cover: 0.5 };
const GREY_SKY: Dome = { top: '#5d6a74', middle: '#8a949b', cloud: '190,196,202', cover: 1 };

const LIGHT: Record<TimeOfDay, Omit<Atmosphere, 'fog'>> = {
  dawn: {
    sky: 0xe3b7a8,
    sun: { color: 0xffc7a0, intensity: 1.7, direction: [-70, 14, 25] },
    ambient: { above: 0xd9c9da, below: 0x6a4034, intensity: 1.7 },
    dome: { top: '#3d5a98', middle: '#8f86b4', cloud: '255,196,176', cover: 0.5, sun: '#ffe0b8' },
  },
  morning: {
    dome: { ...BLUE_SKY, top: '#4a7cc0', middle: '#9cc0e0', sun: '#fff4dc' },
    sky: 0xd3d6d2,
    sun: { color: 0xffe2bd, intensity: 2.3, direction: [-60, 38, 30] },
    ambient: { above: 0xdfe6ea, below: 0x7a4a34, intensity: 1.7 },
  },
  day: {
    dome: { ...BLUE_SKY, sun: '#fffbe8' },
    sky: 0xa9c4d6,
    sun: { color: 0xfff0d8, intensity: 3, direction: [40, 60, 20] },
    ambient: { above: 0xcfe3f2, below: 0x7a3b20, intensity: 1.5 },
  },
  sunset: {
    sky: 0xf09a55,
    sun: { color: 0xff8a3c, intensity: 2.6, direction: [70, 11, -18] },
    ambient: { above: 0xd9a58c, below: 0x6b3020, intensity: 1.35 },
    dome: { top: '#35406e', middle: '#c25c62', cloud: '255,158,72', cover: 0.75, sun: '#fff0b0' },
  },
  dusk: {
    sky: 0x8a6474,
    sun: { color: 0xc98a86, intensity: 0.9, direction: [70, 9, -20] },
    ambient: { above: 0x9a92b8, below: 0x4a2c2c, intensity: 1.7 },
    dome: { top: '#1a2148', middle: '#4d4670', cloud: '214,128,120', cover: 0.55, sun: '#ffb088' },
  },
  evening: {
    dome: { top: '#3f66a8', middle: '#b99a98', cloud: '255,214,170', cover: 0.6, sun: '#ffe6b0' },
    sky: 0xe0b48c,
    sun: { color: 0xffb36b, intensity: 2.7, direction: [62, 32, -20] },
    ambient: { above: 0xe6cdb8, below: 0x7a3b20, intensity: 1.3 },
  },
};

/** At rally speed the driver needs to see at least six seconds ahead, about 200 metres. */
const FOG: Record<VegetationKind, Record<TimeOfDay, Atmosphere['fog']>> = {
  cerrado: {
    dawn: [60, 400],
    morning: [50, 380],
    day: [110, 520],
    evening: [80, 450],
    sunset: [90, 500],
    dusk: [60, 360],
  },
  cane: {
    dawn: [45, 340],
    morning: [40, 320],
    day: [90, 420],
    evening: [70, 370],
    sunset: [70, 400],
    dusk: [50, 300],
  },
  forest: {
    dawn: [20, 220],
    morning: [20, 210],
    day: [40, 290],
    evening: [30, 240],
    sunset: [35, 270],
    dusk: [25, 230],
  },
};

/** Clouds cover the sun: less contrast, grey sky and less to see far away. */
const overcast = (
  time: TimeOfDay,
  sky: number,
  sun: number,
  above: number,
  intensity: number,
): Omit<Atmosphere, 'fog'> => ({
  sky,
  sun: { ...LIGHT[time].sun, color: 0xe9edf0, intensity: sun },
  ambient: { above, below: 0x6b4c3c, intensity },
  dome: GREY_SKY,
});
const OVERCAST: Record<TimeOfDay, Omit<Atmosphere, 'fog'>> = {
  dawn: overcast('dawn', 0x9a9ca4, 0.5, 0xc4c8d4, 1.9),
  morning: overcast('morning', 0xb4bbbd, 0.7, 0xd3dce0, 2.1),
  day: overcast('day', 0xa3adb3, 0.9, 0xd0dbe2, 2.2),
  evening: overcast('evening', 0x9a9698, 0.7, 0xc9c6c8, 1.9),
  sunset: overcast('sunset', 0x8f8688, 0.6, 0xbcb4bc, 1.8),
  dusk: overcast('dusk', 0x5c5a66, 0.3, 0x8c8ca0, 1.7),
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
  // A changing day starts clear.
  if (weather !== 'rain') return { ...LIGHT[time], fog: [near, far] };
  return {
    ...OVERCAST[time],
    fog: [near * RAIN_FOG, Math.max(SHORTEST_FOG, far * RAIN_FOG)],
  };
}

/** Between two atmospheres: 0 is the first and 1 the second. */
export function blendAtmosphere(a: Atmosphere, b: Atmosphere, t: number): Atmosphere {
  const mix = (from: number, to: number) => from + (to - from) * t;
  const colour = (from: number, to: number) =>
    [16, 8, 0].reduce(
      (sum, shift) => sum | (Math.round(mix((from >> shift) & 255, (to >> shift) & 255)) << shift),
      0,
    );
  return {
    ...a,
    sky: colour(a.sky, b.sky),
    fog: [mix(a.fog[0], b.fog[0]), mix(a.fog[1], b.fog[1])],
    sun: {
      color: colour(a.sun.color, b.sun.color),
      intensity: mix(a.sun.intensity, b.sun.intensity),
      direction: a.sun.direction,
    },
    ambient: {
      above: colour(a.ambient.above, b.ambient.above),
      below: colour(a.ambient.below, b.ambient.below),
      intensity: mix(a.ambient.intensity, b.ambient.intensity),
    },
  };
}

/** Proving ground: clear day, seen up to the mountains. */
export const OPEN_AIR: Atmosphere = { ...LIGHT.day, sky: 0xbcd2e2, fog: [250, 1500] };

/** Workshop: dark blue walls around and strong lamps on the car. */
export const STUDIO: Atmosphere = {
  sky: 0x080c16,
  fog: [24, 70],
  sun: { color: 0xfff8f0, intensity: 4, direction: [30, 55, 40] },
  ambient: { above: 0xe4efff, below: 0x3a5c96, intensity: 2.6 },
};

/** Open view. */
export const CLEAR: Atmosphere = { ...LIGHT.day, fog: [150, 900] };
