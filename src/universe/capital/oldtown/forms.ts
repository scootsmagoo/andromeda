import type { Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Pen, Skin as S, type Block, type SkinId } from '../../cityvol';
import type { Plan } from '../../streetplan';
import type { PlotForm } from '../kit';
import { out, type House, type P2 } from './lanes';
import { BASIN, BELL, HALL, townOf, type OldId } from './plots';

/** The old street as the city draws it: houses that stand how they stand, each floor a little over the one below, under roofs that have settled. */
const c = (h: string, k = 1): Rgb => { const n = parseInt(h.slice(1), 16), f = (v: number) => ((v & 255) / 255) ** 2.2 * k; return [f(n >> 16), f(n >> 8), f(n)]; };
/** Limewash, in every colour there has ever been a pot left over of. */
export const WASH: readonly Rgb[] = ['#e2b878', '#d98a62', '#e8d9b4', '#c96f5a', '#a9b894', '#dca0a0', '#86a7ac', '#e9c35e', '#cf9a86', '#b9a7c4'].map((h) => { const q = c(h, 0.7), m = q[0] * 0.3 + q[1] * 0.6 + q[2] * 0.1; return [q[0] * 0.68 + m * 0.36, q[1] * 0.68 + m * 0.31, q[2] * 0.68 + m * 0.24]; });
export const TILE: readonly Rgb[] = ['#a8442a', '#8e3a2a', '#b75f34', '#6f4436', '#4f5f58', '#96502f', '#5b4c63'].map((h) => c(h, 0.8));
const STONE = c('#9a8a72', 0.7), OAK = c('#4d3423', 0.9), BRASS: Rgb = [0.5, 0.31, 0.1], LAMP: Rgb = [1.7, 0.95, 0.38];
export const washOf = (h: House) => WASH[h.tone % WASH.length]!, tileOf = (h: House) => TILE[h.tile % TILE.length]!;

