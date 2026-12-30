import { describe, expect, it } from 'vitest';
import {
  CHOICES,
  defaultSettings,
  nextChoice,
  parseSettings,
  SettingsStore,
} from '../../src/storage/settings';

describe('preferences', () => {
  it('take the default for what is missing, unknown or damaged', () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings('{broken')).toEqual(defaultSettings());
    const mixed = parseSettings('{"camera":"moon","assist":"pro","race":{"weather":"rain"}}');
    expect(mixed.camera).toBe('chase');
    expect(mixed.assist).toBe('pro');
    expect(mixed.race).toEqual({
      track: 'olaria',
      direction: 'forward',
      time: 'day',
      weather: 'rain',
    });
  });

  it('are kept, and survive a browser that refuses to store', () => {
    let stored = '';
    const slots = {
      getItem: () => stored || null,
      setItem: (_: string, v: string) => (stored = v),
    };
    new SettingsStore(slots).update((s) => {
      s.camera = 'hood';
    });
    expect(new SettingsStore(slots).current.camera).toBe('hood');

    const refusing = new SettingsStore({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(() => refusing.update((s) => (s.lens = false))).not.toThrow();
  });

  it('go round each list of choices', () => {
    expect(nextChoice(CHOICES.assist, 'beginner')).toBe('intermediate');
    expect(nextChoice(CHOICES.assist, 'pro')).toBe('beginner');
  });

  it('start without camera motion for who asks for less movement', () => {
    expect(defaultSettings(true).shake).toBe(false);
  });
});
