import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { AndroidPose } from '../render/android';
import { lookQuat } from './flight';
import type { Footing } from './footing';

const V = () => new THREE.Vector3();
const EYE = 1.68;

/** On foot: everything is kept in the footing's own axes, so the ground never slides underneath. */
export class Walker {
  /** Feet position, footing axes. */
  readonly pos = V();
  private vel = V();
  /** Where the player looks, and which way the body faces. Both level with the ground. */
  private fwd = V();
  private face = V();
  private pitch = 0;
  grounded = true;
  swimming = false;
  fuel = 1;
  jetting = false;
  /** Camera over the shoulder. */
  third = true;
  /** 0 hands free to 1 gun up: the body squares to the view and the camera moves in. */
  ready = 0;
  aiming = 0;
  bob = 0;
  private stride = 0;
  private eye = EYE;
  private squash = 0;
  private boom = 0.4;
  /** Backed against a wall: no room for a camera outside the head. */
  private squeezed = false;
  /** Whether the view is really from outside just now. */
  get outside() { return this.third && !this.squeezed; }
  readonly pose: AndroidPose = { speed: 0, strafe: 0, forward: 1, grounded: true, vy: 0, jet: false, swim: false, lookYaw: 0, lookPitch: 0, crouch: 0 };
  onStep: () => void = () => {};
  onLand: (v: number) => void = () => {};
  onJump: () => void = () => {};

  constructor(readonly on: Footing) {}

  /** Drop in at a world position, looking along a world direction. */
  enter(world: THREE.Vector3, look: THREE.Vector3) {
    this.on.toLocal(world, this.pos);
    const up = this.on.up(this.pos, V());
    const f = this.on.floor(this.pos);
    if (f > -Infinity) this.on.setHeight(this.pos, f);
    this.fwd.copy(look).applyQuaternion(this.on.quat.clone().invert());
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    this.face.copy(this.fwd);
    this.vel.set(0, 0, 0);
    this.pitch = -0.06;
  }

  /** Throws the view about: recoil. */
  jolt(pitch: number, yaw: number) {
    this.pitch = clamp(this.pitch + pitch, -1.5, 1.5);
    this.fwd.applyAxisAngle(this.on.up(this.pos, V()), yaw);
  }
  get lookPitch() { return this.pitch; }
  /** Which way the player looks, level, footing axes. */
  get look(): THREE.Vector3 { return this.fwd; }
  get speed() {
    return this.vel.length();
  }

