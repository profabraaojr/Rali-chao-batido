import { describe, expect, it, vi } from 'vitest';
import tiziu from '../../content/vehicles/tiziu.json';
import { CREST, crestShape } from '../../src/track/berm';
import { Stage } from '../../src/track/stage';
import { parseVehicleSpec } from '../../src/vehicle/spec';
import { course, createRun } from '../support/course';

vi.setConfig({ testTimeout: 120_000 });

const { path, terrain } = course;
const along = Array.from({ length: Math.floor(path.length / 4) }, (_, i) => i * 4);
const sharpest = along.reduce((a, b) =>
  Math.abs(path.at(b).curvature) > Math.abs(path.at(a).curvature) ? b : a,
);

/** Height at a distance to the side of the road; positive is the outer side of the curve there. */
function heightBeside(distance: number, aside: number): number {
  const { x, z, directionX, directionZ } = path.at(distance);
  const outer = Math.sign(terrain.berm(distance)) || 1;
  return terrain.heightAt(x + directionZ * aside * outer, z - directionX * aside * outer);
}

describe('berms', () => {
  it('rise smoothly from the edge and go back to the ground', () => {
    expect(crestShape(0)).toBe(0);
    expect(crestShape(4.5)).toBeCloseTo(CREST);
    expect(crestShape(10)).toBe(0);
    for (let beyond = 0; beyond < 10; beyond += 0.25) {
      // Never a step: at most 0.4 m of rise in each metre.
      expect(Math.abs(crestShape(beyond + 0.25) - crestShape(beyond))).toBeLessThan(0.1);
    }
  });

  it('are on the outer side of the sharp curves only', () => {
    const { halfWidth, curvature } = path.at(sharpest);
    expect(Math.abs(curvature)).toBeGreaterThan(1 / 100);
    expect(Math.sign(terrain.berm(sharpest))).toBe(-Math.sign(curvature));
    expect(Math.abs(terrain.berm(sharpest))).toBeGreaterThan(0.6);
    expect(heightBeside(sharpest, halfWidth + 4.5)).toBeGreaterThan(
      heightBeside(sharpest, -(halfWidth + 4.5)) + 0.9,
    );
    const straight = along.find((d) => Math.abs(terrain.berm(d)) < 0.01);
    expect(straight).toBeDefined();
  });

  it('keep the road free of steps along the whole course', () => {
    for (let distance = 0; distance < path.length - 1; distance += 1) {
      const { halfWidth } = path.at(distance);
      for (const share of [-1, 0, 1]) {
        const here = heightBeside(distance, share * halfWidth);
        const next = heightBeside(distance + 1, share * halfWidth);
        expect(Math.abs(next - here), `at ${distance} m`).toBeLessThan(0.3);
      }
    }
  });

  it('count their shoulder as road, and hold a car that runs wide', async () => {
    const stage = new Stage(course, 'forward');
    const { x, z, directionX, directionZ, halfWidth } = path.at(sharpest);
    const outer = Math.sign(terrain.berm(sharpest));
    const aside = (halfWidth + 1) * outer;
    const onBerm = [x + directionZ * aside, z - directionX * aside] as const;
    expect(stage.surfaceAt(...onBerm)).not.toBe('grass');
    expect(stage.locate(...onBerm).beyondEdge).toBeLessThan(0);

    // A car put on the berm rests on it, upright and without bouncing.
    const run = await createRun('forward', parseVehicleSpec(tiziu));
    const [bx, bz] = onBerm;
    // Holding the brake would otherwise select reverse.
    run.vehicle.assists.automatic = false;
    run.vehicle.place(bx, terrain.heightAt(bx, bz), bz, Math.atan2(directionX, directionZ));
    let highest = 0;
    for (let i = 0; i < 480; i += 1) {
      run.vehicle.step({ throttle: 0, brake: 1, steer: 0, handbrake: 1, shift: 0 });
      (run as unknown as { world: { step(): void } }).world.step();
      // The first second is the car settling on the slope.
      if (i > 120) highest = Math.max(highest, Math.abs(run.vehicle.body.linvel().y));
    }
    expect(highest).toBeLessThan(0.6);
    run.dispose();
  });
});
