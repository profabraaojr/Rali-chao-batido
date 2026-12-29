import type { Direction, Track } from '../src/track/track';

export type Selection = { kind: 'point' | 'building'; index: number } | null;

const MAX_UNDO = 200;

/** Track being edited, with selection and undo. Every change goes through here. */
export class TrackDocument {
  #track: Track;
  #selection: Selection = null;
  #direction: Direction = 'forward';
  #past: Track[] = [];
  #future: Track[] = [];
  readonly #listeners: (() => void)[] = [];

  constructor(track: Track) {
    this.#track = track;
  }

  get track(): Readonly<Track> {
    return this.#track;
  }

  get selection(): Selection {
    return this.#selection;
  }

  /** Direction whose splits and notes are shown. */
  get direction(): Direction {
    return this.#direction;
  }

  get canUndo(): boolean {
    return this.#past.length > 0;
  }

  get canRedo(): boolean {
    return this.#future.length > 0;
  }

  onChange(listener: () => void): void {
    this.#listeners.push(listener);
  }

  /**
   * Applies a change to a copy of the track.
   * @param continues true when it is part of the previous change, as in a drag
   */
  edit(change: (track: Track) => void, continues = false): void {
    const next = structuredClone(this.#track);
    change(next);
    if (!continues) this.#past = [...this.#past.slice(1 - MAX_UNDO), this.#track];
    this.#future = [];
    this.#set(next);
  }

  undo(): void {
    const previous = this.#past.pop();
    if (!previous) return;
    this.#future.push(this.#track);
    this.#set(previous);
  }

  redo(): void {
    const next = this.#future.pop();
    if (!next) return;
    this.#past.push(this.#track);
    this.#set(next);
  }

  select(selection: Selection): void {
    this.#selection = selection;
    this.#notify();
  }

  show(direction: Direction): void {
    this.#direction = direction;
    this.#notify();
  }

  #set(track: Track): void {
    this.#track = track;
    const selected = this.#selection;
    const list = selected?.kind === 'building' ? track.buildings : track.points;
    if (selected && selected.index >= list.length) this.#selection = null;
    this.#notify();
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}
