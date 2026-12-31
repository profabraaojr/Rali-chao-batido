import * as THREE from 'three';
import type { CabinModel, CarModel, Links } from '../assets/car-model';
import type { Damage } from '../game/damage';
import { type ExtraId, type PaintJob, SWATCHES } from '../game/paint';
import type { VehicleSpec } from '../vehicle/spec';
import type { VehicleState, WheelState } from '../vehicle/vehicle';
import { BodyDirt } from './body-dirt';
import { CabinView } from './cabin-view';
import { BROKEN_LAMPS, Dents } from './dents';
import { applyPaint, type PaintZones } from './paint-job';
import { createRim } from './rim';

/** Distance, in metres, from which each level of detail is used. */
const LEVEL_DISTANCES = [0, 22, 70];

/** Ends of the suspension links relative to the hub at rest, for a left wheel. */
const LINKS: Links = {
  spring: { hub: [-0.13, 0], chassis: [-0.19, 0.4] },
  arm: { hub: [-0.09, -0.1], chassis: [-0.42, -0.06] },
  shaft: { hub: [-0.05, 0], chassis: [-0.55, 0] },
};

/** The paint chosen for a car, and what its model lets be painted. */
export interface Livery {
  zones: PaintZones;
  job: PaintJob;
}

/** Image of one car, which follows the state of the simulation. */
export class VehicleView {
  readonly group = new THREE.Group();
  readonly #corners: Corner[];
  readonly #interior: THREE.LOD;
  #cabin: CabinView | null = null;
  #inside = false;
  readonly #brake: THREE.MeshStandardMaterial[];
  readonly #reverse: THREE.MeshStandardMaterial[];
  /** Only the cars with lamps of their own have them. */
  readonly #headlamps: THREE.MeshStandardMaterial[];
  readonly #beam: THREE.SpotLight | null = null;
  readonly dirt: BodyDirt;
  /** Only the player's car is marked by crashes. */
  #dents: Dents | null = null;
  #broken = false;
  #lampsOn = true;
  readonly #body: THREE.Object3D;

