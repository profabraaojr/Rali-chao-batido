import { clamp, ramp } from '../core/vec';
import type { Stage, StageLocation } from '../track/stage';
import type { Controls, Vehicle } from '../vehicle/vehicle';

/** Sideways acceleration that the driver accepts, in m/s². */
const CORNERING = 4.6;
const BRAKING = 4;

/** What the driver sees: its car and the stage. */
export interface Seat {
  vehicle: Vehicle;
  stage: Stage;
  location(): StageLocation;
}

export interface Style {
  /** Highest speed, in m/s. */
  topSpeed?: number;
  /** Sideways acceleration accepted in the curves, in m/s². */
  cornering?: number;
  /** Distance to the left of the middle of the road where the driver wants to be, in m. */
  offset?: number;
}

/** Simple driver: aims at a point ahead and slows down for the curves it sees. */
export function autopilot(
  run: Seat,
  { topSpeed = 33, cornering = CORNERING, offset = 0 }: Style = {},
): Controls {
  const { position, rotation: q, forwardSpeed: speed } = run.vehicle.state();
  const { progress } = run.location();
  const heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
  const target = run.stage.at(progress + 7 + speed * 0.55);
  const wanted = Math.atan2(
    target.x + Math.cos(target.heading) * offset - position.x,
    target.z - Math.sin(target.heading) * offset - position.z,
  );
  const error = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));

  let limit = topSpeed;
  for (let ahead = 0; ahead < 120; ahead += 4) {
    const { curvature } = run.stage.at(progress + ahead);
    const corner = Math.sqrt(cornering / Math.max(Math.abs(curvature), 1e-4));
    limit = Math.min(limit, Math.sqrt(corner ** 2 + 2 * BRAKING * ahead));
  }
  // The driver chooses an angle of the wheels; how much of the command it takes depends on the car.
  const { lockDegrees, highSpeedDegrees } = run.vehicle.spec.steering;
  const full =
    ((lockDegrees + (highSpeedDegrees - lockDegrees) * ramp(speed, 5, 28)) * Math.PI) / 180;
  const share = full / run.vehicle.steeringRange(speed);
  return {
    steer: clamp((error * 2.4 - run.vehicle.body.angvel().y * 0.12) * share, -1, 1),
    throttle: clamp((limit - speed) * 0.5, 0, 1),
    brake: speed > limit + 0.5 ? clamp((speed - limit) * 0.3, 0, 1) : 0,
    handbrake: 0,
    shift: 0,
  };
}
