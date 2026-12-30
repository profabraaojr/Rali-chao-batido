import type { VehicleSpec } from '../vehicle/spec';
import type { Assists } from '../vehicle/vehicle';
import { element } from './dom';
import type { Text } from './text';

type NumberLabel = Exclude<
  keyof Text['tuning'],
  'title' | keyof Assists | 'reset' | 'copy' | 'copied' | 'copyFailed'
>;

interface Setting {
  label: NumberLabel;
  min: number;
  max: number;
  step: number;
  unit: string;
  read: (spec: VehicleSpec) => number;
  write: (spec: VehicleSpec, value: number) => void;
}

/** Highest point of the torque curve, used as the measure of engine strength. */
const peakTorque = (spec: VehicleSpec) => Math.max(...spec.engine.torqueCurve.map(([, t]) => t));

const drivenDifferential = ({ transmission }: VehicleSpec) =>
  transmission.frontShare > 0 ? transmission.frontDifferential : transmission.rearDifferential;

function settings(original: VehicleSpec): Setting[] {
  return [
    {
      label: 'grip',
      min: 0.5,
      max: 1.5,
      step: 0.01,
      unit: '',
      read: (s) => s.tire.grip,
      write: (s, v) => {
        s.tire.grip = v;
      },
    },
    {
      label: 'power',
      min: 50,
      max: 200,
      step: 5,
      unit: '%',
      read: (s) => (peakTorque(s) / peakTorque(original)) * 100,
      write: (s, v) => {
        s.engine.torqueCurve = original.engine.torqueCurve.map(([rpm, t]) => [rpm, (t * v) / 100]);
      },
    },
    {
      label: 'steerLock',
      min: 20,
      max: 50,
      step: 1,
      unit: '°',
      read: (s) => s.steering.lockDegrees,
      write: (s, v) => {
        s.steering.lockDegrees = v;
      },
    },
    {
      label: 'steerHighSpeed',
      min: 5,
      max: 30,
      step: 1,
      unit: '°',
      read: (s) => s.steering.highSpeedDegrees,
      write: (s, v) => {
        s.steering.highSpeedDegrees = v;
      },
    },
    {
      label: 'frontBar',
      min: 0,
      max: 40_000,
      step: 1000,
      unit: 'N/m',
      read: (s) => s.suspension.front.antiRollBar,
      write: (s, v) => {
        s.suspension.front.antiRollBar = v;
      },
    },
    {
      label: 'rearBar',
      min: 0,
      max: 40_000,
      step: 1000,
      unit: 'N/m',
      read: (s) => s.suspension.rear.antiRollBar,
      write: (s, v) => {
        s.suspension.rear.antiRollBar = v;
      },
    },
    {
      label: 'brakeTorque',
      min: 1000,
      max: 6000,
      step: 100,
      unit: 'N·m',
      read: (s) => s.brakes.torque,
      write: (s, v) => {
        s.brakes.torque = v;
      },
    },
    {
      label: 'frontShare',
      min: 30,
      max: 90,
      step: 1,
      unit: '%',
      read: (s) => s.brakes.frontShare * 100,
      write: (s, v) => {
        s.brakes.frontShare = v / 100;
      },
    },
    {
      label: 'handbrake',
      min: 0,
      max: 4000,
      step: 100,
      unit: 'N·m',
      read: (s) => s.brakes.handbrakeTorque,
      write: (s, v) => {
        s.brakes.handbrakeTorque = v;
      },
    },
    {
      label: 'diffLock',
      min: 0,
      max: 100,
      step: 5,
      unit: '%',
      read: (s) => drivenDifferential(s).lock * 100,
      write: (s, v) => {
        s.transmission.frontDifferential.lock = v / 100;
        s.transmission.rearDifferential.lock = v / 100;
      },
    },
  ];
}

/** Changes the car while it runs, to calibrate the handling. */
export function createTuningPanel(
  root: HTMLElement,
  text: Text,
  locale: string,
  spec: VehicleSpec,
  assists: Assists,
): void {
  const words = text.tuning;
  const original = structuredClone(spec);
  const originalAssists = { ...assists };
  const refreshers: (() => void)[] = [];

  root.append(element('h2', words.title));
  for (const name of ['automatic', 'antiLock', 'tractionControl', 'stability'] as const) {
    const box = element('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      assists[name] = box.checked;
      box.blur();
    });
    refreshers.push(() => {
      box.checked = assists[name];
    });
    const label = element('label', '', box, element('span', words[name]));
    label.className = 'switch';
    root.append(label);
  }

  for (const { label: name, min, max, step, unit, read, write } of settings(original)) {
    const slider = element('input');
    slider.type = 'range';
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(step);
    const value = element('b');
    const show = () => {
      value.textContent = `${Number(slider.value).toLocaleString(locale)} ${unit}`.trim();
    };
    slider.addEventListener('input', () => {
      write(spec, Number(slider.value));
      show();
    });
    // Gives the arrow keys back to the car.
    slider.addEventListener('pointerup', () => slider.blur());
    refreshers.push(() => {
      slider.value = String(read(spec));
      show();
    });
    const label = element('label', '', element('span', words[name]), value, slider);
    label.className = 'slider';
    root.append(label);
  }

  const reset = element('button', words.reset);
  reset.type = 'button';
  reset.addEventListener('click', () => {
    Object.assign(spec, structuredClone(original));
    Object.assign(assists, originalAssists);
    for (const refresh of refreshers) refresh();
    reset.blur();
  });
  const copy = element('button', words.copy);
  copy.type = 'button';
  const result = element('span');
  result.setAttribute('role', 'log');
  copy.addEventListener('click', async () => {
    copy.blur();
    try {
      await navigator.clipboard.writeText(JSON.stringify({ assists, spec }, null, 2));
      result.textContent = words.copied;
    } catch {
      result.textContent = words.copyFailed;
    }
  });
  const buttons = element('div', '', reset, copy, result);
  buttons.className = 'buttons';
  root.append(buttons);
  for (const refresh of refreshers) refresh();
}
