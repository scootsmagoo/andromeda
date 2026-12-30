import type { Rgb } from '../core/math';
import type { Rng } from '../core/rng';
import type { HullStyle } from '../universe/civ';
import { DRESS, dim, mix } from '../universe/civic/lay';
import type { Coat, HallDeck } from './inside-two-deck';
import { K, type Kit, type Prof } from './stationkit';

/** Furniture and fittings the public rooms share. Each draws itself and, if one would bump into it, says so. */

type P3 = [number, number, number];
export const WOOD: Rgb = [0.24, 0.13, 0.06], LEAF: Rgb = [0.07, 0.15, 0.035], WAX: Rgb = [0.8, 0.72, 0.55], IRON: Rgb = [0.08, 0.08, 0.09], SOIL: Rgb = [0.06, 0.035, 0.02], LINEN: Rgb = [0.75, 0.72, 0.64], CHALKY: Rgb = [0.78, 0.76, 0.7];
const TAU = Math.PI * 2;
/** How a style of town finishes its rooms: the outside's own colours, taken indoors. */
export function taste(style: HullStyle) {
  const c = DRESS[style], wood: Rgb = style === 'clean' ? [0.42, 0.33, 0.22] : style === 'crystal' ? [0.12, 0.09, 0.2] : style === 'organic' ? [0.3, 0.19, 0.09] : style === 'patched' ? [0.2, 0.12, 0.07] : [0.2, 0.095, 0.04];
  return { ...c, style, wood, /** How pointed its arches are. */ point: style === 'crystal' ? 1.5 : style === 'organic' ? 1.15 : 1 };
}
export type Taste = ReturnType<typeof taste>;
export const coat = (T: Taste, o: Partial<Coat> = {}): Coat => ({ wall: T.stone, dado: mix(T.dark, T.wood, 0.4), dh: 1.1, trim: T.metal, floor: mix(T.pale, T.stone, 0.5), fk: K.tile, roof: T.pale, ...o });

