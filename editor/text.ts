import en from '../content/text/editor.en.json';
import pt from '../content/text/editor.pt.json';

export type EditorText = typeof pt;

export const selectEditorText = (locale: string): EditorText => (locale === 'pt-BR' ? pt : en);
