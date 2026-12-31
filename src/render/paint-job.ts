import * as THREE from 'three';
import { type ExtraId, type PaintArea, type PaintJob, SWATCHES } from '../game/paint';

/** What the model of a car lets be painted, and where. */
export interface PaintZones {
  areas: readonly PaintArea[];
  /** Other words for areas that are something else in this car. */
  names?: Partial<Record<PaintArea, 'chassis' | 'shocks'>>;
  /** Optional parts that the model has. */
  extras?: readonly ExtraId[];
  /** The body has one colour only, without a decoration to take off. */
  oneColour?: boolean;
  /** Factory colour of the body in the texture, which the body colour replaces. */
  base: string;
  /** Lowest and highest height of the stripe along the sides, when the car takes stripes. */
  sideStripe?: readonly [number, number];
  /** The roof is what faces up above this height. */
  roofAbove: number;
  /** The bonnet, when the model does not have it apart: from and to along the car. */
  hood?: { from: number; to: number; above: number; halfWidth: number };
  /** Plate and badges in the texture, as [left, top, width, height] in pixels of 2048. */
  labels: readonly (readonly [number, number, number, number])[];
}

/** Colour of each kind of part in the texture of the small parts, by its place in it. */
const SWATCH = { black: 0, plastic: 1, rims: 4, calipers: 5, seats: 7 };
const TEXTURE = 2048;

/** Paints the image of one car. Materials shared with other cars are copied first. */
export function applyPaint(root: THREE.Object3D, zones: PaintZones, job: PaintJob): void {
  const copies = new Map<string, THREE.Material>();
  const made = (key: string, create: () => THREE.Material) => {
    const material = copies.get(key) ?? create();
    copies.set(key, material);
    return material;
  };
  const { colors, finish, plain, stripes } = job;
  const painted =
    Object.keys(colors).length > 0 ||
    finish !== undefined ||
    plain === true ||
    stripes !== undefined;
  if (!painted) return;

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.MeshPhysicalMaterial;
    const part = partOf(object);
    const key = `${material.uuid}:${part}`;
    if (material.name === 'paint') {
      object.material = made(key, () => paintMaterial(material, zones, job, part));
    } else if (part === 'spoiler' && colors.spoiler && material.name === 'carbon') {
      object.material = made(key, () => {
        const copy = material.clone();
        copy.map = null;
        copy.color.set(colors.spoiler ?? '');
        setFinish(copy, finish);
        return copy;
      });
    } else if (material.name === 'trim' && material.map) {
      const swatches: [number, string | undefined][] = [
        [SWATCH.rims, colors.rims],
        [SWATCH.calipers, colors.calipers],
        [SWATCH.seats, colors.seats],
        ...(part === 'mirrors'
          ? [
              [SWATCH.black, colors.mirrors],
              [SWATCH.plastic, colors.mirrors],
            ]
          : []),
      ] as [number, string | undefined][];
      if (swatches.every(([, color]) => !color)) return;
      object.material = made(key, () => {
        const copy = material.clone();
        copy.map = recoloured(material.map as THREE.Texture, swatches);
        return copy;
      });
    }
  });
}

/** Parts that the model has apart are told by the name of their node. */
function partOf(object: THREE.Object3D): PaintArea | 'other' {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) {
    if (node.name.startsWith('Hood')) return 'hood';
    if (node.name.includes('Bumper')) return 'bumpers';
    if (node.name.startsWith('Mirrors')) return 'mirrors';
    if (node.name.startsWith('Spoiler')) return 'spoiler';
  }
  return 'other';
}

function setFinish(material: THREE.MeshPhysicalMaterial, finish: PaintJob['finish']): void {
  if (!finish) return;
  const look = {
    gloss: { metalness: 0, roughness: 0.28, clearcoat: 1, iridescence: 0 },
    metallic: { metalness: 0.7, roughness: 0.32, clearcoat: 1, iridescence: 0 },
    matte: { metalness: 0, roughness: 0.85, clearcoat: 0, iridescence: 0 },
    pearl: { metalness: 0.35, roughness: 0.3, clearcoat: 1, iridescence: 0.8 },
  }[finish];
  Object.assign(material, look);
  material.iridescenceIOR = 1.7;
}

