import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import type { Soundscape } from '../audio/sound';
import type { CarCamera } from '../camera/car-camera';
import { STEP_SECONDS } from '../core/fixed-step';
import type { Vec3 } from '../core/vec';
import { type Damage, damageFrom, damageLevel, noDamage } from '../game/damage';
import type { Attempt } from '../game/profile';
import type { Outcome, StageLog } from '../game/stage-log';
import { StageRun } from '../game/stage-run';
import { MUDDY } from '../game/weather';
import type { Command } from '../input/driver-input';
import { type Atmosphere, atmosphereOf, blendAtmosphere } from '../render/atmosphere';
import { createHorizon, createSky } from '../render/landscape';
import { createRain } from '../render/rain';
import { createTrackView } from '../render/track-view';
import type { Livery } from '../render/vehicle-view';
import { ASSISTS, type Settings } from '../storage/settings';
import type { Stage } from '../track/stage';
import type { Instruments } from '../ui/cluster';
import { Lens } from '../ui/lens';
import { RaceHud } from '../ui/race-hud';
import type { Text } from '../ui/text';
import type { VehicleSpec } from '../vehicle/spec';
import type { Controls } from '../vehicle/vehicle';
import type { Activity, FrameStatus } from './activity';
import { CarDisplay } from './car-display';
import { type Field, FieldDisplay } from './field';

/** Far enough to hold the sky and the farther mountains. */
const MOUNTAINS_SEEN = 1500;
/** How much of their colour the far hills keep at each hour. */
const LIGHT_ON_HILLS = { dawn: 0.7, morning: 1, day: 1, evening: 0.9, sunset: 0.55, dusk: 0.3 };
/** Time to see the car cross the line before the result covers the screen. */
/** Seconds that a lightning lights the field. */
const FLASH = 0.18;
const RESULT_DELAY = 2;

export interface RaceResult {
  attempt: Attempt;
  penalties: StageRun['race']['penalties'];
  outcome: Outcome;
  /** Best attempt before this one. */
  best: Attempt | undefined;
  /** Time of each competitor, the player first; only in a race with others. */
  times?: number[];
}

/** One stage against the clock. */
export class StageRace implements Activity {
  readonly scenery = new THREE.Group();
  atmosphere: Atmosphere;
  readonly #display: CarDisplay;
  readonly #hud: RaceHud;
  readonly #lens: Lens;
  readonly changes: boolean;
  readonly #changing: boolean;
  readonly #clear: Atmosphere;
  readonly #storm: Atmosphere;
  readonly #air: { wet: boolean; sky: number };
  readonly #wetness: { value: number };
  readonly #rain: ReturnType<typeof createRain> | undefined;
  readonly #clouds: THREE.Mesh | undefined;
  #flash = 0;
  #damage: Damage = noDamage();
  #marking = true;
  #flashed = false;
  #nextBolt = 6;
  #rumble = 0;
  #thunder = false;
  #moves: number;
  #shown: Instruments | null = null;
  #sinceFinish = 0;
  #field: FieldDisplay | null = null;

