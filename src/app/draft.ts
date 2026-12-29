import { parseTrack, type Track } from '../track/track';

/** Where the editor leaves the track that the game must open. */
const STORAGE_KEY = 'chao-batido.editor.track';

/** Returns false when the browser refuses to store it. */
export function saveDraft(track: Track): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(track));
    return true;
  } catch {
    return false;
  }
}

/** Last track of the editor, or null when there is none. Throws when it is not valid. */
export function loadDraft(): Track | null {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === null ? null : parseTrack(JSON.parse(stored));
}
