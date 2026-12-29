import { element } from '../src/ui/dom';

/** Form control that can show the current data again without being rebuilt. */
export interface Field {
  node: HTMLElement;
  refresh: () => void;
}

export interface NumberOptions {
  min?: number;
  max?: number;
  step?: number;
}

/** Number that is only accepted when it is within the limits; otherwise the old one returns. */
export function numberInput(
  name: string,
  get: () => number,
  set: (value: number) => void,
  { min, max, step = 1 }: NumberOptions = {},
): Field {
  const input = element('input');
  input.type = 'number';
  input.setAttribute('aria-label', name);
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.step = String(step);
  // Any decimal is valid; the step only drives the arrows.
  const refresh = () => {
    input.value = String(Math.round(get() * 1000) / 1000);
  };
  input.addEventListener('change', () => {
    const value = input.valueAsNumber;
    const valid = Number.isFinite(value) && value >= (min ?? value) && value <= (max ?? value);
    if (valid) set(value);
    else refresh();
  });
  return { node: input, refresh };
}

export function textInput(name: string, get: () => string, set: (value: string) => void): Field {
  const input = element('input');
  input.setAttribute('aria-label', name);
  input.addEventListener('change', () => set(input.value));
  return {
    node: input,
    refresh: () => {
      input.value = get();
    },
  };
}

export function select<T extends string>(
  name: string,
  options: readonly (readonly [T, string])[],
  get: () => T,
  set: (value: T) => void,
): Field {
  const node = element(
    'select',
    '',
    ...options.map(([value, title]) => {
      const option = element('option', title);
      option.value = value;
      return option;
    }),
  );
  node.setAttribute('aria-label', name);
  node.addEventListener('change', () => set(node.value as T));
  return {
    node,
    refresh: () => {
      node.value = get();
    },
  };
}

export function checkbox(name: string, get: () => boolean, set: (value: boolean) => void): Field {
  const input = element('input');
  input.type = 'checkbox';
  input.addEventListener('change', () => set(input.checked));
  return {
    node: element('label', '', input, document.createTextNode(` ${name}`)),
    refresh: () => {
      input.checked = get();
    },
  };
}

/** Field with its name on the left. The name is repeated in the control for screen readers. */
export function named(name: string, field: Field): Field {
  const title = element('span', name);
  title.setAttribute('aria-hidden', 'true');
  const node = element('div', '', title, field.node);
  node.className = 'field';
  return { node, refresh: field.refresh };
}

export function button(name: string, action: () => void): HTMLButtonElement {
  const node = element('button', name);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function buttons(...nodes: HTMLElement[]): HTMLDivElement {
  const node = element('div', '', ...nodes);
  node.className = 'buttons';
  return node;
}

/** Replaces "{name}" with the values. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
}
