import type * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { AISLE, NAVE, court, market } from '../../universe/civic/bazaar';
import type { Live, Lump } from '../../game/towns/civic-live/stand';
import { Mat } from '../streetkit';
import { banner } from './extras';
import { arch, blend, dim, type P3, type Piece, type Stand } from './kit';

const CREAM: Rgb = [0.66, 0.6, 0.48];
type Curve = [number, number][];
/** One vault: tiles or plates or shell outside, plaster and ribs inside, and a strip of glass along the top. */
function vault(p: Piece, half: number, rise: number, y: number, a: number, b: number, at: number, turned: boolean, bay: number, tone: number) {
  const { s } = p, P = s.pal, st = s.style, full = arch(half, rise, 14, st === 'organic' ? 0.5 : st === 'patched' ? 0 : 0.28) as Curve, out = full.map(([q, h]) => [q * 1.03, h + 0.32] as [number, number]), cut = (c: Curve, i: number, j: number) => c.slice(i, j);
  const c = tone % 3 === 2 && st === 'patched' ? P.paint2 : tone % 2 ? P.roof2 : P.roof;
  if (st === 'clean') p.use(Mat.Plain, P.trim); else if (st === 'patched') p.use(Mat.Plate, c, P.metal, 1.6); else p.use(Mat.Tile, st === 'brass' ? blend(c, [0.42, 0.17, 0.08], 0.75) : c, st === 'brass' ? [0.3, 0.12, 0.06] : dim(c, 0.6), 0.6);
  p.along(cut(out, 0, 6), a, b, at, turned, y); p.along(cut(out, 9, 15), a, b, at, turned, y);
  p.use(Mat.Plain, st === 'patched' ? dim(P.wall, 0.9) : CREAM); p.along(cut(full, 0, 6).reverse() as Curve, a, b, at, turned, y); p.along(cut(full, 9, 15).reverse() as Curve, a, b, at, turned, y);
  p.use(Mat.Glaze, blend(P.glass, [1, 0.9, 0.7], 0.5), P.dark, 0.9); p.along(cut(out, 5, 10).map(([q, h]) => [q, h + 0.25] as [number, number]), a, b, at, turned, y);
  const n = Math.max(1, Math.round(Math.abs(b - a) / bay)); p.use(Mat.Plain, st === 'patched' ? P.metal : P.trim);
  for (let i = 0; i <= n; i++) { const t = a + ((b - a) * i) / n; for (let j = 1; j < full.length; j++) { const q = full[j - 1]!, r = full[j]!, at3 = (e: readonly [number, number]): P3 => (turned ? [at + e[0] * 0.98, y + e[1] - 0.05, t] : [t, y + e[1] - 0.05, at + e[0] * 0.98]); p.beam(at3(q), at3(r), 0.5, 0.45); } }
}
/** The open end of a vault, over whatever is below it: glass in a fan. */
function lunette(p: Piece, half: number, rise: number, y: number, at: number, mid: number, turned: boolean, out: number) {
  const P = p.s.pal, c = arch(half, rise, 14, p.s.style === 'organic' ? 0.5 : p.s.style === 'patched' ? 0 : 0.28); p.use(Mat.Glaze, P.glow, P.dark, 1); p.gable(c, at, mid, turned, y, out);
}
/** A dome on a ring of windows, in whatever the town builds its best roofs of. */
export function crown(p: Piece, x: number, y: number, z: number, r: number, drum: number, tall = 1.05, n = 32) {
  const P = p.s.pal, st = p.s.style; p.use(Mat.Plain, P.trim); p.lathe(x, y - 0.6, z, [[r * 0.98, 0], [r * 1.08, 0.5], [r * 1.08, 0.9], [r, 1]], n);
  p.use(Mat.Glaze, P.glow, P.trim, drum * 0.62); p.lathe(x, y + 0.4, z, [[r * 0.96, 0], [r * 0.96, drum]], n); p.use(Mat.Plain, P.trim); for (let i = 0; i < n / 2; i++) { const a = (i / (n / 2)) * 6.2832; p.box(x + Math.cos(a) * r * 0.98, y + 0.4 + drum / 2, z + Math.sin(a) * r * 0.98, r * 0.035, drum / 2, r * 0.05, a); } p.lathe(x, y + drum, z, [[r * 0.96, 0], [r * 1.07, 0.4], [r * 1.07, 0.9], [r, 1.1]], n);
  const b = y + drum + 1; if (st === 'crystal') { p.use(Mat.Glaze, P.glass, P.trim, 1.6); p.lathe(x, b, z, [[r, 0], [r * 0.86, r * 0.5], [r * 0.5, r * 1.1], [0.05, r * 1.9]], 8); return b + r * 1.9; }
  if (st === 'clean') { p.use(Mat.Glaze, P.glass, P.trim, 1.7); p.dome(x, b, z, r, tall * 0.8, n, 8); } else { if (st === 'patched') p.use(Mat.Plate, P.paint2, P.metal, 1.9); else p.use(Mat.Tile, P.roof, P.roof2, 0.8); p.dome(x, b, z, r, tall, n, 9); }
  const top = b + r * (st === 'clean' ? tall * 0.8 : tall); p.use(Mat.Metal, st === 'patched' ? P.metal : [0.6, 0.38, 0.1]); if (st !== 'clean') for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; for (let j = 0; j < 8; j++) { const u = (j / 9) * 1.5708, v = ((j + 1) / 9) * 1.5708; p.rod([x + Math.cos(a) * Math.cos(u) * r * 1.01, b + Math.sin(u) * r * tall * 1.01, z + Math.sin(a) * Math.cos(u) * r * 1.01], [x + Math.cos(a) * Math.cos(v) * r * 1.01, b + Math.sin(v) * r * tall * 1.01, z + Math.sin(a) * Math.cos(v) * r * 1.01], r * 0.013, 3); } }
  p.lathe(x, top - 0.3, z, [[r * 0.13, 0], [r * 0.13, r * 0.12], [r * 0.05, r * 0.16], [r * 0.09, r * 0.27], [r * 0.03, r * 0.36], [0.02, r * 0.62]], 10); return top;
}
/** An arch over a way through, picked out in stone, with patterned tiles about it. */
function archway(p: Piece, x: number, z: number, half: number, foot: number, rise: number, out: number, turned: boolean, frame: number) {
  const P = p.s.pal, look = p.s.look, c = arch(half, rise, 14, 0.3), at = (q: readonly [number, number], o = 0): P3 => (turned ? [x + out * o, foot + q[1], z + q[0]] : [x + q[0], foot + q[1], z + out * o]);
  p.use(Mat.Plain, P.trim); for (let i = 1; i < c.length; i++) p.beam(at(c[i - 1]!, 0.1), at(c[i]!, 0.1), 0.9, 0.7);
  // Spandrels: what is left between the arch and its frame, in small bright tiles.
  p.use(Mat.Tile, look.cloth[2]!, look.cloth[1]!, 0.42); const n: P3 = turned ? [out, 0, 0] : [0, 0, out], top = rise + frame;
  for (let i = 1; i < c.length; i++) { const a = c[i - 1]!, b = c[i]!, k = [[a[0], top], [b[0], top], [b[0], b[1]], [a[0], a[1]]].map((q) => p.g.v(...at(q as [number, number], 0.06), ...n, (q[0]! + 24) / 64, (24 - q[1]!) / 64)); p.g.tri(k[0]!, k[1]!, k[2]!); p.g.tri(k[0]!, k[2]!, k[3]!); }
}
/** Big paper lanterns that lift, on lines: the town's own stars. */
function lanterns(s: Stand, spots: readonly P3[], up: number) {
  const r = s.rng(71); return spots.map(([x, y, z], i) => {
    const f = s.frame(x, y + up, z), p = s.piece(f, 20), c = s.look.cloth[i % s.look.cloth.length]!, k = 2.6 + r.range(0, 1.2), glow = blend(c, [1, 0.6, 0.25], 0.45);
    for (let j = 0; j < 12; j++) { p.use(Mat.Lamp, j % 2 ? glow : blend(glow, [1, 0.85, 0.6], 0.55), glow, 2.4); p.lathe(0, 0, 0, [[k * 0.34, -k * 1.1], [k * 0.82, -k * 0.7], [k, 0], [k * 0.86, k * 0.7], [k * 0.42, k * 1.12], [0.05, k * 1.2]], 2, (j / 12) * 6.2832, ((j + 1) / 12) * 6.2832); }
    p.use(Mat.Metal, s.pal.metal); p.ring(0, -k * 1.1, 0, k * 0.36, 0.12, 14); p.rod([0, k * 1.2, 0], [0, k * 1.5, 0], 0.1, 5); for (let j = 0; j < 4; j++) { const a = j * 1.571; p.rod([Math.cos(a) * k * 0.34, -k * 1.1, Math.sin(a) * k * 0.34], [0, -k * 2.1, 0], 0.03, 3); } p.use(Mat.Cloth, c); for (let j = 0; j < 8; j++) { const a = j * 0.785; p.rod([Math.cos(a) * k * 0.36, -k * 1.1, Math.sin(a) * k * 0.36], [Math.cos(a) * k * 0.36, -k * 1.7, Math.sin(a) * k * 0.36], 0.05, 3, 0.01); } p.done();
    const line = s.frame(x, y, z), q = s.piece(line, 60); q.use(Mat.Plain, [0.3, 0.24, 0.16]); q.rod([0, 0, 0], [0, 1, 0], 0.045, 3); q.done();
    return { f, line, x, y, z, k, ph: r.range(0, 6), up: up * r.range(0.8, 1.25) };
  });
}
type Lantern = ReturnType<typeof lanterns>[number];
const drift = (l: Lantern, t: number) => { const dx = Math.sin(t * 0.23 + l.ph) * 3 + Math.sin(t * 0.61 + l.ph * 2) * 0.8, dz = Math.cos(t * 0.19 + l.ph) * 3, h = l.up - l.k * 2.1 + Math.sin(t * 0.4 + l.ph) * 0.8; l.f.position.set(l.x + dx, l.y + h + l.k * 2.1, l.z + dz); l.f.rotation.set(dz * 0.02, t * 0.05 + l.ph, -dx * 0.02); l.line.scale.set(1, Math.hypot(h, dx, dz), 1); l.line.rotation.set(Math.atan2(dz, h), 0, -Math.atan2(dx, h)); };

