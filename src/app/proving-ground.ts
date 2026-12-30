import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import type { Soundscape } from '../audio/sound';
import type { CarCamera } from '../camera/car-camera';
import type { Vec3 } from '../core/vec';
import type { Command } from '../input/driver-input';
import { createPhysicsWorld, groundHeight } from '../physics/world';
import { type Atmosphere, OPEN_AIR } from '../render/atmosphere';
import { createProvingGroundView } from '../render/proving-ground-view';
import type { Livery } from '../render/vehicle-view';
import { disposeTree } from '../render/view';
import { ASSISTS, type Settings } from '../storage/settings';
import {
  HALF_SIZE,
  PLACES,
  type Place,
  PRISMS,
  surfaceAt,
  TRUNKS,
} from '../terrain/proving-ground';
import type { Instruments } from '../ui/cluster';
import { element } from '../ui/dom';
import { DrivePanel } from '../ui/drive-panel';
import { createPreparationPanel } from '../ui/preparation-panel';
import type { Text } from '../ui/text';
import { createTuningPanel } from '../ui/tuning-panel';
import { WheelPanel } from '../ui/wheel-panel';
import { type Preparation, prepare } from '../vehicle/preparation';
import type { VehicleSpec } from '../vehicle/spec';
import { type Controls, Vehicle } from '../vehicle/vehicle';
import type { Activity, FrameStatus } from './activity';
import type { CatalogCar } from './car-catalog';
import { CarDisplay } from './car-display';

/** Screens narrower than this start without the calibration panels. */
const WIDE_SCREEN = 1100;
/** The panels change text a few times per second; faster would be unreadable and costly. */
const PANEL_SECONDS = 0.1;

export interface PanelRoots {
  drive: HTMLElement;
  wheels: HTMLElement;
  tuning: HTMLElement;
}

/** Free driving with measurement and tuning panels. */
export class ProvingGround implements Activity {
  readonly scenery = new THREE.Group();
  readonly atmosphere: Atmosphere = OPEN_AIR;
  #vehicle: Vehicle;
  #display: CarDisplay;
  /** Rebuilt with each car, because its limits come from the car. */
  readonly #tuning = element('section');
  readonly #drivePanel: DrivePanel;
  readonly #wheelPanel: WheelPanel;
  #panels = window.innerWidth >= WIDE_SCREEN;
  #visible = true;
  #shown: Instruments | null = null;
  #assist = '';
  #sincePanels = 0;

  private constructor(
    private readonly world: RAPIER.World,
    { id, spec }: CatalogCar,
    private readonly car: CarAssets,
    private readonly camera: CarCamera,
    private readonly roots: PanelRoots,
    private readonly text: Text,
    private readonly locale: string,
    preparation: Preparation,
    private readonly livery: Livery,
  ) {
    this.#vehicle = new Vehicle(world, prepare(id, spec, preparation), surfaceAt);
    this.#display = new CarDisplay(this.#vehicle, car, camera, undefined, undefined, livery);
    this.scenery.add(
      createProvingGroundView(text.surfaces, text.places, this.atmosphere.sky),
      this.#display.scenery,
    );
    this.#drivePanel = new DrivePanel(roots.drive, text, locale, __APP_VERSION__, PLACES, (place) =>
      this.#moveTo(place),
    );
    this.#wheelPanel = new WheelPanel(roots.wheels, text);
    createPreparationPanel(
      roots.tuning,
      text,
      locale,
      id,
      spec,
      (prepared) => this.#replaceCar(prepared),
      preparation,
    );
    roots.tuning.append(this.#tuning);
    this.#createTuning();
    if (PLACES[0]) this.#moveTo(PLACES[0]);
    this.setVisible(true);
  }

  static async create(
    chosen: CatalogCar,
    car: CarAssets,
    camera: CarCamera,
    roots: PanelRoots,
    text: Text,
    locale: string,
    preparation: Preparation,
    livery: Livery,
  ): Promise<ProvingGround> {
    const world = await createPhysicsWorld(HALF_SIZE, [...PRISMS, ...TRUNKS]);
    return new ProvingGround(world, chosen, car, camera, roots, text, locale, preparation, livery);
  }

  apply({ assist }: Settings): void {
    // The level only sets the start; the boxes of the panel change it afterwards.
    if (this.#assist === assist) return;
    this.#assist = assist;
    Object.assign(this.#vehicle.assists, ASSISTS[assist]);
    this.#createTuning();
  }

  step(controls: Controls): void {
    this.#vehicle.step(controls);
    this.world.step();
    this.#display.capture();
  }

  frame(alpha: number, elapsedSeconds: number): Vec3 {
    const shown = this.#display.frame(alpha, elapsedSeconds);
    this.#shown = { car: shown };
    this.#sincePanels += elapsedSeconds;
    if (this.#sincePanels >= PANEL_SECONDS) {
      this.#sincePanels = 0;
      this.#drivePanel.updateGauges(shown);
      if (this.#panels) this.#wheelPanel.update(shown);
    }
    return shown.position;
  }

  sound(throttle: number): Soundscape | null {
    const car = this.#shown?.car;
    return car
      ? { car, throttle, wet: false, evening: false, countdown: null, finished: false }
      : null;
  }

  instruments(): Instruments | null {
    return this.#shown;
  }

  updateStatus(status: FrameStatus): void {
    this.#drivePanel.updateStatus(status);
  }

  command(command: Command): void {
    if (command === 'camera') this.camera.next();
    else if (command === 'lights') this.#display.toggleHeadlamps();
    else if (command === 'reset') this.#turnUpright();
    else if (command === 'restart' && PLACES[0]) this.#moveTo(PLACES[0]);
    else if (command === 'panel') {
      this.#panels = !this.#panels;
      this.setVisible(this.#visible);
    }
  }

  setVisible(visible: boolean): void {
    this.#visible = visible;
    this.roots.drive.hidden = !visible;
    this.roots.wheels.hidden = this.roots.tuning.hidden = !(visible && this.#panels);
  }

  dispose(): void {
    this.setVisible(false);
    for (const root of Object.values(this.roots)) root.replaceChildren();
    this.world.free();
  }

  /** Puts another car in the place of the present one, stopped, with the same driving aids. */
  #replaceCar(spec: VehicleSpec): void {
    const { position, heading } = this.#pose();
    const { assists } = this.#vehicle;
    this.#vehicle.dispose();
    this.scenery.remove(this.#display.scenery);
    disposeTree(this.#display.scenery);
    this.#vehicle = new Vehicle(this.world, spec, surfaceAt);
    Object.assign(this.#vehicle.assists, assists);
    this.#display = new CarDisplay(
      this.#vehicle,
      this.car,
      this.camera,
      undefined,
      undefined,
      this.livery,
    );
    this.scenery.add(this.#display.scenery);
    this.#createTuning();
    this.#moveTo({ x: position.x, z: position.z, heading });
  }

  #createTuning(): void {
    const { spec, assists } = this.#vehicle;
    this.#tuning.replaceChildren();
    createTuningPanel(this.#tuning, this.text, this.locale, spec, assists);
  }

  #moveTo(place: Pick<Place, 'x' | 'z' | 'heading'>): void {
    const height = groundHeight(this.world, place.x, place.z);
    this.#vehicle.place(place.x, height, place.z, place.heading);
    this.#display.cut();
  }

  /** Turns the car upright where it is, keeping its heading. */
  #turnUpright(): void {
    const { position, heading } = this.#pose();
    this.#moveTo({ x: position.x, z: position.z, heading });
  }

  #pose() {
    const { position, rotation: q } = this.#vehicle.state();
    const heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    return { position, heading };
  }
}
