import * as THREE from 'three';
import { GROWN, type Falls, type Folk } from './falls';
import type { Patch } from './kerbside';
import { Rag, STEP } from './ragdoll';
import type { Walker } from './walker';

/**
 * Taking somebody by the collar or the ankles, whichever is nearer, and pulling. Only those who are in no state to object: the dead,
 * and people who are out cold and will be for a while. It is slow, it is heavy, and there is no way of doing it that looks innocent.
 */
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V();
const COLLAR = [Rag.neck, Rag.shR, Rag.shL], ANKLES = [Rag.ftR, Rag.ftL];
/** Metres of reach, how high the hands are, and seconds of being out cold left to be worth picking up. */
const REACH = 1.35, HANDS = 0.62, COLD = 3;
export interface Pile { falls: Falls; patch: Patch }

export class Haul {
  who: Folk | null = null;
  private pile: Pile | null = null; private grip: readonly number[] = COLLAR; private slip = 0; private was = V(); private v = V();
  /** The nearest who could be dragged. */
  reach(w: Walker, P: Pile): { f: Folk; ankles: boolean } | null {
    let best: Folk | null = null, bd = REACH, ankles = false;
    P.patch.to(w.pos, a);
    for (const f of P.falls.down) {
      const h = f.hit!, R = h.rag;
      if (!R || h.gone || f.scale < GROWN || (h.stage !== 'lie' && h.stage !== 'fly') || !(h.dead || h.out > COLD) || h.pos.distanceToSquared(w.pos) > 9) continue;
      for (const j of [Rag.neck, Rag.ftR, Rag.ftL]) { const l = R.at(j, b).distanceTo(a); if (l < bd) { bd = l; best = f; ankles = j !== Rag.neck; } }
    }
    return best && { f: best, ankles };
  }
  grab(g: { f: Folk; ankles: boolean }, P: Pile) { this.who = g.f; this.pile = P; this.grip = g.ankles ? ANKLES : COLLAR; this.slip = 0; this.was.setScalar(1e9); }
  drop(w: Walker | null) { if (!this.who) return; this.who = this.pile = null; if (w) w.soft = 1; }
  /** Once a frame. False on the frame they are let go of without being asked. */
  update(dt: number, w: Walker | null, P: Pile): boolean {
    const f = this.who, h = f?.hit, R = h?.rag;
    if (!f) return true;
    if (!w || w.dazed || w.swimming || P !== this.pile || !R || !h || h.gone || f.here <= 0 || (h.stage !== 'fly' && h.stage !== 'lie')) { this.drop(w); return false; }
    P.patch.to(w.pos, a); if (this.was.x > 1e8) this.was.copy(a); if (dt > 0) this.v.copy(a).sub(this.was).divideScalar(dt).clampLength(0, 4); this.was.copy(a); R.at(Rag.pelvis, b);
    // The hands go out towards whatever they are holding.
    c.copy(b).sub(a).setY(0); const l = c.length(); if (l > 0.05) c.divideScalar(l); else c.set(0, 0, 1);
    a.addScaledVector(c, 0.4); a.y += HANDS;
    const side = d.set(-c.z, 0, c.x), wide = this.grip === ANKLES ? 0.1 : 0.17, k = 1 - Math.exp(-dt * 32); let far = 0;
    R.wake(); h.out = Math.max(h.out, 2);
    const flip = R.at(this.grip[this.grip.length - 2]!, b).sub(R.at(this.grip[this.grip.length - 1]!, V0)).dot(side) < 0 ? -1 : 1;
    for (const j of this.grip) {
      const s = j === Rag.neck ? 0 : j === Rag.shR || j === Rag.ftR ? wide * flip : -wide * flip, i = j * 3, p = R.p, q = R.q;
      let x = a.x + side.x * s - p[i]!, y = a.y - p[i + 1]!, z = a.z + side.z * s - p[i + 2]!; const e = Math.hypot(x, y, z), m = e > 1e-4 ? Math.min(e * k, 4.5 * dt) / e : 0;
      far = Math.max(far, e); x *= m; y *= m; z *= m;
      // Carried, not thrown: they go at the speed of the hands and no faster.
      p[i]! += x; p[i + 1]! += y; p[i + 2]! += z; q[i] = p[i]! - this.v.x * STEP; q[i + 1] = p[i + 1]!; q[i + 2] = p[i + 2]! - this.v.z * STEP;
    }
    w.soft = Math.min(w.soft, 0.3);
    this.slip = far > 1.1 ? this.slip + dt : Math.max(0, this.slip - dt);
    if (this.slip > 0.35 || far > 2.6) { this.drop(w); return false; }
    return true;
  }
}
const V0 = V();
