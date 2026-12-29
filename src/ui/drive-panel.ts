import type { Place } from '../terrain/proving-ground';
import type { VehicleState } from '../vehicle/vehicle';
import { element } from './dom';
import type { Text } from './text';

export interface Status {
  framesPerSecond: number;
  simulatedSeconds: number;
  slowed: boolean;
}

/** Speed, gear and engine speed, plus the state of the page and the places of the ground. */
export class DrivePanel {
  readonly #message: HTMLParagraphElement;
  readonly #details = element('div');
  readonly #speed = element('b', '0');
  readonly #gear = element('b', '1');
  readonly #rpm = element('b', '0');
  readonly #frameRate = element('dd');
  readonly #simulated = element('dd');
  readonly #warning: HTMLParagraphElement;

  constructor(
    root: HTMLElement,
    private readonly text: Text,
    private readonly locale: string,
    version: string,
  ) {
    this.#message = element('p', text.loading);
    this.#message.setAttribute('role', 'status');
    this.#warning = element('p', text.slowed);
    this.#warning.className = 'warning';
    this.#warning.hidden = true;
    this.#details.hidden = true;
    this.#speed.dataset.testid = 'speed';
    this.#gear.dataset.testid = 'gear';
    this.#frameRate.dataset.testid = 'frame-rate';
    this.#simulated.dataset.testid = 'simulated-time';

    const gauges = element(
      'div',
      '',
      element('div', '', this.#speed, element('span', text.speed)),
      element('div', '', this.#gear),
      element('div', '', this.#rpm, element('span', text.rpm)),
    );
    gauges.className = 'gauges';
    const list = element(
      'dl',
      '',
      element('dt', text.frameRate),
      this.#frameRate,
      element('dt', text.simulationTime),
      this.#simulated,
      element('dt', text.version),
      element('dd', version),
    );
    const { title, ...lines } = text.controls;
    const help = element(
      'details',
      '',
      element('summary', title),
      element('ul', '', ...Object.values(lines).map((line) => element('li', line))),
    );
    this.#details.append(gauges, list, help);
    root.append(element('h1', 'Chão Batido'), this.#message, this.#details, this.#warning);
  }

  /** Shows the gauges and the buttons that move the car. */
  showReady(places: readonly Place[], onPlace: (place: Place) => void): void {
    this.#message.textContent = this.text.stage;
    this.#details.hidden = false;
    const buttons = places.map((place) => {
      const button = element('button', this.text.places[place.name]);
      button.type = 'button';
      button.addEventListener('click', () => {
        onPlace(place);
        button.blur();
      });
      return button;
    });
    const group = element('fieldset', '', element('legend', this.text.place), ...buttons);
    this.#details.append(group);
  }

  showStartError(): void {
    this.#message.setAttribute('role', 'alert');
    this.#message.textContent = this.text.startError;
    this.#details.hidden = true;
  }

  updateGauges({ forwardSpeed, gear, rpm }: VehicleState): void {
    this.#speed.textContent = Math.abs(forwardSpeed * 3.6).toFixed(0);
    this.#gear.textContent = gear < 0 ? 'R' : String(gear);
    this.#rpm.textContent = (Math.round(rpm / 50) * 50).toString();
  }

  updateStatus({ framesPerSecond, simulatedSeconds, slowed }: Status): void {
    this.#frameRate.textContent = framesPerSecond.toFixed(0);
    this.#simulated.textContent = `${simulatedSeconds.toLocaleString(this.locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} s`;
    this.#warning.hidden = !slowed;
  }
}
