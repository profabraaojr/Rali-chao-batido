import './ui/style.css';
import './ui/theme.css';
import type { Activity } from './app/activity';
import { Attract } from './app/attract';
import { CARS, type CatalogCar, findCar } from './app/car-catalog';
import { loadDraft } from './app/draft';
import type { Field } from './app/field';
import { Garage } from './app/garage';
import { ProvingGround } from './app/proving-ground';
import { type RaceResult, StageRace } from './app/stage-race';
import { findTrack, TRACKS } from './app/tracks';
import { CarAssets } from './assets/car-assets';
import { Impacts } from './audio/mix';
import { type Click, GameSound } from './audio/sound';
import { CarCamera } from './camera/car-camera';
import { FixedStepClock } from './core/fixed-step';
import { FrameRateMeter } from './core/frame-rate';
import {
  type Championship,
  COLOURS,
  DIFFICULTIES,
  type Difficulty,
  DRIVERS,
  evened,
  GRIDS,
  gridSlot,
  isOver,
  modelOf,
  ROUNDS,
  type Round,
  score,
  skillOf,
  standings,
  startChampionship,
} from './game/championship';
import { measureCar } from './game/measure';
import { factoryPaint, type PaintArea, type PaintJob } from './game/paint';
import { PHYSICS } from './game/profile';
import { StageLog } from './game/stage-log';
import { type Command, connectedPad, DriverInput, listenToKeyboard } from './input/driver-input';
import { Tilt } from './input/tilt';
import { type Graphics, LEVELS, PRESETS, presetOf } from './render/graphics';
import { View } from './render/view';
import { browserStorage, ProfileStore } from './storage/profile-store';
import {
  ASSISTS,
  CHOICES,
  nextChoice,
  type Settings,
  SettingsStore,
  SOUNDS,
} from './storage/settings';
import { buildCourse, type Course, Stage } from './track/stage';
import type { Direction, Track } from './track/track';
import { element } from './ui/dom';
import { formatTime } from './ui/format';
import { garagePanel } from './ui/garage-panel';
import { controlsHelp } from './ui/help';
import { type IconName, icon } from './ui/icons';
import { Menu, type MenuOption } from './ui/menu';
import { paintContent } from './ui/paint-panel';
import { nameField, profileContent, profileWarning } from './ui/profile-panel';
import { resultContent } from './ui/result';
import { selectText } from './ui/text';
import { TitleScreen } from './ui/title';
import { TouchControls } from './ui/touch-controls';
import { CATEGORIES, type Category, performanceTable, workshopContent } from './ui/workshop-panel';
import { isOriginal, originalCar, type Preparation, prepare } from './vehicle/preparation';

function find<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`index.html is missing #${id}`);
  return node as T;
}

const { locale, text } = selectText(navigator.language);
document.documentElement.lang = locale;
const leaving = [
  text.menu.back,
  text.menu.abandon,
  text.garage.back,
  text.garage.backToGarage,
  text.paint.discard,
];
const menu = new Menu(find('menu'), text.menu.tagline, leaving);

function showError(error: unknown, explanation = text.startError): void {
  console.error(error);
  const message = element('p', explanation);
  message.setAttribute('role', 'alert');
  menu.show('Chão Batido', [message]);
}

/** Olaria, or the track of the editor when the address asks for it: ?track=draft&direction=forward */
function chooseTrack(address: URLSearchParams): { track: Track; draft: boolean } {
  const draft = address.get('track') === 'draft' ? loadDraft() : null;
  return { track: draft ?? findTrack('olaria').track, draft: draft !== null };
}