  private constructor(
    private readonly run: StageRun,
    car: CarAssets,
    private readonly camera: CarCamera,
    private readonly hudRoot: HTMLElement,
    private readonly log: StageLog,
    text: Text,
    locale: string,
    private readonly onFinish: (result: RaceResult) => void,
    livery?: Livery,
    grid?: { field: Field; spec: VehicleSpec },
    mountains = false,
  ) {
    this.#moves = run.moves;
    const { vegetation, timeOfDay, weather } = run.stage.course.track;
    const air = atmosphereOf(vegetation.kind, timeOfDay, weather);
    this.atmosphere = mountains ? { ...air, far: MOUNTAINS_SEEN } : air;
    this.changes = weather === 'changing' || weather === 'rain';
    this.#changing = weather === 'changing';
    this.#clear = this.atmosphere;
    this.#storm = {
      ...atmosphereOf(vegetation.kind, timeOfDay, 'rain'),
      ...(mountains ? { far: MOUNTAINS_SEEN } : {}),
    };
    this.#air = { wet: weather === 'rain', sky: this.atmosphere.sky };
    if (grid) {
      this.#field = new FieldDisplay(run.rivals, car, grid.spec, grid.field);
      this.scenery.add(this.#field.scenery);
    }
    if (air.dome) this.scenery.add(createSky(air.sky, air.dome, air.sun.direction));
    if (mountains)
      this.scenery.add(...createHorizon(air.sky, true, LIGHT_ON_HILLS[timeOfDay ?? 'day']));
    this.#display = new CarDisplay(
      run.vehicle,
      car,
      camera,
      run.stage.course.terrain.heightAt,
      this.#air,
      livery,
    );
    const road = createTrackView(run.stage, text.race, this.atmosphere.sky);
    this.#wetness = road.userData.wetness as { value: number };
    this.scenery.add(road, this.#display.scenery);
    if (weather !== undefined && weather !== 'dry') {
      this.#rain = createRain();
      this.scenery.add(this.#rain);
    }
    const storm = this.#storm.dome;
    if (this.#changing && storm) {
      this.#clouds = createSky(this.#storm.sky, storm, this.#storm.sun.direction, true);
      this.scenery.add(this.#clouds);
    }
    // Below the numbers, so that nothing covers them.
    this.#lens = new Lens(weather === 'rain');
    hudRoot.append(this.#lens.canvas);
    this.#hud = new RaceHud(hudRoot, text, locale, mapRoad(run.stage));
    this.setVisible(true);
  }

  static async create(
    stage: Stage,
    spec: VehicleSpec,
    car: CarAssets,
    camera: CarCamera,
    hudRoot: HTMLElement,
    log: StageLog,
    text: Text,
    locale: string,
    onFinish: (result: RaceResult) => void,
    livery?: Livery,
    field?: Field,
    mountains = false,
  ): Promise<StageRace> {
    const opponents = field?.rivals.map(({ skill }) => ({ spec: structuredClone(spec), skill }));
    const run = await StageRun.create(stage, spec, opponents, field?.slot);
    return new StageRace(
      run,
      car,
      camera,
      hudRoot,
      log,
      text,
      locale,
      onFinish,
      livery,
      field ? { field, spec } : undefined,
      mountains,
    );
  }

  step(controls: Controls): void {
    const { run } = this;
    const before = { ...run.vehicle.body.linvel() };
    const { moves } = run;
    run.step(controls);
    // A car that was put back on the road did not crash, however its speed changed.
    if (this.#marking && run.moves === moves) this.#crash(before);
    this.#display.capture();
    this.#field?.capture();
    this.#followMoves();
    if (run.race.phase === 'finished') {
      const before = this.#sinceFinish;
      this.#sinceFinish += STEP_SECONDS;
      if (before < RESULT_DELAY && this.#sinceFinish >= RESULT_DELAY) this.#showResult();
    }
  }

  frame(alpha: number, elapsedSeconds: number): Vec3 {
    const shown = this.#display.frame(alpha, elapsedSeconds);
    const { race, stage, stuck } = this.run;
    this.#lens.update(shown, elapsedSeconds);
    this.#shown = { car: shown };
    this.hudRoot.dataset.stuck = String(stuck);
    const others = this.#field?.frame(alpha);
    this.#weather(elapsedSeconds);
    this.#hud.update({
      ...(others
        ? { place: { position: this.run.position, cars: others.length + 1, others } }
        : {}),
      length: stage.length,
      race,
      car: shown,
      stuck,
      share: this.run.location().progress / stage.length,
      best: this.log.best,
      elapsedSeconds,
    });
    return shown.position;
  }

  /** Rain, mud, light and thunder follow the wetness of the ground. */
  #weather(seconds: number): void {
    const wetness = this.run.stage.wetness;
    this.#wetness.value = wetness;
    this.#air.wet = wetness > MUDDY;
    this.#lens.rain = wetness > MUDDY;
    this.#rain?.fall(seconds, wetness);
    this.#flash = Math.max(0, this.#flash - seconds);
    this.#thunder = false;
    // Lightning only in heavy rain, and the thunder comes after it.
    if (wetness > 0.8 && seconds > 0) {
      const before = this.#nextBolt;
      this.#nextBolt -= seconds;
      if (this.#nextBolt <= 0) {
        this.#flash = FLASH;
        this.#nextBolt = 9 + Math.random() * 14;
        this.#rumble = 1 + Math.random();
      }
      if (before !== this.#nextBolt && this.#rumble > 0) {
        this.#rumble -= seconds;
        this.#thunder = this.#rumble <= 0;
      }
    }
    this.#flashed = this.#flash > 0;
    const base = this.#changing ? blendAtmosphere(this.#clear, this.#storm, wetness) : this.#clear;
    this.atmosphere = this.#flashed
      ? { ...base, ambient: { ...base.ambient, above: 0xffffff, intensity: 5 } }
      : base;
    if (this.#clouds) (this.#clouds.material as THREE.Material).opacity = wetness;
  }

  #crash(before: { x: number; y: number; z: number }): void {
    const { body } = this.run.vehicle;
    const damage = damageFrom(this.#damage, before, body.linvel(), body.rotation());
    if (damage !== this.#damage) this.#mark(damage);
  }

  #mark(damage: Damage): void {
    this.#damage = damage;
    this.#display.view.setDamage(damage);
    const level = damageLevel(damage);
    this.hudRoot.dataset.damage = level ?? '';
    this.#hud.damage(level);
  }

  apply({ assist, hud, lens, damage }: Settings): void {
    this.#marking = damage;
    if (!damage) this.#mark(noDamage());
    Object.assign(this.run.vehicle.assists, ASSISTS[assist]);
    this.hudRoot.dataset.level = hud;
    this.#lens.enabled = lens;
    if (!lens) this.#lens.clear();
  }

  sound(throttle: number): Soundscape | null {
    const car = this.#shown?.car;
    if (!car) return null;
    const { race, rivals, stage } = this.run;
    const { timeOfDay } = stage.course.track;
    let rival: Soundscape['rival'];
    for (const other of rivals) {
      const state = other.vehicle.body.translation();
      const distance = Math.hypot(state.x - car.position.x, state.z - car.position.z);
      if (!rival || distance < rival.distance) {
        rival = { rpm: other.vehicle.drivetrain.rpm, distance };
      }
    }
    return {
      car,
      throttle,
      wet: stage.wetness > MUDDY,
      thunder: this.#thunder,
      evening: timeOfDay === 'evening' || timeOfDay === 'sunset' || timeOfDay === 'dusk',
      countdown: race.phase === 'countdown' ? race.countdown : null,
      finished: race.phase === 'finished',
      ...(rival ? { rival } : {}),
    };
  }

  instruments(): Instruments | null {
    return this.#shown;
  }

  updateStatus(status: FrameStatus): void {
    this.#hud.updateStatus(status);
  }

  command(command: Command): void {
    if (command === 'camera') this.camera.next();
    else if (command === 'lights') this.#display.toggleHeadlamps();
    else if (command === 'reset') this.run.reposition();
    else if (command === 'restart') this.restart();
    this.#followMoves();
  }

  restart(): void {
    this.run.restart();
    this.#mark(noDamage());
    this.#sinceFinish = 0;
    this.#hud.clear();
    this.#lens.clear();
    this.#followMoves();
  }

  setVisible(visible: boolean): void {
    this.hudRoot.hidden = !visible;
  }

  dispose(): void {
    this.setVisible(false);
    this.hudRoot.replaceChildren();
    this.run.dispose();
  }

  #followMoves(): void {
    if (this.#moves === this.run.moves) return;
    this.#moves = this.run.moves;
    this.#display.cut();
  }

  #showResult(): void {
    const { race } = this.run;
    const { best } = this.log;
    const outcome = this.log.finish(race);
    this.onFinish({
      attempt: { time: race.time, splitTimes: race.splitTimes },
      penalties: race.penalties,
      outcome,
      best,
      ...(this.run.rivals.length > 0 ? { times: this.#times() } : {}),
    });
  }

  /** A rival still on the road arrives at the pace that it had until now. */
  #times(): number[] {
    const { race, rivals, stage } = this.run;
    const rest = rivals.map((rival) => {
      const { phase, time } = rival.race;
      if (phase === 'finished') return time;
      const done = Math.max(1, rival.location().progress);
      return Math.max(race.time, time + ((stage.length - done) * time) / done);
    });
    return [race.time, ...rest];
  }
}

/** The road between the two lines, in the direction of the race, for the small map. */
function mapRoad(stage: StageRun['stage']): [number, number][] {
  // A point every ten metres is enough for a small map.
  const steps = Math.ceil(stage.length / 10);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const { x, z } = stage.at((stage.length * i) / steps);
    return [x, z];
  });
}
