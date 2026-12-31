import type { CameraMode } from '../camera/car-camera';
import { type Graphics, LEVELS, type Level, PRESETS } from '../render/graphics';
import type { Direction, TimeOfDay, Weather } from '../track/track';
import type { Assists } from '../vehicle/vehicle';

/** Preferences of this device. They are not part of the profile, which can move between devices. */
export interface Settings {
  camera: CameraMode;
  assist: AssistLevel;
  /** `essential` leaves only what the driver needs on the race screen. */
  hud: 'full' | 'essential';
  /** Shake and tilt of the camera. */
  shake: boolean;
  /** Mud and water on the lens. */
  lens: boolean;
  /** Buttons on the screen. `auto` shows them where the pointer is a finger. */
  touch: 'auto' | 'on' | 'off';
  steering: 'arrows' | 'wheel' | 'tilt';
  /** Distance and height of the cameras that follow the car. */
  reach: 'near' | 'normal' | 'far';
  rise: 'low' | 'normal' | 'high';
  buttons: 'small' | 'medium' | 'large';
  vibration: boolean;
  /** Frames per second on the screen. */
  fps: boolean;
  /** Film of the opening, before the menu. */
  intro: boolean;
  /** Marks of crashes on the car. */
  damage: boolean;
  graphics: Graphics;
  /** Volume of each kind of sound, in per cent. */
  volumes: Volumes;
  race: { track: string; direction: Direction; time: TimeOfDay; weather: Weather };
}

export const SOUNDS = ['engine', 'effects', 'ambient', 'music', 'interface'] as const;
export type Volumes = Record<(typeof SOUNDS)[number], number>;

export type AssistLevel = 'beginner' | 'intermediate' | 'pro';

/** What each level turns on. The physics of the car is the same in all of them. */
export const ASSISTS: Record<AssistLevel, Assists> = {
  beginner: { automatic: true, antiLock: true, tractionControl: true, stability: true },
  intermediate: { automatic: true, antiLock: true, tractionControl: false, stability: true },
  pro: { automatic: false, antiLock: false, tractionControl: false, stability: false },
};

export const CHOICES = {
  camera: ['chase', 'far', 'top', 'hood', 'bumper', 'cockpit', 'dynamic'],
  reach: ['near', 'normal', 'far'],
  rise: ['low', 'normal', 'high'],
  assist: ['beginner', 'intermediate', 'pro'],
  hud: ['full', 'essential'],
  direction: ['forward', 'reverse'],
  time: ['dawn', 'morning', 'day', 'evening', 'sunset', 'dusk'],
  weather: ['dry', 'rain', 'changing'],
  touch: ['auto', 'on', 'off'],
  volume: [100, 75, 50, 25, 0],
  steering: ['arrows', 'wheel', 'tilt'],
  buttons: ['small', 'medium', 'large'],
} as const;

/** The value after this one, going round. */
export const nextChoice = <T>(list: readonly T[], value: T): T =>
  list[(list.indexOf(value) + 1) % list.length] ?? value;

const KEY = 'chao-batido.settings';

export const defaultSettings = (reducedMotion = false): Settings => ({
  camera: 'chase',
  assist: 'beginner',
  hud: 'full',
  shake: !reducedMotion,
  lens: true,
  touch: 'auto',
  steering: 'arrows',
  reach: 'normal',
  rise: 'normal',
  buttons: 'medium',
  vibration: true,
  fps: false,
  intro: true,
  damage: true,
  graphics: PRESETS.high,
  volumes: { engine: 75, effects: 75, ambient: 75, music: 50, interface: 75 },
  race: { track: 'olaria', direction: 'forward', time: 'day', weather: 'dry' },
});

/** Each choice of the graphics by itself, so that an unknown one does not undo the others. */
function graphicsOf(stored: unknown, fallback: Graphics): Graphics {
  const data = (stored ?? {}) as Partial<Record<keyof Graphics, unknown>>;
  const level = (key: Exclude<keyof Graphics, 'reflection' | 'blur'>): Level =>
    LEVELS.find((known) => known === data[key]) ?? fallback[key];
  return {
    resolution: level('resolution'),
    shadows: level('shadows'),
    distance: level('distance'),
    vegetation: level('vegetation'),
    particles: level('particles'),
    reflection: typeof data.reflection === 'boolean' ? data.reflection : fallback.reflection,
    blur: typeof data.blur === 'boolean' ? data.blur : fallback.blur,
  };
}

/** Reads stored preferences. A value that is missing or unknown takes the default. */
export function parseSettings(stored: string | null, fallback = defaultSettings()): Settings {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(stored ?? '{}');
    if (typeof parsed === 'object' && parsed !== null) data = parsed as Record<string, unknown>;
  } catch {
    // Damaged preferences are only preferences.
  }
  const race = (typeof data.race === 'object' && data.race !== null ? data.race : {}) as Record<
    string,
    unknown
  >;
  const one = <T>(list: readonly T[], value: unknown, other: T): T =>
    list.includes(value as T) ? (value as T) : other;
  const flag = (value: unknown, other: boolean) => (typeof value === 'boolean' ? value : other);
  return {
    camera: one(CHOICES.camera, data.camera, fallback.camera),
    assist: one(CHOICES.assist, data.assist, fallback.assist),
    hud: one(CHOICES.hud, data.hud, fallback.hud),
    shake: flag(data.shake, fallback.shake),
    lens: flag(data.lens, fallback.lens),
    touch: one(CHOICES.touch, data.touch, fallback.touch),
    steering: one(CHOICES.steering, data.steering, fallback.steering),
    reach: one(CHOICES.reach, data.reach, fallback.reach),
    rise: one(CHOICES.rise, data.rise, fallback.rise),
    buttons: one(CHOICES.buttons, data.buttons, fallback.buttons),
    vibration: flag(data.vibration, fallback.vibration),
    fps: flag(data.fps, fallback.fps),
    intro: flag(data.intro, fallback.intro),
    damage: flag(data.damage, fallback.damage),
    graphics: graphicsOf(data.graphics, fallback.graphics),
    volumes: Object.fromEntries(
      SOUNDS.map((name) => {
        const stored = (data.volumes as Record<string, unknown> | undefined)?.[name];
        return [name, one(CHOICES.volume, stored, fallback.volumes[name])];
      }),
    ) as Volumes,
    race: {
      track: typeof race.track === 'string' ? race.track : fallback.race.track,
      direction: one(CHOICES.direction, race.direction, fallback.race.direction),
      time: one(CHOICES.time, race.time, fallback.race.time),
      weather: one(CHOICES.weather, race.weather, fallback.race.weather),
    },
  };
}

/** Keeps the preferences. A browser that refuses to store only forgets them on leaving. */
export class SettingsStore {
  current: Settings;

  constructor(
    private readonly slots: Pick<Storage, 'getItem' | 'setItem'> | null,
    reducedMotion = false,
  ) {
    let stored: string | null = null;
    try {
      stored = slots?.getItem(KEY) ?? null;
    } catch {
      stored = null;
    }
    this.current = parseSettings(stored, defaultSettings(reducedMotion));
  }

  update(change: (settings: Settings) => void): void {
    change(this.current);
    try {
      this.slots?.setItem(KEY, JSON.stringify(this.current));
    } catch {
      // Full or blocked storage.
    }
  }
}
