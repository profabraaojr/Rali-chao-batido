import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../core/random';
import { buildCover, type CoverPlan, type Plant } from '../track/scenery';
import type { Course } from '../track/stage';
import type { VegetationKind } from '../track/track';

/**
 * A few models of few polygons, repeated with other sizes, turns, leans and shades. Each model is
 * a single piece and all of them share one material, so a group of copies is one draw call.
 */

type Point = readonly [x: number, y: number, z: number];

const BARK = 0x5b4331;
const PALE_BARK = 0x8a7a64;

/** Paints a piece, darker below, where less light arrives. */
function paint(geometry: THREE.BufferGeometry, color: number, shade = 0.55): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox ?? new THREE.Box3();
  const position = geometry.getAttribute('position');
  const base = new THREE.Color(color);
  const colors: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    const height = (position.getY(i) - min.y) / Math.max(max.y - min.y, 0.01);
    const light = shade + (1 - shade) * height;
    colors.push(base.r * light, base.g * light, base.b * light);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

/** Trunk or branch between two points, without the ends that nobody sees. */
function limb(from: Point, to: Point, thick: number, thin: number, color = BARK) {
  const start = new THREE.Vector3(...from);
  const along = new THREE.Vector3(...to).sub(start);
  const geometry = new THREE.CylinderGeometry(thin, thick, along.length(), 5, 1, true)
    .toNonIndexed()
    .translate(0, along.length() / 2, 0);
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    along.normalize(),
  );
  return paint(geometry.applyQuaternion(turn).translate(...from), color, 0.8);
}

/** Mass of leaves. `detail` 1 is rounder and has four times the triangles. */
function leaves(center: Point, size: Point, color: number, detail = 0) {
  const geometry = new THREE.IcosahedronGeometry(1, detail)
    .rotateY(center[0] * 5 + center[2])
    .scale(...size)
    .translate(...center);
  geometry.computeVertexNormals();
  return paint(geometry, color);
}

/**
 * Narrow leaves that leave the ground, or the top of a trunk, and bend. Each one has two sides
 * with the normal upwards, so that it is lit like the ground around it.
 */
