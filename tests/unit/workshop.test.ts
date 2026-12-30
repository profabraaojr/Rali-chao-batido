import { describe, expect, it, vi } from 'vitest';
import { CARS } from '../../src/app/car-catalog';
import { measureCar } from '../../src/game/measure';
import { createProfile, parseProfile, type StageKey, sameStage } from '../../src/game/profile';
import { isOriginal, originalCar, prepare } from '../../src/vehicle/preparation';
import { restState } from '../../src/vehicle/vehicle';

vi.setConfig({ testTimeout: 120_000 });

const [TIZIU] = CARS;

describe('measurement in the garage', () => {
  it.each(CARS)('gives for the original $id what its sheet says', async ({ spec, sheet }) => {
    const measured = await measureCar(spec);
    expect(Math.abs(measured.zeroToHundred - sheet.zeroToHundred)).toBeLessThan(0.1);
    expect(Math.abs(measured.topSpeed - sheet.topSpeed)).toBeLessThan(3);
    expect(Math.abs(measured.brakingDistance - sheet.brakingDistance)).toBeLessThan(1);
    expect(Math.abs(measured.cornering - sheet.cornering)).toBeLessThan(0.03);
  });

  it('shows the gain of a prepared car', async () => {
    const prepared = prepare('tiziu', TIZIU.spec, { parts: { turbo: 3 }, adjustments: {} });
    const measured = await measureCar(prepared);
    expect(measured.zeroToHundred).toBeLessThan(TIZIU.sheet.zeroToHundred - 0.5);
  });
});

describe('what is installed', () => {
  it('is nothing when every level is zero', () => {
    expect(isOriginal(originalCar())).toBe(true);
    expect(isOriginal({ parts: { turbo: 0 }, adjustments: {} })).toBe(true);
    expect(isOriginal({ parts: { turbo: 1 }, adjustments: {} })).toBe(false);
    expect(isOriginal({ parts: {}, tires: 'mud', adjustments: {} })).toBe(false);
  });

  it('is kept in the profile, and dropped when the game does not know it', () => {
    const profile = createProfile();
    profile.preparations = { tiziu: { parts: { turbo: 2 }, tires: 'mud', adjustments: {} } };
    expect(parseProfile(structuredClone(profile)).preparations).toEqual(profile.preparations);
    const strange = {
      ...profile,
      preparations: { tiziu: { parts: { wings: 1 }, adjustments: {} } },
    };
    expect(parseProfile(structuredClone(strange)).preparations).toEqual({});
    expect(parseProfile(createProfile())).not.toHaveProperty('preparations');
  });

  it('keeps the times of the prepared car apart', () => {
    const original: StageKey = {
      track: 'Olaria',
      direction: 'forward',
      car: 'tiziu',
      preparation: 'original',
    };
    expect(sameStage(original, { ...original, preparation: 'prepared' })).toBe(false);
  });

  it('raises the body on show, with the wheels on the ground', () => {
    const raised = restState(
      prepare('tiziu', TIZIU.spec, {
        parts: { suspension: 1 },
        adjustments: { frontHeight: 0.05, rearHeight: 0.05 },
      }),
    );
    const flat = restState(TIZIU.spec);
    expect(raised.position.y).toBeCloseTo(0.05);
    const height = (state: typeof flat, i: number) =>
      state.position.y + (state.wheels[i]?.position.y ?? 0);
    expect(height(raised, 0)).toBeCloseTo(height(flat, 0));
    expect(height(raised, 3)).toBeCloseTo(height(flat, 3));
  });
});
