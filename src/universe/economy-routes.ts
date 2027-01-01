import { clamp } from '../core/math';
import { hash32 } from '../core/rng';
import type { Economy, Home, Ware } from './economy';

/**
 * Who goes where, with what, and when. The tracks between the places of a world, found once over its real ground, and a timetable along
 * each that is only ever a sum: ask where everybody is at a moment and it says so. Nobody exists for it. No drawing and no doing here.
 */
export interface Vec { x: number; y: number; z: number }
/** What goes along a track: beasts with packs, beasts with carts, tracked haulers where there is no air, and things that fly where there is sea in the way. */
export type Train = 'beasts' | 'carts' | 'haulers' | 'airship' | 'skiff';
export const PACE: Record<Train, { /** Metres a second. */ v: number; /** Metres from one setting out to the next. */ gap: number; /** Seconds it stands at the other end, unloading. */ rest: number; name: string; air: boolean }> = {
  beasts: { v: 1.9, gap: 2300, rest: 260, name: 'Pack train', air: false }, carts: { v: 2.1, gap: 2700, rest: 260, name: 'Cart train', air: false }, haulers: { v: 6.5, gap: 6000, rest: 120, name: 'Haulers', air: false },
  airship: { v: 15, gap: 9000, rest: 150, name: 'Airship', air: true }, skiff: { v: 24, gap: 14000, rest: 110, name: 'Freight skiff', air: true },
};
/** One track, from `a` to `b`. */
export interface Track { id: string; a: Home; b: Home; seed: number; train: Train; /** Along it, unit, and metres from the start to each. */ at: Vec[]; run: number[]; metres: number }
/** One journey, as it is at a moment. `id` is the same from one end to the other. */
export interface Trip { id: string; track: Track; /** From `a` to `b`, or back. */ way: 1 | -1; /** Metres from the end it set out from, and from `a`. */ gone: number; s: number; seed: number; from: Home; to: Home; /** It has got there and is unloading. */ there: boolean; /** Seconds until it does, or until it leaves the world’s notice. */ left: number }

/** Each place and the two or three nearest to it, each pair once. Nobody walks further than a few days. */
export function pairs(E: Economy, most = 3): [Home, Home][] {
  const out = new Map<string, [Home, Home]>();
  for (const h of E.homes) { const near = E.homes.filter((q) => q !== h).map((q) => ({ q, d: E.metres(h, q) })).sort((x, y) => x.d - y.d).slice(0, most); near.forEach(({ q, d }, i) => { if (i && d > 160e3) return; const [a, b] = h.id < q.id ? [h, q] : [q, h]; out.set(`${a.id}~${b.id}`, [a, b]); }); }
  return [...out.values()];
}

export interface Ground { /** Metres over the datum, which is the sea if there is one. */ height(x: number, y: number, z: number): number; radius: number; sea: boolean; /** Lava, or anything else nobody walks through, lies under this height. */ low: number; air: boolean; /** Somewhere a track has no business: inside a town. */ shun?(x: number, y: number, z: number): boolean }
const norm = (v: Vec): Vec => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; }, cross = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }), mix = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const off = (p: Vec, t: Vec, m: number, R: number): Vec => norm({ x: p.x + (t.x * m) / R, y: p.y + (t.y * m) / R, z: p.z + (t.z * m) / R });
/** The edge of a place, on the side that looks towards another, a few steps out. */
export function gateOf(h: Home, to: Home, R: number): Vec { if (h.gate) return h.gate; const d = norm(h.dir), q = norm(to.dir), t = norm({ x: q.x - d.x, y: q.y - d.y, z: q.z - d.z }); return off(d, t, (h.radius ?? 120) + 16, R); }

