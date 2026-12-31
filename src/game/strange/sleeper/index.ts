import * as THREE from 'three';
import { Giant, breath, moonLit } from '../../../render/strange/sleeper-giant';
import { SPAN, shape } from '../../../render/strange/sleeper-shape';
import type { Outside, Strange, StrangeCtx } from '../kit';
import { Asleep } from './dream';
import { SAYS, ended, pose } from './ending';
import { Sound } from './sound';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MID = V(0.46, -0.03, 0.0);
/** Which way it is lying, chosen the first time anybody comes near so that they meet the face, and kept. */
let laid: THREE.Quaternion | null = null;
/** Round lumps of it, for the ship to keep off: two ends and how thick, in the sleeper's own metres. */
const LUMPS: readonly (readonly [V3, V3, number])[] = [[V(-0.01, 0.01, 0.01), V(0.02, 0.0, 0.0), 0.105], [V(-0.02, -0.16, 0.05), V(0.08, -0.16, 0.05), 0.2], [V(0.2, 0.03, 0.03), V(0.4, -0.02, 0.08), 0.13], [V(0.4, -0.04, 0.1), V(0.75, -0.05, 0.08), 0.14], [V(0.7, 0.0, 0.05), V(0.64, 0.0, -0.33), 0.1], [V(0.64, 0.0, -0.33), V(1.05, -0.08, -0.16), 0.08], [V(0.42, 0.06, -0.15), V(0.25, -0.045, -0.27), 0.06], [V(0.1, -0.33, 0), V(1.05, -0.33, -0.05), 0.2]];
class Bed implements Outside {
  readonly enter = 'Go in at the ear'; readonly door = { pos: V(), reach: 1700 }; private giant: Giant | null = null; private lit = moonLit(); private base = V(); private q: THREE.Quaternion; private t = 0; private since = -1; private sound: Sound; private eye = V();
  constructor(c: StrangeCtx, at: V3) {
    if (!laid) { const d = c.craft.pos.clone().sub(at), up = V(0, 1, 0).applyQuaternion(c.craft.quat ?? new THREE.Quaternion()), z = d.lengthSq() > 1 ? d.normalize() : V(0, 0, 1); up.addScaledVector(z, -up.dot(z)); if (up.lengthSq() < 1e-3) up.set(z.y, z.z, z.x).addScaledVector(z, -(z.x * z.y + z.y * z.z + z.z * z.x)); up.normalize(); const y = up.multiplyScalar(0.93).addScaledVector(z, 0.36).normalize(), f = z.clone().addScaledVector(y, -z.dot(y)).normalize(); laid = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, f.clone().negate()), y, f.negate())); }
    this.q = laid; this.base.copy(MID).multiplyScalar(-SPAN).applyQuaternion(this.q).add(at); this.door.pos.copy(at); this.sound = new Sound(() => c.audio.desk);
  }
  get ready() { return !!this.giant; }
  private out(p: V3) { return p.multiplyScalar(SPAN).applyQuaternion(this.q).add(this.base); }
  update(dt: number, c: StrangeCtx) {
    const W = c.world; if (!this.giant) { const S = shape(4); if (!S) return; const G = (this.giant = new Giant(S, { lit: this.lit, detail: W.tex.detail, depth: W.pipe.depthUniforms })); G.root.quaternion.copy(this.q); G.fx.quaternion.copy(this.q); W.scene.add(G.root); W.fx.add(G.fx); this.door.pos.copy(this.out(S.ear.clone().addScaledVector(S.earOut, 0.05))); }
    const G = this.giant, e = ended(c); this.t += dt; G.root.position.copy(this.base).sub(W.camPos); G.fx.position.copy(G.root.position);
    if (e && !c.has(`seen-${e}`)) { c.done(`seen-${e}`); this.since = this.t; } const T = this.since < 0 ? 999 : this.t - this.since - 2.5; pose(G, e, Math.max(0, T)); if (this.since >= 0 && T > 0) { this.since = this.since || 0.001; if (T < dt * 1.5) { c.say(SAYS[e!][0], 'Fly round to the face to see it.'); this.sound.note(29, 0.16, 9); this.sound.note(41, 0.08, 9, 0, 'sine', 1, 0.5); } }
    this.eye.copy(W.camPos).sub(this.base).applyQuaternion(this.q.clone().invert()); G.update(dt, this.t, this.eye); G.shine(W.camera.matrixWorldInverse, this.q);
    const b = breath(this.t), near = Math.max(0, 1 - this.eye.length() / 26000); this.sound.air('breath', b.way ? 0.11 * near * Math.sin(Math.min(1, b.way > 0 ? b.u / 0.38 : (b.u - 0.42) / 0.46) * Math.PI) : 0, b.way > 0 ? 420 : 250);
  }
  gap(p: V3) { const o = p.clone().sub(this.base).applyQuaternion(this.q.clone().invert()).divideScalar(SPAN); let d = o.distanceTo(Giant.LIGHT.clone().divideScalar(SPAN)) - 430 / SPAN; for (const [a, b, r] of LUMPS) { const u = b.clone().sub(a), w = o.clone().sub(a), t = Math.max(0, Math.min(1, w.dot(u) / Math.max(u.lengthSq(), 1e-6))); d = Math.min(d, w.addScaledVector(u, -t).length() - r); } return d * SPAN; }
  dispose() { this.giant?.dispose(); this.sound.dispose(); }
}
const place: Strange = { outside: (c, at) => new Bed(c, at), realm: (c) => new Asleep(c) };
export default place;
