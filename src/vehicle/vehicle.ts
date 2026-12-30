import RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS } from '../core/fixed-step';
import {
  add,
  clamp,
  cross,
  dot,
  normalize,
  type Quat,
  ramp,
  rotate,
  scale,
  sub,
  type Vec3,
} from '../core/vec';
import { GRAVITY } from '../physics/world';
import { SURFACES, type SurfaceName } from '../terrain/surfaces';
import { Drivetrain } from './drivetrain';
import type { VehicleSpec } from './spec';
import { Tire } from './tire';

/** Commands for one step. The player and the virtual driver use the same type. */
export interface Controls {
  /** 0 to 1. */
  throttle: number;
  /** 0 to 1. In automatic mode it also reverses when the car is stopped. */
  brake: number;
  /** -1 (right) to 1 (left). */
  steer: number;
  /** 0 to 1. */
  handbrake: number;
  /** Manual shift request: 1 up, -1 down, 0 none. */
  shift: -1 | 0 | 1;
}

export interface Assists {
  automatic: boolean;
  antiLock: boolean;
  tractionControl: boolean;
}

/** Order: front left, front right, rear left, rear right. */
export const WHEEL_COUNT = 4;

export interface WheelState {
  /** Hub centre in chassis coordinates. */
  position: Vec3;
  /** Rolling angle and steering angle, in radians. */
  spin: number;
  steer: number;
  load: number;
  slipRatio: number;
  slipAngle: number;
  /** Null while the wheel is in the air. */
  surface: SurfaceName | null;
}

export interface VehicleState {
  position: Vec3;
  rotation: Quat;
  velocity: Vec3;
  /** Speed along the heading of the car, in m/s. */
  forwardSpeed: number;
  rpm: number;
  gear: number;
  /** The brake pedal is pressed. */
  braking: boolean;
  wheels: WheelState[];
}

interface Wheel {
  readonly front: boolean;
  /** Top of the suspension travel, in chassis coordinates. */
  readonly anchor: Vec3;
  readonly springRate: number;
  readonly staticLoad: number;
  readonly tire: Tire;
  angularSpeed: number;
  spin: number;
  steer: number;
  compression: number;
  load: number;
  contact: { point: Vec3; normal: Vec3; surface: SurfaceName } | null;
}

/** The wheels spin much faster than the car moves, so tyres and drivetrain use smaller steps. */
const SUBSTEPS = 8;
const SUBSTEP_SECONDS = STEP_SECONDS / SUBSTEPS;

/** Rays per wheel, as fractions of the radius ahead of and behind the hub. */
const RAY_OFFSETS = [0, 0.5, -0.5];

/** Extra spring at the end of the travel, relative to the main spring. */
const BUMP_STOP_LENGTH = 0.04;
const BUMP_STOP_FACTOR = 6;

/** Time stopped with the brake pressed before the automatic gearbox selects reverse. */
const REVERSE_DELAY = 0.35;

const AIR_DENSITY = 1.2;
const UP: Vec3 = { x: 0, y: 1, z: 0 };
const FORWARD: Vec3 = { x: 0, y: 0, z: 1 };

export class Vehicle {
  readonly assists: Assists = { automatic: true, antiLock: true, tractionControl: true };
  readonly drivetrain: Drivetrain;
  readonly body: RAPIER.RigidBody;
  readonly #wheels: Wheel[];
  #stoppedSeconds = 0;
  #braking = false;

  /** The chassis origin is at ground level, in the middle of the wheelbase, at ride height. */
  constructor(
    private readonly world: RAPIER.World,
    readonly spec: VehicleSpec,
    private readonly surfaceAt: (x: number, z: number) => SurfaceName,
  ) {
    const { mass, centerOfMass, inertia, chassis } = spec;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setCanSleep(false)
        .setCcdEnabled(true)
        .setAdditionalMassProperties(
          mass,
          { x: 0, y: centerOfMass.height, z: centerOfMass.z },
          { x: inertia.pitch, y: inertia.yaw, z: inertia.roll },
          { x: 0, y: 0, z: 0, w: 1 },
        ),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(chassis.halfWidth, chassis.halfHeight, chassis.halfLength)
        .setTranslation(0, chassis.clearance + chassis.halfHeight, 0)
        .setDensity(0)
        .setFriction(0.4),
      this.body,
    );