function start({ track, draft }: ReturnType<typeof chooseTrack>, direction: string | null): void {
  const camera = new CarCamera();
  const canvas = find<HTMLCanvasElement>('scene');
  const view = new View(canvas, camera.camera);
  const profile = new ProfileStore(browserStorage());
  // A track under construction must not leave times in the profile.
  const results = draft ? new ProfileStore(null) : profile;
  const settings = new SettingsStore(
    browserStorage(),
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  camera.mode = settings.current.camera;
  camera.shake = settings.current.shake;
  frameCamera();
  const sound = new GameSound(settings.current.volumes);
  view.apply(settings.current.graphics);
  // The browsers only let a page make sound after the player does something.
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
    window.addEventListener(event, () => sound.unlock(), { capture: true });
  }
  document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
  function ring(kind: Click): void {
    sound.click(kind);
    // Written for the tests, which cannot hear.
    document.body.dataset.click = kind;
  }
  // Moving and arriving are not touches: they are only heard once the sound is awake.
  menu.onSound = (kind) => sound.cue(kind);
  const pressed = '#menu button, .views button, #touch .top button';
  // Before the action of the button, which may take it off the screen.
  document.addEventListener(
    'click',
    ({ target }) => {
      const button = target instanceof Element ? target.closest(pressed) : null;
      if (button) ring(clickOf(button));
    },
    { capture: true },
  );
  function clickOf(button: Element): Click {
    const label = button.textContent ?? '';
    if (leaving.includes(label)) return 'back';
    if (button.closest('.cars')) return 'car';
    if (button.closest('.choices, .views, #touch')) return 'select';
    if (label.startsWith(`${text.menu.garage}:`)) return 'garage';
    const applying = [
      text.paint.apply,
      text.garage.confirm,
      text.championship.begin,
      text.championship.race,
      text.menu.start,
    ];
    return applying.includes(label) ? 'apply' : 'confirm';
  }
  let throttle = 0;
  let frames = 0;
  function frameCamera(): void {
    const { reach, rise } = settings.current;
    camera.reach = { near: 0.8, normal: 1, far: 1.3 }[reach];
    camera.rise = { low: 0.75, normal: 1, high: 1.35 }[rise];
  }

  const roots = { drive: find('drive'), wheels: find('wheels'), tuning: find('tuning') };
  const hud = find('hud');

  const courses = new Map<string, Course>();
  const courseOf = (data: Track): Course => {
    const course = courses.get(data.name) ?? buildCourse(data);
    courses.set(data.name, course);
    return course;
  };
  /** The course of the free race; the editor brings its own. */
  const freeTrack = () =>
    draft ? { track, mountains: false } : findTrack(settings.current.race.track);
  let chosen = findCar(profile.current.car);
  const loadedCars = new Map<string, CarAssets>();
  let activity: Activity | null = null;
  let title: TitleScreen | null = null;
  const championshipChoice: {
    difficulty: Difficulty;
    grid: (typeof GRIDS)[number];
    mixed: boolean;
  } = {
    difficulty: 'medium',
    grid: 6,
    mixed: true,
  };
  let clock = createClock();
  /** What Esc does in the menu on the screen; the menus that wait for a choice have nothing. */
  let back: (() => void) | null = null;

  function createClock(): FixedStepClock {
    return new FixedStepClock(() => {
      const controls = input.step();
      throttle = controls.throttle;
      activity?.step(controls);
    });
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
      activity.apply?.(settings.current);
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
    back = null;
    input.release();
    menu.hide();
    activity?.setVisible(true);
  }

  /** What is installed in a car. */
  const preparationOf = (car: CatalogCar): Preparation =>
    profile.current.preparations?.[car.id] ?? originalCar();
  const specOf = (car: CatalogCar) => prepare(car.id, car.spec, preparationOf(car));
  const paintOf = (car: CatalogCar): PaintJob => profile.current.paints?.[car.id] ?? factoryPaint();
  const liveryOf = (car: CatalogCar, job = paintOf(car)) => ({ zones: car.zones, job });

  function race(direction: Direction): void {
    const finish = (result: RaceResult) => showResult(direction, result);
    settings.update(({ race }) => {
      race.direction = direction;
    });
    const { time: timeOfDay, weather } = settings.current.race;
    const chosenTrack = freeTrack();
    open((car) => {
      const course = courseOf(chosenTrack.track);
      // A draft of the editor keeps its own light and weather.
      const ready = draft
        ? course
        : { ...course, track: { ...chosenTrack.track, timeOfDay, weather } };
      return StageRace.create(
        new Stage(ready, direction),
        specOf(chosen),
        car,
        camera,
        hud,
        new StageLog(results, {
          track: chosenTrack.track.name,
          direction,
          car: chosen.id,
          preparation: isOriginal(preparationOf(chosen)) ? 'original' : 'prepared',
          physics: PHYSICS,
          ...(ready.track.weather && ready.track.weather !== 'dry'
            ? { weather: ready.track.weather }
            : {}),
        }),
        text,
        locale,
        finish,
        liveryOf(chosen),
        undefined,
        chosenTrack.mountains,
      );
    });
  }

  function restart(): void {
    activity?.command('restart');
    play();
  }

  /** A line of the start screen, with its drawing. */
  function note(name: IconName, content: string): HTMLParagraphElement {
    const line = element('p', '', icon(name), element('span', content));
    line.className = 'note';
    return line;
  }

  function showStart(): void {
    closeActivity();
    back = null;
    const { direction, time, weather } = settings.current.race;
    const words = text.settings;
    menu.show(
      'Chão Batido',
      [
        ...profileWarning(profile.status, text),
        ...(profile.current.name
          ? [note('person', `${text.menu.driver}: ${profile.current.name}`)]
          : []),
        note('flag', text.menu.subtitle),
        note('clock', `${words.time}: ${words[time]}. ${words.weather}: ${words[weather]}.`),
      ],
      [
        {
          label: `${text.menu.race}: ${freeTrack().track.name}, ${text.menu[direction]}`,
          action: () => race(direction),
          icon: 'road',
        },
        { label: text.menu.setup, action: () => showSetup(), icon: 'flag' },
        { label: text.championship.title, action: () => showChampionship(), icon: 'cup' },
        {
          label: `${text.menu.garage}: ${chosen.spec.name}`,
          action: () => showGarage(chosen),
          icon: 'garage',
        },
        { label: text.menu.settings, action: () => showSettings(showStart), icon: 'sliders' },
        { label: text.menu.profile, action: () => showProfile(), icon: 'person' },
        {
          label: text.menu.provingGround,
          icon: 'cone',
          action: () =>
            open((car) =>
              ProvingGround.create(
                chosen,
                car,
                camera,
                roots,
                text,
                locale,
                preparationOf(chosen),
                liveryOf(chosen),
              ),
            ),
        },
      ],
      false,
      'full',
    );
  }

  /** A button that shows a preference and changes it to the next value. */
  function choice(
    label: string,
    value: string,
    change: (data: Settings) => void,
    redraw: () => void,
  ): MenuOption {
    return {
      label: `${label}: ${value}`,
      action: () => {
        settings.update(change);
        camera.mode = settings.current.camera;
        camera.shake = settings.current.shake;
        frameCamera();
        view.apply(settings.current.graphics);
        sound.setVolumes(settings.current.volumes);
        camera.cut();
        activity?.apply?.(settings.current);
        redraw();
      },
    };
  }

  /** Where and in what conditions to race. */
  function showSetup(focused = 0): void {
    back = showStart;
    const words = text.settings;
    const { direction, time, weather } = settings.current.race;
    const again = (index: number) => () => showSetup(index);
    menu.show(
      text.menu.setup,
      [element('p', `${freeTrack().track.name}. ${text.notes[weather]}`)],
      [
        choice(
          words.direction,
          words[direction],
          (s) => {
            s.race.direction = nextChoice(CHOICES.direction, direction);
          },
          again(0),
        ),
        choice(
          words.time,
          words[time],
          (s) => {
            s.race.time = nextChoice(CHOICES.time, time);
          },
          again(1),
        ),
        choice(
          words.weather,
          words[weather],
          (s) => {
            s.race.weather = nextChoice(CHOICES.weather, weather);
          },
          again(2),
        ),
        choice(
          words.track,
          freeTrack().track.name,
          (s) => {
            const ids = TRACKS.map(({ id }) => id);
            s.race.track = nextChoice(ids, findTrack(s.race.track).id);
          },
          again(3),
        ),
        { label: text.menu.start, action: () => race(settings.current.race.direction) },
        { label: text.menu.back, action: showStart },
      ],
      false,
      'mark',
      focused,
    );
  }

  function showChampionship(focused = 0): void {
    back = showStart;
    const words = text.championship;
    const current = profile.current.championship;
    if (!current) {
      const { difficulty, grid, mixed } = championshipChoice;
      menu.show(
        words.title,
        [element('p', (mixed ? words.aboutMixed : words.about).replace('{car}', chosen.spec.name))],
        [
          {
            label: `${words.difficulty}: ${words.levels[difficulty]}`,
            action: () => {
              championshipChoice.difficulty = nextChoice(DIFFICULTIES, difficulty);
              showChampionship(0);
            },
          },
          {
            label: `${words.grid}: ${grid}`,
            action: () => {
              championshipChoice.grid = nextChoice(GRIDS, grid);
              showChampionship(1);
            },
          },
          {
            label: `${words.models}: ${mixed ? words.mixed : words.same}`,
            action: () => {
              championshipChoice.mixed = !mixed;
              showChampionship(2);
            },
          },
          {
            label: words.begin,
            action: () => {
              profile.update((data) => {
                data.championship = startChampionship(chosen.id, difficulty, grid, mixed);
              });
              showChampionship();
            },
          },
          { label: text.menu.back, action: showStart },
        ],
        false,
        'mark',
        focused,
      );
      return;
    }
    const round = ROUNDS[current.round];
    const leave = () => {
      profile.update((data) => {
        delete data.championship;
      });
      showChampionship();
    };
    menu.show(
      words.title,
      [
        element('p', isOver(current) ? finalWords(current) : roundWords(current)),
        standingsTable(current),
      ],
      [
        ...(round ? [{ label: words.race, action: () => championshipRace(current, round) }] : []),
        { label: round ? words.abandon : words.again, action: leave },
        { label: text.menu.back, action: showStart },
      ],
    );
  }

  const roundWords = ({ round }: Championship): string => {
    const next = ROUNDS[round];
    if (!next) return '';
    const name = findTrack(next.track).track.name;
    return `${text.championship.round} ${round + 1}/${ROUNDS.length}: ${name}, ${text.menu[next.direction]}.`;
  };

  const finalWords = (current: Championship): string => {
    const place = standings(current).indexOf(0) + 1;
    return place === 1
      ? text.championship.champion
      : text.championship.finished.replace('{place}', String(place));
  };

  const driverName = (competitor: number): string =>
    competitor === 0
      ? (profile.current.name ?? text.championship.you)
      : (DRIVERS[competitor - 1] ?? '');

  /** The result of one round, by time, or the championship, by points. */
  function standingsTable(current: Championship, times?: readonly number[]): HTMLTableElement {
    const words = text.championship;
    const order = times
      ? times.map((_, i) => i).sort((a, b) => (times[a] ?? 0) - (times[b] ?? 0))
      : standings(current);
    const head = ['', words.driver, times ? words.time : words.points].map((name) =>
      element('th', name),
    );
    const rows = order.map((competitor, place) => {
      const value = times
        ? formatTime(times[competitor] ?? 0, locale)
        : String(current.points[competitor] ?? 0);
      const row = element(
        'tr',
        '',
        element('td', `${place + 1}º`),
        element('th', driverName(competitor)),
        element('td', value),
      );
      if (competitor === 0) row.className = 'mine';
      return row;
    });
    return element(
      'table',
      '',
      element('thead', '', element('tr', '', ...head)),
      element('tbody', '', ...rows),
    );
  }

  /**
   * One round. A computer car of the player's model has the same parts; one of another model is
   * as it left the factory.
   */
  function championshipRace(current: Championship, { track: id, direction }: Round): void {
    const car = findCar(current.car);
    const entry = findTrack(id);
    const drivers = current.points
      .slice(1)
      .map((_, i) => ({
        model: current.mixed ? modelOf(CARS, CARS.indexOf(car), i) : car,
        body: COLOURS[i] ?? '#c8102e',
        skill: skillOf(current.difficulty, i),
      }))
      .map((d) => ({ ...d, skill: evened(d.skill, car.id, d.model.id) }));
    const fieldOf = async (): Promise<Field> => ({
      slot: gridSlot(current),
      rivals: await Promise.all(
        drivers.map(async ({ model, body, skill }) => ({
          skill,
          livery: { zones: model.zones, job: { colors: { body } } },
          spec: model === car ? specOf(car) : model.spec,
          assets: await load(model),
        })),
      ),
    });
    const finish = ({ times }: RaceResult) => {
      if (!times) return;
      const after = score(current, times);
      profile.update((data) => {
        data.championship = after;
      });
      showRound(after, times);
    };
    open(
      async (assets) =>
        StageRace.create(
          new Stage(courseOf(entry.track), direction),
          specOf(car),
          assets,
          camera,
          hud,
          // Times from the middle of a grid are not compared with those of the free race.
          new StageLog(new ProfileStore(null), {
            track: entry.track.name,
            direction,
            car: car.id,
            preparation: 'original',
          }),
          text,
          locale,
          finish,
          liveryOf(car),
          await fieldOf(),
          entry.mountains,
        ),
      { car },
    );
  }

  function showRound(after: Championship, times: readonly number[]): void {
    back = null;
    menu.show(
      text.championship.roundResult,
      [standingsTable(after, times)],
      [{ label: text.championship.continue, action: () => showChampionship() }],
    );
  }

  function showSettings(parent: () => void, focused = 0): void {
    back = parent;
    const words = text.settings;
    const {
      camera: mode,
      assist,
      hud: level,
      shake,
      lens,
      touch: buttons,
      fps,
      intro,
      damage,
    } = settings.current;
    const again = (index: number) => () => showSettings(parent, index);
    const onOff = (on: boolean) => (on ? words.on : words.off);
    menu.show(
      text.menu.settings,
      [element('p', text.notes[assist])],
      [
        choice(
          words.camera,
          words[mode],
          (s) => {
            s.camera = nextChoice(CHOICES.camera, mode);
          },
          again(0),
        ),
        choice(
          words.reach,
          words[`reach_${settings.current.reach}`],
          (s) => {
            s.reach = nextChoice(CHOICES.reach, s.reach);
          },
          again(1),
        ),
        choice(
          words.rise,
          words[`rise_${settings.current.rise}`],
          (s) => {
            s.rise = nextChoice(CHOICES.rise, s.rise);
          },
          again(2),
        ),
        choice(
          words.assist,
          words[assist],
          (s) => {
            s.assist = nextChoice(CHOICES.assist, assist);
          },
          again(3),
        ),
        choice(
          words.hud,
          words[level],
          (s) => {
            s.hud = nextChoice(CHOICES.hud, level);
          },
          again(4),
        ),
        choice(
          words.shake,
          onOff(shake),
          (s) => {
            s.shake = !shake;
          },
          again(5),
        ),
        choice(
          words.lens,
          onOff(lens),
          (s) => {
            s.lens = !lens;
          },
          again(6),
        ),
        choice(
          words.touch,
          words[buttons],
          (s) => {
            s.touch = nextChoice(CHOICES.touch, buttons);
          },
          again(7),
        ),
        choice(
          words.fps,
          onOff(fps),
          (s) => {
            s.fps = !fps;
          },
          again(8),
        ),
        choice(
          words.intro,
          onOff(intro),
          (s) => {
            s.intro = !intro;
          },
          again(9),
        ),
        choice(
          words.damage,
          onOff(damage),
          (s) => {
            s.damage = !damage;
          },
          again(10),
        ),
        { label: text.menu.audio, action: () => showAudio(() => showSettings(parent)) },
        { label: text.menu.graphics, action: () => showGraphics(() => showSettings(parent)) },
        { label: text.menu.phone, action: () => showPhone(() => showSettings(parent)) },
        { label: text.menu.back, action: parent },
      ],
      false,
      'mark',
      focused,
    );
  }

  function showAudio(parent: () => void, focused = 0): void {
    back = parent;
    const { volumes } = settings.current;
    menu.show(
      text.menu.audio,
      [element('p', text.sound.note)],
      [
        ...SOUNDS.map((name, i) =>
          choice(
            text.sound[name],
            volumes[name] === 0 ? text.settings.off : `${volumes[name]}%`,
            (s) => {
              s.volumes[name] = nextChoice(CHOICES.volume, volumes[name] as 0);
            },
            () => showAudio(parent, i),
          ),
        ),
        { label: text.menu.back, action: parent },
      ],
      false,
      'mark',
      focused,
    );
  }

  /** How much is drawn: a level for everything, or each thing by itself. */
  function showGraphics(parent: () => void, focused = 0): void {
    back = parent;
    const words = text.graphics;
    const { graphics } = settings.current;
    const preset = presetOf(graphics);
    const level = (key: Exclude<keyof Graphics, 'reflection' | 'blur'>, index: number) =>
      choice(
        words[key],
        (key === 'shadows' ? words.shadowLevels : words.levels)[graphics[key]],
        (s) => {
          s.graphics = { ...s.graphics, [key]: nextChoice(LEVELS, graphics[key]) };
        },
        () => showGraphics(parent, index),
      );
    menu.show(
      text.menu.graphics,
      [element('p', words.note)],
      [
        choice(
          words.quality,
          preset ? words.presets[preset] : words.presets.custom,
          (s) => {
            // Mixed choices go back to the whole game.
            s.graphics = { ...PRESETS[preset ? nextChoice(LEVELS, preset) : 'high'] };
          },
          () => showGraphics(parent, 0),
        ),
        level('resolution', 1),
        level('shadows', 2),
        level('distance', 3),
        level('vegetation', 4),
        level('particles', 5),
        choice(
          words.reflection,
          graphics.reflection ? text.settings.on : text.settings.off,
          (s) => {
            s.graphics = { ...s.graphics, reflection: !graphics.reflection };
          },
          () => showGraphics(parent, 6),
        ),
        choice(
          words.blur,
          graphics.blur ? text.settings.on : text.settings.off,
          (s) => {
            s.graphics = { ...s.graphics, blur: !graphics.blur };
          },
          () => showGraphics(parent, 7),
        ),
        { label: text.menu.back, action: parent },
      ],
      false,
      'mark',
      focused,
    );
  }

  /** How the game is driven with the fingers. */
  function showPhone(parent: () => void, focused = 0): void {
    back = parent;
    const words = text.phone;
    const { steering, buttons, vibration } = settings.current;
    const again = (index: number) => () => showPhone(parent, index);
    menu.show(
      text.menu.phone,
      [element('p', words.notes[steering])],
      [
        {
          label: `${words.steering}: ${words.kinds[steering]}`,
          action: () => {
            const next = nextChoice(CHOICES.steering, steering);
            const save = () => {
              settings.update((s) => {
                s.steering = next;
              });
              showPhone(parent, 0);
            };
            if (next !== 'tilt') save();
            // Refused or without a sensor: the arrows stay.
            else {
              tilt.allow().then((allowed) => {
                if (allowed) save();
                else {
                  settings.update((s) => {
                    s.steering = 'arrows';
                  });
                  showPhone(parent, 0);
                }
              }, showError);
            }
          },
        },
        choice(
          words.size,
          words.sizes[buttons],
          (s) => {
            s.buttons = nextChoice(CHOICES.buttons, buttons);
          },
          again(1),
        ),
        choice(
          words.vibration,
          vibration ? text.settings.on : text.settings.off,
          (s) => {
            s.vibration = !vibration;
          },
          again(2),
        ),
        { label: text.menu.back, action: parent },
      ],
      false,
      'mark',
      focused,
    );
  }

  function showControls(): void {
    back = showPause;
    const help = controlsHelp(text) as HTMLDetailsElement;
    help.open = true;
    menu.show(text.menu.controls, [help], [{ label: text.menu.back, action: showPause }]);
  }

  const listResults = () =>
    profileContent(
      profile.current,
      profile.status,
      (id) => CARS.find((car) => car.id === id)?.spec.name ?? id,
      text,
      locale,
    );

  function showProfile(): void {
    back = showStart;
    const words = text.profile;
    const field = nameField(profile.current, text, (name) =>
      profile.update((data) => {
        if (name) data.name = name;
        else delete data.name;
      }),
    );
    menu.show(
      words.title,
      [field, ...listResults()],
      [
        { label: words.back, action: showStart },
        { label: words.erase, action: confirmErase },
      ],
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
    const ready = () => showGarageHome(shown);
    open((car) => new Garage(car, specOf(shown), camera.camera, canvas, text, liveryOf(shown)), {
      car: shown,
      ready,
    });
  }

  /** Colours are tried on the car and only kept when the player says so. */
  function showPaint(shown: CatalogCar, job: PaintJob, area: PaintArea = 'body', focus = ''): void {
    const words = text.paint;
    const saved = JSON.stringify(paintOf(shown));
    const changed = JSON.stringify(job) !== saved;
    const leave = () => {
      if (activity instanceof Garage) activity.setSpec(specOf(shown), liveryOf(shown));
      showGarageHome(shown);
    };
    back = leave;
    menu.show(
      words.title,
      [
        ...paintContent({
          zones: shown.zones,
          area,
          job,
          text,
          change: (next, nextArea, key) => {
            if (activity instanceof Garage) {
              activity.setSpec(specOf(shown), liveryOf(shown, next));
            }
            showPaint(shown, next, nextArea, key);
          },
        }),
        element('p', changed ? words.trying : words.saved),
      ],
      [
        {
          label: words.apply,
          action: () => {
            profile.update((data) => {
              data.paints = { ...data.paints, [shown.id]: job };
            });
            showPaint(shown, job, area);
          },
        },
        { label: changed ? words.discard : text.garage.backToGarage, action: leave },
      ],
      true,
    );
    if (focus) document.querySelector<HTMLElement>(`#menu [data-key="${focus}"]`)?.focus();
  }

  function showGarageHome(shown: CatalogCar, focused = 0): void {
    back = showStart;
    const words = text.garage;
    const confirm = () => {
      chosen = shown;
      profile.update((data) => {
        data.car = shown.id;
      });
      showStart();
    };
    const prepared = !isOriginal(preparationOf(shown));
    const categories = CATEGORIES.map((category) => ({
      label: text.preparation.categories[category],
      action: () => showWorkshop(shown, category),
    }));
    menu.show(
      words.title,
      [
        ...garagePanel(CARS, shown, specOf(shown), text, locale, showGarage),
        ...(prepared ? [element('p', words.preparedNote)] : []),
      ],
      [
        ...categories,
        { label: text.paint.title, action: () => showPaint(shown, paintOf(shown)) },
        { label: words.performance, action: () => showPerformance(shown) },
        { label: words.confirm, action: confirm },
        { label: words.back, action: showStart },
      ],
      true,
      'mark',
      focused,
    );
  }

  /** Saves what was installed and shows the car with it. */
  function install(shown: CatalogCar, preparation: Preparation): void {
    profile.update((data) => {
      data.preparations = { ...data.preparations, [shown.id]: preparation };
    });
    if (activity instanceof Garage) activity.setSpec(specOf(shown));
  }

  function showWorkshop(shown: CatalogCar, category: Category, focus = ''): void {
    const home = () => showGarageHome(shown);
    back = home;
    const content = workshopContent(category, {
      carId: shown.id,
      original: shown.spec,
      preparation: preparationOf(shown),
      text,
      locale,
      change: (preparation, key) => {
        install(shown, preparation);
        showWorkshop(shown, category, key);
      },
    });
    menu.show(
      text.preparation.categories[category],
      content,
      [
        { label: text.garage.backToGarage, action: home },
        {
          label: text.preparation.reset,
          action: () => {
            install(shown, originalCar());
            showWorkshop(shown, category);
          },
        },
      ],
      true,
    );
    // The control that was used keeps the focus, or its neighbour when it has no more levels.
    if (!focus) return;
    const control = (key: string) =>
      document.querySelector<HTMLButtonElement>(`#menu [data-key="${key}"]:not(:disabled)`);
    const other = focus.endsWith('-up')
      ? focus.replace(/-up$/, '-down')
      : focus.replace(/-down$/, '-up');
    (control(focus) ?? control(other))?.focus();
  }

  function showPerformance(shown: CatalogCar): void {
    const home = () => showGarageHome(shown);
    back = home;
    const spec = specOf(shown);
    const original = { spec: shown.spec, sheet: shown.sheet };
    const prepared = !isOriginal(preparationOf(shown));
    const show = (sheet: typeof shown.sheet | null) =>
      menu.show(
        text.garage.performance,
        [
          performanceTable(text, locale, original, { spec, sheet }),
          element('p', sheet ? text.garage.measured : text.garage.measuring),
        ],
        [{ label: text.garage.backToGarage, action: home }],
        true,
      );
    if (!prepared) {
      show(shown.sheet);
      return;
    }
    show(null);
    // A frame first, so that the message is seen while the simulation works.
    const stillHere = () => back === home;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!stillHere()) return;
        measureCar(spec).then((sheet) => {
          if (stillHere()) show(sheet);
        }, showError);
      }),
    );
  }

  function showPause(): void {
    back = play;
    menu.show(
      text.menu.pause,
      [],
      [
        { label: text.menu.resume, action: play, icon: 'play' },
        { label: text.menu.restartRace, action: restart, icon: 'again' },
        { label: text.menu.settings, action: () => showSettings(showPause), icon: 'sliders' },
        { label: text.menu.audio, action: () => showAudio(showPause), icon: 'speaker' },
        { label: text.menu.controls, action: showControls, icon: 'keys' },
        { label: text.menu.abandon, action: showStart, icon: 'exit' },
      ],
    );
  }

  function showResult(direction: Direction, result: RaceResult): void {
    const { attempt, penalties, outcome, best: previous } = result;
    back = null;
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
    if (title) return;
    if (menu.open && command === 'pause') back?.();
    else if (!activity) return;
    else if (menu.open) {
      if (command === 'restart' && !(activity instanceof Garage)) restart();
    } else if (command === 'pause') showPause();
    else {
      activity.command(command);
      // The camera chosen with its key is remembered too.
      if (command === 'camera') {
        settings.update((data) => {
          data.camera = camera.mode;
        });
      }
    }
  }

  const input = new DriverInput(handle);
  listenToKeyboard(input);
  const touch = new TouchControls(input, text);
  const tilt = new Tilt();
  const jolts = new Impacts();
  document.body.append(touch.root);
  let finger = matchMedia('(pointer: coarse)').matches;
  // A touch screen beside a mouse shows the buttons after the first touch.
  window.addEventListener(
    'pointerdown',
    (event) => {
      finger ||= event.pointerType === 'touch';
    },
    { capture: true },
  );

  /** The buttons stay only while somebody drives. */
  function showTouch(): void {
    const { touch: wanted, assist } = settings.current;
    const visible =
      activity !== null &&
      !(activity instanceof Garage) &&
      !(activity instanceof Attract) &&
      !menu.open &&
      (wanted === 'on' || (wanted === 'auto' && finger));
    touch.show(visible);
    const { dataset } = document.body;
    dataset.touch = String(visible);
    dataset.fps = String(settings.current.fps);
    const { steering, buttons } = settings.current;
    dataset.buttons = buttons;
    touch.steering(steering);
    tilt.use(visible && steering === 'tilt');
    input.analog = visible ? (steering === 'tilt' ? tilt.steer : touch.dragged) : 0;
    // Before anything is loaded, the menus stand in front of the landscape.
    dataset.home = String(activity === null);
    dataset.driving = activity instanceof ProvingGround ? 'ground' : 'race';
    dataset.gears = String(ASSISTS[assist].automatic === false);
  }
  // Leaving the page must not cost the player a race.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activity && !menu.open) handle('pause');
  });

  const meter = new FrameRateMeter();
  let last = performance.now();
  let slowed = false;

  /** The opening, with its film behind as soon as it is ready. */
  function showTitle(): void {
    title = new TitleScreen(text.menu.press, () => {
      title = null;
      ring('start');
      showStart();
    });
    const entry = findTrack('sao-jeronimo');
    load(chosen).then(async (assets) => {
      if (!title) return;
      const film = await Attract.create(
        new Stage(courseOf(entry.track), 'forward'),
        specOf(chosen),
        assets,
        liveryOf(chosen),
        camera.camera,
        text,
      );
      // The player may have started while it was being made.
      if (!title) {
        film.dispose();
        return;
      }
      activity = film;
      view.show(film.scenery, film.atmosphere);
      clock = createClock();
      title.reveal();
    }, showError);
  }

  function frame(): void {
    requestAnimationFrame(frame);
    const now = performance.now();
    const elapsed = (now - last) / 1000;
    last = now;

    const pad = connectedPad();
    title?.updatePad(pad);
    menu.updatePad(pad);
    input.updatePad(pad);
    showTouch();
    const scape = activity?.sound?.(throttle) ?? null;
    sound.update(scape, menu.open || title !== null);
    // Only some telephones can vibrate for a page.
    const blow = scape && !menu.open ? jolts.update(scape.car) : 0;
    if (blow > 0.2 && settings.current.vibration && !touch.root.hidden) {
      navigator.vibrate?.(Math.round(20 + 80 * blow));
    }
    if (!scape) jolts.clear();
    // Written for the tests, which cannot hear.
    frames += 1;
    if (frames % 8 === 0) {
      document.body.dataset.sound = sound.level() > 0.001 ? 'playing' : 'silent';
    }
    if (!activity) return;

    const running = !menu.open;
    const { alpha, slowed: dropped } = running
      ? clock.advance(elapsed)
      : { alpha: 1, slowed: false };
    slowed ||= dropped;
    const focus = activity.frame(alpha, running ? elapsed : 0);
    if (activity.changes && activity.atmosphere) view.light(activity.atmosphere);
    const speed = running ? (activity.instruments?.()?.car.forwardSpeed ?? 0) : 0;
    // Written for the tests, which cannot see.
    document.body.dataset.blur = view.render(focus, speed) > 0.01 ? 'on' : 'off';
    const readings = touch.root.hidden ? null : activity.instruments?.();
    if (readings) {
      touch.cluster.update(readings);
      touch.turn(readings.car.wheels[0]?.steer ?? 0);
    }

    const framesPerSecond = meter.sample(elapsed);
    if (framesPerSecond !== null) {
      const { simulatedSeconds } = clock;
      activity.updateStatus({ framesPerSecond, slowed, simulatedSeconds });
      slowed = false;
    }
  }

  if (direction === 'forward' || direction === 'reverse') race(direction);
  else if (settings.current.intro && !draft) showTitle();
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
