import { describe, expect, it } from 'vitest';
import olaria from '../../content/tracks/olaria.json';
import { atmosphereOf, CLEAR } from '../../src/render/atmosphere';
import { parseTrack, TIMES_OF_DAY, VEGETATION_KINDS } from '../../src/track/track';

describe.each(VEGETATION_KINDS)('fog of the %s', (place) => {
  it.each(TIMES_OF_DAY)('leaves room to drive and hides the end of the map: %s', (time) => {
    const [near, far] = atmosphereOf(place, time).fog;
    expect(near).toBeGreaterThanOrEqual(20);
    expect(far).toBeGreaterThanOrEqual(200);
    expect(far).toBeLessThan(CLEAR.fog[1]);
  });

  it('leaves room to drive in the rain, with less sun', () => {
    for (const time of TIMES_OF_DAY) {
      const rain = atmosphereOf(place, time, 'rain');
      const dry = atmosphereOf(place, time);
      expect(rain.fog[1]).toBeGreaterThanOrEqual(200);
      expect(rain.fog[1]).toBeLessThan(dry.fog[1]);
      expect(rain.sun.intensity).toBeLessThan(dry.sun.intensity);
    }
  });

  it('is thicker in the morning', () => {
    const far = (time: (typeof TIMES_OF_DAY)[number]) => atmosphereOf(place, time).fog[1];
    expect(far('morning')).toBeLessThan(far('evening'));
    expect(far('evening')).toBeLessThan(far('day'));
  });
});

it('is a day in the cerrado when the track does not say', () => {
  expect(atmosphereOf()).toEqual(atmosphereOf('cerrado', 'day'));
  expect(parseTrack({ ...olaria, timeOfDay: 'morning' }).timeOfDay).toBe('morning');
  expect(() => parseTrack({ ...olaria, weather: 'hail' })).toThrow('weather: unknown "hail"');
  expect(() => parseTrack({ ...olaria, timeOfDay: 'noon' })).toThrow('timeOfDay: unknown "noon"');
});
