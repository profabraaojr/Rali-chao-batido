import './ui/style.css';
import olaria from '../content/tracks/olaria.json';
import tiziuModel from '../content/vehicles/tiziu.glb?url';
import tiziu from '../content/vehicles/tiziu.json';
import tiziuCabin from '../content/vehicles/tiziu-cabin.glb?url';
import type { Activity } from './app/activity';
import { loadDraft } from './app/draft';
import { ProvingGround } from './app/proving-ground';
import { type RaceResult, StageRace } from './app/stage-race';
import { CarAssets } from './assets/car-assets';
import { CarCamera } from './camera/car-camera';
import { FixedStepClock } from './core/fixed-step';
import { FrameRateMeter } from './core/frame-rate';
import { SessionBest } from './game/session-best';
import { type Command, connectedPad, DriverInput, listenToKeyboard } from './input/driver-input';
import { View } from './render/view';
import { buildCourse, type Course, Stage } from './track/stage';
import { type Direction, parseTrack, type Track } from './track/track';
import { element } from './ui/dom';
import { controlsHelp } from './ui/help';
import { Menu } from './ui/menu';
import { resultContent } from './ui/result';
import { selectText } from './ui/text';
import { parseVehicleSpec } from './vehicle/spec';

function find<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`index.html is missing #${id}`);
  return node as T;
}

const { locale, text } = selectText(navigator.language);
document.documentElement.lang = locale;
const menu = new Menu(find('menu'));

function showError(error: unknown, explanation = text.startError): void {
  console.error(error);
  const message = element('p', explanation);
  message.setAttribute('role', 'alert');
  menu.show('Chão Batido', [message]);
}

/** Olaria, or the track of the editor when the address asks for it: ?track=draft&direction=forward */
function chooseTrack(address: URLSearchParams): Track {
  const draft = address.get('track') === 'draft' ? loadDraft() : null;
  return draft ?? parseTrack(olaria);
}

function start(track: Track, direction: string | null): void {
  const camera = new CarCamera();
  const view = new View(find<HTMLCanvasElement>('scene'), camera.camera);
  const best = new SessionBest();
  const roots = { drive: find('drive'), wheels: find('wheels'), tuning: find('tuning') };
  const hud = find('hud');

  let course: Course | null = null;
  let car: CarAssets | null = null;
  let activity: Activity | null = null;
  let clock = createClock();
  /** The result closes only through its options; the pause also through the pause command. */
  let resultOpen = false;

  function createClock(): FixedStepClock {
    return new FixedStepClock(() => activity?.step(input.step()));
  }

  /** Replaces the activity while a loading message is on the screen. */
  async function open(create: (car: CarAssets) => Promise<Activity>): Promise<void> {
    closeActivity();
    menu.show('Chão Batido', [element('p', text.loading)]);
    // Two frames guarantee that the message is drawn before the work blocks the page.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    try {
      car ??= await CarAssets.load(tiziuModel, tiziuCabin);
      activity = await create(car);
      view.show(activity.scenery);
      clock = createClock();
      play();
    } catch (error) {
      showError(error);
    }
  }

  function closeActivity(): void {
    view.show(null);
    activity?.dispose();
    activity = null;
  }

  /** Closes the menu. The simulation only runs while the menu is closed. */
  function play(): void {
    input.release();
    menu.hide();
    activity?.setVisible(true);
  }

  function race(direction: Direction): void {
    const finish = (result: RaceResult) => showResult(direction, result);
    open((car) => {
      course ??= buildCourse(track);
      return StageRace.create(
        new Stage(course, direction),
        parseVehicleSpec(tiziu),
        car,
        camera,
        hud,
        best,
        text,
        locale,
        finish,
      );
    });
  }

  function restart(): void {
    activity?.command('restart');
    play();
  }

  function showStart(): void {
    closeActivity();
    menu.show(
      'Chão Batido',
      [element('p', text.menu.subtitle), element('p', text.menu.choose), controlsHelp(text)],
      [
        { label: `${track.name}, ${text.menu.forward}`, action: () => race('forward') },
        { label: `${track.name}, ${text.menu.reverse}`, action: () => race('reverse') },
        {
          label: text.menu.provingGround,
          action: () =>
            open((car) =>
              ProvingGround.create(parseVehicleSpec(tiziu), car, camera, roots, text, locale),
            ),
        },
      ],
    );
  }

  function showPause(): void {
    menu.show(
      text.menu.pause,
      [controlsHelp(text)],
      [
        { label: text.menu.resume, action: play },
        { label: text.menu.restart, action: restart },
        { label: text.menu.leave, action: showStart },
      ],
    );
  }

  function showResult(direction: Direction, result: RaceResult): void {
    const { attempt, penalties, outcome, best: previous } = result;
    menu.show(
      text.race.result,
      resultContent(text, locale, attempt, penalties, outcome, previous),
      [
        { label: text.menu.restart, action: restart },
        {
          label: text.menu.otherWay,
          action: () => race(direction === 'forward' ? 'reverse' : 'forward'),
        },
        { label: text.menu.leave, action: showStart },
      ],
    );
    resultOpen = true;
  }

  function handle(command: Command): void {
    if (!activity) return;
    if (menu.open) {
      if (command === 'pause' && !resultOpen) play();
      else if (command === 'restart') restart();
    } else if (command === 'pause') {
      resultOpen = false;
      showPause();
    } else activity.command(command);
  }

  const input = new DriverInput(handle);
  listenToKeyboard(input);
  // Leaving the page must not cost the player a race.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activity && !menu.open) handle('pause');
  });

  const meter = new FrameRateMeter();
  let last = performance.now();
  let slowed = false;

  function frame(): void {
    requestAnimationFrame(frame);
    const now = performance.now();
    const elapsed = (now - last) / 1000;
    last = now;

    const pad = connectedPad();
    menu.updatePad(pad);
    input.updatePad(pad);
    if (!activity) return;

    const running = !menu.open;
    const { alpha, slowed: dropped } = running
      ? clock.advance(elapsed)
      : { alpha: 1, slowed: false };
    slowed ||= dropped;
    view.render(activity.frame(alpha, running ? elapsed : 0));

    const framesPerSecond = meter.sample(elapsed);
    if (framesPerSecond !== null) {
      const { simulatedSeconds } = clock;
      activity.updateStatus({ framesPerSecond, slowed, simulatedSeconds });
      slowed = false;
    }
  }

  if (direction === 'forward' || direction === 'reverse') race(direction);
  else showStart();
  requestAnimationFrame(frame);
}

try {
  const address = new URLSearchParams(location.search);
  let track: Track | null = null;
  try {
    track = chooseTrack(address);
  } catch (error) {
    showError(error, text.trackError);
  }
  if (track) start(track, address.get('direction'));
} catch (error) {
  showError(error);
}