function* great(s: Stand): Generator<void, Live> {
  const M = market(s.o), g = NAVE.half, x = M.x, P = s.pal, solid: Lump[] = [], roof = (cx: number, cz: number, hx: number, hz: number, t: number) => solid.push({ x: cx, z: cz, hx, hz, b: t - 1.2, t });
  let i = 0;
  for (const [a, b] of [[M.back - 3, M.mid - g], [M.mid + g, M.zf - 4.6]] as const) for (const c of M.aisles) {
    const p = s.piece(); vault(p, M.half - 0.05, AISLE.rise, AISLE.spring, a, b, c, true, M.bay, i++); if (b < M.mid) lunette(p, M.half, AISLE.rise, AISLE.spring, a, c, true, -1); else lunette(p, M.half, AISLE.rise, AISLE.spring, b, c, true, 1); p.done();
    roof(c, (a + b) / 2, M.half, (b - a) / 2, AISLE.spring + AISLE.rise); yield;
  }
  // The two naves, stopping short of the crossing.
  for (const [a, b] of [[M.back - 0.5, M.mid - g - 0.5], [M.mid + g + 0.5, M.zf - 2.8]] as const) { const p = s.piece(); vault(p, g, NAVE.rise, NAVE.spring + 0.4, a, b, x, true, M.bay, 0); p.done(); roof(x, (a + b) / 2, g, (b - a) / 2, NAVE.spring + NAVE.rise); yield; }
  for (const [a, b] of [[x - M.X + 1.2, x - g - 0.5], [x + g + 0.5, x + M.X - 1.2]] as const) { const p = s.piece(); vault(p, g, NAVE.rise, NAVE.spring + 0.4, a, b, M.mid, false, M.half * 2, 0); lunette(p, g, NAVE.rise, NAVE.spring + 0.4, a < x ? a : b, M.mid, false, a < x ? -1 : 1); p.done(); roof((a + b) / 2, M.mid, (b - a) / 2, g, NAVE.spring + NAVE.rise); yield; }
  // Clerestory: windows between the aisle roofs and the nave's.
  const p = s.piece(), R = g + 2.6, y0 = NAVE.spring + 5;
  for (const e of [-1, 1]) for (const [a, b] of [[M.back, M.mid - g], [M.mid + g, M.zf - 3]] as const) for (let k = 0; k < M.bays; k++) for (const o of [-0.52, 0.52]) { const z = a + ((b - a) * (k + 0.5)) / M.bays; p.use(Mat.Glaze, P.glow, P.dark, 0.8); p.box(x + e * g + o, NAVE.spring - 0.9, z, 0.06, 1, 2.6); }
  // The crossing: four great arches, a ring on their heads, and the dome on that.
  for (const [dx, dz, t] of [[0, 1, false], [0, -1, false], [1, 0, true], [-1, 0, true]] as const) archway(p, x + dx * (g + 0.8), M.mid + dz * (g + 0.8), g - 0.4, NAVE.spring - 3.5, NAVE.rise, dx + dz, t, 3.6);
  for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.7854; p.use(Mat.Plain, CREAM); for (let q = 0; q < 6; q++) { const u = a - 0.7854 + (q / 6) * 1.5708, v = u + 0.2618, w = (t: number): P3 => { const m = Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))); return [x + (Math.cos(t) / m) * (g + 0.6), y0 - 1.6, M.mid + (Math.sin(t) / m) * (g + 0.6)]; }; p.face([x + Math.cos(u) * R * 0.97, y0 + 2.4, M.mid + Math.sin(u) * R * 0.97], [x + Math.cos(v) * R * 0.97, y0 + 2.4, M.mid + Math.sin(v) * R * 0.97], w(v), w(u)); } }
  p.done(); yield;
  const d = s.piece(), top = crown(d, x, y0 + 2.6, M.mid, R, 3.4, 1); solid.push({ x, z: M.mid, hx: R * 0.8, hz: R * 0.8, b: y0 + 7, t: y0 + 12 });
  // A chandelier of a hundred lamps, on one chain.
  d.use(Mat.Metal, [0.55, 0.35, 0.1]); d.rod([x, top - 1, M.mid], [x, y0 - 2, M.mid], 0.07, 4); for (const [r, y, n] of [[4.4, y0 - 2.5, 20], [2.8, y0 - 1.3, 14], [1.4, y0 - 0.3, 8]] as const) { d.use(Mat.Metal, [0.55, 0.35, 0.1]); d.ring(x, y, M.mid, r, 0.09, 24); for (let k = 0; k < 4; k++) { const a = k * 1.571; d.rod([x + Math.cos(a) * r, y, M.mid + Math.sin(a) * r], [x, y0 + 1.5, M.mid], 0.03, 3); } d.use(Mat.Lamp, P.glow, P.glow, 7); for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832; d.g.egg(x + Math.cos(a) * r, y + 0.35, M.mid + Math.sin(a) * r, 0.14, 0.24, 0.14, 6, 4); } }
  d.done(); yield;
  const q = s.piece(); for (const t of M.towers) crown(q, t.x, 24, t.z, 2.6, 1.4, 1.25, 16); for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) crown(q, x + a * (g + (M.X - g) / 2), AISLE.spring + AISLE.rise + 0.6, M.mid + b * (g + ((b > 0 ? M.zf - 4 : M.mid - g) - (b > 0 ? M.mid + g : M.back)) / 2), Math.min(M.half, 6.4), 1.8, 0.95, 24); yield;
  // The street gate and the two at the sides, and the guildhall's door.
  archway(q, x, M.zf + 3.5, g - 1, 7.5, 8.6, 1, false, 1.2); archway(q, x, M.zf - 3.1, g - 1, 7.5, 8.6, -1, false, 1.2); for (const e of [-1, 1]) archway(q, x + e * (M.X + 1.5), M.mid, g - 2.4, 6, 7.6, e, true, 0.8);
  q.emblem(x, 21.2, M.zf + 3.5, 2.4, dim(s.look.cloth[0]!, 0.6), CREAM); archway(q, x, M.back + 0.1, 3.4, 4, 3.4, 1, false, 1.6); q.use(Mat.Glaze, P.glow, P.dark, 0.8); q.box(x, 2, M.back + 0.02, 3.3, 2, 0.06); q.gable(arch(3.4, 3.4, 14, 0.3), M.back + 0.09, x, true, 4); q.use(Mat.Metal, [0.55, 0.35, 0.1]); for (const k of [-3.3, 0, 3.3]) q.box(x + k, 2, M.back + 0.12, 0.12, 2, 0.08); q.emblem(x, 11.6, M.back + 0.12, 1.7, dim(s.look.cloth[0]!, 0.6), CREAM);
  // Cloth across the naves, high up, to break the light.
  const r = s.rng(5); for (const e of [-1, 1]) for (let k = 0; k < M.bays; k++) { const z = M.mid + e * (g + M.bay * (k + 0.5)); for (let j = 0; j < 3; j++) { const c = r.pick(s.look.cloth), zz = z + (j - 1) * 2.4; q.use(Mat.Cloth, c, r.pick(s.look.cloth), 0.8); for (let u = 0; u < 6; u++) { const Y = (t: number) => 13.4 - Math.sin(t * Math.PI) * 1.6 + j * 0.3, A = u / 6, B = (u + 1) / 6, X = (t: number) => x - g + 0.6 + t * (g * 2 - 1.2); q.face([X(A), Y(A), zz - 0.8], [X(B), Y(B), zz - 0.8], [X(B), Y(B), zz + 0.8], [X(A), Y(A), zz + 0.8]); } } }
  q.done(); yield;
  const up = lanterns(s, [...M.towers.map((t): P3 => [t.x, 29, t.z]), [x - g - 2, 26, M.zf], [x + g + 2, 26, M.zf]], 24), flags: THREE.Object3D[] = []; yield;
  for (const e of [-1, 1]) flags.push(banner(s, x + e * (g + 5), 30, M.zf, 5, 2.6, 0.4 * e, s.look.cloth[0]!, CREAM, 0)); const f = s.piece(); f.use(Mat.Metal, P.metal); for (const e of [-1, 1]) f.rod([x + e * (g + 5), 26, M.zf], [x + e * (g + 5), 30.4, M.zf], 0.09, 5); f.done();
  return { solid, update(_dt, t) { for (const l of up) drift(l, t); } };
}

