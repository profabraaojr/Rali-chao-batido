import type { PadState } from '../input/driver-input';
import { brandImage } from './brand';
import { element } from './dom';
import { type IconName, icon } from './icons';

export interface MenuOption {
  label: string;
  action: () => void;
  icon?: IconName | undefined;
}

const PAD_ACCEPT = 0;
const PAD_UP = 12;
const PAD_DOWN = 13;

/** Window over the game: start, pause, result, loading and error. */
export class Menu {
  readonly #box = element('div');
  readonly #held = new Set<number>();
  /** Heard when the focus moves and when another window opens. */
  onSound: (kind: 'move' | 'screen') => void = () => {};
  #buttons: HTMLButtonElement[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly tagline: string,
    /** Words of the choices that go back or give something up. */
    private readonly leaving: readonly string[] = [],
  ) {
    this.#box.className = 'panel menu';
    this.#box.setAttribute('role', 'dialog');
    this.#box.setAttribute('aria-modal', 'true');
    root.append(this.#box);
    this.#box.addEventListener('keydown', (event) => {
      if (event.code === 'ArrowDown') this.#move(1);
      else if (event.code === 'ArrowUp') this.#move(-1);
      else return;
      event.preventDefault();
    });
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /**
   * @param beside leaves the scene in sight, without covering it
   * @param brand the whole emblem takes the place of the title, which is still read aloud
   */
  show(
    title: string,
    content: Node[],
    options: readonly MenuOption[] = [],
    beside = false,
    brand: 'full' | 'mark' = 'mark',
    focused = 0,
  ): void {
    const choices = options.map(({ label, action, icon: name }) => {
      const button = element('button', '', element('span', label), icon('next', 'next'));
      if (name) button.prepend(icon(name));
      button.type = 'button';
      if (this.leaving.includes(label)) button.classList.add('leave');
      button.addEventListener('click', action);
      return button;
    });
    const list = element('div', '', ...choices);
    list.className = 'options';
    // A window that only redraws its choices stays still.
    const arriving = this.root.hidden || this.#box.getAttribute('aria-label') !== title;
    this.#box.setAttribute('aria-label', title);
    if (arriving) this.onSound('screen');
    const head = element('header', '', brandImage(brand), element('h1', title));
    // Beside the scene what there is to see slides in a row of its own, above the choices.
    const row = element('div', '', ...content);
    row.className = 'row';
    const body = element('div', '', ...(beside ? [row] : content), list);
    body.className = 'body';
    this.#box.replaceChildren(head, body);
    this.#box.dataset.brand = brand;
    if (brand === 'full') body.append(this.#tagline());
    if (arriving) {
      // Runs the entrance again, because the window itself stays on the page.
      this.#box.style.animation = 'none';
      void this.#box.offsetWidth;
      this.#box.style.animation = '';
    }
    // The arrow keys and the gamepad also reach the buttons of the content.
    this.#buttons = [...this.#box.querySelectorAll('button')];
    this.root.classList.toggle('beside', beside);
    this.root.hidden = false;
    // A window that just opened starts at its top, even when its first choice is far below.
    choices[focused]?.focus({ preventScroll: beside && focused === 0 });
    if (beside && focused === 0) this.#box.scrollTop = 0;
  }

  hide(): void {
    this.root.hidden = true;
    // Otherwise a button that no longer exists would keep the keys.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  #tagline(): HTMLParagraphElement {
    const line = element('p', this.tagline);
    line.className = 'tagline';
    return line;
  }

  /** Moves and accepts with the gamepad. Call once per frame, also while closed. */
  updatePad(pad: PadState | null): void {
    const actions: [number, () => void][] = [
      [PAD_UP, () => this.#move(-1)],
      [PAD_DOWN, () => this.#move(1)],
      [PAD_ACCEPT, () => this.#buttons.find((b) => b === document.activeElement)?.click()],
    ];
    for (const [button, action] of actions) {
      const pressed = pad?.buttons[button]?.pressed ?? false;
      if (pressed && !this.#held.has(button) && this.open) action();
      if (pressed) this.#held.add(button);
      else this.#held.delete(button);
    }
  }

  #move(step: number): void {
    const count = this.#buttons.length;
    if (count === 0) return;
    const current = this.#buttons.indexOf(document.activeElement as HTMLButtonElement);
    this.#buttons[(current + step + count) % count]?.focus();
    this.onSound('move');
  }
}
