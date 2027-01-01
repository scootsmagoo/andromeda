import type { Stead } from './steads';
/** The line between the bases of one world: which are joined, and how high it runs. Pure sums; drawing is in render/steads/moonways.ts. */
export interface Link { a: number; b: number; /** Metres along the ground. */ long: number }
/** Nobody has laid one longer than this. */ export const FURTHEST = 190e3;
type Dir = { x: number; y: number; z: number };
export const arc = (p: Dir, q: Dir) => Math.acos(Math.max(-1, Math.min(1, p.x * q.x + p.y * q.y + p.z * q.z)));
/** The shortest set of lines that joins every base that can be joined. */
export function network(s: readonly Pick<Stead, 'dir'>[], R: number): Link[] {
  const all: Link[] = [], in_ = s.map((_, i) => i), root = (i: number): number => (in_[i] === i ? i : (in_[i] = root(in_[i]!))); for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) { const long = arc(s[i]!.dir, s[j]!.dir) * R; if (long < FURTHEST && long > 900) all.push({ a: i, b: j, long }); }
  return all.sort((p, q) => p.long - q.long).filter((l) => { const a = root(l.a), b = root(l.b); if (a === b) return false; in_[a] = b; return true; });
}
/** Seconds from end to end: nobody waits much longer for a long one. */
export const rideTime = (long: number) => Math.max(24, Math.min(78, 22 + long / 1900));
/** How far along, 0 to 1, at a time 0 to 1: a long pull, a long coast, a long brake. */
export function along(t: number): number { const k = 0.3; t = Math.max(0, Math.min(1, t)); const v = 1 / (1 - k); return t < k ? (v * t * t) / (2 * k) : t > 1 - k ? 1 - (v * (1 - t) ** 2) / (2 * k) : v * (t - k / 2); }
/** Speed at that time, as a share of the average. */
export const pace = (t: number) => { const k = 0.3, v = 1 / (1 - k); return t <= 0 || t >= 1 ? 0 : t < k ? (v * t) / k : t > 1 - k ? (v * (1 - t)) / k : v; };
/**
 * Heights of the rail over the datum, `step` metres apart, from those of the ground. It clears every hill by `over`, leaves and arrives at platform height, and is the
 * smoother the faster one goes there, so that a stomach has always about a second and a half to hear of it.
 */
export function profile(ground: ArrayLike<number>, step: number, over = 7): Float64Array {
  const n = ground.length, long = (n - 1) * step, T = rideTime(long), reach = (i: number) => { const s = Math.min(i, n - 1 - i) * step, k = 0.3, v = long / T / (1 - k), A = v / (k * T), sp = Math.min(v, Math.sqrt(2 * A * Math.max(0, s))); return Math.max(2, Math.ceil((sp * 1.5) / step)); };
  let h = new Float64Array(n); for (let i = 0; i < n; i++) { const edge = Math.min(i, n - 1 - i), w = Math.min(reach(i), edge), v = Math.min(3, edge); let m = -Infinity; for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j += Math.max(1, w >> 4)) m = Math.max(m, ground[j]!); for (let j = i - v; j <= i + v; j++) m = Math.max(m, ground[j]!); h[i] = m + over * (0.45 + 0.55 * Math.min(1, (Math.min(i, n - 1 - i) * step) / 500)); }
  for (let pass = 0; pass < 3; pass++) { const sum = new Float64Array(n + 1); for (let i = 0; i < n; i++) sum[i + 1] = sum[i]! + h[i]!; const q = new Float64Array(n); for (let i = 0; i < n; i++) { const w = Math.min(reach(i), i, n - 1 - i), a = Math.max(0, i - w), b = Math.min(n - 1, i + w); q[i] = (sum[b + 1]! - sum[a]!) / (b + 1 - a); } h = q; }
  for (let i = 0; i < n; i++) h[i] = Math.max(h[i]!, ground[i]! + over * 0.4); return h;
}
