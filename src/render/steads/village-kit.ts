import * as THREE from 'three';
import { TAU, clamp, lerp, type Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { House, Way } from '../../universe/village-plan';
import { PEOPLES, type PeopleId } from '../../universe/peoples';
import { Solids, outOf } from '../../universe/solids';
import type { Lamp, Spark } from '../colonykit';
import type { LitUniforms } from '../lit';
import { patchLit } from '../lit';
import { cloth, type Look } from '../openkit';
import { Yard, blend, dull, type P3 } from '../outskirts-yard';
import { K, Kit } from '../stationkit';

/** What a village is put together from: walls one can look through, roofs, trees, water, and lamps that are lit when it is dark and not before. */

export interface Palette { walls: Rgb[]; trim: Rgb; wood: Rgb; dark: Rgb; roof: Rgb[]; stone: Rgb; door: Rgb[]; cloth: Rgb[]; leaf: Rgb[]; fruit: Rgb; lamp: Rgb; grass: Rgb }
const of = (...l: [number, number, number][]) => l as Rgb[];
/** What each way of building is usually made of. */
const STUFF: Record<Way, { walls: Rgb[]; roof: Rgb[]; wood: Rgb }> = {
  street: { walls: of([0.55, 0.47, 0.33], [0.52, 0.34, 0.22], [0.38, 0.45, 0.42], [0.56, 0.52, 0.44], [0.5, 0.4, 0.15]), roof: of([0.3, 0.22, 0.11], [0.25, 0.19, 0.1], [0.11, 0.12, 0.14]), wood: [0.1, 0.06, 0.035] },
  ring: { walls: of([0.48, 0.32, 0.17], [0.52, 0.36, 0.2], [0.43, 0.28, 0.15]), roof: of([0.1, 0.1, 0.11], [0.12, 0.11, 0.11]), wood: [0.17, 0.085, 0.04] },
  mill: { walls: of([0.6, 0.57, 0.5], [0.58, 0.52, 0.42], [0.5, 0.53, 0.55]), roof: of([0.33, 0.25, 0.12], [0.28, 0.21, 0.11]), wood: [0.14, 0.09, 0.05] },
  turf: { walls: of([0.23, 0.22, 0.2], [0.27, 0.25, 0.22]), roof: of([0.1, 0.16, 0.05], [0.13, 0.18, 0.06]), wood: [0.18, 0.11, 0.06] },
  terraces: { walls: of([0.62, 0.59, 0.53], [0.6, 0.55, 0.46], [0.58, 0.44, 0.33], [0.48, 0.53, 0.56]), roof: of([0.36, 0.14, 0.07], [0.4, 0.18, 0.09]), wood: [0.15, 0.09, 0.05] },
  treetop: { walls: of([0.3, 0.19, 0.1], [0.36, 0.24, 0.13], [0.25, 0.17, 0.1]), roof: of([0.16, 0.2, 0.07], [0.24, 0.17, 0.08], [0.11, 0.17, 0.09]), wood: [0.2, 0.125, 0.065] },
  canal: { walls: of([0.3, 0.1, 0.06], [0.24, 0.085, 0.055], [0.12, 0.16, 0.15], [0.44, 0.33, 0.18], [0.1, 0.11, 0.14], [0.36, 0.17, 0.1]), roof: of([0.22, 0.085, 0.05], [0.1, 0.1, 0.11]), wood: [0.08, 0.06, 0.045] },
  stilts: { walls: of([0.26, 0.085, 0.05], [0.13, 0.19, 0.18], [0.34, 0.22, 0.1], [0.2, 0.11, 0.06]), roof: of([0.25, 0.18, 0.1], [0.2, 0.155, 0.09]), wood: [0.13, 0.08, 0.05] },
  bones: { walls: of([0.4, 0.29, 0.19], [0.34, 0.22, 0.14], [0.46, 0.36, 0.26]), roof: of([0.33, 0.2, 0.11], [0.4, 0.28, 0.17]), wood: [0.5, 0.46, 0.37] },
  shells: { walls: of([0.56, 0.45, 0.38], [0.52, 0.34, 0.31], [0.4, 0.44, 0.47], [0.57, 0.5, 0.36]), roof: of([0.56, 0.38, 0.31], [0.42, 0.46, 0.5], [0.6, 0.5, 0.36]), wood: [0.24, 0.17, 0.1] },
};
const rgb = (c: string): Rgb => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
export function paletteOf(way: Way, people: PeopleId | null, colours: readonly string[], green: Rgb, earth: Rgb, rng: Rng, odd: boolean): Palette {
  const S = STUFF[way], P = people ? PEOPLES[people] : null, tint = (l: Rgb[]) => l.map((c) => dull(blend(c, rng.pick(l), 0.25), rng.range(0.9, 1.1))), walls = tint(S.walls), cs = colours.map((c) => dull(rgb(c), 0.72)), lum = green[0] + green[1] + green[2], g: Rgb = lum < 0.06 ? [0.07, 0.13, 0.04] : blend(green, [0.08, 0.16, 0.045], 0.45);
  if (P) for (let i = 0; i < walls.length; i += 2) walls[i] = blend(walls[i]!, dull(P.walls[i % P.walls.length]! as Rgb, 0.8), 0.45);
  const accent: Rgb = odd ? rng.pick(of([0.34, 0.08, 0.3], [0.06, 0.24, 0.3], [0.42, 0.14, 0.08], [0.3, 0.26, 0.05])) : rng.pick(of([0.14, 0.2, 0.04], [0.05, 0.15, 0.06], [0.24, 0.2, 0.04]));
  return { walls, roof: tint(S.roof), wood: S.wood, dark: dull(S.wood, 0.55), trim: cs[0]!, door: cs, cloth: [...cs, ...(P ? P.cloth.slice(0, 2).map((c) => dull(c as Rgb, 0.75)) : [])], stone: blend([0.25, 0.24, 0.22], earth, 0.3), leaf: [dull(blend(g, accent, 0.55), 0.95), dull(blend(g, accent, 0.3), 0.75), dull(blend(g, accent, 0.75), 1.25)], fruit: cs[1]!, lamp: P ? blend(P.light[0] as Rgb, [1, 0.68, 0.36], 0.55) : [1, 0.66, 0.32], grass: g };
}

/** Four drawings of one village: what is seen from the next hill, what is seen from the lane, what is seen from indoors, and what shines. */
export class Works {
  readonly far: Yard; readonly near: Yard; readonly deep: Yard; /** Lit panes, bulbs, lanterns: only after dark. */ readonly lit = new Kit();
  readonly night: Spark[] = []; readonly spins: { kit: Kit; at: P3; r: number; axis: 'x' | 'y' | 'z'; speed: number; tag?: string; rock?: number }[] = [];
  /** Chimneys that smoke. */ readonly smoke: { x: number; y: number; z: number; k: number }[] = []; readonly plots: { x: number; z: number; r: number }[] = [];
  /** Insides: what keeps the sky off whoever is in them. */ readonly rooms: House[] = []; readonly slots: Record<string, { x: number; y: number; z: number; r: number }[]> = {};
  constructor(readonly S: Solids, readonly ground: (x: number, z: number) => number, readonly L: Look, readonly P: Palette, readonly rng: Rng, readonly lamps: Lamp[], sky: { air: boolean; type: string; green: Rgb; night: boolean }) {
    const y = () => new Yard(S, ground, L, rng, lamps, [], sky); this.far = y(); this.near = y(); this.deep = y();
  }
  /** All four at once, about a spot. */
  at(x: number, z: number, r: number, y: number, fn: () => void) { this.far.k.at(x, y, z, () => this.near.k.at(x, y, z, () => this.deep.k.at(x, y, z, () => this.lit.at(x, y, z, fn, r), r), r), r); }
  turn(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0) { this.far.k.at(x, y, z, () => this.near.k.at(x, y, z, () => this.deep.k.at(x, y, z, () => this.lit.at(x, y, z, fn, ry, rx, rz), ry, rx, rz), ry, rx, rz), ry, rx, rz); }
  slot(name: string, x: number, y: number, z: number, r = 0) { (this.slots[name] ??= []).push({ x, y, z, r }); }
  /** In the axes of a house. */
  slotIn(h: House, name: string, u: number, v: number, turn = 0, y = 0) { const [x, z] = outOf(h, u, v); this.slot(name, x, h.y + y, z, h.r + turn); }
  /** A lamp that is lit at dusk. `far` ones light the ground. Axes of whatever is being drawn. */
  lamp(x: number, y: number, z: number, o: { p?: number; r?: number; s?: number; far?: boolean; ball?: number; always?: boolean } = {}) {
    const c = this.P.lamp, [a, b, d] = this.lit.place(x, y, z); if (o.ball !== 0) this.lit.glow(c, 7).ball(x, y, z, o.ball ?? 0.09, 8); this.lamps.push({ x: a, y: b - 0.08, z: d, c, p: o.p ?? 5, r: o.r ?? 10, far: o.far ?? true }); this.night.push({ x: a, y: b, z: d, s: o.s ?? 0.9, c: [c[0] * 1.1, c[1] * 1.1, c[2] * 1.1], k: 0 });
  }
  /** A pane in a wall that faces +z: dark by day, lit by night. `shut` draws shutters either side in the house's colour. */
  pane(x: number, y: number, z: number, w: number, h: number, frame: Rgb, shut?: Rgb | null, glow = 1.35) {
    const k = this.near.k, f = this.far.k; f.mat([0.02, 0.024, 0.03], K.glass).quad([x - w / 2, y, z + 0.015], [x + w / 2, y, z + 0.015], [x + w / 2, y + h, z + 0.015], [x - w / 2, y + h, z + 0.015]);
    if (this.rng.next() < 0.86) { this.lit.glow(blend(this.P.lamp, [1, 0.8, 0.5], 0.4), glow).quad([x - w / 2, y, z + 0.022], [x + w / 2, y, z + 0.022], [x + w / 2, y + h, z + 0.022], [x - w / 2, y + h, z + 0.022]); if (this.night.length < 150) { const [a, b, c] = this.lit.place(x, y + h / 2, z + 0.25), q = this.P.lamp; this.night.push({ x: a, y: b, z: c, s: 0.9 + w * 0.5, c: [q[0] * 0.28, q[1] * 0.28, q[2] * 0.28], k: 0 }); } }
    k.mat(frame, K.leaf); for (const s of [-1, 1]) slat(k, x + s * (w / 2 + 0.03), y - 0.05, z + 0.02, 0.09, h + 0.1, 0.09); slat(k, x, y + h, z + 0.02, w + 0.2, 0.09, 0.1); slat(k, x, y - 0.1, z + 0.05, w + 0.3, 0.07, 0.2); slat(k, x, y, z + 0.04, 0.045, h, 0.04); slat(k, x, y + h * 0.55, z + 0.04, w, 0.045, 0.04);
    if (shut) { k.mat(shut, K.leaf); for (const s of [-1, 1]) { slat(k, x + s * (w * 0.78 + 0.1), y, z + 0.03, w * 0.48, h, 0.05); } }
  }
  /** Flowers in a box, or anywhere. */
  blooms(x: number, y: number, z: number, w: number, d: number, n: number) { const k = this.near.k, r = this.rng; for (let i = 0; i < n; i++) { const a = x + r.range(-w, w), b = z + r.range(-d, d), h = r.range(0.14, 0.34), t = r.range(0, 3); k.mat(r.pick(this.P.leaf), K.leaf, i); k.quad([a - Math.cos(t) * 0.08, y, b - Math.sin(t) * 0.08], [a + Math.cos(t) * 0.08, y, b + Math.sin(t) * 0.08], [a + Math.cos(t) * 0.1, y + h, b + Math.sin(t) * 0.1], [a - Math.cos(t) * 0.1, y + h, b - Math.sin(t) * 0.1]); k.mat(r.pick(this.P.door), K.leaf, i); if (i % 3) speck(k, a, y + h - 0.02, b, 0.055); } }
}

/** A speck of colour, for where a ball would be a waste of corners. */
export function speck(k: Kit, x: number, y: number, z: number, r: number, h = r) { k.tri([x - r, y, z], [x + r, y, z], [x, y + h * 1.6, z]); k.tri([x, y, z - r], [x, y, z + r], [x, y + h * 1.6, z]); }
/** A flat strip that stands out from a wall: its face, and the two long sides of it. */
export function slat(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number) { const a = x - w / 2, b = x + w / 2, t = y + h, f = z + d / 2; k.quad([a, y, f], [b, y, f], [b, t, f], [a, t, f]); if (w > h) { k.quad([a, t, f], [b, t, f], [b, t, z - d / 2], [a, t, z - d / 2]); k.quad([a, y, z - d / 2], [b, y, z - d / 2], [b, y, f], [a, y, f]); } else { k.quad([b, y, f], [b, y, z - d / 2], [b, t, z - d / 2], [b, t, f]); k.quad([a, y, z - d / 2], [a, y, f], [a, t, f], [a, t, z - d / 2]); } }
/** A paving stone: its top, and enough of its edges. */
export function flag(k: Kit, w: number, h: number, d: number) { const a = w / 2, b = d / 2, e = 0.03; k.quad([-a + e, h, b - e], [a - e, h, b - e], [a - e, h, -b + e], [-a + e, h, -b + e]); k.quad([-a, 0, b], [a, 0, b], [a - e, h, b - e], [-a + e, h, b - e]); k.quad([a, 0, -b], [-a, 0, -b], [-a + e, h, -b + e], [a - e, h, -b + e]); k.quad([a, 0, b], [a, 0, -b], [a - e, h, -b + e], [a - e, h, b - e]); k.quad([-a, 0, -b], [-a, 0, b], [-a + e, h, b - e], [-a + e, h, -b + e]); }

// ---- Walls and floors

export interface Hole { u: number; w: number; /** Sill and head. */ a: number; b: number; door?: boolean }
/** One length of wall a hand and a half thick from a to b, outside on the left of whoever walks it, with holes in it. Axes of the house `h`. */
export function wallRun(W: Works, h: House, a: readonly [number, number], b: readonly [number, number], H: number, out: Rgb, inn: Rgb, holes: readonly Hole[], kind: number = K.leaf) {
  const k = W.far.k, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, hs = [...holes].sort((p, q) => p.u - q.u), t = 0.3;
  const put = (u0: number, u1: number, y0: number, y1: number) => { if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return; k.mat(out, kind, h.n + 2); k.box((u0 + u1) / 2, y0, 0.07, u1 - u0, y1 - y0, 0.16); W.deep.k.mat(inn, K.leaf, 3); W.deep.k.sheet([u1, y0, -0.15], [u0 - u1, 0, 0], [0, y1 - y0, 0], 0.9); k.mat(inn, K.leaf, 4); k.box((u0 + u1) / 2, y0, -0.07, u1 - u0, y1 - y0, 0.14); };
  W.turn(mx, 0, mz, () => {
    let u = -len / 2; for (const q of hs) { put(u, q.u - q.w / 2, 0, H); put(q.u - q.w / 2, q.u + q.w / 2, 0, q.a); put(q.u - q.w / 2, q.u + q.w / 2, q.b, H); u = q.u + q.w / 2;
      const f = W.near.k; f.mat(W.P.dark, K.leaf); for (const s of [-1, 1]) f.box(q.u + s * (q.w / 2 - 0.03), q.a, 0, 0.1, q.b - q.a, t + 0.08, 0.01); f.box(q.u, q.b - 0.05, 0, q.w + 0.1, 0.1, t + 0.1, 0.01); if (!q.door) { f.box(q.u, q.a - 0.03, 0.04, q.w + 0.2, 0.08, t + 0.22, 0.01); f.box(q.u, q.a, 0, 0.05, q.b - q.a, 0.05); f.box(q.u, (q.a + q.b) / 2, 0, q.w, 0.05, 0.05); W.lit.glow(W.P.lamp, 0.22).quad([q.u - q.w / 2, q.a, 0.02], [q.u + q.w / 2, q.a, 0.02], [q.u + q.w / 2, q.b, 0.02], [q.u - q.w / 2, q.b, 0.02]); } }
    put(u, len / 2, 0, H);
  }, ry);
  let u = -len / 2; const solid = (u0: number, u1: number) => { if (u1 - u0 < 0.05) return; const m = (u0 + u1) / 2, c = Math.cos(ry), s = Math.sin(ry), [x, z] = outOf(h, mx + c * m, mz - s * m); W.S.box({ x, z, r: h.r + ry, hx: (u1 - u0) / 2, hz: t / 2, y0: h.y - 1.5, y1: h.y + H }); };
  for (const q of hs) if (q.door) { solid(u, q.u - q.w / 2); u = q.u + q.w / 2; } solid(u, len / 2);
}
/** Corners of a round house, door in the middle of the first side. */
export const SIDES = 14;
export const corner = (R: number, i: number): [number, number] => { const a = ((i - 0.5) / SIDES) * TAU; return [Math.sin(a) * R, Math.cos(a) * R]; };
/** The four or fourteen walls of something one can walk into, its floor, and a step up to it. */
export function shellOf(W: Works, h: House, out: Rgb, o: { kind?: number; H?: number; legs?: boolean; inn?: Rgb } = {}) {
  const inn = o.inn ?? [0.5, 0.44, 0.35] as Rgb, H = o.H ?? h.h, D: Hole = { u: 0, w: 1.5, a: 0, b: 2.2, door: true }, win = (u: number, w = 1.1): Hole => ({ u, w, a: 0.95, b: 2.05 }), k = W.far.k; W.rooms.push(h);
  W.at(h.x, h.z, h.r, h.y, () => {
    if (h.round) for (let i = 0; i < SIDES; i++) { const a = corner(h.w, i), b = corner(h.w, i + 1); wallRun(W, h, a, b, H, out, inn, i === 0 ? [{ ...D, w: Math.min(1.5, h.w * 0.34) }] : [3, 5, 9, 11].includes(i) ? [win(0, h.w * 0.22)] : [], o.kind); }
    else { const { w, d } = h; wallRun(W, h, [-w, d], [w, d], H, out, inn, [D, win(-w * 0.58), win(w * 0.58)], o.kind); wallRun(W, h, [w, d], [w, -d], H, out, inn, h.w > 5.4 && h.up && W.P ? [] : [win(-d * 0.35)], o.kind); wallRun(W, h, [w, -d], [-w, -d], H, out, inn, [win(-w * 0.5), win(w * 0.5)], o.kind); wallRun(W, h, [-w, -d], [-w, d], H, out, inn, h.w > 5.4 && h.up ? [] : [win(d * 0.35)], o.kind); }
    k.mat(blend(W.P.wood, [0.24, 0.17, 0.1], 0.5), K.leaf, 7); if (h.round) { k.lathe([[h.w * 1.02, -0.3], [h.w * 1.02, 0], [0, 0]], SIDES); } else k.box(0, -0.22, 0, h.w * 2, 0.22, h.d * 2);
    const q = W.deep.k; for (let i = 0; i < Math.floor(h.d * 2 / 0.42); i++) { const v = -h.d + 0.21 + i * 0.42, hw = h.round ? Math.sqrt(Math.max(0, h.w * h.w * 0.95 - v * v)) : h.w; if (hw < 0.4) continue; q.mat(dull([0.25, 0.165, 0.09], 0.85 + 0.3 * ((i * 7) % 5) / 5), K.leaf, i).sheet([-hw + 0.1, 0.012, v + 0.2], [hw * 2 - 0.2, 0, 0], [0, 0, -0.4], 1); }
  });
  foot(W, h, o.legs); W.S.slab({ x: h.x, z: h.z, r: h.r, hx: h.w + 0.1, hz: h.d + 0.1, y: h.y }); W.S.lid({ x: h.x, z: h.z, r: h.r, hx: h.w, hz: h.d, y: h.y + H + (h.up ? 0 : 0.9) }); step(W, h);
}
/** From the ground before the door to the sill of it. */
function step(W: Works, h: House) { const g = h.front.y ?? W.ground(h.front.x, h.front.z), L = Math.hypot(h.front.x - h.x, h.front.z - h.z) - h.d + 0.25, rise = h.y - g, [x, z] = outOf(h, 0, h.d + L / 2 - 0.1); W.S.slab({ x, z, r: h.r, hx: 0.95, hz: L / 2 + 0.15, y: (h.y + g) / 2, sz: -rise / L }); W.at(h.x, h.z, h.r, h.y, () => { const n = Math.max(1, Math.ceil(rise / 0.2)); for (let i = 0; i < n; i++) W.far.k.mat(W.P.stone, K.leaf, i).box(0, -rise * ((i + 1) / n) - 0.35, h.d + 0.15 + (i + 0.5) * (L / n) * 0.8, 1.9, 0.36, (L / n) * 0.8 + 0.06, 0.03); }); }
/** Stones under it down to whatever the ground does, or legs. */
export function foot(W: Works, h: House, legs = false) {
  let lo = 1e9; const sp = [-1, 0, 1]; for (const u of sp) for (const v of sp) lo = Math.min(lo, W.ground(...outOf(h, u * h.w, v * h.d))); const k = W.far.k, b = lo - h.y - 0.5;
  W.at(h.x, h.z, h.r, h.y, () => {
    if (legs) { k.mat(W.P.dark, K.leaf, 1); for (const u of h.w > 4.5 ? [-1, -0.33, 0.33, 1] : [-1, 0, 1]) for (const v of [-1, 0, 1]) { const g = W.ground(...outOf(h, u * h.w * 0.92, v * h.d * 0.92)) - h.y; k.rod([u * h.w * 0.95, g - 0.8, v * h.d * 0.95], [u * h.w * 0.9, -0.2, v * h.d * 0.9], 0.13, 6, 0.11); } for (const v of [-1, 1]) k.bar([-h.w, b * 0.6, v * h.d * 0.92], [h.w, -0.3, v * h.d * 0.92], 0.09); return; }
    if (b > -0.25) return; k.mat(W.P.stone, K.leaf, 2); if (h.round) k.lathe([[h.w * 1.05, b], [h.w * 1.05, -0.02], [h.w, 0.02]], SIDES); else { k.box(0, b, 0, h.w * 2 + 0.24, -b, h.d * 2 + 0.24); for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const u = W.rng.range(-h.w, h.w) * 0.94; W.near.k.mat(dull(W.P.stone, W.rng.range(0.75, 1.25)), K.leaf, i).box(u, W.rng.range(Math.max(b, -1.4), -0.3), s * (h.d + 0.12), W.rng.range(0.4, 0.8), 0.24, 0.06, 0.02); } }
  });
}
/** What keeps feet out of a house that is not open, and holds them up on its roof. */
export function bodyOf(W: Works, h: House, H: number, rise: number) {
  if (h.round) { const R = h.w; for (const [a, b] of [[0.97, 0.42], [0.42, 0.97], [0.76, 0.76]] as const) W.S.box({ x: h.x, z: h.z, r: h.r, hx: R * a, hz: R * b, y0: h.use === 'house' ? h.y - 3 : h.y + H, y1: h.y + H + rise * 0.35, top: true }); W.S.box({ x: h.x, z: h.z, r: h.r, hx: R * 0.45, hz: R * 0.45, y0: h.y + H + rise * 0.3, y1: h.y + H + rise * 0.72, top: true }); return; }
  W.S.box({ x: h.x, z: h.z, r: h.r, hx: h.w + 0.1, hz: h.d + 0.1, y0: h.use === 'house' ? h.y - 3 : h.y + H, y1: h.y + H + rise * 0.3, top: true }); if (rise > 0.8) W.S.box({ x: h.x, z: h.z, r: h.r, hx: h.w, hz: h.d * 0.5, y0: h.y + H, y1: h.y + H + rise * 0.72, top: true });
}
/** A door that is shut, or stands open against the wall. */
export function door(W: Works, h: House, col: Rgb, o: { w?: number; h?: number; open?: boolean; z?: number } = {}) { const k = W.near.k, w = o.w ?? 1.05, H = o.h ?? 2.05, z = o.z ?? h.d; if (o.open) { k.at(-0.75, 0, z + 0.16, () => { k.mat(col, K.leaf, h.n).box(-w * 0.68, 0.04, 0.05, w * 1.36, H + 0.06, 0.08, 0.02); k.mat(dull(col, 0.6), K.leaf); for (const y of [0.35, 1.05, 1.7]) k.box(-w * 0.68, y, 0.1, w * 1.3, 0.09, 0.04); }, -0.35); return; } W.far.k.mat(W.P.dark, K.leaf).box(0, 0, z + 0.02, w + 0.26, H + 0.14, 0.1); W.far.k.mat(col, K.leaf, h.n).box(0, 0.03, z + 0.06, w, H, 0.08); k.mat(dull(col, 0.55), K.leaf); for (let i = -2; i <= 2; i++) k.box(i * w * 0.2, 0.05, z + 0.105, 0.02, H - 0.05, 0.015); k.mat([0.25, 0.2, 0.1], K.metal).ball(w * 0.34, 1, z + 0.15, 0.045, 6); }
/** A stone or clay pipe out through the roof, and the fire it belongs to. */
export function chimney(W: Works, x: number, y: number, z: number, h: number, col: Rgb, k = 1, r = 0.34) { const f = W.far.k; f.mat(col, K.leaf, 6).box(x, y, z, r * 2, h, r * 2, 0.05); f.mat(dull(col, 0.7), K.leaf).box(x, y + h - 0.02, z, r * 2.35, 0.16, r * 2.35, 0.03); const [a, b, c] = f.place(x, y + h + 0.25, z); W.smoke.push({ x: a, y: b, z: c, k }); }

