import { describe, expect, it } from 'vitest';
import { createProfile, type Profile, parseProfile, type StageKey } from '../../src/game/profile';
import { StageLog, sectorTimes } from '../../src/game/stage-log';
import { ProfileStore } from '../../src/storage/profile-store';

const MAIN = 'chao-batido.profile';
const BACKUP = `${MAIN}.backup`;
const DAMAGED = `${MAIN}.damaged`;

const key: StageKey = { track: 'A', direction: 'forward', car: 'tiziu', preparation: 'original' };
const race = (time: number, clean = true) => ({
  time,
  splitTimes: [time * 0.25, time * 0.5, time * 0.75],
  clean,
});

/** Storage of a browser, which can start to refuse writing. */
function createSlots(content: Record<string, string> = {}) {
  const slots = new Map(Object.entries(content));
  return {
    slots,
    full: false,
    getItem: (name: string) => slots.get(name) ?? null,
    setItem(name: string, text: string) {
      if (this.full) throw new Error('QuotaExceededError');
      slots.set(name, text);
    },
    removeItem: (name: string) => {
      slots.delete(name);
    },
  };
}

const withCar = (car: string): string => JSON.stringify({ ...createProfile(), car });

describe('StageLog', () => {
  it('counts every race and keeps only the fastest clean one', () => {
    const store = new ProfileStore(createSlots());
    const log = new StageLog(store, key);
    expect(log.best).toBeUndefined();
    expect(log.finish(race(90, false))).toBe('penalised');
    expect(log.best).toBeUndefined();
    expect(log.finish(race(100))).toBe('first');
    expect(log.finish(race(110))).toBe('slower');
    expect(log.finish(race(80, false))).toBe('penalised');
    expect(log.finish(race(95))).toBe('best');
    expect(log.best).toEqual({ time: 95, splitTimes: [23.75, 47.5, 71.25] });
    expect(store.current.stages[0]?.finished).toBe(5);
  });

  it('separates cars, directions and tracks', () => {
    const store = new ProfileStore(createSlots());
    new StageLog(store, key).finish(race(100));
    for (const other of [{ car: 'rx-01' }, { direction: 'reverse' as const }, { track: 'B' }]) {
      expect(new StageLog(store, { ...key, ...other }).best).toBeUndefined();
    }
  });

  it('splits the time into four sectors', () => {
    expect(sectorTimes({ time: 100, splitTimes: [20, 50, 80] })).toEqual([20, 30, 30, 20]);
  });
});

describe('ProfileStore', () => {
  it('keeps the profile between visits', () => {
    const slots = createSlots();
    new StageLog(new ProfileStore(slots), key).finish(race(100));
    const next = new ProfileStore(slots);
    expect(next.status).toBe('saved');
    expect(new StageLog(next, key).best?.time).toBe(100);
  });

  it('brings the car chosen before the profile existed', () => {
    const slots = createSlots({ 'chao-batido-car': 'rx-01' });
    expect(new ProfileStore(slots).current.car).toBe('rx-01');
    expect(slots.slots.has('chao-batido-car')).toBe(false);
    expect(new ProfileStore(slots).current.car).toBe('rx-01');
  });

  it.each(['{"version":1,"car":', '{}', 'null', '{"version":99,"car":null,"stages":[]}'])(
    'recovers the backup when the profile is %s, and keeps the damaged text',
    (damaged) => {
      const slots = createSlots({ [MAIN]: damaged, [BACKUP]: withCar('rx-01') });
      const store = new ProfileStore(slots);
      expect(store.status).toBe('recovered');
      expect(store.current.car).toBe('rx-01');
      expect(slots.getItem(DAMAGED)).toBe(damaged);
      // Also when the page is closed before anything is saved again.
      expect(new ProfileStore(slots).current.car).toBe('rx-01');
    },
  );

  it('starts again when nothing can be read', () => {
    const store = new ProfileStore(createSlots({ [MAIN]: 'x', [BACKUP]: 'y' }));
    expect(store.status).toBe('lost');
    expect(store.current).toEqual(createProfile());
  });

  it('keeps the progress in memory when the browser refuses to store', () => {
    const slots = createSlots();
    const store = new ProfileStore(slots);
    const log = new StageLog(store, key);
    log.finish(race(100));
    slots.full = true;
    log.finish(race(90));
    log.finish(race(80));
    expect(store.status).toBe('unsaved');
    expect(log.best?.time).toBe(80);
    slots.full = false;
    log.finish(race(70));
    expect(store.status).toBe('saved');
    expect(new ProfileStore(slots).current.stages[0]?.finished).toBe(4);
  });

  it('works without any storage', () => {
    const forbidden = () => {
      throw new Error('SecurityError');
    };
    for (const slots of [null, { getItem: forbidden, setItem: forbidden, removeItem: forbidden }]) {
      const store = new ProfileStore(slots);
      new StageLog(store, key).finish(race(100));
      expect(store.status).toBe('unsaved');
      expect(new StageLog(store, key).best?.time).toBe(100);
    }
  });

  it('adds to what another tab saved', () => {
    const slots = createSlots();
    const [one, two] = [new ProfileStore(slots), new ProfileStore(slots)];
    new StageLog(one, key).finish(race(100));
    new StageLog(two, { ...key, track: 'B' }).finish(race(50));
    expect(new ProfileStore(slots).current.stages).toHaveLength(2);
  });

  it('keeps a short name without spaces around it', () => {
    const named = { ...createProfile(), name: `  ${'a'.repeat(30)}  ` };
    expect(parseProfile(named).name).toBe('a'.repeat(20));
    expect(parseProfile({ ...createProfile(), name: '   ' })).not.toHaveProperty('name');
    expect(parseProfile({ ...createProfile(), name: 7 })).not.toHaveProperty('name');
  });

  it('keeps a backup and erases the profile', () => {
    const slots = createSlots({ [MAIN]: withCar('tiziu') });
    const store = new ProfileStore(slots);
    store.update((data) => {
      data.car = 'rx-01';
    });
    expect(new ProfileStore(slots).current.car).toBe('rx-01');
    expect(slots.getItem(BACKUP)).toBe(withCar('tiziu'));
    store.erase();
    expect(slots.slots.size).toBe(0);
    expect(store.current).toEqual(createProfile());
  });
});

describe('parseProfile', () => {
  const valid: Profile = {
    version: 1,
    car: 'tiziu',
    stages: [{ ...key, finished: 2, best: { time: 100, splitTimes: [20, 50, 80] } }],
  };
  const change = (part: object) => ({ ...valid, stages: [{ ...valid.stages[0], ...part }] });

  it('accepts a valid profile and drops unknown fields', () => {
    expect(parseProfile({ ...structuredClone(valid), extra: 1 })).toEqual(valid);
  });

  it.each([
    change({ finished: 0 }),
    change({ finished: 1.5 }),
    change({ direction: 'up' }),
    change({ track: 3 }),
    change({ best: { time: 100, splitTimes: [50, 20, 80] } }),
    change({ best: { time: -1, splitTimes: [] } }),
    change({ best: { time: null, splitTimes: [] } }),
    { ...valid, stages: [valid.stages[0], valid.stages[0]] },
    { ...valid, car: 5 },
    [],
  ])('refuses invalid data: %j', (data) => {
    expect(() => parseProfile(data)).toThrow();
  });
});
