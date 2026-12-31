import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { lookQuat } from './flight';

/** What the view needs to know about the ship for one frame. */
export interface Ride {
  pos: THREE.Vector3; quat: THREE.Quaternion; vel: THREE.Vector3;
  /** Under way, rather than parked, docking or being shown off. */
  free: boolean; parked: boolean;
  boost: number; pulse: number;
  /** Shrinks the distance indoors. */
  near: number;
  stick: { x: number; y: number };
  /** From the fight: how hard the guns push, and which way the last blow did, system axes. */
  recoil: number; jolt: THREE.Vector3;
}
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e = new THREE.Euler();

/** How much further back and up than drawn she is seen from in flight, so that her roof stays out of the way of the guns. */
const BACK = 1.06, UP = 1.32;
/** Radians the view looks into a turn for each radian a second of it, and the most it will. */
const AHEAD = 0.045, MOST = 0.07;
/** Radians the ship may swing across the frame, and dip. Upward it is hardly let: that is where the target is. */
const SWING = 0.12, DIP = 0.1, RISE = 0.035;

/**
 * Where the eye goes on a ship, outside and in. The view always follows the nose: what lags is the ship, which
 * swings about in front of it. Nothing in here can move the aim, and the marks are drawn from wherever it ends up.
 */
export class ShipCam {
  /** Which way "behind the ship" is, easing after the ship itself. */
  readonly quat = new THREE.Quaternion();
  dist = 24; orbit = 0; tilt = 0;
  private flying = 0;
  /** Turning, radians a second in ship axes, eased. */
  readonly turn = V();
  private was = new THREE.Quaternion();
  private vel = V();
  /** Metres the head has been pushed, ship axes. */
  readonly head = V();

  /** Call once a frame, whichever view is up, so that a change of view has nothing to catch up on. */
  watch(dt: number, s: Ride) {
    if (dt <= 0) { this.was.copy(s.quat); this.vel.copy(s.vel); this.turn.set(0, 0, 0); this.head.set(0, 0, 0); this.flying = s.free ? 1 : 0; return; }
    q0.copy(this.was).invert().multiply(s.quat); this.was.copy(s.quat);
    if (q0.w < 0) q0.set(-q0.x, -q0.y, -q0.z, -q0.w);
    a.set(q0.x, q0.y, q0.z).multiplyScalar(2 / dt);
    // Nobody turns that fast: she was put somewhere else.
    if (a.length() > 5) a.set(0, 0, 0);
    this.turn.lerp(a, damp(11, dt));
    // A pilot's head goes the way the ship did not: a few centimetres of it.
    b.copy(s.vel).sub(this.vel).divideScalar(dt).applyQuaternion(q1.copy(s.quat).invert()); this.vel.copy(s.vel);
    const l = b.length(); if (l > 4000) b.set(0, 0, 0); else b.multiplyScalar(1 / (l + 260));
    this.head.lerp(b.set(-b.x * 0.035, -b.y * 0.03, -b.z * 0.06), damp(6, dt));
    this.flying += ((s.free ? 1 : 0) - this.flying) * damp(4, dt);
  }

  /** From the seat. */
  seat(eye: THREE.Vector3, s: Ride, pos: THREE.Vector3, quat: THREE.Quaternion) {
    c.copy(eye).add(this.head); c.z += s.recoil * 0.035;
    b.copy(s.jolt).applyQuaternion(q1.copy(s.quat).invert());
    c.addScaledVector(b, 0.03);
    pos.copy(c).applyQuaternion(s.quat).add(s.pos);
    // The head turns a shade before the ship does.
    quat.copy(s.quat).multiply(q0.setFromEuler(e.set(clamp(this.turn.x * 0.016, -0.02, 0.02) + s.recoil * 0.0045 - b.z * 0.008, clamp(this.turn.y * 0.022, -0.03, 0.03) - b.x * 0.01, -b.x * 0.016, 'YXZ')));
  }

  /** From behind. Returns true if somebody parked is walking the view round her. */
  chase(dt: number, chase: { dist: number; height: number }, s: Ride, pos: THREE.Vector3, quat: THREE.Quaternion) {
    if (dt === 0) this.quat.copy(s.quat);
    // The planet turns under the camera as well as the ship.
    this.quat.slerp(s.quat, damp(5.5 + 3.5 * this.flying, dt));
    this.orbit += ((s.parked ? s.stick.x * 2.4 + 0.5 : 0) - this.orbit) * damp(2, dt);
    this.tilt += ((s.parked ? 0.12 + s.stick.y * 0.35 : 0) - this.tilt) * damp(2, dt);
    const k = chase.dist / 22, w = this.flying, far = 1 + (BACK - 1) * w, up = 1 + (UP - 1) * w;
    this.dist = Math.max(this.dist, chase.dist * 0.5);
    this.dist += ((chase.dist * far + (s.boost * 5 + s.pulse * 8) * k) * s.near - this.dist) * damp(2.5, dt);
    const q = q0.copy(this.quat).multiply(q1.setFromEuler(e.set(-this.tilt, -this.orbit, 0, 'YXZ')));
    if (w < 0.001) { pos.set(0, chase.height * s.near, this.dist).applyQuaternion(q).add(s.pos); quat.copy(q); return; }
    // How far behind the nose the camera is, in the ship's own axes, and no further than leaves the target in the clear.
    a.set(0, 0, -1).applyQuaternion(q).applyQuaternion(q1.copy(s.quat).invert());
    const yaw = Math.atan2(-a.x, -a.z), pitch = Math.atan2(a.y, Math.hypot(a.x, a.z)), Y = yaw + (clamp(yaw, -SWING, SWING) - yaw) * w, P = pitch + (clamp(pitch, -DIP, RISE) - pitch) * w;
    pos.set(0, chase.height * up * s.near, this.dist + s.recoil * 0.55 * k).applyQuaternion(q1.setFromEuler(e.set(P, Y, 0, 'YXZ'))).applyQuaternion(s.quat).add(s.pos);
    pos.addScaledVector(s.jolt, 0.5 * k);
    // The view itself: along the nose and a little into the turn, with the wings coming level after the ship's do.
    a.set(0, 0, -1).applyQuaternion(q1.setFromEuler(e.set(clamp(this.turn.x * AHEAD, -MOST, MOST) + s.recoil * 0.004, clamp(this.turn.y * AHEAD, -MOST, MOST), 0, 'YXZ'))).applyQuaternion(s.quat);
    lookQuat(a, b.set(0, 1, 0).applyQuaternion(q), q1);
    quat.copy(q).slerp(q1, w);
  }
}
