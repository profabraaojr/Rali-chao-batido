import { describe, expect, it } from 'vitest';
import tiziu from '../../content/vehicles/tiziu.json';
import { engineVoice, Impacts, roadVoice } from '../../src/audio/mix';
import { parseSettings } from '../../src/storage/settings';
import type { SurfaceName } from '../../src/terrain/surfaces';
import { parseVehicleSpec } from '../../src/vehicle/spec';
import { restState, type VehicleState } from '../../src/vehicle/vehicle';

const rest = restState(parseVehicleSpec(tiziu));
const driving = (speed: number, surface: SurfaceName, slip = 0): VehicleState => ({
  ...rest,
  forwardSpeed: speed,
  velocity: { x: 0, y: 0, z: speed },
  wheels: rest.wheels.map((wheel) => ({ ...wheel, surface, slipRatio: slip, load: 2400 })),
});

describe('engine', () => {
  it('rises in pitch with the turns and opens with the pedal', () => {
    expect(engineVoice(6000, 1, 0).frequency).toBeCloseTo(200);
    expect(engineVoice(6000, 0, 0).frequency).toBeGreaterThan(engineVoice(1000, 0, 0).frequency);
    expect(engineVoice(4000, 1, 0).brightness).toBeGreaterThan(engineVoice(4000, 0, 0).brightness);
    expect(engineVoice(4000, 1, 0).level).toBeGreaterThan(engineVoice(4000, 0, 0).level);
  });

  it('whistles only with the turbo', () => {
    expect(engineVoice(5000, 1, 0).whistle).toBe(0);
    expect(engineVoice(5000, 1, 1).whistle).toBeGreaterThan(0);
  });
});

describe('road', () => {
  it('is silent in a stopped car, and louder on gravel than on asphalt', () => {
    expect(roadVoice(driving(0, 'gravel')).roll).toBe(0);
    expect(roadVoice(driving(20, 'gravel')).roll).toBeGreaterThan(
      roadVoice(driving(20, 'asphalt')).roll,
    );
    expect(roadVoice(driving(40, 'gravel')).wind).toBeGreaterThan(
      roadVoice(driving(15, 'gravel')).wind,
    );
  });

  it('squeals on asphalt and scrapes on earth when the tyres slide', () => {
    expect(roadVoice(driving(20, 'asphalt', 0.9)).squeal).toBeGreaterThan(0);
    expect(roadVoice(driving(20, 'asphalt', 0.9)).skid).toBe(0);
    expect(roadVoice(driving(20, 'gravel', 0.9)).skid).toBeGreaterThan(0);
    expect(roadVoice(driving(20, 'gravel')).skid).toBe(0);
  });
});

it('hears a crash and a hard landing, and nothing in normal driving', () => {
  const impacts = new Impacts();
  for (let i = 0; i < 30; i += 1) expect(impacts.update(driving(20 + i * 0.1, 'gravel'))).toBe(0);
  expect(impacts.update(driving(8, 'gravel'))).toBeGreaterThan(0.5);
  const landed = driving(8, 'gravel');
  for (const wheel of landed.wheels) wheel.load = 9000;
  impacts.update(driving(8, 'gravel'));
  expect(impacts.update(landed)).toBeGreaterThan(0.5);
});

it('keeps the volumes, and takes the usual ones for what is unknown', () => {
  const stored = parseSettings('{"volumes":{"engine":0,"music":33}}').volumes;
  expect(stored.engine).toBe(0);
  expect(stored.music).toBe(50);
  expect(stored.effects).toBe(75);
});
