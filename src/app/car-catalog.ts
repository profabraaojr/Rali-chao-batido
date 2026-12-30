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
import { parseVehicleSpec, type VehicleSpec } from '../vehicle/spec';
import sheets from './car-sheets.json';

/** A car that the player can choose. */
export interface CatalogCar {
  id: 'tiziu' | 'rx-01';
  spec: VehicleSpec;
  sheet: CarSheet;
  photo: string;
  files: CarFiles;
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
      effects: false,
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
      effects: true,
    },
  },
];

const STORAGE_KEY = 'chao-batido-car';

/** The car chosen in the last visit, or the first one. */
export function loadChosenCar(): CatalogCar {
  try {
    const id = localStorage.getItem(STORAGE_KEY);
    return CARS.find((car) => car.id === id) ?? CARS[0];
  } catch {
    // The browser may forbid storage; the game works without it.
    return CARS[0];
  }
}

export function saveChosenCar({ id }: CatalogCar): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // The choice lasts until the page is closed.
  }
}
