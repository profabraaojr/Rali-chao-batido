import './ui/style.css';
import tiziu from '../content/vehicles/tiziu.json';
import { CarCamera } from './camera/car-camera';
import { FixedStepClock } from './core/fixed-step';
import { FrameRateMeter } from './core/frame-rate';
import { connectedPad, DriverInput, listenToKeyboard } from './input/driver-input';
import { createPhysicsWorld, groundHeight } from './physics/world';
import { createProvingGroundView } from './render/proving-ground-view';
import { VehicleView } from './render/vehicle-view';
import { View } from './render/view';
import { HALF_SIZE, PLACES, type Place, PRISMS, surfaceAt } from './terrain/proving-ground';
import { DrivePanel } from './ui/drive-panel';
import { selectText } from './ui/text';
import { createTuningPanel } from './ui/tuning-panel';
import { WheelPanel } from './ui/wheel-panel';
import { interpolate } from './vehicle/interpolate';
import { parseVehicleSpec } from './vehicle/spec';
import { Vehicle, WHEEL_COUNT } from './vehicle/vehicle';

/** Screens narrower than this start without the calibration panels. */
const WIDE_SCREEN = 1100;

/** The panels change text a few times per second; faster would be unreadable and costly. */
const PANEL_SECONDS = 0.1;

function find<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`index.html is missing #${id}`);
  return node as T;
}

const { locale, text } = selectText(navigator.language);
document.documentElement.lang = locale;
const drivePanel = new DrivePanel(find('drive'), text, locale, __APP_VERSION__);

async function start(): Promise<void> {
  const world = await createPhysicsWorld(HALF_SIZE, PRISMS);
  const vehicle = new Vehicle(world, parseVehicleSpec(tiziu), surfaceAt);
  const camera = new CarCamera();
  const view = new View(find<HTMLCanvasElement>('scene'), camera.camera);
  const vehicleView = new VehicleView(vehicle.spec, WHEEL_COUNT);
  view.scene.add(createProvingGroundView(text.surfaces), vehicleView.group);

  const wheelRoot = find('wheels');
  const tuningRoot = find('tuning');
  const wheelPanel = new WheelPanel(wheelRoot, text);
  createTuningPanel(tuningRoot, text, locale, vehicle.spec, vehicle.assists);
  let panelsVisible = false;
  const showPanels = (visible: boolean) => {
    panelsVisible = visible;
    wheelRoot.hidden = tuningRoot.hidden = !visible;
  };

  let previous = vehicle.state();
  let current = previous;

  function moveTo(place: Pick<Place, 'x' | 'z' | 'heading'>): void {
    vehicle.place(place.x, groundHeight(world, place.x, place.z), place.z, place.heading);
    previous = current = vehicle.state();
    camera.cut();
  }

  /** Turns the car upright where it is, keeping its heading. */
  function resetCar(): void {
    const { position, rotation: q } = vehicle.state();
    const heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    moveTo({ x: position.x, z: position.z, heading });
  }

  const input = new DriverInput((command) => {
    if (command === 'camera') camera.next();
    else if (command === 'reset') resetCar();
    else showPanels(!panelsVisible);
  });
  listenToKeyboard(input);

  const clock = new FixedStepClock(() => {
    previous = current;
    vehicle.step(input.step());
    world.step();
    current = vehicle.state();
  });
  const meter = new FrameRateMeter();
  let last = performance.now();
  let slowed = false;
  let sincePanels = 0;

  function frame(): void {
    const now = performance.now();
    const elapsed = (now - last) / 1000;
    last = now;

    input.updatePad(connectedPad());
    const { alpha, slowed: dropped } = clock.advance(elapsed);
    slowed ||= dropped;

    const shown = interpolate(previous, current, alpha);
    vehicleView.update(shown);
    camera.update(shown, elapsed);
    view.render(shown.position);

    sincePanels += elapsed;
    if (sincePanels >= PANEL_SECONDS) {
      sincePanels = 0;
      drivePanel.updateGauges(shown);
      if (!wheelRoot.hidden) wheelPanel.update(shown);
    }
    const framesPerSecond = meter.sample(elapsed);
    if (framesPerSecond !== null) {
      drivePanel.updateStatus({
        framesPerSecond,
        simulatedSeconds: clock.simulatedSeconds,
        slowed,
      });
      slowed = false;
    }
    requestAnimationFrame(frame);
  }

  if (PLACES[0]) moveTo(PLACES[0]);
  drivePanel.showReady(PLACES, moveTo);
  showPanels(window.innerWidth >= WIDE_SCREEN);
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  console.error(error);
  drivePanel.showStartError();
});
