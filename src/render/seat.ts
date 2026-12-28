import * as THREE from 'three';
import type { PlanetBody } from './planet';

const a = new THREE.Vector3();
/**
 * A patch of planet to lay things out on: metres, x and z along the ground, y above the middle of the patch. The ground
 * curves away under it by a hair, and `local` and `global` allow for that.
 */
export class Seat {
  /** Planet axes. */
  readonly origin = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  private inv = new THREE.Quaternion();
  /** Metres from the middle of the planet to y 0. */
  readonly level: number;
  constructor(readonly body: PlanetBody, dir: THREE.Vector3, readonly h: number, turn = 0) {
    this.level = body.def.radius + h;
    this.origin.copy(dir).setLength(this.level);
    const up = a.copy(dir).normalize().clone(), x = new THREE.Vector3(0, 1, 0);
    if (Math.abs(up.y) > 0.9) x.set(1, 0, 0);
    x.cross(up).normalize().applyAxisAngle(up, turn);
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up)));
    this.inv.copy(this.quat).invert();
  }
  local(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const l = p.length();
    out.copy(p).multiplyScalar(this.level / l).sub(this.origin).applyQuaternion(this.inv);
    out.y = l - this.level;
    return out;
  }
  global(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 { return out.set(x, 0, z).applyQuaternion(this.quat).add(this.origin).setLength(this.level + y); }
  dirLocal(d: THREE.Vector3, out: THREE.Vector3) { return out.copy(d).applyQuaternion(this.inv); }
  dirGlobal(d: THREE.Vector3, out: THREE.Vector3) { return out.copy(d).applyQuaternion(this.quat); }
  /** Height of the bare ground at a spot, patch metres. */
  ground = (x: number, z: number): number => this.body.heightAt(this.global(x, 0, z, a).normalize()) - this.h;
}
