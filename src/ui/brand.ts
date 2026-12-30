import logo from '../../content/brand/logo.webp?url';
import wordmark from '../../content/brand/wordmark.webp?url';
import { element } from './dom';

/** Name as written in the logo, which is the same in every language. */
const NAME = 'Rali Chão Batido';

/**
 * The official logo. `full` is the whole emblem, for the screens that have room for it; `mark` is
 * only its lettering, for the small places. The image keeps its proportions in both.
 */
export function brandImage(kind: 'full' | 'mark'): HTMLImageElement {
  const image = element('img');
  image.src = kind === 'full' ? logo : wordmark;
  image.alt = NAME;
  image.className = `brand brand-${kind}`;
  image.draggable = false;
  return image;
}
