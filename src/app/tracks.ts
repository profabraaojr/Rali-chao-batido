import chapada from '../../content/tracks/chapada.json';
import olaria from '../../content/tracks/olaria.json';
import pantanal from '../../content/tracks/pantanal.json';
import saoJeronimo from '../../content/tracks/sao-jeronimo.json';
import { parseTrack, type Track } from '../track/track';

export interface TrackEntry {
  id: 'olaria' | 'sao-jeronimo' | 'chapada' | 'pantanal';
  track: Track;
  /** Table mountains on the horizon. */
  mountains: boolean;
}

/**
 * Courses of the game. They are fictional, inspired by places of Mato Grosso, and none of them
 * reproduces a road or the real relief.
 */
export const TRACKS: readonly TrackEntry[] = [
  { id: 'olaria', track: parseTrack(olaria), mountains: false },
  { id: 'sao-jeronimo', track: parseTrack(saoJeronimo), mountains: true },
  { id: 'chapada', track: parseTrack(chapada), mountains: true },
  { id: 'pantanal', track: parseTrack(pantanal), mountains: false },
];

export const findTrack = (id: string): TrackEntry =>
  TRACKS.find((entry) => entry.id === id) ?? (TRACKS[0] as TrackEntry);
