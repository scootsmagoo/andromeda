import type { Walker } from '../../walker';
import { damp, smoothstep } from '../../../core/math';
import { Arc, Ball, turnTo, v, Within, type Body, type V3 } from './plan';

const a = v(), b = v(), F = v(), q = v();
/** How far apart two worlds can be and still be jumped between, and how squarely one has to look at the next, radians past its edge. */
export const LEAP = 46, SQUARE = 0.1;
/**
 * Which way is down. The nearest world's, turned over smoothly between one and the next: the ground swings round while what the player is
 * looking at stays exactly where it was, so that nobody feels it in the stomach. Leaps from world to world follow a curve and always arrive.
 */
export class Pull {
  /** What they are on, or falling to. */ cur: Body;
  /** Up, as the player has it. */ readonly up = v(0, 1, 0);
  /** What a jump would take them to, just now. */ aim: Body | null = null;
  /** On the way across. */ arc: { path: Arc; to: Body; caught: boolean; end: V3; upTo: V3; s: number } | null = null;
  g = 5.6; /** Where the feet last stood, from the middle of what they stood on. */ private foot = { on: null as Body | null, at: v() }; private air = 0; private turning = false; private level = 0; readonly was_ = v();
  /** Told when somebody sets off, lands on something new, or has to be fetched. */ on: (what: 'leap' | 'land' | 'caught', to: Body) => void = () => {};
  constructor(readonly bodies: readonly Body[], start: Body) { this.cur = start; }

  upAt(p: V3, out: V3) { return p.distanceToSquared(this.was_) < 16 ? out.copy(this.up) : this.cur.up(p, out); }
  /** Put down somewhere by other means: no swinging about. */
  settle(on: Body, p: V3) { this.cur = on; on.up(p, this.up); this.was_.copy(p); this.arc = null; this.air = 0; this.turning = false; this.foot.on = on; this.foot.at.copy(p).sub(on.c); }
  get flying() { return !!this.arc; }

  /** What is being looked at that could be jumped to. */
  private look(w: Walker, dir: V3) {
    let best: Body | null = null, near = 9; if (this.cur instanceof Within) return (this.aim = null);
    for (const o of this.bodies) {
      if (o === this.cur || !o.open || o instanceof Within || o.def.id === this.cur.def.id && !(o instanceof Ball) !== !(this.cur instanceof Ball) && o.gap(w.pos) < 3) continue;
      a.copy(o.c).sub(w.pos); const d = a.length(), gap = o.gap(w.pos); if (gap > LEAP || gap < 2) continue; const R = o instanceof Ball ? o.def.R : 0, off = Math.max(0, a.angleTo(dir) - Math.asin(Math.min(1, (R || 20) / d))); if (off > SQUARE) continue;
      const k = off * 3 + gap * 0.02 + a.angleTo(dir) * 0.3; if (k < near) { near = k; best = o; }
    }
    // Not through the ground.
    if (best) { a.copy(best.c).sub(w.pos).normalize(); if (a.dot(this.up) < -0.42) best = null; }
    return (this.aim = best);
  }
  /** Sets off for `to`, by way of nothing. */
  leap(w: Walker, to: Body, end?: V3, o: { caught?: boolean; via?: V3; pace?: number } = {}) {
    const e = end?.clone() ?? to.land(w.pos, v()); to.up(e, a); if (!o.caught && !end && to.solids.length) this.clear(to, e, a);
    e.addScaledVector(a, 0.35); const path = new Arc(w.pos, this.up, e, a, o.pace, o.via); this.arc = { path, to, caught: !!o.caught, end: e.clone().sub(to.c), upTo: a.clone(), s: 0 }; this.turning = true; w.grounded = false; this.on(o.caught ? 'caught' : 'leap', to);
  }
  /** Not on top of a tree. */
  private clear(to: Body, e: V3, u: V3) { for (let k = 0; k < 24; k++) { let bad = false; b.copy(e).sub(to.c).addScaledVector(u, 1); for (const s of to.solids) if (q.copy(b).distanceTo(s.a) < s.r + 0.9 || q.distanceTo(s.b) < s.r + 0.9) { bad = true; break; } if (!bad && (to.sea === -Infinity || to.floor(e) > to.sea || k > 14)) return; a.set(Math.sin(k * 2.4), Math.cos(k * 1.7), Math.sin(k * 3.1 + 1)).multiplyScalar(0.8 + k * 0.22); e.add(a); to.setHeight(e, 0); to.setHeight(e, Math.max(to.floor(e), to.sea)); to.up(e, u); } }

