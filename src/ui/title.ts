import type { PadState } from '../input/driver-input';
import { brandImage } from './brand';
import { element } from './dom';

/** Buttons of a standard gamepad that start the game: A and Start. */
const PAD_BUTTONS = [0, 9];

/** Opening screen: the emblem and the invitation to play, over the film. */
export class TitleScreen {
  readonly root = element('div');
  #open = true;
  readonly #keys: (event: KeyboardEvent) => void;

  constructor(
    invitation: string,
    private readonly onStart: () => void,
  ) {
    this.root.id = 'title';
    const button = element('button', invitation);
    button.type = 'button';
    this.root.append(brandImage('full'), button);
    this.root.addEventListener('click', () => this.#start());
    this.#keys = (event) => {
      if (event.code !== 'Enter' && event.code !== 'Space') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.#start();
    };
    window.addEventListener('keydown', this.#keys, { capture: true });
    document.body.append(this.root);
    button.focus();
  }

  /** The film is ready behind: the still picture gives way to it. */
  reveal(): void {
    this.root.classList.add('film');
  }

  updatePad(pad: PadState | null): void {
    if (PAD_BUTTONS.some((index) => pad?.buttons[index]?.pressed)) this.#start();
  }

  #start(): void {
    if (!this.#open) return;
    this.#open = false;
    window.removeEventListener('keydown', this.#keys, { capture: true });
    this.root.remove();
    this.onStart();
  }
}
