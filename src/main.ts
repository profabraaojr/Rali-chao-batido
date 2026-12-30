import './ui/style.css';
import olaria from '../content/tracks/olaria.json';
import type { Activity } from './app/activity';
import { CARS, type CatalogCar, findCar } from './app/car-catalog';
import { loadDraft } from './app/draft';
import { Garage } from './app/garage';
import { chooseProfileFile, downloadProfile } from './app/profile-file';
import { ProvingGround } from './app/proving-ground';
import { type RaceResult, StageRace } from './app/stage-race';
import { CarAssets } from './assets/car-assets';
import { CarCamera } from './camera/car-camera';
import { FixedStepClock } from './core/fixed-step';
import { FrameRateMeter } from './core/frame-rate';
import { StageLog } from './game/stage-log';
import { type Command, connectedPad, DriverInput, listenToKeyboard } from './input/driver-input';
import { View } from './render/view';
import { browserStorage, ProfileStore } from './storage/profile-store';
import { buildCourse, type Course, Stage } from './track/stage';
import { type Direction, parseTrack, type Track } from './track/track';
import { element } from './ui/dom';
import { garagePanel } from './ui/garage-panel';
import { controlsHelp } from './ui/help';
import { Menu } from './ui/menu';
import { profileContent, profileWarning } from './ui/profile-panel';
import { resultContent } from './ui/result';
import { selectText } from './ui/text';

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
function chooseTrack(address: URLSearchParams): { track: Track; draft: boolean } {
  const draft = address.get('track') === 'draft' ? loadDraft() : null;
  return { track: draft ?? parseTrack(olaria), draft: draft !== null };
}

function start({ track, draft }: ReturnType<typeof chooseTrack>, direction: string | null): void {
  const camera = new CarCamera();
  const canvas = find<HTMLCanvasElement>('scene');
  const view = new View(canvas, camera.camera);
  const profile = new ProfileStore(browserStorage());
  // A track under construction must not leave times in the profile.
  const results = draft ? new ProfileStore(null) : profile;
  const roots = { drive: find('drive'), wheels: find('wheels'), tuning: find('tuning') };
  const hud = find('hud');

  let course: Course | null = null;
  let chosen = findCar(profile.current.car);
  const loadedCars = new Map<string, CarAssets>();
  let activity: Activity | null = null;
  let clock = createClock();
  /** Only the pause closes by its own command; the other menus wait for a choice. */
  let pauseOpen = false;

  function createClock(): FixedStepClock {
    return new FixedStepClock(() => activity?.step(input.step()));
  }

  /** Reads the files of a car the first time that it is needed. */
  async function load({ id, files }: CatalogCar): Promise<CarAssets> {
    const car = loadedCars.get(id) ?? (await CarAssets.load(files));
    loadedCars.set(id, car);
    return car;
  }

  /** Replaces the activity while a loading message is on the screen. */
  async function open(
    create: (car: CarAssets) => Activity | Promise<Activity>,
    { car = chosen, ready = play } = {},
  ): Promise<void> {
    closeActivity();
    menu.show('Chão Batido', [element('p', text.loading)], [], false, 'full');
    // Two frames guarantee that the message is drawn before the work blocks the page.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    try {
      activity = await create(await load(car));
      view.show(activity.scenery, activity.atmosphere);
      clock = createClock();
      ready();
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
    pauseOpen = false;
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
        structuredClone(chosen.spec),
        car,
        camera,
        hud,
        new StageLog(results, {
          track: track.name,
          direction,
          car: chosen.id,
          preparation: 'original',
        }),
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
      [
        ...profileWarning(profile.status, text),
        element('p', text.menu.subtitle),
        element('p', text.menu.choose),
        controlsHelp(text),
      ],
      [
        { label: `${track.name}, ${text.menu.forward}`, action: () => race('forward') },
        { label: `${track.name}, ${text.menu.reverse}`, action: () => race('reverse') },
        { label: `${text.menu.garage}: ${chosen.spec.name}`, action: () => showGarage(chosen) },
        { label: text.menu.profile, action: () => showProfile() },
        {
          label: text.menu.provingGround,
          action: () =>
            open((car) => ProvingGround.create(chosen, car, camera, roots, text, locale)),
        },
      ],
      false,
      'full',
    );
  }

  const listResults = (data = profile.current) =>
    profileContent(
      data,
      profile.status,
      (id) => CARS.find((car) => car.id === id)?.spec.name ?? id,
      text,
      locale,
    );

  function showProfile(note?: string): void {
    const words = text.profile;
    menu.show(
      words.title,
      [...listResults(), ...(note ? [element('p', note)] : [])],
      [
        { label: words.back, action: showStart },
        { label: words.export, action: () => downloadProfile(profile.current) },
        { label: words.import, action: importProfile },
        { label: words.erase, action: confirmErase },
      ],
    );
  }

  function importProfile(): void {
    const words = text.profile;
    chooseProfileFile().then(
      (chosenProfile) =>
        menu.show(
          words.title,
          [element('p', words.confirmImport), ...listResults(chosenProfile)],
          [
            { label: words.cancel, action: () => showProfile() },
            {
              label: words.replace,
              action: () => changeProfile(() => profile.replace(chosenProfile)),
            },
          ],
        ),
      () => showProfile(words.badFile),
    );
  }

  function confirmErase(): void {
    const words = text.profile;
    menu.show(
      words.title,
      [element('p', words.confirmErase)],
      [
        { label: words.cancel, action: () => showProfile() },
        { label: words.erase, action: () => changeProfile(() => profile.erase()) },
      ],
    );
  }

  function changeProfile(change: () => void): void {
    change();
    chosen = findCar(profile.current.car);
    showProfile();
  }

  /** One car on show at a time. Looking at a car does not choose it. */
  function showGarage(shown: CatalogCar): void {
    const confirm = () => {
      chosen = shown;
      profile.update((data) => {
        data.car = shown.id;
      });
      showStart();
    };
    const ready = () =>
      menu.show(
        text.garage.title,
        garagePanel(CARS, shown, text, locale, showGarage),
        [
          { label: text.garage.confirm, action: confirm },
          { label: text.garage.back, action: showStart },
        ],
        true,
      );
    open((car) => new Garage(car, shown.spec, camera.camera, canvas), { car: shown, ready });
  }

  function showPause(): void {
    pauseOpen = true;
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
  }

  function handle(command: Command): void {
    if (!activity) return;
    if (menu.open) {
      if (command === 'pause' && pauseOpen) play();
      else if (command === 'restart' && !(activity instanceof Garage)) restart();
    } else if (command === 'pause') showPause();
    else activity.command(command);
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
  let choice: ReturnType<typeof chooseTrack> | null = null;
  try {
    choice = chooseTrack(address);
  } catch (error) {
    showError(error, text.trackError);
  }
  if (choice) start(choice, address.get('direction'));
} catch (error) {
  showError(error);
}
