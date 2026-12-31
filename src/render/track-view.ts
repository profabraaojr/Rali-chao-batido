import * as THREE from 'three';
import { createRandom } from '../core/random';
import { CREST, crestShape, SHOULDER } from '../track/berm';
import type { Plant } from '../track/scenery';
import type { Course, Stage } from '../track/stage';
import { CELL_SIZE, roadSurface, type Terrain } from '../track/terrain';
import { label } from './proving-ground-view';
import { createVegetation } from './vegetation';
import { createWater } from './water-view';
import { WET_COLOR, WET_REFLECTION, WET_ROUGHNESS } from './wet-ground';

/** Range of the distances stored in the road mask, in metres. */
const MASK_RANGE = 8;
/** Cells per side of a piece of terrain, and how much the distant version simplifies it. */
const CHUNK_CELLS = 48;
const FAR_STEP = 6;
/** Distance at which a piece of terrain changes to the simple version, in metres. */
const DETAIL_DISTANCE = 190;
/** Hills drawn beyond the grid, without collision. */
const HORIZON = 900;
const HORIZON_CELL = 30;
/** Posts are drawn in groups, so that those behind the camera cost nothing. */
const POST_REGION = 180;

/** Provisional image of a stage. Definitive materials and objects arrive in stage 4. */
export function createTrackView(
  stage: Stage,
  words: { start: string; finish: string; split: string },
  sky: number,
): THREE.Group {
  const { course } = stage;
  const group = new THREE.Group();
  const ground = groundMaterial(course, sky);
  group.userData.wetness = ground.userData.wetness;
  group.add(
    ...terrainChunks(course.terrain, ground),
    horizon(course.terrain, ground),
    ...createVegetation(course),
    ...buildings(course),
    ...posts(course),
    ...createWater(course, sky),
  );
  const gates: [number, string][] = [
    [0, words.start],
    ...stage.splits.map((s, i): [number, string] => [s, `${words.split} ${i + 1}`]),
    [stage.length, words.finish],
  ];
  for (const [progress, name] of gates) group.add(gate(stage, progress, name));
  return group;
}

