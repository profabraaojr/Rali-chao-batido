/** Colours and finish chosen by the player for one car. Nothing is chosen on a factory car. */

export const PAINT_AREAS = [
  'body',
  'hood',
  'roof',
  'bumpers',
  'mirrors',
  'spoiler',
  'rims',
  'calipers',
  'seats',
] as const;
export type PaintArea = (typeof PAINT_AREAS)[number];

/** Optional parts that only change how the car looks. */
export const EXTRAS = ['lamps', 'guards', 'decals'] as const;
export type ExtraId = (typeof EXTRAS)[number];

export const FINISHES = ['gloss', 'metallic', 'matte', 'pearl'] as const;
export type Finish = (typeof FINISHES)[number];

export interface PaintJob {
  /** As #rrggbb. A missing area keeps the factory colour. */
  colors: Partial<Record<PaintArea, string>>;
  finish?: Finish | undefined;
  /** One colour over the whole body, without the racing decoration. */
  plain?: boolean | undefined;
  extras?: ExtraId[] | undefined;
}

/** Ready colours of the garage; any other can be picked beside them. */
export const SWATCHES = {
  red: '#c8102e',
  blue: '#1452b8',
  yellow: '#ffd100',
  orange: '#ff6a00',
  green: '#138a3d',
  white: '#f4f4f2',
  black: '#141414',
  silver: '#c3c7cc',
  grey: '#5b6066',
  purple: '#6a2c91',
} as const;

export const factoryPaint = (): PaintJob => ({ colors: {} });

const HEX = /^#[0-9a-f]{6}$/i;

/** Keeps what is understood of a stored paint job. */
export function parsePaint(data: unknown): PaintJob {
  const { colors, finish, plain, extras } = (data ?? {}) as Partial<PaintJob>;
  const known = Object.entries(colors ?? {}).filter(
    ([area, color]) =>
      PAINT_AREAS.includes(area as PaintArea) && typeof color === 'string' && HEX.test(color),
  );
  return {
    colors: Object.fromEntries(known),
    ...(finish && FINISHES.includes(finish) ? { finish } : {}),
    ...(plain === true ? { plain } : {}),
    ...(Array.isArray(extras) && extras.some((id) => EXTRAS.includes(id))
      ? { extras: EXTRAS.filter((id) => extras.includes(id)) }
      : {}),
  };
}
