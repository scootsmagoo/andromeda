import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { floorsOf, tileOf, washOf, type Floor } from '../../universe/capital/oldtown/forms';
import { along, longOf, out, type Court, type House, type Lane, type P2 } from '../../universe/capital/oldtown/lanes';
import type { Lamp } from '../colonykit';
import { patchLit, type LitUniforms } from '../lit';
import { cloth } from '../openkit';
import { K, Kit, type Ring } from '../stationkit';
import { BRASS, IRON, WOOD, dim, mix, swag } from './folk';

/** What Old Crook Street is dressed with: paving, doors, lanterns, shutters, flowers, washing, bridges and boats. Patch metres, and nothing plumb. */
export type P3 = Ring[0];
type Ground = (x: number, z: number) => number;
export const WARM: Rgb = [1, 0.62, 0.27], ROSE: Rgb = [1, 0.42, 0.3], HONEY: Rgb = [1, 0.74, 0.34];
const OAK: Rgb = [0.1, 0.055, 0.03], IVY: readonly Rgb[] = [[0.045, 0.11, 0.03], [0.07, 0.15, 0.035], [0.1, 0.13, 0.03], [0.17, 0.08, 0.025]], BLOOM: readonly Rgb[] = [[0.7, 0.07, 0.09], [0.75, 0.3, 0.05], [0.72, 0.6, 0.55], [0.5, 0.12, 0.45], [0.75, 0.55, 0.06]];
const PAINT: readonly Rgb[] = [[0.06, 0.2, 0.2], [0.3, 0.05, 0.04], [0.08, 0.16, 0.08], [0.1, 0.13, 0.28], [0.4, 0.24, 0.05], [0.24, 0.1, 0.2]];
const WASHING: readonly Rgb[] = [[0.72, 0.7, 0.64], [0.55, 0.12, 0.09], [0.16, 0.3, 0.42], [0.66, 0.5, 0.2], [0.72, 0.72, 0.7], [0.2, 0.34, 0.2], [0.6, 0.34, 0.36]];

/** Stones, no two cut alike, laid along a way by people who were in no hurry. Worn lower in the middle, where everybody walks. */
export function* paveLane(k: Kit, l: Lane, g: Ground, seed: number): Generator<void, void> {
  const r = new Rng(seed), long = longOf(l), rows = Math.round(long / 0.95), n = Math.max(3, Math.round((l.half * 2) / 0.78)); let P = along(l, 0);
  for (let i = 0; i < rows; i++) {
    const A = P, B = (P = along(l, (i + 1) / rows)), skew = r.range(-0.3, 0.3), cut: number[] = [-1]; for (let j = 1; j < n; j++) cut.push(-1 + (2 * (j + r.range(-0.28, 0.28))) / n); cut.push(1);
    for (let j = 0; j < n; j++) { const u0 = cut[j]! + 0.016, u1 = cut[j + 1]! - 0.016, tone = r.range(0.66, 1.2), warm = r.range(0, 1), t = r.range(-0.012, 0.012), q = (S: typeof A, u: number, e: number): P3 => { const w = u * (l.half + 0.28), x = S.x - S.dz * w + S.dx * e, z = S.z + S.dx * w + S.dz * e; return [x, g(x, z) + 0.05 + 0.035 * u * u + t * (u - u0), z]; }; k.mat([0.235 * tone + 0.03 * warm, 0.2 * tone + 0.012 * warm, 0.165 * tone], K.wall, j); const a = q(A, u0, 0.03 + skew * u0), b = q(A, u1, 0.03 + skew * u1), c = q(B, u1, -0.03 + skew * u1), d = q(B, u0, -0.03 + skew * u0); k.quad(a, b, c, d); }
    if (i % 30 === 29) yield;
  }
}
/** Rings of them round the middle of a court. */
export function* paveCourt(k: Kit, c: Court, g: Ground, seed: number): Generator<void, void> {
  const r = new Rng(seed), N = Math.round(c.r / 0.95); for (let i = 0; i < N; i++) { const a0 = (i / N) * c.r + 0.03, a1 = ((i + 1) / N) * c.r, n = Math.max(6, Math.round((TAU * a1) / 1.05)), o = r.range(0, 6); for (let j = 0; j < n; j++) { const p = o + (j / n) * TAU, q = o + ((j + 0.96) / n) * TAU, tone = r.range(0.66, 1.2) * (i % 4 === 3 ? 0.66 : 1), at = (a: number, R: number): P3 => { const x = c.x + Math.sin(a) * R, z = c.z + Math.cos(a) * R; return [x, g(x, z) + 0.045, z]; }; k.mat([0.25 * tone, 0.205 * tone, 0.16 * tone], K.wall, j); k.quad(at(p, a0), at(p, a1), at(q, a1), at(q, a0)); } if (i % 5 === 4) yield; }
}
/** A spot on the front of a house: `u` along it, `y` up, and `off` out from the wall, which leans, and is further out the higher one is. */
export function front(h: House, u: number, y: number, off = 0, F: readonly Floor[] = floorsOf(h)): { p: P3; a: number } { const f = F.find((q) => y < q.t) ?? F[F.length - 1]!, [cx, cz] = out(h, 0, f.out), a = h.r + f.turn, [x, z] = out({ x: cx, z: cz, r: a }, u, f.hz + off); return { p: [x + h.lean[0] * y, y, z + h.lean[1] * y], a }; }