    const { wheelbase, trackWidth, wheel, suspension } = spec;
    this.#wheels = [true, true, false, false].map((front, index) => {
      const side = index % 2 === 0 ? 1 : -1;
      const distance = wheelbase / 2 + (front ? centerOfMass.z : -centerOfMass.z);
      const staticLoad = (mass * GRAVITY * distance) / wheelbase / 2;
      return {
        front,
        anchor: {
          x: (side * trackWidth) / 2,
          y: wheel.radius + suspension.travel - suspension.staticCompression,
          z: ((front ? 1 : -1) * wheelbase) / 2,
        },
        springRate: staticLoad / suspension.staticCompression,
        staticLoad,
        tire: new Tire(),
        angularSpeed: 0,
        spin: 0,
        steer: 0,
        compression: suspension.staticCompression,
        load: staticLoad,
        contact: null,
      };
    });
    this.drivetrain = new Drivetrain(spec);
  }

  /** Puts the car upright and stopped. `y` is the height of the ground at that point. */
  place(x: number, y: number, z: number, heading: number): void {
    this.body.setTranslation({ x, y: y + 0.02, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.drivetrain.reset();
    this.#stoppedSeconds = 0;
    this.#braking = false;
    for (const wheel of this.#wheels) {
      wheel.tire.reset();
      wheel.angularSpeed = 0;
      wheel.steer = 0;
    }
  }

  /** Computes every force for one step. Call once before each `world.step()`. */
  step(controls: Controls): void {
    const position = this.body.translation();
    const rotation = this.body.rotation();
    const velocity = this.body.linvel();
    const angular = this.body.angvel();
    const center = this.body.worldCom();
    const velocityAt = (point: Vec3): Vec3 => add(velocity, cross(angular, sub(point, center)));
    const up = rotate(rotation, UP);
    const forward = rotate(rotation, FORWARD);
    const forwardSpeed = dot(velocity, forward);

    const pedals = this.#updateGearbox(controls, forwardSpeed);
    this.#braking = pedals.brake > 0.05;
    this.#updateSteering(controls.steer, rotate(conjugate(rotation), velocity), angular, up);
    this.#updateSuspension(position, rotation, up, velocityAt);

    const contacts = this.#wheels.map((wheel) => {
      if (!wheel.contact) return null;
      const { point, normal, surface } = wheel.contact;
      const heading = rotate(rotation, {
        x: Math.sin(wheel.steer),
        y: 0,
        z: Math.cos(wheel.steer),
      });
      const along = normalize(sub(heading, scale(normal, dot(heading, normal))));
      const left = cross(normal, along);
      const speed = velocityAt(point);
      const properties = SURFACES[surface];
      const overload = wheel.load / wheel.staticLoad - 1;
      const loadFactor = clamp(1 - this.spec.tire.loadSensitivity * overload, 0.6, 1.2);
      return {
        point,
        normal,
        along,
        left,
        rollSpeed: dot(speed, along),
        sideSpeed: dot(speed, left),
        surface: properties,
        friction: this.spec.tire.grip * properties.grip * loadFactor,
        longitudinal: 0,
        lateral: 0,
      };
    });

    for (let i = 0; i < SUBSTEPS; i += 1) {
      const drive = this.#driveTorques(pedals.throttle, forwardSpeed, controls.handbrake);
      this.#wheels.forEach((wheel, index) => {
        const contact = contacts[index] ?? null;
        const { radius, inertia } = this.spec.wheel;
        let ground = 0;
        let resistance = 0;
        if (contact) {
          const force = wheel.tire.update(
            SUBSTEP_SECONDS,
            wheel.angularSpeed * radius - contact.rollSpeed,
            contact.sideSpeed,
            contact.rollSpeed,
            wheel.load,
            contact.friction,
            contact.surface,
            this.spec.tire.relaxationLength,
          );
          contact.longitudinal += force.longitudinal / SUBSTEPS;
          contact.lateral += force.lateral / SUBSTEPS;
          ground = force.longitudinal * radius;
          resistance = contact.surface.rollingResistance * wheel.load * radius;
        } else {
          wheel.tire.reset();
        }

        const free =
          wheel.angularSpeed + (SUBSTEP_SECONDS / inertia) * ((drive[index] ?? 0) - ground);
        // Brakes and rolling resistance can stop the wheel, never turn it backwards.
        const stopping =
          (SUBSTEP_SECONDS / inertia) *
          (this.#brakeTorque(wheel, pedals.brake, controls.handbrake, contact?.rollSpeed ?? 0) +
            resistance);
        wheel.angularSpeed = Math.sign(free) * Math.max(0, Math.abs(free) - stopping);
        wheel.spin = (wheel.spin + wheel.angularSpeed * SUBSTEP_SECONDS) % (2 * Math.PI);
      });
    }

    // Forces, not impulses: Rapier then integrates them together with gravity.
    this.body.resetForces(true);
    this.body.resetTorques(true);
    this.#wheels.forEach((wheel, index) => {
      const contact = contacts[index];
      if (!contact) return;
      const force = add(
        scale(contact.normal, wheel.load),
        add(scale(contact.along, contact.longitudinal), scale(contact.left, contact.lateral)),
      );
      this.body.addForceAtPoint(force, contact.point, true);
    });

    const airSpeed = Math.sqrt(dot(velocity, velocity));
    const drag = 0.5 * AIR_DENSITY * this.spec.aerodynamics.dragArea * airSpeed;
    this.body.addForce(scale(velocity, -drag), true);
  }

  /** Snapshot for image, sound and interface. */
  state(): VehicleState {
    const rotation = this.body.rotation();
    const velocity = this.body.linvel();
    return {
      position: this.body.translation(),
      rotation,
      velocity,
      forwardSpeed: dot(velocity, rotate(rotation, FORWARD)),
      rpm: this.drivetrain.rpm,
      gear: this.drivetrain.gear,
      braking: this.#braking,
      wheels: this.#wheels.map((wheel) => ({
        position: {
          x: wheel.anchor.x,
          y: wheel.anchor.y - this.spec.suspension.travel + wheel.compression,
          z: wheel.anchor.z,
        },
        spin: wheel.spin,
        steer: wheel.steer,
        load: wheel.load,
        slipRatio: wheel.tire.slipRatio,
        slipAngle: Math.atan(wheel.tire.slipTangent),
        surface: wheel.contact?.surface ?? null,
      })),
    };
  }

  /** Selects the gear and returns the pedals, which swap roles in automatic reverse. */
  #updateGearbox(controls: Controls, speed: number): { throttle: number; brake: number } {
    const { throttle, brake, shift } = controls;
    const box = this.drivetrain;
    const { automatic } = this.assists;

    if (automatic) {
      const wantsOther =
        box.gear > 0 ? brake > 0.1 && throttle < 0.1 : throttle > 0.1 && brake < 0.1;
      const stopped = Math.abs(speed) < 0.6;
      this.#stoppedSeconds = stopped && wantsOther ? this.#stoppedSeconds + STEP_SECONDS : 0;
      if (this.#stoppedSeconds > (box.gear > 0 ? REVERSE_DELAY : 0)) {
        box.shiftTo(box.gear > 0 ? -1 : 1);
        this.#stoppedSeconds = 0;
      }
    } else if (shift === 1) {
      if (box.gear > 0) box.shiftTo(box.gear + 1);
      else if (speed > -1.5) box.shiftTo(1);
    } else if (shift === -1) {
      if (box.gear > 1) box.shiftTo(box.gear - 1);
      else if (box.gear === 1 && speed < 1.5) box.shiftTo(-1);
    }

    box.updateGear(STEP_SECONDS, automatic, throttle, speed);
    return automatic && box.gear < 0 ? { throttle: brake, brake: throttle } : { throttle, brake };
  }

  /**
   * Reduces the steering range at speed, when a large angle would only slide the front tyres.
   * The range always includes the direction of travel, so countersteering is never limited.
   */
  #updateSteering(steer: number, localVelocity: Vec3, angular: Vec3, up: Vec3): void {
    const { lockDegrees, highSpeedDegrees } = this.spec.steering;
    const lock = (lockDegrees * Math.PI) / 180;
    const highSpeed = (highSpeedDegrees * Math.PI) / 180;
    const range = lock + (highSpeed - lock) * ramp(localVelocity.z, 5, 28);
    let angle = steer * lock;
    if (localVelocity.z > 1) {
      const side = localVelocity.x + (dot(angular, up) * this.spec.wheelbase) / 2;
      const travel = Math.atan2(side, localVelocity.z);
      angle =
        steer >= 0
          ? steer * Math.min(lock, Math.max(range, travel + highSpeed))
          : steer * Math.min(lock, Math.max(range, -travel + highSpeed));
    }
    for (const wheel of this.#wheels) if (wheel.front) wheel.steer = angle;
  }

  #updateSuspension(
    position: Vec3,
    rotation: Quat,
    up: Vec3,
    velocityAt: (point: Vec3) => Vec3,
  ): void {
    const { suspension, wheel: tire } = this.spec;
    const down = scale(up, -1);

    for (const wheel of this.#wheels) {
      wheel.contact = null;
      wheel.compression = 0;
      for (const offset of RAY_OFFSETS) {
        const ahead = offset * tire.radius;
        const origin = add(
          position,
          rotate(rotation, { x: wheel.anchor.x, y: wheel.anchor.y, z: wheel.anchor.z + ahead }),
        );
        // Height of the tyre outline below the hub at this offset.
        const reach = Math.sqrt(tire.radius ** 2 - ahead ** 2);
        const hit = this.world.castRayAndGetNormal(
          new RAPIER.Ray(origin, down),
          suspension.travel + reach,
          true,
          RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,
          undefined,
          undefined,
          this.body,
        );
        if (!hit) continue;
        const compression = suspension.travel + reach - hit.timeOfImpact;
        if (wheel.contact && compression <= wheel.compression) continue;
        const point = add(origin, scale(down, hit.timeOfImpact));
        // A ray that starts inside a solid has no normal.
        const normal = dot(hit.normal, up) > 0.1 ? hit.normal : up;
        wheel.compression = compression;
        wheel.contact = { point, normal, surface: this.surfaceAt(point.x, point.z) };
      }
    }

    for (let axle = 0; axle < WHEEL_COUNT; axle += 2) {
      const pair = this.#wheels.slice(axle, axle + 2);
      const data = axle === 0 ? suspension.front : suspension.rear;
      const mean = pair.reduce((sum, wheel) => sum + wheel.compression, 0) / 2;
      for (const wheel of pair) {
        if (!wheel.contact) {
          wheel.load = 0;
          continue;
        }
        const { point, normal } = wheel.contact;
        const rate = -dot(velocityAt(point), normal) / Math.max(dot(normal, up), 0.3);
        const stop = Math.max(0, wheel.compression - suspension.travel + BUMP_STOP_LENGTH);
        const force =
          wheel.springRate * (wheel.compression + BUMP_STOP_FACTOR * stop) +
          rate * (rate > 0 ? data.compressionDamping : data.reboundDamping) +
          2 * data.antiRollBar * (wheel.compression - mean);
        wheel.load = clamp(force, 0, wheel.staticLoad * 12);
      }
    }
  }

  /** Torque on each wheel from the engine. */
  #driveTorques(throttle: number, forwardSpeed: number, handbrake: number): number[] {
    const speeds = this.#wheels.map((wheel) => wheel.angularSpeed);
    let opening = throttle;
    if (this.assists.tractionControl && throttle > 0) {
      const direction = Math.sign(this.drivetrain.ratio);
      const travel = Math.max(Math.abs(forwardSpeed), 2);
      const surplus =
        this.drivetrain.outputSpeed(speeds) * direction * this.spec.wheel.radius -
        Math.abs(forwardSpeed);
      const contact = this.#wheels[this.spec.transmission.frontShare > 0 ? 0 : 2]?.contact;
      const peak = contact ? SURFACES[contact.surface].peakSlip : 0.1;
      opening *= 1 - 0.85 * ramp(surplus / travel / peak, 1, 2.5);
    }
    return this.drivetrain.drive(SUBSTEP_SECONDS, opening, speeds, handbrake > 0.5);
  }

  #brakeTorque(wheel: Wheel, brake: number, handbrake: number, rollSpeed: number): number {
    const { torque, frontShare, handbrakeTorque } = this.spec.brakes;
    let foot = (brake * torque * (wheel.front ? frontShare : 1 - frontShare)) / 2;
    if (this.assists.antiLock && wheel.contact && Math.abs(rollSpeed) > 2) {
      const slip = Math.max(0, -wheel.tire.slipRatio * Math.sign(rollSpeed));
      foot *= 1 - ramp(slip / SURFACES[wheel.contact.surface].peakSlip, 0.8, 1.6);
    }
    return foot + (wheel.front ? 0 : (handbrake * handbrakeTorque) / 2);
  }
}

/** Car standing on level ground, for when nothing is simulated. */
export function restState({ wheelbase, trackWidth, wheel, engine }: VehicleSpec): VehicleState {
  return {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    forwardSpeed: 0,
    rpm: engine.idleRpm,
    gear: 1,
    braking: false,
    wheels: [0, 1, 2, 3].map((index) => ({
      position: {
        x: ((index % 2 === 0 ? 1 : -1) * trackWidth) / 2,
        y: wheel.radius,
        z: ((index < 2 ? 1 : -1) * wheelbase) / 2,
      },
      spin: 0,
      steer: 0,
      load: 0,
      slipRatio: 0,
      slipAngle: 0,
      surface: null,
    })),
  };
}

const conjugate = (q: Quat): Quat => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
