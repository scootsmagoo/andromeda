import { Rng, hash32 } from '../core/rng';
import type { PeopleId } from './peoples';
import { inTo, outOf } from './solids';
import type { PlanetType } from './types';

/** How a village is laid out: pure, patch metres, from the seed and the ground. What it looks like is render/steads/village*.ts; who lives in it is game/steads/village/. */

/** Ten ways of living somewhere. */
export const WAYS = ['stilts', 'terraces', 'turf', 'treetop', 'ring', 'street', 'mill', 'canal', 'bones', 'shells'] as const;
export type Way = (typeof WAYS)[number];
/** What anybody would say of it from the last hill. */
export const WAY_NOTE: Record<Way, string> = {
  stilts: 'Houses on legs over a stream, and nets on long arms', terraces: 'A hill built by hand, house over house', turf: 'Round houses with grass on, and smoke coming out of the grass', treetop: 'Houses up in the trees, and bridges between them',
  ring: 'One round wall, with everybody inside it', street: 'One long street, and a clock at the end of it', mill: 'A windmill, and an orchard all round', canal: 'Tall houses along a canal, and barges', bones: 'Houses between the ribs of something very large', shells: 'Houses in shells taller than trees',
};
type G = (x: number, z: number) => number;
export interface Node { x: number; z: number; y?: number }
export type Use = 'inn' | 'home' | 'work' | 'house';
/** A house looks along its own +z. `w` and `d` are half sizes; `y` is its floor; `front` the spot before its door. */
export interface House { x: number; z: number; r: number; w: number; d: number; h: number; y: number; round: boolean; use: Use; /** Storeys over the first. */ up: number; front: Node; n: number }
export interface Spot { x: number; z: number; y?: number; r: number }
export interface Tier { R: number; y: number }
export interface Plat { x: number; z: number; y: number; R: number; /** Trunk. */ t: number; tall: number }
export interface Span { a: Node; b: Node; half: number; kind: 'rope' | 'board' | 'hump' | 'stair' }
export interface Layout {
  way: Way; houses: House[]; nodes: Node[]; to: number[][]; /** Where everybody ends up. */ mid: Required<Node>; midR: number;
  spots: Record<string, Spot[]>; fields: { x: number; z: number; r: number; w: number; d: number }[]; pen: { x: number; z: number; R: number }; trees: { x: number; z: number; s: number; fruit: boolean }[]; lamps: Node[];
  paths: { way: [number, number][]; half: number }[]; water: { pts: { x: number; z: number; y: number }[]; half: number; walled: boolean }[]; pond: { x: number; z: number; R: number; y: number } | null;
  tiers: Tier[]; hill: { x: number; z: number; y0: number }; plats: Plat[]; spans: Span[]; /** The thing that is seen first. */ mark: Spot; /** Places a child would hide. */ hides: Spot[];
  /** Hard lumps nobody can stand in, for finding room. */ lumps: { x: number; z: number; R: number }[];
}

/** Every world has them in an order of its own, so that no two villages side by side are alike. What people build, and what the ground gives them to build it with, pulls some of them forward. */
export function wayOf(world: number, nth: number, type: PlanetType, people: PeopleId | null, seed: number): Way {
  const r = new Rng(hash32(world, 0x0a1e)), k: Record<Way, number> = { stilts: 1, terraces: 1, turf: 1, treetop: 1, ring: 1, street: 1, mill: 1, canal: 1, bones: 1, shells: 1 };
  if (type === 'ocean') { k.stilts = 2; k.shells = 2; k.canal = 1.5; k.treetop = 0.7; } else if (type === 'exotic') { k.bones = 2; k.shells = 1.7; k.treetop = 1.7; k.street = 0.6; } else { k.mill = 1.8; k.street = 1.5; k.turf = 1.5; k.shells = 0.4; k.bones = 0.6; }
  const order = WAYS.map((w) => ({ w, o: -Math.log(Math.max(1e-6, r.next())) / k[w] })).sort((a, b) => a.o - b.o).map((q) => q.w), own = people && FAVOURITE[people];
  return own && hash32(seed, 0x0a1f) % 100 < 38 ? own : order[nth % order.length]!;
}
const FAVOURITE: Record<PeopleId, Way> = { veshi: 'stilts', korrum: 'terraces', ithiri: 'treetop', tessar: 'ring', nuumi: 'turf', thessil: 'treetop', kyth: 'ring', unowned: 'street' };

