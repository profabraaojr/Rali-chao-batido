import type { CameraMounts } from '../camera/car-camera';
import { type CabinModel, type CarModel, loadCabinModel, loadCarModel } from './car-model';

export interface CarFiles {
  model: string;
  cabin: string;
  cameras: CameraMounts;
  /** Dust, clods, tyre marks and dirt on the body. */
  effects: boolean;
}

/** Files of one car. The cabin is only fetched when someone looks from inside. */
export class CarAssets {
  #cabin: Promise<CabinModel> | null = null;

  private constructor(
    /** Tells the cars apart, for instance in the best times. */
    readonly id: string,
    readonly model: CarModel,
    readonly files: CarFiles,
  ) {}

  static async load(id: string, files: CarFiles): Promise<CarAssets> {
    return new CarAssets(id, await loadCarModel(files.model), files);
  }

  /** The same cabin at every call. After a failure, the next call tries again. */
  cabin(): Promise<CabinModel> {
    this.#cabin ??= loadCabinModel(this.files.cabin).catch((error: unknown) => {
      this.#cabin = null;
      throw error;
    });
    return this.#cabin;
  }
}
