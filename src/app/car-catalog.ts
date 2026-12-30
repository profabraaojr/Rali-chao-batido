import rx01Model from '../../content/vehicles/rx-01.glb?url';
import rx01 from '../../content/vehicles/rx-01.json';
import rx01Photo from '../../content/vehicles/rx-01.webp?url';
import rx01Cabin from '../../content/vehicles/rx-01-cabin.glb?url';
import tiziuModel from '../../content/vehicles/tiziu.glb?url';
import tiziu from '../../content/vehicles/tiziu.json';
import tiziuPhoto from '../../content/vehicles/tiziu.webp?url';
import tiziuCabin from '../../content/vehicles/tiziu-cabin.glb?url';
import type { CarFiles } from '../assets/car-assets';
import type { CarSheet } from '../game/car-sheet';
import type { PaintZones } from '../render/paint-job';
import { parseVehicleSpec, type VehicleSpec } from '../vehicle/spec';
import sheets from './car-sheets.json';

/** A car that the player can choose. */
export interface CatalogCar {
  id: 'tiziu' | 'rx-01';
  spec: VehicleSpec;
  sheet: CarSheet;
  photo: string;
  files: CarFiles;
  /** What can be painted in the model, and where. */
  zones: PaintZones;
}

/** In the order of the garage. The first one is the car of a new player. */
export const CARS: readonly [CatalogCar, ...CatalogCar[]] = [
  {
    id: 'tiziu',
    spec: parseVehicleSpec(tiziu),
    sheet: sheets.tiziu,
    photo: tiziuPhoto,
    files: {
      model: tiziuModel,
      cabin: tiziuCabin,
      cameras: { hood: [0, 1.22, 0.55], bumper: [0, 0.6, 1.95], cockpit: [0.36, 1.1, -0.24] },
    },
    // Measures from tools/blender/tiziu.py and livery.py, turned to the axes of the game.
    zones: {
      areas: ['body', 'hood', 'roof', 'rims', 'calipers'],
      base: '#0b1d3c',
      roofAbove: 1.3,
      hood: { from: 0.86, to: 1.77, above: 0.7, halfWidth: 0.62 },
      labels: [
        [1500, 1444, 400, 124],
        [1500, 1380, 80, 48],
      ],
    },
  },
  {
    id: 'rx-01',
    spec: parseVehicleSpec(rx01),
    sheet: sheets['rx-01'],
    photo: rx01Photo,
    files: {
      model: rx01Model,
      cabin: rx01Cabin,
      cameras: { hood: [0, 1.3, 0.98], bumper: [0, 0.66, 2.06], cockpit: [0.36, 1.185, -0.15] },
    },
    // The bonnet, the bumpers, the mirrors and the wing are apart in the model.
    zones: {
      areas: ['body', 'hood', 'roof', 'bumpers', 'mirrors', 'spoiler', 'rims', 'calipers'],
      base: '#053ba8',
      roofAbove: 1.38,
      labels: [
        [1625, 1488, 400, 60],
        [1625, 752, 400, 124],
      ],
    },
  },
];

/** The first car takes the place of one that does not exist. */
export const findCar = (id: string | null): CatalogCar =>
  CARS.find((car) => car.id === id) ?? CARS[0];
