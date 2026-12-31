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
  front:
    'M5 11l2-5h10l2 5 2 2v6h-3v-2H6v2H3v-6zm3.300-3.500L7.200 11h9.600l-1.100-3.500zM5.500 13v2h3v-2zm10 0v2h3v-2z',
  rear: 'M5 11l2-5h10l2 5 2 2v6h-3v-2H6v2H3v-6zm3.300-3.500L7.200 11h9.600l-1.100-3.500zM5 13v1.500h5V13zm9 0v1.500h5V13z',
  left: 'M2 12l3-1 4-4h8l3 4 2 1v5h-2.100a2.500 2.500 0 0 0-4.800 0H9a2.500 2.500 0 0 0-4.800 0H2zm7.500-3.500L7.500 11H12V8.500zm4 0V11h4.200l-1.800-2.500zM6.600 15.500a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zm10.800 0a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z',
  right:
    'M22 12l-3-1-4-4H7l-3 4-2 1v5h2.100a2.500 2.500 0 0 1 4.800 0H15a2.500 2.500 0 0 1 4.800 0H22zm-7.500-3.500l2 2.500H12V8.500zm-4 0V11H6.300l1.800-2.500zm6.900 7a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400zm-10.800 0a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z',
  wheel:
    'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm-1 1h2v4.300l3.800-2.200 1 1.700L14 12l3.800 2.200-1 1.700-3.800-2.200V18h-2v-4.300l-3.800 2.200-1-1.700L10 12 6.200 9.800l1-1.700 3.800 2.200z',
  steering:
    'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.500A7.500 7.500 0 0 0 4.600 11h4.600l1.300-1h3l1.300 1h4.600A7.500 7.500 0 0 0 12 4.500zM4.800 13.500a7.500 7.500 0 0 0 5.700 5.900V15l-2-1.500zm14.400 0h-3.700l-2 1.500v4.400a7.500 7.500 0 0 0 5.700-5.900z',
  brush: 'M20 2l2 2-9 10-3-3zM9 12l3 3c0 4-3 7-10 6 3-2 2-4 3-6 .8-2 2.500-3 4-3z',
  sticker: 'M5 3h14v11l-7 7H5zm2 2v14h4v-6h6V5z',
  palette:
    'M12 2a10 10 0 0 0 0 20c2 0 2.500-1.500 1.500-2.700-.8-1-.2-2.300 1.300-2.300H18a4 4 0 0 0 4-4c0-6-4.500-11-10-11zM6.500 10a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zm3-4.500a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zm5 0a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z',
  none: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.500a7.500 7.500 0 0 0-5.900 12.100L16.600 6.100A7.500 7.500 0 0 0 12 4.500zm5.900 2.900L7.400 17.900A7.500 7.500 0 0 0 17.900 7.400z',
  stripeSide: 'M2 10h20l-3 5H2z',
  stripeTop: 'M7 3h3l-2 18H4zm8 0h3l1 18h-4z',
  spray: 'M8 9h7v13H8zm2-4h3v3h-3zm6-2h2v2h-2zm3 2h2v2h-2zm-3 3h2v2h-2zM6 5h3v2H6z',
  car: 'M2 12l3-1 4-4h8l3 4 2 1v5h-3a2.500 2.500 0 0 0-5 0h-4a2.500 2.500 0 0 0-5 0H2zm5.500 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm9 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  next: 'M4 5l7 7-7 7-2-2 5-5-5-5zm9 0l7 7-7 7-2-2 5-5-5-5z',
} as const;

export type IconName = keyof typeof PATHS;

const HOLLOW = new Set<IconName>([
  'front',
  'rear',
  'left',
  'right',
  'wheel',
  'steering',
  'sticker',
  'palette',
  'none',
]);

export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  // Holes in the drawings are inner outlines, whatever the way they were drawn.
  if (HOLLOW.has(name)) path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
