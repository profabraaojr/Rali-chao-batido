import { type CabinModel, type CarModel, loadCabinModel, loadCarModel } from './car-model';

/** Files of one car. The cabin is only fetched when someone looks from inside. */
export class CarAssets {
  #cabin: Promise<CabinModel> | null = null;

  private constructor(
    readonly model: CarModel,
    private readonly cabinUrl: string,
  ) {}

  static async load(carUrl: string, cabinUrl: string): Promise<CarAssets> {
    return new CarAssets(await loadCarModel(carUrl), cabinUrl);
  }

  /** The same cabin at every call. After a failure, the next call tries again. */
  cabin(): Promise<CabinModel> {
    this.#cabin ??= loadCabinModel(this.cabinUrl).catch((error: unknown) => {
      this.#cabin = null;
      throw error;
    });
    return this.#cabin;
  }
}