function* lesser(s: Stand): Generator<void, Live> {
  const C = court(s.o), P = s.pal, p = s.piece(), solid: Lump[] = [], x = C.x, gate = 5.2, nz = Math.round((C.in.z1 - C.in.z0) / 6.2), nx = Math.round((C.in.x - gate) / 6.2);
  // Arches between the posts, all the way round.
  const bow = (a: P3, b: P3) => { const c = arch(0.5, 1.5, 8, 0.3), at = (q: readonly [number, number]): P3 => [a[0] + (b[0] - a[0]) * (q[0] + 0.5), 3.5 + q[1], a[2] + (b[2] - a[2]) * (q[0] + 0.5)]; p.use(Mat.Plain, P.trim); for (let i = 1; i < c.length; i++) { const u = at(c[i - 1]!), v = at(c[i]!); p.beam(u, v, 0.8, 0.35); p.face([u[0], 5.2, u[2]], [v[0], 5.2, v[2]], v, u); } };
  for (const e of [-1, 1]) { for (let i = 0; i < nz; i++) { const z = (k: number) => C.in.z0 + ((C.in.z1 - C.in.z0) * k) / nz, X = x + e * (C.in.x + 0.4); bow([X, 0, z(i)], [X, 0, z(i + 1)]); if (i % 2 === 0) { p.use(Mat.Lamp, P.glow, P.glow, 5); p.g.egg(X + e * 2, 3.9, (z(i) + z(i + 1)) / 2, 0.2, 0.3, 0.2, 7, 4); } } for (let i = 0; i < nx; i++) { const X = (k: number) => x + e * (gate + 0.6 + ((C.in.x - gate) * k) / nx); bow([X(i), 0, C.in.z1 + 0.4], [X(i + 1), 0, C.in.z1 + 0.4]); } } yield;
  archway(p, x, C.zf + 1.5, gate - 0.6, 4.4, 4.6, 1, false, 3); archway(p, x, C.zf - C.deep - 0.7, gate - 0.6, 4.4, 4.6, -1, false, 3); p.emblem(x, 14.4, C.zf + 1.62, 1.6, dim(s.look.cloth[0]!, 0.6), CREAM);
  const dz = C.zb + 12; archway(p, x, dz + 0.1, 3, 3.6, 3, 1, false, 2); p.use(Mat.Glaze, P.glow, P.dark, 0.8); p.box(x, 1.8, dz + 0.02, 2.9, 1.8, 0.06); p.gable(arch(3, 3, 14, 0.3), dz + 0.09, x, true, 3.6);
  crown(p, x, 19.2, C.zb + 5.6, 4.6, 1.8, 1, 24); crown(p, C.wind.x, C.wind.t + 1.2, C.wind.z, 3, 0.8, 1.1, 16); for (const e of [-1, 1]) crown(p, x + e * (gate + 2.4), 18.2, C.zf - C.deep / 2 + 0.4, 2, 0.8, 1.3, 14); p.done(); yield;
  // Great striped cloths over half the court, on masts.
  const q = s.piece(), r = s.rng(9); for (const e of [-1, 1]) { const w = C.in.x * 0.42, cx = x + e * C.in.x * 0.56, c = s.look.cloth[e > 0 ? 0 : 2]!, z0 = C.mid - 19, z1 = C.mid + 19, n = 8; q.use(Mat.Cloth, c, CREAM, 1.3); const Y = (u: number, v: number) => 7.6 + 1.6 * Math.cos((v - 0.5) * 6.2832) * 0.6 - Math.sin(u * Math.PI) * 1.1; for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const f = (a: number, b: number): P3 => [cx - w + 2 * w * (a / n), Y(a / n, b / 6), z0 + ((z1 - z0) * b) / 6]; q.face(f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)); } q.use(Mat.Plain, [0.24, 0.14, 0.07]); for (const k of [0, 0.5, 1]) for (const a of [-1, 1]) { const mx = cx + a * w, mz = z0 + (z1 - z0) * k; q.rod([mx, 0, mz], [mx, Y(0, k) + 0.8, mz], 0.13, 7); solid.push({ x: mx, z: mz, hx: 0.2, hz: 0.2, b: 0, t: 8 }); } } void r; q.done(); yield;
  const up = lanterns(s, [[x - 9, 18.4, C.zf - 4], [x + 9, 18.4, C.zf - 4], [C.wind.x, C.wind.t + 6, C.wind.z]], 17); yield;
  return { solid, update(_dt, t) { for (const l of up) drift(l, t); } };
}
export const bazaar = (s: Stand): Generator<void, Live> => (s.part === 'great' ? great(s) : lesser(s));
