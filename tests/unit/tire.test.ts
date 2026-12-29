import { describe, expect, it } from 'vitest';
import { SURFACES } from '../../src/terrain/surfaces';
import { gripShare, Tire } from '../../src/vehicle/tire';

const LOAD = 2500;
const RELAXATION = 0.3;
const surface = SURFACES.packedDirt;

/** Steady force after rolling at 20 m/s with a constant slip. */
function steady(slipRatio: number, slipTangent: number) {
  const tire = new Tire();
  const speed = 20;
  let force = { longitudinal: 0, lateral: 0 };
  for (let i = 0; i < 960; i += 1) {
    force = tire.update(
      1 / 960,
      slipRatio * speed,
      -slipTangent * speed,
      speed,
      LOAD,
      surface.grip,
      surface,
      RELAXATION,
    );
  }
  return force;
}

describe('gripShare', () => {
  it('starts at zero, peaks at slip 1 and falls towards the sliding value', () => {
    expect(gripShare(0, 0.8)).toBe(0);
    expect(gripShare(1, 0.8)).toBeCloseTo(1, 9);
    expect(gripShare(0.5, 0.8)).toBeLessThan(1);
    expect(gripShare(3, 0.8)).toBeLessThan(1);
    expect(gripShare(1000, 0.8)).toBeCloseTo(0.8, 3);
  });
});

describe('Tire', () => {
  it('never exceeds the friction circle', () => {
    for (const x of [-1, -0.16, 0, 0.1, 0.5]) {
      for (const y of [-1, -0.16, 0, 0.1, 0.5]) {
        const { longitudinal, lateral } = steady(x, y);
        expect(Math.hypot(longitudinal, lateral)).toBeLessThanOrEqual(LOAD * surface.grip + 1e-6);
      }
    }
  });

  it('loses lateral force when it also accelerates', () => {
    expect(steady(0.3, 0.1).lateral).toBeLessThan(steady(0, 0.1).lateral * 0.6);
  });

  it('is symmetric', () => {
    expect(steady(0.1, 0.1).lateral).toBeCloseTo(-steady(0.1, -0.1).lateral, 9);
    expect(steady(0.1, 0).longitudinal).toBeCloseTo(-steady(-0.1, 0).longitudinal, 9);
  });

  it('gives no force without load', () => {
    const force = new Tire().update(1 / 960, 5, 0, 10, 0, 1, surface, RELAXATION);
    expect(force).toEqual({ longitudinal: 0, lateral: 0 });
  });
});
