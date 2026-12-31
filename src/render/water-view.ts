import * as THREE from 'three';
import type { Course } from '../track/stage';
import { RIVER_REACH, riversOf } from '../track/water';

/** Length of each plank of a bridge, along the road. */
const PLANK = 0.7;
const WOOD = [0x8a623a, 0x7a5432, 0x96704a, 0x6e4a2c];

/** Water of the rivers and ponds, and the wooden bridges with their rails. */
export function createWater(
  { track, path, terrain, scenery }: Course,
  sky: number,
): THREE.Object3D[] {
  if (terrain.waterLevels.length === 0) return [];
  // The water mirrors the sky over a dark bottom.
  const water = new THREE.MeshLambertMaterial({
    color: new THREE.Color(0x123f4a).lerp(new THREE.Color(sky), 0.18),
    emissive: new THREE.Color(sky).multiplyScalar(0.05),
  });
  const rivers = riversOf(track, path);
  const surfaces = rivers.map((river, i) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(RIVER_REACH * 2, river.length + 12).rotateX(-Math.PI / 2),
      water,
    );
    mesh.position.set(river.x, terrain.waterLevels[i] ?? 0, river.z);
    mesh.rotation.y = Math.atan2(river.directionX, river.directionZ);
    return mesh;
  });
  const ponds = (track.ponds ?? []).map((pond, i) => {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(pond.radius + 5, 24).rotateX(-Math.PI / 2),
      water,
    );
    mesh.position.set(pond.x, terrain.waterLevels[rivers.length + i] ?? 0, pond.z);
    return mesh;
  });
  return [...surfaces, ...ponds, ...bridges({ track, path, terrain, scenery })];
}

function bridges({ track, path, terrain, scenery }: Course): THREE.Object3D[] {
  if (!track.bridges?.length) return [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial();
  const items: {
    x: number;
    y: number;
    z: number;
    heading: number;
    size: number[];
    color: number;
  }[] = [];
  for (const { at, length } of track.bridges) {
    let i = 0;
    for (let d = at - length / 2 - 3; d <= at + length / 2 + 3; d += PLANK) {
      const { x, z, directionX, directionZ, halfWidth } = path.at(d);
      items.push({
        x,
        y: terrain.heightAt(x, z) + 0.02,
        z,
        heading: Math.atan2(directionX, directionZ),
        size: [halfWidth * 2 + 1.2, 0.05, PLANK - 0.08],
        color: WOOD[i % WOOD.length] ?? 0,
      });
      i += 1;
    }
  }
  for (const rail of scenery.rails) {
    const heading = (rail.heading * Math.PI) / 180;
    const y = terrain.heightAt(rail.x, rail.z);
    const part = (up: number, size: number[]) =>
      items.push({ x: rail.x, y: y + up, z: rail.z, heading, size, color: 0x5a3a22 });
    part(0.85, [0.16, 0.14, rail.length]);
    part(0.45, [0.1, 0.1, rail.length]);
    part(0.4, [0.24, 1, 0.24]);
  }
  const mesh = new THREE.InstancedMesh(box, material, items.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  items.forEach((item, i) => {
    turn.setFromAxisAngle(up, item.heading);
    matrix.compose(
      new THREE.Vector3(item.x, item.y, item.z),
      turn,
      new THREE.Vector3(...(item.size as [number, number, number])),
    );
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.setHex(item.color));
  });
  mesh.receiveShadow = true;
  return [mesh];
}