/** A lantern of theirs: brass, crooked, with a flame in it. Hangs down from y. */
export function glowworm(k: Kit, x: number, y: number, z: number, r: number, c: Rgb = WARM, power = 3.6, tilt = 0) {
  k.at(x, y, z, () => { k.mat(IRON).rod([0, 0, 0], [0, -r * 0.7, 0], 0.012, 3); k.mat(BRASS).lathe([[r * 0.95, -r * 1.15], [r * 0.3, -r * 0.78], [0, -r * 0.62]], 6, { flat: true }); k.glow(c, power).lathe([[r * 0.45, -r * 2.5], [r * 0.78, -r * 1.16]], 6, { flat: true }); k.mat(BRASS).lathe([[0, -r * 2.7], [r * 0.55, -r * 2.5], [r * 0.45, -r * 2.44]], 6, { flat: true }); }, 0, 0, tilt);
}
/** A paper one, round, for feasts. */
export function moon(k: Kit, x: number, y: number, z: number, r: number, c: Rgb, power = 3) { k.mat(IRON).rod([x, y, z], [x, y - r * 0.5, z], 0.01, 3); k.glow(c, power).ball(x, y - r * 1.5, z, r, 8, r * 1.05); }
/** Leaves over a patch of wall, `w` by `h`, facing +z. */
function ivy(k: Kit, r: Rng, w: number, h: number, n: number) { for (let i = 0; i < n; i++) { const v = r.next() ** 1.5, x = (r.next() - 0.5) * w * (1 - v * 0.6), y = v * h, s = r.range(0.16, 0.34), a = r.range(-1, 1), c = Math.cos(a) * s, q = Math.sin(a) * s, z = r.range(0.03, 0.16); k.mat(r.pick(IVY), K.leaf); k.tri([x - c, y - q, z], [x + q * 0.9, y - c * 0.9, z + 0.09], [x + c, y + q, z]); k.tri([x - c, y - q, z], [x + c, y + q, z], [x - q * 0.6, y + c * 0.8, z + 0.05]); } }
/** A box of flowers under a sill, `w` wide. */
export function flowers(k: Kit, r: Rng, w: number, x = 0, y = 0, z = 0) { k.mat(OAK, K.leaf).box(x, y - 0.2, z + 0.13, w, 0.2, 0.24); const c = r.pick(BLOOM); for (let i = 0, n = Math.round(w / 0.13); i < n; i++) { const u = x + ((i + 0.5) / n - 0.5) * w, s = r.range(0.08, 0.14), q = y + r.range(0.03, 0.15); k.mat(r.chance(0.5) ? r.pick(IVY) : r.chance(0.8) ? c : r.pick(BLOOM), K.leaf); const d = z + 0.13 + r.range(-0.08, 0.12); k.tri([u - s, q, d], [u + s, q, d + 0.04], [u, q + s * 1.3, d]); k.tri([u - s, q - 0.03, d + 0.05], [u + s, q - 0.05, d], [u, q - s * 1.5, d + 0.13]); } }
/** What is hung on the front of one house. Lights go into `lamps`, and windows that somebody is awake behind are lit. */
export function dress(k: Kit, h: House, g: Ground, lamps: Lamp[], o: { open?: boolean; sign?: boolean; lean?: boolean } = {}) {
  const r = new Rng(h.seed ^ 0xd0), F = floorsOf(h), wall = washOf(h), paint = r.pick(PAINT), known = !!h.id, du = known ? 0 : r.range(-0.5, 0.5) * h.hx, D = front(h, du, 0.4, 0, F), y0 = g(D.p[0] + Math.sin(D.a) * 0.6, D.p[2] + Math.cos(D.a) * 0.6);
  // The door: a step worn in the middle, a frame that is no longer square, and a lamp.
  k.at(D.p[0], y0, D.p[2], () => {
    const w = known ? 1.35 : r.range(0.95, 1.15), H = known ? 2.35 : r.range(1.95, 2.15), s = r.range(-0.07, 0.07); k.mat([0.24, 0.21, 0.17], K.wall).box(0, -0.3, 0.32, w + 0.7, 0.42, 0.7, 0.05); k.mat(paint, K.leaf).quad([-w / 2, 0.12, 0.08], [w / 2, 0.12, 0.08], [w / 2 + s, H, 0.08], [-w / 2 + s, H, 0.08]); k.mat(dim(paint, 0.55), K.leaf); for (const e of [-1, 1]) for (const [b, t] of [[0.3, 0.9], [1.05, H - 0.45]] as const) k.quad([e * w * 0.24 - w * 0.17, b, 0.1], [e * w * 0.24 + w * 0.17, b, 0.1], [e * w * 0.24 + w * 0.17 + s * 0.6, t, 0.1], [e * w * 0.24 - w * 0.17 + s * 0.6, t, 0.1]);
    k.mat(OAK, K.leaf); for (const e of [-1, 1]) k.bar([e * (w / 2 + 0.08), 0, 0.08], [e * (w / 2 + 0.08) + s, H + 0.06, 0.08], 0.16, 0.16); k.bar([-w / 2 - 0.24 + s, H + 0.1, 0.1], [w / 2 + 0.24 + s, H + 0.1 + s * 0.6, 0.1], 0.2, 0.2); k.mat(BRASS).ball(w * 0.33, 1.05, 0.13, 0.05, 6);
    if (known || r.chance(0.35)) { k.glow(HONEY, 1.5).quad([-w * 0.36 + s, H + 0.24, 0.07], [w * 0.36 + s, H + 0.24, 0.07], [w * 0.28 + s, H + 0.52, 0.07], [-w * 0.28 + s, H + 0.52, 0.07]); }
    if (known) { k.mat(dim(paint, 1.5), K.leaf); cloth(k, 6, 2, (u, v) => [(u - 0.5) * (h.hx * 1.5), 3.05 - v * 0.75 + Math.sin(u * 19) * 0.03 * v, 0.1 + v * 1.25]); }
  }, D.a);
  if (known || r.chance(0.6)) { const q = front(h, du + (r.chance(0.5) ? 1 : -1) * 0.95, 2.9, 0.42, F), y = y0 + 2.75; k.mat(IRON).rod([q.p[0] - Math.sin(q.a) * 0.42, y + 0.1, q.p[2] - Math.cos(q.a) * 0.42], [q.p[0], y, q.p[2]], 0.02, 4); glowworm(k, q.p[0], y, q.p[2], known ? 0.24 : 0.17, WARM, 4); lamps.push({ x: q.p[0], y: y - 0.5, z: q.p[2], c: WARM, p: known ? 6.5 : 4.2, r: known ? 11 : 8, far: true }); }
  if (o.sign && known) { const q = front(h, -h.hx * 0.7, 3.9, 0.1, F); k.at(q.p[0], y0 + 3.9, q.p[2], () => { k.mat(IRON).rod([0, 0.5, 0], [0, 0.42, 1.5], 0.026, 5); k.rod([0, -0.1, 0], [0, 0.42, 0.9], 0.016, 4); }, q.a); }
  // Windows of their own, above: shutters, a box of flowers, and somebody in, or not.
  for (let i = 1; i < F.length; i++) { const f = F[i]!, n = o.lean ? (r.chance(0.5) ? 1 : 0) : Math.max(1, Math.round(h.hx / 2.3)); if (i > 2 && o.lean) break; for (let j = 0; j < n; j++) { if (r.chance(0.16)) continue; const u = ((j + 0.5) / n - 0.5) * 1.5 * h.hx + r.range(-0.2, 0.2), y = f.b + 0.85, { p, a } = front(h, u, y, 0, F), lit = r.chance(0.55), bow = r.chance(0.2); k.at(p[0], p[1], p[2], () => {
    const w = r.range(0.72, 1.05), H = Math.min(f.t - f.b - 1.3, r.range(1.1, 1.45)), d = bow ? 0.5 : 0.07; if (bow) { k.mat(wall, K.wall).box(0, -0.45, 0.2, w + 0.35, 0.45, 0.62); k.mat(tileOf(h), K.tile).quad([-w / 2 - 0.3, H + 0.05, 0.62], [w / 2 + 0.3, H + 0.05, 0.62], [w / 2 + 0.1, H + 0.45, 0], [-w / 2 - 0.1, H + 0.45, 0]); for (const e of [-1, 1]) { k.mat(OAK, K.leaf).box(e * (w / 2 + 0.1), 0, 0.27, 0.1, H + 0.05, 0.5); } }
    if (lit) k.glow(r.chance(0.8) ? HONEY : ROSE, r.range(0.55, 1.25)); else k.mat([0.03, 0.04, 0.05], K.glass); k.quad([-w / 2, 0, d], [w / 2, 0, d], [w / 2, H, d], [-w / 2, H, d]); k.mat(OAK, K.leaf); k.box(0, -0.09, d, w + 0.2, 0.09, 0.14); k.box(0, H, d, w + 0.2, 0.1, 0.1); for (const e of [-1, 0, 1]) k.box((e * (w + 0.06)) / 2, 0, d, e ? 0.07 : 0.035, H, 0.07); k.box(0, H * 0.6, d, w, 0.035, 0.05);
    if (!bow) { k.mat(paint, K.leaf); for (const e of [-1, 1]) { const t = r.chance(0.8) ? r.range(0.06, 0.35) : 0.9, q = w * 0.5, c = Math.cos(t) * q, s = Math.sin(t) * q, x = e * (w / 2 + 0.05); k.quad([x, -0.02, 0.1], [x + e * c, -0.02, 0.1 + s], [x + e * c, H + 0.02, 0.1 + s], [x, H + 0.02, 0.1]); k.quad([x + e * c, -0.02, 0.1 + s], [x, -0.02, 0.1], [x, H + 0.02, 0.1], [x + e * c, H + 0.02, 0.1 + s]); } }
    if (r.chance(bow ? 0.7 : 0.45)) flowers(k, r, w + 0.1, 0, -0.06, bow ? 0.5 : 0.05);
  }, a); } }
  if (r.chance(0.3)) { const q = front(h, r.pick([-1, 1]) * h.hx * 0.6, 0.2, 0.02, F); k.at(q.p[0], y0, q.p[2], () => ivy(k, r, 2.6, Math.min(8, h.h), o.lean ? 40 : 90), q.a, 0); }
}
/** A line across the lane with somebody's week on it. */
export function washing(k: Kit, a: P3, b: P3, r: Rng) {
  const turn = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), cs = Math.cos(turn), sn = Math.sin(turn), n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.85);
  swag(k, a, b, 0.5, n, (p) => { if (r.chance(0.16)) return; const c = r.pick(WASHING), q = r.int(0, 3), w = r.range(0.28, 0.4), l = r.range(0.5, 1.15), s = r.range(-1, 1); k.mat(c, K.leaf); const sheet = (u0: number, u1: number, y0: number, y1: number) => cloth(k, 1, 3, (u, v) => { const x = (u0 + (u1 - u0) * u) * w, y = y0 + (y1 - y0) * v, z = Math.sin(v * 2.4 + s) * 0.16 * v; return [p[0] + x * cs + z * sn, p[1] - 0.01 - y, p[2] - x * sn + z * cs]; });
    if (q === 0) { sheet(-0.7, 0.7, 0, l * 0.75); sheet(-1.25, -0.7, 0.02, 0.34); sheet(0.7, 1.25, 0.02, 0.34); } else if (q === 1) { sheet(-0.7, 0.7, 0, 0.22); sheet(-0.7, -0.08, 0.22, l); sheet(0.08, 0.7, 0.22, l); } else if (q === 2) sheet(-1.15, 1.15, 0, l); else { sheet(-0.8, -0.3, 0, 0.4); sheet(0.25, 0.75, 0, 0.4); } });
}
/** A humped bridge from `a` to `b`, `w` wide, as `steps` stones. Says where each is, for feet: middle, length along, height, slope. */
export function bridge(k: Kit, a: P3, b: P3, w: number, hump: number, lamps: Lamp[]): { x: number; z: number; r: number; hx: number; hz: number; y: number; sz: number }[] {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), r = Math.atan2(dx, dz), n = 10, O: ReturnType<typeof bridge> = [], y = (t: number) => a[1] + (b[1] - a[1]) * t + hump * Math.sin(t * Math.PI), q = new Rng(Math.round(a[0] * 91 + b[2] * 7) >>> 0), W = (t: number) => w / 2 + 0.5 * (Math.abs(t - 0.5) * 2) ** 2;
  const at = (t: number, u: number, h: number): P3 => [a[0] + dx * t + Math.cos(r) * u, h, a[2] + dz * t - Math.sin(r) * u];
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, y0 = y(t0), y1 = y(t1), under = (t: number) => a[1] + (b[1] - a[1]) * t + (hump - 0.55) * Math.sqrt(Math.max(0, 1 - (Math.abs(t - 0.5) * 2.5) ** 2)) - (Math.abs(t - 0.5) > 0.4 ? 1.5 : 0.35); for (let j = 0; j < 4; j++) { const s = q.range(0.75, 1.15), u = (e: number, t: number) => ((e / 4) * 2 - 1) * W(t); k.mat([0.27 * s, 0.23 * s, 0.18 * s], K.wall, j); k.quad(at(t0, u(j, t0), y0), at(t1, u(j, t1), y1), at(t1, u(j + 1, t1), y1), at(t0, u(j + 1, t0), y0)); }
    for (const e of [-1, 1]) { const A = W(t0) * e, B = W(t1) * e, s = q.range(0.8, 1.1); k.mat([0.34 * s, 0.25 * s, 0.17 * s], K.wall); const F = [at(t0, A, under(t0)), at(t1, B, under(t1)), at(t1, B, y1 + 0.75), at(t0, A, y0 + 0.75)] as const; for (const d of [0, 0.3]) { const S = F.map((p) => [p[0] - Math.cos(r) * d * e, p[1], p[2] + Math.sin(r) * d * e] as P3); if ((e > 0) === !d) k.quad(S[1]!, S[0]!, S[3]!, S[2]!); else k.quad(S[0]!, S[1]!, S[2]!, S[3]!); } const c = (t: number, u: number, h: number) => at(t, u * e, h); k.mat([0.38 * s, 0.33 * s, 0.25 * s], K.wall); const top = [c(t0, W(t0) + 0.06, y0 + 0.8), c(t1, W(t1) + 0.06, y1 + 0.8), c(t1, W(t1) - 0.36, y1 + 0.8), c(t0, W(t0) - 0.36, y0 + 0.8)] as const; if (e > 0) k.quad(top[0], top[3], top[2], top[1]); else k.quad(top[0], top[1], top[2], top[3]); }
    const [mx, , mz] = at((t0 + t1) / 2, 0, 0); O.push({ x: mx, z: mz, r, hx: w / 2, hz: L / n / 2 + 0.02, y: (y0 + y1) / 2, sz: (y1 - y0) / (L / n) }); }
  for (const [t, e] of [[0.08, -1], [0.92, 1]] as const) { const p = at(t, e * (W(t) - 0.15), y(t) + 0.7); k.mat(IRON).rod(p, [p[0], p[1] + 1.9, p[2]], 0.045, 6); glowworm(k, p[0], p[1] + 2.5, p[2], 0.24, WARM, 4.2); lamps.push({ x: p[0], y: p[1] + 1.9, z: p[2], c: WARM, p: 6, r: 12, far: true }); }
  return O;
}
/** A rowing boat, long in z, with a lantern in the bow. */
export function boat(k: Kit, c: Rgb) { const n = 9, half = (t: number) => 0.72 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06)) ** 0.6, P = (t: number, s: number, v: number): P3 => [s * half(t) * (0.55 + 0.45 * v), 0.02 + v * (0.42 + 0.34 * Math.abs(t - 0.5) ** 2 * 4) - 0.14, (t - 0.5) * 4.4 * (0.9 + 0.1 * v)]; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = i / n, b = (i + 1) / n, Q = [P(a, s, 0), P(b, s, 0), P(b, s, 1), P(a, s, 1)] as const; k.mat(c, K.leaf); if (s > 0) { k.quad(Q[1], Q[0], Q[3], Q[2]); k.mat(WOOD, K.leaf).quad(Q[0], Q[1], Q[2], Q[3]); k.quad(P(a, -1, 0), P(b, -1, 0), Q[1], Q[0]); } else { k.quad(Q[0], Q[1], Q[2], Q[3]); k.mat(WOOD, K.leaf).quad(Q[1], Q[0], Q[3], Q[2]); } } k.mat(WOOD, K.leaf); for (const z of [-1, 0.2, 1.2]) k.box(0, 0.14, z, 1.15, 0.05, 0.28); k.mat(IRON).rod([0, 0.4, -2], [0, 1.3, -2.1], 0.02, 4); glowworm(k, 0, 1.55, -2.1, 0.17); }

