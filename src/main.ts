import './ui/style.css';
import { FixedStepClock } from './core/fixed-step';
import { FrameRateMeter } from './core/frame-rate';
import { createPhysicsWorld, GROUND_HALF_SIZE } from './physics/world';
import { createView } from './render/view';
import { StatusPanel } from './ui/status-panel';
import { selectText } from './ui/text';

async function start(canvas: HTMLCanvasElement, panel: StatusPanel): Promise<void> {
  const world = await createPhysicsWorld();
  const view = createView(canvas, GROUND_HALF_SIZE);
  const clock = new FixedStepClock(() => world.step());
  const meter = new FrameRateMeter();
  let previous = performance.now();
  let slowed = false;

  function frame(): void {
    const now = performance.now();
    const elapsed = (now - previous) / 1000;
    previous = now;

    slowed = clock.advance(elapsed).slowed || slowed;
    view.render();

    const framesPerSecond = meter.sample(elapsed);
    if (framesPerSecond !== null) {
      panel.update({ framesPerSecond, simulatedSeconds: clock.simulatedSeconds, slowed });
      slowed = false;
    }
    requestAnimationFrame(frame);
  }

  panel.showReady();
  requestAnimationFrame(frame);
}

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const root = document.querySelector<HTMLElement>('#panel');
if (!canvas || !root) throw new Error('index.html is missing #scene or #panel');

const { locale, text } = selectText(navigator.language);
document.documentElement.lang = locale;
const panel = new StatusPanel(root, text, locale, __APP_VERSION__);

start(canvas, panel).catch((error: unknown) => {
  console.error(error);
  panel.showStartError();
});
