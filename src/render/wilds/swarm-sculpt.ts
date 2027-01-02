import { TAU, clamp } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';

/**
 * How the flock is told what to be. A figure is modelled roughly out of bones with flesh on, melted together, and then its skin is covered evenly
 * with places to stand, one for each machine. No drawing in here: it runs in a worker, and in the tests.
 */
export type P3 = readonly [number, number, number];
/** What a machine standing there shows: plain gold, a lamp, an ember, the dark, silver, or a window that somebody can put out. */
export const Tint = { gold: 0, lamp: 1, ember: 2, dark: 3, silver: 4, window: 5, rose: 6 } as const;
export interface Flesh {
  /** From here to there, so thick at each end. */ a: P3; b: P3; r: number; s: number;
  bone: number; tint: number;
  /** Squashed along a direction to so much of what it was. */ flat?: P3; k: number;
  /** Takes away instead. */ cut?: boolean;
  /** How crowded: 1 is as everywhere else. */ dense: number;
  /** A slab instead: `a` is its middle and `b` half its size; `r` rounds the edges. */ slab?: boolean;
  /** Stands by itself, and melts into nothing. */ alone?: boolean;
  /** Only this much of it. */ only?(p: P3): boolean; /** What shows there, if that depends. */ hue?(p: P3): number;
}
export interface Mould {
  flesh: Flesh[]; /** How far one part melts into the next. */ melt: number;
  /** Which places count, given the place and which way the skin faces. */ keep?(p: P3, n: P3): boolean;
  /** Places put down by hand besides: x y z bone, nx ny nz tint each, and what share of everybody goes to them. */ loose?: { share: number; make(r: Rng, out: Float32Array, at: number): void };
}
/** Places to stand: `A` is where, and which bones carry it; `B` is which way the skin faces there, and what it shows. */
export interface Stand { A: Float32Array; B: Float32Array }
/** Two bones and how much of the first, in one number. */
export const bond = (a: number, b: number, k: number) => a * 32 + b + clamp(k, 0, 1) * 0.98;

const cr = (a: P3, b: P3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): [number, number, number] => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Metres (or whatever is meant) from a place to one part, near enough. */
export function reach(f: Flesh, x: number, y: number, z: number): number {
  if (f.slab) { const dx = Math.abs(x - f.a[0]) - f.b[0], dy = Math.abs(y - f.a[1]) - f.b[1], dz = Math.abs(z - f.a[2]) - f.b[2]; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0) - f.r; }
  const ex = f.b[0] - f.a[0], ey = f.b[1] - f.a[1], ez = f.b[2] - f.a[2]; let px = x - f.a[0], py = y - f.a[1], pz = z - f.a[2]; const l2 = ex * ex + ey * ey + ez * ez, t = l2 > 1e-9 ? clamp((px * ex + py * ey + pz * ez) / l2, 0, 1) : 0;
  px -= ex * t; py -= ey * t; pz -= ez * t; const r = f.r + (f.s - f.r) * t;
  if (!f.flat) return Math.sqrt(px * px + py * py + pz * pz) - r;
  const n = f.flat, d = px * n[0] + py * n[1] + pz * n[2], q = d / f.k - d, w = Math.sqrt((px + n[0] * q) ** 2 + (py + n[1] * q) ** 2 + (pz + n[2] * q) ** 2);
  // Squashed space is not measured evenly: put right by how steep it is just there.
  const g = Math.hypot(px + n[0] * (d / (f.k * f.k) - d), py + n[1] * (d / (f.k * f.k) - d), pz + n[2] * (d / (f.k * f.k) - d)) / Math.max(w, 1e-6); return (w - r) / Math.max(1, g);
}
const girth = (f: Flesh) => { if (f.slab) return 8 * (f.b[0] * f.b[1] + f.b[1] * f.b[2] + f.b[0] * f.b[2]); const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]); return (TAU * ((f.r + f.s) / 2) * l + TAU * (f.r * f.r + f.s * f.s)) * (f.flat ? 0.36 + 0.64 * f.k : 1); };

