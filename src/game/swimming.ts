import * as THREE from 'three';
import { clamp, saturate, smoothstep } from '../core/math';

/**
 * How a body moves in water: numbers only, so that whoever swims (the player, a sled, a ship that has come down on the sea) goes by
 * the same rules. Heights are metres over the datum, which is where the sea stands.
 */
type V3 = THREE.Vector3;
export const SWIM = {
  /** Metres a second: with the arms, and with the jetpack for a propeller. */ pace: 2.9, rush: 5.6,
  /** How far the feet hang under a head that is out of the water. */ float: 1.35,
  /** Middle of a swimmer, over the feet: what they turn about. */ middle: 1.05,
  /** Highest ledge somebody can haul themselves out onto, over the water. */ ledge: 1.35,
};

/** What time it is for the waves. One sea, one clock: a swimmer beside a ship goes up when she does. */
export const sea = { t: 0 };
/** The sea going up and down, metres, at a place in planet axes. `wave` is the planet's own idea of how rough it is. */
export function swell(p: V3, time: number, wave: number): number {
  return wave * (0.13 * Math.sin(p.x * 0.31 + p.z * 0.22 - time * 1.25) + 0.09 * Math.sin(p.y * 0.27 - p.x * 0.19 + time * 0.83) + 0.05 * Math.sin((p.z - p.y) * 0.61 + time * 2.1));
}
/** To and fro under the waves, less and less of it with depth. Metres a second along the ground. */
export function surge(p: V3, up: V3, deep: number, time: number, wave: number, out: V3): V3 {
  const k = wave * 0.34 * Math.exp(-Math.max(0, deep) / 7);
  out.set(Math.sin(time * 0.8 + p.y * 0.05), Math.sin(time * 0.63 + p.z * 0.04 + 2), Math.sin(time * 0.71 + p.x * 0.05 + 4)).multiplyScalar(k);
  return out.addScaledVector(up, -out.dot(up));
}

export interface Stroke {
  /** Units: where they look, to their right, and up. */ ahead: V3; right: V3; up: V3;
  /** Forward, sideways and up, each -1 to 1. */ z: number; x: number; lift: number; rush: boolean;
  /** Metres the feet are below where they would float. Less than nothing is out of the water. */ deep: number;
  gravity: number; /** Of an ordinary swimmer. */ pace?: number;
}
const w = new THREE.Vector3();
/** One moment's swimming: changes `v`, metres a second. Returns how hard they are trying, 0 to 1. */
export function stroke(v: V3, s: Stroke, dt: number): number {
  const top = s.deep < 0.35, want = w.copy(s.ahead).multiplyScalar(s.z).addScaledVector(s.right, s.x);
  // Nobody means to dive by glancing at their feet.
  if (top) { const u = want.dot(s.up); if (u > 0 || u > -0.45) want.addScaledVector(s.up, -u); }
  want.addScaledVector(s.up, top && s.lift > 0 ? 0 : s.lift);
  if (want.lengthSq() > 1) want.normalize();
  const try1 = want.length(), down = want.dot(s.up) < -0.05;
  want.multiplyScalar((s.pace ?? 1) * (s.rush ? SWIM.rush : SWIM.pace) * (s.z < 0 ? 0.7 : 1));
  // Water gives way slowly when pushed, and takes speed back in its own time: more of it the faster one goes.
  const fast = v.length(), k = try1 > 0.05 ? 2.5 : 0.75;
  v.lerp(want, 1 - Math.exp(-k * dt));
  if (fast > 6) v.multiplyScalar(1 / (1 + 0.42 * (fast - 6) * dt));
  const vy = v.dot(s.up);
  let a = 0;
  // Near the top one bobs, and out of it one weighs something.
  if (s.deep < 0) a = -s.gravity * saturate(-s.deep / 0.45) - vy * 1.6 * saturate(-s.deep / 0.2);
  else if (!down) a = (clamp(s.deep, 0, 0.9) * 7 - vy * 2.6) * (1 - smoothstep(0.35, 1.5, s.deep));
  v.addScaledVector(s.up, a * dt);
  return try1;
}
