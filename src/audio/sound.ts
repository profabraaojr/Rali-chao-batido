import { clamp } from '../core/vec';
import type { Volumes } from '../storage/settings';
import type { VehicleState } from '../vehicle/vehicle';
import { engineVoice, Impacts, roadVoice } from './mix';

/** What there is to hear while somebody drives. */
export interface Soundscape {
  car: VehicleState;
  /** Accelerator, from 0 to 1. */
  throttle: number;
  wet: boolean;
  evening: boolean;
  /** True in the frame where a thunder is heard. */
  thunder?: boolean;
  /** Seconds left of the countdown, or null when there is none. */
  countdown: number | null;
  finished: boolean;
  /** The nearest of the other cars. */
  rival?: { rpm: number; distance: number };
}

/** What the player did on a screen; each has its own sound. */
export type Click =
  'move' | 'select' | 'confirm' | 'back' | 'screen' | 'car' | 'garage' | 'apply' | 'start';

/** Seconds in which a value of the graph follows a change, so that nothing clicks. */
const GLIDE = 0.04;
/** Notes of the tune of the menus, in Hz, and the order in which they are picked. */
const SCALE = [220, 261.6, 293.7, 329.6, 392, 440, 523.3];
const TUNE = [0, 3, 5, 3, 1, 4, 6, 4, 2, 5, 4, 3, 0, 3, 2, 1];
const BEAT = 0.3;

interface Noise {
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface Motor {
  tones: OscillatorNode[];
  filter: BiquadFilterNode;
  gain: GainNode;
}

/**
 * Every sound of the game, made by the browser: there is no recording to download or to license.
 * The graph is only built after a touch or a key, as the browsers ask.
 */
export class GameSound {
  #context: AudioContext | null = null;
  #buses!: Record<keyof Volumes, GainNode>;
  #meter!: AnalyserNode;
  #motor!: Motor;
  #other!: Motor;
  #whistle!: { tone: OscillatorNode; gain: GainNode };
  #noises!: Record<'roll' | 'skid' | 'squeal' | 'wind' | 'brake' | 'rain', Noise>;
  #noise!: AudioBuffer;
  #volumes: Volumes;
  readonly #impacts = new Impacts();
  #boost = 0;
  #throttle = 0;
  #gear = 0;
  #count = 0;
  #finished = false;
  #nextChirp = 0;
  #nextNote = 0;
  #note = 0;

  constructor(volumes: Volumes) {
    this.#volumes = volumes;
  }

