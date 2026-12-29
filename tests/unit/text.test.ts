import { expect, it } from 'vitest';
import en from '../../content/text/en.json';
import pt from '../../content/text/pt.json';
import { selectText } from '../../src/ui/text';

it('has the same keys in both languages, without empty text', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort());
  for (const value of [...Object.values(pt), ...Object.values(en)]) expect(value).not.toBe('');
});

it('selects the language from the browser', () => {
  expect(selectText('pt-BR').text).toBe(pt);
  expect(selectText('PT').text).toBe(pt);
  expect(selectText('es-AR').text).toBe(en);
});
