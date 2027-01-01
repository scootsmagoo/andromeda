import { TAU, clamp, lerp, type Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import { inTo, outOf, type Solids } from '../../universe/solids';
import type { Lamp, Spark } from '../colonykit';
import type { Spans } from '../../game/spans';
import { cloth, type Look } from '../openkit';
import { K, type Kit } from '../stationkit';
import { M, type P3, type Soft } from './outland-soft';

/** Walls, sails, stairs, bridges and everything else that more than one sort of settlement is made of. */
export interface Site { k: Kit; soft: Soft; S: Solids; g(x: number, z: number): number; rng: Rng; look: Look; cols: Rgb[]; lampsOut: Lamp[]; glowworms: Spark[] }
export const dim = (c: Rgb, k: number): Rgb => [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];
export const WOOD: Rgb = [0.2, 0.125, 0.07], BONE: Rgb = [0.62, 0.56, 0.44], ROPE: Rgb = [0.34, 0.27, 0.17], IRON: Rgb = [0.085, 0.08, 0.08], FIRE: Rgb = [1, 0.5, 0.18], WARM: Rgb = [1, 0.7, 0.38];

export const lat = (k: Kit, x: number, y: number, z: number, prof: Parameters<Kit['lathe']>[0], n: number) => k.at(x, y, z, () => k.lathe(prof, n, { crease: 0.9 }));
/** A light: the thing itself, what it does to everything round it, and a star in the eye. */
export function lantern(P: Site, x: number, y: number, z: number, o: { c?: Rgb; p?: number; r?: number; s?: number; far?: boolean; hang?: number } = {}) {
  const c = o.c ?? P.look.light, s = o.s ?? 0.13; if (o.hang) P.k.mat([0.05, 0.05, 0.05]).rod([x, y, z], [x, y + o.hang, z], 0.012, 3);
  lat(P.k.glow(c, 5), x, y, z, [[0, -s * 1.2], [s * 0.8, -s * 0.8], [s, 0], [s * 0.7, s], [0, s * 1.2]], 8); P.k.mat([0.06, 0.05, 0.05]).box(x, y + s * 1.05, z, s * 1.3, 0.03, s * 1.3);
  P.lampsOut.push({ x, y: y - 0.1, z, c, p: (o.p ?? 5) * 1.5, r: (o.r ?? 10) * 1.15, far: o.far ?? false }); P.glowworms.push({ x, y, z, s: 0.7, c: [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2], k: 0 });
}
export const lowest = (P: Site, x: number, z: number, r: number, hx: number, hz: number) => { let lo = 1e9; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) lo = Math.min(lo, P.g(...outOf({ x, z, r }, u * hx, v * hz))); return lo; };
export const highest = (P: Site, x: number, z: number, r: number, hx: number, hz: number) => { let hi = -1e9; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) hi = Math.max(hi, P.g(...outOf({ x, z, r }, u * hx, v * hz))); return hi; };

