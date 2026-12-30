import type { CarSheet } from '../game/car-sheet';
import { peakPower, peakTorque } from '../game/car-sheet';
import {
  ADJUSTMENT_IDS,
  type AdjustmentId,
  type Conversion,
  conversionsOf,
  isAllowed,
  isUseful,
  LIMITS,
  neutralValue,
  PART_IDS,
  PARTS,
  type PartId,
  type Preparation,
  prepare,
  TIRE_IDS,
  type TireId,
} from '../vehicle/preparation';
import type { VehicleSpec } from '../vehicle/spec';
import { element } from './dom';
import type { Text } from './text';

export const CATEGORIES = [
  'engine',
  'transmission',
  'traction',
  'suspension',
  'brakes',
  'tires',
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Bench {
  carId: string;
  original: VehicleSpec;
  preparation: Preparation;
  text: Text;
  locale: string;
  /** Takes the new preparation; `key` tells which control made it, to give it the focus back. */
  change: (preparation: Preparation, key: string) => void;
}

const whole = (value: number) => Math.round(value);

/** What changes in the numbers from one car to another, or nothing when none of them does. */
function difference(before: VehicleSpec, after: VehicleSpec, text: Text): string {
  const amounts: [number, string][] = [
    [whole(peakPower(after)) - whole(peakPower(before)), text.garage.horsepower],
    [whole(peakTorque(after)) - whole(peakTorque(before)), 'N·m'],
    [whole(after.mass - before.mass), 'kg'],
  ];
  return amounts
    .filter(([amount]) => amount !== 0)
    .map(([amount, unit]) => `${amount > 0 ? '+' : '−'}${Math.abs(amount)} ${unit}`)
    .join(', ');
}

function action(label: string, key: string, run: () => void, name = label): HTMLButtonElement {
  const button = element('button', label);
  button.type = 'button';
  button.dataset.key = key;
  button.setAttribute('aria-label', name);
  button.addEventListener('click', run);
  return button;
}

function card(title: string, description: string, ...rest: Node[]): HTMLElement {
  const box = element('section', '', element('h2', title), element('p', description), ...rest);
  box.className = 'card';
  return box;
}

/** A part with its level, what it does and what the next one would change. */
function partCard(id: PartId, bench: Bench): HTMLElement {
  const { carId, original, preparation, text, change } = bench;
  const words = text.garage;
  const name = text.preparation.parts[id];
  const levels = PARTS[id].levels.length;
  const level = preparation.parts[id] ?? 0;
  const spec = prepare(carId, original, preparation);
  const fits = isUseful(id, spec);
  const set = (next: number, key: string) =>
    change({ ...preparation, parts: { ...preparation.parts, [id]: next } }, key);

  const state = !fits
    ? words.doesNotFit
    : `${words.level} ${level} ${words.of} ${levels}. ${words.cost}`;
  const lines: Node[] = [element('p', state)];
  if (fits && level < levels) {
    const next = prepare(carId, original, {
      ...preparation,
      parts: { ...preparation.parts, [id]: level + 1 },
    });
    const gain = difference(spec, next, text);
    if (gain) lines.push(element('p', `${words.nextLevel}: ${gain}`));
  }
  const down = action(
    '−',
    `${id}-down`,
    () => set(level - 1, `${id}-down`),
    `${name}: ${words.remove}`,
  );
  const up = action('+', `${id}-up`, () => set(level + 1, `${id}-up`), `${name}: ${words.install}`);
  down.disabled = !fits || level === 0;
  up.disabled = !fits || level === levels;
  const row = element('div', '', down, up);
  row.className = 'steps';
  return card(name, words.about_parts[id], ...lines, row);
}

function adjustment(id: AdjustmentId, bench: Bench): HTMLElement {
  const { carId, original, preparation, text, change } = bench;
  const { min, max, step } = LIMITS[id];
  const isHeight = id === 'frontHeight' || id === 'rearHeight';
  const input = element('input');
  input.type = 'range';
  input.dataset.key = id;
  Object.assign(input, { min: String(min), max: String(max), step: String(step) });
  const neutral = prepare(carId, original, { ...preparation, adjustments: {} });
  input.value = String(preparation.adjustments[id] ?? neutralValue(id, neutral));
  const value = element('b');
  const show = () => {
    const shown = Number(input.value) * (isHeight ? 1000 : 100);
    value.textContent = `${shown.toFixed(0)} ${isHeight ? 'mm' : '%'}`;
  };
  input.addEventListener('input', show);
  input.addEventListener('change', () => {
    const adjustments = { ...preparation.adjustments, [id]: Number(input.value) };
    change({ ...preparation, adjustments }, id);
  });
  show();
  const row = element('label', '', element('span', text.preparation.adjustments[id]), value, input);
  row.className = 'slider';
  return row;
}

/** A button that goes round the values of a list, the first of which is the original. */
function choiceCard<T extends string>(
  title: string,
  description: string,
  key: string,
  values: readonly (T | undefined)[],
  current: T | undefined,
  label: (value: T | undefined) => string,
  pick: (value: T | undefined) => void,
): HTMLElement {
  const next = values[(values.indexOf(current) + 1) % values.length];
  return card(
    title,
    description,
    action(label(current), key, () => pick(next), `${title}: ${label(current)}`),
  );
}

/** Everything that one category of the garage offers for a car. */
export function workshopContent(category: Category, bench: Bench): HTMLElement[] {
  const { carId, original, preparation, text, change } = bench;
  const words = text.preparation;
  if (category === 'tires') {
    return [
      choiceCard<TireId>(
        words.categories.tires,
        preparation.tires
          ? text.garage.about_tires[preparation.tires]
          : text.garage.about_tires.original,
        'tires',
        [undefined, ...TIRE_IDS],
        preparation.tires,
        (id) => (id ? words.tires[id] : words.original),
        (tires) => change({ ...preparation, tires }, 'tires'),
      ),
    ];
  }
  const parts = PART_IDS.filter((id) => PARTS[id].category === category);
  const spec = prepare(carId, original, preparation);
  const content = parts.map((id) => partCard(id, bench));
  if (category === 'traction') {
    content.unshift(
      choiceCard<Conversion>(
        words.conversion,
        text.garage.aboutConversion,
        'conversion',
        [undefined, ...conversionsOf(carId)],
        preparation.conversion,
        (id) => (id ? words.conversions[id] : words.original),
        (conversion) => change({ ...preparation, conversion }, 'conversion'),
      ),
    );
  }
  const sliders = ADJUSTMENT_IDS.filter(
    (id) => parts.includes(LIMITS[id].part) && isAllowed(id, spec, preparation),
  ).map((id) => adjustment(id, bench));
  if (sliders.length > 0)
    content.push(card(text.garage.adjust, text.garage.aboutAdjust, ...sliders));
  return content;
}

/** The original car beside the present one, measured in the simulation. */
export function performanceTable(
  text: Text,
  locale: string,
  original: { spec: VehicleSpec; sheet: CarSheet },
  present: { spec: VehicleSpec; sheet: CarSheet | null },
): HTMLTableElement {
  const words = text.garage;
  const number = (value: number | undefined, unit: string, digits = 0) =>
    value === undefined
      ? '…'
      : `${value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`;
  const rows = (
    [
      [words.power, (c) => number(peakPower(c.spec), words.horsepower)],
      [words.torque, (c) => number(peakTorque(c.spec), 'N·m')],
      [words.weight, (c) => number(c.spec.mass, 'kg')],
      [words.zeroToHundred, (c) => number(c.sheet?.zeroToHundred, 's', 1)],
      [words.topSpeed, (c) => number(c.sheet?.topSpeed, 'km/h')],
      [words.braking, (c) => number(c.sheet?.brakingDistance, 'm', 1)],
      [words.ratings.cornering, (c) => number(c.sheet?.cornering, 'g', 2)],
    ] as [string, (car: typeof present) => string][]
  ).map(([name, read]) =>
    element(
      'tr',
      '',
      element('th', name),
      element('td', read(original)),
      element('td', read(present)),
    ),
  );
  const head = ['', words.originalCar, words.presentCar].map((name) => element('th', name));
  return element(
    'table',
    '',
    element('thead', '', element('tr', '', ...head)),
    element('tbody', '', ...rows),
  );
}
