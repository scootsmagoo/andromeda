import * as THREE from 'three';
import { Ring } from '../../../render/wilds/ring';
import type { WildCtx, Wonder } from '../kit';
/** How it lies: open toward whoever comes to it by the usual way, so that the far side of the land is the first thing they see. */
function lie(c: WildCtx, q: THREE.Quaternion) {
  const to = c.here.clone().sub(c.at).normalize(), side = new THREE.Vector3(0, 1, 0).cross(to).normalize(), up = to.clone().cross(side), y = up.multiplyScalar(Math.cos(0.42)).addScaledVector(to, Math.sin(0.42)).applyAxisAngle(to, 0.2).normalize(), x = to.clone().addScaledVector(y, -to.dot(y)).normalize();
  return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
class Hoop implements Wonder { readonly ring: Ring; constructor(private c: WildCtx) { this.ring = new Ring(c.world, c.at); const w = c.world, p = w.planets.find((o) => o.def.id === c.spot.planet) ?? w.planets[0]!, out = c.at.clone().sub(p.pos).normalize(); void out; const q = new THREE.Quaternion(); this.ring.face(lie(c, q)); } get ready() { return this.ring.ready; } update(dt: number) { this.ring.tick(); this.ring.update(dt, this.c.cam); } dispose() { this.ring.dispose(); } }
export default (c: WildCtx) => new Hoop(c);