const LANES = 4;
/** Finds the way over the ground from one place to another: along the easy slopes and round the water. Comes back flying if there is too much of that. */
export function* survey(a: Home, b: Home, G: Ground): Generator<void, Track> {
  const R = G.radius, seed = hash32(a.seed, b.seed, 0x77ac), id = `${a.id}~${b.id}`, A = gateOf(a, b, R), B = gateOf(b, a, R), far = Math.acos(clamp(A.x * B.x + A.y * B.y + A.z * B.z, -1, 1)) * R, H = (p: Vec) => G.height(p.x, p.y, p.z), low = G.sea ? 1.4 : G.low;
  const make = (train: Train, at: Vec[]): Track => { const run = [0]; for (let i = 1; i < at.length; i++) run.push(run[i - 1]! + Math.hypot(at[i]!.x - at[i - 1]!.x, at[i]!.y - at[i - 1]!.y, at[i]!.z - at[i - 1]!.z) * R); return { id, a, b, seed, train, at, run, metres: run[run.length - 1]! }; };
  const straight = (n: number) => Array.from({ length: n + 1 }, (_, i) => norm(mix(A, B, i / n))), fly = () => make(G.air ? 'airship' : 'skiff', straight(Math.max(4, Math.min(60, Math.round(far / 3000)))));
  if (far < 60 || far > 420e3 || (far > 130e3 && seed & 1)) return fly();
  const N = clamp(Math.round(far / 650), 4, 170), side = norm(cross(A, B)), wide = clamp(far * 0.045, 25, 900), P: Vec[][] = [], h: number[][] = [];
  for (let i = 0; i <= N; i++) { const mid = norm(mix(A, B, i / N)), squeeze = Math.min(1, Math.min(i, N - i) / 3), row: Vec[] = [], hs: number[] = []; for (let j = -LANES; j <= LANES; j++) { const p = i === 0 || i === N ? mid : off(mid, side, j * wide * squeeze, R); row.push(p); hs.push(H(p)); } P.push(row); h.push(hs); if (i % 2) yield; }
  const cost: number[][] = [P[0]!.map((_, j) => (j === LANES ? 0 : 1e9))], back: number[][] = [[]], d = far / N;
  for (let i = 1; i <= N; i++) {
    cost.push([]); back.push([]);
    for (let j = 0; j <= LANES * 2; j++) { let best = 1e12, from = LANES; const wet = h[i]![j]! < low ? 400 : 0, town = G.shun && i < N && G.shun(P[i]![j]!.x, P[i]![j]!.y, P[i]![j]!.z) ? 300 : 0; for (let m = Math.max(0, j - 2); m <= Math.min(LANES * 2, j + 2); m++) { const q = norm(mix(P[i]![j]!, P[i - 1]![m]!, 0.5)), g = Math.abs(h[i]![j]! - h[i - 1]![m]!) / d, c = cost[i - 1]![m]! + g * 26 + g * g * 90 + ((j - m) * wide / d) ** 2 * 1.4 + Math.abs(j - LANES) * 0.05 + wet + town + (wet || i % 2 ? 0 : H(q) < low ? 260 : 0); if (c < best) { best = c; from = m; } } cost[i]!.push(best); back[i]!.push(from); }
    yield;
  }
  const way: Vec[] = []; for (let i = N, j = LANES; i >= 0; i--) { way.unshift(P[i]![j]!); j = back[i]![j] ?? LANES; }
  // Rounded through the posts, and looked at closely: water somebody would have to swim is water for somebody with wings.
  const at: Vec[] = [], n = way.length; let wet = 0, seen = 0;
  for (let i = 0; i < n - 1; i++) { const p0 = way[Math.max(0, i - 1)]!, p1 = way[i]!, p2 = way[i + 1]!, p3 = way[Math.min(n - 1, i + 2)]!, K = clamp(Math.round(d / 110), 3, 9); for (let k = 0; k < K; k++) { const t = k / K, t2 = t * t, t3 = t2 * t, f = (x: number, y: number, z: number, w: number) => 0.5 * (2 * y + (z - x) * t + (2 * x - 5 * y + 4 * z - w) * t2 + (3 * y - x - 3 * z + w) * t3), q = norm({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), z: f(p0.z, p1.z, p2.z, p3.z) }); at.push(q); seen++; if (H(q) < (G.sea ? -0.5 : G.low)) wet++; } if (i % 2) yield; }
  at.push(way[n - 1]!); if (wet > Math.max(1, seen * 0.012)) return fly();
  return make(!G.air ? 'haulers' : hash32(seed, 5) % 5 < 2 ? 'carts' : 'beasts', at);
}
/** The point so many metres along, unit, and which way it is going there (not levelled). */
export function along(t: Track, s: number, out: { p: Vec; on: Vec }): { p: Vec; on: Vec } {
  const r = t.run, q = clamp(s, 0, t.metres); let lo = 0, hi = r.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r[m]! <= q) lo = m; else hi = m; }
  const a = t.at[lo]!, b = t.at[hi]!, k = (q - r[lo]!) / Math.max(1e-6, r[hi]! - r[lo]!), x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k, l = Math.hypot(x, y, z) || 1; out.p.x = x / l; out.p.y = y / l; out.p.z = z / l;
  const c = t.at[Math.max(0, lo - 1)]!, e = t.at[Math.min(t.at.length - 1, hi + 1)]!, u = k < 0.5 ? 0.5 + k : 1, v = k < 0.5 ? 1 : 1.5 - k; out.on.x = (b.x - c.x) * (1 - v + 0.5) + (e.x - a.x) * (1 - u + 0.5); out.on.y = (b.y - c.y) * (1 - v + 0.5) + (e.y - a.y) * (1 - u + 0.5); out.on.z = (b.z - c.z) * (1 - v + 0.5) + (e.z - a.z) * (1 - u + 0.5);
  const n = Math.hypot(out.on.x, out.on.y, out.on.z) || 1; out.on.x /= n; out.on.y /= n; out.on.z /= n; return out;
}
/** How near a track comes to a point, metres, and how far along that is. */
export function nearest(t: Track, p: Vec, R: number): { d: number; s: number } { let best = 1e18, s = 0; for (let i = 0; i < t.at.length - 1; i++) { const a = t.at[i]!, b = t.at[i + 1]!, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1e-18, k = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l, 0, 1), d = (p.x - a.x - dx * k) ** 2 + (p.y - a.y - dy * k) ** 2 + (p.z - a.z - dz * k) ** 2; if (d < best) { best = d; s = t.run[i]! + (t.run[i + 1]! - t.run[i]!) * k; } } return { d: Math.sqrt(best) * R, s }; }

