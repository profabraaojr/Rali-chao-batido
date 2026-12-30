import { describe, expect, it } from 'vitest';
import { lookOf, thrownBy } from '../../src/render/surface-look';
import { SURFACE_NAMES, type SurfaceName } from '../../src/terrain/surfaces';

const thrown = (
  surface: SurfaceName,
  speed: number,
  { slide = 0, wet = false, rear = true } = {},
) => thrownBy(lookOf(surface, wet), slide, speed, rear);

describe('what the wheels throw', () => {
  it('is nothing when the car is stopped', () => {
    for (const surface of SURFACE_NAMES) {
      for (const amount of Object.values(thrown(surface, 0))) expect(amount).toBe(0);
    }
  });

  it('grows with the speed and with the slide', () => {
    for (const surface of ['packedDirt', 'gravel', 'sand', 'grass'] as const) {
      expect(thrown(surface, 25).dust).toBeGreaterThan(thrown(surface, 12).dust * 1.8);
      expect(thrown(surface, 15, { slide: 1 }).dust).toBeGreaterThan(thrown(surface, 15).dust);
      expect(thrown(surface, 15, { slide: 1 }).clods).toBeGreaterThan(thrown(surface, 15).clods);
    }
  });

  it('depends on the surface', () => {
    expect(thrown('sand', 20).dust).toBeGreaterThan(thrown('gravel', 20).dust);
    expect(thrown('gravel', 20).clods).toBeGreaterThan(thrown('packedDirt', 20).clods);
    expect(thrown('asphalt', 20)).toEqual({ dust: 0, clods: 0, spray: 0 });
  });

  it('has a cloud only behind the rear wheels', () => {
    expect(thrown('packedDirt', 20, { rear: false }).dust).toBe(0);
  });

  it('is water and mud in the rain, without dust', () => {
    for (const surface of ['packedDirt', 'gravel', 'sand', 'grass', 'asphalt'] as const) {
      expect(thrown(surface, 20, { wet: true, slide: 1 }).dust).toBe(0);
      expect(thrown(surface, 20, { wet: true }).spray).toBeGreaterThan(10);
      expect(thrown(surface, 20).spray).toBe(0);
    }
  });
});
