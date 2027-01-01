/**
 * The Approved Deviation: where the rails of the fair's big coaster go, in the metres of the fair's own patch (+Z is the street with the gate, 190 to
 * a block). Out of the gate end over the park, down between the houses, once over on its back, home across the lake. Pure: tests run it through the real town.
 */
export type P3 = readonly [number, number, number];
/** Height of the rails in the station, and of the top of the hill. */
export const LOW = 3.4, TOP = 54;
export const STATION = { x: -66, z0: -50, z1: -18 } as const;
export const LOOP = { z: 6, r: 9.5, shift: 5 } as const;
interface Raw { x: number; z: number; /** Along the ground. */ h: number }
/** Along the ground in straight lines and quarter circles. */
function plan(): Raw[] {
  const o: Raw[] = []; let x = -66, z = -50, a = 0 /* heading: 0 is +Z, growing towards +X */, h = 0; const put = () => o.push({ x, z, h }), STEP = 0.5; put();
  const go = (len: number) => { const n = Math.max(1, Math.round(len / STEP)), d = len / n; for (let i = 0; i < n; i++) { x += Math.sin(a) * d; z += Math.cos(a) * d; h += d; put(); } };
  const bend = (R: number, turn: number) => { const len = R * Math.abs(turn), n = Math.round(len / STEP), d = len / n, k = turn / n; for (let i = 0; i < n; i++) { a += k / 2; x += Math.sin(a) * d; z += Math.cos(a) * d; a += k / 2; h += d; put(); } }, Q = Math.PI / 2;
  go(110); bend(35, -Q); go(-101 + 265); bend(20, -Q); go(75 - LOOP.z); x += LOOP.shift; go(LOOP.z + 75); bend(20, -Q); go(-31 - (-285 + LOOP.shift + 20)); bend(35, Math.PI * 1.5); go(-50 - z); return o;
}
/** Height at places along the ground; between them it eases, and up the chain it goes straight. */
const KEYS: readonly (readonly [at: number, y: number, lift?: 1])[] = [[0, LOW], [34, LOW], [108, TOP - 1, 1], [132, TOP], [205, 10.5], [262, 31], [300, 26.5], [363, 12], [399.5, 11.6], [405, 11.6], [462, 26], [512, 25], [566, 11.5], [616, 25], [668, 19.5], [732, 21.5], [790, 3], [846, 2.2], [892, 9.5], [940, 11.5], [975, LOW], [1100, LOW]];
function heightAt(h: number): number { let i = 1; while (i < KEYS.length - 1 && KEYS[i]![0] < h) i++; const a = KEYS[i - 1]!, b = KEYS[i]!, u = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))); if (b[2]) { const e = 0.16, k = u < e ? (u * u) / (2 * e) : u > 1 - e ? 1 - e - ((1 - u) * (1 - u)) / (2 * e) : u - e / 2; return a[1] + (b[1] - a[1]) * (k / (1 - e)); } return a[1] + (b[1] - a[1]) * (0.5 - 0.5 * Math.cos(u * Math.PI)); }

