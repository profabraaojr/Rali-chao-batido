import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CabinModel } from '../../src/assets/car-model';
import { CarCamera } from '../../src/camera/car-camera';
import { CabinView, needleAngle } from '../../src/render/cabin-view';
import type { VehicleState } from '../../src/vehicle/vehicle';

const still: VehicleState = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  velocity: { x: 0, y: 0, z: 0 },
  forwardSpeed: 0,
  rpm: 0,
  gear: 1,
  braking: false,
  boost: 0,
  engineTemperature: 90,
  brakeTemperatures: [25, 25],
  wheels: [],
};

describe('dials', () => {
  it('point to the ends and to the middle of the scale', () => {
    const degrees = (angle: number) => THREE.MathUtils.radToDeg(angle);
    expect(degrees(needleAngle('rpm', 0))).toBeCloseTo(45);
    expect(degrees(needleAngle('rpm', 4000))).toBeCloseTo(180);
    expect(degrees(needleAngle('speed', 200))).toBeCloseTo(315);
    expect(degrees(needleAngle('speed', 260))).toBeCloseTo(315);
  });
});

describe('cabin', () => {
  it('turns the top of the steering wheel to the side of the curve', () => {
    const part = () => new THREE.Object3D();
    const model: CabinModel = {
      cabin: part(),
      steering: part(),
      needle_rpm: part(),
      needle_speed: part(),
    };
    const view = new CabinView(model, 7000);
    const wheel = {
      position: { x: 0.7, y: 0.3, z: 1.2 },
      spin: 0,
      steer: 0.1,
      load: 0,
      slipRatio: 0,
      slipAngle: 0,
      surface: null,
    };
    view.update({ ...still, wheels: [wheel] });
    const top = new THREE.Vector3(0, 1, 0).applyQuaternion(
      view.group.children[1]?.quaternion ?? new THREE.Quaternion(),
    );
    // +X is the left of the car.
    expect(top.x).toBeGreaterThan(0.5);
  });
});

describe('cameras', () => {
  it('goes through the seven cameras and back to the first', () => {
    const camera = new CarCamera();
    const seen = Array.from({ length: 8 }, () => {
      const { mode } = camera;
      camera.update(still, 0);
      camera.next();
      return mode;
    });
    expect(seen).toEqual(['chase', 'far', 'top', 'hood', 'bumper', 'cockpit', 'dynamic', 'chase']);
  });

  it('looks ahead from the seat of the driver', () => {
    const camera = new CarCamera();
    while (camera.mode !== 'cockpit') camera.next();
    camera.update(still, 0);
    const ahead = camera.camera.getWorldDirection(new THREE.Vector3());
    expect(ahead.z).toBeGreaterThan(0.99);
    expect(camera.camera.position.x).toBeGreaterThan(0.3);
  });
});