/** A bent pipe, branch or rail through some points. */
export function tube(k: Kit, p: readonly P3[], r0: number, r1 = r0, n = 6) { for (let i = 1; i < p.length; i++) { const a = r0 + ((r1 - r0) * (i - 1)) / (p.length - 1), b = r0 + ((r1 - r0) * i) / (p.length - 1); k.rod(p[i - 1]!, p[i]!, a, n, b); } }
/** A two-sided leaf or cloth: four corners. */
export function flap(k: Kit, a: P3, b: P3, c: P3, d: P3) { k.quad(a, b, c, d); k.quad(d, c, b, a); }
/** A frame round a way through, `w` wide and `h` high, at x, z; `a` turns it. A round-headed one is an arch. */
export function frame(d: HallDeck, x: number, z: number, a: number, w: number, h: number, c: Rgb, trim: Rgb, o: { deep?: number; wide?: number; solid?: boolean } = {}) {
  const k = d.k, q = o.wide ?? 0.45, t = o.deep ?? 0.5, W = w / 2;
  k.at(x, 0, z, () => { k.mat(c); for (const s of [-1, 1]) { k.box(s * (W + q / 2), 0, 0, q, h, t, 0.03); k.box(s * (W + q / 2), 0, 0, q + 0.14, 0.4, t + 0.14, 0.03); k.mat(trim).box(s * (W + q / 2), h - 0.35, 0, q + 0.12, 0.16, t + 0.12, 0.03); k.mat(c); } k.box(0, h, 0, w + q * 2 + 0.2, q * 0.9, t + 0.1, 0.04); k.mat(trim).box(0, h + q * 0.9, 0, w + q * 2 + 0.4, 0.12, t + 0.24, 0.03); }, a);
  if (o.solid !== false) for (const s of [-1, 1]) { const u = s * (W + q / 2); d.solid({ x: x + Math.cos(a) * u, z: z - Math.sin(a) * u, hx: q / 2, hz: t / 2, a, b: 0, t: h }); }
}
/** The big doors one came in by, shut, with daylight or lamplight round them; at x, z, facing `a` (0 is +z). */
export function gate(d: HallDeck, x: number, z: number, a: number, w: number, h: number, T: Taste, glow: Rgb) {
  const k = d.k; frame(d, x, z, a, w, h, T.pale, T.metal, { wide: 0.6, deep: 0.5 });
  k.at(x, 0, z, () => { for (const s of [-1, 1]) { k.mat(mix(T.wood, T.accent, 0.25)).box((s * w) / 4, 0.02, -0.02, w / 2 - 0.05, h - 0.04, 0.12, 0.02); k.mat(T.metal); for (const y of [0.35, h * 0.45, h * 0.82]) k.box((s * w) / 4, y, 0.06, w / 2 - 0.2, 0.09, 0.06, 0.01); k.box(s * 0.22, 1, 0.12, 0.05, 0.5, 0.08, 0.02); } k.glow(glow, 1.6).box(0, h - 0.02, 0.02, w - 0.1, 0.05, 0.06); k.box(0, 0.02, 0.02, 0.03, h - 0.04, 0.02); }, a);
}
/** A column with a foot and a head; turned, so round. `n` under 9 leaves it faceted. */
export function column(d: HallDeck, x: number, z: number, r: number, y0: number, y1: number, c: Rgb, trim: Rgb, o: { n?: number; taper?: number; bare?: boolean } = {}) {
  const k = d.k, h = y1 - y0, n = o.n ?? 14, q = r * (o.taper ?? 0.86), m = Math.max(1, Math.round(h / 1.6)); k.mat(c);
  k.at(x, y0, z, () => { const p: Prof[] = o.bare ? [] : [[r * 1.45, 0], [r * 1.45, 0.22], [r * 1.2, 0.34]]; for (let i = 0; i <= m; i++) p.push([r + ((q - r) * i) / m, (o.bare ? 0 : 0.4) + (h - (o.bare ? 0 : 0.95)) * (i / m)]); if (!o.bare) p.push([q * 1.15, h - 0.45], [q * 1.6, h - 0.12], [q * 1.6, h]); k.lathe(p, n, { flat: n < 9, crease: 0.5 }); if (!o.bare) k.mat(trim).lathe([[q * 1.02, h - 0.62], [q * 1.18, h - 0.58], [q * 1.02, h - 0.54]], n); });
  d.solid({ x, z, hx: r, hz: r, r: r * (o.bare ? 1 : 1.2), b: y0, t: y1 });
}
/** Steps up along `a` (0 goes up towards -z) from (x, z) at y0, `n` of them. Each is a solid of its own, down to the floor. */
export function stairs(d: HallDeck, x: number, z: number, a: number, w: number, y0: number, y1: number, c: Rgb, run = 0.34, base = 0) {
  const n = Math.ceil((y1 - y0) / 0.24 - 1e-6), k = d.k; k.mat(c);
  for (let i = 0; i < n; i++) { const t = y0 + ((y1 - y0) * (i + 1)) / n, s = (i + 0.5) * run, px = x - Math.sin(a) * s, pz = z - Math.cos(a) * s; k.at(px, 0, pz, () => k.box(0, base, 0, w, t - base, run + 0.01, 0), a); d.solid({ x: px, z: pz, hx: w / 2, hz: run / 2 + 0.03, a, b: base, t }); }
  return n * run;
}
/** A rail between two points, with posts; stops feet. */
export function rail(d: HallDeck, a: P3, b: P3, c: Rgb, post: Rgb, h = 1, gap = 1.1, solid = true) {
  const k = d.k, l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / gap)); k.mat(c); k.bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.09, 0.09); k.mat(post); k.rod([a[0], a[1] + h * 0.5, a[2]], [b[0], b[1] + h * 0.5, b[2]], 0.02, 4);
  for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; k.rod([x, y, z], [x, y + h, z], 0.028, 5); }
  if (solid) d.solid({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, hx: 0.05, hz: l / 2, a: Math.atan2(b[0] - a[0], b[2] - a[2]), b: Math.min(a[1], b[1]), t: Math.max(a[1], b[1]) + h, thin: true });
}
/** A rail round part of a circle. */
export function ringRail(d: HallDeck, x: number, z: number, r: number, y: number, a0: number, a1: number, c: Rgb, post: Rgb, h = 1) { const n = Math.max(2, Math.round(((a1 - a0) * r) / 1.2)), at = (i: number): P3 => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }; for (let i = 0; i < n; i++) rail(d, at(i), at(i + 1), c, post, h, 9, false); d.solid({ x, z, hx: r, hz: r, r: r + 0.05, ri: r - 0.05, a0, a1, b: y, t: y + h, thin: true }); }
/** A box one bumps into. */
export function block(d: HallDeck, x: number, y: number, z: number, sx: number, sy: number, sz: number, b = 0.02, a = 0) { d.k.at(x, 0, z, () => d.k.box(0, y, 0, sx, sy, sz, b), a); d.solid({ x, z, hx: sx / 2, hz: sz / 2, a, b: y, t: y + sy }); }
export function table(d: HallDeck, x: number, z: number, a: number, w: number, l: number, c: Rgb, h = 0.76) { const k = d.k; k.at(x, 0, z, () => { k.mat(c, K.hull * 0).box(0, h - 0.06, 0, w, 0.06, l, 0.015); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * (w / 2 - 0.09), 0, t * (l / 2 - 0.09), 0.08, h - 0.06, 0.08); k.box(0, 0.16, 0, 0.05, 0.05, l - 0.2); }, a); d.solid({ x, z, hx: w / 2, hz: l / 2, a, b: 0, t: h }); }
export function bench(d: HallDeck, x: number, z: number, a: number, l: number, c: Rgb, back = false, y = 0) { const k = d.k; k.at(x, y, z, () => { k.mat(c).box(0, 0.4, 0, l, 0.07, 0.42, 0.015); for (const s of [-1, 1]) k.box(s * (l / 2 - 0.2), 0, 0, 0.09, 0.4, 0.36, 0.01); if (back) { k.box(0, 0.62, -0.2, l, 0.34, 0.05, 0.012); for (const s of [-1, 1]) k.box(s * (l / 2 - 0.12), 0.4, -0.2, 0.07, 0.6, 0.06); } }, a); d.solid({ x, z, hx: l / 2, hz: 0.21, a, b: y, t: y + 0.47 }); if (back) d.solid({ x: x - Math.sin(a) * 0.2, z: z - Math.cos(a) * 0.2, hx: l / 2, hz: 0.04, a, b: y, t: y + 0.96 }); }
/** Wants its sitter facing `a` (0 is +z). */
export function chair(d: HallDeck, x: number, z: number, a: number, c: Rgb, seat: Rgb = c) { const k = d.k; k.at(x, 0, z, () => { k.mat(seat).box(0, 0.42, 0, 0.44, 0.07, 0.42, 0.02); k.mat(c); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * 0.18, 0, t * 0.17, 0.045, 0.42, 0.045); k.box(0, 0.5, -0.2, 0.42, 0.48, 0.04, 0.015); }, a); d.solid({ x, z, hx: 0.22, hz: 0.21, a, b: 0, t: 0.49 }); }
export function stool(d: HallDeck, x: number, z: number, c: Rgb, seat: Rgb, h = 0.72) { const k = d.k; k.at(x, 0, z, () => { k.mat(c).lathe([[0.2, 0], [0.18, 0.03], [0.04, 0.06], [0.035, h - 0.08]], 8); k.mat(seat).lathe([[0.17, h - 0.08], [0.19, h - 0.04], [0.17, h], [0, h]], 10); }); d.solid({ x, z, hx: 0.19, hz: 0.19, r: 0.19, b: 0, t: h }); }
export function rug(d: HallDeck, x: number, z: number, a: number, w: number, l: number, c: Rgb, edge: Rgb, y = 0) { const k = d.k; k.at(x, y, z, () => { k.mat(edge, K.leaf).sheet([-w / 2, 0.012, l / 2], [w, 0, 0], [0, 0, -l], 1); k.mat(c, K.leaf).sheet([-w / 2 + 0.22, 0.018, l / 2 - 0.22], [w - 0.44, 0, 0], [0, 0, 0.44 - l], 1); k.mat(edge, K.leaf); for (let i = 0, n = Math.round(l / 1.1); i < n; i++) k.at(0, 0.022, (i + 0.5) * (l / n) - l / 2, () => k.quad([-0.3, 0, 0], [0, 0, 0.3], [0.3, 0, 0], [0, 0, -0.3])); }, a); }
/** Something that hangs and shines, with what it hangs from. */
export function pendant(d: HallDeck, x: number, y: number, z: number, top: number, c: Rgb, metal: Rgb, r = 0.22, p = 5, k0 = 4.5, bright = 5) { const k = d.k; k.mat(metal); k.rod([x, y + r, z], [x, top, z], 0.015, 4); k.at(x, y, z, () => k.lathe([[r * 0.5, r * 1.3], [r * 0.9, r * 0.9], [r * 1.05, r * 0.85]], 12)); k.glow(c, bright).ball(x, y + r * 0.2, z, r * 0.78, 12); d.bulb(x, y - 0.1, z, c, p, k0); }
/** A lamp on a stand, `h` high. */
export function standard(d: HallDeck, x: number, z: number, h: number, c: Rgb, metal: Rgb, p = 3.5, shade?: Rgb) { const k = d.k; k.at(x, 0, z, () => { k.mat(metal).lathe([[0.2, 0], [0.18, 0.05], [0.03, 0.1], [0.025, h - 0.25]], 10); if (shade) { k.mat(shade).lathe([[0.26, h - 0.28], [0.12, h]], 14); k.lathe([[0.12, h], [0.26, h - 0.28]], 14); k.glow(c, 4).ball(0, h - 0.2, 0, 0.08, 8); } else k.glow(c, 4).lathe([[0.05, h - 0.25], [0.15, h - 0.12], [0.13, h + 0.08], [0, h + 0.2]], 10); }); d.bulb(x, h, z, c, p, 3.2); d.solid({ x, z, hx: 0.12, hz: 0.12, r: 0.14, b: 0, t: h }); }
export function candle(d: HallDeck, x: number, y: number, z: number, h: number, c: Rgb = [1, 0.6, 0.25], r = 0.035) { const k = d.k; k.mat(WAX); k.at(x, y, z, () => { k.lathe([[r, 0], [r, h], [0, h]], 6); k.glow(c, 9).lathe([[0.008, h + 0.01], [0.022, h + 0.04], [0, h + 0.11]], 5); }); }
/** A tree in the ground or in a tub: trunk, limbs, and heads of leaf. */
export function tree(d: HallDeck, r: Rng, x: number, y: number, z: number, h: number, leaf: Rgb = LEAF, o: { palm?: boolean; fruit?: Rgb } = {}) {
  const k = d.k, l = r.range(-0.3, 0.3) * h * 0.2, m = r.range(-0.3, 0.3) * h * 0.2, bark: Rgb = [0.17, 0.11, 0.065]; k.mat(bark); const top: P3 = [x + l, y + h * (o.palm ? 0.86 : 0.55), z + m];
  tube(k, [[x, y - 0.1, z], [x + l * 0.2, y + h * 0.25, z + m * 0.1], [x + l * 0.6, y + h * (o.palm ? 0.6 : 0.42), z + m * 0.6], top], 0.03 * h + 0.03, 0.016 * h, 7);
  if (o.palm) { for (let i = 0; i < 13; i++) { const a = i * 2.4, s = r.range(0.32, 0.46) * h, up = r.range(0, 0.35), c = Math.cos(a), q = Math.sin(a); k.mat(dim(leaf, r.range(0.7, 1.5)), K.leaf); let was: P3 = top; for (let j = 1; j <= 5; j++) { const t = j / 5, now: P3 = [top[0] + c * s * t, top[1] + s * (up * t * 1.6 - 0.75 * t * t), top[2] + q * s * t], w0 = 0.42 * Math.sin(Math.PI * Math.min(1, (j - 1) / 5 + 0.12)), w1 = 0.42 * Math.sin(Math.PI * Math.min(1, t + 0.0)), dr = 0.22; for (const e of [-1, 1]) flap(k, was, [was[0] - q * w0 * e, was[1] - w0 * dr * 2, was[2] + c * w0 * e], [now[0] - q * w1 * e, now[1] - w1 * dr * 2, now[2] + c * w1 * e], now); was = now; } } }
  else for (let i = 0; i < 6; i++) { const a = i * 1.05 + r.next(), s = r.range(0.14, 0.27) * h, e: P3 = [top[0] + Math.cos(a) * s, top[1] + h * r.range(0.06, 0.3), top[2] + Math.sin(a) * s]; k.mat(bark).rod(top, e, 0.011 * h, 5, 0.005 * h); bush(k, r, ...e, h * r.range(0.13, 0.2), leaf); if (o.fruit) for (let j = 0; j < 4; j++) { const b = r.range(0, TAU), q = h * 0.15; k.mat(o.fruit).ball(e[0] + Math.cos(b) * q, e[1] - h * r.range(0.03, 0.12), e[2] + Math.sin(b) * q, 0.045 + h * 0.006, 7); } }
  d.solid({ x, z, hx: 0.2, hz: 0.2, r: 0.03 * h + 0.06, b: y, t: y + h * 0.5 });
}
/** A head of leaves: many small ones stood off a ball, so that light finds edges in it. */
export function bush(k: Kit, r: Rng, x: number, y: number, z: number, s: number, leaf: Rgb = LEAF) { k.mat(dim(leaf, 0.55), K.leaf).ball(x, y, z, s * 0.72, 8, s * 0.55); for (let i = 0, n = 26; i < n; i++) { const a = i * 2.4, v = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - v * v), nx = Math.cos(a) * q, nz = Math.sin(a) * q, w = s * r.range(0.28, 0.42), cx = x + nx * s * 0.8, cy = y + v * s * 0.65, cz = z + nz * s * 0.8; k.mat(dim(leaf, r.range(0.7, 1.6)), K.leaf); const tx = -nz, tz = nx; flap(k, [cx - tx * w, cy - w * 0.3, cz - tz * w], [cx - nx * w * 0.2, cy - w * 0.9, cz - nz * w * 0.2], [cx + tx * w, cy - w * 0.3, cz + tz * w], [cx + nx * w * 0.9, cy + w * 0.5, cz + nz * w * 0.9]); } }
/** Low growing things in a row, along x: `kind` 0 leaves, 1 stalks with heads, 2 flowers, 3 climbers on a cane. */
export function crop(k: Kit, r: Rng, x: number, y: number, z: number, kind: number, leaf: Rgb, bloom: Rgb, s = 1) {
  if (kind === 1) { for (let i = 0; i < 4; i++) { const u = r.range(-0.18, 0.18), v = r.range(-0.18, 0.18), h = s * r.range(0.6, 0.95); k.mat(dim(leaf, 1.4)).rod([x + u, y, z + v], [x + u * 1.6, y + h, z + v * 1.6], 0.012, 3); k.mat(bloom, K.leaf).ball(x + u * 1.6, y + h, z + v * 1.6, 0.05, 5, 0.13); } return; }
  if (kind === 3) { k.mat([0.3, 0.2, 0.1]).rod([x, y, z], [x, y + 1.7 * s, z], 0.014, 4); for (let i = 0; i < 9; i++) { const a = i * 2.4, h = y + 0.15 + i * 0.17 * s, q = 0.2; k.mat(dim(leaf, r.range(0.8, 1.6)), K.leaf); flap(k, [x, h, z], [x + Math.cos(a) * q - Math.sin(a) * 0.1, h + 0.04, z + Math.sin(a) * q + Math.cos(a) * 0.1], [x + Math.cos(a) * q * 1.6, h - 0.06, z + Math.sin(a) * q * 1.6], [x + Math.cos(a) * q + Math.sin(a) * 0.1, h + 0.04, z + Math.sin(a) * q - Math.cos(a) * 0.1]); if (i % 2) k.mat(bloom).ball(x + Math.cos(a) * 0.16, h - 0.1, z + Math.sin(a) * 0.16, 0.045, 6); } return; }
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + r.next(), h = s * r.range(0.18, 0.34), q = s * r.range(0.16, 0.26), c = Math.cos(a), e = Math.sin(a), w = 0.08 * s; k.mat(dim(leaf, r.range(0.8, 1.7)), K.leaf); flap(k, [x, y, z], [x + c * q * 0.6 - e * w, y + h * 0.8, z + e * q * 0.6 + c * w], [x + c * q * 1.3, y + h * 0.8, z + e * q * 1.3], [x + c * q * 0.6 + e * w, y + h * 0.8, z + e * q * 0.6 - c * w]); } if (kind === 2) k.mat(bloom, K.leaf).ball(x, y + 0.34 * s, z, 0.07 * s, 6);
}
/** A tub, basin or bed with soil in it. */
export function planter(d: HallDeck, x: number, z: number, w: number, l: number, h: number, c: Rgb, a = 0, soil: Rgb = SOIL) { const k = d.k; k.at(x, 0, z, () => { k.mat(c).box(0, 0, l / 2 - 0.08, w, h, 0.16, 0.02); k.box(0, 0, -l / 2 + 0.08, w, h, 0.16, 0.02); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.08), 0, 0, 0.16, h, l - 0.3, 0.02); k.mat(soil, K.leaf).sheet([-w / 2 + 0.1, h - 0.08, l / 2 - 0.1], [w - 0.2, 0, 0], [0, 0, 0.2 - l], 0.8); }, a); d.solid({ x, z, hx: w / 2, hz: l / 2, a, b: 0, t: h }); }
export function sack(d: HallDeck, r: Rng, x: number, y: number, z: number, c: Rgb = [0.5, 0.38, 0.22], s = 1) { const k = d.k, a = r.range(0, TAU); k.at(x, y, z, () => { k.mat(dim(c, r.range(0.8, 1.15)), K.leaf).lathe([[0, 0], [0.26 * s, 0.02], [0.31 * s, 0.2 * s], [0.27 * s, 0.45 * s], [0.12 * s, 0.6 * s], [0.07 * s, 0.63 * s], [0.13 * s, 0.72 * s]], 9, { crease: 1 }); }, a); d.solid({ x, z, hx: 0.3, hz: 0.3, r: 0.29 * s, b: y, t: y + 0.6 * s }); }
export function crate(d: HallDeck, x: number, y: number, z: number, s: number, c: Rgb, a = 0, h = s * 0.8) { const k = d.k; k.at(x, y, z, () => { k.mat(c, K.leaf).box(0, 0, 0, s, h, s, 0.02); k.mat(dim(c, 0.7)); for (const e of [-1, 1]) { k.box(0, h * 0.1, e * (s / 2 + 0.01), s + 0.04, h * 0.14, 0.03); k.box(0, h * 0.76, e * (s / 2 + 0.01), s + 0.04, h * 0.14, 0.03); } }, a); d.solid({ x, z, hx: s / 2, hz: s / 2, a, b: y, t: y + h }); }
const SPINES: readonly Rgb[] = [[0.42, 0.07, 0.05], [0.06, 0.16, 0.32], [0.1, 0.27, 0.13], [0.5, 0.33, 0.1], [0.6, 0.54, 0.42], [0.25, 0.09, 0.22], [0.13, 0.11, 0.1], [0.55, 0.2, 0.06]];
/** A case of books against something, its front to `a`; `rows` shelves. */
export function shelf(d: HallDeck, r: Rng, x: number, z: number, a: number, w: number, y0: number, rows: number, c: Rgb, o: { gap?: number; deep?: number; solid?: boolean } = {}) {
  const k = d.k, g = o.gap ?? 0.42, t = o.deep ?? 0.34, h = rows * g + 0.12; k.at(x, y0, z, () => {
    k.mat(dim(c, 0.55)).box(0, 0, -t / 2 + 0.02, w, h, 0.04); k.mat(c); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.03), 0, 0, 0.06, h, t); for (let i = 0; i <= rows; i++) k.box(0, i * g + (i === rows ? 0.08 : 0), 0, w - 0.1, 0.035, t - 0.02);
    for (let i = 0; i < rows; i++) for (let u = -w / 2 + 0.08; u < w / 2 - 0.16;) { if (r.chance(0.06)) { u += r.range(0.1, 0.3); continue; } const n = r.range(0.16, 0.5), e = Math.min(n, w / 2 - 0.08 - u), b = g * r.range(0.6, 0.86); k.mat(dim(r.pick(SPINES), r.range(0.7, 1.4)), K.leaf).box(u + e / 2, i * g + 0.035, r.range(-0.02, 0.05), e - 0.008, b, t * 0.62); for (let v = 0.045; v < e - 0.02; v += r.range(0.04, 0.07)) k.mat([0.02, 0.015, 0.01]).quad([u + v, i * g + 0.04, t * 0.36 + 0.02], [u + v + 0.006, i * g + 0.04, t * 0.36 + 0.02], [u + v + 0.006, i * g + b, t * 0.36 + 0.02], [u + v, i * g + b, t * 0.36 + 0.02]); u += e; }
  }, a); if (o.solid !== false) d.solid({ x, z, hx: w / 2, hz: t / 2, a, b: y0, t: y0 + h }); return h;
}
/** A hanging cloth, waved a little, `w` wide, from y1 down to y0, facing `a`; two-sided. */
export function cloth(k: Kit, x: number, z: number, a: number, w: number, y0: number, y1: number, c: Rgb, trim?: Rgb, wave = 0.08) { k.at(x, 0, z, () => { const n = Math.max(4, Math.round(w / 0.28)), Z = (i: number) => Math.sin(i * 1.7) * wave; for (let i = 0; i < n; i++) { const u0 = -w / 2 + (w * i) / n, u1 = u0 + w / n, m = trim ? y0 + (y1 - y0) * 0.12 : y0; k.mat(dim(c, i % 2 ? 1 : 0.9), K.leaf); const md = (m + y1) / 2; flap(k, [u0, m, Z(i)], [u1, m, Z(i + 1)], [u1, md, Z(i + 1)], [u0, md, Z(i)]); flap(k, [u0, md, Z(i)], [u1, md, Z(i + 1)], [u1, y1, Z(i + 1)], [u0, y1, Z(i)]); if (trim) { k.mat(trim, K.leaf); flap(k, [u0, y0, Z(i)], [u1, y0, Z(i + 1)], [u1, m, Z(i + 1)], [u0, m, Z(i)]); } } }, a); }
/** A tall window with a round or pointed head, seen from inside: panes that glow with whatever is out there. Faces `a`. */
export function pane(d: HallDeck, x: number, y: number, z: number, a: number, w: number, h: number, T: Taste, c: Rgb, power: number, light = 0, bars = 0.7) {
  const k = d.k, W = w / 2, sp = Math.min(h * 0.45, W * T.point), n = 10, top = h - sp, P: [number, number][] = [[-W, 0]]; for (let i = 0; i <= n; i++) { const q = (i / n) * Math.PI; P.push([-Math.cos(q) * W, top + Math.sin(q) * sp]); } P.push([W, 0]);
  k.at(x, y, z, () => { k.glow(c, power); for (let i = 0; i < P.length - 1; i++) k.tri([0, h * 0.4, 0.02], [P[i + 1]![0], P[i + 1]![1], 0.02], [P[i]![0], P[i]![1], 0.02]); k.tri([0, h * 0.4, 0.02], [-W, 0, 0.02], [W, 0, 0.02]); k.mat(T.pale); for (let i = 0; i < P.length - 1; i++) k.bar([P[i]![0] * 1.05, P[i]![1], 0.08], [P[i + 1]![0] * 1.05, P[i + 1]![1], 0.08], 0.2, 0.22); k.box(0, -0.18, 0.12, w + 0.5, 0.18, 0.4, 0.03); k.mat(T.dark); for (let u = -W + bars; u < W - 0.1; u += bars) k.box(u, 0, 0.05, 0.05, top + Math.sqrt(Math.max(0, 1 - (u / W) ** 2)) * sp, 0.05); for (let v = bars; v < top + sp * 0.8; v += bars * 1.1) { const e = v < top ? W : W * Math.sqrt(Math.max(0, 1 - ((v - top) / sp) ** 2)); k.box(0, v, 0.05, e * 2, 0.04, 0.05); } }, a);
  if (light) d.bulb(x + Math.sin(a) * 1.4, y + h * 0.5, z + Math.cos(a) * 1.4, c, light, 4.5);
}
/** Ribs across a barrel roof. */
export function ribs(k: Kit, x: number, z0: number, z1: number, half: number, top: number, rise: number, gap: number, c: Rgb, t = 0.3, along: 'x' | 'z' = 'z') { k.mat(c); const n = 14; for (let i = 0, m = Math.max(1, Math.round((z1 - z0) / gap)); i <= m; i++) { const s = z0 + ((z1 - z0) * i) / m; for (let j = 0; j < n; j++) { const f = (q: number): P3 => { const a = (q / n) * Math.PI, u = -Math.cos(a) * (half - t / 2), y = top + Math.sin(a) * (rise - t / 2); return along === 'z' ? [x + u, y, s] : [s, y, x + u]; }; k.bar(f(j), f(j + 1), t, t); } } }