// ---- Roofs. All start at the top of the walls, at 0.

/** Courses of thatch, shingle or tile over whatever shape `f` gives: u along, v from the ridge down. */
export function courses(W: Works, f: (u: number, v: number) => P3, rows: number, cols: number, col: Rgb, lift = 0.07, kind: number = K.leaf) { const k = W.far.k; for (let j = 0; j < rows; j++) { k.mat(dull(col, 0.88 + 0.24 * ((j * 7) % 5) / 5), kind, j); const at = k.nv; let flip = false; for (let i = 0; i <= cols; i++) for (const q of [0, 1]) { const u = i / cols, v = Math.max(0, (j + (q || -0.4)) / rows), p = f(u, v), a = f(Math.min(1, u + 0.01), v), b = f(Math.max(0, u - 0.01), v), c = f(u, Math.min(1, v + 0.01)), d = f(u, Math.max(0, v - 0.01)), x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]] as const, y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]] as const; let nx = y[1] * x[2] - y[2] * x[1], ny = y[2] * x[0] - y[0] * x[2], nz = y[0] * x[1] - y[1] * x[0]; const l = Math.hypot(nx, ny, nz) || 1, s = ny < 0 ? -1 / l : 1 / l; flip = ny > 0; nx *= s; ny *= s; nz *= s; k.vert(p[0] + nx * lift * q, p[1] + ny * lift * q, p[2] + nz * lift * q, nx, ny, nz, u * 8, v * 4); } for (let i = 0; i < cols; i++) { const a = at + i * 2; if (flip) { k.face(a, a + 3, a + 1); k.face(a, a + 2, a + 3); } else { k.face(a, a + 1, a + 3); k.face(a, a + 3, a + 2); } } } }
/** A gable roof with its ridge along x. `bow` lifts the ends of the ridge, `over` is how far it hangs out. */
export function gable(W: Works, w: number, d: number, rise: number, col: Rgb, o: { over?: number; end?: number; bow?: number; rows?: number; wall?: Rgb; hip?: number; kind?: number; sag?: number } = {}) {
  const ov = o.over ?? 0.5, e = o.end ?? 0.45, hip = o.hip ?? 0, slope = rise / d, k = W.far.k;
  for (const s of [-1, 1]) courses(W, (u, v) => { const q = u * 2 - 1, reach = lerp(w + e - hip * (1 - v), w + e, v), b = (o.bow ?? 0) * Math.abs(q) ** 2.4; return [q * reach * s, rise - v * (rise + ov * slope) + b * (1 - v * 0.55) - (o.sag ?? 0.1) * Math.sin(v * Math.PI), s * v * (d + ov)]; }, o.rows ?? 6, o.bow ? 12 : 4, col, 0.09, o.kind);
  if (hip) for (const s of [-1, 1]) courses(W, (u, v) => { const q = (u * 2 - 1) * v; return [s * (w + e - hip * (1 - v)), rise - v * (rise + ov * slope), q * (d + ov) * -s]; }, o.rows ?? 6, 4, dull(col, 0.94), 0.09, o.kind);
  else if (o.wall) for (const s of [-1, 1]) { k.mat(o.wall, K.leaf, 2); if (s > 0) k.tri([w - 0.02, 0, d], [w - 0.02, 0, -d], [w - 0.02, rise - 0.05, 0]); else k.tri([-w + 0.02, 0, -d], [-w + 0.02, 0, d], [-w + 0.02, rise - 0.05, 0]); }
  const r: P3[] = Array.from({ length: 9 }, (_, i) => { const q = i / 4 - 1; return [q * (w + e - hip), rise + (o.bow ?? 0) * Math.abs(q) ** 2.4 + 0.05, 0]; }); k.mat(dull(col, 0.7), K.leaf, 3); for (let i = 1; i < r.length; i++) k.rod(r[i - 1]!, r[i]!, 0.11, 5);
}
/** Anything round: `prof` of radius and height from the eaves up, with courses on it. */
export function crown(W: Works, prof: readonly (readonly [number, number])[], col: Rgb, n = 16, wob = 0) { const at = (v: number): [number, number] => { const q = (1 - v) * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(q)), t = q - i; return [lerp(prof[i]![0], prof[i + 1]![0], t), lerp(prof[i]![1], prof[i + 1]![1], t)]; }; courses(W, (u, v) => { const a = u * TAU, [r, y] = at(v), q = r * (1 + wob * Math.sin(a * 3 + r)); return [Math.sin(a) * q, y, Math.cos(a) * q]; }, Math.max(5, prof.length * 2), n, col, 0.08); }

