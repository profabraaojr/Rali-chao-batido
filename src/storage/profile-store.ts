import { createProfile, type Profile, parseProfile } from '../game/profile';
import type { ProfileKeeper } from '../game/stage-log';

const MAIN = 'chao-batido.profile';
/** The profile before the last change. */
const BACKUP = 'chao-batido.profile.backup';
/** A profile that this version could not read, kept so that nothing is lost. */
const DAMAGED = 'chao-batido.profile.damaged';
/** Before the profile existed, only the chosen car was kept. */
const OLD_CAR = 'chao-batido-car';

type Slots = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * - saved: everything is stored;
 * - recovered: the backup was used, because the profile could not be read;
 * - lost: neither could be read, and the player starts again;
 * - unsaved: the browser refuses to store, and the progress lasts until the page is closed.
 */
export type ProfileStatus = 'saved' | 'recovered' | 'lost' | 'unsaved';

/** Keeps the profile in the browser. Without `slots`, it only lasts while the page is open. */
export class ProfileStore implements ProfileKeeper {
  #current = createProfile();
  #status: ProfileStatus = 'saved';

  constructor(private readonly slots: Slots | null) {
    if (!slots) {
      this.#status = 'unsaved';
      return;
    }
    try {
      this.#open(slots);
    } catch {
      this.#status = 'unsaved';
    }
  }

  get current(): Profile {
    return this.#current;
  }

  get status(): ProfileStatus {
    return this.#status;
  }

  update(change: (profile: Profile) => void): void {
    const profile = structuredClone(this.#latest());
    change(profile);
    this.#save(profile);
  }

  /** Takes the place of the whole profile. The previous one becomes the backup. */
  replace(profile: Profile): void {
    this.#save(structuredClone(profile));
  }

  erase(): void {
    this.#current = createProfile();
    try {
      for (const slot of [MAIN, BACKUP, DAMAGED]) this.slots?.removeItem(slot);
      if (this.slots) this.#status = 'saved';
    } catch {
      this.#status = 'unsaved';
    }
  }

  #open(slots: Slots): void {
    const main = slots.getItem(MAIN);
    const profile = read(main);
    if (profile) {
      this.#current = profile;
      return;
    }
    const backup = read(slots.getItem(BACKUP));
    if (main !== null) {
      this.#status = backup ? 'recovered' : 'lost';
      slots.setItem(DAMAGED, main);
      // Otherwise the next change would put the damaged text in the place of the backup.
      slots.removeItem(MAIN);
    }
    if (backup) this.#current = backup;
    else if (main === null) {
      this.#current.car = slots.getItem(OLD_CAR);
      slots.removeItem(OLD_CAR);
      if (this.#current.car !== null) this.#save(this.#current);
    }
  }

  /** Another tab of the game may have changed the profile. */
  #latest(): Profile {
    if (this.#status === 'unsaved') return this.#current;
    try {
      return read(this.slots?.getItem(MAIN) ?? null) ?? this.#current;
    } catch {
      return this.#current;
    }
  }

  #save(profile: Profile): void {
    this.#current = profile;
    if (!this.slots) return;
    try {
      const previous = this.slots.getItem(MAIN);
      if (read(previous) && previous !== null) this.slots.setItem(BACKUP, previous);
      this.slots.setItem(MAIN, JSON.stringify(profile));
      if (this.#status === 'unsaved') this.#status = 'saved';
    } catch {
      this.#status = 'unsaved';
    }
  }
}

function read(text: string | null): Profile | null {
  if (text === null) return null;
  try {
    return parseProfile(JSON.parse(text));
  } catch {
    return null;
  }
}

/** The storage of the browser, or null where even asking for it is forbidden. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
