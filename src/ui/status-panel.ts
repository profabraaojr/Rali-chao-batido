import type { Text } from './text';

export interface Status {
  framesPerSecond: number;
  simulatedSeconds: number;
  slowed: boolean;
}

/** Foundation panel: project stage, frame rate, simulated time and version. */
export class StatusPanel {
  readonly #message = document.createElement('p');
  readonly #frameRate = document.createElement('dd');
  readonly #simulated = document.createElement('dd');
  readonly #warning = document.createElement('p');

  constructor(
    root: HTMLElement,
    private readonly text: Text,
    private readonly locale: string,
    version: string,
  ) {
    const title = document.createElement('h1');
    title.textContent = 'Chão Batido';
    this.#message.setAttribute('role', 'status');
    this.#message.textContent = text.loading;

    const versionValue = document.createElement('dd');
    versionValue.textContent = version;
    const list = document.createElement('dl');
    for (const [label, value] of [
      [text.frameRate, this.#frameRate],
      [text.simulationTime, this.#simulated],
      [text.version, versionValue],
    ] as const) {
      const term = document.createElement('dt');
      term.textContent = label;
      list.append(term, value);
    }
    this.#frameRate.dataset.testid = 'frame-rate';
    this.#simulated.dataset.testid = 'simulated-time';

    this.#warning.className = 'warning';
    this.#warning.textContent = text.slowed;
    this.#warning.hidden = true;
    root.append(title, this.#message, list, this.#warning);
  }

  showReady(): void {
    this.#message.textContent = this.text.stage;
  }

  showStartError(): void {
    this.#message.setAttribute('role', 'alert');
    this.#message.textContent = this.text.startError;
  }

  update({ framesPerSecond, simulatedSeconds, slowed }: Status): void {
    this.#frameRate.textContent = framesPerSecond.toFixed(0);
    this.#simulated.textContent = `${simulatedSeconds.toLocaleString(this.locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} s`;
    this.#warning.hidden = !slowed;
  }
}
