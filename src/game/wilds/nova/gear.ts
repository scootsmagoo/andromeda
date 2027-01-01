import * as THREE from 'three';
import { clamp, saturate, smoothstep } from '../../../core/math';
import { Bang } from '../../../render/wilds/nova-bang';
import { GiftSound } from '../../strange/gifts-sound';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { blown } from './plan';

/** Seconds it takes to swell, and to fall in; how fast the blast runs, metres a second, and how far. */
const SWELL = 1.05, FALL = 0.16, RUN = 1700, FAR = 2700, AHEAD = 130, OVER = SWELL + FALL + FAR / RUN + 1.6;
const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), NIL = new THREE.Vector3();

/** Ships in traffic go by sums of their own, in the axes of whatever world is near, and where they are is worked out from those: so that is what has to be pushed. */
type Flown = Foe & { p?: THREE.Vector3; v?: THREE.Vector3; body?: { quat: THREE.Quaternion } | null };
function shove(f: Flown, way: THREE.Vector3, v: number, dt: number) { const own = f.p && f.v, d = b.copy(way); if (own && f.body) d.applyQuaternion(q.copy(f.body.quat).invert()); const at = own ? f.p! : f.pos, vel = own ? f.v! : f.vel, out = vel.dot(d); at.addScaledVector(d, v * dt * 0.6); if (out < v * 0.5) vel.addScaledVector(d, v * 0.5 - out); }

/** The small bang: a star of their own, for about a second. */
class Small implements GearWork {
  private t = 0; private b: Bang; private s: GiftSound; private hit = new Map<string, number>(); private went = false; private heart = 0;
  constructor(c: GearCtx) { this.b = new Bang(c.world); this.s = new GiftSound(c.audio); this.carry(c); this.b.n.set(0, 1, 0).applyQuaternion(c.flight.quat).addScaledVector(a.set(1, 0, 0).applyQuaternion(c.flight.quat), 0.25).normalize(); this.s.tone(70, 420, SWELL, 0.3, { type: 'triangle', soft: SWELL * 0.8 }); this.s.air(200, 2600, SWELL, 0.3, { soft: SWELL * 0.8 }); }
  private carry(c: GearCtx) { this.b.at.copy(c.here).addScaledVector(a.set(0, 0.1, -1).applyQuaternion(c.flight.quat), AHEAD + c.me.radius * 2); }
  left() { return 1 - saturate(this.t / OVER); }
  step(dt: number, c: GearCtx) {
    const b = this.b, u = b.u, t = (this.t += dt); u.uTime.value = t; u.uFlash.value *= Math.exp(-dt * 4.5); const s = t - SWELL - FALL;
    if (s < 0) { this.carry(c); const k = saturate(t / SWELL), in_ = saturate((t - SWELL) / FALL); u.uStar.value = 34 * (1 - (1 - k) ** 2.4) * (1 + 0.07 * Math.sin(t * 26) * k) * (1 - 0.97 * in_ ** 2); u.uFlash.value = 0.05 * k + 0.5 * in_; if ((this.heart -= dt) < 0) { this.heart = 0.26 - 0.1 * k; c.shake(0.06 + 0.12 * k); } b.look(); return true; }
    if (!this.went) { this.went = true; u.uStar.value = 0; u.uFlash.value = 3; c.ord.blast(b.at, NIL, 20, 0); c.shake(1); this.s.tone(120, 22, 2, 0.8, { soft: 0.004, wet: 0.4 }); this.s.air(3200, 90, 1.7, 0.7, { soft: 0.004, q: 0.5 }); }
    const r = RUN * s, last = saturate(r / FAR); u.uShell.value = Math.min(r, FAR * 1.1); u.uRing.value = Math.min(r * 1.16, FAR * 1.28); u.uFade.value = (1 - smoothstep(0.35, 1, last)) * 1.5; b.look();
    for (const f of c.foes) {
      if (!f.hostile || f.hull <= 0) continue; const l = a.copy(f.pos).sub(b.at).length(), was = this.hit.get(f.id); a.divideScalar(Math.max(l, 1)); if (was === undefined) { if (last >= 1 || l - f.radius > r) continue; this.hit.set(f.id, s); c.harm(f, 25 + 120 * clamp(1 - l / FAR, 0, 1), f.pos); c.ord.blast(f.pos, f.vel, Math.min(f.radius, 24) * 0.5, 0); }
      // Whoever is flying it will want to stop. They cannot, for a while.
      else { const k = 1 - smoothstep(0, 1.5, s - was); if (k > 0) { shove(f, a, blown(0, f.radius, FAR) * k, dt); } }
    }
    if (last < 1) c.ord.drawIn(b.at, Math.min(r + 60, FAR), -5200 * (1 - 0.6 * last), 0, dt, c.me.id);
    return t < OVER;
  }
  /** What goes off in their face goes round their own ship. */
  ward() { return this.went && this.t < SWELL + FALL + 0.5 ? 0 : 1; }
  end() { this.b.dispose(); this.s.dispose(); }
}
const gear: Gear = { start: (c) => (c.flight.mode !== 'fly' ? 'Come out of pulse first' : new Small(c)) };
export default gear;
