import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import type { CarCamera } from '../camera/car-camera';
import { STEP_SECONDS } from '../core/fixed-step';
import type { Vec3 } from '../core/vec';
import type { Attempt } from '../game/profile';
import type { Outcome, StageLog } from '../game/stage-log';
import { StageRun } from '../game/stage-run';
import type { Command } from '../input/driver-input';
import { type Atmosphere, atmosphereOf } from '../render/atmosphere';
import { createTrackView } from '../render/track-view';
import type { Stage } from '../track/stage';
import { RaceHud } from '../ui/race-hud';
import type { Text } from '../ui/text';
import type { VehicleSpec } from '../vehicle/spec';
import type { Controls } from '../vehicle/vehicle';
import type { Activity, FrameStatus } from './activity';
import { CarDisplay } from './car-display';

/** Time to see the car cross the line before the result covers the screen. */
const RESULT_DELAY = 2;

export interface RaceResult {
  attempt: Attempt;
  penalties: StageRun['race']['penalties'];
  outcome: Outcome;
  /** Best attempt before this one. */
  best: Attempt | undefined;
}

/** One stage against the clock. */
export class StageRace implements Activity {
  readonly scenery = new THREE.Group();
  readonly atmosphere: Atmosphere;
  readonly #display: CarDisplay;
  readonly #hud: RaceHud;
  #moves: number;
  #sinceFinish = 0;

  private constructor(
    private readonly run: StageRun,
    car: CarAssets,
    private readonly camera: CarCamera,
    private readonly hudRoot: HTMLElement,
    private readonly log: StageLog,
    text: Text,
    locale: string,
    private readonly onFinish: (result: RaceResult) => void,
  ) {
    this.#moves = run.moves;
    const { vegetation, timeOfDay, weather } = run.stage.course.track;
    this.atmosphere = atmosphereOf(vegetation.kind, timeOfDay, weather);
    this.#display = new CarDisplay(run.vehicle, car, camera, run.stage.course.terrain.heightAt, {
      wet: weather === 'rain',
      sky: this.atmosphere.sky,
    });
    this.scenery.add(
      createTrackView(run.stage, text.race, this.atmosphere.sky),
      this.#display.scenery,
    );
    this.#hud = new RaceHud(hudRoot, text, locale);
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
  ): Promise<StageRace> {
    const run = await StageRun.create(stage, spec);
    return new StageRace(run, car, camera, hudRoot, log, text, locale, onFinish);
  }

  step(controls: Controls): void {
    const { run } = this;
    run.step(controls);
    this.#display.capture();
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
    this.#hud.update({
      race,
      car: shown,
      stuck,
      share: this.run.location().progress / stage.length,
      best: this.log.best,
      elapsedSeconds,
    });
    return shown.position;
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
    this.#sinceFinish = 0;
    this.#hud.clear();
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
    });
  }
}