class Draft {
  readonly L: Layout; readonly slots: { x: number; z: number; r: number; w: number; d: number }[] = [];
  constructor(way: Way, readonly g: G, readonly rng: Rng) {
    this.L = { way, houses: [], nodes: [], to: [], mid: { x: 0, z: 0, y: 0 }, midR: 9, spots: {}, fields: [], pen: { x: 0, z: 0, R: 9 }, trees: [], lamps: [], paths: [], water: [], pond: null, tiers: [], hill: { x: 0, z: 0, y0: 0 }, plats: [], spans: [], mark: { x: 0, z: 0, r: 0 }, hides: [], lumps: [] };
  }
  node(x: number, z: number, y?: number) { this.L.nodes.push(y === undefined ? { x, z } : { x, z, y }); this.L.to.push([]); return this.L.nodes.length - 1; }
  link(...l: number[]) { for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!; if (a === b || this.L.to[a]!.includes(b)) continue; this.L.to[a]!.push(b); this.L.to[b]!.push(a); } }
  top(x: number, z: number, r: number, w: number, d: number) { let hi = -1e9; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) hi = Math.max(hi, this.g(...outOf({ x, z, r }, u * w, v * d))); return hi; }
  /** A house, and a spot before its door joined to lane `n`. */
  house(x: number, z: number, r: number, o: Partial<House> & { at?: number; step?: number } = {}) {
    const { at, step, ...q } = o, w = o.w ?? this.rng.range(3.2, 3.9), d = o.d ?? this.rng.range(2.9, 3.4), y = o.y ?? this.top(x, z, r, w, d) + 0.16, [fx, fz] = outOf({ x, z, r }, 0, d + (step ?? 1.7)), front: Node = o.y === undefined ? { x: fx, z: fz } : { x: fx, z: fz, y };
    const h: House = { x, z, r, w, d, h: 2.9, y, round: false, use: 'house', up: 0, n: this.L.houses.length, ...q, front }; this.L.houses.push(h); const f = this.node(front.x, front.z, front.y); if (at !== undefined) this.link(at, f); else this.join(f); return h;
  }
  join(f: number) { const N = this.L.nodes, a = N[f]!; let b = -1, d = 1e9; for (let i = 0; i < N.length; i++) { if (i === f || (this.L.to[i]!.length === 0 && i !== 0)) continue; const q = N[i]!, e = Math.hypot(q.x - a.x, q.z - a.z) + Math.abs((q.y ?? this.g(q.x, q.z)) - (a.y ?? this.g(a.x, a.z))) * 4; if (e < d) { d = e; b = i; } } if (b >= 0) this.link(b, f); }
  spot(name: string, x: number, z: number, r = 0, y?: number) { (this.L.spots[name] ??= []).push(y === undefined ? { x, z, r } : { x, z, r, y }); }
  lump(x: number, z: number, R: number) { this.L.lumps.push({ x, z, R }); }
  free(x: number, z: number, R: number): boolean {
    const L = this.L; if (Math.hypot(x, z) > 112) return false;
    for (const h of L.houses) { const [u, v] = inTo(h, x, z); if (Math.abs(u) < h.w + R + 0.6 && v > -h.d - R - 0.6 && v < h.d + R + 2) return false; }
    for (const q of L.lumps) if (Math.hypot(q.x - x, q.z - z) < q.R + R) return false; for (const q of L.plats) if (Math.hypot(q.x - x, q.z - z) < q.t + R + 1) return false;
    for (const t of L.tiers.slice(0, 1)) if (Math.hypot(L.hill.x - x, L.hill.z - z) < t.R + R + 1) return false;
    for (const w of L.water) for (const p of w.pts) if (Math.hypot(p.x - x, p.z - z) < w.half + R + 3) return false; if (L.pond && Math.hypot(L.pond.x - x, L.pond.z - z) < L.pond.R + R + 1.5) return false;
    for (const f of L.fields) { const [u, v] = inTo(f, x, z); if (Math.abs(u) < f.w + R + 0.8 && Math.abs(v) < f.d + R + 0.8) return false; }
    if (Math.hypot(L.pen.x - x, L.pen.z - z) < L.pen.R + R + 0.8 && (L.pen.x || L.pen.z)) return false; for (const l of Object.values(L.spots)) for (const s of l) if (Math.hypot(s.x - x, s.z - z) < R + 1.7) return false; for (const t of L.trees) if (Math.hypot(t.x - x, t.z - z) < R + 1.2) return false;
    return true;
  }
  /** Whether a lane goes over it. */
  trod(x: number, z: number, R: number) { const N = this.L.nodes; return this.L.to.some((l, i) => l.some((j) => j > i && near(N[i]!, N[j]!, x, z) < R)); }
  /** Somewhere within `a` to `b` of a spot with `R` to spare, looking at it. */
  find(a: number, b: number, R: number, o: Node = this.L.mid, lanes = 1): Spot | null { for (let i = 0; i < 60; i++) { const t = this.rng.range(0, 6.2832), q = a + (b - a) * (i / 60) + this.rng.range(0, 2), x = o.x + Math.sin(t) * q, z = o.z + Math.cos(t) * q; if (this.free(x, z, R) && !this.trod(x, z, R + lanes)) return { x, z, r: t + Math.PI }; } return null; }
  /** Gardens, a pen, trees, and the spots where things get done, wherever there is room for them once the houses stand. */
  fill(o: { fields?: number; trees?: number; fruit?: number } = {}) {
    const { L, rng } = this, M = L.mid;
    for (const [name, R] of [['stall', 1.9], ['forge', 2.4], ['oven', 1.6], ['well', 1.5], ['loom', 1.5], ['bench', 1.1], ['bench', 1.1], ['table', 1.8], ['saw', 1.8], ['band', 1.8]] as const) { if (L.spots[name] && name !== 'bench') continue; const s = this.find(L.midR * 0.72, L.midR + 30, R); if (s) this.spot(name, s.x, s.z, s.r, s.y); }
    if (!L.pen.x && !L.pen.z) { const s = this.find(36, 88, L.pen.R); if (s) { L.pen = { x: s.x, z: s.z, R: L.pen.R }; this.join(this.node(M.x + (s.x - M.x) * (1 - (L.pen.R + 2) / Math.hypot(s.x - M.x, s.z - M.z)), M.z + (s.z - M.z) * (1 - (L.pen.R + 2) / Math.hypot(s.x - M.x, s.z - M.z)))); } }
    for (let i = L.fields.length; i < (o.fields ?? 3); i++) { const w = rng.range(7, 11), d = rng.range(5, 8), s = this.find(38, 92, Math.hypot(w, d) * 0.86); if (s) L.fields.push({ x: s.x, z: s.z, r: s.r, w, d }); }
    for (const f of L.fields) for (let i = 0; i < 3; i++) { const [x, z] = outOf(f, (i - 1) * f.w * 0.6, f.d + 0.9); this.spot('field', x, z, f.r + Math.PI); }
    for (let i = 0; i < (o.trees ?? 16); i++) { const s = this.find(14, 100, 1.6, M, 0.6); if (s) L.trees.push({ x: s.x, z: s.z, s: rng.range(0.85, 1.35), fruit: i < (o.fruit ?? 5) }); }
    for (let i = 0; i < 9; i++) { const s = this.find(10, 52, 0.7); if (s) this.spot('odd', s.x, s.z, s.r); } for (let i = 0; i < 7; i++) { const s = this.find(16, 62, 0.8, M, 0.4); if (s) L.hides.push(s); }
    // Lamps stand at every other bend, beside the way and not in it.
    for (let i = 0; i < L.nodes.length && L.lamps.length < 16; i++) { const n = L.nodes[i]!; if (L.to[i]!.length < 2) continue; for (const a of [0.8, 2.4, 4, 5.5]) { const x = n.x + Math.sin(a) * 2.3, z = n.z + Math.cos(a) * 2.3; if ((n.y !== undefined || this.free(x, z, 0.3)) && !this.trod(x, z, 1.2) && L.lamps.every((l) => Math.hypot(l.x - x, l.z - z) > 11)) { if (n.y === undefined) L.lamps.push({ x, z }); break; } } }
  }
}
const near = (a: Node, b: Node, x: number, z: number) => { const ux = b.x - a.x, uz = b.z - a.z, l = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / l)); return Math.hypot(a.x + ux * t - x, a.z + uz * t - z); };
const line = (D: Draft, pts: readonly (readonly [number, number, number?])[]) => { const l = pts.map(([x, z, y]) => D.node(x, z, y)); D.link(...l); return l; };
const USES: Use[] = ['inn', 'work', 'home'];