  /** Every frame, after the walker has moved. `jump`: Space went down. */
  step(dt: number, w: Walker, dir: V3, jump: boolean, free: boolean) {
    if (dt <= 0) return; const wasUp = b.copy(this.up).clone(), A = this.arc;
    if (A) {
      A.path.t = Math.min(1, A.path.t + dt / A.path.secs); const t = A.path.t, e = smoothstep(0, 1, t) * 0.35 + t * 0.65; if (t > 0.42 && this.cur !== A.to) this.cur = A.to;
      // Where it ends goes with the world it ends on.
      a.copy(A.end).add(A.to.c); A.path.at(1, q); if (a.distanceToSquared(q) > 1e-6) A.path.shift(a.sub(q));
      A.path.at(e, a); w.vel.copy(a.sub(w.pos).divideScalar(dt)); const l = w.vel.length(); if (l > 45) w.vel.multiplyScalar(45 / l); w.grounded = false; this.g = 0; this.air = 0;
      const S = smoothstep(0, 0.97, t), an = this.up.angleTo(A.upTo); turnTo(this.up, A.upTo, (an * (S - A.s)) / Math.max(1e-3, 1 - A.s), F.copy(dir).negate()); A.s = S;
      if (t >= 1 || (t > 0.8 && A.to.height(w.pos) < A.to.floor(w.pos) + 0.35)) { this.arc = null; this.level = 0.9; w.vel.copy(this.up).multiplyScalar(-3); this.on('land', A.to); }
    } else {
      const c = this.cur, h = c.height(w.pos); this.g = c.g * Math.max(0.35, c.def.R / (c.def.R + Math.max(0, h)));
      if (w.grounded || w.swimming) { this.air = 0; this.foot.on = c; this.foot.at.copy(w.pos).sub(c.c); if (free) this.look(w, dir); else this.aim = null; if (this.aim && jump) { if (w.swimming) { w.pos.addScaledVector(this.up, 0.7); w.swimming = false; } this.leap(w, this.aim); this.aim = null; } }
      else {
        this.air += dt;
        // Off the ground is as good a place to jump from as any.
        if (free) this.look(w, dir); else this.aim = null;
        if (this.aim && jump) { this.leap(w, this.aim); this.aim = null; }
        else if (this.air > 0.35) {
          let best = c, near = c.gap(w.pos) - 1.5; for (const o of this.bodies) { if (o === c || !o.open || o.def.id === c.def.id && (o instanceof Within || c instanceof Within)) continue; if (o instanceof Within) continue; const d = o.gap(w.pos); if (d < near) { near = d; best = o; } }
          if (best !== c) { this.cur = best; this.turning = true; this.on('land', best); }
          else if (near > 30 || this.air > 11) { const f = this.foot; if (f.on) this.leap(w, f.on, f.at.clone().add(f.on.c), { caught: true }); }
        }
      }
      if (!this.arc) { this.cur.up(w.pos, a); const left = turnTo(this.up, a, dt * (w.grounded || !this.turning ? 4.6 : 1.7), F.copy(dir).negate()); if (left < 0.01) { if (this.turning) this.level = Math.max(this.level, 0.5); this.turning = false; } }
    }
    if (this.turning) {
      // What they were looking at stays where it was; only the ground has moved.
      const f = w['fwd'] as V3, p = w.lookPitch; F.copy(f).addScaledVector(wasUp, -f.dot(wasUp)).normalize().multiplyScalar(Math.cos(p)).addScaledVector(wasUp, Math.sin(p));
      const want = Math.asin(Math.max(-0.997, Math.min(0.997, F.dot(this.up)))); a.copy(f).addScaledVector(this.up, -f.dot(this.up)); F.addScaledVector(this.up, -F.dot(this.up)); let yaw = 0; if (a.lengthSq() > 1e-6 && F.lengthSq() > 1e-4) { a.normalize(); F.normalize(); yaw = Math.atan2(q.copy(a).cross(F).dot(this.up), a.dot(F)); }
      this.was_.copy(w.pos); w.jolt(want - p, yaw);
    } else if (this.level > 0) { this.level -= dt; if (w.lookPitch < -0.12) w.jolt((-0.12 - w.lookPitch) * damp(4.5, dt), 0); }
    this.was_.copy(w.pos);
  }
}
