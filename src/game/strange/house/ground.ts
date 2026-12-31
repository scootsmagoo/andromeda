import * as THREE from 'three';
import { clamp, smoothstep, type Vec3 } from '../../../core/math';
import { F, H, UPS, WIDE, out, type Box } from './plan';
import type { Solid } from './solid';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), t0 = V(), t1 = V(), t2 = V(), t3 = V();
/** Up, as vectors. */
export const UP = UPS.map((u) => new THREE.Vector3(...u));
export const floorOf = (u: V3) => { let b = 0, m = -2; UP.forEach((q, i) => { const d = q.dot(u); if (d > m) { m = d; b = i; } }); return b; };

/** A corner that can be walked round: from floor `a` on to floor `b`, about a line `r` from both. */
export interface Bend { a: number; b: number; /** Where the two floors would meet, in the middle of the way. */ at: V3; side: V3; r: number; wide: number; /** With a carpet on. Without one it is only polish. */ open: boolean }
export const bend = (a: number, b: number, at: V3, r = F, wide = WIDE): Bend => ({ a, b, at, side: UP[a]!.clone().cross(UP[b]!), r, wide, open: false });
/** The six of the hall: number `k` is where floor `k` turns into the next. */
export const hallBends = (): Bend[] => Array.from({ length: 6 }, (_, k) => bend(k, (k + 1) % 6, new THREE.Vector3(...out(k, [-H, -H, 0]))));

/** A door between two places that are not next to each other. The passage behind it is in both, alike to the last nail, and the change is made half way along. */
export interface Pass { /** Middle of each mouth at the floor, which way is in, and which floor it stands on. */ from: V3; into: V3; fromUp: number; to: V3; onto: V3; toUp: number; long: number; open: boolean; key: string }
export const PASS = { long: 8, wide: 2.2, tall: 3.2 };

/** Which way is down for the player, and everything that follows from it. */
export class Ground {
  /** The floor they belong to. While they are half way round a corner, the last one they stood on. */
  down = 0;
  /** What is up just now: turns smoothly. */ readonly up = UP[0]!.clone();
  /** A turn that takes half a second and does not wait to be walked. */
  private turn: { from: V3; axis: V3; angle: number; t: number; to: number; a: V3; b: V3 } | null = null;
  bends: Bend[] = [];
  onTurn: (to: number) => void = () => {};
  constructor(public solid: Solid) {}
  get turning() { return !!this.turn; }

  // ---- Corners
  /** Which corner a point is in, for somebody whose floor is this. */
  private in(p: V3): Bend | null {
    for (const q of this.bends) { if (q.a !== this.down && q.b !== this.down) continue; t3.copy(p).sub(q.at); const a = t3.dot(UP[q.a]!), b = t3.dot(UP[q.b]!), s = Math.abs(t3.dot(q.side)); if (a > q.r || b > q.r || a < -0.6 || b < -0.6 || s > q.wide + 0.02) continue; const d = Math.hypot(q.r - a, q.r - b); if (d < q.r - 2.7) continue; return q; }
    return null;
  }
  /** Up at a point, for the corner it is in. */
  private lean(q: Bend, p: V3, o: V3) { t3.copy(p).sub(q.at); const a = q.r - t3.dot(UP[q.a]!), b = q.r - t3.dot(UP[q.b]!), l = Math.hypot(a, b) || 1; return o.copy(UP[q.a]!).multiplyScalar(a / l).addScaledVector(UP[q.b]!, b / l); }
  private high(q: Bend, p: V3) { t3.copy(p).sub(q.at); return q.r - Math.hypot(q.r - t3.dot(UP[q.a]!), q.r - t3.dot(UP[q.b]!)); }
  /** What both floors call nothing, shared out between them on the way round: a hall is as far from its middle on every side, a cupboard is not. */
  private base(q: Bend, p: V3) { t3.copy(p).sub(q.at); const a = Math.max(0, q.r - t3.dot(UP[q.a]!)), b = Math.max(0, q.r - t3.dot(UP[q.b]!)), k = a + b > 1e-6 ? (Math.atan2(b, a) * 2) / Math.PI : 0; return q.at.dot(UP[q.a]!) * (1 - k) + q.at.dot(UP[q.b]!) * k; }
  private round(p: V3) { const q = this.turn ? null : this.in(p); return q?.open ? q : null; }
  /** For the table, which goes round corners too: which of them, how far across it, and across which way. */
  corner(p: V3) { const q = this.round(p); return q ? { k: this.bends.indexOf(q), along: t3.copy(p).sub(q.at).dot(q.side), side: q.side } : null; }
  /** Height of the polished wood where there is no carpet, over floor `d`; -1000 where there is none. */
  private bare(p: V3, d: number): number {
    for (const q of this.bends) { if (q.a !== d && q.b !== d) continue; t3.copy(p).sub(q.at); const o = q.a === d ? q.b : q.a, w = t3.dot(UP[o]!), s = Math.abs(t3.dot(q.side)); if (w > q.r || w < -0.6 || s > q.wide + 0.3) continue; const k = q.r - Math.max(0, w); return q.at.dot(UP[d]!) + q.r - Math.sqrt(Math.max(0, q.r * q.r - k * k)); }
    return -1e3;
  }