export interface Gap { /** 0 the front, +Z; then right, back, left. */ side: 0 | 1 | 2 | 3; at?: number; w?: number; h?: number; sill?: number; glow?: boolean }
export interface RoomSpec { x: number; z: number; r: number; hx: number; hz: number; h: number; y?: number; t?: number; col: Rgb; kind?: number; gaps?: Gap[]; roof?: 'flat' | 'dome' | 'none'; roofCol?: Rgb; floor?: Rgb; /** How rounded the corners are. */ b?: number; lit?: boolean; rail?: boolean; noramp?: boolean }
/** A house one can walk into: walls with holes in, a floor over the highest of the ground, a step at every door. Returns its floor. */
export function room(P: Site, o: RoomSpec): number {
  const { k, S } = P, { x, z, r, hx, hz, h } = o, t = o.t ?? 0.4, y = o.y ?? highest(P, x, z, r, hx, hz) + 0.12, lo = o.y !== undefined ? y - 0.5 : lowest(P, x, z, r, hx, hz) - 0.6, kind = o.kind ?? K.leaf, b = o.b ?? 0.1, put = (u: number, v: number, a: number, c: number, y0: number, y1: number, top = false) => { const [px, pz] = outOf(o, u, v); S.box({ x: px, z: pz, r, hx: a, hz: c, y0, y1, top }); };
  k.at(x, 0, z, () => {
    k.mat(o.floor ?? dim(o.col, 0.7), kind, 3).box(0, lo, 0, hx * 2 - 0.05, y - lo, hz * 2 - 0.05);
    for (const side of [0, 1, 2, 3] as const) {
      const long = side % 2 ? hz : hx, deep = side % 2 ? hx : hz, gaps = (o.gaps ?? []).filter((q) => q.side === side).map((q) => ({ at: q.at ?? 0, w: (q.w ?? 1.3) / 2, h: q.h ?? 2.2, sill: q.sill ?? 0, glow: q.glow })).sort((p, q) => p.at - q.at), a = (side * Math.PI) / 2;
      const seg = (u0: number, u1: number, y0: number, y1: number) => { if (u1 - u0 < 0.06 || y1 - y0 < 0.05) return; const m = (u0 + u1) / 2, [cu, cv] = [Math.cos(a) * m + Math.sin(a) * (deep - t / 2), -Math.sin(a) * m + Math.cos(a) * (deep - t / 2)]; k.at(cu, 0, cv, () => k.mat(o.col, kind, side).box(0, y0, 0, u1 - u0, y1 - y0, t, b), a); put(cu, cv, side % 2 ? t / 2 : (u1 - u0) / 2, side % 2 ? (u1 - u0) / 2 : t / 2, y0, y1); };
      let u = -long; for (const q of gaps) { seg(u, q.at - q.w, lo, y + h); if (q.sill > 0) seg(q.at - q.w, q.at + q.w, lo, y + q.sill); seg(q.at - q.w, q.at + q.w, y + q.h, y + h); u = q.at + q.w;
        k.at(Math.cos(a) * q.at + Math.sin(a) * (deep - t / 2), y, -Math.sin(a) * q.at + Math.cos(a) * (deep - t / 2), () => { k.mat(P.cols[side % 3]!, K.leaf); for (const s of [-1, 1]) k.box(s * (q.w + 0.05), q.sill, 0.03, 0.12, q.h - q.sill, t + 0.06, 0.02); k.box(0, q.h, 0.03, q.w * 2 + 0.3, 0.14, t + 0.08, 0.02); if (q.glow) { k.glow(P.look.light, 1.3).box(0, q.sill + 0.06, 0, q.w * 2 - 0.1, q.h - q.sill - 0.1, 0.03); k.mat(WOOD).box(0, q.sill, 0, 0.05, q.h - q.sill, 0.08); k.box(0, (q.sill + q.h) / 2, 0, q.w * 2, 0.05, 0.08); } }, a);
        if (q.sill <= 0 && !o.noramp) { const [dx, dz] = outOf(o, Math.cos(a) * q.at + Math.sin(a) * (deep + 0.01), -Math.sin(a) * q.at + Math.cos(a) * (deep + 0.01)), ra = r + a; step(P, dx, dz, ra, q.w + 0.25, y, dim(o.col, 0.8)); } }
      seg(u, long, lo, y + h);
    }
    if (o.roof !== 'none') { k.mat(o.roofCol ?? o.col, kind, 5); k.box(0, y + h, 0, hx * 2 + 0.2, 0.24, hz * 2 + 0.2, 0.08); if (o.rail !== false && o.roof !== 'dome') for (const s of [-1, 1]) { k.box(s * hx, y + h + 0.2, 0, 0.26, 0.5, hz * 2 + 0.2, 0.08); k.box(0, y + h + 0.2, s * hz, hx * 2 + 0.2, 0.5, 0.26, 0.08); } }
  }, r);
  if (o.roof === 'dome') dome(P, x, y + h + 0.1, z, Math.min(hx, hz) * 0.94, o.roofCol ?? o.col);
  S.slab({ x, z, r, hx, hz, y }); if (o.roof !== 'none') { S.lid({ x, z, r, hx, hz, y: y + h }); S.slab({ x, z, r, hx: hx + 0.1, hz: hz + 0.1, y: y + h + 0.24 }); }
  if (o.lit !== false) lantern(P, x, y + h - 0.55, z, { hang: 0.5, p: 5, r: Math.max(hx, hz) * 2.1 }); return y;
}
/** From a doorstep to the ground, however far down that is. */
export function step(P: Site, x: number, z: number, r: number, w: number, y: number, c: Rgb = dim(P.look.rock, 1.1)) {
  let long = 0.9; for (let i = 0; i < 4; i++) { const [a, b] = outOf({ x, z, r }, 0, long); long = Math.max(0.9, (y - P.g(a, b)) * 1.7); } const [ex, ez] = outOf({ x, z, r }, 0, long), g = P.g(ex, ez) + 0.02, [mx, mz] = outOf({ x, z, r }, 0, long / 2), n = Math.max(2, Math.round((y - g) / 0.17));
  P.S.slab({ x: mx, z: mz, r, hx: w, hz: long / 2 + 0.1, y: (y + g) / 2, sz: (g - y) / long }); P.k.at(x, 0, z, () => { P.k.mat(c, K.leaf, 2); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, top = lerp(y, g, (i + 0.35) / n); P.k.box(0, top - 1, t * long, w * 2, 1, long / n + 0.03, 0.02); } }, r);
}
export function dome(P: Site, x: number, y: number, z: number, r: number, c: Rgb, tall = 1, tip = true) { P.k.at(x, y, z, () => { P.k.mat(c, K.leaf, 4).lathe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 0.5; return [Math.cos(a) * r + (i ? 0 : 0.08), Math.sin(a) * r * tall * (1 + 0.12 * (i / 8) ** 4)] as const; }), 22, { crease: 1 }); if (tip) lat(P.k.mat(P.cols[1]!, K.metal), 0, r * tall * 1.1, 0, [[0.1, 0], [0.13, 0.12], [0.03, 0.2], [0.09, 0.34], [0, 0.6]], 8); }); }
/** A house nobody asks one into: solid, with a door and lights in the windows. Two storeys if it is tall. */
export function block(P: Site, o: { x: number; z: number; r: number; hx: number; hz: number; h: number; col: Rgb; roof?: 'flat' | 'dome'; door?: boolean; kind?: number; y?: number; win?: number }) {
  const { k, S, rng } = P, { x, z, r, hx, hz, h, col } = o, lo = (o.y ?? lowest(P, x, z, r, hx, hz)) - 0.6, y = o.y ?? highest(P, x, z, r, hx, hz) + 0.05, kind = o.kind ?? K.leaf, door = rng.pick(P.cols);
  k.at(x, 0, z, () => {
    k.mat(col, kind, rng.next() * 9).box(0, lo, 0, hx * 2, y + h - lo, hz * 2, 0.14); k.mat(dim(col, 1.08), kind); for (const s of [-1, 1]) { k.box(s * (hx - 0.1), y + h - 0.05, 0, 0.24, 0.5, hz * 2, 0.08); k.box(0, y + h - 0.05, s * (hz - 0.1), hx * 2, 0.5, 0.24, 0.08); }
    if (o.door !== false) { k.mat(dim(col, 0.6), K.leaf).box(0, y, hz + 0.01, 1.2, 2.15, 0.12, 0.03); k.mat(door, K.metal, 3).box(0, y, hz + 0.05, 0.96, 2.02, 0.1, 0.03); k.mat(WOOD).box(0, y + 2.1, hz + 0.1, 1.5, 0.14, 0.3, 0.02); }
    const n = o.win ?? Math.max(1, Math.round(h / 2.8)); for (let f = 0; f < n; f++) for (const s of [-1, 1]) { const wy = y + 1.15 + f * 2.8; if (wy + 1 > y + h) continue; for (const [a, d, l] of [[0, hz, hx], [Math.PI / 2, hx, hz], [-Math.PI / 2, hx, hz]] as const) { if (rng.chance(0.12)) continue; k.at(Math.sin(a) * d, wy, Math.cos(a) * d, () => k.at(s * l * 0.58, 0, 0, () => { k.mat(door, K.leaf).box(0, -0.12, 0.02, 0.86, 1.12, 0.12, 0.03); if (rng.chance(0.75)) k.glow(P.look.light, rng.range(1, 2.2)); else k.mat([0.02, 0.02, 0.025], K.glass); k.box(0, 0, 0.06, 0.56, 0.82, 0.06); k.mat(WOOD).box(0, 0, 0.1, 0.05, 0.82, 0.03); }), a); } }
  }, r);
  S.box({ x, z, r, hx, hz, y0: lo, y1: y + h, top: true }); if (o.roof === 'dome') dome(P, x, y + h, z, Math.min(hx, hz) * 0.86, dim(col, 1.1)); return y;
}
/** Cloth between corners, sagging, with a rope round it. Counter-clockwise, or not: it has two sides. */
export function sail(P: Site, a: P3, b: P3, c: P3, d: P3, col: Rgb, o: { sag?: number; sway?: number; stripe?: Rgb; kind?: number; n?: number } = {}) {
  const sag = o.sag ?? 0.6, sw = o.sway ?? 0.14, n = o.n ?? 10; P.soft.use(o.kind ?? M.cloth, col); P.soft.grid(n, n, (u, v, i) => { const e = 4 * u * (1 - u) * 4 * v * (1 - v), m = (q: 0 | 1 | 2) => lerp(lerp(a[q], b[q], u), lerp(d[q], c[q], u), v); return { p: [m(0), m(1) - sag * Math.sqrt(Math.max(0, e)) * 0.9, m(2)], sway: sw * Math.min(1, e * 2), ...(o.stripe && Math.floor(i / 2) % 2 ? { c: o.stripe } : {}) }; });
  P.k.mat(ROPE, K.leaf); for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as const) P.k.rod(p, q, 0.018, 3);
}
export function pole(P: Site, x: number, z: number, top: number, o: { r?: number; c?: Rgb; lean?: number; solid?: boolean; y?: number } = {}) { const g = o.y ?? P.g(x, z), w = o.r ?? 0.07; P.k.mat(o.c ?? WOOD, K.leaf).rod([x, g - 0.5, z], [x + (o.lean ?? 0), top, z], w, 7, w * 0.75); if (o.solid !== false) P.S.box({ x, z, r: 0, hx: w, hz: w, y0: g - 1, y1: top }); }
/** A long flag on a tall pole. */
export function banner(P: Site, x: number, z: number, h: number, col: Rgb, y?: number) { const g = y ?? P.g(x, z); pole(P, x, z, g + h, { r: 0.06, y: g }); P.soft.use(M.cloth, col); const a = P.rng.range(0, TAU); P.soft.grid(3, 9, (u, v) => ({ p: [x + Math.cos(a) * (0.08 + u * 0.75), g + h - 0.15 - v * h * 0.55, z + Math.sin(a) * (0.08 + u * 0.75)], sway: 0.05 + 0.3 * u * v })); }
export function rug(P: Site, x: number, y: number, z: number, r: number, w: number, d: number, c: Rgb, c2: Rgb) { P.k.at(x, y, z, () => { P.k.mat(c, K.leaf, 2).box(0, 0.005, 0, w, 0.025, d); P.k.mat(c2, K.leaf); for (const s of [-1, 1]) { P.k.box(0, 0.012, s * (d / 2 - 0.16), w - 0.1, 0.025, 0.1); P.k.box(s * (w / 2 - 0.16), 0.012, 0, 0.1, 0.025, d - 0.1); } for (let i = 0; i < 3; i++) P.k.at(0, 0.014, (i - 1) * d * 0.24, () => P.k.box(0, 0, 0, d * 0.13, 0.025, d * 0.13), Math.PI / 4); }, r); }
export function cushion(P: Site, x: number, y: number, z: number, c: Rgb, r = 0.3) { P.k.at(x, y, z, () => P.k.mat(c, K.leaf).lathe([[0, 0], [r * 0.9, 0.02], [r, 0.09], [r * 0.85, 0.17], [0, 0.2]], 10, { crease: 1.2 }), P.rng.range(0, 3)); }
export function jar(P: Site, x: number, y: number, z: number, h: number, c: Rgb) { P.k.at(x, y, z, () => P.k.mat(c, K.leaf, 3).lathe([[0, 0], [h * 0.2, 0], [h * 0.34, h * 0.32], [h * 0.34, h * 0.5], [h * 0.15, h * 0.82], [h * 0.2, h], [h * 0.14, h * 0.97], [0, h * 0.8]], 12, { crease: 1 })); }
/** A table with things for sale or for supper on it. */
export function table(P: Site, x: number, y: number, z: number, r: number, w: number, d: number, what: readonly Rgb[], h = 0.85, solid = true) {
  const { k, rng } = P; k.at(x, y, z, () => { k.mat(WOOD, K.metal, 4).box(0, h - 0.07, 0, w, 0.07, d, 0.02); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * (w / 2 - 0.1), 0, t * (d / 2 - 0.1), 0.09, h - 0.07, 0.09); const n = what.length ? Math.floor(w / 0.34) : 0; for (let i = 0; i < n; i++) for (let j = 0; j < Math.max(1, Math.floor(d / 0.4)); j++) { if (rng.chance(0.2)) continue; const c = dim(rng.pick(what), rng.range(0.7, 1.15)), px = ((i + 0.5) / n - 0.5) * (w - 0.1), pz = ((j + 0.5) / Math.max(1, Math.floor(d / 0.4)) - 0.5) * (d - 0.1); k.mat(c, rng.chance(0.5) ? K.leaf : K.metal); if (rng.chance(0.5)) lat(k, px, h, pz, [[0, 0], [0.09, 0], [0.13, 0.09], [0.11, 0.1], [0, 0.05]], 9); else k.ball(px, h + 0.07, pz, 0.08, 8); } }, r);
  if (solid) P.S.box({ x, z, r, hx: w / 2, hz: d / 2, y0: y - 1, y1: y + h, top: true });
}
/** Steps going up in a straight line from `a` to `b`, rails on both sides. */
export function flight(P: Site, a: P3, b: P3, w: number, o: { c?: Rgb; kind?: number; rail?: boolean; hung?: boolean } = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), r = Math.atan2(dx, dz), rise = b[1] - a[1], n = Math.max(2, Math.round(Math.max(Math.abs(rise) / 0.19, L / 1.2))), c = o.c ?? WOOD, k = P.k, kind = o.kind ?? K.deck, slope = rise / L;
  P.S.slab({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, r, hx: w / 2, hz: L / 2 + 0.25, y: (a[1] + b[1]) / 2, sz: slope });
  k.at(a[0], 0, a[2], () => { k.mat(c, kind, 2); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box(0, a[1] + rise * t - 0.06, t * L, w, 0.07, Math.min(0.5, L / n) * 0.95); } k.mat(dim(c, 0.7), K.leaf); for (const s of [-1, 1]) { k.bar([s * w * 0.48, a[1] - 0.16, 0], [s * w * 0.48, b[1] - 0.16, L], 0.09, 0.16); if (o.rail !== false) { k.mat(ROPE, K.leaf); k.rod([s * w * 0.5, a[1] + 0.95, 0], [s * w * 0.5, b[1] + 0.95, L], 0.025, 4); const m = Math.max(2, Math.round(L / 1.8)); for (let i = 0; i <= m; i++) k.rod([s * w * 0.5, a[1] + (rise * i) / m - 0.1, (L * i) / m], [s * w * 0.5, a[1] + (rise * i) / m + 1, (L * i) / m], 0.03, 4); } } }, r);
  if (o.rail !== false) { const m = Math.max(1, Math.ceil(Math.abs(rise) / 0.9)); for (const s of [-1, 1]) for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, [px, pz] = outOf({ x: a[0] + dx * t, z: a[2] + dz * t, r }, s * (w / 2 + 0.08), 0), y = a[1] + rise * t; P.S.box({ x: px, z: pz, r, hx: 0.06, hz: L / m / 2, y0: y - 0.3, y1: y + 1.1 }); } }
}
/** A rope bridge: it hangs, and has the good manners not to swing. */
export function bridge(P: Site, a: P3, b: P3, w = 1.5, sag = 0.8) { const n = 5; let q = a; for (let i = 1; i <= n; i++) { const t = i / n, p: P3 = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 4 * sag * t * (1 - t), lerp(a[2], b[2], t)]; flight(P, q, p, w); q = p; } }
/** A palm, or whatever passes for one. */
export function palm(P: Site, x: number, z: number, h: number, c: Rgb = [0.1, 0.2, 0.05]) {
  const g = P.g(x, z), a = P.rng.range(0, TAU), lean = P.rng.range(0.4, 1.6), tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean; P.k.mat([0.2, 0.14, 0.08], K.leaf, 2); let q: P3 = [x, g - 0.3, z]; for (let i = 1; i <= 6; i++) { const t = i / 6, p: P3 = [lerp(x, tx, t * t), g + h * t, lerp(z, tz, t * t)]; P.k.rod(q, p, 0.2 - t * 0.07, 7, 0.2 - (t + 0.16) * 0.07); q = p; }
  P.S.box({ x, z, r: 0, hx: 0.18, hz: 0.18, y0: g - 1, y1: g + h }); const n = 13; for (let i = 0; i < n; i++) { const b = (i / n) * TAU + P.rng.range(-0.2, 0.2), L = P.rng.range(2.1, 3.1), up = P.rng.range(0.2, 0.9); P.soft.use(M.cloth, dim(c, P.rng.range(0.7, 1.3))); P.soft.grid(2, 7, (u, v) => { const s = (u - 0.5) * 0.75 * Math.sin(Math.min(1, v * 1.15 + 0.08) * Math.PI) ** 0.6, d = v * L; return { p: [tx + Math.cos(b) * d - Math.sin(b) * s, g + h + up * Math.sin(v * 2.4) - v * v * L * 0.42 - Math.abs(s) * 0.35, tz + Math.sin(b) * d + Math.cos(b) * s], sway: 0.16 * v }; }); }
  P.k.mat([0.2, 0.06, 0.03], K.leaf); for (let i = 0; i < 5; i++) P.k.ball(tx + Math.cos(i * 1.3) * 0.25, g + h - 0.25, tz + Math.sin(i * 1.3) * 0.25, 0.15, 7);
}
/** A round of paving or trodden ground that lies on the land as it is. */
export function paving(P: Site, x: number, z: number, r0: number, r1: number, c: Rgb, c2: Rgb, o: { kind?: number; rings?: number; lift?: number; n?: number } = {}) { const n = o.n ?? 40, m = o.rings ?? Math.max(3, Math.round((r1 - r0) / 1.4)), lift = o.lift ?? 0.1; P.soft.use(o.kind ?? M.rock, c); P.soft.grid(n, m, (u, v, i, j) => { const a = u * TAU, r = lerp(r1 * (1 + 0.05 * Math.sin(a * 3 + x) + 0.03 * Math.sin(a * 7 + z)), r0, v), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; return { p: [px, P.g(px, pz) + lift * (j ? 1 : -3), pz], c: (i + j) % 2 ? c : c2 }; }, { wrap: true }); }
/** A way from one place to another, trodden or laid. */
export function path(P: Site, pts: readonly (readonly [number, number])[], w: number, c: Rgb) { P.soft.use(M.rock, c); for (let s = 0; s + 1 < pts.length; s++) { const [a, b] = [pts[s]!, pts[s + 1]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / (L || 1), nz = (b[0] - a[0]) / (L || 1), n = Math.max(2, Math.round(L / 1.6)); P.soft.grid(3, n, (u, v) => { const e = (u - 0.5) * 2, k = w * (0.5 + 0.07 * Math.sin(v * L * 0.9 + s)), x = lerp(a[0], b[0], v) + nx * e * k, z = lerp(a[1], b[1], v) + nz * e * k; return [x, P.g(x, z) + (Math.abs(e) > 0.9 ? -0.1 : 0.08), z]; }); } }
/** Ground that has been walked on for years: paler than the rest and less of any colour. */
export const trod = (P: Site, k = 1): Rgb => { const e = P.look.earth, m = (e[0] + e[1] + e[2]) / 3; return dim([lerp(e[0], m, 0.35) + 0.06, lerp(e[1], m, 0.35) + 0.05, lerp(e[2], m, 0.35) + 0.04], k * 1.15); };
/** Something to sit on, and a number of them round a fire. */
export function seats(P: Site, x: number, z: number, r: number, n: number, c: readonly Rgb[], y?: number) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; cushion(P, px, y ?? P.g(px, pz), pz, c[i % c.length]!, 0.32); } }
export { cloth, inTo, outOf, K, M };