export interface Track { /** Metres round. */ long: number; n: number; /** One line a metre: place, way on, and up as the rider has it. */ p: Float64Array; t: Float64Array; u: Float64Array; /** Where the chain lets go, where the loop is and where the brakes are, metres along. */ top: number; loop: readonly [number, number]; brake: number; station: readonly [number, number] }
let made: Track | null = null;
export function track(): Track {
  if (made) return made; const g = plan(), q: P3[] = []; let loopA = 0, loopB = 0, len = 0; const add = (x: number, y: number, z: number) => { const l = q[q.length - 1]; if (l) len += Math.hypot(x - l[0], y - l[1], z - l[2]); q.push([x, y, z]); };
  for (let i = 0; i < g.length; i++) { const a = g[i]!, b = g[i - 1]; if (b && Math.hypot(a.x - b.x, a.z - b.z) > 2) { /* Over on its back, sideways as it goes, so as not to meet itself. */ const y0 = heightAt(a.h), R = LOOP.r, N = 120; loopA = len; for (let j = 1; j < N; j++) { const f = j / N, w = f * Math.PI * 2, e = f - Math.sin(w) / (Math.PI * 2); add(b.x + (a.x - b.x) * e, y0 + R * (1 - Math.cos(w)), a.z - R * Math.sin(w) * 1); } loopB = len; } add(a.x, heightAt(a.h), a.z); }
  const n = Math.floor(len), P = new Float64Array(n * 3), T = new Float64Array(n * 3), U = new Float64Array(n * 3), step = len / n; let i = 1, s0 = 0; const d = (k: number) => Math.hypot(q[k]![0] - q[k - 1]![0], q[k]![1] - q[k - 1]![1], q[k]![2] - q[k - 1]![2]); let sd = d(1);
  for (let k = 0; k < n; k++) { const s = k * step; while (i < q.length - 1 && s0 + sd < s) { s0 += sd; i++; sd = d(i); } const u = sd > 1e-9 ? Math.min(1, (s - s0) / sd) : 0, a = q[i - 1]!, b = q[i]!; for (let c = 0; c < 3; c++) P[k * 3 + c] = a[c]! + (b[c]! - a[c]!) * u; }
  // Ends of curves are rounded off, since riders have necks.
  for (let r = 0; r < 10; r++) { const o = P.slice(); for (let k = 0; k < n; k++) { const a = ((k + n - 1) % n) * 3, b = ((k + 1) % n) * 3; for (let c = 0; c < 3; c++) P[k * 3 + c] = o[k * 3 + c]! * 0.5 + (o[a + c]! + o[b + c]!) * 0.25; } }
  const raw = new Float64Array(n * 3), scale = n / len, A = Math.round(loopA * scale), B = Math.round(loopB * scale);
  for (let k = 0; k < n; k++) { const a = ((k + n - 1) % n) * 3, b = ((k + 1) % n) * 3, v = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!], l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; for (let c = 0; c < 3; c++) T[k * 3 + c] = v[c]! / l; }
  let top = 0; for (let k = 1; k < n; k++) if (P[k * 3 + 1]! > P[top * 3 + 1]! + 1e-3) top = k;
  for (let k = 0; k < n; k++) {
    const a = ((k + n - 1) % n) * 3, b = ((k + 1) % n) * 3; let ux = 0, uy = 1, uz = 0; if (k > A && k < B) { const w = ((k - A) / (B - A)) * Math.PI * 2; uy = Math.cos(w); uz = Math.sin(w); } else { const v2 = 2 * 9.8 * Math.max(1, TOP - P[k * 3 + 1]!), kx = T[b]! - T[a]!, kz = T[b + 2]! - T[a + 2]!, f = ((k > top ? 0.62 : 0.15) * v2) / 9.8 / 2; ux = kx * f; uz = kz * f; const m = Math.hypot(ux, uz); if (m > 1.6) { ux *= 1.6 / m; uz *= 1.6 / m; } } raw[k * 3] = ux; raw[k * 3 + 1] = uy; raw[k * 3 + 2] = uz;
  }
  const W = 7; for (let k = 0; k < n; k++) { let x = 0, y = 0, z = 0; for (let j = -W; j <= W; j++) { const o = ((k + j + n) % n) * 3, w = 1 + Math.cos((j / (W + 1)) * Math.PI); x += raw[o]! * w; y += raw[o + 1]! * w; z += raw[o + 2]! * w; } const tx = T[k * 3]!, ty = T[k * 3 + 1]!, tz = T[k * 3 + 2]!, q2 = x * tx + y * ty + z * tz; x -= q2 * tx; y -= q2 * ty; z -= q2 * tz; const l = Math.hypot(x, y, z) || 1; U[k * 3] = x / l; U[k * 3 + 1] = y / l; U[k * 3 + 2] = z / l; }
  return (made = { long: n, n, p: P, t: T, u: U, top, loop: [A, B], brake: n - 42, station: [3, 32] });
}
/** Place, way on and up at so many metres round, into three triples. */
export function railAt(s: number, p: { set(x: number, y: number, z: number): unknown }, t?: { set(x: number, y: number, z: number): unknown }, u?: { set(x: number, y: number, z: number): unknown }) {
  const K = track(), n = K.n; s = ((s % n) + n) % n; const i = Math.floor(s) % n, j = (i + 1) % n, f = s - Math.floor(s), m = (a: Float64Array, c: number) => a[i * 3 + c]! + (a[j * 3 + c]! - a[i * 3 + c]!) * f; p.set(m(K.p, 0), m(K.p, 1), m(K.p, 2)); t?.set(m(K.t, 0), m(K.t, 1), m(K.t, 2)); u?.set(m(K.u, 0), m(K.u, 1), m(K.u, 2));
}
/** Metres a second after `dt` more of it: a chain up, a hill down, brakes at the end. */
export function roll(s: number, v: number, dt: number): number {
  const K = track(), i = ((Math.floor(s) % K.n) + K.n) % K.n, up = K.t[i * 3 + 1]!; if (i < K.top - 2) { const want = i < K.station[1] ? 3.4 : 6.2; return v + (want - v) * Math.min(1, dt * 1.6); }
  v += (-9.8 * up - 0.055 - 0.00042 * v * v) * dt; if (i > K.brake) v += (Math.max(2.4, (K.n - s) * 0.45) - v) * Math.min(1, dt * 2.6); return Math.max(i < K.top + 24 ? 5.5 : 3, v);
}