/** As Pen, in patch metres (+z south: a block's own z runs the other way), at whatever angle and lean it has been told. */
export class Crook extends Pen {
  r0 = 0; lean: P2 = [0, 0]; private from: Block;
  constructor(o: Block, r: Rng) { super(o, r); this.from = o; }
  set(h: { r: number; lean: P2 }, turn = 0) { this.r0 = h.r + turn; this.lean = h.lean; return this; }
  c(h?: Rgb) { this.hue = h; return this; }
  override add(x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) { const V = this.from.vols, k = V.length; super.add(x, -z, hx, hz, b, t, n, taper, skin); const v = V[k]; if (!v) return; if (this.r0) v.a = this.r0; if (this.lean[0] || this.lean[1]) v.lean = [this.lean[0], -this.lean[1]]; }
}
/** How a house goes up: the floors over the ground floor, from where to where, how far out over the lane, and turned how much. The lanterns and shutters on it go by the same. */
export interface Floor { b: number; t: number; out: number; turn: number; hx: number; hz: number }
export const FOOT = 3.3;
export function floorsOf(h: House): Floor[] { const r = new Rng(h.seed ^ 0x3f), n = Math.max(1, Math.round((h.h - FOOT) / 3)), q = (h.h - FOOT) / n, o: Floor[] = [{ b: 0, t: FOOT, out: 0, turn: 0, hx: h.hx, hz: h.hz }]; let j = 0, a = 0; for (let i = 0; i < n; i++) { j += h.front ? r.range(0.16, 0.42) * (i > 2 ? 0.3 : 1) : 0; a += r.range(-0.035, 0.035); o.push({ b: FOOT + i * q, t: FOOT + (i + 1) * q, out: j, turn: a, hx: h.hx + r.range(0, 0.14) + 0.05 * (i + 1), hz: h.hz + 0.06 * (i + 1) }); } return o; }
/** One of them. */
export function raise(p: Crook, h: House) {
  const r = new Rng(h.seed), wall = washOf(h), tile = tileOf(h), F = floorsOf(h), top = F[F.length - 1]!; p.next(); p.set(h);
  const low: SkinId = h.shop ? S.Shop : r.pick([S.Brick, S.Tiled, S.Brick]); p.c(h.shop ? c('#6b4a34') : low === S.Brick ? c('#8a5a44', 0.8) : wall).box(h.x, h.z, h.hx, h.hz, 0, FOOT, low);
  const timber = r.chance(0.5); F.slice(1).forEach((f, i) => { const [x, z] = out(h, 0, f.out); p.set(h, f.turn); p.c(wall).box(x, z, f.hx, f.hz, f.b, f.t - (i < F.length - 2 ? 0.16 : 0), timber ? S.Lattice : r.chance(0.16) ? S.Tiled : r.chance(0.3) ? S.Brick : S.Punched); if (i < F.length - 2) p.c(OAK).box(x, z, f.hx + 0.12, f.hz + 0.12, f.t - 0.16, f.t, S.Solid); });
  const [x, z] = out(h, 0, top.out), y = h.h, w = Math.min(top.hx, top.hz), ex = top.hx + 0.45, ez = top.hz + 0.5; p.set(h, top.turn);
  if (h.roof === 'flat') { p.c(STONE).box(x, z, top.hx + 0.1, top.hz + 0.1, y, y + 0.18, S.Flags); return; }
  p.c(OAK).box(x, z, ex, ez, y, y + 0.18, S.Solid); p.c(tile); const rise = w * r.range(0.85, 1.35);
  if (h.roof === 'cone') { p.drum(x, z, w * 1.14, y + 0.18, y + w * 2.3, S.Scales, 0.04, 8); p.c(BRASS).mast(x, z, 0.09, y + w * 2.2, y + w * 2.2 + 2); }
  else if (h.roof === 'hip') p.box(x, z, ex, ez, y + 0.18, y + rise * 1.1, S.Scales, 0.3);
  else { p.ridge(x, z, ex, ez, y + 0.18, y + 0.18 + rise, S.Scales); if (h.roof === 'cross') { const [a, b] = out(h, 0, top.out + top.hz * 0.45); p.set(h, top.turn + Math.PI / 2); p.c(wall); p.ridge(a, b, top.hz * 0.62, w * 0.42, y + 0.1, y + rise * 0.85, S.Tiled); p.c(tile).ridge(a, b, top.hz * 0.6, w * 0.5, y + 0.3, y + 0.3 + rise * 0.84, S.Scales); } }
  // Chimneys, which have settled the other way.
  for (let i = r.int(1, 2); i > 0; i--) { const [a, b] = out(h, r.range(-0.7, 0.7) * h.hx, r.range(-0.7, 0.1) * h.hz), t = y + rise + r.range(0.4, 1.7); p.r0 = h.r + r.range(-0.5, 0.5); p.lean = [h.lean[0] - r.range(-0.05, 0.05), h.lean[1] + r.range(-0.05, 0.05)]; p.c(c('#8a4e3a')).box(a, b, 0.42, 0.36, y - 1, t, S.Brick); p.c(c('#b06a42')).drum(a, b, 0.2, t, t + 0.55, S.Solid, 0.8, 8); }
}
const level: P2 = [0, 0];
function bell(p: Crook) {
  const B = BELL, r = new Rng(0xbe11), q = { r: 0.35, lean: B.lean }; p.next(); p.set(q); p.c(STONE).box(B.x, B.z, B.hw + 1.3, B.hw + 1.3, 0, 1.6, S.Carved, 0.94); p.c(c('#b98f62', 0.8)).box(B.x, B.z, B.hw, B.hw, 0, 12, S.Brick, 0.96); p.set(q, 0.05).c(c('#c9a373', 0.8)).box(B.x, B.z, B.hw * 0.94, B.hw * 0.94, 12, 22, S.Brick, 0.97); p.set(q, -0.04).c(c('#d8b98c', 0.8)).box(B.x, B.z, B.hw * 0.9, B.hw * 0.9, 22, B.loft, S.Tiled);
  for (const y of [12, 22, B.loft]) p.set(q).c(STONE).box(B.x, B.z, B.hw + 0.35, B.hw + 0.35, y - 0.35, y + 0.2, S.Solid);
  // The loft is open: four legs and a roof over the bell, which is hung by whoever furnishes the place.
  const a = q.r; for (const u of [-1, 1]) for (const v of [-1, 1]) { const C = Math.cos(a), s = Math.sin(a), e = B.hw * 0.8; p.c(c('#d8b98c', 0.8)).box(B.x + (C * u + s * v) * e, B.z + (-s * u + C * v) * e, 0.62, 0.62, B.loft, B.loft + 6, S.Solid); } p.c(OAK).box(B.x, B.z, B.hw + 0.7, B.hw + 0.7, B.loft + 6, B.loft + 6.5, S.Solid); p.c(c('#4f6a5c', 0.8)).drum(B.x, B.z, B.hw + 0.9, B.loft + 6.5, B.loft + 9, S.Scales, 0.7, 8); p.drum(B.x, B.z, (B.hw + 0.9) * 0.72, B.loft + 9, B.loft + 18, S.Scales, 0.05, 8); p.c(BRASS).mast(B.x, B.z, 0.14, B.loft + 17, B.loft + 22); void r;
}
function records(p: Crook) {
  const H = HALL; p.next(); p.set({ r: 0.2, lean: level }); p.c(STONE).drum(H.x, H.z, H.r + 2.4, 0, 0.42, S.Flags, 1, 20); p.c(c('#b79a72', 0.8)).drum(H.x, H.z, H.r, 0, 3.4, S.Carved, 0.97); p.c(c('#4f6a5c', 0.9)).dome(H.x, H.z, H.r - 0.3, 3.4, S.Scales, 0.62, 5); p.set({ r: 0.2, lean: [0.05, 0.03] }).c(LAMP).drum(H.x, H.z, 1.5, 10.6, 13, S.Lamp, 1, 8); p.c(c('#4f6a5c', 0.9)).drum(H.x, H.z, 1.9, 13, 15.6, S.Scales, 0.08, 8);
  for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.68, x = H.x + Math.sin(a) * (H.r + 0.5), z = H.z + Math.cos(a) * (H.r + 0.5); if (Math.cos(a + 1.35) > 0.85) continue; p.set({ r: a, lean: [Math.sin(a) * -0.07, Math.cos(a) * -0.07] }).c(STONE).box(x, z, 0.5, 0.9, 0, 4.6, S.Stone, 0.8); }
}
/** What has been straightened: the same box eleven times, with the same windows. */
function straight(p: Crook) { const w = c('#d9d8d2', 0.95); p.set({ r: 0, lean: level }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const [q, d] of [[13, 7], [35, 9], [60, 11]] as const) { p.next(); p.c(w).box(26 + i * 16, s * (q + 5), 7.4, d, 0, 18, S.Punched); p.c(c('#b8b7b0', 0.9)).box(26 + i * 16, s * (q + 5), 7.5, d + 0.1, 18, 18.5, S.Solid); } }
export const form = (id: OldId): PlotForm => (o) => {
  const p = new Crook(o, new Rng(0x01d, )), T = townOf(id); for (const h of T.houses) if (!(id === 'bend' && h.id === 'row')) raise(p, h);
  if (id === 'belltower') bell(p); else if (id === 'archive') { records(p); p.set({ r: 0, lean: level }); p.next(); p.c(STONE).drum(BASIN.x + 2, BASIN.z, 1.3, 0, 1.3, S.Carved, 0.8); } else if (id === 'bend') straight(p);
};
/** A few trees and benches in the courts; the rest is hung by hand (game/capital/oldtown). */
export const fit = (id: OldId) => (P: Plan) => { const r = new Rng(0x7733 ^ id.length); for (const q of townOf(id).courts) { if (q.r < 5.5 || q.r > 13.5 || (id === 'crookstreet' && q.x === -2)) continue; P.put('tree', q.x + r.range(-1, 1) * 1.5, -(q.z + r.range(-1, 1) * 1.5), 0.6, 0.6, 0.11, false, 0); } for (const q of townOf(id).gardens) if (q.r > 2.2) P.put('tree', q.x, -q.z, 0.6, 0.6, 0.06 + q.r * 0.012, false, 0); };
