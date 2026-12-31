import {
  type ExtraId,
  FINISHES,
  factoryPaint,
  type PaintArea,
  type PaintJob,
  RIM_STYLES,
  STRIPES,
  SWATCHES,
} from '../game/paint';
import type { PaintZones } from '../render/paint-job';
import { element } from './dom';
import { type IconName, icon } from './icons';
import type { Text } from './text';

const STRIPE_ICONS = { centre: 'stripeTop', side: 'stripeSide' } as const;

export interface PaintBench {
  zones: PaintZones;
  /** The area whose colours are on the screen. */
  area: PaintArea;
  job: PaintJob;
  text: Text;
  /** Shows the car with another paint; `key` tells which control made it. */
  change: (job: PaintJob, area: PaintArea, key: string) => void;
}

function choice(
  label: string,
  key: string,
  chosen: boolean,
  run: () => void,
  name?: IconName,
): HTMLButtonElement {
  const button = element('button', label);
  if (name) button.prepend(icon(name));
  button.type = 'button';
  button.dataset.key = key;
  button.setAttribute('aria-pressed', String(chosen));
  button.addEventListener('click', run);
  return button;
}

/** @param listed one choice under the other, each with its drawing */
function group(title: string, name: IconName, listed: boolean, ...children: Node[]): HTMLElement {
  const box = element('div', '', ...children);
  box.className = listed ? 'choices list' : 'choices';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', title);
  const section = element(
    'section',
    '',
    element('h2', '', icon(name), element('span', title)),
    box,
  );
  section.className = 'card';
  return section;
}

/** Areas of the car, the colours of one of them, the finish and the decoration. */
export function paintContent({ zones, area, job, text, change }: PaintBench): HTMLElement[] {
  const words = text.paint;
  const nameOf = (id: PaintArea) => words.areas[zones.names?.[id] ?? id];
  const extra = (id: ExtraId) => {
    const key = `extra-${id}`;
    const has = job.extras?.includes(id) ?? false;
    const extras = has
      ? (job.extras ?? []).filter((other) => other !== id)
      : [...(job.extras ?? []), id];
    return choice(words.extras[id], key, has, () => change({ ...job, extras }, area, key));
  };
  const current = job.colors[area];
  const colour = (value: string | undefined, key: string) => {
    const colors = { ...job.colors };
    if (value) colors[area] = value;
    else delete colors[area];
    change({ ...job, colors }, area, key);
  };

  const swatches = Object.entries(SWATCHES).map(([name, value]) => {
    const key = `color-${name}`;
    const button = choice('', key, current === value, () => colour(value, key));
    button.className = 'swatch';
    button.style.background = value;
    button.setAttribute('aria-label', words.colors[name as keyof typeof SWATCHES]);
    return button;
  });

  // The picker of the system also takes a colour written as numbers.
  const picker = element('input');
  picker.type = 'color';
  picker.dataset.key = 'color-own';
  picker.value = current ?? SWATCHES.red;
  picker.addEventListener('change', () => colour(picker.value, 'color-own'));
  const own = element('label', '', element('span', words.own), picker);
  own.append(element('b', current?.toUpperCase() ?? ''));
  own.className = 'own';

  const pick = <T extends string | undefined>(
    property: 'wheels' | 'stripes' | 'finish',
    value: T,
    label: string,
    name?: IconName,
  ) => {
    const key = `${property}-${value ?? 'factory'}`;
    return choice(
      label,
      key,
      job[property] === value,
      () => change({ ...job, [property]: value }, area, key),
      name,
    );
  };
  const decoration = (plain: boolean, label: string, name: IconName) => {
    const key = plain ? 'deco-plain' : 'deco-racing';
    const chosen = (job.plain === true) === plain;
    return choice(label, key, chosen, () => change({ ...job, plain }, area, key), name);
  };

  return [
    group(
      words.area,
      'car',
      false,
      ...zones.areas.map((id) =>
        choice(nameOf(id), `area-${id}`, id === area, () => change(job, id, `area-${id}`)),
      ),
    ),
    group(
      `${words.colour}: ${nameOf(area)}`,
      'palette',
      false,
      choice(words.factory, 'color-factory', !current, () => colour(undefined, 'color-factory')),
      ...swatches,
      own,
    ),
    group(
      words.finish,
      'brush',
      false,
      ...[undefined, ...FINISHES].map((finish) =>
        pick('finish', finish, finish ? words.finishes[finish] : words.factory),
      ),
    ),
    group(
      words.wheels,
      'wheel',
      true,
      ...[undefined, ...RIM_STYLES].map((wheels) =>
        pick('wheels', wheels, wheels ? words.rims[wheels] : words.factory, 'wheel'),
      ),
    ),
    ...(zones.sideStripe
      ? [
          group(
            words.stripes,
            'sticker',
            true,
            ...[undefined, ...STRIPES].map((stripes) =>
              pick(
                'stripes',
                stripes,
                stripes ? words.stripeKinds[stripes] : words.noStripes,
                stripes ? STRIPE_ICONS[stripes] : 'none',
              ),
            ),
          ),
        ]
      : []),
    ...(zones.extras
      ? [group(words.accessories, 'sliders', false, ...zones.extras.map(extra))]
      : []),
    group(
      words.decoration,
      'flag',
      true,
      ...(zones.oneColour
        ? []
        : [decoration(false, words.racing, 'flag'), decoration(true, words.plain, 'spray')]),
      choice(
        words.allFactory,
        'all-factory',
        false,
        () => change(factoryPaint(), area, 'all-factory'),
        'car',
      ),
    ),
  ];
}
