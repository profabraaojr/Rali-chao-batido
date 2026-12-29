import type { SurfaceName } from '../src/terrain/surfaces';
import { draftNotes } from '../src/track/notes';
import { type Course, Stage } from '../src/track/stage';
import { NOTE_DETAILS, NOTE_TURNS, SPLIT_COUNT, type Track } from '../src/track/track';
import { element } from '../src/ui/dom';
import type { Text } from '../src/ui/text';
import type { TrackDocument } from './document';
import {
  button,
  buttons,
  checkbox,
  type Field,
  fill,
  type NumberOptions,
  named,
  numberInput,
  select,
  textInput,
} from './fields';
import type { EditorText } from './text';

const POINT_FIELDS: ['x' | 'z' | 'width' | 'lift' | 'bank', NumberOptions][] = [
  ['x', {}],
  ['z', {}],
  ['width', { min: 3, max: 30, step: 0.2 }],
  ['lift', { min: -10, max: 10, step: 0.1 }],
  ['bank', { min: -15, max: 15 }],
];
const BUILDING_FIELDS: ['x' | 'z' | 'heading' | 'width' | 'length' | 'height', NumberOptions][] = [
  ['x', {}],
  ['z', {}],
  ['heading', { min: -180, max: 180, step: 5 }],
  ['width', { min: 1, max: 100 }],
  ['length', { min: 1, max: 100 }],
  ['height', { min: 1, max: 50 }],
];

