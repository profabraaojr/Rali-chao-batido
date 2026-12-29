import { clamp } from '../../src/core/vec';
import type { StageRun } from '../../src/game/stage-run';
import type { Controls } from '../../src/vehicle/vehicle';

/** Sideways acceleration that the driver accepts, in m/s². */
const CORNERING = 4.6;
const BRAKING = 4;

/** Simple driver for tests: aims at a point ahead and slows down for the curves it sees. */
export function autopilot(run: StageRun, topSpeed = 33): Controls {
  const { position, rotation: q, forwardSpeed: speed } = run.vehicle.state();
  const { progress } = run.location();
  const heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
  const target = run.stage.at(progress + 7 + speed * 0.55);
  const wanted = Math.atan2(target.x - position.x, target.z - position.z);
  const error = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));

  let limit = topSpeed;
  for (let ahead = 0; ahead < 120; ahead += 4) {
    const { curvature } = run.stage.at(progress + ahead);
    const corner = Math.sqrt(CORNERING / Math.max(Math.abs(curvature), 1e-4));
    limit = Math.min(limit, Math.sqrt(corner ** 2 + 2 * BRAKING * ahead));
  }
  return {
    steer: clamp(error * 2.4 - run.vehicle.body.angvel().y * 0.12, -1, 1),
    throttle: clamp((limit - speed) * 0.5, 0, 1),
    brake: speed > limit + 0.5 ? clamp((speed - limit) * 0.3, 0, 1) : 0,
    handbrake: 0,
    shift: 0,
  };
}