  update(dt: number, inp: { lookX: number; lookY: number; x: number; z: number; sprint: boolean; jump: boolean; jet: boolean }) {
    const on = this.on, up = on.up(this.pos, V());
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    this.fwd.applyAxisAngle(up, -inp.lookX);
    this.pitch = clamp(this.pitch - inp.lookY, -1.5, 1.5);
    const right = this.fwd.clone().cross(up);
    const g = on.gravity;

    const wish = V().addScaledVector(this.fwd, inp.z).addScaledVector(right, inp.x);
    if (wish.lengthSq() > 1) wish.normalize();
    const pace = this.swimming ? 2.6 : inp.sprint ? 9.5 : 4.8;
    wish.multiplyScalar(pace);
    const vy = this.vel.dot(up);
    const flat = this.vel.clone().addScaledVector(up, -vy);
    flat.lerp(wish, damp(this.grounded ? 11 : this.jetting ? 2.4 : 1.1, dt));
    let v = vy;

    if (this.grounded && inp.jump) {
      v = Math.min(5.2, Math.sqrt(2 * g * 1.5) + 0.6);
      this.grounded = false;
      this.onJump();
    }
    this.jetting = !this.grounded && inp.jet && this.fuel > 0 && !inp.jump;
    if (this.jetting) {
      v = Math.min(v + (g + 11) * dt, 9);
      this.fuel = Math.max(0, this.fuel - dt / 3.4);
    } else if (this.grounded) this.fuel = Math.min(1, this.fuel + dt / 1.4);
    if (!this.grounded) v -= g * dt;
    if (on.station && on.height(this.pos) > on.floor(this.pos) + 9 && v > 0) v = 0; // Mind the ceiling.

    this.vel.copy(flat).addScaledVector(up, v);
    const was = V().copy(this.pos);
    this.pos.addScaledVector(this.vel, dt);
    on.collide(this.pos, 0.4);
    const ground = on.floor(this.pos);
    // A step up is fine, a wall is not. Off the edge of everything, back you go.
    if (ground === -Infinity) {
      this.pos.copy(was);
      this.vel.set(0, Math.min(v, 0), 0);
    }
    const floor = Math.max(ground === -Infinity ? on.height(this.pos) : ground, on.sea);
    let alt = on.height(this.pos);
    this.swimming = ground < on.sea;
    if (alt <= floor || (this.grounded && alt - floor < 0.55 && v <= 0.1)) {
      if (!this.grounded) {
        if (v < -2.5) this.onLand(saturate(-v / 16));
        this.eye = Math.max(1.15, EYE + v * 0.045);
        this.squash = saturate(-v / 11);
      }
      alt = floor;
      this.grounded = true;
      const n = on.up(this.pos, V());
      this.vel.addScaledVector(n, -this.vel.dot(n));
      on.setHeight(this.pos, alt);
    } else this.grounded = false;

    this.eye += (EYE - this.eye) * damp(7, dt);
    this.squash *= Math.exp(-dt * 6);
    const s = flat.length();
    if (this.grounded && s > 0.6) {
      this.stride += (s * dt) / (inp.sprint ? 2.5 : 1.55);
      if (this.stride >= 1) {
        this.stride -= 1;
        this.onStep();
      }
      this.bob = Math.sin(this.stride * Math.PI * 2) * 0.035 * Math.min(1, s / 5);
    } else this.bob *= 0.9;

    // From behind, the body turns to go where it is told. From inside, it faces what you look at.
    const aim = this.third && this.ready < 0.5 ? (s > 0.4 ? flat.clone().normalize() : this.face) : this.fwd;
    this.face.addScaledVector(up, -this.face.dot(up)).normalize();
    const turn = Math.atan2(this.face.clone().cross(aim).dot(up), this.face.dot(aim));
    this.face.applyAxisAngle(up, turn * damp(this.third ? 9 : 30, dt)).normalize();
    const p = this.pose, side = this.face.clone().cross(up);
    p.speed = s;
    p.forward = s > 0.1 ? flat.dot(this.face) / s : 1;
    p.strafe = s > 0.1 ? flat.dot(side) / s : 0;
    p.grounded = this.grounded;
    p.vy = v;
    p.jet = this.jetting;
    p.swim = this.swimming;
    const yaw = Math.atan2(this.face.clone().cross(this.fwd).dot(up), this.face.dot(this.fwd));
    // Nobody looks straight behind themselves for long.
    p.lookYaw = Math.abs(yaw) > 2 ? 0 : clamp(yaw, -1.2, 1.2);
    p.lookPitch = clamp(this.pitch, -0.7, 0.7);
    p.crouch = this.squash;
  }

  /** Feet in world space. */
  world(out: THREE.Vector3) {
    return out.copy(this.pos).applyQuaternion(this.on.quat).add(this.on.pos);
  }
  /** Which way the body stands, in world space. */
  stance(out: THREE.Quaternion) {
    lookQuat(this.face, this.on.up(this.pos, V()), out);
    return out.premultiply(this.on.quat);
  }

  camera(pos: THREE.Vector3, quat: THREE.Quaternion, dt: number) {
    const up = this.on.up(this.pos, V());
    const right = this.fwd.clone().cross(up);
    const f = this.fwd.clone().applyAxisAngle(right, this.pitch);
    const eye = this.pos.clone().addScaledVector(up, this.eye + (this.third ? 0.12 : this.bob));
    if (this.third) {
      // Swing the camera out behind until something is in the way.
      const reach = 3.5 + Math.min(this.speed, 14) * 0.06 - this.ready * 1.1 - this.aiming * 0.9, out = V().copy(f).multiplyScalar(-1).addScaledVector(right, 0.17 + this.ready * 0.1 + this.aiming * 0.18).addScaledVector(up, 0.06).normalize(), q = V();
      let free = reach;
      for (let i = 1; i <= 8; i++) {
        const r = (reach * i) / 8;
        if (this.on.blocked(q.copy(eye).addScaledVector(out, r))) {
          free = (reach * (i - 1)) / 8;
          break;
        }
      }
      this.boom = free < this.boom ? free : this.boom + (free - this.boom) * (dt > 0 ? damp(4, dt) : 1);
      this.squeezed = this.boom < (this.squeezed ? 1.25 : 0.9);
      if (!this.squeezed) eye.addScaledVector(out, this.boom);
    }
    pos.copy(eye).applyQuaternion(this.on.quat).add(this.on.pos);
    lookQuat(f, up, quat);
    quat.premultiply(this.on.quat);
  }
}
