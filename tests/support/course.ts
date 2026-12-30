import olaria from '../../content/tracks/olaria.json';
import tiziu from '../../content/vehicles/tiziu.json';
import { StageRun } from '../../src/game/stage-run';
import { buildCourse, Stage } from '../../src/track/stage';
import { type Direction, parseTrack } from '../../src/track/track';
import { parseVehicleSpec } from '../../src/vehicle/spec';

/** Built once per test file, because it does not change. */
export const course = buildCourse(parseTrack(olaria));

export const createRun = (direction: Direction = 'forward', data: unknown = tiziu) =>
  StageRun.create(new Stage(course, direction), parseVehicleSpec(data));
