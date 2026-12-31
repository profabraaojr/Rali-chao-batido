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
import type { Text } from './text';

export interface PaintBench {
  zones: PaintZones;
  /** The area whose colours are on the screen. */
  area: PaintArea;
  job: PaintJob;
  text: Text;
  /** Shows the car with another paint; `key` tells which control made it. */
  change: (job: PaintJob, area: PaintArea, key: string) => void;
}

function choice(label: string, key: string, chosen: boolean, run: () => void): HTMLButtonElement {
  const button = element('button', label);
  button.type = 'button';
  button.dataset.key = key;
  button.setAttribute('aria-pressed', String(chosen));
  button.addEventListener('click', run);
  return button;
}

function group(title: string, ...children: Node[]): HTMLElement {
  const box = element('div', '', ...children);
  box.className = 'choices';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', title);
  const section = element('section', '', element('h2', title), box);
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

  return [
    group(
      words.area,
      ...zones.areas.map((name) =>
        choice(nameOf(name), `area-${name}`, name === area, () =>
          change(job, name, `area-${name}`),
        ),
      ),
    ),
    group(
      `${words.colour}: ${nameOf(area)}`,
      choice(words.factory, 'color-factory', !current, () => colour(undefined, 'color-factory')),
      ...swatches,
      own,
    ),
    group(
      words.finish,
      ...[undefined, ...FINISHES].map((finish) => {
        const key = `finish-${finish ?? 'factory'}`;
        return choice(
          finish ? words.finishes[finish] : words.factory,
          key,
          job.finish === finish,
          () => change({ ...job, finish }, area, key),
        );
      }),
    ),
    group(
      words.wheels,
      ...[undefined, ...RIM_STYLES].map((wheels) => {
        const key = `wheels-${wheels ?? 'factory'}`;
        return choice(wheels ? words.rims[wheels] : words.factory, key, job.wheels === wheels, () =>
          change({ ...job, wheels }, area, key),
        );
      }),
    ),
    ...(zones.sideStripe
      ? [
          group(
            words.stripes,
            ...[undefined, ...STRIPES].map((stripes) => {
              const key = `stripes-${stripes ?? 'none'}`;
              return choice(
                stripes ? words.stripeKinds[stripes] : words.noStripes,
                key,
                job.stripes === stripes,
                () => change({ ...job, stripes }, area, key),
              );
            }),
          ),
        ]
      : []),
    ...(zones.extras ? [group(words.accessories, ...zones.extras.map(extra))] : []),
    group(
      words.decoration,
      ...(zones.oneColour
        ? []
        : [
            choice(words.racing, 'deco-racing', !job.plain, () =>
              change({ ...job, plain: false }, area, 'deco-racing'),
            ),
            choice(words.plain, 'deco-plain', job.plain === true, () =>
              change({ ...job, plain: true }, area, 'deco-plain'),
            ),
          ]),
      choice(words.allFactory, 'all-factory', false, () =>
        change(factoryPaint(), area, 'all-factory'),
      ),
    ),
  ];
}
