import { KENNEY } from './kenney';

type P3 = readonly number[];
/** Bits of bodywork, as render/citytraffic.ts paints them. */
export const P = { Paint: 0, Glass: 1, Dark: 2, Front: 3, Rear: 4, Glow: 5, Trim: 7, Other: 8, Beacon: 9 } as const;
const sub = (a: P3, b: P3) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!], dot = (a: P3, b: P3) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, cross = (a: P3, b: P3) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: P3) => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return [a[0]! / l, a[1]! / l, a[2]! / l]; }, lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** One cross-section of a body: where it is along the car, its underside, then half widths and heights of sill, belt, shoulder and roof edge, and the top in the middle. */
export type Station = readonly [z: number, under: number, sill: number, beltW: number, belt: number, shoulderW: number, shoulder: number, roofW: number, roof: number, top: number];

/** Bodywork by the face: everything goes in as triangles and comes out smooth where it bends gently and sharp where it does not. */
export class Clay {
  p: number[] = []; n: number[] = []; m: number[] = []; idx: number[] = [];
  private t: { a: P3[]; n: P3; w: P3; part: number; fix: P3[] | null }[] = [];
  face(a: P3[], part: number, fix: P3[] | null = null) { const w = cross(sub(a[1]!, a[0]!), sub(a[2]!, a[0]!)); if (Math.hypot(w[0]!, w[1]!, w[2]!) < 1e-9) return; this.t.push({ a, n: unit(w), w, part, fix }); }
  quad(q: readonly P3[], part: number) { this.face([q[0]!, q[1]!, q[2]!], part); this.face([q[0]!, q[2]!, q[3]!], part); }
  /** The same on both sides of the car. */
  both(fn: (s: 1 | -1) => void) { fn(1); fn(-1); }
  box(x: number, y: number, z: number, w: number, h: number, d: number, part: number, X: P3 = [1, 0, 0], Y: P3 = [0, 1, 0], Z: P3 = [0, 0, 1], O: P3 = [0, 0, 0]) { this.hull(x, y, z, w, h, d, w, d, 0, part, X, Y, Z, O); }
  /** A box whose top is another size than its foot, and sits `back` from the middle of it. */
  hull(x: number, y: number, z: number, w: number, h: number, d: number, w2: number, d2: number, back: number, part: number, X: P3 = [1, 0, 0], Y: P3 = [0, 1, 0], Z: P3 = [0, 0, 1], O: P3 = [0, 0, 0], top = part) {
    const c = (i: number, j: number, k: number) => { const a = x + (i * (j < 0 ? w : w2)) / 2, b = y + (j * h) / 2, e = z + (k * (j < 0 ? d : d2)) / 2 - (j > 0 ? back : 0); return [0, 1, 2].map((t) => O[t]! + X[t]! * a + Y[t]! * b + Z[t]! * e); };
    for (const q of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]] as const) this.quad(q.map(([i, j, k]) => c(i, j, k)), part);
    this.quad([c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)], top);
  }
  /** A box with its long edges taken off: rounded across, square at the ends. */
  slab(x: number, y: number, z: number, w: number, h: number, d: number, r: number, part: number, ends = part) {
    const W = w / 2, H = h / 2, k = r * 0.3, o = [[W - r, -H], [W - k, -H + k], [W, -H + r], [W, H - r], [W - k, H - k], [W - r, H]], ring = [...o, ...o.map(([a, b]) => [-a!, b!]).reverse()];
    this.skin([-d / 2, d / 2].map((e) => ring.map(([a, b]) => [x + a!, y + b!, z + e])), part, ends);
  }
  /** A skin over rings that match, each going round against the clock as seen from in front, and lids on it. */
  skin(rings: P3[][], part: number | ((i: number, j: number) => number), ends: number | null = null) {
    const N = rings[0]!.length; for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < N; j++) { const a = rings[i]!, b = rings[i + 1]!, k = (j + 1) % N; this.quad([a[j]!, a[k]!, b[k]!, b[j]!], typeof part === 'number' ? part : part(i, j)); }
    if (ends !== null) for (const [r, f] of [[rings[0]!, true], [rings[rings.length - 1]!, false]] as const) { const q = f ? [...r].reverse() : r, c = [0, 1, 2].map((t) => r.reduce((s, v) => s + v[t]!, 0) / N); for (let j = 0; j < N; j++) this.face([c, q[j]!, q[(j + 1) % N]!], ends); }
  }
  /** A round bar from a to b, `r2` thick at the far end. */
  bar(a: P3, b: P3, r: number, part: number, n = 6, r2 = r, ends: number | null = part) {
    const d = unit(sub(b, a)), u = unit(cross(Math.abs(d[1]!) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u), ring = (c: P3, q: number) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 6.2832, C = Math.cos(t) * q, S = Math.sin(t) * q; return [0, 1, 2].map((k) => c[k]! + u[k]! * C + v[k]! * S); });
    this.skin([ring(a, r), ring(b, r2)], part, ends);
  }
  /** Something egg-shaped, half sizes. */
  ball(x: number, y: number, z: number, a: number, b: number, c: number, part: number, n = 8, k = 5) { const rings: P3[][] = []; for (let i = 0; i <= k; i++) { const t = (i / k) * Math.PI, s = Math.max(0.02, Math.sin(t)); rings.push(Array.from({ length: n }, (_, j) => { const q = (j / n) * 6.2832; return [x + Math.cos(q) * s * a, y + Math.sin(q) * s * b, z - Math.cos(t) * c]; })); } this.skin(rings, part); }
  /** What it floats on: a pod with a light under it. */
  pod(x: number, y: number, z: number, r: number, long: number, part: number = P.Dark) { const ring = (e: number, q: number) => Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * 6.2832 + 0.3927; return [x + Math.cos(t) * r * q, y + Math.sin(t) * r * 0.85 * q, z + e * long]; }); this.skin([ring(-0.5, 0.55), ring(-0.36, 1), ring(0.3, 1), ring(0.5, 0.45)], part, P.Dark); this.box(x, y - r * 0.82, z, r * 1.1, 0.05, long * 0.72, P.Glow); }
  /** A wheel on an axle across the car. */
  wheel(x: number, y: number, z: number, r: number, w: number, hub: number = P.Other) { this.bar([x - w / 2, y, z], [x + w / 2, y, z], r, P.Dark, 12); this.bar([x - w / 2 - 0.02, y, z], [x + w / 2 + 0.02, y, z], r * 0.55, hub, 8); }
  /** Lamps at both ends, `w` out from the middle. */
  lamps(w: number, y: number, z1: number, z0: number, wide = 0.34, yr = y, high = 0.09) { this.both((s) => { this.box(s * w, y, z1, wide, high, 0.1, P.Front); this.box(s * w, yr, z0, wide * 1.1, high, 0.1, P.Rear); }); }
  /** A body drawn through its stations, smoothed between them, with a cabin of glass where `cabin` says. */
  body(S: readonly Station[], cabin: readonly [back: number, front: number], o: { roof?: readonly [number, number]; fine?: number; side?: number; low?: number; top?: number } = {}) {
    const fine = o.fine ?? 2, st: number[][] = [];
    for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < fine; k++) {
      const t = k / fine, a = S[i]!, b = S[i + 1]!, h = b[0] - a[0], A = S[i - 1], B = S[i + 2];
      st.push(a.map((v, q) => { if (!q) return lerp(a[0], b[0], t); const d = b[q]! - v, s0 = A ? (v - A[q]!) / (a[0] - A[0]) : d / h, s1 = B ? (B[q]! - b[q]!) / (B[0] - b[0]) : d / h, c = d / h, m0 = s0 * c > 0 ? (2 * s0 * c) / (s0 + c) : 0, m1 = s1 * c > 0 ? (2 * s1 * c) / (s1 + c) : 0, t2 = t * t, t3 = t2 * t; return v * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + b[q]! * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2); }));
    }
    st.push([...S[S.length - 1]!]);
    const half = (s: number[]) => { const [, u, w, bw, b, sw, sh, rw, r, t] = s as [number, number, number, number, number, number, number, number, number, number]; return [[0, u], [w, u], [bw, lerp(u, b, 0.55)], [bw, b], [sw, sh], [lerp(sw, rw, 0.94), lerp(sh, r, 0.9)], [rw * 0.9, lerp(r, t, 0.55)], [rw * 0.45, lerp(r, t, 0.92)], [0, t]]; };
    const rings = st.map((s) => { const h = half(s), z = s[0]!; return [...h.map(([x, y]) => [x!, y!, z]), ...h.slice(1, -1).reverse().map(([x, y]) => [-x!, y!, z])]; }), N = rings[0]!.length;
    const [c0, c1] = cabin, roof = o.roof ?? [c0 + (c1 - c0) * 0.32, c0 + (c1 - c0) * 0.62];
    this.skin(rings, (i, j) => { const k = j < 8 ? j : N - 1 - j, z = (st[i]![0]! + st[i + 1]![0]!) / 2, in_ = z > c0 && z < c1; return k === 0 ? P.Dark : k === 1 ? o.low ?? P.Dark : k === 2 ? o.side ?? P.Paint : k === 3 ? P.Paint : k === 4 ? (in_ ? P.Glass : P.Paint) : k >= 5 && in_ && (z < roof[0] || z > roof[1]) ? P.Glass : o.top ?? P.Paint; }, P.Dark);
  }
  /** One of Kenney's craft (CC0), bent to the size of a street by `to`, its edges taken off so that the light runs along them. */
  kit(name: keyof typeof KENNEY, to: (x: number, y: number, z: number) => P3, stuff: (k: number, c: P3, n: P3) => number, w = 0.045) {
    const raw = Uint8Array.from(atob(KENNEY[name]), (c) => c.charCodeAt(0)), D = new DataView(raw.buffer), nv = raw[0]!, nt = D.getUint16(1, true), pts: P3[] = [], T: { v: number[]; n: P3; k: number }[] = [];
    for (let i = 0; i < nv; i++) pts.push(to(D.getInt16(3 + i * 6, true) / 8192, D.getInt16(5 + i * 6, true) / 8192, D.getInt16(7 + i * 6, true) / 8192));
    for (let i = 0, o = 3 + nv * 6; i < nt; i++, o += 4) { const v = [raw[o]!, raw[o + 1]!, raw[o + 2]!], n = cross(sub(pts[v[1]!]!, pts[v[0]!]!), sub(pts[v[2]!]!, pts[v[0]!]!)); if (Math.hypot(n[0]!, n[1]!, n[2]!) > 1e-7) T.push({ v, n: unit(n), k: raw[o + 3]! }); }
    const edges = new Map<number, number[]>(), key = (a: number, b: number) => (a < b ? a * 256 + b : b * 256 + a); T.forEach((t, i) => { for (let e = 0; e < 3; e++) { const k = key(t.v[e]!, t.v[(e + 1) % 3]!), l = edges.get(k); if (l) l.push(i); else edges.set(k, [i]); } });
    const sharp = (k: number) => { const l = edges.get(k)!; return l.length !== 2 || dot(T[l[0]!]!.n, T[l[1]!]!.n) < 0.93; }, at = new Map<number, P3>();
    // Every corner steps back from the sharp edges on either side of it, together with whoever shares the flat it is on.
    const inner = (i: number, v: number): P3 => {
      const id = i * 256 + v, had = at.get(id); if (had) return had; const seen = [i], rim: { d: P3; m: P3; l: number }[] = [];
      for (let q = 0; q < seen.length; q++) { const t = T[seen[q]!]!; for (const o of t.v) if (o !== v) { const k = key(v, o); if (sharp(k)) { const e = sub(pts[o]!, pts[v]!), d = unit(e), third = t.v.find((x) => x !== v && x !== o)!; let m = unit(cross(t.n, d)); if (dot(m, sub(pts[third]!, pts[v]!)) < 0) m = m.map((x) => -x); rim.push({ d, m, l: Math.hypot(e[0]!, e[1]!, e[2]!) }); } else for (const j of edges.get(k)!) if (!seen.includes(j)) seen.push(j); } }
      let off: P3 = [0, 0, 0]; if (rim.length) { const a = rim[0]!, b = rim.find((r) => r !== a && Math.abs(dot(r.d, a.d)) < 0.985), W = Math.min(w, ...rim.map((r) => r.l * 0.3)); if (b) { const s = dot(b.d, a.m), u = dot(a.d, b.m); off = [0, 1, 2].map((t) => (a.d[t]! * W) / (Math.abs(u) < 0.12 ? 0.12 : Math.abs(u)) * Math.sign(u || 1) + (b.d[t]! * W) / (Math.abs(s) < 0.12 ? 0.12 : Math.abs(s)) * Math.sign(s || 1)); const l = Math.hypot(off[0]!, off[1]!, off[2]!), most = W * 2.6; if (l > most) off = off.map((x) => (x * most) / l); } else off = a.m.map((x) => x * W); }
      const r = [0, 1, 2].map((t) => pts[v]![t]! + off[t]!); for (const j of seen) at.set(j * 256 + v, r); return r;
    };
    T.forEach((t, i) => {
      const I = t.v.map((v) => inner(i, v)), c = [0, 1, 2].map((q) => (pts[t.v[0]!]![q]! + pts[t.v[1]!]![q]! + pts[t.v[2]!]![q]!) / 3), part = stuff(t.k, c, t.n); this.face(I, part, [t.n, t.n, t.n]);
      for (let e = 0; e < 3; e++) { const a = t.v[e]!, b = t.v[(e + 1) % 3]!, k = key(a, b); if (!sharp(k)) continue; const o = edges.get(k)!.find((j) => j !== i), mid = unit(o === undefined ? t.n : [0, 1, 2].map((q) => t.n[q]! + T[o]!.n[q]! + 1e-6)); this.face([pts[a]!, pts[b]!, I[(e + 1) % 3]!], part, [mid, mid, t.n]); this.face([pts[a]!, I[(e + 1) % 3]!, I[e]!], part, [mid, t.n, t.n]); }
    });
  }
  /** Works out the normals and hands over what a mesh is made of, so many faces at a time. */
  *steps(crease = 0.72, most = 400): Generator<void, this> {
    const near = new Map<number, number[]>(), q9 = (v: number) => Math.round((v + 16) * 500), id = (v: P3) => (q9(v[0]!) * 16384 + q9(v[1]!)) * 16384 + q9(v[2]!), T = this.t;
    for (let i = 0; i < T.length; i++) { const t = T[i]!; if (!t.fix) for (const v of t.a) { const k = id(v), l = near.get(k); if (l) l.push(i); else near.set(k, [i]); } }
    yield; const seen = new Map<number, number[]>(), { p, n, m, idx } = this;
    for (let f = 0; f < T.length; f++) { if (f % most === most - 1) yield; const t = T[f]!; for (let e = 0; e < 3; e++) {
      const v = t.a[e]!, k = id(v); let x = 0, y = 0, z = 0;
      if (t.fix) { const w = t.fix[e]!; x = w[0]!; y = w[1]!; z = w[2]!; } else for (const j of near.get(k)!) { const q = T[j]!; if (dot(q.n, t.n) > crease) { x += q.w[0]!; y += q.w[1]!; z += q.w[2]!; } }
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let had = seen.get(k), i = -1; if (!had) seen.set(k, (had = [])); for (const h of had) if (m[h] === t.part && n[h * 3]! * x + n[h * 3 + 1]! * y + n[h * 3 + 2]! * z > 0.9995) { i = h; break; }
      if (i < 0) { i = m.length; had.push(i); p.push(v[0]!, v[1]!, v[2]!); n.push(x, y, z); m.push(t.part); } idx.push(i);
    } }
    T.length = 0; return this;
  }
  done(crease?: number): this { const g = this.steps(crease, 1e9); while (!g.next().done) { /* All at once. */ } return this; }
}
