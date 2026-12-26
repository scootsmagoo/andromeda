import * as THREE from 'three';
import { clamp, lerp, saturate, smoothstep } from '../core/math';
import { SMALL_ARM, type ArmId } from '../universe/smallarms';
import { reloadCurve, type ArmPoints } from './sidearms';

/** Arms round a gun: where it is held, and how two bones get a hand to it. Used from outside and from behind the eyes. */

export interface Seat { pos: THREE.Vector3; quat: THREE.Quaternion }
export const seat = (): Seat => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion() });
export const mixSeat = (a: Seat, b: Seat, t: number) => { a.pos.lerp(b.pos, t); a.quat.slerp(b.quat, t); return a; };
const eu = new THREE.Euler(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), qt = new THREE.Quaternion(), qf = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
export const setSeat = (s: Seat, x: number, y: number, z: number, pitch: number, yaw: number, roll = 0) => { s.pos.set(x, y, z); s.quat.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')); return s; };

/** Height of the shoulders everything turns about, and of the eyes. */
const PIVOT = 1.4, EYES = 1.59;

const low = seat(), run = seat(), hip = seat(), aim = seat();
export interface Stance { id: ArmId; at: ArmPoints; /** Which way we look, against the body. */ yaw: number; pitch: number; /** 0..1 each. */ aim: number; hip: number; run: number; kick: number; reload: number; /** Stride phase as sine, and its double beat. */ swing: number; beat: number; breath: number }
/** Where the gun is in a body standing at the origin and facing -Z. */
export function carry(s: Stance, out: Seat): Seat {
  const two = SMALL_ARM[s.id].hands === 2, p = s.at;
  if (two) {
    setSeat(low, 0.16, 1.1 + s.breath * 0.004, -0.17, -0.5, 0.72, 0.1);
    setSeat(run, 0.15 + s.swing * 0.03, 1.12 + s.beat * 0.018, -0.2, -0.22 + s.beat * 0.04, 0.95 + s.swing * 0.12, 0.2);
    setSeat(hip, 0.19, -0.23, -0.17, 0, 0.02, 0);
    setSeat(aim, 0.07 - p.sight.x, EYES - PIVOT - p.sight.y, -0.05 - Math.min(p.butt.z, 0.3), 0, 0, 0);
  } else {
    setSeat(low, 0.235, 0.97 + s.breath * 0.003, -0.15, -1.0, 0.12, 0);
    setSeat(run, 0.25, 1.06 + s.beat * 0.02, -0.14 - s.swing * 0.14, -0.35 + s.swing * 0.35, 0.15, 0);
    setSeat(hip, 0.16, -0.17, -0.36, 0, 0.03, 0);
    setSeat(aim, 0.035, EYES - PIVOT - p.sight.y, -0.45, 0, 0, 0);
  }
  mixSeat(low, run, s.run);
  // Raised, it goes round the shoulders with the look.
  const up = Math.max(s.hip, s.aim);
  mixSeat(hip, aim, up > 0 ? s.aim / up : 0);
  q.setFromEuler(eu.set(s.pitch, s.yaw, 0, 'YXZ'));
  hip.pos.applyQuaternion(q);
  hip.pos.y += PIVOT;
  hip.quat.premultiply(q);
  mixSeat(low, hip, smoothstep(0, 1, up));
  const t = reloadCurve(s.reload), down = s.reload > 0 ? smoothstep(0, 0.14, s.reload) * (1 - smoothstep(0.84, 1, s.reload)) : 0;
  out.pos.copy(low.pos);
  out.quat.copy(low.quat);
  out.quat.multiply(q.setFromEuler(eu.set(0.28 * down + 0.13 * s.kick - 0.12 * t.rack, 0.25 * down, 0.55 * down, 'YXZ')));
  out.pos.y -= 0.07 * down;
  out.pos.add(a.set(0, 0.01 * s.kick, 0.055 * s.kick).applyQuaternion(out.quat));
  return out;
}

/** The right wrist behind the grip; the left under the barrel, or wherever a reload has sent it. `belt` is where spares are kept. */
export function wrists(gun: Seat, at: ArmPoints, reload: number, belt: THREE.Vector3, right: Seat, left: Seat) {
  // Fingers run forward round the grip, palm inwards, thumb on top.
  b.set(0.46, 0.17, 0.87).normalize();
  c.set(0, -1, 0.2).addScaledVector(b, -c.dot(b)).normalize();
  m.makeBasis(a.copy(b).cross(c), b, c);
  right.quat.setFromRotationMatrix(m).premultiply(gun.quat);
  right.pos.set(-0.031, -0.066, 0).applyQuaternion(right.quat).negate().add(gun.pos);
  // The left hand's palm is its own +X.
  b.copy(at.fingers).negate();
  c.copy(at.palm).cross(b);
  m.makeBasis(at.palm, b, c);
  left.quat.setFromRotationMatrix(m).premultiply(gun.quat);
  const t = reloadCurve(reload);
  a.copy(at.fore).lerp(b.copy(at.mag).add(c.set(0, -0.05, 0)), Math.max(t.mag, t.belt)).applyQuaternion(gun.quat).add(gun.pos).lerp(belt, t.belt);
  left.pos.set(0.02, -0.07, 0).applyQuaternion(left.quat).negate().add(a);
  return t;
}

export interface Elbow { upper: THREE.Quaternion; fore: THREE.Quaternion; hand: THREE.Quaternion }
export const elbow = (): Elbow => ({ upper: new THREE.Quaternion(), fore: new THREE.Quaternion(), hand: new THREE.Quaternion() });
/** Two bones from a shoulder to a wrist, elbow towards `pole`. Limbs hang along their own -Y and fold about X. `parent` is the chest. */
export function reachFor(shoulder: THREE.Vector3, wrist: Seat, pole: THREE.Vector3, L1: number, L2: number, parent: THREE.Quaternion, out: Elbow) {
  a.copy(wrist.pos).sub(shoulder);
  const len = clamp(a.length(), Math.abs(L1 - L2) + 0.03, (L1 + L2) * 0.998);
  a.normalize();
  const al = Math.acos(clamp((L1 * L1 + len * len - L2 * L2) / (2 * L1 * len), -1, 1)), bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - len * len) / (2 * L1 * L2), -1, 1));
  b.copy(pole).addScaledVector(a, -pole.dot(a)).normalize();
  // The upper arm leans from the straight line towards the pole; the hinge is square to both.
  d.copy(a).multiplyScalar(Math.cos(al)).addScaledVector(b, Math.sin(al));
  c.copy(b).cross(a).normalize();
  b.copy(d).negate();
  m.makeBasis(c, b, a.copy(c).cross(b));
  q.setFromRotationMatrix(m);
  out.upper.copy(parent).invert().multiply(q);
  out.fore.setFromAxisAngle(X, bend);
  // Wrists do not twist: forearms do.
  r.copy(q).multiply(out.fore).invert().multiply(wrist.quat);
  const twist = 2 * Math.atan2(r.y, r.w), tw = twist > Math.PI ? twist - 2 * Math.PI : twist < -Math.PI ? twist + 2 * Math.PI : twist;
  qt.setFromAxisAngle(Y, tw * 0.6);
  out.fore.multiply(qt);
  qf.copy(q).multiply(out.fore);
  out.hand.copy(qf.invert()).multiply(wrist.quat);
}
/** Slides a hand back along the gun until the arm is long enough. */
export function shorten(shoulder: THREE.Vector3, wrist: THREE.Vector3, gun: Seat, most: number) {
  if (wrist.distanceTo(shoulder) <= most) return;
  a.set(0, 0, 1).applyQuaternion(gun.quat);
  b.copy(wrist).sub(shoulder);
  const k = b.dot(a), disc = k * k - (b.lengthSq() - most * most);
  wrist.addScaledVector(a, Math.min(disc > 0 ? -k - Math.sqrt(disc) : -k, 0.3));
}
/** How far the slide is back, for a kick that dies away from 1. */
export const slideBack = (kick: number) => saturate(kick * 1.6) * lerp(1, 0.9, kick);
