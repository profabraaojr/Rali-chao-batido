import type { Direction } from '../track/track';
import type { Skill } from './rival';

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Cars on the grid, the player included. */
export const GRIDS = [4, 6] as const;

export interface Round {
  track: string;
  direction: Direction;
}

export const ROUNDS: readonly Round[] = [
  { track: 'olaria', direction: 'forward' },
  { track: 'sao-jeronimo', direction: 'forward' },
  { track: 'chapada', direction: 'forward' },
  { track: 'pantanal', direction: 'forward' },
  { track: 'sao-vicente', direction: 'forward' },
  { track: 'jaciara', direction: 'forward' },
];

/** Points by finishing place, from the winner. */
export const POINTS = [10, 7, 5, 3, 2, 1] as const;

/** Names of the computer drivers; none of them is a real person. */
export const DRIVERS = ['Zé Poeira', 'Bia Cascalho', 'Tonho Barro', 'Nena Cerrado', 'Duda Lama'];
/** Colour of the body of each of their cars. */
export const COLOURS = ['#c8102e', '#ffd100', '#138a3d', '#f4f4f2', '#6a2c91'];

const SKILLS: Record<Difficulty, Skill> = {
  easy: { topSpeed: 28, cornering: 3.7 },
  medium: { topSpeed: 34, cornering: 4.5 },
  hard: { topSpeed: 42, cornering: 5.3 },
};

/** Each driver is a little faster or slower than the level, always in the same order. */
const FORM = [1.05, 1.02, 0.99, 0.96, 0.93];

export function skillOf(difficulty: Difficulty, driver: number): Skill {
  const { topSpeed, cornering } = SKILLS[difficulty];
  const form = FORM[driver % FORM.length] ?? 1;
  return { topSpeed: topSpeed * form, cornering: cornering * form };
}

/** How much faster each model is than the Tiziu, in the hands of the same driver. */
const PACE: Record<string, number> = { tiziu: 1, 'rx-01': 1.15, 'xt-01': 1.14 };

/**
 * Skill of a computer driver in a car of another model than the player's: one in a faster car
 * holds back, and one in a slower car pushes harder, so that the race is close.
 */
export function evened({ topSpeed, cornering }: Skill, player: string, rival: string): Skill {
  const share = (PACE[player] ?? 1) / (PACE[rival] ?? 1);
  return { topSpeed: topSpeed * share, cornering: cornering * share };
}

/** A championship under way. Competitor 0 is the player; the others are the computer drivers. */
export interface Championship {
  car: string;
  difficulty: Difficulty;
  /** Rounds already raced. */
  round: number;
  /** One total for each competitor. */
  points: number[];
  /** The computer cars are of all the models, not only of the player's. */
  mixed?: boolean;
}

export const startChampionship = (
  car: string,
  difficulty: Difficulty,
  grid: (typeof GRIDS)[number],
  mixed = false,
): Championship => ({
  car,
  difficulty,
  round: 0,
  points: Array.from({ length: grid }, () => 0),
  ...(mixed ? { mixed } : {}),
});

/** Model of each computer driver, from the models there are: in turn, after the player's. */
export const modelOf = <T>(models: readonly T[], player: number, driver: number): T =>
  models[(player + 1 + driver) % models.length] as T;

export const isOver = ({ round }: Championship): boolean => round >= ROUNDS.length;

/** Competitors from the leader to the last; a tie keeps the player ahead. */
export const standings = ({ points }: Championship): number[] =>
  points.map((_, i) => i).sort((a, b) => (points[b] ?? 0) - (points[a] ?? 0) || a - b);

/** Place of the player on the grid: last at first, then the leader starts behind. */
export function gridSlot(championship: Championship): number {
  const { points, round } = championship;
  if (round === 0) return points.length - 1;
  return points.length - 1 - standings(championship).indexOf(0);
}

/** Adds the points of a round. `times` has one time for each competitor. */
export function score(championship: Championship, times: readonly number[]): Championship {
  const order = times.map((_, i) => i).sort((a, b) => (times[a] ?? 0) - (times[b] ?? 0));
  const points = [...championship.points];
  order.forEach((competitor, place) => {
    points[competitor] = (points[competitor] ?? 0) + (POINTS[place] ?? 0);
  });
  return { ...championship, round: championship.round + 1, points };
}

/** Keeps a stored championship only when all of it is understood. */
export function parseChampionship(data: unknown): Championship | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { car, difficulty, round, points, mixed } = data as Partial<Championship>;
  if (
    typeof car !== 'string' ||
    !DIFFICULTIES.includes(difficulty as Difficulty) ||
    !Number.isSafeInteger(round) ||
    (round as number) < 0 ||
    (round as number) > ROUNDS.length ||
    !Array.isArray(points) ||
    !GRIDS.includes(points.length as (typeof GRIDS)[number]) ||
    !points.every((value) => Number.isSafeInteger(value) && value >= 0)
  ) {
    return undefined;
  }
  return {
    car,
    difficulty: difficulty as Difficulty,
    round: round as number,
    points: [...points],
    ...(mixed === true ? { mixed } : {}),
  };
}
