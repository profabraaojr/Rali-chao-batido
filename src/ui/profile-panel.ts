import { cleanName, NAME_LENGTH, PHYSICS, type Profile } from '../game/profile';
import type { ProfileStatus } from '../storage/profile-store';
import { element } from './dom';
import { formatTime } from './format';
import type { Text } from './text';

/** Tells the player when the progress is at risk. */
export function profileWarning(status: ProfileStatus, text: Text): HTMLElement[] {
  if (status === 'saved') return [];
  const warning = element('p', text.profile[status]);
  warning.setAttribute('role', 'alert');
  return [warning];
}

/** Best times and completed races, with a warning when the profile is not safe. */
/** Field where the player writes the name. It is saved when the player leaves the field. */
export function nameField(
  { name }: Profile,
  text: Text,
  save: (name: string) => void,
): HTMLElement {
  const input = element('input');
  input.type = 'text';
  input.value = name ?? '';
  input.maxLength = NAME_LENGTH;
  input.autocomplete = 'off';
  input.placeholder = text.profile.namePlace;
  input.addEventListener('change', () => {
    input.value = cleanName(input.value);
    save(input.value);
  });
  const label = element('label', '', element('span', text.profile.name), input);
  label.className = 'name';
  return label;
}

export function profileContent(
  { stages }: Profile,
  status: ProfileStatus,
  carName: (id: string) => string,
  text: Text,
  locale: string,
): Node[] {
  const words = text.profile;
  const content: Node[] = profileWarning(status, text);
  if (stages.length === 0) return [...content, element('p', words.empty)];

  const head = [words.stage, words.races, words.best].map((name) => element('th', name));
  const rows = stages.map(
    ({ track, direction, car, preparation, weather, physics, finished, best }) =>
      element(
        'tr',
        '',
        element(
          'th',
          `${track}, ${text.menu[direction]}${weather ? ` (${words[weather]})` : ''}`,
          element(
            'small',
            `${carName(car)}${preparation === 'prepared' ? `, ${words.prepared}` : ''}${physics === PHYSICS ? '' : `, ${words.oldPhysics}`}`,
          ),
        ),
        element('td', finished.toLocaleString(locale)),
        element('td', best ? formatTime(best.time, locale) : '–'),
      ),
  );
  content.push(
    element(
      'table',
      '',
      element('thead', '', element('tr', '', ...head)),
      element('tbody', '', ...rows),
    ),
  );
  return content;
}
