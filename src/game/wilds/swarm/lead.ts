import * as THREE from 'three';

type V3 = THREE.Vector3;
const d = new THREE.Vector3(), e = new THREE.Vector3();
/** Where somebody has been, kept a stride at a time, and asked for in metres back along the way. */
export class Trail {
  private p: V3[]; private top = 0; n = 0;
  constructor(readonly many: number, readonly stride: number) { this.p = Array.from({ length: many }, () => new THREE.Vector3()); }
  clear() { this.n = 0; }
  /** A straight one, as if they had always been coming this way. */
  lay(at: V3, dir: V3) { this.n = this.many; this.top = 0; for (let i = 0; i < this.many; i++) this.p[i]!.copy(at).addScaledVector(dir, -i * this.stride); }
  feed(at: V3) { if (this.n) { const l = this.p[this.top]!.distanceTo(at); if (l < this.stride) return; if (l > this.stride * 60) this.n = 0; } this.top = (this.top + this.many - 1) % this.many; this.n = Math.min(this.many, this.n + 1); this.p[this.top]!.copy(at); }
  at(i: number) { return this.p[(this.top + i) % this.many]!; }
  /** `now` is where they are this moment, which has not been written down yet. */
  back(now: V3, m: number, out: V3): V3 {
    if (!this.n) return out.copy(now); const first = this.at(0), l0 = first.distanceTo(now); if (m <= l0) return l0 > 1e-3 ? out.lerpVectors(now, first, m / l0) : out.copy(now); let left = m - l0;
    for (let i = 1; i < this.n; i++) { const a = this.at(i - 1), b = this.at(i), l = a.distanceTo(b); if (left <= l) return out.lerpVectors(a, b, left / Math.max(l, 1e-6)); left -= l; }
    const a = this.at(Math.max(0, this.n - 2)), b = this.at(this.n - 1); d.copy(b).sub(a); return d.lengthSq() > 1e-6 ? out.copy(b).addScaledVector(d.normalize(), left) : out.copy(b);
  }
}
/** Watches somebody fly, and knows when they have shown it something: a loop, or anything else with enough of a bend in it. */
export class Watch {
  readonly pts: V3[] = []; /** Radians turned altogether, and metres flown. */ turned = 0; long = 0; private was = new THREE.Vector3();
  constructor(readonly stride = 160, readonly most = 400) {}
  see(p: V3) {
    const n = this.pts.length, last = this.pts[n - 1]; if (!last) { this.pts.push(p.clone()); return; } const l = last.distanceTo(p); if (l < this.stride) return; d.copy(p).sub(last).divideScalar(l); if (n > 1) this.turned += Math.acos(Math.min(1, Math.max(-1, d.dot(this.was)))); this.was.copy(d); this.long += l; this.pts.push(p.clone()); if (this.pts.length > this.most) this.pts.shift();
  }
  get enough() { return this.turned > 5.2 && this.long > 1500; }
  /** 0 to 1. */ get far() { return Math.min(1, this.turned / 5.2, this.long / 1500); }
  /** The bend of it, made to fit a box so many metres across, in so many even steps. */
  fit(steps: number, wide: number, out: V3[]) {
    const P = this.pts, lo = P[0]!.clone(), hi = P[0]!.clone(); for (const p of P) { lo.min(p); hi.max(p); } const mid = lo.clone().add(hi).multiplyScalar(0.5), k = wide / Math.max(1, hi.x - lo.x, hi.y - lo.y, hi.z - lo.z);
    for (let i = 0; i < steps; i++) { const f = (i / (steps - 1)) * (P.length - 1), j = Math.min(P.length - 2, Math.floor(f)); out[i]!.lerpVectors(P[Math.max(0, j)]!, P[Math.min(P.length - 1, j + 1)]!, f - j).sub(mid).multiplyScalar(k); } return out;
  }
}
/** Nearest a point comes to a straight line between two others. */
export function off(p: V3, a: V3, b: V3) { d.copy(b).sub(a); const l = d.lengthSq(), t = l > 1e-9 ? Math.min(1, Math.max(0, e.copy(p).sub(a).dot(d) / l)) : 0; return e.copy(a).addScaledVector(d, t).distanceTo(p); }
/** Whom to go through, and in what order: the one in the sights or the nearest to straight ahead, and then always the next nearest. */
export function order<T extends { pos: V3; hull: number }>(from: V3, ahead: V3, all: readonly T[], first: T | null, reach: number, most: number): T[] {
  const left = all.filter((f) => f.hull > 0 && f.pos.distanceTo(from) < reach), out: T[] = []; if (!left.length) return out; let best = first && left.includes(first) ? first : null; if (!best) { let k = -9; for (const f of left) { const l = f.pos.distanceTo(from), q = d.copy(f.pos).sub(from).dot(ahead) / Math.max(l, 1) - l / reach; if (q > k) { k = q; best = f; } } }
  while (best && out.length < most) { const at: T = best; out.push(at); left.splice(left.indexOf(at), 1); best = null; let m = reach; for (const f of left) { const l = f.pos.distanceTo(at.pos); if (l < m) { m = l; best = f; } } } return out;
}
/** So many metres along a line of points, whose distances along it are `way`. */
export function reached(P: readonly V3[], way: readonly number[], m: number, out: V3): V3 { for (let i = 1; i < P.length; i++) if (m <= way[i]! || i === P.length - 1) return out.lerpVectors(P[i - 1]!, P[i]!, Math.min(1, Math.max(0, (m - way[i - 1]!) / Math.max(1e-6, way[i]! - way[i - 1]!)))); return out.copy(P[0]!); }