function blades(
  count: number,
  {
    height,
    reach,
    width,
    drop = 0,
    from = 0,
  }: Record<'height' | 'reach' | 'width', number> & {
    drop?: number;
    from?: number;
  },
  color: number,
  seed: number,
) {
  const random = createRandom(seed);
  const positions: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + random() * 0.7) / count) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const long = 0.7 + random() * 0.5;
    const point = (out: number, up: number, side: number): Point => [
      cos * out - sin * side,
      from + up,
      sin * out + cos * side,
    ];
    const left = point(reach * 0.5 * long, height * long, width / 2);
    const right = point(reach * 0.5 * long, height * long, -width / 2);
    const base = point(0.05, 0, 0);
    const tip = point(reach * long, (height - drop) * long, 0);
    for (const [a, b, c] of [
      [base, left, right],
      [left, tip, right],
    ] as const) {
      positions.push(...a, ...b, ...c, ...a, ...c, ...b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const up = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
  return paint(geometry, color, 0.5);
}

/** The lowest metres of each trunk are straight, because that is where the car can hit them. */
const MODELS = {
  round: () => [
    limb([0, -0.4, 0], [0, 3, 0], 0.25, 0.17),
    leaves([0, 4.1, 0], [2, 1.45, 2], 0x4c6430, 1),
    leaves([1.3, 3.5, 0.5], [1.1, 0.8, 1.1], 0x435a2b),
  ],
  twisted: () => [
    limb([0, -0.4, 0], [0.05, 1.6, 0], 0.24, 0.19, PALE_BARK),
    limb([0.05, 1.5, 0], [-0.9, 2.9, 0.3], 0.17, 0.09, PALE_BARK),
    limb([0.05, 1.5, 0], [1, 2.6, -0.5], 0.15, 0.08, PALE_BARK),
    leaves([-1.1, 3.3, 0.4], [1.5, 0.65, 1.3], 0x66743a),
    leaves([1.3, 3, -0.6], [1.3, 0.55, 1.2], 0x5c6b34),
    leaves([0.1, 3.9, -0.1], [1.2, 0.55, 1.3], 0x6f7c40),
  ],
  tall: () => [
    limb([0, -0.4, 0], [0, 4.6, 0], 0.23, 0.13, PALE_BARK),
    leaves([0, 6, 0], [1.5, 2.1, 1.5], 0x3f5a2c, 1),
  ],
  palm: () => [
    limb([0, -0.4, 0], [0, 6.2, 0], 0.22, 0.17, PALE_BARK),
    blades(11, { height: 0.9, reach: 2.7, width: 0.75, drop: 1.7, from: 6.1 }, 0x5a7434, 3),
  ],
  // Ipês lose their leaves to flower: the whole crown has one colour.
  ipeYellow: () => [
    limb([0, -0.4, 0], [0, 2.8, 0], 0.24, 0.16),
    limb([0, 2.6, 0], [-0.9, 4, 0.2], 0.12, 0.05),
    limb([0, 2.6, 0], [0.9, 4.1, -0.3], 0.12, 0.05),
    leaves([0, 4.6, 0], [2.2, 1.3, 2.1], 0xf2c200, 1),
    leaves([1.4, 4.2, -0.4], [1.2, 0.8, 1.1], 0xffd21f),
  ],
  ipePurple: () => [
    limb([0, -0.4, 0], [0, 3.2, 0], 0.24, 0.15),
    leaves([0, 4.6, 0], [1.9, 1.5, 1.9], 0x9a4f9e, 1),
    leaves([1.1, 3.9, 0.6], [1, 0.8, 1], 0x86408c),
    leaves([-1, 4.2, -0.5], [1, 0.8, 1], 0xb366ae),
  ],
  // The buriti grows in wet ground: a straight trunk and leaves like open fans.
  buriti: () => [
    limb([0, -0.4, 0], [0, 7.4, 0], 0.26, 0.22),
    blades(14, { height: 1.6, reach: 2.2, width: 1.1, drop: 1.4, from: 7.3 }, 0x6d8a2e, 17),
    blades(8, { height: 0.2, reach: 1.6, width: 0.6, drop: 1.8, from: 7 }, 0x9a8340, 19),
  ],
  rock: () => [
    leaves([0, 0.45, 0], [1.3, 0.85, 1.1], 0x8a5a48),
    leaves([0.8, 0.25, 0.5], [0.7, 0.5, 0.8], 0x6f4a40),
  ],
  bush: () => [
    leaves([0, 0.35, 0], [0.7, 0.5, 0.65], 0x94a048),
    leaves([0.5, 0.25, 0.3], [0.45, 0.38, 0.45], 0x869340),
    blades(7, { height: 0.75, reach: 0.9, width: 0.16, drop: 0.1 }, 0x9aa64e, 9),
  ],
  grass: () => [blades(9, { height: 0.6, reach: 0.55, width: 0.09, drop: 0.1 }, 0xc9b76a, 5)],
  fern: () => [blades(9, { height: 0.45, reach: 0.85, width: 0.2, drop: 0.25 }, 0x6b8439, 8)],
  cane: () => [
    blades(9, { height: 2.6, reach: 1, width: 0.13, drop: 0.3 }, 0x86974a, 11),
    blades(8, { height: 1.7, reach: 1.4, width: 0.15, drop: 0.7 }, 0x9aa056, 12),
  ],
} satisfies Record<string, () => THREE.BufferGeometry[]>;

type Model = keyof typeof MODELS;
/** How often each model appears, relative to the others. */
type Mix = Partial<Record<Model, number>>;

interface Composition {
  trees: Mix;
  bushes: Mix;
  /** Plants that the car crosses, along the road. */
  cover: { mix: Mix; verge: Mix; plan: CoverPlan };
}

const COMPOSITIONS: Record<VegetationKind, Composition> = {
  cerrado: {
    trees: { twisted: 5, round: 3, tall: 1, palm: 0.4, ipeYellow: 0.7, ipePurple: 0.3 },
    bushes: { bush: 1, rock: 0.12 },
    cover: {
      mix: { grass: 8, bush: 1, fern: 0.6 },
      verge: { grass: 1 },
      plan: { perMetre: 2.4, gap: 0.8, reach: 24, backdrop: 8 },
    },
  },
  cane: {
    trees: { round: 2, tall: 1, palm: 1 },
    bushes: { bush: 1 },
    cover: {
      mix: { cane: 1 },
      verge: { grass: 1 },
      plan: { perMetre: 6, gap: 3.5, reach: 30, backdrop: 2 },
    },
  },
  forest: {
    trees: { tall: 5, round: 3, palm: 0.6, buriti: 1.6, ipePurple: 0.4 },
    bushes: { fern: 2, bush: 1 },
    cover: {
      mix: { fern: 4, bush: 2, grass: 1.5 },
      verge: { fern: 2, grass: 1 },
      plan: { perMetre: 3, gap: 0.8, reach: 24, backdrop: 70 },
    },
  },
};

/** Copies are drawn in square groups, so that those behind the camera cost nothing. */
const TREE_REGION = 180;
const COVER_REGION = 90;
/** Low plants farther than this would be smaller than a few pixels. */
const COVER_DISTANCE = 190;

/** Plants of chosen models, outside a stage. All of them share one material. */
export function createPlants(
  plants: readonly Plant[],
  mix: Mix,
  seed: number,
  castShadow = false,
): THREE.InstancedMesh[] {
  const random = createRandom(seed);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  return [...split(plants, mix, random)].flatMap(([model, items]) =>
    groups(items, mergeModel(model), material, TREE_REGION, random, castShadow),
  );
}

/** Every plant of a stage. */
export function createVegetation(course: Course): THREE.Object3D[] {
  const { track, scenery } = course;
  const { trees, bushes, cover } = COMPOSITIONS[track.vegetation.kind ?? 'cerrado'];
  const { verge, low, backdrop } = buildCover(course, cover.plan);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const random = createRandom(track.vegetation.seed + 1);
  // A model that appears in more than one list is built once.
  const models = new Map<Model, THREE.BufferGeometry>();
  const shape = (model: Model) => {
    const geometry = models.get(model) ?? mergeModel(model);
    models.set(model, geometry);
    return geometry;
  };
  const copies = (plants: readonly Plant[], mix: Mix, region: number, shadow = false) =>
    [...split(plants, mix, random)].flatMap(([model, items]) =>
      groups(items, shape(model), material, region, random, shadow),
    );
  return [
    ...copies(scenery.trees, trees, TREE_REGION, true),
    // The plants that the car cannot reach may be left out on a weaker telephone.
    ...copies(backdrop, trees, TREE_REGION).map(optional),
    ...copies(scenery.bushes, bushes, TREE_REGION),
    ...copies(verge, cover.verge, COVER_REGION).map(optional).map(onlyNear),
    ...copies(low, cover.mix, COVER_REGION).map(optional).map(onlyNear),
  ];
}

function mergeModel(model: Model): THREE.BufferGeometry {
  const geometry = mergeGeometries(MODELS[model]());
  if (!geometry) throw new Error(`The pieces of ${model} do not fit together`);
  return geometry;
}

/** Chooses a model for each plant. */
function split(plants: readonly Plant[], mix: Mix, random: () => number): Map<Model, Plant[]> {
  const entries = Object.entries(mix) as [Model, number][];
  const total = entries.reduce((sum, [, share]) => sum + share, 0);
  const chosen = new Map<Model, Plant[]>(entries.map(([model]) => [model, []]));
  for (const plant of plants) {
    let left = random() * total;
    const [model] = entries.find(([, share]) => {
      left -= share;
      return left < 0;
    }) ?? [entries[0]?.[0]];
    if (model) chosen.get(model)?.push(plant);
  }
  return chosen;
}

/** Copies of one model, one draw call for each region of the map. */
function groups(
  plants: readonly Plant[],
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  size: number,
  random: () => number,
  castShadow: boolean,
): THREE.InstancedMesh[] {
  const regions = new Map<string, Plant[]>();
  for (const plant of plants) {
    const key = `${Math.floor(plant.x / size)},${Math.floor(plant.z / size)}`;
    const region = regions.get(key);
    if (region) region.push(plant);
    else regions.set(key, [plant]);
  }
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const stretch = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const lean = new THREE.Euler();
  const shade = new THREE.Color();
  return [...regions.values()].map((region) => {
    const mesh = new THREE.InstancedMesh(geometry, material, region.length);
    region.forEach(({ x, y, z, scale }, i) => {
      const wide = scale * (0.85 + random() * 0.3);
      lean.set((random() - 0.5) * 0.12, random() * Math.PI * 2, (random() - 0.5) * 0.12, 'YXZ');
      matrix.compose(
        place.set(x, y, z),
        turn.setFromEuler(lean),
        stretch.set(wide, scale * (0.85 + random() * 0.3), wide),
      );
      mesh.setMatrixAt(i, matrix);
      const light = 0.78 + random() * 0.4;
      // Some plants are drier than others.
      mesh.setColorAt(i, shade.setRGB(light * (1 + random() * 0.18), light, light * 0.9));
    });
    mesh.castShadow = castShadow;
    mesh.computeBoundingSphere();
    return mesh;
  });
}

/** Marks a group of plants of which only part may be drawn. */
function optional(mesh: THREE.InstancedMesh): THREE.InstancedMesh {
  mesh.userData.plants = mesh.count;
  return mesh;
}

/** Stops drawing a group that is far from the camera. */
function onlyNear(mesh: THREE.InstancedMesh): THREE.LOD {
  const lod = new THREE.LOD();
  if (mesh.boundingSphere) lod.position.copy(mesh.boundingSphere.center);
  mesh.position.copy(lod.position).negate();
  return lod.addLevel(mesh, 0).addLevel(new THREE.Object3D(), COVER_DISTANCE, 0.05);
}