/** Water that moves, with the lanterns of the street in it. One ribbon of it, along a line, at a height that goes down with the land. */
export function water(lit: LitUniforms, time: { value: number }): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.016, 0.034, 0.03), roughness: 0.07, metalness: 0 }), lit, {
    key: 'oldwater', uniforms: { uOldT: time } as never, vertPars: 'varying vec3 vOld; varying mat3 vOldM;', vertBegin: 'vOld = position; vOldM = mat3(modelMatrix);', fragPars: 'varying vec3 vOld; varying mat3 vOldM; uniform float uOldT;',
    normal: 'vec2 oq = vOld.xz; float ot = uOldT; vec2 od = vec2(cos(oq.x * 2.1 + oq.y * 1.3 - ot * 1.9) + 0.6 * cos(oq.x * 5.3 - oq.y * 3.7 - ot * 2.7), cos(oq.y * 2.7 - oq.x * 1.1 + ot * 1.3) + 0.6 * cos(oq.y * 6.1 + oq.x * 4.3 - ot * 3.1)) * 0.026; normal = normalize(normal + mat3(viewMatrix) * mat3(vOldM) * vec3(od.x, 0.0, od.y));', wet: '0.5',
  });
}
export function ribbon(l: Lane, y: Ground, w = l.half): THREE.BufferGeometry { const n = l.pts.length, P = new Float32Array(n * 9), N = new Float32Array(n * 9), I: number[] = []; l.pts.forEach((_, i) => { const q = along(l, i / (n - 1)); for (let j = 0; j < 3; j++) { const u = (j - 1) * w, o = (i * 3 + j) * 3, x = q.x - q.dz * u, z = q.z + q.dx * u; P[o] = x; P[o + 1] = y(q.x, q.z); P[o + 2] = z; N[o + 1] = 1; } if (i) for (let j = 0; j < 2; j++) { const a = (i - 1) * 3 + j, b = a + 1, c = a + 3, d = c + 1; I.push(a, b, c, b, d, c); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g; }
/** A kerb of old stones on one side of a way. */
export function kerb(k: Kit, l: Lane, off: number, g: Ground, seed: number, h = 0.38, gap: (x: number, z: number) => boolean = () => false) { const r = new Rng(seed), long = longOf(l); for (let s = 0; s < long;) { const w = r.range(0.8, 1.5), a = along(l, s / long), x = a.x - a.dz * off, z = a.z + a.dx * off; s += w + 0.03; if (gap(x, z) || Math.abs(x) > 84 || Math.abs(z) > 84) continue; const t = r.range(0.8, 1.15); k.mat([0.3 * t, 0.26 * t, 0.2 * t], K.wall, s).at(x, g(x, z) - 0.5, z, () => k.box(0, 0, 0, 0.46, 0.5 + h * r.range(0.85, 1.1), w, 0.05), Math.atan2(a.dx, a.dz)); } }

/** What passes for a cat on this street: two ears, a long thought, and a tail with a kink in it. Stands at the origin looking along +z, about 30 cm high. Sitting, or on its way. */
export function cat(c: Rgb, sit: boolean): THREE.BufferGeometry {
  const k = new Kit(), d = dim(c, 0.6), eye: Rgb = [0.5, 1, 0.35]; k.mat(c, K.leaf);
  if (sit) { k.at(0, 0, -0.03, () => k.lathe([[0.1, 0], [0.115, 0.08], [0.075, 0.22], [0.04, 0.29], [0, 0.3]], 8)); k.ball(0, 0.335, 0.03, 0.068, 8, 0.06); for (const e of [-1, 1]) { k.tri([e * 0.065, 0.36, 0.02], [e * 0.015, 0.385, 0.03], [e * 0.055, 0.45, 0.015]); k.tri([e * 0.015, 0.385, 0.03], [e * 0.065, 0.36, 0.02], [e * 0.055, 0.45, 0.015]); k.mat(d, K.leaf).rod([e * 0.035, 0.14, 0.05], [e * 0.04, 0, 0.1], 0.02, 5); k.mat(c, K.leaf); } const T: P3[] = [[0.08, 0.03, -0.08], [0.2, 0.03, -0.02], [0.24, 0.03, 0.1], [0.17, 0.06, 0.15], [0.19, 0.13, 0.16]]; for (let i = 0; i < 4; i++) k.rod(T[i]!, T[i + 1]!, 0.02, 5); k.glow(eye, 1.6); for (const e of [-1, 1]) k.ball(e * 0.028, 0.345, 0.088, 0.011, 5); }
  else { k.at(0, 0.2, 0, () => k.lathe([[0, -0.2], [0.06, -0.17], [0.07, 0], [0.06, 0.16], [0, 0.2]], 8), 0, Math.PI / 2); k.ball(0, 0.27, 0.23, 0.06, 8, 0.052); for (const e of [-1, 1]) { k.tri([e * 0.058, 0.29, 0.22], [e * 0.014, 0.31, 0.23], [e * 0.05, 0.37, 0.21]); k.tri([e * 0.014, 0.31, 0.23], [e * 0.058, 0.29, 0.22], [e * 0.05, 0.37, 0.21]); for (const z of [-0.14, 0.13]) k.rod([e * 0.04, 0.18, z], [e * 0.045, 0, z + e * 0.05], 0.017, 5); } const T: P3[] = [[0, 0.24, -0.18], [0, 0.38, -0.27], [0.05, 0.46, -0.24], [0.02, 0.56, -0.3]]; for (let i = 0; i < 3; i++) k.rod(T[i]!, T[i + 1]!, 0.017, 5); k.glow(eye, 1.6); for (const e of [-1, 1]) k.ball(e * 0.024, 0.28, 0.282, 0.01, 5); }
  return k.build();
}
/** The bell: 1.5 m across, and without what makes it ring unless told. */
export function bellCup(k: Kit) { k.mat([0.34, 0.2, 0.07]).lathe([[1.05, -1.5], [0.98, -1.42], [0.72, -0.9], [0.6, -0.35], [0.42, -0.08], [0, 0]], 24); k.mat([0.16, 0.1, 0.05]).lathe([[0, -0.12], [0.5, -0.4], [0.9, -1.45], [1.05, -1.5]], 24); k.mat(OAK, K.leaf).box(0, 0, 0, 2.9, 0.34, 0.34, 0.04); k.mat(IRON); for (const s of [-1, 1]) k.box(s * 0.3, -0.12, 0, 0.1, 0.5, 0.42); }
/** A tripod to look along straight things with. */
export function level(k: Kit) { k.mat([0.45, 0.3, 0.1], K.leaf); for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; k.rod([0, 1.35, 0], [Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55], 0.025, 5); } k.mat([0.07, 0.07, 0.08]).box(0, 1.35, 0, 0.16, 0.16, 0.16, 0.02); k.mat(BRASS).rod([0, 1.46, -0.2], [0, 1.46, 0.24], 0.045, 10); k.glow([1, 0.2, 0.1], 2.4).ball(0, 1.55, 0, 0.025, 6); }
/** The bulldozer: his colours, a long straight blade, and somebody's flask on the seat. Blade towards +z. */
export function dozer(k: Kit) {
  const Y: Rgb = [0.3, 0.02, 0.025], D: Rgb = [0.05, 0.05, 0.055]; for (const s of [-1, 1]) { k.mat(D).box(s * 1.25, 0.05, 0, 0.62, 1.0, 4.4, 0.3); for (let i = 0; i < 9; i++) k.mat([0.09, 0.09, 0.1]).box(s * 1.25, 1.03, -1.9 + i * 0.47, 0.68, 0.08, 0.2, 0.02); for (let i = 0; i < 4; i++) k.at(s * 1.58, 0.52, -1.5 + i, () => k.mat([0.12, 0.12, 0.13]).lathe([[0.36, 0], [0.36, 0.05], [0, 0.07]], 12), 0, 0, -s * Math.PI / 2); }
  k.mat(Y, K.paint).box(0, 0.75, 0.3, 1.9, 1.15, 3, 0.12); k.box(0, 1.9, 1.05, 1.3, 0.5, 1.5, 0.12); k.mat(Y, K.paint).box(0, 1.8, -0.9, 1.9, 0.12, 1.8, 0.04); for (const a of [-1, 1]) for (const b of [-1.7, -0.15]) k.mat(D).box(a * 0.85, 1.9, b, 0.1, 1.5, 0.1); k.mat(Y, K.paint).box(0, 3.4, -0.92, 2.1, 0.12, 1.95, 0.05); k.mat(D).box(0, 1.9, -1.1, 0.6, 0.5, 0.6, 0.1); k.rod([0.5, 2.3, 1.3], [0.5, 3.7, 1.3], 0.08, 8);
  for (const s of [-1, 1]) k.mat(D).bar([s * 1.1, 0.7, 1], [s * 1.1, 0.55, 2.7], 0.2, 0.24); k.mat([0.42, 0.42, 0.44]).box(0, 0.12, 2.85, 4.2, 1.35, 0.16, 0.04); k.mat(BRASS).box(0, 1.47, 2.85, 4.2, 0.08, 0.2); for (const s of [-1, 1]) k.glow([1, 0.9, 0.7], 2.2).ball(s * 0.45, 2.1, 1.82, 0.12, 8); k.at(0.5, 2.4, -1, () => k.mat([0.1, 0.3, 0.3]).lathe([[0.06, 0], [0.06, 0.24], [0.03, 0.27], [0, 0.27]], 8));
}
/** A cross of chalk on a door, 1.2 m wide, facing +z. */
export function chalk(k: Kit, s = 1) { k.mat([0.8, 0.8, 0.78], K.leaf); for (const e of [-1, 1]) k.quad([-0.5 * s * e - 0.05, -0.5 * s, 0.01 + e * 0.004], [-0.5 * s * e + 0.05, -0.5 * s, 0.01 + e * 0.004], [0.5 * s * e + 0.05, 0.5 * s, 0.01 + e * 0.004], [0.5 * s * e - 0.05, 0.5 * s, 0.01 + e * 0.004]); }
/** A round table and its stools, with a lamp on it. */
export function table(k: Kit, r: Rng, lamps: Lamp[] | null, at: P3, n = 3) { k.at(at[0], at[1], at[2], () => { k.mat(OAK, K.leaf).lathe([[0.24, 0], [0.05, 0.08], [0.05, 0.7], [0.5, 0.72], [0.5, 0.77], [0, 0.77]], 9); k.mat([0.5, 0.45, 0.36]).lathe([[0, 0.77], [0.09, 0.78], [0.12, 0.88], [0.05, 0.95], [0, 0.97]], 8); k.glow(WARM, 2.2).ball(0.24, 0.84, 0.1, 0.045, 6); for (let i = 0; i < n; i++) { const a = r.next() * 0.5 + (i / n) * TAU; k.at(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95, () => { k.mat(mix(OAK, WOOD, 0.5), K.leaf).lathe([[0.17, 0], [0.05, 0.05], [0.05, 0.4], [0.2, 0.44], [0, 0.46]], 7); }, a); } }, r.next() * 6, r.range(-0.02, 0.02)); lamps?.push({ x: at[0], y: at[1] + 1.4, z: at[2], c: WARM, p: 2.6, r: 5 }); }
/** A whole house of theirs in metres one can take away again: for the row that may have to go. As the city draws the rest. */
export function hut(k: Kit, h: House, y0: number) {
  const F = floorsOf(h), wall = washOf(h), tile = tileOf(h), r = new Rng(h.seed), lean = (y: number): P2 => [h.lean[0] * y, h.lean[1] * y], ring = (f: Floor, y: number, e = 0): P3[] => { const [cx, cz] = out(h, 0, f.out), L = lean(y), a = h.r + f.turn; return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => { const [x, z] = out({ x: cx, z: cz, r: a }, u * (f.hx + e), v * (f.hz + e)); return [x + L[0], y0 + y, z + L[1]] as P3; }); };
  const wrap = (A: P3[], B: P3[]) => { for (let i = 0; i < 4; i++) k.quad(A[(i + 1) % 4]!, A[i]!, B[i]!, B[(i + 1) % 4]!); };
  F.forEach((f, i) => { k.mat(i ? wall : [0.3, 0.19, 0.13], K.wall, i); wrap(ring(f, i ? f.b : -1), ring(f, f.t)); k.mat(OAK, K.leaf); if (i) { const A = ring(f, f.b, 0.08), B = ring(f, f.b + 0.2, 0.08); k.quad(A[0]!, A[1]!, A[2]!, A[3]!); wrap(A, B); for (const c of [0, 1, 2, 3]) { const p = ring(f, f.b, 0.03)[c]!, q = ring(f, f.t, 0.03)[c]!; k.bar(p, q, 0.17, 0.17); } const a = ring(f, f.b, 0.04), b = ring(f, f.t, 0.04); k.bar(a[2]!, [(b[2]![0] + b[3]![0]) / 2, b[2]![1], (b[2]![2] + b[3]![2]) / 2], 0.12, 0.1); } });
  const T = F[F.length - 1]!, E = ring(T, h.h, 0.5), rise = Math.min(T.hx, T.hz) * r.range(1.2, 1.7), m = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, a[1] + rise, (a[2] + b[2]) / 2], R0 = m(E[0]!, E[3]!), R1 = m(E[1]!, E[2]!); k.mat(tile, K.tile); k.quad(E[3]!, E[2]!, R1, R0); k.quad(E[1]!, E[0]!, R0, R1); k.mat(wall, K.wall); k.tri(E[0]!, E[3]!, R0); k.tri(E[2]!, E[1]!, R1); k.mat(OAK, K.leaf).quad(E[0]!, E[1]!, E[2]!, E[3]!); const c = out(h, h.hx * 0.5, -0.5); k.mat([0.24, 0.12, 0.08], K.wall).box(c[0], y0 + h.h, c[1], 0.7, rise + 0.9, 0.7, 0.03);
}
