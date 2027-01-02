import type * as THREE from 'three';
import type { Vec3 } from '../../../core/math';
import { UPS, type Box } from './plan';

type V3 = THREE.Vector3;
/** Room to stand, knee to crown, and the most that counts as a step. */
const KNEE = 0.78, TALL = 1.75;
const AX = UPS.map((u) => (u[0] ? 0 : u[1] ? 1 : 2)), SG = UPS.map((u, i) => u[AX[i]!]!);

/** Square-cornered things to walk on, bump into and look past, whichever of six ways is down. */
export class Solid {
  private cell = 3; private lo: Vec3; private n: Vec3; private at: Uint16Array[] = []; private seen: Uint32Array; private tick = 0;
  /** Doors, wardrobes, wheels: what comes and goes. */
  readonly loose: Box[] = [];
  constructor(readonly boxes: readonly Box[]) {
    const lo: Vec3 = [1e9, 1e9, 1e9], hi: Vec3 = [-1e9, -1e9, -1e9]; for (const b of boxes) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, b.a[i]!); hi[i] = Math.max(hi[i]!, b.b[i]!); }
    this.lo = lo; this.n = [0, 1, 2].map((i) => Math.max(1, Math.ceil((hi[i]! - lo[i]!) / this.cell))) as Vec3; this.seen = new Uint32Array(boxes.length);
    const lists = new Map<number, number[]>(), C = (v: number, i: number) => Math.max(0, Math.min(this.n[i]! - 1, Math.floor((v - lo[i]!) / this.cell)));
    boxes.forEach((b, q) => { for (let x = C(b.a[0], 0); x <= C(b.b[0], 0); x++) for (let y = C(b.a[1], 1); y <= C(b.b[1], 1); y++) for (let z = C(b.a[2], 2); z <= C(b.b[2], 2); z++) { const k = this.id(x, y, z); (lists.get(k) ?? lists.set(k, []).get(k)!).push(q); } });
    for (const [k, l] of lists) this.at[k] = Uint16Array.from(l);
  }
  private id(x: number, y: number, z: number) { return (x * this.n[1]! + y) * this.n[2]! + z; }
  /** Everything that might touch a box of space, each once. */
  private each(a: Vec3, b: Vec3, f: (q: Box) => void) {
    const t = ++this.tick, c = this.cell, lo = this.lo, n = this.n, I = (v: number, i: number) => Math.floor((v - lo[i]!) / c);
    const x0 = Math.max(0, I(a[0], 0)), x1 = Math.min(n[0] - 1, I(b[0], 0)), y0 = Math.max(0, I(a[1], 1)), y1 = Math.min(n[1] - 1, I(b[1], 1)), z0 = Math.max(0, I(a[2], 2)), z1 = Math.min(n[2] - 1, I(b[2], 2));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const l = this.at[this.id(x, y, z)]; if (l) for (let i = 0; i < l.length; i++) { const q = l[i]!; if (this.seen[q] !== t) { this.seen[q] = t; f(this.boxes[q]!); } } }
    for (const q of this.loose) f(q);
  }
  private a: Vec3 = [0, 0, 0]; private b: Vec3 = [0, 0, 0];
  private span(p: V3, r: number, ax: number, from: number, to: number) { const q = [p.x, p.y, p.z]; for (let i = 0; i < 3; i++) { this.a[i] = q[i]! - r; this.b[i] = q[i]! + r; } this.a[ax] = Math.min(from, to); this.b[ax] = Math.max(from, to); }
  /** The highest thing at or just above the feet, metres along that floor's up. */
  floor(p: V3, d: number): number {
    const ax = AX[d]!, s = SG[d]!, i = (ax + 1) % 3, j = (ax + 2) % 3, P = [p.x, p.y, p.z], h = P[ax]! * s; let best = -1e3; this.span(p, 0, ax, P[ax]! + s, P[ax]! - s * 90);
    this.each(this.a, this.b, (q) => { if (P[i]! < q.a[i]! || P[i]! > q.b[i]! || P[j]! < q.a[j]! || P[j]! > q.b[j]!) return; const top = s > 0 ? q.b[ax]! : -q.a[ax]!; if (top <= h + KNEE && top > best) best = top; });
    return best;
  }
  ceiling(p: V3, d: number): number {
    const ax = AX[d]!, s = SG[d]!, i = (ax + 1) % 3, j = (ax + 2) % 3, P = [p.x, p.y, p.z], h = P[ax]! * s; let best = Infinity; this.span(p, 0, ax, P[ax]!, P[ax]! + s * 12);
    this.each(this.a, this.b, (q) => { if (P[i]! < q.a[i]! || P[i]! > q.b[i]! || P[j]! < q.a[j]! || P[j]! > q.b[j]!) return; const low = s > 0 ? q.a[ax]! : -q.b[ax]!; if (low > h + 0.9 && low < best) best = low; });
    return best;
  }
  /** Pushes somebody standing at `p` out of the walls. */
  collide(p: V3, r: number, d: number) {
    const ax = AX[d]!, s = SG[d]!, i = (ax + 1) % 3, j = (ax + 2) % 3, P = p.toArray() as Vec3, h = P[ax]! * s, lo = h + KNEE, hi = h + TALL;
    for (let k = 0; k < 3; k++) {
      let moved = false; this.span(p.fromArray(P), r, ax, lo * s, hi * s);
      this.each(this.a, this.b, (q) => {
        const top = s > 0 ? q.b[ax]! : -q.a[ax]!, low = s > 0 ? q.a[ax]! : -q.b[ax]!; if (top <= lo || low >= hi) return;
        const x = P[i]!, y = P[j]!, cx = Math.max(q.a[i]!, Math.min(q.b[i]!, x)), cy = Math.max(q.a[j]!, Math.min(q.b[j]!, y)), dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy);
        if (l >= r) return; moved = true;
        if (l > 1e-6) { P[i] = cx + (dx / l) * (r + 1e-4); P[j] = cy + (dy / l) * (r + 1e-4); return; }
        const e = [x - q.a[i]!, q.b[i]! - x, y - q.a[j]!, q.b[j]! - y], m = Math.min(...e), w = e.indexOf(m);
        if (w === 0) P[i] = q.a[i]! - r - 1e-4; else if (w === 1) P[i] = q.b[i]! + r + 1e-4; else if (w === 2) P[j] = q.a[j]! - r - 1e-4; else P[j] = q.b[j]! + r + 1e-4;
      });
      if (!moved) break;
    }
    p.fromArray(P);
  }
  /** Whether a point is inside something that cannot be seen past. */
  blocked(p: V3): boolean { this.span(p, 0, 0, p.x, p.x); let hit = false; this.each(this.a, this.b, (q) => { if (!hit && !q.thin && p.x > q.a[0] && p.x < q.b[0] && p.y > q.a[1] && p.y < q.b[1] && p.z > q.a[2] && p.z < q.b[2]) hit = true; }); return hit; }
  /** How far a line gets, for shade: `max` if nothing is in the way. */
  ray(o: Vec3, v: Vec3, max: number): number {
    // From cell to cell, as far as the first one with something in it that is hit.
    const c = this.cell, lo = this.lo, n = this.n, t = ++this.tick; let near = max;
    const I = [0, 0, 0], S = [0, 0, 0], M = [0, 0, 0], D = [0, 0, 0]; for (let i = 0; i < 3; i++) { I[i] = Math.floor((o[i]! - lo[i]!) / c); S[i] = v[i]! > 0 ? 1 : -1; const w = Math.abs(v[i]!) < 1e-9 ? 1e9 : Math.abs(1 / v[i]!); D[i] = w * c; const e = lo[i]! + (I[i]! + (S[i]! > 0 ? 1 : 0)) * c; M[i] = Math.abs(e - o[i]!) * w; }
    for (let k = 0; k < 90; k++) {
      if (I[0]! >= 0 && I[1]! >= 0 && I[2]! >= 0 && I[0]! < n[0] && I[1]! < n[1] && I[2]! < n[2]) { const l = this.at[this.id(I[0]!, I[1]!, I[2]!)]; if (l) for (let i = 0; i < l.length; i++) { const id = l[i]!; if (this.seen[id] === t) continue; this.seen[id] = t; const q = this.boxes[id]!; if (q.thin) continue; const h = hit(q, o, v); if (h < near) near = h; } }
      const m = Math.min(M[0]!, M[1]!, M[2]!); if (m > near) return near; const i = M.indexOf(m); I[i]! += S[i]!; M[i]! += D[i]!; if (m > max) break;
    }
    return near;
  }
}
/** Where a line meets a box, or a very long way off. */
export function hit(q: Box, o: Vec3, v: Vec3): number {
  let a = 1e-4, b = 1e9; for (let i = 0; i < 3; i++) { if (Math.abs(v[i]!) < 1e-9) { if (o[i]! < q.a[i]! || o[i]! > q.b[i]!) return 1e9; continue; } const w = 1 / v[i]!; let t0 = (q.a[i]! - o[i]!) * w, t1 = (q.b[i]! - o[i]!) * w; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; } if (t0 > a) a = t0; if (t1 < b) b = t1; if (a > b) return 1e9; }
  return a;
}
