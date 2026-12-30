import type { CameraMounts } from '../camera/car-camera';
import {
  type CabinModel,
  type CarModel,
  type Links,
  loadCabinModel,
  loadCarModel,
} from './car-model';

export interface CarFiles {
  model: string;
  cabin: string;
  cameras: CameraMounts;
  links?: Links;
}

/** Files of one car. The cabin is only fetched when someone looks from inside. */
export class CarAssets {
  #cabin: Promise<CabinModel> | null = null;

  private constructor(
    readonly model: CarModel,
    readonly files: CarFiles,
  ) {}

  static async load(files: CarFiles): Promise<CarAssets> {
    const model = await loadCarModel(files.model);
    return new CarAssets(files.links ? { ...model, links: files.links } : model, files);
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