  /** Every frame, before anybody walks: whose floor is this now? */
  step(p: V3, dt: number, feet: (p: V3) => void) {
    const t = this.turn;
    if (t) {
      t.t = Math.min(1, t.t + dt / 0.55); const k = smoothstep(0, 1, t.t); this.up.copy(t.from).applyAxisAngle(t.axis, t.angle * k).normalize(); feet(t0.lerpVectors(t.a, t.b, k)); if (t.t >= 1) { this.up.copy(UP[t.to]!); this.turn = null; }
      return;
    }
    const q = this.round(p); if (q) { this.lean(q, p, this.up); const n = this.up.dot(UP[q.a]!) > this.up.dot(UP[q.b]!) ? q.a : q.b; if (n !== this.down) { this.down = n; this.onTurn(n); } }
    else if (this.up.dot(UP[this.down]!) < 0.9999) {
      // Out of a corner in the air, or off the side of it. The rest of the way is made up at once, but not in one go.
      const u = UP[this.down]!, a = this.up.angleTo(u), s = Math.min(1, (dt * 3.4) / Math.max(a, 1e-3)); t0.copy(this.up).cross(u); if (t0.lengthSq() < 1e-8) this.up.copy(u); else this.up.applyAxisAngle(t0.normalize(), a * s).normalize();
    }
  }
  /** Makes `to` the floor, about the middle of the body, over half a second. */
  tip(to: number, p: V3, land?: V3) {
    if (this.turn || to === this.down) return; const from = this.up.clone(), u = UP[to]!, axis = from.clone().cross(u), a = from.angleTo(u); if (axis.lengthSq() < 1e-6) axis.set(from.y, from.z, from.x).cross(from); axis.normalize();
    const b = land ? land.clone() : p.clone().addScaledVector(from, 0.95).addScaledVector(u, -0.95); this.turn = { from, axis, angle: a, t: 0, to, a: p.clone(), b }; this.down = to; this.onTurn(to);
  }
  /** At once, with no turning: somewhere else altogether. */
  set(d: number) { this.turn = null; this.down = d; this.up.copy(UP[d]!); }

