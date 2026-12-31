import * as THREE from 'three';
import { Lens } from '../../../render/wilds/maw-lens';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
/** How it lies: nearly edge on to whoever comes to it by the usual way, and a little aslant. */
function lie(c: WildCtx, q: THREE.Quaternion) {
  const b = c.world.planets.find((p) => p.def.id === c.spot.planet) ?? c.world.planets[0]!, out = c.at.clone().sub(b.pos).normalize(); out.y += 0.3; out.normalize();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(out, -out.y).normalize().applyAxisAngle(out, 0.24).multiplyScalar(Math.cos(0.15)).addScaledVector(out, Math.sin(0.15)), x = out.clone().addScaledVector(up, -out.dot(up)).normalize();
  return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up)));
}
const make: WonderMaker = (c) => {
  const lens = new Lens(c.world, c.at); lie(c, lens.quat);
  return { ready: true, quat: lens.quat, update() { lens.set(c.time, { at: 0, high: 0 }, 0, 0, 0, 0.16); }, dispose() { lens.dispose(); } } as Wonder;
};
export default make;
