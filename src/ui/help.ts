import { element } from './dom';
import type { Text } from './text';

/** Collapsible list of commands. */
export function controlsHelp({ controls }: Text): HTMLElement {
  const { title, ...lines } = controls;
  return element(
    'details',
    '',
    element('summary', title),
    element('ul', '', ...Object.values(lines).map((line) => element('li', line))),
  );
}
