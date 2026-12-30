import * as THREE from 'three';
import type { CabinModel, CarModel, GearPart } from '../assets/car-model';
import type { VehicleState, WheelState } from '../vehicle/vehicle';
import { CabinView } from './cabin-view';

/** Distance, in metres, from which each level of detail is used. */
const LEVEL_DISTANCES = [0, 22, 70];

/** Height of the hubs above the ground in the modelled car. */
const REST_HEIGHT = 0.305;

/** Ends of the suspension links relative to the hub at rest, for a left wheel. */
const LINKS: Partial<Record<GearPart, { hub: [number, number]; chassis: [number, number] }>> = {
  spring: { hub: [-0.13, 0], chassis: [-0.19, 0.4] },
  arm: { hub: [-0.09, -0.1], chassis: [-0.42, -0.06] },
  shaft: { hub: [-0.05, 0], chassis: [-0.55, 0] },
};

/** Image of one car, which follows the state of the simulation. */
export class VehicleView {
  readonly group = new THREE.Group();
  readonly #corners: Corner[];
  readonly #interior: THREE.LOD;
  #cabin: CabinView | null = null;
  #inside = false;
  readonly #brake: THREE.MeshStandardMaterial[];
  readonly #reverse: THREE.MeshStandardMaterial[];

  constructor(model: CarModel, initial: VehicleState) {
    const body = levels(model.bodies);
    this.#interior = nearOnly(model.interior.clone());
    this.group.add(body, this.#interior);
    // Each car switches its own lamps.
    this.#brake = ownMaterial(body, 'brake', 0xff0a04);
    this.#reverse = ownMaterial(body, 'reverse', 0xfff2dc);
    this.#corners = initial.wheels.map((wheel, index) => new Corner(model, wheel, index < 2));
    this.group.add(...this.#corners.map((corner) => corner.group));
    this.update(initial);
  }

  /** The detailed cabin arrives later, the first time that the player looks from inside. */
  setCabin(model: CabinModel): void {
    if (this.#cabin) return;
    this.#cabin = new CabinView(model);
    this.group.add(this.#cabin.group);
    this.setInside(this.#inside);
  }

  /** Chooses between the detailed cabin and the simple inside. */
  setInside(inside: boolean): void {
    this.#inside = inside;
    const detailed = inside && this.#cabin !== null;
    if (this.#cabin) this.#cabin.group.visible = detailed;
    this.#interior.visible = !detailed;
    // The driver cannot see the wheels of the car.
    for (const { group } of this.#corners) group.visible = !detailed;
  }

  update(state: VehicleState): void {
    const { position, rotation, wheels, braking, gear } = state;
    this.group.position.copy(position);
    this.group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    for (const material of this.#brake) material.emissiveIntensity = braking ? 0.5 : 0;
    for (const material of this.#reverse) material.emissiveIntensity = gear < 0 ? 1 : 0;
    wheels.forEach((state, index) => {
      this.#corners[index]?.update(state);
    });
    if (this.#inside) this.#cabin?.update(state);
  }
}

/** Wheel, brake and suspension of one corner. The right side is a mirror image of the left. */
class Corner {
  readonly group = new THREE.Group();
  readonly #side: number;
  readonly #hub = new THREE.Group();
  readonly #wheel: THREE.LOD;
  readonly #links: { object: THREE.Object3D; hub: THREE.Vector2; chassis: THREE.Vector2 }[] = [];

  constructor(model: CarModel, { position }: WheelState, front: boolean) {
    this.#side = Math.sign(position.x);
    this.group.scale.x = this.#side;
    this.group.position.set(position.x, 0, position.z);

    this.#wheel = levels(model.wheels);
    // The suspension is too small to be seen from the distance of the second level.
    const near = new THREE.Group();
    this.#hub.add(this.#wheel, nearOnly(model.gear[front ? 'hub_front' : 'hub_rear'].clone()));
    for (const name of ['spring', 'arm', ...(front ? (['shaft'] as const) : [])] as const) {
      const ends = LINKS[name];
      if (!ends) continue;
      const object = model.gear[name].clone();
      near.add(object);
      this.#links.push({
        object,
        hub: new THREE.Vector2(...ends.hub),
        chassis: new THREE.Vector2(...ends.chassis),
      });
    }
    this.group.add(this.#hub, nearOnly(near));
  }

  update({ position, spin, steer }: WheelState): void {
    this.#hub.position.y = position.y;
    // A mirror image turns to the other side.
    this.#hub.rotation.y = steer * this.#side;
    this.#wheel.rotation.x = spin;
    for (const { object, hub, chassis } of this.#links) {
      const x = hub.x - chassis.x;
      const y = position.y + hub.y - (REST_HEIGHT + chassis.y);
      const restLength = hub.distanceTo(chassis);
      object.position.set(chassis.x, REST_HEIGHT + chassis.y, 0);
      object.rotation.z = Math.atan2(x, -y);
      object.scale.y = Math.hypot(x, y) / restLength;
    }
  }
}

function levels(objects: THREE.Object3D[]): THREE.LOD {
  const lod = new THREE.LOD();
  objects.forEach((object, index) => {
    lod.addLevel(object.clone(), LEVEL_DISTANCES[index]);
  });
  return lod;
}

function nearOnly(object: THREE.Object3D): THREE.LOD {
  return new THREE.LOD().addLevel(object, 0).addLevel(new THREE.Object3D(), LEVEL_DISTANCES[1]);
}

/** Gives an object its own copy of a material, ready to shine in a colour. */
function ownMaterial(
  root: THREE.Object3D,
  name: string,
  color: number,
): THREE.MeshStandardMaterial[] {
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const { material } = object;
    if (!(material instanceof THREE.MeshStandardMaterial) || material.name !== name) return;
    const copy = copies.get(material) ?? material.clone();
    copy.emissive.set(color);
    copies.set(material, copy);
    object.material = copy;
  });
  return [...copies.values()];
}
