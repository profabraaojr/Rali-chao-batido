import '../src/ui/style.css';
import './style.css';
import olaria from '../content/tracks/olaria.json';
import tiziu from '../content/vehicles/tiziu.json';
import { loadDraft, saveDraft } from '../src/app/draft';
import { StageRun } from '../src/game/stage-run';
import { Path } from '../src/track/path';
import { buildCourse, type Course, Stage } from '../src/track/stage';
import { type Direction, parseTrack, type Track } from '../src/track/track';
import { element } from '../src/ui/dom';
import { formatTime } from '../src/ui/format';
import { selectText } from '../src/ui/text';
import { parseVehicleSpec } from '../src/vehicle/spec';
import { checkCourse, type Finding } from './checks';
import { TrackDocument } from './document';
import { button, buttons, fill } from './fields';
import { insertPoint, newTrack } from './geometry';
import { type Tool, TrackMap } from './map';
import { DataPanel, removeSelected, section } from './panel';
import { driveStage } from './test-driver';
import { selectEditorText } from './text';

/** Time without changes before the terrain is built again, in milliseconds. */
const BUILD_DELAY = 250;

function find<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`editor/index.html is missing #${id}`);
  return node as T;
}

const { locale, text: gameText } = selectText(navigator.language);
const text = selectEditorText(locale);
document.documentElement.lang = locale;
document.title = `Chão Batido: ${text.title}`;

/** A draft from an older version of the format is not worth losing the editor for. */
function initialTrack(): Track {
  try {
    return loadDraft() ?? parseTrack(olaria);
  } catch (error) {
    console.warn(error);
    return parseTrack(olaria);
  }
}

const model = new TrackDocument(initialTrack());

// Road, terrain and checks, which follow the document.

let path = new Path(model.track.points);
let pathPoints = model.track.points;
let builtTrack: Readonly<Track> | null = null;
let course: Course | null = null;
let buildTimer = 0;

const checks = element('div');
checks.setAttribute('role', 'status');
const notice = element('p');
notice.className = 'problem';
notice.setAttribute('role', 'status');

const map = new TrackMap(
  find<HTMLCanvasElement>('map'),
  model,
  () => {
    if (pathPoints !== model.track.points) {
      pathPoints = model.track.points;
      path = new Path(pathPoints);
    }
    return path;
  },
  {
    start: gameText.race.start,
    finish: gameText.race.finish,
    split: gameText.race.split,
    turns: text.notes.short,
    jump: text.notes.jump,
  },
  add,
  showCursor,
);

/** Builds the terrain, checks the track and saves the draft. */
function build(): void {
  window.clearTimeout(buildTimer);
  if (builtTrack === model.track) return;
  builtTrack = model.track;
  try {
    const track = parseTrack(model.track);
    notice.textContent = saveDraft(track) ? '' : text.file.notSaved;
    const built = buildCourse(track);
    // Also confirms that the splits fit between the lines.
    for (const direction of ['forward', 'reverse'] as const) new Stage(built, direction);
    course = built;
    map.course = built;
    showChecks(built);
  } catch (error) {
    course = null;
    const reason = element('p', error instanceof Error ? error.message : String(error));
    reason.className = 'problem';
    checks.replaceChildren(element('p', text.checks.invalid), reason);
  }
  updateButtons();
}

function showChecks(built: Course): void {
  const words = text.checks;
  const { summary, findings } = checkCourse(built);
  const describe = (finding: Finding): string => {
    if ('direction' in finding) {
      return fill(words[finding.kind], { direction: words[finding.direction] });
    }
    const value = finding.kind === 'steep' ? finding.value * 100 : finding.value;
    return fill(words[finding.kind], { at: finding.at.toFixed(0), value: value.toFixed(0) });
  };
  const lines = findings.map((finding) => {
    const node = element('li', describe(finding));
    node.className = 'problem';
    return node;
  });
  checks.replaceChildren(
    element(
      'p',
      fill(words.summary, {
        length: (summary.length / 1000).toLocaleString(locale, { maximumFractionDigits: 2 }),
        radius: summary.minRadius.toFixed(0),
        slope: (summary.maxSlope * 100).toFixed(0),
      }),
    ),
    lines.length > 0 ? element('ul', '', ...lines) : element('p', words.ok),
  );
}

// Map.

function add(tool: 'point' | 'building', x: number, z: number): void {
  let index = 0;
  model.edit((track) => {
    if (tool === 'point') index = insertPoint(track, new Path(track.points), x, z);
    else {
      index = track.buildings.length;
      const place = { x: Math.round(x), z: Math.round(z) };
      track.buildings.push({ ...place, heading: 0, width: 9, length: 12, height: 3.6 });
    }
  });
  model.select({ kind: tool, index });
}

function showCursor(x: number, z: number): void {
  const { distance } = path.locate(x, z);
  const { runOff } = model.track;
  find('cursor').textContent = fill(text.cursor, {
    axis: distance.toFixed(0),
    forward: (distance - runOff).toFixed(0),
    reverse: (path.length - distance - runOff).toFixed(0),
  });
}

function nudge(dx: number, dz: number): void {
  model.edit((track) => {
    const { selection } = model;
    const list = selection?.kind === 'building' ? track.buildings : track.points;
    const item = selection && list[selection.index];
    if (item) {
      item.x += dx;
      item.z += dz;
    }
  });
}

// Files.

function replaceTrack(track: Track): void {
  if (!window.confirm(text.file.confirm)) return;
  model.select(null);
  model.edit((current) => Object.assign(current, track));
  build();
  map.fit();
}

