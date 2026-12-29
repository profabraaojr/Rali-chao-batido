import type { VehicleState } from '../vehicle/vehicle';
import { element } from './dom';
import type { Text } from './text';

/** Whole number, without the "-0" that rounding small negative values gives. */
const whole = (value: number): string => (Math.round(value) || 0).toString();

/** Table with load, slip and surface of each wheel, for calibration. */
export class WheelPanel {
  readonly #cells: HTMLTableCellElement[][];

  constructor(
    root: HTMLElement,
    private readonly text: Text,
  ) {
    const { names, load, slip, angle, surface, title } = text.wheels;
    const head = element(
      'tr',
      '',
      ...[title, load, slip, angle, surface].map((name) => element('th', name)),
    );
    this.#cells = names.map(() => Array.from({ length: 4 }, () => element('td')));
    const rows = names.map((name, index) =>
      element('tr', '', element('th', name), ...(this.#cells[index] ?? [])),
    );
    root.append(element('table', '', element('thead', '', head), element('tbody', '', ...rows)));
  }

  update({ wheels }: VehicleState): void {
    wheels.forEach((wheel, index) => {
      const values = [
        whole(wheel.load),
        whole(wheel.slipRatio * 100),
        whole((wheel.slipAngle * 180) / Math.PI),
        wheel.surface ? this.text.surfaces[wheel.surface] : this.text.wheels.air,
      ];
      this.#cells[index]?.forEach((cell, column) => {
        cell.textContent = values[column] ?? '';
      });
    });
  }
}
