import type { DamageLevel } from '../game/damage';
import type { Attempt } from '../game/profile';
import type { Race } from '../game/race';
import type { VehicleState } from '../vehicle/vehicle';
import { brandImage } from './brand';
import { element } from './dom';
import { formatDifference, formatTime } from './format';
import type { Text } from './text';
import { TrackMap } from './track-map';

/** Time that a partial time or a penalty stays on the screen, in seconds. */
const NOTICE_SECONDS = 4;
const GO_SECONDS = 1;
const HOT_ENGINE = 105;
const TRIANGLE =
  '<svg viewBox="0 0 24 22" aria-hidden="true"><path class="sign" d="M12 1 23 21H1z"/><path class="mark" d="M11 8h2v7h-2zm0 9h2v2h-2z"/></svg>';

export interface HudFrame {
  race: Race;
  car: VehicleState;
  stuck: boolean;
  /** Part of the stage already covered, from 0 to 1. */
  share: number;
  /** Metres from the start line to the finish. */
  length: number;
  best: Attempt | undefined;
  elapsedSeconds: number;
  /** Place among the cars, when there are others. */
  place?: { position: number; cars: number; others: readonly { x: number; z: number }[] };
}

/** Lean display of a race: time, partial times, speed, gear and the map. */
export class RaceHud {
  readonly #time = element('div');
  readonly #notice = element('div');
  readonly #message = element('div');
  /** Small sign at the corner, so that the road stays in sight. */
  readonly #warning = element('div');
  readonly #warningText = element('span');
  readonly #speed = element('b');
  readonly #gear = element('b');
  readonly #rpm = element('div');
  readonly #frameRate = element('div');
  readonly #dial = element('div');
  readonly #map: TrackMap;
  readonly #place = element('div');
  readonly #damage = element('div');
  readonly #engine = element('div');
  #splits = 0;
  #penalties = 0;
  #noticeSeconds = 0;

