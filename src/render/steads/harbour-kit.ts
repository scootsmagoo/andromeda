import { clamp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { Solids, inTo, outOf } from '../../universe/solids';
import type { Bld } from '../../universe/harbourplan';
import type { Lamp, Spark } from '../colonykit';
import { cloth } from '../openkit';
import { K, Kit } from '../stationkit';
import { M } from './harbour-mat';

export type P3 = [number, number, number];
export const dull = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const WOOD: Rgb = [0.2, 0.125, 0.07], DARK: Rgb = [0.05, 0.045, 0.04], IRON: Rgb = [0.075, 0.075, 0.08], ROPE: Rgb = [0.36, 0.29, 0.18], BRASS: Rgb = [0.5, 0.33, 0.1], CHALK: Rgb = [0.5, 0.48, 0.43];
/** What a port paints with. */
export interface PortLook { paint: [Rgb, Rgb, Rgb]; cloth: Rgb[]; wall: Rgb; stone: Rgb; roof: Rgb; wood: Rgb; light: Rgb; turf: Rgb }
/** Somewhere with a roof: the day stays out of it and its lamps stay in. Patch metres. */
export interface Inner { x: number; z: number; r: number; hx: number; hz: number; y0: number; y1: number }
export interface PLamp extends Lamp { /** Index of the room it hangs in. */ in?: number }
export interface Hole { u: number; w: number; y0: number; y1: number; /** A window rather than a way through. */ pane?: boolean }

/** Draws things and makes them solid in one breath, in any number of meshes. */
export class PortKit {
  kits: Kit[] = []; k = new Kit(); /** Windows with somebody up, in the evening and all night. */ readonly eve = new Kit(); readonly late = new Kit();
  readonly lamps: PLamp[] = []; readonly sparks: Spark[] = []; readonly inner: Inner[] = []; /** Flames, patch metres. */ readonly fires: { x: number; y: number; z: number; size: number; smoke: number }[] = [];
  constructor(readonly S: Solids, readonly L: PortLook, readonly rng: Rng) { this.kits.push(this.k); }
  /** Everything from here on is a mesh of its own: a part of town that can be out of sight by itself. */ next() { if (this.k.nv) { this.k = new Kit(); this.kits.push(this.k); } }
  private where: Bld | { x: number; y: number; z: number; r: number } = { x: 0, y: 0, z: 0, r: 0 }; private room: number | undefined;
  /** In the axes of something standing at `b`. */
  at(b: { x: number; y: number; z: number; r: number }, fn: () => void) { const was = this.where; this.where = b; this.k.at(b.x, b.y, b.z, () => this.eve.at(b.x, b.y, b.z, () => this.late.at(b.x, b.y, b.z, fn, b.r), b.r), b.r); this.where = was; }
  /** Out of doors they light as their people do. By the fire, everybody's lamp is much the same colour. */ private get glow(): Rgb { return this.room === undefined ? this.L.light : blend(this.L.light, [1, 0.62, 0.28], 0.72); }
  /** A box to bump into, in the axes of `at`. */
  solid(u: number, v: number, hx: number, hz: number, y0: number, y1: number, o: { top?: boolean; turn?: number; id?: string } = {}) { const b = this.where, [x, z] = outOf(b, u, v); this.S.box({ x, z, r: b.r + (o.turn ?? 0), hx, hz, y0: b.y + y0, y1: b.y + y1, top: o.top ?? false, id: o.id }); }
  slab(u: number, v: number, hx: number, hz: number, y: number, o: { sz?: number; turn?: number; id?: string } = {}) { const b = this.where, [x, z] = outOf(b, u, v); this.S.slab({ x, z, r: b.r + (o.turn ?? 0), hx, hz, y: b.y + y, sz: o.sz, id: o.id }); }
  lid(u: number, v: number, hx: number, hz: number, y: number) { const b = this.where, [x, z] = outOf(b, u, v); this.S.lid({ x, z, r: b.r, hx, hz, y: b.y + y }); }
  /** Patch metres of a spot in here. */
  spot(u: number, y: number, v: number): { x: number; y: number; z: number } { const b = this.where, [x, z] = outOf(b, u, v); return { x, y: b.y + y, z }; }
  lamp(u: number, y: number, v: number, o: { c?: Rgb; p?: number; r?: number; s?: number; far?: boolean; k?: number } = {}) { const c = o.c ?? this.glow, q = this.spot(u, y, v); this.lamps.push({ ...q, c, p: o.p ?? 5, r: o.r ?? 10, far: o.far ?? true, in: this.room }); if (o.s !== 0) this.sparks.push({ ...q, s: o.s ?? 0.8, c: [c[0] * 1.5, c[1] * 1.5, c[2] * 1.5], k: o.k ?? 0 }); }
  /** Whatever `fn` does is done indoors: a room of this size about the middle. */
  indoors(hx: number, hz: number, y0: number, y1: number, fn: () => void, v = 0) { const b = this.where, [x, z] = outOf(b, 0, v); this.inner.push({ x, z, r: b.r, hx, hz, y0: b.y + y0, y1: b.y + y1 }); this.room = this.inner.length - 1; fn(); this.room = undefined; }

  // ---- Walls

  /** A wall along u at (cu, cv), looking along its own +z, with holes in it. Solid, and lined. */
  wall(cu: number, cv: number, turn: number, len: number, y0: number, y1: number, th: number, holes: readonly Hole[], skin: () => void, lining: (() => void) | null) {
    const c = Math.cos(turn), s = Math.sin(turn), piece = (u0: number, u1: number, a: number, b: number) => {
      if (u1 - u0 < 0.02 || b - a < 0.02) return; const m = (u0 + u1) / 2; skin(); this.k.box(m, a, th * 0.15, u1 - u0, b - a, th * 0.7); if (lining) { lining(); this.k.box(m, a, -th * 0.35, u1 - u0, b - a, th * 0.3); }
      this.solid(cu + c * m, cv - s * m, (u1 - u0) / 2, th / 2, a, b, { turn });
    };
    this.k.at(cu, 0, cv, () => this.eve.at(cu, 0, cv, () => this.late.at(cu, 0, cv, () => {
      let u = -len / 2; for (const h of [...holes].sort((a, b) => a.u - b.u)) { const a = h.u - h.w / 2, b = h.u + h.w / 2; piece(u, a, y0, y1); piece(a, b, y0, h.y0); piece(a, b, h.y1, y1); u = b; if (h.pane) this.frame(h.u, h.y0, h.w, h.y1 - h.y0, th); else { this.k.mat(this.L.wood, M.board, 3); for (const e of [-1, 1]) this.k.box(h.u + e * (h.w / 2 - 0.05), h.y0, 0, 0.1, h.y1 - h.y0, th + 0.1); this.k.box(h.u, h.y1 - 0.1, 0, h.w, 0.12, th + 0.1); } }
      piece(u, len / 2, y0, y1);
    }, turn), turn), turn);
  }
  /** The woodwork of a window one can see through. */
  private frame(u: number, y: number, w: number, h: number, th: number) {
    const k = this.k; k.mat(this.L.paint[0], K.metal, 2); for (const e of [-1, 1]) { k.box(u + e * (w / 2 - 0.04), y, 0, 0.08, h, th * 0.5); k.box(u, e < 0 ? y : y + h - 0.08, 0, w, 0.08, th * 0.5); } k.box(u, y, 0, 0.05, h, 0.06); k.box(u, y + h * 0.5, 0, w, 0.05, 0.06); k.mat(this.L.wood).box(u, y - 0.08, th * 0.55, w + 0.2, 0.08, 0.22, 0.02);
  }
  /** A window in a wall nobody goes behind, on the face z of a house. */
  window(u: number, y: number, z: number, w: number, h: number, o: { shut?: Rgb; frame?: Rgb; arch?: boolean } = {}) {
    const { k, rng } = this; k.mat(o.frame ?? CHALK, K.metal, 1).box(u, y - 0.06, z, w + 0.16, h + 0.14, 0.09); k.mat([0.02, 0.022, 0.028], K.glass).quad([u - w / 2, y, z + 0.05], [u + w / 2, y, z + 0.05], [u + w / 2, y + h, z + 0.05], [u - w / 2, y + h, z + 0.05]);
    const q = rng.next(), lit = q < 0.56 ? this.eve : q < 0.7 ? this.late : null; if (lit) { const c = this.L.light, v = rng.range(0.55, 1.2); lit.glow([c[0], c[1] * rng.range(0.88, 1.05), c[2] * rng.range(0.75, 1.15)], v).quad([u - w / 2, y, z + 0.062], [u + w / 2, y, z + 0.062], [u + w / 2, y + h, z + 0.062], [u - w / 2, y + h, z + 0.062]); }
    k.mat(o.frame ?? CHALK, K.metal, 1); k.box(u, y, z + 0.07, 0.05, h, 0.04); k.box(u, y + h * 0.56, z + 0.07, w, 0.045, 0.04);
    if (o.shut) { k.mat(o.shut, M.board, rng.int(0, 9)); for (const e of [-1, 1]) k.box(u + e * (w * 0.76 + 0.06), y - 0.03, z + 0.04, w * 0.5, h + 0.06, 0.05); } k.mat(this.L.stone, K.leaf).box(u, y - 0.14, z + 0.06, w + 0.24, 0.09, 0.2, 0.02);
  }
  door(u: number, y: number, z: number, w: number, h: number, c: Rgb, glass = true) { const { k } = this; k.mat(CHALK, K.metal, 3).box(u, y, z, w + 0.26, h + 0.14, 0.1); k.mat(c, M.board, 5).box(u, y, z + 0.04, w, h, 0.08, 0.01); k.mat(BRASS).ball(u + w * 0.36, y + h * 0.45, z + 0.12, 0.045, 7); if (glass) { k.mat([0.02, 0.022, 0.028], K.glass).box(u, y + h * 0.62, z + 0.07, w * 0.6, h * 0.24, 0.03); this.eve.glow(this.L.light, 0.9).quad([u - w * 0.3, y + h * 0.62, z + 0.092], [u + w * 0.3, y + h * 0.62, z + 0.092], [u + w * 0.3, y + h * 0.86, z + 0.092], [u - w * 0.3, y + h * 0.86, z + 0.092]); } }
  /** The door of somewhere that is open, standing open. */
  leaf(u: number, v: number, w: number, h: number, c: Rgb, swing: number) { this.k.at(u, 0.02, v, () => { this.k.mat(c, M.board, 5).box(w / 2, 0, 0, w, h, 0.07, 0.01); this.k.mat(IRON).box(w * 0.5, h * 0.2, 0.04, w * 0.9, 0.06, 0.02); this.k.box(w * 0.5, h * 0.78, 0.04, w * 0.9, 0.06, 0.02); }, swing); }

  // ---- Roofs, all from eaves at `y`

  /** Two slopes with the ridge along z. `belly` lets it sag or swell. */
  pitch(w: number, d: number, y: number, rise: number, over: number, kind: number, col: Rgb, o: { th?: number; belly?: number; end?: number; n?: number } = {}) {
    const { k } = this, W = w / 2 + over, D = d / 2 + (o.end ?? over), th = o.th ?? 0.16, lo = -over * (rise / (w / 2)), n = o.n ?? (o.belly ? 5 : 1), at = (t: number): [number, number] => [W * (1 - t), y + lo + (rise - lo) * t + (o.belly ?? 0) * Math.sin(t * Math.PI)];
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
      const [x0, y0] = at(i / n), [x1, y1] = at((i + 1) / n), a = e * D, b = -e * D; k.mat(col, kind, 2);
      const v0 = (i / n) * Math.hypot(W, rise), v1 = ((i + 1) / n) * Math.hypot(W, rise); k.quad([e * x0, y0 + th, a], [e * x0, y0 + th, b], [e * x1, y1 + th, b], [e * x1, y1 + th, a], [-D, v0, D, v1]);
      k.mat(dull(this.L.wood, 0.8), M.plank, 4).quad([e * x0, y0, b], [e * x0, y0, a], [e * x1, y1, a], [e * x1, y1, b], [-D, v0, D, v1]);
      k.mat(dull(col, 0.7), kind === M.turf || kind === M.thatch ? kind : K.leaf, 3); for (const z of [D, -D]) { const f = z > 0 ? 1 : -1; if (f * e > 0) k.quad([e * x0, y0, z], [e * x0, y0 + th, z], [e * x1, y1 + th, z], [e * x1, y1, z]); else k.quad([e * x0, y0 + th, z], [e * x0, y0, z], [e * x1, y1, z], [e * x1, y1 + th, z]); }
      if (!i) { if (e > 0) k.quad([x0, y0, D], [x0, y0, -D], [x0, y0 + th, -D], [x0, y0 + th, D]); else k.quad([-x0, y0, -D], [-x0, y0, D], [-x0, y0 + th, D], [-x0, y0 + th, -D]); }
    }
    this.cap(D, y + rise + th, kind === M.tile ? dull(col, 0.8) : this.L.wood);
  }
  private cap(D: number, y: number, c: Rgb) { this.k.mat(c, K.leaf, 1).bar([0, y, -D], [0, y, D], 0.24, 0.14); }
  /** What fills the end of a pitched roof, and is solid to look at from both sides. */
  gable(w: number, z: number, y: number, rise: number, skin: () => void, f: 1 | -1) { skin(); const a: P3 = [-w / 2, y, z], b: P3 = [w / 2, y, z], c: P3 = [0, y + rise, z]; if (f > 0) this.k.tri(a, b, c); else this.k.tri(b, a, c); }
  /** A ship, the other way up: keel in the air, door in the stern. */
  hull(w: number, d: number, y: number, rise: number, hullC: Rgb, under: Rgb, o: { skirt?: number } = {}) {
    const { k } = this, N = 12, J = 9, lo = -(o.skirt ?? 0), f = (t: number) => { const q = clamp(t, 0, 1); return Math.pow(Math.max(0, 1 - Math.pow(q, 2.8)), 0.62); }, sec = (i: number, j: number, off = 0): P3 => { const t = i / N, a = (j / J) * Math.PI, wide = (w / 2 + off) * Math.max(0.03, f(t)) * (t < 0.25 ? 0.9 + 0.4 * t : 1), tall = (rise + off) * (0.94 + 0.06 * Math.cos(t * 3) + 0.16 * t * t); const c = Math.cos(a), s = Math.sin(a), e = Math.sign(c) * Math.pow(Math.abs(c), 0.72) * wide; return [e, y + lo * (1 - Math.min(1, s * 3)) + Math.pow(Math.max(0, s), 0.8) * tall, d / 2 + 0.3 - t * (d + 1.4)]; };
    for (let j = 0; j < J; j++) { const low = Math.min(j, J - 1 - j); k.mat(low < 1 ? this.L.paint[2] : low < 2 ? hullC : under, M.strake, 3 + low); for (let i = 0; i < N; i++) { k.quad(sec(i, j, 0.14), sec(i + 1, j, 0.14), sec(i + 1, j + 1, 0.14), sec(i, j + 1, 0.14)); } k.mat(dull(this.L.wood, 0.9), M.strake, 7); for (let i = 0; i < N; i++) k.quad(sec(i, j), sec(i, j + 1), sec(i + 1, j + 1), sec(i + 1, j)); }
    k.mat(DARK, K.leaf); for (let i = 1; i < N; i += 2) for (let j = 0; j < J; j++) k.bar(sec(i, j, -0.06), sec(i, j + 1, -0.06), 0.13, 0.16);
    k.mat(DARK, K.leaf, 2); for (let i = 0; i < N; i++) { const a = sec(i, J / 2, 0.14), b = sec(i + 1, J / 2, 0.14); k.bar([a[0], a[1] + 0.12, a[2]], [b[0], b[1] + 0.12, b[2]], 0.2, 0.42); }
    // The stern, which was always the smart end.
    k.mat(hullC, M.strake, 5); const r0 = Array.from({ length: J + 1 }, (_, j) => sec(0, j, 0.1)); for (let j = 1; j < J - 1; j++) k.tri([r0[0]![0], r0[0]![1], r0[0]![2] + 0.01], r0[j]!, r0[j + 1]!);
    const r1 = Array.from({ length: J + 1 }, (_, j) => sec(N, j, 0.14)), r2 = Array.from({ length: J + 1 }, (_, j) => sec(N, j)); k.mat(DARK, K.leaf); for (let j = 0; j < J; j++) { const low = (q: P3): P3 => [0, q[1], q[2]]; k.quad(r1[j]!, r1[j + 1]!, low(r1[j + 1]!), low(r1[j]!)); k.quad(r1[j + 1]!, r1[j]!, low(r1[j]!), low(r1[j + 1]!)); k.quad(r2[j]!, r2[j + 1]!, low(r2[j + 1]!), low(r2[j]!)); k.quad(r2[j + 1]!, r2[j]!, low(r2[j]!), low(r2[j + 1]!)); } k.bar([0, y + lo, r1[0]![2] - 0.08], [0, r1[J >> 1]![1] + 0.1, r1[0]![2] - 0.08], 0.34, 0.3);
    return (v: number) => { const q = sec(Math.max(0, Math.min(N, ((d / 2 + 0.3 - v) / (d + 1.4)) * N)), J / 2); return q[1]; };
  }

  // ---- Things there are many of

  barrel(x: number, y: number, z: number, s = 1, c: Rgb = this.L.wood, solid = true) { this.k.at(x, y, z, () => { this.k.mat(c, M.board, 2).lathe([[0, 0], [0.27, 0], [0.33, 0.28], [0.34, 0.45], [0.33, 0.62], [0.27, 0.9], [0.25, 0.86], [0, 0.86]], 12, { crease: 0.9 }); this.k.mat(IRON); for (const h of [0.14, 0.3, 0.6, 0.76]) { const R = 0.27 + 0.075 * Math.sin((h / 0.9) * Math.PI); this.k.lathe([[R, h - 0.025], [R + 0.012, h], [R, h + 0.025]], 12); } }, 0, 0, 0, s); if (solid) this.solid(x, z, 0.3 * s, 0.3 * s, y, y + 0.9 * s, { top: true }); }
  crate(x: number, y: number, z: number, w: number, h: number, d: number, r: number, c: Rgb = WOOD, solid = true) { const { k } = this; k.at(x, y, z, () => { k.mat(c, M.plank, this.rng.int(0, 9)).box(0, 0.02, 0, w - 0.06, h - 0.04, d - 0.06); k.mat(dull(c, 0.75), K.leaf); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (w / 2 - 0.04), 0, b * (d / 2 - 0.04), 0.1, h, 0.1); for (const b of [-1, 1]) { k.box(0, 0, b * (d / 2 - 0.02), w, 0.1, 0.06); k.box(0, h - 0.1, b * (d / 2 - 0.02), w, 0.1, 0.06); } }, r); if (solid) this.solid(x, z, w / 2, d / 2, y, y + h, { top: true, turn: r }); }
  rope(x: number, y: number, z: number, r = 0.34) { const { k } = this; k.mat(ROPE, K.leaf, 4); for (let i = 0; i < 4; i++) k.at(x, y + i * 0.075, z, () => k.lathe([[r - 0.1, 0.04], [r - 0.04, 0.08], [r + 0.03, 0.04], [r - 0.04, 0]], 14)); }
  /** A line that sags, from one place to another. */
  line(a: P3, b: P3, sag: number, w = 0.02, c: Rgb = ROPE, n = 8) { const { k } = this; k.mat(c, K.leaf); let q = a; for (let i = 1; i <= n; i++) { const t = i / n, p: P3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; k.rod(q, p, w, 4); q = p; } }
  /** Little flags along it. */
  bunting(a: P3, b: P3, sag: number) { const { k, rng } = this, n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.8)), C = [...this.L.paint, CHALK]; this.line(a, b, sag, 0.012); const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < n; i++) { const p = at((i + 0.15) / n), q = at((i + 0.85) / n); k.mat(C[i % C.length]!, K.leaf, i); k.tri(p, q, [(p[0] + q[0]) / 2 + rng.range(-0.1, 0.1), (p[1] + q[1]) / 2 - 0.46, (p[2] + q[2]) / 2 + rng.range(-0.1, 0.1)]); } }
  net(at: (u: number, v: number) => P3, nu = 10, nv = 8, c: Rgb = ROPE) { this.k.mat(c, M.net); const from = this.k.nv; cloth(this.k, nu, nv, at); const p0 = at(0, 0.5), p1 = at(1, 0.5), q0 = at(0.5, 0), q1 = at(0.5, 1), W = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), H = Math.hypot(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]); for (let i = from; i < this.k.nv; i++) { this.k.uv[i * 2]! *= W / 2; this.k.uv[i * 2 + 1]! *= H / 2; } }
  lantern(x: number, y: number, z: number, o: { p?: number; r?: number; c?: Rgb; far?: boolean; hang?: number } = {}) { const { k } = this, c = o.c ?? this.glow; if (o.hang) k.mat(IRON).rod([x, y + 0.3, z], [x, y + 0.3 + o.hang, z], 0.01, 4); k.mat(IRON).at(x, y - 0.02, z, () => { k.box(0, 0, 0, 0.2, 0.03, 0.2); k.lathe([[0.16, 0.26], [0.04, 0.36], [0, 0.37]], 6); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 0.085, 0, b * 0.085, 0.015, 0.27, 0.015); }); k.glow(c, 5).box(x, y + 0.04, z, 0.11, 0.17, 0.11); this.lamp(x, y + 0.1, z, { c, p: o.p ?? 4.5, r: o.r ?? 8, far: o.far, s: 0.6 }); }
  /** A lamp on a post. */
  post(x: number, y: number, z: number, r: number, h: number, kind: 'iron' | 'wood' | 'shell' | 'works', far = true) {
    this.at({ x, y, z, r }, () => { const { k } = this; if (kind === 'iron') { k.mat(IRON).lathe([[0.16, -0.3], [0.16, 0.1], [0.1, 0.25], [0.065, 0.5], [0.05, h], [0, h]], 8); k.rod([0, h - 0.5, 0], [0, h + 0.05, 0.55], 0.025, 5); this.lantern(0, h - 0.34, 0.55, { p: 7, r: 13, far, hang: 0.05 }); } else if (kind === 'wood') { k.mat(this.L.wood, M.board, 2).rod([0, -0.4, 0], [0.05, h, 0], 0.11, 7, 0.08); k.bar([0, h - 0.3, 0], [0, h - 0.15, 0.7], 0.08); this.lantern(0, h - 0.62, 0.62, { p: 6.5, r: 12, far, hang: 0.1 }); } else if (kind === 'shell') { k.mat(CHALK, M.nacre, 2).lathe([[0.2, -0.3], [0.12, 0.3], [0.07, h * 0.7], [0.16, h], [0.05, h + 0.1]], 9); k.glow(this.L.light, 3.2).ball(0, h + 0.22, 0, 0.2, 12); this.lamp(0, h + 0.1, 0, { p: 6.5, r: 12, far, s: 1.3 }); } else { k.mat(IRON, K.metal).truss([0, -0.3, 0], [0, h + 1, 0], 0.22, 0.03); k.mat(this.L.paint[0]).box(0, h + 0.9, 0.3, 0.5, 0.12, 0.7, 0.03); k.glow([0.9, 0.95, 1], 6).box(0, h + 0.86, 0.35, 0.4, 0.04, 0.5); this.lamp(0, h + 0.7, 0.35, { c: [0.85, 0.93, 1], p: 9, r: 16, far }); } this.solid(0, 0, 0.11, 0.11, -0.3, h); });
  }

  // ---- Light

  /** Lamplight and shade, a few thousand corners at a time. Call until it is done; gives back what each mesh needs besides itself. */
  *bake(): Generator<void, Float32Array[]> {
    const out: Float32Array[] = [], box = this.inner; const inside = (x: number, y: number, z: number, g: number) => { for (let i = 0; i < box.length; i++) { const b = box[i]!; if (y < b.y0 - 0.1 || y > b.y1 + 0.05 || Math.abs(x - b.x) > 16 || Math.abs(z - b.z) > 16) continue; const [u, v] = inTo(b, x, z); if (Math.abs(u) < b.hx + g && Math.abs(v) < b.hz + g) return i; } return -1; };
    for (const k of this.kits) {
      const t = new Float32Array(k.nv * 4); for (let i = 0; i < k.nv; i++) t[i * 4 + 3] = 1;
      for (let from = 0; from < k.nv; from += 2600) {
        const to = Math.min(k.nv, from + 2600), P = k.pos; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = from; i < to; i++) { const x = P[i * 3]!, z = P[i * 3 + 2]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        const near = this.lamps.filter((l) => l.x + l.r > x0 && l.x - l.r < x1 && l.z + l.r > z0 && l.z - l.r < z1);
        k.bake((x, y, z, nx, ny, nz, o) => {
          const room = inside(x + nx * 0.02, y, z + nz * 0.02, 0.04); /* Out of doors a lamp has the whole front to itself, and the sky gives a little back. */ let r = 0.03, g = 0.027, b = 0.026; const gain = room >= 0 ? 2.7 : 1.9; if (room >= 0) { r = 0.075; g = 0.056; b = 0.038; }
          for (const l of near) { if ((l.in ?? -1) !== room) continue; const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * gain * f * f) / (1 + d2 * 0.2); r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2]; }
          o[0] = r; o[1] = g; o[2] = b;
        }, from, to);
        // How much of the sky gets in: none of it far from a door.
        for (let q = from; q < to; q++) { const kd = k.col[q * 4 + 3]!; if (kd === K.lamp || kd === K.sign) continue; const nx = k.nor[q * 4]! / 127, nz = k.nor[q * 4 + 2]! / 127, room = inside(P[q * 3]! + nx * 0.02, P[q * 3 + 1]!, P[q * 3 + 2]! + nz * 0.02, 0.04); t[q * 4 + 3] = room < 0 ? 1 : 0.2 + 0.24 * clamp(inTo(box[room]!, P[q * 3]!, P[q * 3 + 2]!)[1] / box[room]!.hz, 0, 1); }
        yield;
      }
      out.push(t);
    }
    return out;
  }
}