/** A skin over a grid, its outside being whichever side is away from `c`. `paint` may colour each strip along u. */
export function skin(k: Kit, nu: number, nv: number, f: (u: number, v: number) => P3, c: (u: number, v: number) => P3, paint: (i: number, j: number) => Rgb, kind: number = K.leaf) {
  const e = 2e-3; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { k.mat(paint(i, j), kind, i + j); const at = k.nv; let out = true; for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { const u = (i + p) / nu, v = (j + q) / nv, P = f(u, v), a = f(u + e, v), b = f(u - e, v), g = f(u, Math.min(1, v + e)), h = f(u, Math.max(0, v - e)), x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]] as const, y = [g[0] - h[0], g[1] - h[1], g[2] - h[2]] as const, m = c(u, v); let nx = x[1] * y[2] - x[2] * y[1], ny = x[2] * y[0] - x[0] * y[2], nz = x[0] * y[1] - x[1] * y[0]; if (nx * (P[0] - m[0]) + ny * (P[1] - m[1]) + nz * (P[2] - m[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; if (!p && !q) out = false; } k.vert(...P, nx, ny, nz, u * 9, v * 9); } if (out) { k.face(at, at + 1, at + 2); k.face(at, at + 2, at + 3); } else { k.face(at, at + 2, at + 1); k.face(at, at + 3, at + 2); } }
}