  // ---- What a walker asks
  upAt(p: V3, o: V3) { const q = this.round(p); return q ? this.lean(q, p, o) : o.copy(this.up); }
  height(p: V3) { if (this.turn) return 0; const q = this.round(p); return q ? this.high(q, p) + this.base(q, p) : p.dot(UP[this.down]!); }
  setHeight(p: V3, h: number) {
    if (this.turn) return; const q = this.round(p);
    if (!q) { const u = UP[this.down]!; p.addScaledVector(u, h - p.dot(u)); return; }
    this.lean(q, p, t1); p.addScaledVector(t1, h - this.base(q, p) - this.high(q, p));
  }
  floor(p: V3) { if (this.turn) return 0; const c = this.round(p); if (c) return this.base(c, p); const h = this.height(p), f = this.solid.floor(p, this.down), b = this.bare(p, this.down); return b < h + 0.8 ? Math.max(f, b) : f; }
  ceiling(p: V3) { return this.turn || this.round(p) ? Infinity : this.solid.ceiling(p, this.down); }
  collide(p: V3, r: number) {
    if (this.turn) return; const c = this.round(p);
    if (c) { const s = t2.copy(p).sub(c.at).dot(c.side), m = c.wide - 0.12 - r; if (Math.abs(s) > m) p.addScaledVector(c.side, clamp(s, -m, m) - s); return; }
    this.solid.collide(p, r, this.down);
    // The sides of a cradle, and the polish that nobody gets up.
    for (const q of this.bends) {
      t2.copy(p).sub(q.at); const a = t2.dot(UP[q.a]!), b = t2.dot(UP[q.b]!), s = t2.dot(q.side); if (a > q.r + r || b > q.r + r || a < -1 || b < -1 || Math.abs(s) > q.wide + 0.3 + r) continue; if (Math.hypot(q.r - a, q.r - b) < q.r - 1.1 && a < q.r && b < q.r) continue;
      const mine = q.a === this.down, w = mine ? b : a, u = UP[mine ? q.b : q.a]!; if (q.a !== this.down && q.b !== this.down) continue;
      if (Math.abs(s) < q.wide - 0.1) { if (!q.open && w < q.r * 0.5) p.addScaledVector(u, q.r * 0.5 - w); }
      else if (w < q.r) { const e = q.wide + 0.3 + r - Math.abs(s), g = q.r + r - w; if (g < e) p.addScaledVector(u, g); else p.addScaledVector(q.side, Math.sign(s) * e); }
    }
  }
  blocked(p: V3) {
    for (const q of this.bends) { t2.copy(p).sub(q.at); const a = t2.dot(UP[q.a]!), b = t2.dot(UP[q.b]!); if (a < q.r && b < q.r && a > 0 && b > 0 && Math.abs(t2.dot(q.side)) < q.wide + 0.3 && Math.hypot(q.r - a, q.r - b) > q.r - 0.05) return true; }
    return this.solid.blocked(p);
  }
}

/** The turn that carries one mouth of a passage on to the other, inside out: walk in at one, walk out at the other. */
export function carry(q: Pass): THREE.Matrix4 {
  const basis = (o: V3, i: V3, u: number) => new THREE.Matrix4().makeBasis(t0.copy(UP[u]!).cross(i).clone(), UP[u]!, i).setPosition(o), far = q.to.clone().addScaledVector(q.onto, q.long);
  return basis(far, q.onto.clone().negate(), q.toUp).multiply(basis(q.from, q.into, q.fromUp).invert());
}
/** The boxes of a passage from a mouth, inwards. `leaf` is the far door, which is only painted on. */
export function tunnel(at: V3, into: V3, up: number, long = PASS.long, wide = PASS.wide, tall = PASS.tall): Box[] {
  const u = UP[up]!, s = u.clone().cross(into), T = 0.4, mk = (s0: number, s1: number, h0: number, h1: number, d0: number, d1: number): Box => { const p = [[s0, h0, d0], [s1, h1, d1]].map(([a, h, d]) => at.clone().addScaledVector(s, a!).addScaledVector(u, h!).addScaledVector(into, d!).toArray()); return { a: [0, 1, 2].map((i) => Math.min(p[0]![i]!, p[1]![i]!)) as Vec3, b: [0, 1, 2].map((i) => Math.max(p[0]![i]!, p[1]![i]!)) as Vec3 }; }, w = wide / 2;
  return [mk(-w - T, w + T, -T, 0, 0, long), mk(-w - T, w + T, tall, tall + T, 0, long), mk(-w - T, -w, 0, tall, 0, long), mk(w, w + T, 0, tall, 0, long), mk(-w, w, 0, tall, long, long + T)];
}
