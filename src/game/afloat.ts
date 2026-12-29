import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { sea, swell } from './swimming';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
/** How much water a ship wants under her, for each metre she stands on her legs; and how high her middle rides, likewise. */
const DRAUGHT = 1.5, RIDE = 0.4;

/** A ship that has come down on the water and stays up. Everything in planet axes. */
export class Afloat {
  readonly on: PlanetBody | null = null;
  /** Where she lies on a flat calm, and which way she points. */
  private readonly at = V(); private readonly head = V(); private heave = 0; private roll = 0; private pitch = 0;
  /** Where she is this moment. */
  readonly pos = V(); readonly quat = new THREE.Quaternion();
  /** Half her width and length, and how far under her middle the keel is. */
  readonly half = V();
  /** Is there room for her here? `h` is the bed. */
  static fits(n: PlanetBody, h: number, clearance: number) { return !!n.def.ocean && h < -Math.max(4, clearance * DRAUGHT); }
  /** What to add to the height of the sea for the feet of somebody whose legs are `clearance` long, so that she lies in it and not on it. */
  static sink(clearance: number) { return -clearance * (1 - RIDE); }

  settle(n: PlanetBody, pos: THREE.Vector3, quat: THREE.Quaternion, size: { radius: number; clearance: number }) {
    (this as { on: PlanetBody | null }).on = n; this.at.copy(pos); this.pos.copy(pos); this.quat.copy(quat); this.head.set(0, 0, -1).applyQuaternion(quat);
    this.half.set(size.radius * 0.2, size.clearance * 0.5, size.radius * 0.78); this.heave = this.roll = this.pitch = 0;
  }
  leave() { (this as { on: PlanetBody | null }).on = null; }
  /** The swell under four corners of her, and a hull's own slowness about it. */
  bob(dt: number) {
    const n = this.on; if (!n) return;
    const up = a.copy(this.at).normalize(), f = b.copy(this.head).addScaledVector(up, -this.head.dot(up)).normalize(), r = c.copy(f).cross(up), w = n.def.ocean?.wave ?? 0, L = this.half.z * 0.8, B = Math.max(this.half.x * 1.6, 2);
    const at = (x: number, z: number) => swell(m1.copy(this.at).addScaledVector(f, z).addScaledVector(r, x), sea.t, w), bow = at(0, L), aft = at(0, -L), port = at(-B, 0), star = at(B, 0), k = damp(clamp(9 / this.half.z, 0.3, 2.4), dt);
    this.heave += ((bow + aft + port + star) / 4 - this.heave) * k; this.pitch += (Math.atan2(bow - aft, L * 2) * 1.3 - this.pitch) * k; this.roll += (Math.atan2(star - port, B * 2) * 1.1 - this.roll) * k;
    this.pos.copy(this.at).addScaledVector(up, this.heave);
    m.makeBasis(r, up, f.negate()); this.quat.setFromRotationMatrix(m).multiply(q.setFromAxisAngle(X, this.pitch)).multiply(q.setFromAxisAngle(Z, this.roll));
  }
  /** Keeps a body of radius `r` whose middle is at `p` out of the hull. True if it was in the way. */
  push(p: THREE.Vector3, r: number): boolean {
    if (!this.on) return false;
    const l = a.copy(p).sub(this.pos), H = this.half; if (l.lengthSq() > (H.z + r + 4) ** 2) return false;
    l.applyQuaternion(q.copy(this.quat).invert());
    // Round at the ends and underneath, near enough.
    const x = H.x + r, y = H.y + r, z = H.z + r, k = Math.hypot(l.x / x, l.y / y, l.z / z); if (k >= 1 || k < 1e-3) return false;
    const e = b.set(l.x / x / x, l.y / y / y, l.z / z / z).normalize(), out = (1 / k - 1) * l.length();
    p.addScaledVector(e.applyQuaternion(this.quat), Math.min(out, Math.max(x, 0) * 1.2)); return true;
  }
}
const m1 = V(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
/** The player's own. There is only the one ship. */
export const afloat = new Afloat();
