import * as THREE from 'three';
import type { CarAssets } from '../assets/car-assets';
import type { Rival, Skill } from '../game/rival';
import { type Livery, VehicleView } from '../render/vehicle-view';
import { interpolate } from '../vehicle/interpolate';
import type { VehicleSpec } from '../vehicle/spec';
import type { VehicleState } from '../vehicle/vehicle';

/** The computer drivers of a race, before it is built. */
export interface Field {
  rivals: readonly {
    skill: Skill;
    livery: Livery;
    /** The car that this driver has, which may be another model. */
    spec: VehicleSpec;
    assets: CarAssets;
  }[];
  /** Place of the player on the grid, from 0, the front. */
  slot: number;
}

/** Images of the computer cars, which follow their simulation. */
export class FieldDisplay {
  readonly scenery = new THREE.Group();
  readonly #cars: {
    rival: Rival;
    view: VehicleView;
    previous: VehicleState;
    current: VehicleState;
    moves: number;
  }[];

  constructor(rivals: readonly Rival[], { rivals: setups }: Field) {
    this.#cars = rivals.map((rival, i) => {
      const state = rival.vehicle.state();
      const { assets, spec, livery } = setups[i] as Field['rivals'][number];
      // No light beams: each one would cost on every frame.
      const view = new VehicleView(assets.model, state, spec, livery, false);
      this.scenery.add(view.group);
      return { rival, view, previous: state, current: state, moves: rival.moves };
    });
  }

  /** Call after each simulation step. */
  capture(): void {
    for (const car of this.#cars) {
      car.previous = car.current;
      car.current = car.rival.vehicle.state();
      if (car.moves !== car.rival.moves) {
        car.moves = car.rival.moves;
        car.previous = car.current;
      }
    }
  }

  /** Places the images and returns where each car is, for the map. */
  frame(alpha: number): VehicleState['position'][] {
    return this.#cars.map(({ view, previous, current }) => {
      const shown = interpolate(previous, current, alpha);
      view.update(shown);
      return shown.position;
    });
  }
}