  /** Call on a touch, a click or a key. The first call builds the graph. */
  unlock(): void {
    if (!this.#context) this.#build();
    if (this.#context?.state === 'suspended') void this.#context.resume();
  }

  /** Stops everything while the page is hidden. */
  sleep(hidden: boolean): void {
    if (hidden) void this.#context?.suspend();
    else void this.#context?.resume();
  }

  setVolumes(volumes: Volumes): void {
    this.#volumes = volumes;
    if (!this.#context) return;
    for (const name of Object.keys(this.#buses) as (keyof Volumes)[]) {
      this.#glide(this.#buses[name].gain, (volumes[name] / 100) ** 2);
    }
  }

  /** Loudness of what is being played, from 0 to 1. For the tests. */
  level(): number {
    if (!this.#context) return 0;
    const data = new Float32Array(this.#meter.fftSize);
    this.#meter.getFloatTimeDomainData(data);
    return Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
  }

  /** Call once per frame. `scape` is null when nobody drives. */
  update(scape: Soundscape | null, menuOpen: boolean): void {
    const context = this.#context;
    if (!context || context.state !== 'running') return;
    if (menuOpen && !scape) this.#play();
    if (!scape || menuOpen) {
      this.#hush();
      return;
    }
    this.#drive(context.currentTime, scape);
  }

  /** Call from a touch or a key: the first one also wakes the sound, and is heard. */
  click(kind: Click): void {
    this.unlock();
    const context = this.#context;
    if (!context) return;
    if (context.state === 'running') this.#sound(kind);
    else
      context.resume().then(
        () => this.#sound(kind),
        () => {},
      );
  }

  /** A sound that nothing asked for with a touch: silent while the sound sleeps. */
  cue(kind: Click): void {
    if (this.#context?.state === 'running') this.#sound(kind);
  }

  #sound(kind: Click): void {
    const tone = (
      from: number,
      seconds: number,
      level: number,
      to = from,
      delay = 0,
      type: OscillatorType = 'triangle',
    ) => this.#beep('interface', from, seconds, level, to, delay, type);
    const air = (frequency: number, seconds: number, level: number) =>
      this.#burst('interface', frequency, seconds, level);
    if (kind === 'move') tone(880, 0.035, 0.22);
    else if (kind === 'select') {
      tone(1250, 0.05, 0.4, 900);
      air(5000, 0.02, 0.2);
    } else if (kind === 'confirm') {
      tone(660, 0.09, 0.5, 990);
      tone(1320, 0.07, 0.25, 1320, 0.05);
    } else if (kind === 'back') tone(520, 0.12, 0.45, 260);
    else if (kind === 'screen') air(1400, 0.16, 0.22);
    else if (kind === 'car') {
      // A wrench and a short turn of the engine.
      air(3200, 0.06, 0.45);
      tone(110, 0.35, 0.4, 230, 0.05, 'sawtooth');
    } else if (kind === 'garage') {
      // A rolling door.
      air(600, 0.45, 0.5);
      for (let i = 0; i < 5; i += 1) tone(180 - i * 8, 0.05, 0.3, 120, i * 0.07, 'square');
    } else if (kind === 'apply') {
      // Spray and a chime.
      air(6500, 0.3, 0.3);
      [784, 988, 1319].forEach((note, i) => {
        tone(note, 0.22, 0.35, note, 0.08 + i * 0.08);
      });
    } else {
      tone(90, 0.6, 0.45, 260, 0, 'sawtooth');
      [523, 784, 1046].forEach((note, i) => {
        tone(note, 0.3, 0.4, note, 0.1 + i * 0.09);
      });
    }
  }

  #drive(now: number, scape: Soundscape): void {
    const { car, throttle } = scape;
    const engine = engineVoice(car.rpm, throttle, car.boost);
    this.#run(this.#motor, engine.frequency, engine.brightness, engine.level);
    this.#glide(this.#whistle.tone.frequency, engine.whistleFrequency);
    this.#glide(this.#whistle.gain.gain, engine.whistle);
    // The pedal lifted with the turbo full: the air escapes.
    if (this.#boost > 0.5 && this.#throttle > 0.6 && throttle < 0.2) {
      this.#burst('effects', 2600, 0.22, 0.25 * this.#boost);
    }
    // A change of gear is a short gap and a knock.
    if (car.gear !== this.#gear && this.#gear !== 0) this.#burst('engine', 220, 0.09, 0.5);
    this.#boost = car.boost;
    this.#throttle = throttle;
    this.#gear = car.gear;

    const road = roadVoice(car);
    this.#glide(this.#noises.roll.filter.frequency, road.rollFrequency);
    this.#glide(this.#noises.roll.gain.gain, road.roll);
    this.#glide(this.#noises.skid.gain.gain, road.skid);
    this.#glide(this.#noises.squeal.gain.gain, road.squeal);
    this.#glide(this.#noises.brake.gain.gain, road.brake);
    this.#glide(this.#noises.wind.gain.gain, 0.04 + road.wind);
    this.#glide(this.#noises.rain.gain.gain, scape.wet ? 0.22 : 0);

    const blow = this.#impacts.update(car);
    if (blow > 0.05) this.#burst('effects', 140 + 500 * blow, 0.25, 0.4 + blow);

    const rival = scape.rival;
    const near = rival ? clamp(1 - rival.distance / 45, 0, 1) ** 2 : 0;
    if (rival) {
      const other = engineVoice(rival.rpm, 0.6, 0);
      this.#run(
        this.#other,
        other.frequency * 1.03,
        other.brightness * 0.6,
        other.level * near * 0.7,
      );
    } else this.#glide(this.#other.gain.gain, 0);

    if (scape.thunder) this.#burst('ambient', 180, 2.4, 0.9);
    this.#announce(scape);
    this.#nature(now, scape);
  }

  /** Beeps of the start and of the arrival. */
  #announce({ countdown, finished }: Soundscape): void {
    const count = countdown === null ? 0 : Math.ceil(countdown);
    if (count !== this.#count) {
      if (count > 0 && count <= 3) this.#beep('interface', 520, 0.18, 0.4);
      else if (count === 0 && this.#count > 0) this.#beep('interface', 1040, 0.5, 0.4);
      this.#count = count;
    }
    if (finished && !this.#finished) {
      [523, 659, 784, 1046].forEach((note, i) => {
        this.#beep('interface', note, 0.35, 0.3, note, i * 0.14);
      });
    }
    this.#finished = finished;
  }

  /** Birds of the open field by day, crickets at dusk; none of them in the rain. */
  #nature(now: number, { wet, evening }: Soundscape): void {
    if (wet || now < this.#nextChirp) return;
    this.#nextChirp = now + (evening ? 0.5 : 1.5) + Math.random() * (evening ? 0.6 : 3.5);
    const note = evening ? 4200 : 1800 + Math.random() * 1600;
    const calls = evening ? 3 : 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < calls; i += 1) {
      const end = evening ? note : note * (1.2 + Math.random() * 0.4);
      this.#beep('ambient', note, evening ? 0.04 : 0.11, 0.12, end, i * (evening ? 0.07 : 0.16));
    }
  }

  /** A plucked tune for the menus, written for the game. */
  #play(): void {
    const context = this.#context;
    if (!context) return;
    const now = context.currentTime;
    if (this.#nextNote < now - BEAT) this.#nextNote = now;
    while (this.#nextNote < now + 0.25) {
      const step = this.#note % TUNE.length;
      const note = SCALE[TUNE[step] ?? 0] ?? 220;
      this.#pluck(note, this.#nextNote - now, 0.22);
      if (step % 4 === 0) this.#pluck(note / 2, this.#nextNote - now, 0.3);
      this.#note += 1;
      this.#nextNote += BEAT;
    }
  }

  #hush(): void {
    this.#impacts.clear();
    this.#gear = 0;
    this.#count = 0;
    for (const { gain } of [
      this.#motor,
      this.#other,
      this.#whistle,
      ...Object.values(this.#noises),
    ]) {
      this.#glide(gain.gain, 0);
    }
  }

  #build(): void {
    const context = new AudioContext();
    this.#context = context;
    this.#meter = context.createAnalyser();
    this.#meter.fftSize = 2048;
    const master = context.createDynamicsCompressor();
    master.connect(this.#meter);
    this.#meter.connect(context.destination);
    const bus = () => {
      const gain = context.createGain();
      gain.connect(master);
      return gain;
    };
    this.#buses = {
      engine: bus(),
      effects: bus(),
      ambient: bus(),
      music: bus(),
      interface: bus(),
    };
    this.setVolumes(this.#volumes);

    // Two seconds of noise, repeated, serve every rough sound.
    this.#noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.#noise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

    this.#motor = this.#engine();
    this.#other = this.#engine();
    const tone = context.createOscillator();
    const gain = this.#silent(this.#buses.engine);
    tone.connect(gain);
    tone.start();
    this.#whistle = { tone, gain };

    const noise = (bus: keyof Volumes, type: BiquadFilterType, frequency: number, q: number) => {
      const source = context.createBufferSource();
      source.buffer = this.#noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = this.#silent(this.#buses[bus]);
      source.connect(filter).connect(gain);
      source.start(0, Math.random());
      return { filter, gain };
    };
    this.#noises = {
      roll: noise('effects', 'bandpass', 700, 0.8),
      skid: noise('effects', 'bandpass', 950, 2.5),
      squeal: noise('effects', 'bandpass', 1700, 18),
      brake: noise('effects', 'bandpass', 3100, 30),
      wind: noise('ambient', 'lowpass', 420, 0.5),
      rain: noise('ambient', 'highpass', 2400, 0.4),
    };
  }

  /** Three tones an octave apart behind a filter. */
  #engine(): Motor {
    const context = this.#context as AudioContext;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.2;
    const gain = this.#silent(this.#buses.engine);
    filter.connect(gain);
    const tones = (
      [
        ['sawtooth', 0.55],
        ['square', 0.3],
        ['triangle', 0.25],
      ] as const
    ).map(([type, share]) => {
      const tone = context.createOscillator();
      tone.type = type;
      const level = context.createGain();
      level.gain.value = share;
      tone.connect(level).connect(filter);
      tone.start();
      return tone;
    });
    return { tones, filter, gain };
  }

  #run({ tones, filter, gain }: Motor, frequency: number, brightness: number, level: number): void {
    const [main, half, double] = tones;
    if (main) this.#glide(main.frequency, frequency);
    if (half) this.#glide(half.frequency, frequency / 2);
    if (double) this.#glide(double.frequency, frequency * 2.01);
    this.#glide(filter.frequency, brightness);
    this.#glide(gain.gain, level * 0.5);
  }

  #silent(target: AudioNode): GainNode {
    const gain = (this.#context as AudioContext).createGain();
    gain.gain.value = 0;
    gain.connect(target);
    return gain;
  }

  #glide(param: AudioParam, value: number): void {
    param.setTargetAtTime(value, (this.#context as AudioContext).currentTime, GLIDE);
  }

  /** A tone that starts and dies, going from one pitch to another. */
  #beep(
    bus: keyof Volumes,
    from: number,
    seconds: number,
    level: number,
    to = from,
    delay = 0,
    type: OscillatorType = 'sine',
  ): void {
    const context = this.#context;
    if (!context || context.state !== 'running') return;
    const start = context.currentTime + delay;
    const tone = context.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.linearRampToValueAtTime(to, start + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    tone.connect(gain).connect(this.#buses[bus]);
    tone.start(start);
    tone.stop(start + seconds + 0.02);
  }

  #pluck(frequency: number, delay: number, level: number): void {
    this.#beep('music', frequency, 0.7, level, frequency, delay, 'triangle');
  }

  /** A short piece of noise: blows, gear changes and the air of the turbo. */
  #burst(bus: keyof Volumes, frequency: number, seconds: number, level: number): void {
    const context = this.#context;
    if (!context || context.state !== 'running') return;
    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.#noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(gain).connect(this.#buses[bus]);
    source.start(start, Math.random());
    source.stop(start + seconds);
  }
}
