import en from '../../content/text/en.json';
import pt from '../../content/text/pt.json';

export type Text = typeof pt;

/** Portuguese is the original language. English is used for every other browser language. */
export function selectText(language: string): { locale: string; text: Text } {
  return language.toLowerCase().startsWith('pt')
    ? { locale: 'pt-BR', text: pt }
    : { locale: 'en', text: en };
}
