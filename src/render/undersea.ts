import * as THREE from 'three';
import type { OceanDef } from '../universe/types';

/**
 * What a planet's sea does to light, worked out from the two things known about it: its colour and what it swallows. Used by the
 * composite (shaders/under.ts), by everything lit under water (`uSea` in lit.ts) and by whatever drifts about in it.
 */
export interface Optics { /** Lost along a line of sight, per metre. */ beam: [number, number, number]; /** Lost by daylight on its way down. */ down: [number, number, number]; /** What comes back out of the haze. */ scatter: [number, number, number] }
const known = new WeakMap<OceanDef, Optics>();
export function optics(o: OceanDef): Optics {
  let r = known.get(o);
  if (r) return r;
  const c = o.color, top = Math.max(...c, 1e-3), f = <T>(g: (i: 0 | 1 | 2) => T) => [g(0), g(1), g(2)] as [T, T, T];
  r = {
    beam: f((i) => o.absorb[i]! * 0.6 + 0.014), down: f((i) => o.absorb[i]! * 0.2 + 0.0035),
    // Its own colour at full strength, washed out a little the way milk is.
    scatter: f((i) => 0.23 * Math.pow(c[i]! / top, 0.72) + 0.012),
  };
  known.set(o, r);
  return r;
}

export const seaUniforms = (o?: OceanDef | null) => {
  const q = o ? optics(o) : null, v = (l?: readonly number[]) => ({ value: new THREE.Vector3(...((l ?? [0.1, 0.1, 0.1]) as [number, number, number])) });
  return {
    uBeamC: v(q?.beam), uDownK: v(q?.down), uScat: v(q?.scatter),
    uBed: { value: 0 }, uPing: { value: new THREE.Vector3() }, uTorch: { value: new THREE.Vector4() }, uTorchD: { value: new THREE.Vector4(0, 0, -1, 0.9) }, uFlat: { value: new THREE.Matrix3() }, uFlatAt: { value: new THREE.Vector2() },
  };
};

/**
 * A level grid under the camera that does not move with it, for patterns that belong to the water. Planets are far too big for one
 * number to say where on them a ripple is, so the grid is laid again every couple of kilometres, where nobody will notice.
 */
export class SeaFrame {
  private at = new THREE.Vector3(1e12, 0, 0); private e = new THREE.Vector3(); private u = new THREE.Vector3(); private n = new THREE.Vector3(); private a = new THREE.Vector3(); private q = new THREE.Vector3();
  follow(local: THREE.Vector3, quat: THREE.Quaternion, u: { uFlat: { value: THREE.Matrix3 }; uFlatAt: { value: THREE.Vector2 } }) {
    if (local.distanceToSquared(this.at) > 3000 * 3000) {
      this.at.copy(local); this.u.copy(local).normalize();
      this.e.set(0, 1, 0); if (Math.abs(this.u.y) > 0.9) this.e.set(1, 0, 0);
      this.e.cross(this.u).normalize(); this.n.crossVectors(this.e, this.u);
    }
    const d = this.a.copy(local).sub(this.at), row = (v: THREE.Vector3) => this.q.copy(v).applyQuaternion(quat);
    u.uFlatAt.value.set(d.dot(this.e), d.dot(this.n));
    const m = u.uFlat.value.elements;
    row(this.e); m[0] = this.q.x; m[3] = this.q.y; m[6] = this.q.z;
    row(this.u); m[1] = this.q.x; m[4] = this.q.y; m[7] = this.q.z;
    row(this.n); m[2] = this.q.x; m[5] = this.q.y; m[8] = this.q.z;
  }
}