  constructor(
    root: HTMLElement,
    private readonly text: Text,
    private readonly locale: string,
    road: readonly (readonly [number, number])[],
  ) {
    this.#map = new TrackMap(road, locale);
    this.#time.className = 'time';
    this.#time.dataset.testid = 'race-time';
    this.#notice.className = 'notice';
    this.#notice.setAttribute('role', 'status');
    this.#message.className = 'message';
    this.#message.dataset.testid = 'race-message';
    this.#warning.className = 'attention';
    this.#warning.dataset.testid = 'race-warning';
    this.#warning.setAttribute('role', 'alert');
    this.#warning.hidden = true;
    this.#warning.innerHTML = TRIANGLE;
    this.#warning.append(this.#warningText);
    this.#speed.dataset.testid = 'speed';
    this.#gear.dataset.testid = 'gear';
    this.#rpm.className = 'rpm';
    this.#frameRate.className = 'frame-rate';
    this.#frameRate.dataset.testid = 'frame-rate';
    this.#place.className = 'place';
    this.#place.dataset.testid = 'race-place';
    this.#damage.className = 'damage';
    this.#damage.dataset.testid = 'damage';
    this.#damage.hidden = true;
    const clock = element('div', '', this.#time, this.#place, this.#damage, this.#notice);
    clock.className = 'clock';
    this.#engine.className = 'engine-warning';
    this.#engine.setAttribute('role', 'alert');
    const gear = element('div', '', element('span', text.gear), this.#gear);
    gear.className = 'gear';
    this.#dial.className = 'dial';
    this.#dial.append(this.#rpm, this.#speed, element('span', text.speed), gear);
    const gauges = element('div', '', this.#engine, this.#dial);
    gauges.className = 'race-gauges';
    root.append(
      clock,
      this.#message,
      this.#warning,
      gauges,
      this.#map.root,
      this.#frameRate,
      brandImage('mark'),
    );
  }

  /** Says how much the car is damaged; nothing while it is whole. */
  damage(level: DamageLevel | null): void {
    this.#damage.hidden = level === null;
    this.#damage.textContent = level
      ? `${this.text.race.damage}: ${this.text.race.damages[level]}`
      : '';
  }

  /** Forgets the notices of the previous attempt. */
  clear(): void {
    this.#splits = 0;
    this.#penalties = 0;
    this.#noticeSeconds = 0;
    this.#notice.replaceChildren();
  }

  update({ race, car, stuck, share, length, best, elapsedSeconds, place }: HudFrame): void {
    setText(this.#place, place ? `${place.position}º / ${place.cars}` : '');
    setText(this.#time, formatTime(race.time, this.locale));
    setText(this.#speed, Math.abs(car.forwardSpeed * 3.6).toFixed(0));
    setText(this.#gear, car.gear < 0 ? 'R' : String(car.gear));
    this.#dial.style.setProperty('--share', Math.min(1, car.rpm / 7200).toFixed(2));
    setText(this.#rpm, `${Math.round(car.rpm / 100) * 100} rpm`);
    this.#map.update(car.position, share, length, place?.others);
    const hot = car.engineTemperature > HOT_ENGINE;
    setText(
      this.#engine,
      hot ? `${this.text.engineTemperature} ${car.engineTemperature.toFixed(0)} °C` : '',
    );
    setText(this.#message, this.#currentMessage(race));
    const warning = this.#currentWarning(race, stuck);
    this.#warning.hidden = warning === '';
    setText(this.#warningText, warning);

    this.#noticeSeconds -= elapsedSeconds;
    if (race.penalties.length > this.#penalties) {
      const penalty = race.penalties.at(-1);
      this.#penalties = race.penalties.length;
      if (penalty) {
        this.#show(
          `${this.text.race[penalty.kind]}: ${formatDifference(penalty.seconds, this.locale)} s`,
          'slower',
        );
      }
    } else if (race.splitTimes.length > this.#splits) {
      this.#splits = race.splitTimes.length;
      this.#showSplit(race.splitTimes.at(-1) ?? 0, best?.splitTimes[this.#splits - 1]);
    } else if (this.#noticeSeconds <= 0 && this.#notice.hasChildNodes()) {
      this.#notice.replaceChildren();
    }
  }

  updateStatus({ framesPerSecond, slowed }: { framesPerSecond: number; slowed: boolean }): void {
    const rate = `${framesPerSecond.toFixed(0)} FPS`;
    this.#frameRate.textContent = slowed ? `${rate}. ${this.text.slowed}` : rate;
  }

  /** What asks for attention while driving. */
  #currentWarning(race: Race, stuck: boolean): string {
    const words = this.text.race;
    if (race.phase !== 'running') return '';
    // With fingers there are no keys to name: the button appears on the screen.
    if (stuck) return document.body.dataset.touch === 'true' ? words.stuckTouch : words.stuck;
    return race.offRoad ? words.offRoad : '';
  }

  #currentMessage(race: Race): string {
    const words = this.text.race;
    if (race.phase === 'countdown') return String(Math.ceil(race.countdown));
    if (race.phase === 'finished') return words.finish;
    return race.time - race.penaltySeconds < GO_SECONDS ? words.go : '';
  }

  #showSplit(time: number, best: number | undefined): void {
    const name = `${this.text.race.split} ${this.#splits}: ${formatTime(time, this.locale)}`;
    if (best === undefined) this.#show(name);
    else {
      const difference = time - best;
      // The sign repeats the meaning of the colour.
      this.#show(
        `${name}  ${formatDifference(difference, this.locale)}`,
        difference > 0 ? 'slower' : 'faster',
      );
    }
  }

  #show(content: string, kind = ''): void {
    const line = element('span', content);
    line.className = kind;
    this.#notice.replaceChildren(line);
    this.#noticeSeconds = NOTICE_SECONDS;
  }
}

/** Avoids work for the browser when nothing changed. */
function setText(node: HTMLElement, content: string): void {
  if (node.textContent !== content) node.textContent = content;
}