/** The same bumps everywhere and for ever, about -1 to 1. */
export const lumps = (x: number, y: number, z: number, s = 0) => (Math.sin(x * 0.31 + s) * Math.cos(z * 0.27 - s * 1.3) + Math.sin(x * 0.73 + y * 0.21 + s * 2.1) * 0.55 + Math.cos(z * 0.81 - y * 0.47 + s) * 0.45 + Math.sin((x + z) * 1.7 + y * 1.1 + s * 3) * 0.24) / 1.8;
/**
 * A cliff, bent round a yard like an arm: `prof` gives, for a bearing (0 straight back, along -Z), its outline from the foot to the far side as metres out from
 * the radius and metres up. Whatever it is made of, it is solid, and so is the roof if it has one.
 */
export function scarp(P: Site & { solidify(f: (S: Spans) => Generator<void, void>, lo: P3, hi: P3, cell: number): void }, o: { kind: number; col(a: number, v: number, y: number): Rgb; R: number; a: number; nu: number; nv: number; rough: number; seed: number; prof(a: number): readonly (readonly [number, number])[]; glow?(a: number, v: number): Rgb }) {
  const rows: P3[][] = []; for (let j = 0; j <= o.nv; j++) rows.push([]);
  for (let i = 0; i <= o.nu; i++) { const a = lerp(-o.a, o.a, i / o.nu), pr = o.prof(a), m = pr.length - 1; for (let j = 0; j <= o.nv; j++) { const q = (j / o.nv) * m, n = Math.min(m - 1, Math.floor(q)), f = q - n, e = f * f * (3 - 2 * f) * 0.5 + f * 0.5, off = lerp(pr[n]![0], pr[n + 1]![0], e), y = lerp(pr[n]![1], pr[n + 1]![1], f), r = o.R + off, x0 = Math.sin(a) * r, z0 = -Math.cos(a) * r, w = j === 0 ? 0 : o.rough * Math.min(1, j / 3), b = lumps(x0, y, z0, o.seed) * w; rows[j]!.push([x0 + Math.sin(a) * b, y + lumps(z0, x0, y, o.seed + 4) * w * 0.35, z0 - Math.cos(a) * b]); } }
  P.soft.use(o.kind, [0.5, 0.5, 0.5]); P.soft.grid(o.nu, o.nv, (_u, v, i, j) => { const p = rows[j]![i]!, a = lerp(-o.a, o.a, i / o.nu); return { p, c: o.col(a, v, p[1]), ...(o.glow ? { glow: o.glow(a, v) } : {}) }; }, { in: true });
  let lo: P3 = [1e9, 1e9, 1e9], hi: P3 = [-1e9, -1e9, -1e9]; for (const r of rows) for (const p of r) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1]), Math.min(lo[2], p[2])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1]), Math.max(hi[2], p[2])]; }
  P.solidify(function* (S) { for (let j = 0; j < o.nv; j++) { for (let i = 0; i < o.nu; i++) { const a = rows[j]![i]!, b = rows[j]![i + 1]!, c = rows[j + 1]![i + 1]!, d = rows[j + 1]![i]!; S.tri(...a, ...b, ...c); S.tri(...a, ...c, ...d); if (i % 12 === 11) yield; } yield; } }, lo, hi, 0.55); return rows;
}
export interface Hut { x: number; z: number; y?: number; r: number; R: number; h: number; col: Rgb; kind?: number; doors?: { a: number; w?: number }[]; roof?: 'cone' | 'dome' | 'none'; roofCol?: Rgb; tall?: number; windows?: number; lit?: boolean; soft?: number; steps?: boolean; floor?: Rgb; ribs?: boolean }
/** Something round to live in, with a way in at every bearing in `doors` (0 is its own front). Returns its floor. */
export function hut(P: Site, o: Hut): number {
  const { k, S } = P, { x, z, R, h } = o, n = 20, doors = o.doors ?? [{ a: 0 }], y = o.y ?? highest(P, x, z, 0, R * 0.75, R * 0.75) + 0.1, lo = o.y !== undefined ? y - 0.3 : lowest(P, x, z, 0, R * 0.75, R * 0.75) - 0.7, kind = o.kind ?? K.leaf, gapAt = (a: number) => doors.find((d) => Math.abs(((((a - d.a) % TAU) + TAU * 1.5) % TAU) - Math.PI) < (d.w ?? 1.3) / 2 / R + Math.PI / n * 0.6);
  k.mat(o.floor ?? dim(o.col, 0.6), K.leaf, 3).at(x, 0, z, () => k.lathe([[R - 0.05, lo], [R - 0.05, y], [0, y]], 24, { crease: 0.3 })); const q = R * 0.93; for (let i = 0; i < 3; i++) S.slab({ x, z, r: o.r + (i * Math.PI) / 3, hx: q, hz: q * 0.6, y });
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU, A = o.r + a, px = x + Math.sin(A) * (R - 0.15), pz = z + Math.cos(A) * (R - 0.15), gap = gapAt(a), w = (Math.PI * R) / n + 0.04, win = !gap && (o.windows ?? 0) > 0 && i % Math.max(2, Math.round(n / o.windows!)) === 1;
    k.at(px, 0, pz, () => { if (gap) { k.mat(o.col, kind, 2).box(0, y + 2.15, 0, w * 2, h - 2.15, 0.3, 0.04); return; } k.mat(o.col, kind, 2); if (o.soft !== undefined) k.mat(dim(o.col, i % 2 ? 1 : 0.88), kind, i); k.box(0, lo, 0, w * 2, y + h - lo, 0.3, 0.05); if (win) { k.mat(P.cols[i % 3]!, K.leaf).box(0, y + 1, 0, 0.8, 0.95, 0.4, 0.05); k.glow(P.look.light, 1.6).box(0, y + 1.1, 0, 0.58, 0.74, 0.46); } }, A);
    if (!gap) S.box({ x: px, z: pz, r: A, hx: w, hz: 0.16, y0: lo, y1: y + h }); else S.box({ x: px, z: pz, r: A, hx: w, hz: 0.16, y0: y + 2.2, y1: y + h });
  }
  for (const d of doors) { const A = o.r + d.a, w = (d.w ?? 1.3) / 2; k.at(x + Math.sin(A) * R, y, z + Math.cos(A) * R, () => { k.mat(P.rng.pick(P.cols), K.leaf); for (const s of [-1, 1]) k.box(s * (w + 0.1), 0, 0, 0.16, 2.2, 0.36, 0.03); k.box(0, 2.15, 0, w * 2 + 0.44, 0.18, 0.4, 0.04); }, A); if (o.steps !== false && o.y === undefined) step(P, x + Math.sin(A) * R, z + Math.cos(A) * R, A, w + 0.2, y, dim(o.col, 0.8)); }
  const rc = o.roofCol ?? o.col, H = (o.tall ?? (o.roof === 'dome' ? 0.62 : 0.8)) * R; if (o.roof !== 'none') { k.at(x, y + h, z, () => { if (o.roof === 'dome') k.mat(rc, kind, 5).lathe(Array.from({ length: 8 }, (_, i) => { const b = (i / 7) * Math.PI * 0.5; return [Math.cos(b) * (R + 0.08), Math.sin(b) * H] as const; }), 24, { crease: 1 }); else { k.mat(rc, K.leaf, 5).lathe([[R + 0.55, -0.35], [R * 0.62, H * 0.42], [R * 0.2, H * 0.9], [0, H]], 20, { crease: 0.5 }); k.mat(dim(rc, 0.5), K.leaf).lathe([[0, H * 0.7], [R + 0.5, -0.4]], 20); for (let i = 0; i < 10; i++) { const b = (i / 10) * TAU; k.mat(dim(rc, 0.6), K.leaf).rod([Math.cos(b) * (R + 0.56), -0.36, Math.sin(b) * (R + 0.56)], [Math.cos(b) * R * 0.1, H * 0.98, Math.sin(b) * R * 0.1], 0.05, 4); } } }); for (let i = 0; i < 2; i++) S.lid({ x, z, r: o.r + (i * Math.PI) / 4, hx: R * 0.85, hz: R * 0.85, y: y + h }); }
  if (o.lit !== false) lantern(P, x, y + h - 0.3, z, { hang: H * 0.5, p: 5, r: R * 2.2 }); return y;
}
/** A round platform up in the air, with a rail that is left open where somebody has to get on or off (`gaps`, bearings). */
export function deck(P: Site, x: number, y: number, z: number, R: number, gaps: readonly number[], c: Rgb = WOOD, o: { rail?: boolean; wide?: number } = {}) {
  const { k, S } = P; k.mat(c, K.deck, 3).at(x, y, z, () => { k.lathe([[0, -0.3], [R, -0.3], [R + 0.05, -0.02], [R, 0], [0, 0]], 28, { crease: 0.3 }); k.mat(dim(c, 0.6), K.leaf); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.bar([Math.cos(a) * 1, -3.1, Math.sin(a) * 1], [Math.cos(a) * R * 0.82, -0.3, Math.sin(a) * R * 0.82], 0.16); } });
  for (let i = 0; i < 4; i++) S.slab({ x, z, r: (i * Math.PI) / 4, hx: R * 0.97, hz: R * 0.42, y }); S.lid({ x, z, r: 0, hx: R * 0.7, hz: R * 0.7, y: y - 0.3 }); const n = Math.round(R * 3), open = (o.wide ?? 1.1) / R;
  if (o.rail !== false) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU; if (gaps.some((g) => Math.abs(((((a - g) % TAU) + TAU * 1.5) % TAU) - Math.PI) < open)) continue; const w = (Math.PI * R) / n, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R; S.box({ x: px, z: pz, r: a, hx: w + 0.05, hz: 0.07, y0: y - 0.2, y1: y + 1.1 }); k.at(px, y, pz, () => { k.mat(dim(c, 0.75), K.leaf); k.rod([-w, 0, 0], [-w, 1.05, 0], 0.04, 5); k.mat(ROPE, K.leaf).rod([-w, 1, 0], [w, 1, 0], 0.03, 4); k.rod([-w, 0.55, 0], [w, 0.55, 0], 0.02, 3); }, a); }
}
/** A chain, link by link, hanging as chains do. */
export function chain(P: Site, a: P3, b: P3, sag: number, link = 0.9, c: Rgb = IRON) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / link)), at = (t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 4 * sag * t * (1 - t), lerp(a[2], b[2], t)]; P.k.mat(c, K.metal); for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), w = link * 0.26, i2 = i % 2; P.k.toward(p, q, (l) => { for (const s of [-1, 1]) P.k.box(i2 ? s * w : 0, -l * 0.1, i2 ? 0 : s * w, link * 0.16, l * 1.2, link * 0.16); P.k.box(0, -l * 0.1, 0, i2 ? w * 2 : link * 0.16, link * 0.16, i2 ? link * 0.16 : w * 2); P.k.box(0, l, 0, i2 ? w * 2 : link * 0.16, link * 0.16, i2 ? link * 0.16 : w * 2); }); } }
