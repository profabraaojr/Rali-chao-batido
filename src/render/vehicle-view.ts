import * as THREE from 'three';
import type { VehicleSpec } from '../vehicle/spec';
import type { VehicleState } from '../vehicle/vehicle';

/** Provisional car made of simple shapes. The definitive Tiziu is modelled in stage 3. */
export class VehicleView {
  readonly group = new THREE.Group();
  readonly #wheels: THREE.Group[];

  constructor(spec: VehicleSpec, wheelCount: number) {
    const { halfWidth, halfLength, clearance } = spec.chassis;
    const paint = new THREE.MeshStandardMaterial({ color: 0x1f5f8b, roughness: 0.45 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x18222a, roughness: 0.2 });

    // Narrower than the collision box, so that the wheels stay visible from behind.
    const bodyWidth = halfWidth * 1.6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth, 0.5, halfLength * 2), paint);
    body.position.y = clearance + 0.3;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(halfWidth * 1.45, 0.52, halfLength * 1.05),
      glass,
    );
    cabin.position.set(0, clearance + 0.8, -halfLength * 0.28);
    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(halfWidth * 1.4, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0x665c33 }),
    );
    nose.position.set(0, clearance + 0.38, halfLength);
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(halfWidth * 1.4, 0.1, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xb01818 }),
    );
    tail.position.set(0, clearance + 0.42, -halfLength);
    this.group.add(body, cabin, nose, tail);

    const { radius, width } = spec.wheel;
    const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 });
    const rim = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.4 });
    const tireGeometry = new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2);
    // One bar across the wheel makes the rotation visible.
    const rimGeometry = new THREE.BoxGeometry(width + 0.02, radius * 1.3, radius * 0.3);
    this.#wheels = Array.from({ length: wheelCount }, () => {
      const wheel = new THREE.Group();
      wheel.rotation.order = 'YXZ';
      wheel.add(new THREE.Mesh(tireGeometry, rubber), new THREE.Mesh(rimGeometry, rim));
      this.group.add(wheel);
      return wheel;
    });
    this.group.traverse((object) => {
      object.castShadow = true;
    });
  }

  update({ position, rotation, wheels }: VehicleState): void {
    this.group.position.copy(position);
    this.group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    wheels.forEach((state, index) => {
      const wheel = this.#wheels[index];
      wheel?.position.copy(state.position);
      wheel?.rotation.set(state.spin, state.steer, 0);
    });
  }
}
