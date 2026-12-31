import type { Object3D } from 'three';
import type { Soundscape } from '../audio/sound';
import type { Vec3 } from '../core/vec';
import type { Command } from '../input/driver-input';
import type { Atmosphere } from '../render/atmosphere';
import type { Settings } from '../storage/settings';
import type { Instruments } from '../ui/cluster';
import type { Controls } from '../vehicle/vehicle';

/** Something the player does with the car. The main loop runs one at a time. */
export interface Activity {
  readonly scenery: Object3D;
  /** Clear weather when it is missing. */
  readonly atmosphere?: Atmosphere;
  /** One simulation step. */
  /** True when the light of the activity changes while it runs. */
  readonly changes?: boolean;
  step(controls: Controls): void;
  /** Prepares an image between the last two steps. Returns the point that the player looks at. */
  frame(alpha: number, elapsedSeconds: number): Vec3;
  updateStatus(status: FrameStatus): void;
  command(command: Command): void;
  /** Readings of the car for the instrument panel. */
  instruments?(): Instruments | null;
  /** What can be heard now, with the accelerator of the last step. */
  sound?(throttle: number): Soundscape | null;
  /** Takes the preferences of the player, also while it runs. */
  apply?(settings: Settings): void;
  /** Shows or hides the panels that belong to this activity. */
  setVisible(visible: boolean): void;
  dispose(): void;
}

export interface FrameStatus {
  framesPerSecond: number;
  slowed: boolean;
  simulatedSeconds: number;
}
