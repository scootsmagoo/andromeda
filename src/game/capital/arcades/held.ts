import * as THREE from 'three';
import { goodGeo } from '../../../render/capital/shoproom';
import { thingMat } from '../../../render/things';
import type { LitUniforms } from '../../../render/lit';
import type { Good } from '../../../universe/goods';
import type { Ctx } from '../../field';
import type { Live } from '../../steads/layers/nightlife/club';
import { film } from '../../steads/layers/nightlife/club';
import { dress } from '../../wares';
import type { Counter } from '../shop';

/** A thing taken up to be looked at, where there is no room to ask for it: before the eye, turning. In a hall with many shops, or in the street. */
const eye = new THREE.Vector3(), to = new THREE.Vector3(), q = new THREE.Quaternion();
export class Held {
  private m: THREE.Mesh | null = null; private big = 1; private s = 1; private spin = 0;
  /** `on`: what the eye's place is worked out against, and what the thing is hung in. */
  constructor(private c: Ctx, private on: { pos: THREE.Vector3; quat: THREE.Quaternion }, private root: THREE.Object3D, private lit: LitUniforms) {}
  take(g: Good | null) { this.m?.removeFromParent(); this.m = null; if (!g) return; const e = goodGeo(g); if (!e.boundingBox) e.computeBoundingBox(); const b = e.boundingBox!, n = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); this.s = Math.min(2.3, Math.max(1, 0.3 / n)); this.big = n * this.s; this.m = new THREE.Mesh(e, thingMat(this.c.world, this.lit).mat); this.m.scale.setScalar(this.s); this.spin = -0.6; this.root.add(this.m); this.step(1); }
  step(dt: number) { const m = this.m; if (!m) return; if (!this.c.talk.isOpen && dt < 1) { this.take(null); return; } this.spin += dt < 1 ? dt * 0.9 : 0; q.copy(this.on.quat).invert(); eye.copy(this.c.cam).sub(this.on.pos).applyQuaternion(q); to.copy(this.c.look).applyQuaternion(q); const far = Math.max(0.62, this.big * 1.55) + (this.c.walker?.third ? 0.5 : 0); m.position.copy(eye).addScaledVector(to, far); const up = this.c.room ? to.set(0, 1, 0) : to.copy(eye).normalize(); m.position.addScaledVector(up, -this.big * 0.42 + 0.06); m.quaternion.setFromUnitVectors(Y, up).multiply(q.setFromAxisAngle(Y, this.spin)); }
  dispose() { this.take(null); }
}
const Y = new THREE.Vector3(0, 1, 0), fr = new THREE.Vector3(), at = new THREE.Vector3();
/** A glass to see oneself in, wherever one stands in a room: the camera goes round in front for as long as it takes. */
export function glass(c: Ctx, h: Live): Counter['mirror'] & { tick(): void } {
  let on = false; const f = ((id: string | null) => { on = !!id; h.busy = on; if (on && c.walker) c.walker.third = true; }) as Counter['mirror'] & { tick(): void };
  h.camera = (pos, quat) => { const w = c.walker; if (!on || !w) return null; const t = c.time * 0.5; film(c, pos, quat, fr.copy(w.pos).addScaledVector(w.facing, 1.9 + 0.15 * Math.sin(t)).add(at.set(0, 1.5, 0)), at.copy(w.pos).setY(w.pos.y + 1.1)); return 52; };
  f.tick = () => { if (on && !c.talk.isOpen) { f(null); dress(c); } }; return f;
}
