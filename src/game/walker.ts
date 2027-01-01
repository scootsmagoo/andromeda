import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import type { AndroidPose } from '../render/android';
import { lookQuat } from './flight';
import type { Footing } from './footing';
import { sea, SWIM, stroke, surge, swell } from './swimming';

const V = () => new THREE.Vector3();
const EYE = 1.68;
/** Headroom, and the least height between floor and ceiling worth lighting a jetpack in. */
const HEAD = 1.9, LOFT = 4.6;
/** Metres moved between one look at the walls and the next, and the most that feet go up in one of those. */
const STRIDE = 0.24, LEDGE = 0.75;
const c0 = V(), c1 = V(), c2 = V(), c3 = V(), g0 = V();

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
  /** How many times their usual pace they go on foot, after something good to eat. */
  brisk = 1;
  /** Seconds left of weighing next to nothing, after a lofting plum: the jump key rises, letting go sinks slowly, and it does not stop in mid-air. */
  loft = 0;
  /** 0 hands free to 1 gun up: the body squares to the view and the camera moves in. */
  ready = 0;
  aiming = 0;
  bob = 0;
  private stride = 0;
  private eye = EYE;
  /** Metres the eyes are kept down by, on hands and knees. Whoever sets it puts it back. */ stoop = 0;
  private squash = 0;
  private boom = 0.4;
  /** Which shoulder the camera looks over, 1 the right; how far out it is; and how long the right one has been clear. */
  private shoulder = 1; private aside = 0.5; private clear = 0;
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
  /** Into the water or out of it, how fast. */
  onWater: (into: boolean, speed: number) => void = () => {};
  /** Metres of water over the eyes, 0 with the head out. */
  under = 0;
  /** Lying in the water: nose up, and over to the right. Radians. */
  private lie = { tilt: 0, bank: 0 }; private haul = 0; private dip = 0; private nudge = 0;

  constructor(readonly on: Footing) {}

  /** Drop in at a world position, looking along a world direction. */
  enter(world: THREE.Vector3, look: THREE.Vector3) {
    this.on.toLocal(world, this.pos);
    const up = this.on.up(this.pos, V());
    const f = this.on.floor(this.pos);
    if (f > -Infinity) this.on.setHeight(this.pos, f < this.on.sea ? Math.max(f, Math.min(this.on.height(this.pos), this.on.sea)) : f);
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
  /** Looks exactly that way: level, footing axes. */
  turnTo(look: THREE.Vector3, pitch: number) { this.fwd.copy(look); this.face.copy(look); this.pitch = pitch; this.on.up(this.pos, c1); this.fwd.addScaledVector(c1, -this.fwd.dot(c1)).normalize(); }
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
    if (Math.abs(this.lie.tilt) + Math.abs(this.lie.bank) > 0.004) {
      const u = this.on.up(this.pos, V()).applyQuaternion(this.on.quat), f = V().set(0, 0, -1).applyQuaternion(quat), q = new THREE.Quaternion().setFromAxisAngle(V().copy(f).cross(u).normalize(), this.lie.tilt).multiply(new THREE.Quaternion().setFromAxisAngle(f, this.lie.bank)), mid = V().copy(u).multiplyScalar(SWIM.middle);
      pos.add(mid).sub(mid.applyQuaternion(q)); quat.premultiply(q);
    }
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

  update(dt: number, inp: { lookX: number; lookY: number; x: number; z: number; sprint: boolean; jump: boolean; jet: boolean; down?: boolean }) {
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
    if (on.sea > -Infinity) {
      if (on.floor(this.pos) < on.sea && (this.swimming ? on.height(this.pos) < on.sea + 0.5 : on.height(this.pos) <= on.sea) && this.swim(dt, inp, up, right)) return;
      this.dryOff(dt);
    }

    const wish = V().addScaledVector(this.fwd, inp.z).addScaledVector(right, inp.x);
    if (wish.lengthSq() > 1) wish.normalize();
    const pace = (inp.sprint ? 9.5 : 4.8 * this.soft) * this.brisk;
    wish.multiplyScalar(pace);
    const vy = this.vel.dot(up);
    const flat = this.vel.clone().addScaledVector(up, -vy);
    // Too steep for feet: no going up it, and a slow slide down until it is not. A jetpack is for this.
    const steep = this.grounded && on.tilt && ((this.bank -= dt) < 0 || flat.lengthSq() > 0.01) ? on.tilt(this.pos, g0).length() : 0, slip = smoothstep(1.12, 1.4, steep);
    if (this.grounded && this.bank < 0) this.bank = 0.25;
    if (steep > 0.55) { g0.divideScalar(steep); const rise = wish.dot(g0); if (rise > 0) wish.addScaledVector(g0, -rise * Math.max(slip, 0.4 * smoothstep(0.55, 1.12, steep))); const climb = flat.dot(g0); if (climb > 0) flat.addScaledVector(g0, -climb * slip); wish.addScaledVector(g0, -2.6 * slip); }
    if (slip > 0.02) this.bank = 0;
    flat.lerp(wish, damp(this.grounded ? (this.daze > 0 ? 3 : 11) : this.jetting ? 2.4 : 1.1, dt));
    let v = vy;

    if (this.grounded && inp.jump) {
      v = Math.min(5.2, Math.sqrt(2 * g * 1.5) + 0.6);
      this.grounded = false;
      // Off a cliff face, not up it.
      if (slip > 0.3) flat.addScaledVector(g0, -2.5 * slip);
      this.onJump();
    }
    this.jetting = !this.grounded && inp.jet && this.fuel > 0 && !inp.jump && on.ceiling(this.pos) - on.floor(this.pos) > LOFT;
    if (this.jetting) {
      v = Math.min(v + (g + 11) * dt, 9);
      this.fuel = Math.max(0, this.fuel - dt / (3.4 * this.tank));
    } else if (this.grounded) this.fuel = Math.min(1, this.fuel + dt / 1.4);
    if (!this.grounded) v -= g * dt;
    if (this.loft > 0) { const high = on.height(this.pos) - on.floor(this.pos); this.loft = Math.max(high > 2.5 ? 0.05 : 0, this.loft - dt); if (!this.grounded) { this.jetting = false; const to = inp.jet && this.loft > 1 ? (high < 70 ? 3.4 : 0) : this.loft > 1 ? -1.1 : -3.5; v = vy + clamp(to - vy, -5 * dt, 9 * dt); } }
    if (on.station && on.height(this.pos) > on.floor(this.pos) + (on.station.lofty ?? 9) && v > 0) v = 0; // Nobody needs to go higher than that indoors.

    this.vel.copy(flat).addScaledVector(up, v);
    // Little steps, so that there is never one long enough to be on the far side of something.
    const n = clamp(Math.ceil((this.vel.length() * dt) / STRIDE), 1, 24), from = c0.copy(this.pos);
    for (let k = 0; k < n; k++) v = this.go(dt / n, v, up);
    if (on.body || on.round) { flat.copy(this.vel).addScaledVector(up, -this.vel.dot(up)); this.wriggle(dt, from, wish.lengthSq() > 1 || inp.jet || inp.jump); }

    this.eye += (EYE - this.stoop - this.eye) * damp(7, dt);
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
    p.swim = false;
    const yaw = Math.atan2(this.face.clone().cross(this.fwd).dot(up), this.face.dot(this.fwd));
    // Nobody looks straight behind themselves for long.
    p.lookYaw = Math.abs(yaw) > 2 ? 0 : clamp(yaw, -1.2, 1.2);
    p.lookPitch = clamp(this.pitch, -0.7, 0.7);
    p.crouch = Math.max(this.squash, this.low);
  }

  /** One little step, falling at `v`. Returns how fast it is falling after. */
  private go(dt: number, v: number, up: THREE.Vector3): number {
    const on = this.on, was = V().copy(this.pos), want = c1.copy(this.pos).addScaledVector(this.vel, dt), out = !!on.body || !!on.round;
    this.pos.copy(want);
    on.collide(this.pos, 0.4);
    const px = this.pos.x - want.x, py = this.pos.y - want.y, pz = this.pos.z - want.z, far = Math.hypot(px, py, pz), pace = this.vel.length() * dt;
    // Squeezed out of the far side of a wall: walls do not work like that.
    if (on.station ? Math.hypot(this.pos.x - was.x, this.pos.z - was.z) > Math.hypot(this.vel.x, this.vel.z) * dt + 0.5 && !on.blocked(was) : far > pace + 0.45 && this.roomy(was)) {
      if (on.station) { this.pos.x = was.x; this.pos.z = was.z; } else { const h = on.height(this.pos); this.pos.copy(was); on.setHeight(this.pos, Math.min(h, on.height(was))); }
    } else if (out && far > 1e-4 && far < 1) {
      // Along the wall is all that is left of it.
      const into = -(this.vel.x * px + this.vel.y * py + this.vel.z * pz) / far;
      if (into > 0) this.vel.addScaledVector(c2.set(px, py, pz).divideScalar(far), into);
      v = this.vel.dot(up);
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
    } else if (out && ground - on.height(this.pos) > LEDGE && on.floor(was) - on.height(was) < 0.3) {
      // A face of rock, met in the air or on foot. It is not a step.
      const h = on.height(this.pos), low = on.floor(was);
      this.pos.copy(was); on.setHeight(this.pos, Math.max(h, low)); ground = low;
      const t = on.tilt?.(want, c2), l = t?.length() ?? 0;
      if (t && l > 0.1) { const into = this.vel.dot(t.divideScalar(l)); if (into > 0) this.vel.addScaledVector(t, -into * 1.02); } else this.vel.copy(up).multiplyScalar(v);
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
    const floor = ground === -Infinity ? on.height(this.pos) : ground;
    let alt = on.height(this.pos);
    if (alt <= floor || (this.grounded && alt - floor < 0.55 && v <= 0.1)) {
      if (!this.grounded) {
        if (v < -2.5) this.onLand(saturate(-v / 16));
        this.eye = Math.max(1.15, EYE + v * 0.045);
        this.squash = saturate(-v / 11);
      }
      alt = floor;
      this.grounded = true;
      const n = on.up(this.pos, V());
      this.vel.addScaledVector(n, -this.vel.dot(n)); v = 0;
      on.setHeight(this.pos, alt);
      if (ground > -Infinity && !this.wedged) this.safe.copy(this.pos);
    } else this.grounded = false;
    return v;
  }
  /** Whether a body has room at a spot. */
  private roomy(p: THREE.Vector3) { const q = c3.copy(p); this.on.collide(q, 0.36); return q.distanceToSquared(p) < 6e-4; }
  /** Seconds inside something, and seconds of trying to get somewhere and getting nowhere. */
  private wedged = 0; private vain = 0; private bank = 0; private mark = V(); private way: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  /** Nobody stays stuck: somewhere close by there is room, and that is where they find themselves. */
  private wriggle(dt: number, from: THREE.Vector3, trying: boolean) {
    const w = this.way;
    if (w) { w.t += dt / 0.35; this.pos.lerpVectors(w.from, w.to, smoothstep(0, 1, w.t)); this.vel.set(0, 0, 0); if (w.t >= 1) { this.pos.copy(w.to); this.way = null; this.safe.copy(this.pos); } return; }
    if (this.pos.distanceToSquared(this.mark) > 0.16) { this.mark.copy(this.pos); this.vain = 0; } else if (trying) this.vain += dt;
    this.wedged = this.pos.distanceToSquared(from) < (dt * 1.2) ** 2 + 1e-6 && !this.roomy(this.pos) ? this.wedged + dt : 0;
    if (this.wedged < 1 && this.vain < 1.6) return;
    // Leaning on a wall is not being stuck: one step any other way settles it.
    if (this.wedged < 1) { this.vain = 0; if (this.room(this.pos, 0.6, 8, 0.7)) return; }
    this.wedged = 0; const to = this.room(this.pos, 0.8, 12, 9) ?? (this.roomy(this.safe) ? this.safe.clone() : null);
    if (to) this.way = { from: this.pos.clone(), to, t: 0 };
  }
  /** The nearest spot round a point where somebody could stand, from `r` metres off to `far`. */
  private room(p: THREE.Vector3, r: number, ways: number, far: number): THREE.Vector3 | null {
    const on = this.on, up = on.up(p, V()), x = V().copy(this.fwd).addScaledVector(up, -this.fwd.dot(up)).normalize(), z = V().crossVectors(up, x), h = on.height(p);
    for (; r <= far; r *= 1.35) for (const lift of [0.3, 1.6]) for (let i = 0; i < ways; i++) {
      const a = (i / ways) * Math.PI * 2, q = V().copy(p).addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r); on.setHeight(q, h + lift);
      const f = on.floor(q); if (f === -Infinity || Math.abs(f - h) > 1 + r) continue; on.setHeight(q, f);
      if (this.roomy(q) && on.ceiling(q) - f >= HEAD) return q;
    }
    return null;
  }

  /** In deep enough to swim. False if they have just jumped out of it. */
  private swim(dt: number, inp: Parameters<Walker['update']>[1], up: THREE.Vector3, right: THREE.Vector3): boolean {
    const on = this.on, wave = on.body?.view.wave ?? 0, L = this.lie, v = this.vel, was = V().copy(this.pos), h0 = on.height(was);
    if (!this.swimming) { this.swimming = true; this.grounded = this.jetting = false; this.onWater(true, Math.max(0.4, -v.dot(up))); }
    const deep = on.sea + swell(was, sea.t, wave) - h0;
    if (inp.jump && deep < 0.5 && on.ceiling(was) > 1.5) {
      // Out like a cork, and the jetpack can take it from there.
      v.addScaledVector(up, 4.6 - v.dot(up)); this.swimming = false; this.onWater(false, 4); return false;
    }
    if (deep < -0.42 && v.dot(up) > 2.2) { this.swimming = false; this.onWater(false, v.dot(up)); return false; }
    const ahead = this.fwd.clone().applyAxisAngle(right, this.pitch), lift = (inp.jet ? 1 : 0) - (inp.down ? 1 : 0);
    const trying = stroke(v, { ahead, right, up, z: inp.z, x: inp.x, lift, rush: inp.sprint, deep, gravity: on.gravity }, dt);
    this.fuel = Math.min(1, this.fuel + dt / 3);
    this.pos.addScaledVector(v, dt).addScaledVector(surge(was, up, deep, sea.t, wave, V()), dt);
    on.collide(this.pos, 0.45);
    const lid = on.ceiling(this.pos) - HEAD;
    if (on.height(this.pos) > lid) { on.setHeight(this.pos, Math.max(lid, Math.min(h0, lid + 0.02))); if (v.dot(up) > 0) v.addScaledVector(up, -v.dot(up)); }
    let ground = on.floor(this.pos), h = on.height(this.pos), rest = false;
    if (ground - h > 0.9 + v.length() * dt * 2.5) {
      // A wall. From the top, with something to push for and not too high, it is a way out.
      const high = ground - on.sea - SWIM.float;
      this.pos.copy(was);
      const out = v.clone(); out.addScaledVector(up, -out.dot(up));
      if (deep < 1 && trying > 0.3 && high < SWIM.ledge && inp.z > 0) {
        this.haul = Math.max(this.haul, h0) + 3.1 * dt; h = Math.min(this.haul, ground + 0.02);
        on.setHeight(this.pos, h); v.addScaledVector(up, -v.dot(up));
        if (h >= ground - 0.35) { this.pos.addScaledVector(out.normalize(), 0.45); on.setHeight(this.pos, Math.max(h, on.floor(this.pos))); this.swimming = false; this.grounded = true; this.haul = 0; this.onWater(false, 1); }
      } else { this.haul = 0; v.addScaledVector(out, -1); on.setHeight(this.pos, Math.max(h0 + v.dot(up) * dt, on.floor(was))); }
      h = on.height(this.pos); ground = on.floor(this.pos);
    } else {
      if (deep < 0.2) this.haul = 0;
      if (h < ground + 0.02) { on.setHeight(this.pos, (h = Math.max(h, ground))); const u = v.dot(up); if (u < 0) v.addScaledVector(up, -u); rest = trying < 0.05 && deep > 0.4; }
    }
    if (ground > -Infinity) this.safe.copy(this.pos);
    this.lost = 0; this.bob *= 0.9; this.squash *= Math.exp(-dt * 6);
    this.eye += (1.6 - this.eye) * damp(5, dt);
    this.under = Math.max(0, -(h + this.eye));

    // The body lies along the way it is going, and stands up again when it is going nowhere.
    const vy = v.dot(up), fast = v.length(), flat = v.clone().addScaledVector(up, -vy), s = flat.length(), go = smoothstep(0.4, 1.6, fast), under = smoothstep(0.1, 0.8, deep);
    const aim = this.third && this.ready < 0.5 ? (s > 0.5 ? flat.divideScalar(s) : this.face) : this.fwd;
    this.face.addScaledVector(up, -this.face.dot(up)).normalize();
    const turn = Math.atan2(V().copy(this.face).cross(aim).dot(up), this.face.dot(aim));
    this.face.applyAxisAngle(up, turn * damp(this.third ? 3.4 : 30, dt)).normalize();
    L.tilt += (go * under * (1 - 0.6 * this.ready) * Math.atan2(vy, Math.max(s, 0.01)) - L.tilt) * damp(4, dt);
    L.bank += (go * clamp(-turn * 0.9, -0.7, 0.7) - L.bank) * damp(3, dt);
    const p = this.pose, yaw = Math.atan2(V().copy(this.face).cross(this.fwd).dot(up), this.face.dot(this.fwd));
    p.speed = rest ? 0 : fast; p.forward = 1; p.strafe = 0; p.grounded = rest; p.vy = vy; p.jet = false; p.swim = !rest;
    p.dive = under; p.rush = inp.sprint && trying > 0.1 ? 1 : 0; p.effort = trying;
    p.lookYaw = Math.abs(yaw) > 2 ? 0 : clamp(yaw, -1.2, 1.2); p.lookPitch = clamp(this.pitch - L.tilt, -0.7, 0.9); p.crouch = 0;
    return true;
  }
  private dryOff(dt: number) {
    this.under = 0; this.haul = 0;
    if (this.swimming) { this.swimming = false; if (this.on.floor(this.pos) >= this.on.sea) { this.grounded = true; this.onWater(false, 0.6); } }
    const k = 1 - damp(8, dt); this.lie.tilt *= k; this.lie.bank *= k; this.pose.rush = this.pose.effort = 0;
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
      // Out past a shoulder first, then back: that way there is still a view past the head with a wall a step behind.
      const room = (dir: THREE.Vector3, far: number) => {
        const n = Math.ceil(far / 0.3), q = c0;
        for (let i = 1; i <= n; i++) {
          if (!this.on.blocked(q.copy(eye).addScaledVector(dir, (far * i) / n))) continue;
          // Somewhere between that and the last one, and a hand's breadth short of it.
          let lo = (far * (i - 1)) / n, hi = (far * i) / n;
          for (let k = 0; k < 3; k++) { const m = (lo + hi) / 2; if (this.on.blocked(q.copy(eye).addScaledVector(dir, m))) hi = m; else lo = m; }
          return Math.max(0, lo - 0.14);
        }
        return far;
      };
      const wide = 0.56 + this.ready * 0.04 - this.aiming * 0.06, R = room(right, wide + 0.14), q = V();
      // The right one, unless there is a wall there and none on the left. Back again once it has been clear for a while.
      this.clear = R > wide * 0.75 ? this.clear + dt : 0;
      if (this.shoulder > 0 ? R < wide * 0.5 && room(q.copy(right).negate(), wide + 0.14) > R + 0.15 : this.clear > 0.7) this.shoulder *= -1;
      const L = this.shoulder > 0 ? R : room(q.copy(right).negate(), wide + 0.14), aside = Math.max(0, Math.min(wide, L - 0.02)) * this.shoulder;
      this.aside = dt > 0 ? this.aside + (aside - this.aside) * damp(Math.abs(aside) < Math.abs(this.aside) && aside * this.aside >= 0 ? 24 : 9, dt) : aside;
      eye.addScaledVector(right, this.aside);
      const free = room(q.copy(f).multiplyScalar(-1).addScaledVector(up, 0.06).normalize(), 3.5 + Math.min(this.speed, 14) * 0.06 - this.ready * 1.05 - this.aiming * 0.95);
      this.boom = free < this.boom ? free : this.boom + (free - this.boom) * (dt > 0 ? damp(4, dt) : 1);
      const near = Math.abs(this.aside) > 0.4 ? 0.28 : 0.5; this.squeezed = this.boom < (this.squeezed ? near * 1.5 : near);
      if (this.squeezed) eye.addScaledVector(right, -this.aside);
      else {
        eye.addScaledVector(q, this.boom);
        // Round a stem or a post rather than through it. Walls ask at the feet, so it lends them a pair.
        if (this.on.body) { const h = this.on.height(eye); this.on.setHeight(q.copy(eye), h - 1); c0.copy(q); this.on.collide(q, 0.24); q.sub(c0); const l = q.length(); if (l > 1e-3 && l < 0.5 && !this.on.blocked(c0.copy(eye).add(q))) eye.add(q); }
      }
    }
    if (this.on.sea > -Infinity && (this.swimming || this.dip > 0.01)) {
      // The camera keeps to the side of the surface that the head is on.
      const h = this.on.height(eye), dive = this.swimming && this.under > 0.12;
      this.dip += ((this.swimming ? 1 : 0) - this.dip) * damp(5, dt);
      const want = !this.third || this.squeezed ? 0 : dive ? Math.min(0, -0.42 - h) : this.swimming ? Math.max(0, 0.3 - h) : 0;
      this.nudge += (want - this.nudge) * (dt > 0 ? damp(7, dt) : 1);
      this.on.setHeight(eye, h + this.nudge);
    }
    pos.copy(eye).applyQuaternion(this.on.quat).add(this.on.pos);
    lookQuat(f, up, quat);
    quat.premultiply(this.on.quat);
  }
}