async function openFile(file: File): Promise<void> {
  try {
    replaceTrack(parseTrack(JSON.parse(await file.text())));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    notice.textContent = `${text.file.unreadable} ${reason}`;
  }
}

function exportFile(): void {
  const { track } = model;
  const slug = track.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const link = element('a');
  link.download = `${slug || 'track'}.json`;
  link.href = URL.createObjectURL(
    new Blob([`${JSON.stringify(track, null, 2)}\n`], { type: 'application/json' }),
  );
  link.click();
  URL.revokeObjectURL(link.href);
}

// Tests.

const testResult = element('div');
testResult.setAttribute('role', 'status');

function drive(direction: Direction): void {
  build();
  if (course) window.open(`../?track=draft&direction=${direction}`, '_blank', 'noopener');
}

/** Lets the test driver complete both directions, as every track must allow. */
async function runTestDriver(): Promise<void> {
  build();
  const tested = course;
  if (!tested) return;
  autoButton.disabled = true;
  const results: string[] = [];
  const show = (last: string) =>
    testResult.replaceChildren(...[...results, last].map((line) => element('p', line)));
  try {
    for (const direction of ['forward', 'reverse'] as const) {
      const words = { direction: text.checks[direction] };
      const run = await StageRun.create(new Stage(tested, direction), parseVehicleSpec(tiziu));
      const result = await driveStage(run, (share) => {
        show(fill(text.test.running, { ...words, share: (share * 100).toFixed(0) }));
        return builtTrack === model.track && course === tested;
      });
      run.dispose();
      if (!result) {
        show(text.test.changed);
        return;
      }
      results.push(
        result.finished
          ? fill(text.test.finished, {
              ...words,
              time: formatTime(result.time, locale),
              penalties: result.penalties,
            })
          : fill(text.test.stuck, { ...words, at: result.progress.toFixed(0) }),
      );
    }
    testResult.replaceChildren(...results.map((line) => element('p', line)));
  } finally {
    updateButtons();
  }
}

// Page.

const picker = element('input');
picker.type = 'file';
picker.accept = '.json,application/json';
picker.hidden = true;
picker.addEventListener('change', () => {
  const file = picker.files?.[0];
  if (file) openFile(file);
  // Allows the same file to be opened again.
  picker.value = '';
});

const undoButton = button(text.file.undo, () => model.undo());
const redoButton = button(text.file.redo, () => model.redo());
const exportButton = button(text.file.save, exportFile);
const autoButton = button(text.test.auto, runTestDriver);
const driveButtons = [
  button(text.test.driveForward, () => drive('forward')),
  button(text.test.driveReverse, () => drive('reverse')),
];
const toolButtons = (['move', 'point', 'building'] as const).map((tool) => {
  const node = button(text.tools[tool], () => chooseTool(tool));
  return [tool, node] as const;
});

function chooseTool(tool: Tool): void {
  map.tool = tool;
  for (const [name, node] of toolButtons) node.setAttribute('aria-pressed', String(name === tool));
  find('map').style.cursor = tool === 'move' ? 'grab' : 'crosshair';
}

function updateButtons(): void {
  undoButton.disabled = !model.canUndo;
  redoButton.disabled = !model.canRedo;
  for (const node of [exportButton, autoButton, ...driveButtons]) node.disabled = !course;
}

const help = element('p', text.help);
help.className = 'hint';
const data = element('div');
find('map').setAttribute('aria-label', text.map);
find('map').setAttribute('role', 'application');
find('panel').append(
  element('h1', text.title),
  element('p', text.subtitle),
  buttons(
    button(text.file.new, () => replaceTrack(newTrack(text.file.newName))),
    button(text.file.olaria, () => replaceTrack(parseTrack(olaria))),
    button(text.file.open, () => picker.click()),
    exportButton,
  ),
  picker,
  notice,
  section(
    text.tools.title,
    buttons(...toolButtons.map(([, node]) => node)),
    buttons(
      undoButton,
      redoButton,
      button(text.file.fit, () => map.fit()),
    ),
    help,
  ),
  section(text.test.title, buttons(...driveButtons, autoButton), testResult),
  section(text.checks.title, checks),
  data,
);
new DataPanel(data, model, text, gameText.surfaces, () => {
  build();
  return course;
});

window.addEventListener('keydown', (event) => {
  const typing =
    event.target instanceof HTMLElement && event.target.matches('input, select, textarea');
  if (typing) return;
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ') {
    if (event.shiftKey) model.redo();
    else model.undo();
  } else if ((event.ctrlKey || event.metaKey) && event.code === 'KeyY') model.redo();
  else return;
  event.preventDefault();
});
find('map').addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || !model.selection) return;
  const step = event.shiftKey ? 10 : 1;
  // The map shows +Z up and +X to the left.
  const moves: Record<string, [number, number]> = {
    ArrowUp: [0, step],
    ArrowDown: [0, -step],
    ArrowLeft: [step, 0],
    ArrowRight: [-step, 0],
  };
  const move = moves[event.code];
  if (move) nudge(...move);
  else if (event.code === 'Delete' || event.code === 'Backspace') removeSelected(model);
  else return;
  event.preventDefault();
});

model.onChange(() => {
  updateButtons();
  window.clearTimeout(buildTimer);
  buildTimer = window.setTimeout(build, BUILD_DELAY);
});
// A change made just before closing the page must not be lost.
window.addEventListener('pagehide', build);
chooseTool('move');
build();
map.fit();