const MAKE: Record<Way, (D: Draft) => void> = {
  street(D) {
    const { L, rng } = D, zs = [-64, -49, -34, -19, 0, 19, 34, 49, 64], way = line(D, zs.map((z) => [Math.sin(z * 0.05) * 2.2, z] as const)); L.midR = 11; L.mark = { x: Math.sin(-4.1) * 2, z: -84, r: 0 }; D.lump(L.mark.x, L.mark.z, 5); D.link(way[0]!, D.node(L.mark.x, -76));
    L.paths.push({ way: zs.map((z) => [Math.sin(z * 0.05) * 2.2, z] as [number, number]).concat([[0, 80]]), half: 2.6 });
    for (const s of [-1, 1]) zs.forEach((z, i) => { if (z === 0) { D.house(s * 21, 0, -s * Math.PI / 2, { use: s < 0 ? 'inn' : 'work', w: s < 0 ? 6.8 : 5, d: s < 0 ? 4.9 : 4.2, h: 3.2, at: way[i], up: s < 0 ? 1 : 0 }); return; } const back = Math.abs(z) < 20 ? 16 : 11.6 + rng.range(0, 1.6); D.house(Math.sin(z * 0.05) * 2.2 + s * (back + 0.5), z + rng.range(-0.8, 0.8), -s * Math.PI / 2 + rng.range(-0.05, 0.05), { w: rng.range(5.2, 6.4), d: rng.range(3.2, 3.7), at: way[i], use: i === 5 && s > 0 ? 'home' : 'house', up: rng.chance(0.3) ? 1 : 0 }); });
    for (const s of [-1, 1]) for (const z of [-34, 34]) L.fields.push({ x: s * 31, z, r: s * Math.PI / 2, w: 9, d: 7 }); D.fill({ fields: 4, trees: 14 });
  },
  ring(D) {
    const { L } = D, N = 20, R = 40; L.midR = 12; const c = D.node(0, 0), ring: number[] = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832; ring.push(D.node(Math.sin(a) * 25, Math.cos(a) * 25)); } D.link(...ring, ring[0]!); for (let i = 0; i < 4; i++) { const m = D.node(Math.sin(i * 1.5708) * 13, Math.cos(i * 1.5708) * 13); D.link(c, m, ring[i * 5]!); }
    const gate = D.node(0, R + 10), inner = D.node(0, R - 4); D.link(ring[0]!, inner, gate); L.mark = { x: 0, z: R + 2, r: 0 };
    for (let i = 1; i < N; i++) { const a = (i / N) * 6.2832, use = i === 5 ? 'inn' : i === 10 ? 'work' : i === 15 ? 'home' : 'house'; D.house(Math.sin(a) * (R - 2.5), Math.cos(a) * (R - 2.5), a + Math.PI, { w: 5.55, d: use === 'inn' ? 4.4 : 3.9, h: 3, up: 1, use, at: ring[i], step: 2.2 }); }
    for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832; if (i) D.lump(Math.sin(a) * (R + 5), Math.cos(a) * (R + 5), 3); }
    L.paths.push({ way: [[0, 92], [1.5, 70], [0, R + 8], [0, 26]], half: 2 }, { way: Array.from({ length: 21 }, (_, i): [number, number] => [Math.sin((i / 20) * 6.2832) * 25, Math.cos((i / 20) * 6.2832) * 25]), half: 1.8 }); D.fill({ fields: 4, trees: 13 });
  },
  mill(D) {
    const { L, rng } = D, way = line(D, [[6, 62], [-5, 40], [3, 20], [0, 0], [-12, -18], [-6, -38], [10, -56]]), east = line(D, [[18, -3], [36, 4], [52, -2]]), west = line(D, [[-20, 4], [-38, 0]]); D.link(way[3]!, east[0]!); D.link(way[3]!, west[0]!); L.midR = 10; L.mark = { x: 25, z: -36, r: -0.5 }; D.lump(25, -36, 7.5); const m = D.node(19, -25); D.link(m, way[4]!); D.link(m, east[0]!);
    L.paths.push({ way: [[10, 84], [6, 62], [-5, 40], [3, 20], [0, 0], [-12, -18], [-6, -38], [10, -56]], half: 1.9 }, { way: [[0, 0], [18, -3], [36, 4], [52, -2]], half: 1.4 }, { way: [[0, 0], [-20, 4], [-38, 0]], half: 1.3 }, { way: [[-12, -18], [19, -25], [18, -3]], half: 1 });
    D.house(-16, 17, 2.3, { use: 'inn', w: 6.2, d: 4.7, h: 3.1, up: 1 }); D.house(16, 11, -2.3, { use: 'home', w: 4.6, d: 3.9 }); D.house(33, 15, Math.PI, { use: 'work', w: 5, d: 4.2, h: 3.2 });
    for (const [x, z, r] of [[-15, 44, 1.5], [6, 45, -1.9], [13, 34, -1.6], [-24, -24, 1], [-17, -42, 1.3], [5, -47, -1.4], [-4, -65, 0.5], [48, 10, 3.3], [47, -14, 0.1], [-33, 13, 2.7], [-44, -9, 1]] as const) D.house(x, z, r + rng.range(-0.15, 0.15));
    L.pond = { x: -16, z: -1.5, R: 0, y: 0 }; L.pond = null; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = -74 + i * 7.2 + (j % 2) * 2, z = 24 + j * 8; if (D.free(x, z, 1.6) && !D.trod(x, z, 2)) L.trees.push({ x, z, s: rng.range(0.85, 1.05), fruit: true }); } for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 42 + i * 7, z = 32 + j * 8; if (D.free(x, z, 1.6)) L.trees.push({ x, z, s: rng.range(0.85, 1.05), fruit: true }); }
    D.fill({ fields: 3, trees: 8 });
  },
  turf(D) {
    const { L, rng } = D, N = 9, ring: number[] = [], c = D.node(0, 0); L.midR = 10; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832; ring.push(D.node(Math.sin(a) * 15, Math.cos(a) * 15)); D.link(c, ring[i]!); } D.link(...ring, ring[0]!); L.mark = { x: -6, z: -70, r: 0 }; D.lump(-6, -70, 5.5);
    L.paths.push({ way: Array.from({ length: 19 }, (_, i): [number, number] => [Math.sin(i * 0.349) * 15, Math.cos(i * 0.349) * 15]), half: 1.5 });
    for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832 + 0.35, big = i % 3 === 0, use = big ? USES[i / 3]! : 'house', q = big ? 26 : rng.range(23.5, 27), R = use === 'inn' ? 6.4 : use === 'work' ? 5.2 : use === 'home' ? 5 : rng.range(3.4, 4.2); D.house(Math.sin(a) * q, Math.cos(a) * q, a + Math.PI + rng.range(-0.15, 0.15), { round: true, w: R, d: R, h: 2.1, use }); }
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.5 + rng.range(-0.1, 0.1), q = rng.range(46, 54), p = D.node(Math.sin(a) * (q - 9), Math.cos(a) * (q - 9)); D.join(p); L.paths.push({ way: [[Math.sin(a) * 15, Math.cos(a) * 15], [Math.sin(a + 0.1) * 29, Math.cos(a + 0.1) * 29], [Math.sin(a) * (q - 5), Math.cos(a) * (q - 5)]], half: 0.8 }); const R = rng.range(3.3, 4.3); if (D.free(Math.sin(a) * q, Math.cos(a) * q, R)) D.house(Math.sin(a) * q, Math.cos(a) * q, a + Math.PI + rng.range(-0.4, 0.4), { round: true, w: R, d: R, h: 2, at: p }); }
    D.fill({ fields: 3, trees: 10 });
  },
  terraces(D) {
    const { L } = D, hx = 0, hz = -22, Rs = [56, 43, 30, 17]; let y0 = -1e9; for (let i = 0; i < 24; i++) for (const q of [20, 56]) y0 = Math.max(y0, D.g(hx + Math.sin(i * 0.2618) * q, hz + Math.cos(i * 0.2618) * q)); y0 = Math.max(y0 - 1.2, D.g(0, 36));
    L.hill = { x: hx, z: hz, y0 }; L.tiers = Rs.map((R, i) => ({ R, y: y0 + 3 * (i + 1) })); L.mid = { x: 0, z: 48, y: D.g(0, 48) }; L.midR = 11; L.mark = { x: hx, z: hz, r: 0, y: y0 + 12 };
    const base = D.node(0, 48), out = D.node(0, 74); D.link(base, out); L.paths.push({ way: [[0, 90], [1, 70], [0, 42]], half: 2.2 });
    // A stair in front from each step to the next, every one a little to the side of the last, and the way round on each.
    let from = base; L.tiers.forEach((t, i) => {
      const a = [0, 0.32, -0.2, 0.3][i]!, dir = (q: number): [number, number] => [hx + Math.sin(a) * q, hz + Math.cos(a) * q], run = 6.4, lo = i ? L.tiers[i - 1]!.y : D.g(...dir(t.R + run)), rise = t.y - lo, r2 = Math.max(run, rise * 1.9), foot: Node = { x: dir(t.R + r2)[0], z: dir(t.R + r2)[1], y: lo }, head: Node = { x: dir(t.R - 0.6)[0], z: dir(t.R - 0.6)[1], y: t.y }; L.spans.push({ a: foot, b: head, half: 1.7, kind: 'stair' });
      const f = D.node(foot.x, foot.z, i ? foot.y : undefined), h = D.node(head.x, head.z, head.y), mid = (t.R + (L.tiers[i + 1]?.R ?? 0)) / 2 + 3.4; if (i) D.join(f); else D.link(base, f); D.link(f, h); if (i < 3) { const n = Math.round(t.R / 4.6), ring: number[] = []; for (let j = 0; j < n; j++) { const b = a + (j / n) * 6.2832; ring.push(D.node(hx + Math.sin(b) * mid, hz + Math.cos(b) * mid, t.y)); } D.link(...ring, ring[0]!); D.link(h, ring[0]!); for (let j = 0; j < n; j++) { const b = a + ((j + 0.5) / n) * 6.2832, c = Math.cos(b); void c; const k = (b - a + 9.4248) % 6.2832 - Math.PI, next = [0.32, -0.2, 0.3][i]! - a; if (Math.abs(k - next) < 9 / t.R || Math.abs(k) < 4.2 / t.R) continue; const use: Use = i === 0 && j === Math.round(n * 0.14) ? 'inn' : i === 0 && j === Math.round(n * 0.86) ? 'work' : i === 1 && j === Math.round(n * 0.2) ? 'home' : 'house'; if (use === 'house' && ((j + i) % 3 === 2 || L.houses.length > 19)) { if (j % 2) D.spot('garden', hx + Math.sin(b) * (L.tiers[i + 1]!.R + 3), hz + Math.cos(b) * (L.tiers[i + 1]!.R + 3), b, t.y); continue; } const wide = use === 'inn' ? 5.4 : use === 'house' ? 3.1 : 4; D.house(hx + Math.sin(b) * (L.tiers[i + 1]!.R + 3.9), hz + Math.cos(b) * (L.tiers[i + 1]!.R + 3.9), b, { w: wide, d: use === 'house' ? 2.7 : 3.1, h: 2.8, y: t.y + 0.14, use, step: 1.4, up: i < 2 && j % 3 === 0 ? 1 : 0 }); } } else D.link(h, D.node(hx, hz + 6, t.y)); from = h;
    }); void from; D.fill({ fields: 4, trees: 14 });
  },
  treetop(D) {
    const { L, rng } = D; L.midR = 8; const c = D.node(0, 0), T = [[0, -17, 5.2, 'inn'], [18, -8, 4.3, 'work'], [19, 14, 4.4, 'home'], [3, 24, 4, 'house'], [-16, 16, 4.1, 'house'], [-20, -6, 4.3, 'house'], [-34, 27, 3.8, 'house'], [36, -22, 3.9, 'house'], [-15, -33, 4, 'house'], [37, 28, 3.8, 'house'], [14, -38, 3.8, 'house'], [-40, -16, 3.8, 'house']] as const, top = Math.max(...T.map(([x, z]) => D.g(x, z)));
    const deck = T.map(([x, z, w, use], i) => { const y = top + 6.6 + (i % 3) * 0.9, t = use === 'house' ? rng.range(1, 1.35) : 1.5, R = use === 'inn' ? 11.5 : use === 'house' ? 8 : 9.4; L.plats.push({ x, z, y, R, t, tall: rng.range(24, 33) }); const a = Math.atan2(-x, -z), r = use === 'inn' ? 0 : a + rng.range(-0.3, 0.3), off = t + w + 0.3; void off; const hx = x - Math.sin(r) * 0, hz = z; return { x, z, y, R, w, use, r, hx, hz, a }; });
    // The houses stand clear of the trunk, on the far side of it from the glade; the way round is between them.
    const ring = deck.map((q) => { const n = 8, l: number[] = []; for (let i = 0; i < n; i++) { const b = q.a + (i / n) * 6.2832; l.push(D.node(q.x + Math.sin(b) * (q.R - 1.1), q.z + Math.cos(b) * (q.R - 1.1), q.y)); } D.link(l[6]!, l[7]!, l[0]!, l[1]!, l[2]!); const s = q.use === 'house' ? 1.9 : 2.5, x = q.x - Math.sin(q.a) * s, z = q.z - Math.cos(q.a) * s; void x; void z; D.house(q.x - Math.sin(q.a) * (q.R - q.w - 0.5), q.z - Math.cos(q.a) * (q.R - q.w - 0.5), q.a, { round: true, w: q.w, d: q.w, h: 2.6, y: q.y + 0.1, use: q.use, at: l[0], step: 1 }); return l; });
    const join = (i: number, j: number) => { const a = deck[i]!, b = deck[j]!, d = Math.hypot(a.x - b.x, a.z - b.z), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, A: Node = { x: a.x + ux * (a.R - 0.5), z: a.z + uz * (a.R - 0.5), y: a.y }, B: Node = { x: b.x - ux * (b.R - 0.5), z: b.z - uz * (b.R - 0.5), y: b.y }; L.spans.push({ a: A, b: B, half: 0.85, kind: 'rope' }); const na = D.node(A.x, A.z, A.y), nb = D.node(B.x, B.z, B.y), M = (k: Node, l: number[]) => l.filter((q) => D.L.to[q]!.length).reduce((p, q) => (Math.hypot(L.nodes[q]!.x - k.x, L.nodes[q]!.z - k.z) < Math.hypot(L.nodes[p]!.x - k.x, L.nodes[p]!.z - k.z) ? q : p)); D.link(M(A, ring[i]!), na, nb, M(B, ring[j]!)); };
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [4, 6], [1, 7], [0, 8], [2, 9], [0, 10], [5, 11]] as const) join(i, j);
    // Up from the glade: a ramp that climbs round the tree to the west, in one long turn.
    const q = deck[5]!, up: Node[] = [], n = 22, g0 = D.g(q.x + 11.5, q.z); for (let i = 0; i <= n; i++) { const b = Math.PI / 2 + 0.35 + (i / n) * 5.55, rr = q.R + 1.25, t = i / n; up.push({ x: q.x + Math.sin(b) * rr, z: q.z + Math.cos(b) * rr, y: g0 + (q.y - g0) * t }); } for (let i = 1; i <= n; i++) L.spans.push({ a: up[i - 1]!, b: up[i]!, half: 0.95, kind: 'board' }); const l = up.filter((_, i) => i % 2 === 0).map((p) => D.node(p.x, p.z, p.y)); D.link(c, l[0]!); D.link(...l); const e = up[n]!, land = ring[5]!.filter((p) => L.to[p]!.length).reduce((a, b) => (Math.hypot(L.nodes[a]!.x - e.x, L.nodes[a]!.z - e.z) < Math.hypot(L.nodes[b]!.x - e.x, L.nodes[b]!.z - e.z) ? a : b)); D.link(l[l.length - 1]!, land);
    for (const p of up) if ((p.y ?? 0) - g0 < 3) D.lump(p.x, p.z, 1.6); L.mark = { x: 0, z: -17, r: 0 }; const g1 = D.node(0, 9), g2 = D.node(8, 2); D.link(g1, c, g2); L.paths.push({ way: [[4, 92], [-3, 62], [2, 36], [0, 8]], half: 1.7 }); D.fill({ fields: 2, trees: 12 });
  },
  canal(D) {
    const { L, rng } = D, half = 4.6, quay = 5.2, N = 15, X = Array.from({ length: N }, (_, i) => -84 + i * 12); let y = -1e9; for (const x of X) for (const z of [-half, 0, half]) y = Math.max(y, D.g(x, z)); y += 0.35; const deck = y + 0.75;
    L.water.push({ pts: X.map((x) => ({ x, z: 0, y })), half, walled: true }); L.midR = 10; L.mid = { x: 0, z: 15, y: deck }; L.mark = { x: 0, z: 0, r: 0, y: deck }; const sides = [1, -1].map((s) => line(D, X.slice(1, -1).map((x) => [x, s * (half + quay * 0.55), deck] as const)));
    for (const x of [-34, 34]) { const a = D.node(x, half + 0.8, deck), b = D.node(x, -half - 0.8, deck), m = D.node(x, 0, deck + 1.9); D.link(a, m, b); D.join(a); D.join(b); L.spans.push({ a: { x, z: half + 0.9, y: deck }, b: { x, z: -half - 0.9, y: deck }, half: 1.7, kind: 'hump' }); }
    D.join(D.node(0, 15, deck)); let n = 0; for (const s of [1, -1]) { let x = -72; while (x < 70) { const use: Use = s > 0 && !L.houses.some((h) => h.use === 'inn') && x > -28 ? 'inn' : s > 0 && !L.houses.some((h) => h.use === 'work') && x > 14 ? 'work' : s < 0 && !L.houses.some((h) => h.use === 'home') && x > -8 ? 'home' : 'house', w = use === 'inn' ? 6 : use === 'house' ? rng.range(2.9, 3.5) : 4.4, d = use === 'house' ? rng.range(3.8, 4.4) : 4.6, gap = n % 4 === 3 ? 3.4 : 0.12, square = s > 0 && use === 'house' && x > -14 && x + w < 12; if (square) { x = 12; continue; } D.house(x + w, s * (half + quay + d), s > 0 ? Math.PI : 0, { w, d, h: 2.9, y: deck + 0.12, use, up: use === 'house' ? rng.int(1, 2) : 1 }); x += w * 2 + gap; n++; } }
    for (const s of [-1, 1]) { const [x] = [s * 86]; L.spans.push({ a: { x: x + s * 8, z: half + 2.8, y: D.g(x + s * 8, half + 2.8) }, b: { x: x - s * 1, z: half + 2.8, y: deck }, half: 2, kind: 'stair' }); const f = D.node(x + s * 9, half + 2.8); D.link(f, sides[0]![s < 0 ? 0 : sides[0]!.length - 1]!); L.spans.push({ a: { x: x + s * 8, z: -half - 2.8, y: D.g(x + s * 8, -half - 2.8) }, b: { x: x - s * 1, z: -half - 2.8, y: deck }, half: 2, kind: 'stair' }); }
    for (const [name, x, z, r] of [['stall', 5.5, 13, -1.6], ['forge', 6.5, 19.5, -2.2], ['oven', -7.5, 20, 2.4], ['well', 0, 17, 0], ['loom', -7.5, 14.6, 1.6], ['bench', -3.4, 11.4, Math.PI], ['bench', 3.2, 11.4, Math.PI], ['table', 0, 22, Math.PI], ['band', -3.8, 20.6, 2.6]] as const) D.spot(name, x, z, r, deck); D.lump(0, 17, 14); for (let i = 0; i < 12; i++) { const x = -66 + i * 12; for (const s of [1, -1]) if (Math.abs(Math.abs(x) - 34) > 3 && (i + (s > 0 ? 0 : 1)) % 2) L.lamps.push({ x, z: s * (half + 0.5), y: deck }); } for (const x of [-50, -20, 20, 52]) D.spot('fish', x, -(half + 0.5), 0, deck); D.fill({ fields: 4, trees: 12 });
  },
  stilts(D) {
    const { L, rng } = D, half = 9, N = 15, Z = Array.from({ length: N }, (_, i) => 84 - i * 12), lv = Z.map((z) => Math.max(D.g(-half, z), D.g(0, z), D.g(half, z)) + 0.14); for (let i = 1; i < N; i++) lv[i] = Math.min(lv[i - 1]! + 1.4, Math.max(lv[i]!, lv[i - 1]! - 1.4)); const at = (z: number) => { const t = Math.max(0, Math.min(N - 1.001, (84 - z) / 12)), i = Math.floor(t); return lv[i]! + (lv[i + 1]! - lv[i]!) * (t - i); };
    L.water.push({ pts: Z.map((z, i) => ({ x: Math.sin(z * 0.035) * 3, z, y: lv[i]! })), half, walled: false }); const X = (z: number) => Math.sin(z * 0.035) * 3, D2 = 1.7, zs = [66, 54, 42, 30, 18, 6, -6, -18, -30, -42, -54, -66], dk = (z: number) => at(z) + D2;
    const walk = [1, -1].map((s) => line(D, zs.map((z) => [X(z) + s * (half + 2.2), z, dk(z)] as const))); for (const [k, s] of [[0, 1], [1, -1]] as const) for (let i = 1; i < zs.length; i++) L.spans.push({ a: L.nodes[walk[k]![i - 1]!]!, b: L.nodes[walk[k]![i]!]!, half: 1.3, kind: 'board' }), void s;
    for (const i of [1, 9]) { const a = L.nodes[walk[0]![i]!]!, b = L.nodes[walk[1]![i]!]!; L.spans.push({ a, b, half: 1.2, kind: 'board' }); D.link(walk[0]![i]!, walk[1]![i]!); }
    // The middle is a wide deck right across the water. Everything that matters happens with something swimming under it.
    const y = Math.max(dk(8), dk(-8)) + 0.05; L.mid = { x: X(0), z: 0, y }; L.midR = 9; L.plats.push({ x: X(0), z: 0, y, R: 11.5, t: 0, tall: 0 }); const c = D.node(X(0), 0, y); for (const s of [0, 1]) for (const i of [5, 6]) { const p = L.nodes[walk[s]![i]!]!, e = D.node(X(0) + (s ? -1 : 1) * 9, i === 5 ? 4.5 : -4.5, y); D.link(c, e, walk[s]![i]!); void p; } L.mark = { x: X(0), z: 0, r: 0, y };
    for (const s of [1, -1]) zs.forEach((z, i) => { if (i === 0 || i === zs.length - 1 || (i + (s > 0 ? 0 : 1)) % 2 === 0) return; const use: Use = s > 0 && i === 5 ? 'inn' : s < 0 && i === 6 ? 'work' : s > 0 && i === 7 ? 'home' : 'house', w = use === 'inn' ? 5.9 : use === 'house' ? 3.5 : 4.5, d = use === 'inn' ? 4.6 : use === 'house' ? 3.3 : 3.9; D.house(X(z) + s * (half + 3.9 + d), z, -s * Math.PI / 2, { w, d, h: 2.8, y: dk(z) + 0.1, use, at: walk[s > 0 ? 0 : 1]![i], step: 0.7 }); });
    // A few stand in the stream itself, out on their own legs.
    for (const z of [-24, 36, -48]) { const s = rng.chance(0.5) ? 1 : -1, x = X(z) - s * 2.2, yy = dk(z) + 0.5; D.house(x, z, s * Math.PI / 2, { w: 3, d: 2.8, h: 2.6, y: yy, step: 0.9 }); const i = zs.reduce((b, q, j) => (Math.abs(q - z) < Math.abs(zs[b]! - z) ? j : b), 0), q = L.nodes[walk[s > 0 ? 0 : 1]![i]!]!; L.spans.push({ a: { x: x + s * 3.4, z, y: yy }, b: { x: q.x, z, y: dk(z) }, half: 0.8, kind: 'board' }); }
    for (const s of [1, -1]) for (const e of [0, zs.length - 1]) { const p = L.nodes[walk[s > 0 ? 0 : 1]![e]!]!, out = e ? -1 : 1, fz = p.z + out * 6; L.spans.push({ a: { x: p.x + s * 1, z: fz, y: D.g(p.x + s * 1, fz) }, b: { x: p.x, z: p.z + out * 0.2, y: p.y! }, half: 1.3, kind: 'board' }); const f = D.node(p.x + s, fz + out); D.link(f, walk[s > 0 ? 0 : 1]![e]!); }
    for (const [name, u, v, r] of [['stall', 5.8, -6.6, -0.7], ['forge', -6.4, -6.6, 0.8], ['oven', -6.6, 6, 2.2], ['well', 0, 0, 0], ['loom', 6.4, 6, -2.3], ['bench', 0, 9, Math.PI], ['bench', 0, -9, 0], ['table', 0, -5, 0], ['band', 2.6, 6.2, Math.PI]] as const) D.spot(name, L.mid.x + u, v, r, y); for (const z of [42, 18, -30, -54]) { const s = z % 36 ? 1 : -1; D.spot('fish', X(z) + s * (half + 1.1), z + 4, -s * Math.PI / 2, dk(z + 4)); } zs.forEach((z, i) => { const s = i % 2 ? 1 : -1; L.lamps.push({ x: X(z) + s * (half + 3.2), z: z + 5.4, y: dk(z + 5.4) }); }); D.fill({ fields: 3, trees: 14 });
  },
  bones(D) {
    const { L, rng } = D, zs = [52, 38, 24, 10, -4, -18, -32, -46], way = line(D, zs.map((z) => [Math.sin(z * 0.04) * 3, z] as const)); L.midR = 9; L.mid = { x: 0, z: 3, y: 0 }; L.mark = { x: Math.sin(2.7) * 3, z: 74, r: 0 }; D.lump(0, 76, 11); L.paths.push({ way: [[24, 88], [14, 70], [4, 58], ...zs.slice(1).map((z) => [Math.sin(z * 0.04) * 3, z] as [number, number]), [6, -70]], half: 2.1 }); const e = D.node(13, 62); D.link(e, way[0]!);
    for (const s of [-1, 1]) zs.forEach((z, i) => { if (i === 0 || (i === 3 && s > 0)) return; const use: Use = i === 3 ? 'inn' : i === 5 && s > 0 ? 'work' : i === 2 && s > 0 ? 'home' : 'house', R = use === 'inn' ? 6 : use === 'house' ? rng.range(3.3, 3.8) : 4.8, q = 7.2 + R + (use === 'house' ? rng.range(0, 1.5) : 0); D.house(Math.sin(z * 0.04) * 3 + s * q, z + (i % 2 ? 2 : 0), -s * Math.PI / 2 + rng.range(-0.1, 0.1), { round: true, w: R, d: R, h: 2.3, use, at: way[i] }); });
    for (let i = 0; i < 9; i++) { const z = 59 - i * 14; for (const s of [-1, 1]) D.lump(Math.sin(z * 0.04) * 3 + s * 23, z, 1.4); } for (const [x, z, r] of [[33, 30, -1.6], [-34, 14, 1.6], [34, -16, -1.5], [-33, -34, 1.5]] as const) D.house(x, z, r, { round: true, w: 3.4, d: 3.4, h: 2.3 }); D.fill({ fields: 3, trees: 9 });
  },
  shells(D) {
    const { L, rng } = D, c = D.node(0, 0); L.midR = 10; const ring: number[] = []; for (let i = 0; i < 10; i++) { const a = i * 0.6283; ring.push(D.node(Math.sin(a) * 14, Math.cos(a) * 14)); if (i % 2 === 0) D.link(c, ring[i]!); } D.link(...ring, ring[0]!); L.mark = { x: 10, z: -46, r: 0.3 }; D.lump(10, -46, 7);
    // They were washed up in a curl, and nobody has moved one since.
    const arm: number[] = [ring[2]!]; for (let i = 1; i < 9; i++) { const a = 1.2566 + i * 0.52, q = 15 + i * 4.6; arm.push(D.node(Math.sin(a) * q, Math.cos(a) * q)); } D.link(...arm); L.paths.push({ way: arm.map((i) => [L.nodes[i]!.x, L.nodes[i]!.z] as [number, number]), half: 1.6 }, { way: Array.from({ length: 21 }, (_, i): [number, number] => [Math.sin(i * 0.31416) * 14, Math.cos(i * 0.31416) * 14]), half: 1.4 });
    for (const [a, q, use] of [[0.3, 24, 'inn'], [3.6, 23.5, 'work'], [5.2, 23, 'home'], [4.4, 24, 'house'], [-0.45, 26, 'house']] as const) { const R = use === 'inn' ? 6.2 : use === 'house' ? 4 : 5; if (use !== 'house' || D.free(Math.sin(a) * q, Math.cos(a) * q, R - 0.5)) D.house(Math.sin(a) * q, Math.cos(a) * q, a + Math.PI, { round: true, w: R, d: R, h: 2.4, use }); }
    for (let i = 1; i < 9; i++) { const n = L.nodes[arm[i]!]!, a = Math.atan2(n.x, n.z); for (const s of [1, -1]) { const R = rng.range(3.3, 4.3), q = Math.hypot(n.x, n.z) + s * (R + 4); const x = Math.sin(a) * q, z = Math.cos(a) * q; if (D.free(x, z, R - 0.4) && !D.trod(x, z, R + 0.6)) D.house(x, z, s > 0 ? a + Math.PI : a, { round: true, w: R, d: R, h: 2.3, at: arm[i] }); } }
    D.fill({ fields: 3, trees: 10 });
  },
};
/** Which way the ground falls, as an angle about up: local (sin, cos). */
export function fallOf(g: G): { a: number; k: number } { const x = (g(-60, 0) - g(60, 0)) / 120, z = (g(0, -60) - g(0, 60)) / 120; return { a: Math.atan2(x, z), k: Math.hypot(x, z) }; }

