import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import type { CarCamera } from '../camera/car-camera';
import type { Vec3 } from '../core/vec';
import type { Command } from '../input/driver-input';
import { createPhysicsWorld, groundHeight } from '../physics/world';
import { createProvingGroundView } from '../render/proving-ground-view';
import { HALF_SIZE, PLACES, type Place, PRISMS, surfaceAt } from '../terrain/proving-ground';
import { DrivePanel } from '../ui/drive-panel';
import type { Text } from '../ui/text';
import { createTuningPanel } from '../ui/tuning-panel';
import { WheelPanel } from '../ui/wheel-panel';
import type { VehicleSpec } from '../vehicle/spec';
import { type Controls, Vehicle } from '../vehicle/vehicle';
import type { Activity, FrameStatus } from './activity';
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
  readonly #vehicle: Vehicle;
  readonly #display: CarDisplay;
  readonly #drivePanel: DrivePanel;
  readonly #wheelPanel: WheelPanel;
  #panels = window.innerWidth >= WIDE_SCREEN;
  #visible = true;
  #sincePanels = 0;

  private constructor(
    private readonly world: RAPIER.World,
    spec: VehicleSpec,
    car: CarAssets,
    private readonly camera: CarCamera,
    private readonly roots: PanelRoots,
    text: Text,
    locale: string,
  ) {
    this.#vehicle = new Vehicle(world, spec, surfaceAt);
    this.#display = new CarDisplay(this.#vehicle, car, camera);
    this.scenery.add(createProvingGroundView(text.surfaces), this.#display.scenery);
    this.#drivePanel = new DrivePanel(roots.drive, text, locale, __APP_VERSION__, PLACES, (place) =>
      this.#moveTo(place),
    );
    this.#wheelPanel = new WheelPanel(roots.wheels, text);
    createTuningPanel(roots.tuning, text, locale, this.#vehicle.spec, this.#vehicle.assists);
    if (PLACES[0]) this.#moveTo(PLACES[0]);
    this.setVisible(true);
  }

  static async create(
    spec: VehicleSpec,
    car: CarAssets,
    camera: CarCamera,
    roots: PanelRoots,
    text: Text,
    locale: string,
  ): Promise<ProvingGround> {
    const world = await createPhysicsWorld(HALF_SIZE, PRISMS);
    return new ProvingGround(world, spec, car, camera, roots, text, locale);
  }

  step(controls: Controls): void {
    this.#vehicle.step(controls);
    this.world.step();
    this.#display.capture();
  }

  frame(alpha: number, elapsedSeconds: number): Vec3 {
    const shown = this.#display.frame(alpha, elapsedSeconds);
    this.#sincePanels += elapsedSeconds;
    if (this.#sincePanels >= PANEL_SECONDS) {
      this.#sincePanels = 0;
      this.#drivePanel.updateGauges(shown);
      if (this.#panels) this.#wheelPanel.update(shown);
    }
    return shown.position;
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

  #moveTo(place: Pick<Place, 'x' | 'z' | 'heading'>): void {
    const height = groundHeight(this.world, place.x, place.z);
    this.#vehicle.place(place.x, height, place.z, place.heading);
    this.#display.cut();
  }

  /** Turns the car upright where it is, keeping its heading. */
  #turnUpright(): void {
    const { position, rotation: q } = this.#vehicle.state();
    const heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    this.#moveTo({ x: position.x, z: position.z, heading });
  }
}
