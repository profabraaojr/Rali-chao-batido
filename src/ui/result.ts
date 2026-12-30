import type { Attempt } from '../game/profile';
import type { Penalty } from '../game/race';
import { type Outcome, sectorTimes } from '../game/stage-log';
import { element } from './dom';
import { formatDifference, formatTime } from './format';
import type { Text } from './text';

/** Table with the time of each sector, the penalties and the comparison with the best attempt. */
export function resultContent(
  text: Text,
  locale: string,
  attempt: Attempt,
  penalties: readonly Penalty[],
  outcome: Outcome,
  best: Attempt | undefined,
): Node[] {
  const words = text.race;
  const difference = (value: number, reference: number | undefined) => {
    if (reference === undefined) return element('td', '');
    const cell = element('td', formatDifference(value - reference, locale));
    cell.className = value > reference ? 'slower' : 'faster';
    return cell;
  };
  const row = (name: string, value: number, reference: number | undefined) =>
    element(
      'tr',
      '',
      element('th', name),
      element('td', formatTime(value, locale)),
      difference(value, reference),
    );

  const bestSectors = best && sectorTimes(best);
  const sectors = sectorTimes(attempt).map((time, i) =>
    row(`${words.sector} ${i + 1}`, time, bestSectors?.[i]),
  );
  const total = row(words.total, attempt.time, best?.time);
  total.className = 'total';
  const head = element(
    'tr',
    '',
    ...[words.sector, words.time, best ? words.difference : ''].map((name) => element('th', name)),
  );
  const table = element(
    'table',
    '',
    element('thead', '', head),
    element('tbody', '', ...sectors, total),
  );

  const notes: Node[] = penalties.map(({ kind, seconds }) =>
    element('p', `${words.penalty}, ${words[kind]}: ${formatDifference(seconds, locale)} s`),
  );
  if (outcome === 'first') notes.push(element('p', words.first));
  if (outcome === 'best') notes.push(element('p', words.best));
  if (outcome === 'penalised') notes.push(element('p', words.notClean));
  return [table, ...notes];
}