function paintMaterial(
  original: THREE.MeshPhysicalMaterial,
  zones: PaintZones,
  { colors, finish, plain, stripes }: PaintJob,
  part: PaintArea | 'other',
): THREE.MeshPhysicalMaterial {
  const material = original.clone();
  setFinish(material, finish);
  // A part that the model has apart takes its own colour whole.
  const whole = part === 'hood' || part === 'bumpers' ? colors[part] : undefined;
  const color = (hex: string | undefined) => new THREE.Color(hex ?? '#000000');
  const hood = zones.hood;
  const uniforms = {
    base: { value: color(zones.base) },
    body: { value: color(colors.body ?? zones.base) },
    repaint: { value: colors.body ? 1 : 0 },
    plain: { value: plain ? 1 : 0 },
    whole: { value: color(whole) },
    hasWhole: { value: whole ? 1 : 0 },
    hoodColor: { value: color(colors.hood) },
    // From, to, lowest height and half width; an empty span when there is nothing to do here.
    hoodPlace: {
      value: new THREE.Vector4(
        ...(hood && colors.hood ? [hood.from, hood.to, hood.above, hood.halfWidth] : [1, -1, 0, 0]),
      ),
    },
    stripeMode: {
      value: zones.sideStripe && stripes ? (stripes === 'centre' ? 1 : 2) : 0,
    },
    stripeColor: { value: color(colors.stripes ?? SWATCHES.black) },
    stripeSide: { value: new THREE.Vector2(...(zones.sideStripe ?? [0, 0])) },
    roofColor: { value: color(colors.roof) },
    roofAbove: { value: colors.roof ? zones.roofAbove : 100 },
    labels: {
      value: Array.from({ length: 4 }, (_, i) => {
        const [x, y, width, height] = zones.labels[i] ?? [0, 0, 0, 0];
        return new THREE.Vector4(x, y, x + width, y + height).divideScalar(TEXTURE);
      }),
    },
  };
  const before = original.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    // What the car already had, such as the earth that settles on it, stays on top of the paint.
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFacing;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSpot = position;\nvFacing = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${DECLARATIONS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${REPAINT}`);
  };
  material.customProgramCacheKey = () => `painted ${original.customProgramCacheKey()}`;
  return material;
}

const DECLARATIONS = `
varying vec3 vSpot;
varying vec3 vFacing;
uniform vec3 base;
uniform vec3 body;
uniform float repaint;
uniform float plain;
uniform vec3 whole;
uniform float hasWhole;
uniform vec3 hoodColor;
uniform vec4 hoodPlace;
uniform vec3 roofColor;
uniform float roofAbove;
uniform float stripeMode;
uniform vec3 stripeColor;
uniform vec2 stripeSide;
uniform vec4 labels[4];`;

/** After the colour of the texture is read. */
const REPAINT = `
{
  bool label = false;
  for (int i = 0; i < 4; i++) {
    label = label || (vMapUv.x > labels[i].x && vMapUv.x < labels[i].z &&
      vMapUv.y > labels[i].y && vMapUv.y < labels[i].w);
  }
  // Colours are told apart as the eye sees them, not in linear light.
  float away = distance(sqrt(diffuseColor.rgb), sqrt(base));
  float share = plain > 0.5 ? 1.0 : repaint * (1.0 - smoothstep(0.1, 0.24, away));
  if (!label) diffuseColor.rgb = mix(diffuseColor.rgb, body, share);
  if (hasWhole > 0.5) diffuseColor.rgb = whole;
  bool onHood = vSpot.z > hoodPlace.x && vSpot.z < hoodPlace.y && vSpot.y > hoodPlace.z &&
    abs(vSpot.x) < hoodPlace.w && vFacing.y > 0.45;
  if (onHood) diffuseColor.rgb = hoodColor;
  if (vSpot.y > roofAbove && vFacing.y > 0.6) diffuseColor.rgb = roofColor;
  bool onTop = stripeMode > 0.5 && stripeMode < 1.5 && vFacing.y > 0.45 &&
    abs(vSpot.x) > 0.09 && abs(vSpot.x) < 0.25;
  bool onSide = stripeMode > 1.5 && abs(vFacing.x) > 0.6 &&
    vSpot.y > stripeSide.x && vSpot.y < stripeSide.y;
  if (onTop || onSide) diffuseColor.rgb = stripeColor;
}`;

/** Copy of the texture of the small parts with other colours in some of its places. */
function recoloured(
  texture: THREE.Texture,
  swatches: readonly (readonly [number, string | undefined])[],
): THREE.CanvasTexture {
  const image = texture.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (context) {
    context.drawImage(image, 0, 0);
    // One texel for each colour, however many colours the car has.
    for (const [place, color] of swatches) {
      if (!color) continue;
      context.fillStyle = color;
      context.fillRect(place, 0, 1, image.height);
    }
  }
  const copy = new THREE.CanvasTexture(canvas);
  copy.colorSpace = THREE.SRGBColorSpace;
  copy.flipY = texture.flipY;
  copy.magFilter = copy.minFilter = THREE.NearestFilter;
  copy.generateMipmaps = false;
  return copy;
}