/** Forms for everything that the map does not edit. */
export class DataPanel {
  #structure = '';
  #refresh: (() => void)[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly document: TrackDocument,
    private readonly text: EditorText,
    private readonly surfaces: Text['surfaces'],
    /** Last track that could be built, or null when the current one cannot. */
    private readonly course: () => Course | null,
  ) {
    document.onChange(() => this.#update());
    this.#update();
  }

  /** Rebuilds only when fields appear or disappear, so that typing never loses the focus. */
  #update(): void {
    const { track, selection, direction } = this.document;
    const structure = JSON.stringify([
      selection,
      direction,
      track.sections.length,
      track.fences.length,
      track.notes[direction].length,
    ]);
    if (structure !== this.#structure) {
      this.#structure = structure;
      this.#refresh = [];
      this.root.replaceChildren(
        this.#selected(),
        this.#track(),
        this.#sections(),
        this.#direction(),
        this.#splits(),
        this.#notes(),
        this.#fences(),
        this.#terrain(),
      );
    }
    for (const refresh of this.#refresh) refresh();
  }

  #use(field: Field): HTMLElement {
    this.#refresh.push(field.refresh);
    return field.node;
  }

  #number(
    name: string,
    get: (track: Readonly<Track>) => number | undefined,
    set: (track: Track, value: number) => void,
    options?: NumberOptions,
  ): Field {
    return numberInput(
      name,
      () => get(this.document.track) ?? 0,
      (value) => this.document.edit((track) => set(track, value)),
      options,
    );
  }

  #removeButton(name: string, remove: (track: Track) => void): HTMLButtonElement {
    const node = button(this.text.row.remove, () => this.document.edit(remove));
    node.setAttribute('aria-label', `${this.text.row.remove}: ${name}`);
    return node;
  }

  #selected(): HTMLElement {
    const { selection } = this.document;
    if (!selection) return section(this.text.point.none);
    const { index } = selection;
    if (selection.kind === 'point') {
      const words = this.text.point;
      return section(
        fill(words.title, { n: index + 1 }),
        ...POINT_FIELDS.map(([key, options]) =>
          this.#use(
            named(
              words[key],
              this.#number(
                words[key],
                (track) => track.points[index]?.[key],
                (track, value) => {
                  const point = track.points[index];
                  if (point) point[key] = value;
                },
                options,
              ),
            ),
          ),
        ),
        buttons(button(words.remove, () => removeSelected(this.document))),
      );
    }
    const words = this.text.building;
    return section(
      fill(words.title, { n: index + 1 }),
      ...BUILDING_FIELDS.map(([key, options]) =>
        this.#use(
          named(
            words[key],
            this.#number(
              words[key],
              (track) => track.buildings[index]?.[key],
              (track, value) => {
                const building = track.buildings[index];
                if (building) building[key] = value;
              },
              options,
            ),
          ),
        ),
      ),
      buttons(button(words.remove, () => removeSelected(this.document))),
    );
  }

  #surfaceSelect(
    name: string,
    get: (track: Readonly<Track>) => SurfaceName | undefined,
    set: (track: Track, value: SurfaceName) => void,
  ): Field {
    return select(
      name,
      Object.entries(this.surfaces) as [SurfaceName, string][],
      () => get(this.document.track) ?? 'packedDirt',
      (value) => this.document.edit((track) => set(track, value)),
    );
  }

  #track(): HTMLElement {
    const words = this.text.track;
    const name = textInput(
      words.name,
      () => this.document.track.name,
      (value) =>
        this.document.edit((track) => {
          track.name = value;
        }),
    );
    const surface = this.#surfaceSelect(
      words.surface,
      (track) => track.surface,
      (track, value) => {
        track.surface = value;
      },
    );
    const runOff = this.#number(
      words.runOff,
      (track) => track.runOff,
      (track, value) => {
        track.runOff = value;
      },
      { min: 20, max: 500 },
    );
    return section(
      words.title,
      this.#use(named(words.name, name)),
      this.#use(named(words.surface, surface)),
      this.#use(named(words.runOff, runOff)),
    );
  }

  /** Fields "from" and "to" of one item. */
  #range(list: 'sections' | 'fences', index: number): HTMLElement[] {
    const { row } = this.text;
    const title = this.text[list].title;
    return (['from', 'to'] as const).map((key) =>
      this.#use(
        this.#number(
          fill(row.at, { list: title, n: index + 1, field: key === 'from' ? row.start : row.end }),
          (track) => track[list][index]?.[key],
          (track, value) => {
            const item = track[list][index];
            if (item) item[key] = value;
          },
          { min: 0, step: 10 },
        ),
      ),
    );
  }

  #sections(): HTMLElement {
    const words = this.text.sections;
    const { row } = this.text;
    const rows = this.document.track.sections.map((_, index) => {
      const surface = this.#surfaceSelect(
        fill(row.at, { list: words.title, n: index + 1, field: row.surface }),
        (track) => track.sections[index]?.surface,
        (track, value) => {
          const item = track.sections[index];
          if (item) item.surface = value;
        },
      );
      return line(
        ...this.#range('sections', index),
        this.#use(surface),
        this.#removeButton(`${words.title} ${index + 1}`, (track) =>
          track.sections.splice(index, 1),
        ),
      );
    });
    const add = button(words.add, () =>
      this.document.edit((track) => {
        const from = track.sections.at(-1)?.to ?? 0;
        track.sections.push({ from, to: from + 100, surface: 'gravel' });
      }),
    );
    return section(words.title, hint(words.hint), ...rows, buttons(add));
  }

  #fences(): HTMLElement {
    const words = this.text.fences;
    const rows = this.document.track.fences.map((_, index) =>
      line(
        ...this.#range('fences', index),
        this.#removeButton(`${words.title} ${index + 1}`, (track) => track.fences.splice(index, 1)),
      ),
    );
    const add = button(words.add, () =>
      this.document.edit((track) => {
        const from = track.fences.at(-1)?.to ?? 0;
        track.fences.push({ from, to: from + 100 });
      }),
    );
    return section(words.title, hint(words.hint), ...rows, buttons(add));
  }

  #direction(): HTMLElement {
    const words = this.text.direction;
    const options = (['forward', 'reverse'] as const).map((direction) => {
      const node = button(words[direction], () => this.document.show(direction));
      node.setAttribute('aria-pressed', String(this.document.direction === direction));
      return node;
    });
    return section(words.title, buttons(...options));
  }

  #splits(): HTMLElement {
    const words = this.text.splits;
    const { direction } = this.document;
    const fields = Array.from({ length: SPLIT_COUNT }, (_, index) =>
      this.#use(
        this.#number(
          `${words.title} ${index + 1}`,
          (track) => track.splits[direction][index],
          (track, value) => {
            track.splits[direction][index] = value;
          },
          { min: 1, step: 10 },
        ),
      ),
    );
    const spread = button(words.spread, () => {
      const course = this.course();
      if (!course) return;
      const length = course.path.length - 2 * course.track.runOff;
      this.document.edit((track) => {
        track.splits[direction] = fields.map((_, i) =>
          Math.round(((i + 1) * length) / (SPLIT_COUNT + 1)),
        );
      });
    });
    return section(words.title, hint(words.hint), line(...fields), buttons(spread));
  }

  #notes(): HTMLElement {
    const words = this.text.notes;
    const { direction, track } = this.document;
    const rows = track.notes[direction].map((_, index) => {
      const note = (from: Readonly<Track>) => from.notes[direction][index];
      const title = (field: string) =>
        fill(this.text.row.at, { list: words.title, n: index + 1, field });
      const at = this.#number(
        title(words.at),
        (from) => note(from)?.at,
        (to, value) => {
          const item = note(to);
          if (item) item.at = value;
        },
        { min: 0, step: 5 },
      );
      const turn = select(
        title(words.turn),
        NOTE_TURNS.map((value) => [value, words[value]] as const),
        () => note(this.document.track)?.turn ?? 'none',
        (value) =>
          this.document.edit((to) => {
            const item = note(to);
            if (item) item.turn = value;
          }),
      );
      const grade = select(
        title(words.grade),
        ['1', '2', '3', '4', '5', '6'].map((value) => [value, value] as const),
        () => String(note(this.document.track)?.grade ?? 6),
        (value) =>
          this.document.edit((to) => {
            const item = note(to);
            if (item) item.grade = Number(value);
          }),
      );
      const details = NOTE_DETAILS.map((detail) =>
        checkbox(
          words[detail],
          () => note(this.document.track)?.details.includes(detail) ?? false,
          (checked) =>
            this.document.edit((to) => {
              const item = note(to);
              if (!item) return;
              item.details = item.details.filter((other) => other !== detail);
              if (checked) item.details.push(detail);
            }),
        ),
      );
      const node = line(
        ...[at, turn, grade, ...details].map((field) => this.#use(field)),
        this.#removeButton(`${words.title} ${index + 1}`, (to) =>
          to.notes[direction].splice(index, 1),
        ),
      );
      node.classList.add('note');
      return node;
    });
    const draft = button(words.draft, () => {
      const course = this.course();
      const existing = this.document.track.notes[direction].length > 0;
      if (!course || (existing && !window.confirm(words.replace))) return;
      const notes = draftNotes(new Stage(course, direction));
      this.document.edit((to) => {
        to.notes[direction] = notes;
      });
    });
    const add = button(words.add, () =>
      this.document.edit((to) => {
        const last = to.notes[direction].at(-1)?.at ?? 0;
        to.notes[direction].push({ at: last + 50, turn: 'left', grade: 5, details: [] });
      }),
    );
    return section(words.title, hint(words.hint), buttons(draft, add), ...rows);
  }

  #terrain(): HTMLElement {
    const words = this.text.terrain;
    const terrain = (
      [
        ['seed', { min: 1 }],
        ['hillHeight', { min: 0, max: 200 }],
        ['hillSize', { min: 50, max: 2000, step: 10 }],
      ] as const
    ).map(([key, options]) =>
      named(
        words[key],
        this.#number(
          words[key],
          (track) => track.terrain[key],
          (track, value) => {
            track.terrain[key] = value;
          },
          options,
        ),
      ),
    );
    const plants = (
      [
        ['seed', words.plantSeed, { min: 1 }],
        ['trees', words.trees, { min: 0, max: 200 }],
        ['bushes', words.bushes, { min: 0, max: 200 }],
      ] as const
    ).map(([key, name, options]) =>
      named(
        name,
        this.#number(
          name,
          (track) => track.vegetation[key],
          (track, value) => {
            track.vegetation[key] = value;
          },
          options,
        ),
      ),
    );
    return section(words.title, ...[...terrain, ...plants].map((field) => this.#use(field)));
  }
}

/** Smallest number of points of a road. */
const MIN_POINTS = 4;

export function removeSelected(document: TrackDocument): void {
  const { selection, track } = document;
  if (!selection) return;
  if (selection.kind === 'point' && track.points.length <= MIN_POINTS) return;
  document.select(null);
  document.edit((next) => {
    const list = selection.kind === 'point' ? next.points : next.buildings;
    list.splice(selection.index, 1);
  });
}

export function section(title: string, ...children: Node[]): HTMLElement {
  return element('section', '', element('h2', title), ...children);
}

function hint(content: string): HTMLElement {
  const node = element('p', content);
  node.className = 'hint';
  return node;
}

function line(...children: Node[]): HTMLElement {
  const node = element('div', '', ...children);
  node.className = 'row';
  return node;
}
