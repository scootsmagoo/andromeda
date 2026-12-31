import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
const a = V(), b = V(), m = new THREE.Matrix4();

/** The place in a giant where everything is: system space to metres round the eye and back. +Y is straight up there. */
export class Site {
  /** At the cloud tops, over the middle of the eye: system space. */ readonly pos = V(); readonly quat = new THREE.Quaternion(); readonly inv = new THREE.Quaternion();
  /** The same turn as a matrix, system to here. */ readonly turn = new THREE.Matrix4();
  readonly up = V();
  constructor(readonly body: PlanetBody) {}
  /** Puts it under a direction from the middle of the world, with +X as near as can be to `east`. */
  seat(up: V3, east: V3) {
    this.up.copy(up).normalize(); a.copy(east).addScaledVector(this.up, -east.dot(this.up)); if (a.lengthSq() < 1e-6) a.set(this.up.y, this.up.z, this.up.x).cross(this.up); a.normalize();
    b.crossVectors(a, this.up); this.quat.setFromRotationMatrix(m.makeBasis(a, this.up, b)); this.inv.copy(this.quat).invert(); this.turn.makeRotationFromQuaternion(this.inv);
    this.pos.copy(this.up).multiplyScalar(this.body.def.radius).add(this.body.pos);
  }
  local(p: V3, out: V3) { return out.copy(p).sub(this.pos).applyQuaternion(this.inv); }
  world(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }
  /** Height over the cloud tops, exactly. */
  alt(p: V3) { return a.copy(p).sub(this.body.pos).length() - this.body.def.radius; }
  /** The same from local metres, near enough. */
  high(l: V3) { return l.y + (l.x * l.x + l.z * l.z) / (2 * this.body.def.radius); }
}
