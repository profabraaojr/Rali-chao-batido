import type { Direction } from '../track/track';
import { findProblems, type Preparation } from '../vehicle/preparation';
import { type Championship, parseChampionship } from './championship';
import { type PaintJob, parsePaint } from './paint';

export interface Attempt {
  time: number;
  splitTimes: readonly number[];
}

/** What tells the best times apart. */
export interface StageKey {
  track: string;
  direction: Direction;
  car: string;
  /** Cars with parts or adjustments have times of their own. */
  preparation: 'original' | 'prepared';
  /** Times on a wet road are apart. Missing on a dry one. */
  weather?: 'rain' | 'changing';
  /** Version of the physics of the cars. Missing for the first one; see PHYSICS. */
  physics?: number;
}

export interface StageRecord extends StageKey {
  /** Races completed, with or without penalties. */
  finished: number;
  /** Fastest race without penalties. */
  best: Attempt | null;
}

/** Everything that belongs to the player. The data of the cars is not here, only their names. */
export interface Profile {
  version: typeof PROFILE_VERSION;
  car: string | null;
  /** How the player likes to be called. Missing while nothing was written. */
  name?: string;
  stages: StageRecord[];
  /** What is installed in each car, by its name. Missing while nothing was ever installed. */
  preparations?: Record<string, Preparation>;
  /** Paint of each car, by its name. Missing while nothing was ever painted. */
  paints?: Record<string, PaintJob>;
  /** Missing while there is no championship under way. */
  championship?: Championship;
}

/** Goes up whenever the format changes. Older files are then converted in `parseProfile`. */
export const PROFILE_VERSION = 1;
/** Goes up when a change makes old times unfair to compare with new ones. */
export const PHYSICS = 3;

/** Longest name that still fits the screens. */
export const NAME_LENGTH = 20;

/** A name as it is kept: without spaces around it, and short. */
export const cleanName = (name: string): string => name.trim().slice(0, NAME_LENGTH);

export const createProfile = (): Profile => ({
  version: PROFILE_VERSION,
  car: null,
  stages: [],
});

export const sameStage = (a: StageKey, b: StageKey): boolean =>
  a.track === b.track &&
  a.direction === b.direction &&
  a.car === b.car &&
  a.preparation === b.preparation &&
  a.weather === b.weather &&
  a.physics === b.physics;

/** Checks a stored or imported profile. Throws when it is damaged or from a newer game. */
export function parseProfile(data: unknown): Profile {
  const { version, car, stages } = object(data, 'profile');
  if (version !== PROFILE_VERSION) throw new Error(`Unknown profile version: ${version}`);
  if (car !== null && typeof car !== 'string') throw new Error('profile.car: expected a name');
  if (!Array.isArray(stages)) throw new Error('profile.stages: expected a list');
  const parsed = stages.map(parseRecord);
  parsed.forEach((record, index) => {
    if (parsed.findIndex((other) => sameStage(other, record)) !== index) {
      throw new Error(`profile.stages[${index}]: repeated`);
    }
  });
  const preparations = parsePreparations((data as Record<string, unknown>).preparations);
  const { paints } = data as Record<string, unknown>;
  const { name } = data as Record<string, unknown>;
  const championship = parseChampionship((data as Record<string, unknown>).championship);
  return {
    version,
    car,
    ...(championship ? { championship } : {}),
    ...(typeof name === 'string' && cleanName(name) ? { name: cleanName(name) } : {}),
    stages: parsed,
    ...(preparations ? { preparations } : {}),
    ...(typeof paints === 'object' && paints !== null
      ? {
          paints: Object.fromEntries(
            Object.entries(paints).map(([name, job]) => [name, parsePaint(job)]),
          ),
        }
      : {}),
  };
}

/** A preparation that the game no longer understands is dropped; the times are kept. */
function parsePreparations(data: unknown): Record<string, Preparation> | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const valid = Object.entries(data).filter(([car, value]) => {
    const preparation = value as Partial<Preparation> | null;
    return (
      typeof preparation?.parts === 'object' &&
      typeof preparation.adjustments === 'object' &&
      findProblems(car, preparation as Preparation).length === 0
    );
  });
  return Object.fromEntries(valid) as Record<string, Preparation>;
}

function parseRecord(data: unknown, index: number): StageRecord {
  const place = `profile.stages[${index}]`;
  const { track, direction, car, preparation, weather, physics, finished, best } = object(
    data,
    place,
  );
  if (
    typeof track !== 'string' ||
    typeof car !== 'string' ||
    (direction !== 'forward' && direction !== 'reverse') ||
    (preparation !== 'original' && preparation !== 'prepared') ||
    (weather !== undefined && weather !== 'rain' && weather !== 'changing') ||
    (physics !== undefined &&
      !(typeof physics === 'number' && physics >= 2 && physics <= PHYSICS)) ||
    typeof finished !== 'number' ||
    !Number.isSafeInteger(finished) ||
    finished < 1
  ) {
    throw new Error(`${place}: invalid`);
  }
  return {
    track,
    direction,
    car,
    preparation,
    ...(weather === 'rain' || weather === 'changing' ? { weather } : {}),
    ...(typeof physics === 'number' ? { physics } : {}),
    finished,
    best: best === null ? null : parseAttempt(best, `${place}.best`),
  };
}

function parseAttempt(data: unknown, place: string): Attempt {
  const { time, splitTimes } = object(data, place);
  if (!Array.isArray(splitTimes)) throw new Error(`${place}: expected partial times`);
  const marks: unknown[] = [0, ...splitTimes, time];
  const growing = marks.every(
    (mark, i) =>
      typeof mark === 'number' && Number.isFinite(mark) && (i === 0 || mark > Number(marks[i - 1])),
  );
  if (!growing) throw new Error(`${place}: times must grow`);
  return { time: Number(time), splitTimes: splitTimes.map(Number) };
}

function object(data: unknown, place: string): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) throw new Error(`${place}: expected an object`);
  return data as Record<string, unknown>;
}
