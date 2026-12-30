import type { CatalogCar } from '../app/car-catalog';
import { peakPower, peakTorque, ratings } from '../game/car-sheet';
import { element } from './dom';
import type { Text } from './text';

/** Cars to choose from, and the sheet of the one on show. */
export function garagePanel(
  cars: readonly CatalogCar[],
  shown: CatalogCar,
  text: Text,
  locale: string,
  onShow: (car: CatalogCar) => void,
): HTMLElement[] {
  const words = text.garage;
  const list = element('div');
  list.className = 'cars';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', words.cars);
  for (const car of cars) {
    const photo = element('img');
    photo.src = car.photo;
    photo.alt = '';
    const button = element('button', '', photo, element('span', car.spec.name));
    button.type = 'button';
    button.setAttribute('aria-pressed', String(car === shown));
    button.addEventListener('click', () => onShow(car));
    list.append(button);
  }

  const { spec, sheet } = shown;
  const about = words.about[shown.id];
  const { frontShare, gears } = { ...spec.transmission };
  const drive = frontShare === 1 ? 'front' : frontShare === 0 ? 'rear' : 'all';
  const number = (value: number, unit: string, digits = 0) =>
    `${value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`;
  const rows: [string, string][] = [
    [words.category, about.category],
    [words.engine, about.engine],
    [words.power, number(Math.round(peakPower(spec) / 5) * 5, words.horsepower)],
    [words.torque, number(peakTorque(spec), 'N·m')],
    [words.drive, words.drives[drive]],
    [words.gearbox, `${gears.length} ${about.gearbox}`],
    [words.weight, number(spec.mass, 'kg')],
    [words.topSpeed, number(sheet.topSpeed, 'km/h')],
    [words.zeroToHundred, number(sheet.zeroToHundred, 's', 1)],
  ];
  const data = element(
    'dl',
    '',
    ...rows.flatMap(([name, value]) => [element('dt', name), element('dd', value)]),
  );

  const bars = element('div');
  bars.className = 'bars';
  const values = ratings(sheet);
  for (const name of ['acceleration', 'speed', 'braking', 'cornering'] as const) {
    const bar = element('meter');
    bar.value = values[name];
    bars.append(element('label', '', element('span', words.ratings[name]), bar));
  }
  return [list, element('h2', spec.name), data, bars, element('p', words.turn)];
}
