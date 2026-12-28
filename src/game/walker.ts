import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { AndroidPose } from '../render/android';
import { lookQuat } from './flight';
import type { Footing } from './footing';

const V = () => new THREE.Vector3();
const EYE = 1.68;
/** Headroom, and the least height between floor and ceiling worth lighting a jetpack in. */
const HEAD = 1.9, LOFT = 4.6;

/** On foot: everything is kept in the footing's own axes, so the ground never slides underneath. */
export class Walker {
  /** Feet position, footing axes. */
  readonly pos = V();
  readonly vel = V();
  /** Where the player looks, and which way the body faces. Both level with the ground. */
  private fwd = V();
  private face = V();
  private pitch = 0;
  grounded = true;
  swimming = false;
  fuel = 1;
  /** How many times the ordinary jetpack this one holds. */
  tank = 1;
  jetting = false;
  /** Camera over the shoulder. */
  third = true;
  /** How gently they go about it: 1 is ordinary, less is for getting near something that would rather they did not. And how far down they keep. */
  soft = 1; low = 0;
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
  /** Where the feet last stood on something, and how long there has been nothing under them at all. */
  private safe = V();
  private lost = 0;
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
    this.safe.copy(this.pos);
    this.lost = 0;
  }

  /** Throws the view about: recoil. */
  jolt(pitch: number, yaw: number) {
    this.pitch = clamp(this.pitch + pitch, -1.5, 1.5);
    this.fwd.applyAxisAngle(this.on.up(this.pos, V()), yaw);
  }
  get lookPitch() { return this.pitch; }
  /** Seconds before they are back on their feet, and how far over they are. */
  private daze = 0; private roll = 0; private over = V();
  /** Hit by something: `v` in footing axes, `hard` 0 to 1. A little is a stagger, a lot is a somersault. */
  shove(v: THREE.Vector3, hard: number) {
    const up = this.on.up(this.pos, V());
    this.vel.copy(v); this.grounded = false; this.jetting = false;
    this.over.copy(up).cross(v).normalize();
    this.daze = hard > 0.35 ? 1.5 + hard : 0.4;
    this.jolt((Math.random() - 0.3) * 0.25 * hard, (Math.random() - 0.5) * 0.5 * hard);
  }
  /** Thrown, but still in charge of what the legs do next. */
  push(v: THREE.Vector3) {
    this.vel.add(v);
    if (v.dot(this.on.up(this.pos, V())) > 1.2) { this.grounded = false; this.jetting = false; }
  }
  get dazed() { return this.daze > 0; }
  /** Turns a body that has been knocked down, about its middle. World space. */
  flop(pos: THREE.Vector3, quat: THREE.Quaternion) {
    if (Math.abs(this.roll) < 0.01) return;
    const up = this.on.up(this.pos, V()).applyQuaternion(this.on.quat), q = new THREE.Quaternion().setFromAxisAngle(V().copy(this.over).applyQuaternion(this.on.quat), this.roll), mid = V().copy(up).multiplyScalar(0.95);
    pos.add(mid).sub(mid.clone().applyQuaternion(q)).addScaledVector(up, this.grounded ? -0.72 * Math.abs(Math.sin(this.roll)) : 0);
    quat.premultiply(q);
  }
  /** Which way the player looks, level, footing axes. */
  get look(): THREE.Vector3 { return this.fwd; }
  /** Which way the body faces. */
  get facing(): THREE.Vector3 { return this.face; }
  get speed() {
    return this.vel.length();
  }

  update(dt: number, inp: { lookX: number; lookY: number; x: number; z: number; sprint: boolean; jump: boolean; jet: boolean }) {
    if (this.daze > 0) {
      this.daze -= dt;
      const down = this.daze > 0.7;
      if (down || this.daze > 0) inp = { ...inp, x: 0, z: 0, jump: false, jet: false };
      // Over and over in the air, flat on the ground, and then up again.
      if (!this.grounded && down) this.roll += dt * 7; else if (down) { const lie = Math.PI * (Math.round(this.roll / Math.PI - 0.5) + 0.5); this.roll += (lie - this.roll) * damp(12, dt); }
      else { const stand = Math.PI * 2 * Math.round(this.roll / Math.PI / 2); this.roll += (stand - this.roll) * damp(7, dt); if (this.daze <= 0) this.roll = 0; }
    }
    const on = this.on, up = on.up(this.pos, V());
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    this.fwd.applyAxisAngle(up, -inp.lookX);
    this.pitch = clamp(this.pitch - inp.lookY, -1.5, 1.5);
    const right = this.fwd.clone().cross(up);
    const g = on.gravity;

    const wish = V().addScaledVector(this.fwd, inp.z).addScaledVector(right, inp.x);
    if (wish.lengthSq() > 1) wish.normalize();
    const pace = this.swimming ? 2.6 : inp.sprint ? 9.5 : 4.8 * this.soft;
    wish.multiplyScalar(pace);
    const vy = this.vel.dot(up);
    const flat = this.vel.clone().addScaledVector(up, -vy);
    flat.lerp(wish, damp(this.grounded ? (this.daze > 0 ? 3 : 11) : this.jetting ? 2.4 : 1.1, dt));
    let v = vy;

    if (this.grounded && inp.jump) {
      v = Math.min(5.2, Math.sqrt(2 * g * 1.5) + 0.6);
      this.grounded = false;
      this.onJump();
    }
    this.jetting = !this.grounded && inp.jet && this.fuel > 0 && !inp.jump && on.ceiling(this.pos) - on.floor(this.pos) > LOFT;
    if (this.jetting) {
      v = Math.min(v + (g + 11) * dt, 9);
      this.fuel = Math.max(0, this.fuel - dt / (3.4 * this.tank));
    } else if (this.grounded) this.fuel = Math.min(1, this.fuel + dt / 1.4);
    if (!this.grounded) v -= g * dt;
    if (on.station && on.height(this.pos) > on.floor(this.pos) + 9 && v > 0) v = 0; // Nobody needs to go higher than that indoors.

    this.vel.copy(flat).addScaledVector(up, v);
    const was = V().copy(this.pos);
    this.pos.addScaledVector(this.vel, dt);
    on.collide(this.pos, 0.4);
    // Squeezed out of the far side of a wall: walls do not work like that.
    if (on.station && Math.hypot(this.pos.x - was.x, this.pos.z - was.z) > flat.length() * dt + 0.5 && !on.blocked(was)) {
      this.pos.x = was.x;
      this.pos.z = was.z;
    }
    // Mind your head, whether it went up or the ceiling came down. Nobody is ever pressed into the floor.
    const lid = on.ceiling(this.pos) - HEAD;
    if (on.height(this.pos) > lid) {
      const low = Math.max(lid, on.floor(this.pos));
      if (low < on.height(this.pos)) on.setHeight(this.pos, low);
      if (v > 0) { this.vel.addScaledVector(up, -v); v = 0; }
    }
    let ground = on.floor(this.pos);
    if (ground > -Infinity && on.ceiling(this.pos) - ground < HEAD - 0.1 && (ground > on.floor(was) + 0.05 || on.ceiling(was) - on.floor(was) >= HEAD - 0.1)) {
      // Room for a crate up there, not for somebody standing on it.
      const h = Math.min(on.height(this.pos), on.height(was));
      this.pos.copy(was);
      ground = on.floor(was);
      on.setHeight(this.pos, Math.max(h, ground));
      if (v > 0) { this.vel.addScaledVector(up, -v); v = 0; }
    }
    // A step up is fine, a wall is not. Off the edge of everything, back you go.
    if (ground === -Infinity) {
      this.pos.copy(was);
      this.vel.set(0, Math.min(v, 0), 0);
      // Out where there is nothing to stand on, by whatever means: back to the last place there was.
      if ((this.lost += dt) > 0.8) {
        this.pos.copy(this.safe);
        this.vel.set(0, 0, 0);
        this.lost = 0;
      }
    } else this.lost = 0;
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
      if (ground > -Infinity) this.safe.copy(this.pos);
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
    p.crouch = Math.max(this.squash, this.low);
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
