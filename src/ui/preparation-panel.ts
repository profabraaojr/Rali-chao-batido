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
  originalCar,
  PART_IDS,
  PARTS,
  prepare,
  TIRE_IDS,
  type TireId,
} from '../vehicle/preparation';
import type { VehicleSpec } from '../vehicle/spec';
import { element } from './dom';
import type { Text } from './text';

/** Parts and adjustments of one car. Every change delivers the data of the new car. */
export function createPreparationPanel(
  root: HTMLElement,
  text: Text,
  locale: string,
  carId: string,
  original: VehicleSpec,
  onChange: (spec: VehicleSpec) => void,
  initial = originalCar(),
): void {
  const words = text.preparation;
  let preparation = structuredClone(initial);
  const refreshers: ((spec: VehicleSpec) => void)[] = [];
  const summary = element('p');
  summary.setAttribute('role', 'status');

  function change(edit: () => void): void {
    edit();
    const spec = prepare(carId, original, preparation);
    show(spec);
    onChange(spec);
  }

  function show(spec: VehicleSpec): void {
    const number = (value: number) =>
      value.toLocaleString(locale, { maximumFractionDigits: 0, useGrouping: false });
    summary.textContent = [
      `${number(peakPower(spec))} ${text.garage.horsepower}`,
      `${number(peakTorque(spec))} N·m`,
      `${number(spec.mass)} kg`,
    ].join(' · ');
    for (const refresh of refreshers) refresh(spec);
  }

  /** The value of each option is its position in the list. */
  function choice(label: string, options: string[], pick: (index: number) => void) {
    const select = element('select', '', ...options.map((name) => element('option', name)));
    select.addEventListener('change', () => {
      change(() => pick(select.selectedIndex));
      // Gives the arrow keys back to the car.
      select.blur();
    });
    const row = element('label', '', element('span', label), select);
    row.className = 'choice';
    return { select, row };
  }

  function partChoice(id: (typeof PART_IDS)[number]): HTMLElement {
    const { levels } = PARTS[id];
    const names =
      levels.length === 1
        ? [words.competition]
        : levels.map((_, index) => `${words.level} ${index + 1}`);
    const { select, row } = choice(words.parts[id], [words.original, ...names], (index) => {
      preparation.parts[id] = index;
    });
    refreshers.push((spec) => {
      select.selectedIndex = preparation.parts[id] ?? 0;
      select.disabled = !isUseful(id, spec);
    });
    return row;
  }

  function conversionChoice(): HTMLElement {
    const conversions: (Conversion | undefined)[] = [undefined, ...conversionsOf(carId)];
    const { select, row } = choice(
      words.conversion,
      conversions.map((id) => (id ? words.conversions[id] : words.original)),
      (index) => {
        preparation.conversion = conversions[index];
      },
    );
    refreshers.push(() => {
      select.selectedIndex = conversions.indexOf(preparation.conversion);
    });
    return row;
  }

  function tireChoice(): HTMLElement {
    const tires: (TireId | undefined)[] = [undefined, ...TIRE_IDS];
    const { select, row } = choice(
      words.categories.tires,
      tires.map((id) => (id ? words.tires[id] : words.original)),
      (index) => {
        preparation.tires = tires[index];
      },
    );
    refreshers.push(() => {
      select.selectedIndex = tires.indexOf(preparation.tires);
    });
    return row;
  }

  function slider(id: AdjustmentId): HTMLElement {
    const { min, max, step } = LIMITS[id];
    const input = element('input');
    input.type = 'range';
    Object.assign(input, { min: String(min), max: String(max), step: String(step) });
    const value = element('b');
    const describe = () => {
      const isHeight = id === 'frontHeight' || id === 'rearHeight';
      const shown = Number(input.value) * (isHeight ? 1000 : 100);
      value.textContent = `${shown.toFixed(0)} ${isHeight ? 'mm' : '%'}`;
    };
    input.addEventListener('input', describe);
    // The car is only rebuilt when the player lets go.
    input.addEventListener('change', () => {
      change(() => {
        preparation.adjustments[id] = Number(input.value);
      });
      input.blur();
    });
    refreshers.push((spec) => {
      input.disabled = !isAllowed(id, spec, preparation);
      const neutral = prepare(carId, original, { ...preparation, adjustments: {} });
      const chosen = input.disabled ? undefined : preparation.adjustments[id];
      input.value = String(chosen ?? neutralValue(id, neutral));
      describe();
    });
    const row = element('label', '', element('span', words.adjustments[id]), value, input);
    row.className = 'slider';
    return row;
  }

  const categories = ['engine', 'transmission', 'traction', 'suspension', 'brakes'] as const;
  const groups = categories.map((category) => {
    const parts = PART_IDS.filter((id) => PARTS[id].category === category);
    return element(
      'details',
      '',
      element('summary', words.categories[category]),
      ...(category === 'traction' ? [conversionChoice()] : []),
      ...parts.map(partChoice),
      ...ADJUSTMENT_IDS.filter((id) => parts.includes(LIMITS[id].part)).map(slider),
    );
  });
  const reset = element('button', words.reset);
  reset.type = 'button';
  reset.addEventListener('click', () => {
    change(() => {
      preparation = originalCar();
    });
    reset.blur();
  });
  const section = element(
    'section',
    '',
    element('h2', words.title),
    element('p', words.note),
    summary,
    tireChoice(),
    ...groups,
    reset,
  );
  section.className = 'preparation';
  root.append(section);
  show(prepare(carId, original, preparation));
}