// ---- Trees and water

/** Leaves on a lump: a dark heart and cards thick on it. */
export function leaves(k: Kit, rng: Rng, x: number, y: number, z: number, r: number, col: readonly Rgb[], n: number, size: number, flat = 0.75) {
  k.mat(dull(col[1]!, 0.5), K.leaf).ball(x, y, z, r * 0.78, 9, r * 0.78 * flat);
  for (let i = 0; i < n; i++) { const u = rng.range(-0.7, 1), a = rng.range(0, TAU), q = Math.sqrt(Math.max(0, 1 - u * u)), e = r * rng.range(0.7, 1.04), nx = Math.cos(a) * q, nz = Math.sin(a) * q, px = x + nx * e, py = y + u * e * flat, pz = z + nz * e, b = rng.range(0, TAU), s = size * rng.range(0.7, 1.35), c = Math.cos(b) * s, d = Math.sin(b) * s, t = rng.range(-0.5, 0.5) * s; k.mat(dull(rng.pick(col), 0.62 + 0.55 * Math.max(0, u)), K.leaf, i); const v0 = k.nv, A: P3 = [px - c, py - t, pz - d], B: P3 = [px + d * 0.75, py - s * 0.45, pz - c * 0.75], C: P3 = [px + c, py + t, pz + d], E: P3 = [px - d * 0.75, py + s * 0.55, pz + c * 0.75], ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], vx = E[0] - B[0], vy = E[1] - B[1], vz = E[2] - B[2]; if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * (u + 0.3) + (ux * vy - uy * vx) * nz > 0) k.quad(A, B, C, E); else k.quad(E, C, B, A); for (let j = v0; j < k.nv; j++) { k.nor[j * 4] = nx * 90; k.nor[j * 4 + 1] = (u * 0.8 + 0.4) * 90; k.nor[j * 4 + 2] = nz * 90; } }
}
export function tree(W: Works, x: number, z: number, s: number, fruit: boolean) {
  const k = W.far.k, r = W.rng, y = W.ground(x, z), h = (fruit ? 3.6 : 6.4) * s, lx = r.range(-0.4, 0.4), lz = r.range(-0.4, 0.4), P = W.P; k.mat(blend(P.wood, [0.16, 0.11, 0.07], 0.5), K.leaf, 2); k.rod([x, y - 0.4, z], [x + lx, y + h * 0.5, z + lz], 0.2 * s, 7, 0.12 * s); const n = fruit ? 3 : 5;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r.range(-0.4, 0.4), q = (i ? 0.34 : 0.1) * h * (fruit ? 0.8 : 0.62), bx = x + lx + Math.cos(a) * q, bz = z + lz + Math.sin(a) * q, by = y + h * (0.62 + 0.3 * (i % 2 ? 0.4 : 0.75)); k.mat(P.wood, K.leaf, 2).rod([x + lx * 0.9, y + h * 0.45, z + lz * 0.9], [bx, by, bz], 0.08 * s, 5, 0.04); leaves(k, r, bx, by, bz, h * (fruit ? 0.25 : 0.24), P.leaf, fruit ? 34 : 44, h * 0.065); if (fruit) for (let j = 0; j < 5; j++) { const b = r.range(0, TAU), v = r.range(-0.7, 0.2), e = h * 0.25; W.near.k.mat(P.fruit, K.leaf, j).ball(bx + Math.cos(b) * e * 0.95, by + v * e * 0.8, bz + Math.sin(b) * e * 0.95, 0.1, 6); } }
  W.S.box({ x, z, r: 0, hx: 0.2 * s, hz: 0.2 * s, y0: y - 1, y1: y + h * 0.55 }); W.plots.push({ x, z, r: 1.6 });
}
/** Three turns of ripple on something dark, running along x of the uv. Still water has speed 0. */
export function waterMat(lit: LitUniforms, time: THREE.IUniform, tint: Rgb): THREE.MeshStandardMaterial {
  const m = patchLit(new THREE.MeshStandardMaterial({ color: new THREE.Color(...tint), roughness: 0.07, metalness: 0, transparent: true, opacity: 0.86, depthWrite: true }), lit, { key: 'village-water', uniforms: { uT: time }, vertPars: 'attribute vec3 aFlow; varying vec3 vFlow;', vertBegin: 'vFlow = aFlow;', fragPars: 'uniform float uT; varying vec3 vFlow;',
    color: /* glsl */ `{ vec2 q = vFlow.xy; float s = vFlow.z; float foam = smoothstep(0.72, 0.98, sin(q.x * 1.7 - uT * (1.5 + s * 3.0) + sin(q.y * 2.3) * 1.4) * 0.5 + 0.5 * sin(q.y * 3.7 + q.x * 0.6 + uT * 0.7)) * clamp(s * 0.9, 0.0, 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.56, 0.56), foam); diffuseColor.a = mix(0.84, 0.95, foam); }`,
    normal: /* glsl */ `{ vec2 q = vFlow.xy; float s = 0.4 + vFlow.z, t = uT; vec2 g = vec2(cos(q.x * 2.1 - t * 1.9 * s + sin(q.y * 1.3) * 1.1) + 0.6 * cos(q.x * 5.3 - t * 3.1 * s + q.y * 2.2), cos(q.y * 2.7 + t * 0.9 + sin(q.x * 1.1) * 1.3) + 0.6 * cos(q.y * 6.1 - t * 1.3 + q.x * 1.9)) * 0.05; normal = normalize(normal + vec3(g.x, 0.0, g.y)); }` });
  return m;
}
/** A strip of water through points, flowing from the first to the last. */
export function waterStrip(pts: readonly { x: number; z: number; y: number }[], half: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], flow: number[] = [], idx: number[] = [], M = 6, fine: { x: number; z: number; y: number }[] = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) { const a = pts[i]!, b = pts[i + 1]!, t = j / 4; fine.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t) }); } fine.push(pts[pts.length - 1]!); let s = 0;
  fine.forEach((p, i) => { const a = fine[Math.max(0, i - 1)]!, b = fine[Math.min(fine.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, sx = (b.z - a.z) / l, sz = -(b.x - a.x) / l, fall = clamp(((a.y - b.y) / l) * 14, 0, 1); if (i) s += Math.hypot(p.x - fine[i - 1]!.x, p.z - fine[i - 1]!.z); for (let j = 0; j <= M; j++) { const t = (j / M) * 2 - 1; pos.push(p.x + sx * t * half, p.y, p.z + sz * t * half); nor.push(0, 1, 0); flow.push(s, t * half, fall); } if (i) for (let j = 0; j < M; j++) { const q = (i - 1) * (M + 1) + j, e = q + M + 1; idx.push(q, q + 1, e + 1, q, e + 1, e); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
export { cloth, blend, dull, K, Kit, type P3 };
