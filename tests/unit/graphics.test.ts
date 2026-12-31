import { describe, expect, it } from 'vitest';
import { PRESETS, presetOf, SHADOW_MAP, sightAt } from '../../src/render/graphics';
import { blurAt } from '../../src/render/speed-blur';
import { parseSettings } from '../../src/storage/settings';

describe('quality of the image', () => {
  it('tells which level the choices are, or that they are mixed', () => {
    expect(presetOf(PRESETS.medium)).toBe('medium');
    expect(presetOf({ ...PRESETS.high, shadows: 'low' })).toBeNull();
  });

  it('draws no shadow in the low level', () => {
    expect(SHADOW_MAP[PRESETS.low.shadows]).toBe(0);
    expect(SHADOW_MAP[PRESETS.high.shadows]).toBe(1024);
  });

  it('never shortens the sight below what a driver needs, nor closes the garage', () => {
    expect(sightAt(520, 'high')).toBe(520);
    expect(sightAt(520, 'low')).toBeCloseTo(312);
    expect(sightAt(240, 'low')).toBe(200);
    expect(sightAt(70, 'low')).toBe(70);
  });

  it('blurs the edges only at high speed, and not in the low level', () => {
    expect(blurAt(0)).toBe(0);
    expect(blurAt(20)).toBe(0);
    expect(blurAt(34)).toBeGreaterThan(0.3);
    expect(blurAt(-60)).toBe(1);
    expect(PRESETS.low.blur).toBe(false);
    expect(PRESETS.high.blur).toBe(true);
  });

  it('starts with the whole game, and keeps what was chosen', () => {
    expect(parseSettings(null).graphics).toEqual(PRESETS.high);
    const stored = parseSettings('{"graphics":{"shadows":"low","particles":"most"}}').graphics;
    expect(stored).toEqual({ ...PRESETS.high, shadows: 'low' });
  });
});
