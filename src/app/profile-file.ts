import { type Profile, parseProfile } from '../game/profile';

/** A real profile has a few kilobytes. */
const LARGEST_FILE = 1_000_000;

/** Hands the profile to the player as a file. */
export function downloadProfile(profile: Profile): void {
  const file = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'chao-batido-perfil.json';
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Asks for a file. The answer fails when it is not a profile, and never comes if nothing is chosen. */
export function chooseProfileFile(): Promise<Profile> {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  return new Promise((resolve, reject) => {
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > LARGEST_FILE) reject(new Error('The file is too large to be a profile'));
      else
        file
          .text()
          .then((text) => resolve(parseProfile(JSON.parse(text))))
          .catch(reject);
    });
    input.click();
  });
}
