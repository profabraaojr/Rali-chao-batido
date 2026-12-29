import { expect, it } from 'vitest';
import en from '../../content/text/en.json';
import pt from '../../content/text/pt.json';
import { selectText } from '../../src/ui/text';

/** Flattens nested text into "path: text" pairs. */
const flatten = (value: unknown, path = ''): [string, unknown][] =>
  typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, child]) => flatten(child, `${path}.${key}`))
    : [[path, value]];

it('has the same keys in both languages, without empty text', () => {
  const keys = (text: unknown) => flatten(text).map(([path]) => path);
  expect(keys(en).sort()).toEqual(keys(pt).sort());
  for (const [, value] of [...flatten(pt), ...flatten(en)]) expect(value).toMatch(/\S/);
});

it('selects the language from the browser', () => {
  expect(selectText('pt-BR').text).toBe(pt);
  expect(selectText('PT').text).toBe(pt);
  expect(selectText('es-AR').text).toBe(en);
});