/** Everybody on a track at a moment, or only those between two points on it (metres from `a`), or only one in `every` of them. */
export function trips(t: Track, clock: number, lo = -1, hi = 1e12, every = 1, /** With those who set out within so many seconds, still loading: `gone` is less than nothing. */ early = 0): Trip[] {
  const P = PACE[t.train], stay = P.v * P.rest, N = Math.max(1, Math.ceil((t.metres + stay) / P.gap)), round = N * P.gap, out: Trip[] = [];
  for (const way of [1, -1] as const) {
    const base = P.v * clock + (hash32(t.seed, way + 1) % P.gap), first = ((base % P.gap) + P.gap) % P.gap;
    // Whoever is `first` metres out is the last to have set out; the rest are a gap apart ahead of them.
    for (let i = early ? -1 : 0; i < N; i += every) {
      const u = first + i * P.gap; if (u >= t.metres + stay) break; if (u < -early * P.v) continue; const gone = Math.min(u, t.metres), out1 = Math.max(0, gone), s = way > 0 ? out1 : t.metres - out1; if (s < lo || s > hi) continue;
      const k = (((Math.round((u - base) / P.gap) % N) + N) % N), lap = Math.round((base + k * P.gap - u) / round), there = u >= t.metres;
      out.push({ id: `${t.id}${way > 0 ? '>' : '<'}${k}.${lap}`, track: t, way, gone, s, seed: hash32(t.seed, way + 1, k, lap), from: way > 0 ? t.a : t.b, to: way > 0 ? t.b : t.a, there, left: there ? (t.metres + stay - u) / P.v : (t.metres - u) / P.v });
    }
  }
  return out;
}
/** What one of them has on its back: what was cheap where it set out and dear where it is going, as things stood when it left. */
export function freight(E: Economy, t: Trip, clock: number, L: Parameters<Economy['load']>[3]): { ware: Ware; n: number } | null { const left = Math.max(0, clock - t.gone / PACE[t.track.train].v), w = E.load(t.from, t.to, { clock: left, day: E.culture.feast.on + 1.5 }, L); return w ? { ware: w, n: 8 + (t.seed % 7) + (PACE[t.track.train].air ? 20 : t.track.train === 'beasts' ? 0 : 8) } : null; }
/** The next to arrive at a place, soonest first. */
export function due(list: readonly Track[], h: Home, clock: number, most = 3): Trip[] { return list.filter((t) => t.a === h || t.b === h).flatMap((t) => trips(t, clock, t.b === h ? t.metres - 9000 * (1 + +PACE[t.train].air * 8) : 0, t.a === h ? 9000 * (1 + +PACE[t.train].air * 8) : 1e12).filter((q) => q.to === h && !q.there)).sort((a, b) => a.left - b.left).slice(0, most); }