  constructor(
    model: CarModel,
    initial: VehicleState,
    private readonly spec: VehicleSpec,
    paint?: Livery,
    /** False for cars that are not the player's: no beam of light. */
    beam = true,
  ) {
    const body = levels(model.bodies);
    this.#interior = nearOnly(model.interior.clone());
    this.group.add(body, this.#interior);
    this.#body = body;
    // Each car switches its own lamps.
    // Nothing of the body is shared between cars: each one is marked by its own crashes.
    for (const name of ['sticker', 'glass', 'lens']) ownMaterial(body, name);
    this.#brake = ownMaterial(body, 'brake', 0xff0a04);
    this.#reverse = ownMaterial(body, 'reverse', 0xfff2dc);
    this.#headlamps = ownMaterial(body, 'led', 0xf2f6ff);
    if (beam && this.#headlamps.length > 0) {
      this.#beam = createBeam();
      this.group.add(this.#beam, this.#beam.target);
    }
    this.dirt = new BodyDirt([
      ...ownMaterial(body, 'paint'),
      ...ownMaterial(body, 'trim'),
      ...ownMaterial(body, 'carbon'),
    ]);
    const { frontShare } = spec.transmission;
    this.#corners = initial.wheels.map((wheel, index) => {
      const driven = index < 2 ? frontShare > 0 : frontShare < 1;
      return new Corner(model, wheel, index < 2, driven, spec.wheel.radius, paint?.job);
    });
    // Colour of the lamps of the player.
    const lamp = paint?.job.colors.lights;
    if (lamp) {
      for (const material of this.#headlamps) material.emissive.set(lamp);
      this.#beam?.color.set(lamp);
    }
    this.setHeadlamps(true);
    this.group.add(...this.#corners.map((corner) => corner.group));
    this.update(initial);
    // Optional parts are only seen when they were installed.
    this.group.traverse((object) => {
      if (object.name.startsWith('Extra_')) {
        object.visible = paint?.job.extras?.includes(object.name.slice(6) as ExtraId) ?? false;
      }
    });
    // Last, so that it also reaches the materials that were copied above.
    if (paint) applyPaint(this.group, paint.zones, paint.job);
  }

  setHeadlamps(on: boolean): void {
    this.#lampsOn = on;
    const lit = on && !this.#broken;
    for (const material of this.#headlamps) material.emissiveIntensity = lit ? 1.6 : 0.06;
    if (this.#beam) this.#beam.intensity = lit ? BEAM_INTENSITY : 0;
  }

  /** Call once on the player's car, before it is first drawn. */
  acceptDamage(): void {
    this.#dents = new Dents(this.#body);
  }

  setDamage(damage: Damage): void {
    this.#dents?.set(damage);
    this.#broken = damage.front >= BROKEN_LAMPS;
    this.setHeadlamps(this.#lampsOn);
  }

  /** The detailed cabin arrives later, the first time that the player looks from inside. */
  setCabin(model: CabinModel): void {
    if (this.#cabin) return;
    this.#cabin = new CabinView(model, this.spec.engine.limiterRpm);
    this.group.add(this.#cabin.group);
    this.setInside(this.#inside);
  }

  /** Chooses between the detailed cabin and the simple inside. */
  setInside(inside: boolean): void {
    this.#inside = inside;
    const detailed = inside && this.#cabin !== null;
    if (this.#cabin) this.#cabin.group.visible = detailed;
    this.#interior.visible = !detailed;
    // A driver modelled on the car is not seen from its own eyes.
    this.group.traverse((object) => {
      if (object.name === 'Pilot') object.visible = !detailed;
    });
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

  constructor(
    model: CarModel,
    { position }: WheelState,
    front: boolean,
    driven: boolean,
    /** Height of the hubs above the ground in the modelled car. */
    private readonly restHeight: number,
    job?: PaintJob,
  ) {
    this.#side = Math.sign(position.x);
    this.group.scale.x = this.#side;
    this.group.position.set(position.x, 0, position.z);

    this.#wheel = levels(model.wheels);
    if (job?.wheels) {
      // Over the two nearest versions of the wheel; farther away it is too small to be told.
      for (const [i, level] of this.#wheel.levels.slice(0, 2).entries()) {
        const face = new THREE.Box3().setFromObject(model.wheels[i] as THREE.Object3D).max.x;
        level.object.add(
          createRim(job.wheels, restHeight, face, job.colors.rims ?? SWATCHES.silver),
        );
      }
    }
    // The suspension is too small to be seen from the distance of the second level.
    const near = new THREE.Group();
    this.#hub.add(this.#wheel, nearOnly(model.gear[front ? 'hub_front' : 'hub_rear'].clone()));
    for (const name of ['spring', 'arm', ...(driven ? (['shaft'] as const) : [])] as const) {
      const ends = (model.links ?? LINKS)[name];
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
      const y = position.y + hub.y - (this.restHeight + chassis.y);
      const restLength = hub.distanceTo(chassis);
      object.position.set(chassis.x, this.restHeight + chassis.y, 0);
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

const BEAM_INTENSITY = 210;

/** One light stands for the whole row of lamps. By day it is only seen in the shade. */
function createBeam(): THREE.SpotLight {
  const beam = new THREE.SpotLight(0xf2f6ff, 0, 80, 0.42, 1);
  beam.position.set(0, 0.75, 2);
  beam.target.position.set(0, 0.1, 22);
  return beam;
}

function nearOnly(object: THREE.Object3D): THREE.LOD {
  return new THREE.LOD().addLevel(object, 0).addLevel(new THREE.Object3D(), LEVEL_DISTANCES[1]);
}

/** Gives an object its own copy of a material, ready to shine in a colour. */
function ownMaterial(
  root: THREE.Object3D,
  name: string,
  color?: number,
): THREE.MeshStandardMaterial[] {
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const { material } = object;
    if (!(material instanceof THREE.MeshStandardMaterial) || material.name !== name) return;
    const copy = copies.get(material) ?? material.clone();
    if (color !== undefined) copy.emissive.set(color);
    copies.set(material, copy);
    object.material = copy;
  });
  return [...copies.values()];
}