/** The layout of one village. Water runs down the hill, canals along it, and streets however they like. */
export function layOut(way: Way, seed: number, ground: G): Layout {
  const rng = new Rng(hash32(seed, 0x1a70)), f = fallOf(ground), turn = way === 'stilts' ? f.a : way === 'canal' ? f.a : way === 'terraces' ? f.a : 0, T = { x: 0, z: 0, r: turn }, D = new Draft(way, (x, z) => ground(...outOf(T, x, z)), rng);
  MAKE[way](D); const L = D.L; if (!L.mid.y) L.mid.y = D.g(L.mid.x, L.mid.z);
  if (!turn) return L;
  const seen = new Set<object>(), at = (p: { x: number; z: number; r?: number }) => { if (seen.has(p)) return; seen.add(p); [p.x, p.z] = outOf(T, p.x, p.z); if (p.r !== undefined) p.r += turn; };
  for (const h of L.houses) { at(h); at(h.front); } for (const l of [L.nodes, L.trees, L.lamps, L.hides, L.plats, L.lumps, L.fields, ...Object.values(L.spots)]) for (const p of l) at(p); at(L.mid); at(L.pen); at(L.hill); at(L.mark); if (L.pond) at(L.pond); for (const w of L.water) for (const p of w.pts) at(p); for (const s of L.spans) { at(s.a); at(s.b); } for (const p of L.paths) p.way = p.way.map(([x, z]) => outOf(T, x, z));
  return L;
}