/** Repeating speckle that gives a sense of speed. */
function speckle(): THREE.Texture {
  const size = 128;
  const random = createRandom(1);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    data.fill(Math.round(random() ** 0.7 * 255), i * 4, i * 4 + 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Height of the earth heaped at a cell beside a sharp curve, from 0 to 1. */
function heap({ lateral, distance, edge, berm }: Terrain, i: number): number {
  const strength = berm(distance[i] ?? 0);
  if ((lateral[i] ?? 0) * strength <= 0) return 0;
  const size = Math.abs(strength);
  return (size * crestShape((edge[i] ?? MASK_RANGE) + size * SHOULDER)) / CREST;
}

/**
 * Texture with distance from the centre line, distance from the edge, share of gravel and height
 * of the berm.
 */
function roadMask({ track, terrain }: Course): THREE.DataTexture {
  const { columns, rows, edge, lateral, distance } = terrain;
  const data = new Uint8Array(columns * rows * 4);
  const pack = (metres: number) =>
    Math.round(THREE.MathUtils.clamp(metres / MASK_RANGE / 2 + 0.5, 0, 1) * 255);
  for (let i = 0; i < columns * rows; i += 1) {
    data[i * 4] = pack(lateral[i] ?? 0);
    data[i * 4 + 1] = pack(edge[i] ?? MASK_RANGE);
    data[i * 4 + 2] = roadSurface(track, distance[i] ?? 0) === 'gravel' ? 255 : 0;
    data[i * 4 + 3] = Math.round(255 * Math.min(1, heap(terrain, i)));
  }
  const texture = new THREE.DataTexture(data, columns, rows);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Paints road, wheel tracks and pasture from the mask, so that the edges stay sharp. */
function groundMaterial(course: Course, sky: number): THREE.MeshStandardMaterial {
  const { originX, originZ, columns, rows } = course.terrain;
  const wet = (course.track.weather ?? 'dry') !== 'dry';
  const wetness = { value: course.track.weather === 'rain' ? 1 : 0 };
  // The textures live in the material so that they are freed together with it.
  const material = Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    roadMask: roadMask(course),
    speckle: speckle(),
  });
  material.userData.wetness = wetness;
  // Otherwise a wet track could receive the program of a dry one.
  material.customProgramCacheKey = () => (wet ? 'wet ground' : 'dry ground');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      roadMask: { value: material.roadMask },
      speckle: { value: material.speckle },
      gridOrigin: { value: new THREE.Vector2(originX, originZ) },
      gridSize: { value: new THREE.Vector2(columns, rows) },
      dirt: { value: new THREE.Color(0xa24e28) },
      gravel: { value: new THREE.Color(0x8f8577) },
      grass: { value: new THREE.Color(0x77803a) },
      dryGrass: { value: new THREE.Color(0xa08a4a) },
      sky: { value: new THREE.Color(sky) },
      wetness,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vGround;
        uniform sampler2D roadMask;
        uniform sampler2D speckle;
        uniform vec2 gridOrigin;
        uniform vec2 gridSize;
        uniform vec3 dirt;
        uniform vec3 gravel;
        uniform vec3 grass;
        uniform vec3 dryGrass;
        ${wet ? 'uniform float wetness;' : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 mask = texture2D(
          roadMask, ((vGround - gridOrigin) / ${CELL_SIZE.toFixed(1)} + 0.5) / gridSize);
        float side = (mask.r - 0.5) * ${(MASK_RANGE * 2).toFixed(1)};
        float edge = (mask.g - 0.5) * ${(MASK_RANGE * 2).toFixed(1)};
        float fine = texture2D(speckle, vGround / 9.0).r;
        float coarse = texture2D(speckle, vGround / 230.0).r;
        float road = 1.0 - smoothstep(-0.35, 0.35, edge + (fine - 0.6) * 0.9);
        float tracks = exp(-pow((abs(side) - 0.8) / 0.32, 2.0));
        vec3 roadColor = mix(dirt, gravel, mask.b) * (0.8 + 0.35 * fine) * (1.0 - 0.18 * tracks);
        vec3 field = mix(grass, dryGrass, coarse) * (0.65 + 0.5 * fine);
        // Bare earth shows beside the road, where the ditches are.
        field = mix(dirt * 0.85, field, smoothstep(0.5, 4.5, edge + (fine - 0.5) * 2.0));
        diffuseColor.rgb = mix(field, roadColor, road);
        // Berm: loose earth pushed out of the curve, darker, with a dry and pale crest.
        float mound = smoothstep(0.1, 0.5, mask.a);
        vec3 loose = dirt * (0.18 + 0.45 * fine);
        float crest = smoothstep(0.8, 0.96, mask.a + (fine - 0.6) * 0.2);
        loose = mix(loose, vec3(0.62, 0.36, 0.17) * (0.7 + 0.5 * fine), crest);
        diffuseColor.rgb = mix(diffuseColor.rgb, loose, mound);
        ${wet ? WET_COLOR : ''}`,
      );
    if (!wet) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sky;')
      .replace('#include <roughnessmap_fragment>', `$&${WET_ROUGHNESS}`)
      .replace('#include <opaque_fragment>', `${WET_REFLECTION}\n$&`);
  };
  return material;
}

/** Part of the grid as a mesh. A skirt around it hides the gaps between levels of detail. */
function chunkGeometry(terrain: Terrain, column0: number, row0: number, step: number) {
  const { columns, rows, heights, originX, originZ } = terrain;
  const width = Math.min(CHUNK_CELLS, columns - 1 - column0);
  const length = Math.min(CHUNK_CELLS, rows - 1 - row0);
  // The last line always falls on the border, even when the step does not divide the size.
  const marks = (size: number) => [
    ...Array.from({ length: Math.ceil(size / step) }, (_, i) => i * step),
    size,
  ];
  const us = marks(width);
  const vs = marks(length);
  const height = (column: number, row: number) =>
    heights[
      THREE.MathUtils.clamp(row, 0, rows - 1) * columns +
        THREE.MathUtils.clamp(column, 0, columns - 1)
    ] ?? 0;

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const normal = new THREE.Vector3();
  const addVertex = (u: number, v: number, drop: number) => {
    const column = column0 + u;
    const row = row0 + v;
    positions.push(
      originX + column * CELL_SIZE,
      height(column, row) - drop,
      originZ + row * CELL_SIZE,
    );
    normal
      .set(
        height(column - 1, row) - height(column + 1, row),
        2 * CELL_SIZE,
        height(column, row - 1) - height(column, row + 1),
      )
      .normalize();
    normals.push(normal.x, normal.y, normal.z);
    return positions.length / 3 - 1;
  };

  for (const v of vs) for (const u of us) addVertex(u, v, 0);
  const index = (i: number, j: number) => j * us.length + i;
  for (let j = 0; j < vs.length - 1; j += 1) {
    for (let i = 0; i < us.length - 1; i += 1) {
      const [a, b, c, d] = [index(i, j), index(i + 1, j), index(i, j + 1), index(i + 1, j + 1)];
      // The same diagonal as the collision.
      indices.push(a, c, b, b, c, d);
    }
  }

  const skirt = (top: number[], points: [number, number][]) => {
    const bottom = points.map(([u, v]) => addVertex(u, v, 1.5));
    for (let i = 0; i < top.length - 1; i += 1) {
      const [a, b, c, d] = [top[i], top[i + 1], bottom[i], bottom[i + 1]] as number[];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      // Both sides, because each border faces a different way.
      indices.push(a, b, c, b, d, c, a, c, b, b, c, d);
    }
  };
  for (const [j, v] of [
    [0, 0],
    [vs.length - 1, length],
  ] as const) {
    skirt(
      us.map((_, i) => index(i, j)),
      us.map((u) => [u, v]),
    );
  }
  for (const [i, u] of [
    [0, 0],
    [us.length - 1, width],
  ] as const) {
    skirt(
      vs.map((_, j) => index(i, j)),
      vs.map((v) => [u, v]),
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function terrainChunks(terrain: Terrain, material: THREE.Material): THREE.LOD[] {
  const chunks: THREE.LOD[] = [];
  for (let row = 0; row < terrain.rows - 1; row += CHUNK_CELLS) {
    for (let column = 0; column < terrain.columns - 1; column += CHUNK_CELLS) {
      const lod = new THREE.LOD();
      const detailed = chunkGeometry(terrain, column, row, 1);
      detailed.computeBoundingSphere();
      // The level is chosen by the distance to the middle of the piece.
      if (detailed.boundingSphere) lod.position.copy(detailed.boundingSphere.center);
      const levels: [THREE.BufferGeometry, number][] = [
        [detailed, 0],
        [chunkGeometry(terrain, column, row, FAR_STEP), DETAIL_DISTANCE],
      ];
      for (const [geometry, distance] of levels) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(lod.position).negate();
        mesh.receiveShadow = true;
        lod.addLevel(mesh, distance, 0.05);
      }
      chunks.push(lod);
    }
  }
  return chunks;
}

/** Coarse hills around the grid, down to where the fog hides everything. */
function horizon(terrain: Terrain, material: THREE.Material): THREE.Mesh {
  const { originX, originZ, columns, rows, naturalHeight } = terrain;
  const endX = originX + (columns - 1) * CELL_SIZE;
  const endZ = originZ + (rows - 1) * CELL_SIZE;
  // Lines of the coarse grid, forced to pass over the borders of the fine one.
  const lines = (start: number, end: number) => {
    const parts = Math.round((end - start) / HORIZON_CELL);
    const outside = Math.round(HORIZON / HORIZON_CELL);
    return Array.from({ length: parts + 1 + 2 * outside }, (_, i) => {
      const k = i - outside;
      return start + ((end - start) * k) / parts;
    });
  };
  const xs = lines(originX, endX);
  const zs = lines(originZ, endZ);
  const positions = zs.flatMap((z) => xs.flatMap((x) => [x, naturalHeight(x, z), z]));
  const indices: number[] = [];
  for (let j = 0; j < zs.length - 1; j += 1) {
    for (let i = 0; i < xs.length - 1; i += 1) {
      const x = ((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2;
      const z = ((zs[j] ?? 0) + (zs[j + 1] ?? 0)) / 2;
      if (x > originX && x < endX && z > originZ && z < endZ) continue;
      const a = j * xs.length + i;
      indices.push(a, a + xs.length, a + 1, a + 1, a + xs.length, a + xs.length + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** Instanced copies of one shape, split by region. */
function instances(
  items: readonly Plant[],
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.InstancedMesh[] {
  const regions = new Map<string, Plant[]>();
  for (const item of items) {
    const key = `${Math.floor(item.x / POST_REGION)},${Math.floor(item.z / POST_REGION)}`;
    const region = regions.get(key);
    if (region) region.push(item);
    else regions.set(key, [item]);
  }
  const matrix = new THREE.Matrix4();
  return [...regions.values()].map((region) => {
    const mesh = new THREE.InstancedMesh(geometry, material, region.length);
    region.forEach(({ x, y, z, scale }, i) => {
      matrix.makeScale(scale, scale, scale).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.computeBoundingSphere();
    return mesh;
  });
}

function posts({ scenery }: Course): THREE.InstancedMesh[] {
  return instances(
    scenery.posts.map((post) => ({ ...post, scale: 1 })),
    new THREE.BoxGeometry(0.12, 1.3, 0.12).translate(0, 0.6, 0),
    new THREE.MeshLambertMaterial({ color: 0x8d7a66 }),
  );
}

function buildings({ track, terrain }: Course): THREE.Mesh[] {
  const wall = new THREE.MeshStandardMaterial({ color: 0xc98a63, roughness: 0.9 });
  return track.buildings.map((building) => {
    const { width, height, length, x, z, heading } = building;
    // One metre goes underground, because the terrain below is not flat.
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height + 2, length).translate(0, height / 2 - 1, 0),
      wall,
    );
    mesh.position.set(x, terrain.heightAt(x, z), z);
    mesh.rotation.y = (heading * Math.PI) / 180;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}

/** Two posts and a sign over the road. */
function gate(stage: Stage, progress: number, name: string): THREE.Group {
  const { x, z, heading, halfWidth } = stage.at(progress);
  const { heightAt } = stage.course.terrain;
  const group = new THREE.Group();
  group.position.set(x, heightAt(x, z), z);
  group.rotation.y = heading;
  const material = new THREE.MeshStandardMaterial({ color: 0xf2f0ea });
  const reach = halfWidth + 1;
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6), material);
    post.position.set(side * reach, 2, 0);
    post.castShadow = true;
    group.add(post);
  }
  const sign = label(name);
  sign.scale.set(5.2, 1.3, 1);
  sign.position.y = 5;
  group.add(sign);
  return group;
}
