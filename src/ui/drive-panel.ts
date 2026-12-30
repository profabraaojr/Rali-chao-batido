import type { Place } from '../terrain/proving-ground';
import type { VehicleState } from '../vehicle/vehicle';
import { element } from './dom';
import { controlsHelp } from './help';
import type { Text } from './text';

export interface Status {
  framesPerSecond: number;
  simulatedSeconds: number;
  slowed: boolean;
}

/** Speed, gear and engine speed, plus the state of the page and the places of the ground. */
export class DrivePanel {
  readonly #speed = element('b', '0');
  readonly #gear = element('b', '1');
  readonly #rpm = element('b', '0');
  readonly #frameRate = element('dd');
  readonly #simulated = element('dd');
  readonly #engine = element('dd');
  readonly #brakes = element('dd');
  readonly #boost = element('dd');
  readonly #warning: HTMLParagraphElement;

  constructor(
    root: HTMLElement,
    private readonly text: Text,
    private readonly locale: string,
    version: string,
    places: readonly Place[],
    onPlace: (place: Place) => void,
  ) {
    this.#warning = element('p', text.slowed);
    this.#warning.className = 'warning';
    this.#warning.hidden = true;
    this.#speed.dataset.testid = 'speed';
    this.#gear.dataset.testid = 'gear';
    this.#frameRate.dataset.testid = 'frame-rate';
    this.#engine.dataset.testid = 'engine-temperature';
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
      element('dt', text.engineTemperature),
      this.#engine,
      element('dt', text.brakeTemperatures),
      this.#brakes,
      element('dt', text.boost),
      this.#boost,
      element('dt', text.frameRate),
      this.#frameRate,
      element('dt', text.simulationTime),
      this.#simulated,
      element('dt', text.version),
      element('dd', version),
    );
    root.append(
      element('h1', 'Chão Batido'),
      element('p', text.provingGround),
      gauges,
      list,
      controlsHelp(text),
      this.#places(places, onPlace),
      this.#warning,
    );
  }

  /** Buttons that move the car. */
  #places(places: readonly Place[], onPlace: (place: Place) => void): HTMLFieldSetElement {
    const buttons = places.map((place) => {
      const button = element('button', this.text.places[place.name]);
      button.type = 'button';
      button.addEventListener('click', () => {
        onPlace(place);
        button.blur();
      });
      return button;
    });
    return element('fieldset', '', element('legend', this.text.place), ...buttons);
  }

  updateGauges(state: VehicleState): void {
    const { forwardSpeed, gear, rpm, boost, engineTemperature, brakeTemperatures } = state;
    this.#engine.textContent = `${engineTemperature.toFixed(0)} °C`;
    this.#brakes.textContent = `${brakeTemperatures.map((t) => t.toFixed(0)).join(' / ')} °C`;
    this.#boost.textContent = `${(boost * 100).toFixed(0)}%`;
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