/** Fills one in. `many` places, always the same ones; the first few are spread as widely as all of them, so that a smaller flock makes the same figure. */
export function fill(m: Mould, many: number, seed: number): Stand {
  const r = new Rng(hash32(seed, 0x5a2)), F = m.flesh, solid = F.filter((f) => !f.cut), A = new Float32Array(many * 4), B = new Float32Array(many * 4), k = m.melt, extra = m.loose ? Math.floor(many * m.loose.share) : 0, n = many - extra;
  const mid = F.map((f) => f.slab ? f.a : [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2, (f.a[2] + f.b[2]) / 2] as P3), big = F.map((f) => f.slab ? Math.hypot(...f.b) + f.r : Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]) / 2 + Math.max(f.r, f.s));
  // Only what is near enough to matter is asked.
  const by = F.map((f, i) => F.filter((g, j) => (j === i || !(f.alone || g.alone)) && Math.hypot(mid[i]![0] - mid[j]![0], mid[i]![1] - mid[j]![1], mid[i]![2] - mid[j]![2]) < big[i]! + big[j]! + k * 3));
  const melt = (L: Flesh[], x: number, y: number, z: number) => { let d = 1e9; for (const f of L) if (!f.cut) { const e = reach(f, x, y, z), h = Math.max(k - Math.abs(d - e), 0) / Math.max(k, 1e-6); d = Math.min(d, e) - h * h * k * 0.25; } for (const f of L) if (f.cut) { const e = -reach(f, x, y, z), h = Math.max(k - Math.abs(d - e), 0) / Math.max(k, 1e-6); d = Math.max(d, e) + h * h * k * 0.25; } return d; };
  const sum: number[] = []; let all = 0; for (const f of solid) sum.push(all += girth(f) * f.dense);
  const p: [number, number, number] = [0, 0, 0], g: [number, number, number] = [0, 0, 0]; let i = 0;
  for (let tries = 0; i < n && tries < many * 14; tries++) {
    const w = r.next() * all; let at = 0; while (at < sum.length - 1 && sum[at]! < w) at++; const f = solid[at]!, L = by[F.indexOf(f)]!;
    if (f.slab) { const [hx, hy, hz] = f.b, q = r.next() * (hx * hy + hy * hz + hx * hz), s = r.next() < 0.5 ? -1 : 1, u = r.range(-1, 1), v = r.range(-1, 1), o = f.r; if (q < hx * hy) { p[0] = u * hx; p[1] = v * hy; p[2] = s * (hz + o); } else if (q < hx * hy + hy * hz) { p[0] = s * (hx + o); p[1] = u * hy; p[2] = v * hz; } else { p[0] = u * hx; p[1] = s * (hy + o); p[2] = v * hz; } for (let j = 0; j < 3; j++) p[j]! += f.a[j]!; }
    else {
      const e: P3 = [f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]], l = Math.hypot(...e), side = TAU * ((f.r + f.s) / 2) * l, ends = TAU * (f.r * f.r + f.s * f.s); let x: number, y: number, z: number;
      if (r.next() * (side + ends) < side) { const t0 = r.next(), t = Math.abs(f.s - f.r) < 1e-6 ? t0 : (Math.sqrt(f.r * f.r + t0 * (f.s * f.s - f.r * f.r)) - f.r) / (f.s - f.r), d = unit(e), u = unit(cr(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cr(d, u), an = r.range(0, TAU), q = f.r + (f.s - f.r) * t, c = Math.cos(an) * q, s = Math.sin(an) * q; x = e[0] * t + u[0] * c + v[0] * s; y = e[1] * t + u[1] * c + v[1] * s; z = e[2] * t + u[2] * c + v[2] * s; }
      else { const far = r.next() * (f.r * f.r + f.s * f.s) > f.r * f.r, c = r.range(-1, 1), an = r.range(0, TAU), q = Math.sqrt(1 - c * c), s = far ? f.s : f.r; x = q * Math.cos(an) * s + (far ? e[0] : 0); y = q * Math.sin(an) * s + (far ? e[1] : 0); z = c * s + (far ? e[2] : 0); }
      if (f.flat) { const t = clamp((x * e[0] + y * e[1] + z * e[2]) / Math.max(l * l, 1e-9), 0, 1), N = f.flat, d = ((x - e[0] * t) * N[0] + (y - e[1] * t) * N[1] + (z - e[2] * t) * N[2]) * (f.k - 1); x += N[0] * d; y += N[1] * d; z += N[2] * d; }
      p[0] = x + f.a[0]; p[1] = y + f.a[1]; p[2] = z + f.a[2];
    }
    // Inside something else: that part does it.
    let d = melt(L, ...p); if (d < -(k * 0.55 + 0.03)) continue; let ok = true;
    for (let s = 0; s < 4; s++) { const h = 0.004; g[0] = (melt(L, p[0] + h, p[1], p[2]) - d) / h; g[1] = (melt(L, p[0], p[1] + h, p[2]) - d) / h; g[2] = (melt(L, p[0], p[1], p[2] + h) - d) / h; const q = g[0] * g[0] + g[1] * g[1] + g[2] * g[2]; if (q < 1e-4) { ok = false; break; } if (Math.abs(d) < 0.006 && s) break; const o = clamp(d / q, -0.35, 0.35); p[0] -= g[0] * o; p[1] -= g[1] * o; p[2] -= g[2] * o; d = melt(L, ...p); }
    if (!ok || Math.abs(d) > 0.05) continue; const N = unit(g); if ((m.keep && !m.keep(p, N)) || (f.only && !f.only(p))) continue;
    let d1 = 1e9, d2 = 1e9, f1 = f, b2 = f.bone; for (const q of L) { if (q.cut) continue; const e = reach(q, ...p); if (e < d1) { if (q.bone !== f1.bone) { d2 = d1; b2 = f1.bone; } d1 = e; f1 = q; } else if (e < d2 && q.bone !== f1.bone) { d2 = e; b2 = q.bone; } }
    const o = i++ * 4; A[o] = p[0]; A[o + 1] = p[1]; A[o + 2] = p[2]; A[o + 3] = bond(f1.bone, b2, d2 > 1e8 ? 1 : 0.5 + 0.5 * clamp((d2 - d1) / Math.max(k * 1.4, 0.05), 0, 1)); B[o] = N[0]; B[o + 1] = N[1]; B[o + 2] = N[2]; B[o + 3] = f1.hue ? f1.hue(p) : f1.tint;
  }
  // Nobody is left without a place.
  for (let j = i; j < n; j++) { const s = (hash32(j, 7) % Math.max(i, 1)) * 4; for (let q = 0; q < 4; q++) { A[j * 4 + q] = A[s + q]!; B[j * 4 + q] = B[s + q]!; } }
  if (extra) { const q = new Float32Array(8); for (let j = n; j < many; j++) { m.loose!.make(r, q, (j - n) / extra); A.set(q.subarray(0, 4), j * 4); B.set(q.subarray(4), j * 4); } }
  return queue({ A, B });
}
/** Puts them in a line that winds through the whole figure without a jump, so that neighbours in one figure are neighbours in the next and the flock pours from one into the other like water. */
export function queue(s: Stand): Stand {
  const n = s.A.length / 4, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const v = s.A[i * 4 + j]!; if (v < lo[j]!) lo[j] = v; if (v > hi[j]!) hi[j] = v; }
  const w = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!, 1e-6), key = new Float64Array(n), at = new Uint32Array(n), q = (i: number, j: number) => clamp(Math.floor(((s.A[i * 4 + j]! - lo[j]!) / w) * 1023), 0, 1023);
  for (let i = 0; i < n; i++) { key[i] = winding(q(i, 1), q(i, 0), q(i, 2)); at[i] = i; } at.sort((a, b) => key[a]! - key[b]! || a - b);
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4); at.forEach((f, t) => { for (let j = 0; j < 4; j++) { A[t * 4 + j] = s.A[f * 4 + j]!; B[t * 4 + j] = s.B[f * 4 + j]!; } }); return { A, B };
}
/** How far along Hilbert's curve a place is, ten bits each way. */
export function winding(x: number, y: number, z: number): number {
  const X = [x, y, z], M = 512; for (let Q = M; Q > 1; Q >>= 1) { const P = Q - 1; for (let i = 0; i < 3; i++) if (X[i]! & Q) X[0]! ^= P; else { const t = (X[0]! ^ X[i]!) & P; X[0]! ^= t; X[i]! ^= t; } }
  for (let i = 1; i < 3; i++) X[i]! ^= X[i - 1]!; let t = 0; for (let Q = M; Q > 1; Q >>= 1) if (X[2]! & Q) t ^= Q - 1; for (let i = 0; i < 3; i++) X[i]! ^= t;
  let k = 0; for (let b = 9; b >= 0; b--) for (let i = 0; i < 3; i++) k = k * 2 + ((X[i]! >> b) & 1); return k;
}
