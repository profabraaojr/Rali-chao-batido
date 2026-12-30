/** Small drawings of the menus. They decorate: the words beside them say what each one is. */
const PATHS = {
  road: 'M9 3h2l-1 18H4zm4 0h2l5 18h-6zm-2 3h2v3h-2zm0 6h2v4h-2z',
  flag: 'M4 2h2v20H4zM7 3h13v10H7zm0 0v3h3V3zm6 0v3h3V3zm-3 3v3h3V6zm6 0v3h4V6zM7 9v4h3V9zm6 0v4h3V9z',
  garage: 'M2 9l10-6 10 6v12h-3v-9H5v9H2zm5 5h10v2H7zm0 3h10v4H7z',
  sliders:
    'M3 6h8v2H3zm12 0h6v2h-6zM12 4h2v6h-2zM3 11h3v2H3zm7 0h11v2H10zM7 9h2v6H7zm-4 7h11v2H3zm15 0h3v2h-3zm-3-2h2v6h-2z',
  person: 'M12 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM3 21c0-4.5 4-7 9-7s9 2.500 9 7z',
  cone: 'M11 3h2l5 16h-3l-1-4h-4l-1 4H6zm0 8h2l-1-4zM4 19h16v2H4z',
  play: 'M7 4l13 8-13 8z',
  again: 'M12 5a7 7 0 1 1-6.700 9h2.200A5 5 0 1 0 12 7H9l3 3-1.400 1.400L5 6l5.600-5.400L12 2 9 5z',
  keys: 'M2 6h20v12H2zm3 3v2h2V9zm4 0v2h2V9zm4 0v2h2V9zm4 0v2h2V9zM7 14v2h10v-2z',
  exit: 'M4 3h10v4h-2V5H6v14h6v-2h2v4H4zm12 5l5 4-5 4v-3H9v-2h7z',
  clock:
    'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm-1 3h2v5l3 2-1 1.700-4-2.700z',
  cup: 'M6 3h12v2h3v3a5 5 0 0 1-4 4.900A6 6 0 0 1 13 16v3h4v2H7v-2h4v-3a6 6 0 0 1-4-3.100A5 5 0 0 1 3 8V5h3zM5 7v1a3 3 0 0 0 1 2.200V7zm13 0v3.200A3 3 0 0 0 19 8V7z',
  speaker:
    'M3 9h4l6-5v16l-6-5H3zm12.500-1.500a6 6 0 0 1 0 9l-1.400-1.400a4 4 0 0 0 0-6.200zm2.800-2.800a10 10 0 0 1 0 14.600l-1.400-1.400a8 8 0 0 0 0-11.800z',
  next: 'M4 5l7 7-7 7-2-2 5-5-5-5zm9 0l7 7-7 7-2-2 5-5-5-5z',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
