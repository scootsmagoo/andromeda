import * as THREE from 'three';
import { damp, saturate, smoothstep } from '../../../core/math';
import type { Mover, UnderDeck } from '../../../render/steads/underland';
import type { Lift } from '../../../universe/underland';
import type { Ctx } from '../../field';

const a = new THREE.Vector3(), b = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
/** The striped thing on everybody's back down here: opens by itself while Space is held in the air, and goes up where the air does. */
export class Sail {
  private m: Mover; private glide = 0; private flew = 0; private lift = 0; private lit = 0; private said = false;
  constructor(private d: UnderDeck, private lifts: readonly Lift[]) { this.m = d.mover('sail'); this.m.show(false); }
  /** True while it is open. `off`: there is no room for it just now. */
  fly(dt: number, c: Ctx, feet: THREE.Vector3, off = false): boolean {
    const w = c.walker!, d = this.d, held = c.input.held('Space') && !off, high = feet.y - (d.floor(feet.x, feet.y, feet.z) ?? feet.y - 99); let open = false, up = 0; this.flew = w.grounded ? 0 : this.flew + dt;
    for (const l of this.lifts) if (feet.y > l.y0 && feet.y < l.y1 && Math.hypot(feet.x - l.x, feet.z - l.z) < l.r) up = smoothstep(l.y1, l.y1 - 6, feet.y);
    if (up > 0 && !off) { const v = w.vel.y; if (v < 9 * up) w.push(a.set(0, Math.max(w.grounded ? 3 : 0, Math.min(30 * dt + (v < 0 ? -v * damp(4, dt) : 0), 9 * up - v)), 0)); if (!this.lift) c.audio.whoosh(0.7); this.lift = 0.5; if (!this.said) { this.said = true; c.say('Warm air is carrying you up', 'Steer out of it when you are high enough'); } } else this.lift = Math.max(0, this.lift - dt);
    if (!off && !w.grounded && !w.swimming && (held || up > 0) && (high > 2.4 || up > 0) && this.flew > 0.25) { open = !w.jetting || up > 0; if (open && up <= 0) { const v = w.vel, dive = saturate(-w.lookPitch * 1.3), fall = -2.3 - dive * 9, go = 11 + dive * 11, f = w.look, k = damp(1.9, dt); if (v.y < fall) v.y += (fall - v.y) * damp(5, dt); v.x += (f.x * go - v.x) * k; v.z += (f.z * go - v.z) * k; } }
    if (open && !this.glide) c.audio.whoosh(0.5); this.glide += ((open ? 1 : 0) - this.glide) * damp(open ? 9 : 14, dt); if (this.glide < 0.02) this.glide = 0; this.m.show(this.glide > 0);
    if (this.glide > 0) { const f = w.facing; this.m.set(a.copy(feet).setY(feet.y + 3.05), Q.setFromAxisAngle(UP, Math.atan2(f.x, f.z) + Math.PI), b.set(this.glide, 0.3 + 0.7 * this.glide, this.glide)); if (this.lit-- < 0) { this.lit = 20; this.m.lit(a); } } return open;
  }
}
