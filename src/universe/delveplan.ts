import { clamp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Node } from './cave';
import { Masonry, type Solid } from './masonry';

/**
 * Dungeons many floors deep. What sort each is, and where everything on a floor goes: rooms strung along a way down, with others off to
 * the side, all from the seed. Metres of the floor's own, +Y up, the way in at the origin. No drawing and no doing in here.
 */
export const SORTS = ['hold', 'bank', 'mine', 'crypt', 'hulk', 'pumps', 'works', 'gaol', 'library'] as const;
export type Sort = (typeof SORTS)[number];
export interface SortRule {
  /** What its name ends in, and what it is in plain words. */ word: readonly string[]; what: string;
  /** Half sizes of rooms, how high, how much of a corner is cut off. */ room: readonly [number, number]; long: readonly [number, number]; high: readonly [number, number]; cut: number;
  /** Ways between: half width, height, metres long, and metres down from one end to the other. */ way: number; lintel: number; gap: readonly [number, number]; fall: number;
  /** How the way down goes: straight on, round and round inwards, or anyhow. */ bend: 'axis' | 'spiral' | 'wander'; /** Rooms on the way down, and off it. */ main: readonly [number, number]; side: readonly [number, number];
  /** What the bigger rooms are like, by weight. */ big: readonly (readonly [Shape, number])[];
  /** What lies in wait in the longer ways. */ traps: readonly TrapKind[];
}
export type Shape = 'hall' | 'gulf' | 'pool' | 'gallery' | 'maze' | 'nave';
export type TrapKind = 'jets' | 'press' | 'blades' | 'spikes' | 'beams';
export type Role = 'landing' | 'hall' | 'down' | 'bottom' | 'wonder' | 'story' | 'cache' | 'shop' | 'camp' | 'captive' | 'rivals' | 'store';
export const RULE: Record<Sort, SortRule> = {
  hold: { word: ['Hold', 'Deeps'], what: 'A Korrum hold, shut from the inside', room: [7.5, 11], long: [8, 13], high: [8, 12], cut: 0.18, way: 2, lintel: 4.6, gap: [3.5, 7], fall: 1.6, bend: 'axis', main: [4, 5], side: [3, 5], big: [['nave', 4], ['gulf', 3], ['gallery', 2]], traps: ['press', 'jets'] },
  bank: { word: ['Vaults', 'Reserve'], what: 'The bank of a people who have gone', room: [6.5, 9], long: [6.5, 9], high: [5.5, 8], cut: 0.5, way: 1.9, lintel: 3.8, gap: [4, 9], fall: 0, bend: 'spiral', main: [5, 6], side: [3, 5], big: [['hall', 4], ['gallery', 2], ['gulf', 2]], traps: ['beams', 'press'] },
  mine: { word: ['Mines', 'Diggings'], what: 'A mine that went too far down', room: [5.5, 9], long: [5.5, 10], high: [4.6, 7.5], cut: 0.42, way: 1.7, lintel: 3, gap: [7, 15], fall: 3.4, bend: 'wander', main: [5, 6], side: [3, 5], big: [['hall', 4], ['gulf', 3], ['pool', 1]], traps: ['spikes', 'jets'] },
  crypt: { word: ['Crypts', 'Catacombs'], what: 'A crypt, kept by those who are in it', room: [4.4, 6.6], long: [5, 8.5], high: [4, 6], cut: 0.3, way: 1.35, lintel: 2.7, gap: [3, 6.5], fall: 1, bend: 'wander', main: [6, 8], side: [5, 7], big: [['nave', 3], ['hall', 3], ['gulf', 1]], traps: ['spikes', 'blades'] },
  hulk: { word: ['Hulk', 'Wreck'], what: 'A great ship, buried, lying on its side', room: [4.6, 6.6], long: [8, 12.5], high: [7, 10], cut: 0, way: 1.5, lintel: 2.9, gap: [2.5, 5], fall: 0.9, bend: 'axis', main: [5, 6], side: [4, 5], big: [['gallery', 4], ['gulf', 3], ['hall', 2]], traps: ['jets', 'beams'] },
  pumps: { word: ['Pumps', 'Waterworks'], what: 'A pumping station, flooded', room: [7, 10], long: [7, 11], high: [5.5, 8], cut: 0.36, way: 1.7, lintel: 3.3, gap: [4, 8], fall: 0.6, bend: 'wander', main: [5, 6], side: [3, 4], big: [['pool', 7], ['gallery', 2]], traps: ['jets', 'beams'] },
  works: { word: ['Works', 'Foundry'], what: 'A factory that nobody told to stop', room: [9, 12], long: [9, 14], high: [7, 10], cut: 0, way: 2, lintel: 4, gap: [2.5, 5], fall: 0.6, bend: 'axis', main: [4, 5], side: [3, 4], big: [['hall', 4], ['gallery', 3], ['gulf', 2]], traps: ['press', 'press', 'beams'] },
  gaol: { word: ['Keep', 'Gaol'], what: 'A prison built for one prisoner', room: [6.5, 9], long: [6.5, 9], high: [6, 9], cut: 0.55, way: 1.6, lintel: 3.2, gap: [6, 12], fall: 0, bend: 'spiral', main: [5, 6], side: [4, 5], big: [['gallery', 4], ['hall', 3], ['gulf', 2]], traps: ['beams', 'blades'] },
  library: { word: ['Library', 'Archive'], what: 'A library that moves its own shelves', room: [7, 9.5], long: [7, 10], high: [6, 9], cut: 0.12, way: 1.6, lintel: 3.2, gap: [2.5, 4.5], fall: 0.8, bend: 'wander', main: [5, 6], side: [4, 6], big: [['maze', 6], ['gallery', 3]], traps: ['spikes', 'press'] },
};
const shuffled = <T>(r: Rng, l: readonly T[]): T[] => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = r.int(0, i); [o[i], o[j]] = [o[j]!, o[i]!]; } return o; };
/** No two alike on a world until all of them have been used. */
export const sortOf = (world: number, nth: number): Sort => SORTS[(hash32(world, 0xde1e) + nth * [1, 2, 4, 5, 7, 8][hash32(world, 0xde1f) % 6]!) % SORTS.length]!;
export const floorsOf = (seed: number, tier: 1 | 2 | 3) => { const r = new Rng(hash32(seed, 0xf100)); return tier === 1 ? r.int(5, 6) : tier === 2 ? r.int(7, 9) : r.int(10, 12); };
export interface Delve { seed: number; tier: 1 | 2 | 3; sort: Sort; floors: number; /** Floors, from 1, where things happen that go on over several. */ camp: number; shops: readonly number[]; captives: readonly number[]; rivals: readonly [number, number] }
export function delveOf(seed: number, tier: 1 | 2 | 3, sort: Sort): Delve {
  const n = floorsOf(seed, tier), r = new Rng(hash32(seed, 0xf101)), camp = Math.ceil(n / 2), rest = shuffled(r, Array.from({ length: n - 1 }, (_, i) => i + 1).filter((i) => i !== camp)), met = 1 + r.int(1, Math.max(1, camp - 2));
  const pinned = Math.min(n - 1, Math.max(met + 1, camp + 1)), free = rest.filter((i) => i !== met && i !== pinned), take = (k: number) => free.splice(0, k);
  const captives = take(n > 7 ? 2 : 1), shops = take(n > 7 ? 2 : 1); return { seed, tier, sort, floors: n, camp, shops: shops.length ? shops : [1], captives: captives.length ? captives : [Math.min(n - 1, 2)], rivals: [Math.min(met, n - 2), pinned] };
}

// ---------------------------------------------------------------------------------------------

export interface Rm { id: number; role: Role; shape: Shape; x: number; z: number; hx: number; hz: number; y: number; h: number; /** Metres cut off each corner. */ cut: number; main: boolean; /** Rooms from the way in. */ deep: number; ways: number[]; seed: number; /** The bottom of a gulf or a pool. */ pit: number }
/** From the wall of `a` to the wall of `b`, straight. `side` of `a` it leaves by: 0 +x, 1 +z, 2 -x, 3 -z. */
export interface Way { id: number; a: number; b: number; side: number; x0: number; z0: number; x1: number; z1: number; w: number; h: number; ya: number; yb: number; secret: boolean; trap: TrapKind | null; len: number }
/** What a surface is made of: looked up in the sort's own paints by whoever draws it. */
export type Stuff = 'wall' | 'floor' | 'roof' | 'trim' | 'dark' | 'wood' | 'metal' | 'soft' | 'glow' | 'water';
/** Six bits, of a box in its own axes: +x -x +y -y +z -z. */
export const ALL = 63, TOP = 4, UNDER = 8;
export interface Slab { m: Stuff; x: number; y: number; z: number; hx: number; hy: number; hz: number; r: number; rx?: number; f: number; room: number; /** Rough cut: how far it wanders, metres. */ wild?: number }
export type PropKind = 'crate' | 'pillar' | 'tomb' | 'shelf' | 'table' | 'machine' | 'tank' | 'cart' | 'statue' | 'desk' | 'bunk' | 'anvil' | 'forge' | 'urn' | 'bones' | 'rubble' | 'safe' | 'niche' | 'belt' | 'candles' | 'post' | 'rib' | 'crystal' | 'fire' | 'tent' | 'stairs' | 'bars' | 'frame' | 'timber' | 'hang' | 'banner' | 'pipe' | 'seats' | 'wonder' | 'counter' | 'gate' | 'hatch' | 'growth' | 'beam' | 'lamp';
export interface Prop { k: PropKind; x: number; y: number; z: number; r: number; s: number; room: number; seed: number; /** Which of a few, or how long. */ n?: number }
/** Half sizes, how high, and whether it is any good to hide behind. */
export const BULK: Partial<Record<PropKind, readonly [number, number, number]>> = {
  crate: [0.62, 0.62, 1.15], pillar: [0.75, 0.75, 20], tomb: [1.25, 0.62, 1.15], shelf: [1.5, 0.34, 3.1], table: [1.5, 0.6, 0.85], machine: [1.3, 0.85, 1.9], tank: [0.95, 0.95, 2.6], cart: [0.95, 0.62, 1.15], statue: [0.7, 0.7, 3.2], desk: [0.95, 0.5, 1.05], bunk: [1.05, 0.5, 1.9], anvil: [0.5, 0.35, 0.95], forge: [1.35, 1, 1.5], urn: [0.3, 0.3, 0.9], rubble: [0.9, 0.7, 0.75], safe: [0.55, 0.5, 1.2], rib: [0.35, 0.35, 4], crystal: [0.45, 0.45, 1.6], tent: [1.3, 1, 1.5], seats: [1.4, 0.4, 0.9], counter: [1.7, 0.42, 1.12], growth: [0.7, 0.7, 1.3],
};
export interface Lamp { x: number; y: number; z: number; r: number; p: number; c: readonly [number, number, number]; room: number; /** No halo round it. */ bare?: boolean }
export type ThingKind = 'chest' | 'hoard' | 'note' | 'wonder' | 'lever' | 'wheel' | 'captive' | 'keeper' | 'fire' | 'rivals' | 'lift' | 'sconce' | 'body' | 'crank';
export interface Thing { k: ThingKind; id: number; x: number; y: number; z: number; r: number; room: number; n: number }
export type FoeKind = 'bug' | 'crew' | 'rush' | 'shot' | 'brute' | 'mite';
export interface Foe { k: FoeKind; x: number; y: number; z: number; r: number; room: number; seed: number; n: number }
export interface Trap { k: TrapKind; way: number; x: number; y: number; z: number; /** Along the way. */ r: number; len: number; w: number; h: number; phase: number }
export interface Cover { x: number; y: number; z: number; ax: number; az: number; low: boolean }
export interface Floor {
  delve: Delve; n: number; last: boolean; stone: Masonry; rooms: Rm[]; ways: Way[]; slabs: Slab[]; props: Prop[]; lamps: Lamp[]; things: Thing[]; foes: Foe[]; traps: Trap[]; nodes: Node[]; cover: Cover[];
  /** Where one comes in from above, where the long stair to the surface is, and the stair up; and the head of the stair down. */ top: Spot; out: Spot; up: Spot; down: Spot | null;
  /** Things that move and can be stood on or are in the way: a lift, a hidden door. */ lifts: { x: number; z: number; lo: number; hi: number; half: number; solid: Solid; room: number }[]; doors: { way: number; x: number; z: number; r: number; y: number; w: number; h: number; solid: Solid }[];
  /** Rope, rail, belt: pushes whoever stands on it. */ belts: { x: number; z: number; r: number; hw: number; hl: number; y: number; room: number }[];
  /** Water over the floors of pools, metres. Goes down as it is drained. */ water: number | null; /** Shelves that go for a walk. */ shelves: { x: number; z: number; r: number; y: number; to: [number, number]; solid: Solid; room: number }[];
  /** Rooms things hold on to in the last of them. */ bottom: { x: number; y: number; z: number; r: number; stations: Spot[] } | null;
}
export interface Spot { x: number; y: number; z: number; r: number }

const D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const, OUT = 0.6;
/** Which way a wall or a door faces: `r` such that its own +Z is the way of side `s`. */
export const facing = (s: number) => [Math.PI / 2, 0, -Math.PI / 2, Math.PI][s & 3]!;

export function planFloor(D: Delve, n: number): Floor {
  for (let go = 0; ; go++) { const f = attempt(D, n, hash32(D.seed, n, go)); if (f) return f; if (go > 200) throw new Error(`no floor ${n} for ${D.sort} ${D.seed}`); }
}

function attempt(D: Delve, n: number, seed: number): Floor | null {
  const rng = new Rng(seed), K = RULE[D.sort], last = n === D.floors, rooms: Rm[] = [], ways: Way[] = [], deep = n / D.floors;
  // ---- Rooms and ways, as boxes on a map.
  const clear = (x0: number, x1: number, z0: number, z1: number, but: number[], m = 1.6) => rooms.every((r) => but.includes(r.id) || x1 < r.x - r.hx - m || x0 > r.x + r.hx + m || z1 < r.z - r.hz - m || z0 > r.z + r.hz + m) && ways.every((w) => { const a = Math.min(w.x0, w.x1) - w.w, b = Math.max(w.x0, w.x1) + w.w, c = Math.min(w.z0, w.z1) - w.w, d = Math.max(w.z0, w.z1) + w.w; return x1 < a - m || x0 > b + m || z1 < c - m || z0 > d + m; });
  const room = (role: Role, shape: Shape, x: number, z: number, hx: number, hz: number, y: number, h: number, cut: number, main: boolean, dp: number): Rm => { const r: Rm = { id: rooms.length, role, shape, x, z, hx, hz, y, h, cut: Math.min(cut, Math.min(hx, hz) - K.way - 1.1), main, deep: dp, ways: [], seed: rng.seed(), pit: shape === 'gulf' ? 17 : shape === 'pool' ? 2.7 : 0 }; if (r.cut < 0.4 || shape === 'pool') r.cut = 0; rooms.push(r); return r; };
  const join = (A: Rm, B: Rm, side: number, lat: number, secret: boolean) => {
    const [ux, uz] = D4[side]!, w = secret ? Math.min(1.25, K.way) : K.way, x0 = ux ? A.x + ux * A.hx : lat, z0 = uz ? A.z + uz * A.hz : lat, x1 = ux ? B.x - ux * B.hx : lat, z1 = uz ? B.z - uz * B.hz : lat, len = Math.abs(x1 - x0) + Math.abs(z1 - z0);
    const W: Way = { id: ways.length, a: A.id, b: B.id, side, x0, z0, x1, z1, w, h: Math.min(K.lintel, secret ? 2.5 : 9, A.h - 0.5, B.h - 0.5), ya: A.y, yb: B.y, secret, trap: null, len }; ways.push(W); A.ways.push(W.id); B.ways.push(W.id); return W;
  };
  /** One more room off `A`. */
  const grow = (A: Rm, sides: number[], role: Role, shape: Shape, size: readonly [number, number, number, number], main: boolean, secret = false): Rm | null => {
    const [hx0, hz0, h, cut] = size;
    for (const side of sides) for (let t = 0; t < 4; t++) {
      if (A.ways.some((w) => { const W = ways[w]!; return (W.a === A.id ? W.side : W.side ^ 2) === side; })) break;
      const [ux, uz] = D4[side]!, hx = uz ? hx0 : hz0, hz = uz ? hz0 : hx0, gap = secret ? rng.range(1.5, 3) : rng.range(...K.gap), x = A.x + ux * (A.hx + gap + hx), z = A.z + uz * (A.hz + gap + hz), a = uz ? A.hx : A.hz, b = uz ? hx : hz, slack = Math.max(0, Math.min(6, a - A.cut + b - cut - K.way * 2 - 1.6)) * 0.5;
      const off = main && K.bend === 'axis' ? rng.range(-1, 1) * slack * 0.35 : rng.range(-1, 1) * slack * 0.9, cx = x + (uz ? off : 0), cz = z + (ux ? off : 0); if (!clear(cx - hx, cx + hx, cz - hz, cz + hz, [A.id])) continue;
      // Anywhere both walls have to spare for a door.
      const wm = K.way + 0.7, lo = Math.max((uz ? A.x : A.z) - a + A.cut + wm, (uz ? cx : cz) - b + cut + wm), hi = Math.min((uz ? A.x : A.z) + a - A.cut - wm, (uz ? cx : cz) + b - cut - wm); if (lo > hi) continue; const lat = Math.abs(A.cut) > a * 0.4 || shape === 'gulf' || A.pit ? clamp(uz ? A.x : A.z, lo, hi) : rng.range(lo, hi);
      const x0 = ux ? A.x + ux * A.hx : lat - K.way, x1 = ux ? cx - ux * hx : lat + K.way, z0 = uz ? A.z + uz * A.hz : lat - K.way, z1 = uz ? cz - uz * hz : lat + K.way; if (!clear(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), [A.id], 1)) continue;
      const drop = secret ? 0 : Math.min(K.fall, gap * 0.34) * rng.range(-0.25, 1), y = A.y - (Math.abs(drop) < 0.3 ? 0 : drop), B = room(role, shape, cx, cz, hx, hz, y, h, cut, main, A.deep + 1); join(A, B, side, lat, secret); return B;
    }
    return null;
  };
  const sized = (k = 1, sq = false): [number, number, number, number] => { const a = rng.range(...K.room) * k, b = sq ? a : rng.range(...K.long) * k; return [a, b, rng.range(...K.high) * (k < 0.8 ? 0.72 : 1), K.cut * Math.min(a, b) * (sq && K.cut > 0.3 ? 1.12 : 1)]; };
  const L0 = room('landing', 'hall', 0, 0, 5.4, 5.4, 0, Math.max(5, K.high[0]), K.cut * 4.6, true, 0);
  let at = L0, dir = 3, turn = rng.chance(0.5) ? 1 : 3; const want = rng.int(...K.main) + (deep > 0.6 ? 1 : 0), chain = [L0];
  for (let i = 1; i <= want; i++) {
    const end = i === want, order = K.bend === 'axis' ? (rng.chance(0.68) ? [dir, dir + turn, dir + turn + 2] : [dir + turn, dir, dir + turn + 2]) : K.bend === 'spiral' ? (i % 2 ? [dir + turn, dir, dir + turn + 2] : [dir, dir + turn, dir + turn + 2]) : shuffled(rng, [dir, dir + 1, dir + 3]);
    const shape: Shape = end ? 'hall' : rng.weighted(K.big), B = grow(at, order.map((s) => s & 3), end ? (last ? 'bottom' : 'down') : 'hall', shape, end && last ? [13, 13, Math.max(10, K.high[1]), (K.cut > 0.3 ? 0.5 : 0.2) * 13] : end ? sized(0.85, true) : sized(shape === 'gulf' || shape === 'pool' ? 1.12 : 1), true);
    if (!B) return null; dir = ways.at(-1)!.side; if (K.bend !== 'spiral' && rng.chance(0.4)) turn = (4 - turn) & 3; at = B; chain.push(B);
  }
  const roles: Role[] = ['wonder', 'cache', 'story']; if (n === D.camp) roles.unshift('camp'); if (D.shops.includes(n)) roles.unshift('shop'); if (D.captives.includes(n)) roles.unshift('captive'); if (D.rivals.includes(n)) roles.unshift('rivals');
  const total = Math.max(roles.length, rng.int(...K.side)); while (roles.length < total) roles.push(rng.pick(['story', 'store', 'cache'] as const));
  for (const role of roles) {
    const from = role === 'camp' ? [L0, ...chain.slice(1, 3)] : role === 'cache' ? shuffled(rng, rooms.filter((r) => !r.pit && r.role !== 'bottom' && r.role !== 'cache')) : shuffled(rng, [...chain.slice(1, last ? -1 : undefined), ...(chain.length > 3 ? [] : [L0])]), big = role === 'wonder' ? 1.05 : role === 'camp' || role === 'rivals' ? 0.95 : role === 'cache' ? 0.5 : 0.68;
    let B: Rm | null = null; for (const A of [...from, ...rooms.filter((r) => r.role !== 'bottom')]) { B = grow(A, shuffled(rng, [0, 1, 2, 3]), role, 'hall', role === 'cache' ? [Math.max(2.6, K.room[0] * 0.5), Math.max(2.6, K.room[0] * 0.5), 3.4, 0] : sized(big, role === 'wonder'), false, role === 'cache'); if (B) break; } if (!B && role !== 'store') return null;
  }
  // Round the back: ways between rooms that happen to face each other, so that a fight has more than one door.
  for (const A of rooms) for (const B of rooms) {
    if (A.id >= B.id || A.role === 'cache' || B.role === 'cache' || B.role === 'bottom' || A.role === 'landing' || A.ways.some((w) => B.ways.includes(w)) || !rng.chance(0.75)) continue;
    for (const side of [0, 1, 2, 3]) {
      const [ux, uz] = D4[side]!, gap = ux ? (B.x - A.x) * ux - A.hx - B.hx : (B.z - A.z) * uz - A.hz - B.hz; if (gap < 1.5 || gap > 22 || Math.abs(A.y - B.y) > gap * 0.36) continue;
      const taken = (r: Rm, s: number) => r.ways.some((w) => (ways[w]!.a === r.id ? ways[w]!.side : ways[w]!.side ^ 2) === s), wm = K.way + 0.7, pa = uz ? A.x : A.z, pb = uz ? B.x : B.z, ha = uz ? A.hx : A.hz, hb = uz ? B.hx : B.hz, lo = Math.max(pa - ha + A.cut + wm, pb - hb + B.cut + wm), hi = Math.min(pa + ha - A.cut - wm, pb + hb - B.cut - wm);
      if (taken(A, side) || taken(B, side ^ 2) || lo > hi) continue; const lat = A.pit ? clamp(pa, lo, hi) : B.pit ? clamp(pb, lo, hi) : (lo + hi) / 2, x0 = ux ? A.x + ux * A.hx : lat - K.way, x1 = ux ? B.x - ux * B.hx : lat + K.way, z0 = uz ? A.z + uz * A.hz : lat - K.way, z1 = uz ? B.z - uz * B.hz : lat + K.way;
      if (clear(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), [A.id, B.id], 1)) { join(A, B, side, lat, false); break; }
    }
  }
  return new Draft(D, n, last, rng, rooms, ways, chain).done();
}

export const WHY: Record<string, number> = {};
/** Turns the map into stone, and puts things where they go. */
class Draft {
  readonly K: SortRule; stone = new Masonry(); slabs: Slab[] = []; props: Prop[] = []; lamps: Lamp[] = []; things: Thing[] = []; foes: Foe[] = []; traps: Trap[] = []; cover: Cover[] = []; lifts: Floor['lifts'] = []; doors: Floor['doors'] = []; belts: Floor['belts'] = []; shelves: Floor['shelves'] = []; bottom: Floor['bottom'] = null;
  private deep: number; /** What has been put down already, and must not be built over. */ private used: { x: number; z: number; r: number; room: number }[] = [];
  constructor(readonly D: Delve, readonly n: number, readonly last: boolean, readonly rng: Rng, readonly rooms: Rm[], readonly ways: Way[], readonly chain: Rm[]) { this.K = RULE[D.sort]; this.deep = n / D.floors; }
  private box(m: Stuff, x: number, y0: number, y1: number, z: number, hx: number, hz: number, room: number, o: { r?: number; f?: number; wild?: number; ghost?: boolean } = {}) { if (y1 - y0 < 0.01 || hx < 0.01 || hz < 0.01) return null; this.slabs.push({ m, x, y: (y0 + y1) / 2, z, hx, hy: (y1 - y0) / 2, hz, r: o.r ?? 0, f: o.f ?? ALL, room, wild: o.wild }); return o.ghost ? null : this.stone.add({ x, z, r: o.r, hw: hx, hd: hz, y0, y1 }); }
  private thing(k: ThingKind, x: number, y: number, z: number, r: number, room: number, n = 0) { this.things.push({ k, id: this.things.length, x, y, z, r, room, n }); this.used.push({ x, z, r: 1.3, room }); }
  private prop(k: PropKind, x: number, y: number, z: number, r: number, room: number, o: { s?: number; n?: number; bulk?: boolean } = {}) {
    const s = o.s ?? 1, B = BULK[k]; this.props.push({ k, x, y, z, r, s, room, seed: this.rng.seed(), n: o.n }); if (!B || o.bulk === false) return; const high = Math.min(B[2] * s, this.rooms[room]!.h);
    this.stone.add({ x, z, r, hw: B[0] * s, hd: B[1] * s, y0: y - 0.1, y1: y + high, round: k === 'pillar' || k === 'tank' || k === 'urn' || k === 'statue' }); this.used.push({ x, z, r: Math.hypot(B[0], B[1]) * s * 0.9, room });
    if (B[2] * s > 0.8 && k !== 'urn') { const c = Math.cos(r), q = Math.sin(r), low = B[2] * s < 1.45; for (const [u, v] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) { const d = (u ? B[0] : B[1]) * s + 0.62, e = low ? 0 : (u ? B[1] : B[0]) * s * 0.75, px = u * d + v * e, pz = v * d + u * e; this.cover.push({ x: x + c * px + q * pz, y, z: z - q * px + c * pz, ax: -(c * u + q * v), az: -(-q * u + c * v), low }); } }
  }
  lampAt(x: number, y: number, z: number, room: number, k = 1, c?: readonly [number, number, number], bare = false) { this.lamps.push({ x, y, z, r: 13 * Math.sqrt(k), p: 6.5 * k, c: c ?? [-1, 0, 0], room, bare }); }

  // ---- Walls

  private shell(R: Rm) {
    const { rng, K } = this, y0 = R.y - R.pit, y1 = R.y + R.h, wild = this.D.sort === 'mine' ? 0.34 : 0; const holes = (s: number) => R.ways.map((w) => this.ways[w]!).filter((w) => (w.a === R.id ? w.side : w.side ^ 2) === s);
    // The floor, or what there is instead of one.
    if (!R.pit) this.box('floor', R.x, R.y - 1, R.y, R.z, R.hx + 0.3, R.hz + 0.3, R.id, { f: TOP, wild: wild * 0.25 }); else { this.box(R.shape === 'pool' ? 'floor' : 'dark', R.x, y0 - 1, y0, R.z, R.hx + 0.3, R.hz + 0.3, R.id, { f: TOP }); }
    this.box('roof', R.x, y1, y1 + 1, R.z, R.hx + 0.3, R.hz + 0.3, R.id, { f: UNDER, wild });
    for (let s = 0; s < 4; s++) {
      const [ux, uz] = D4[s]!, half = ux ? R.hz : R.hx, mid = ux ? R.z : R.x, far = (ux ? R.hx : R.hz) + OUT, f = s === 0 ? 2 : s === 1 ? 32 : s === 2 ? 1 : 16; let a = mid - half;
      const seg = (p: number, q: number, lo: number, hi: number) => { if (q - p > 0.02) this.box('wall', ux ? R.x + ux * far : (p + q) / 2, lo, hi, uz ? R.z + uz * far : (p + q) / 2, ux ? OUT : (q - p) / 2, uz ? OUT : (q - p) / 2, R.id, { f, wild }); };
      for (const w of holes(s).map((w) => ({ at: ux ? w.z0 : w.x0, w: w.w, h: w.h, W: w })).sort((p, q) => p.at - q.at)) { const y = w.W.a === R.id ? w.W.ya : w.W.yb; seg(a, w.at - w.w, y0, y1); seg(w.at - w.w, w.at + w.w, y + w.h, y1); if (R.pit) seg(w.at - w.w, w.at + w.w, y0, y - 0.02); a = w.at + w.w; this.prop('frame', ux ? R.x + ux * (far - OUT) : w.at, y, uz ? R.z + uz * (far - OUT) : w.at, facing(s ^ 2), R.id, { s: 1, n: w.w * 100 + Math.round(w.h * 10) / 100 }); }
      seg(a, mid + half, y0, y1);
    }
    if (R.cut) for (const [ex, ez] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const l = R.cut * Math.SQRT1_2, r = Math.atan2(-ex, -ez), d = 0.5; this.box('wall', R.x + ex * (R.hx - R.cut / 2) + ex * d * Math.SQRT1_2, y0, y1, R.z + ez * (R.hz - R.cut / 2) + ez * d * Math.SQRT1_2, l + 0.3, d, R.id, { r, f: 16, wild }); }
    if (R.shape === 'gulf') this.gulf(R); if (R.shape === 'pool') this.pool(R); if (R.shape === 'gallery' && R.h > 6.4) this.gallery(R); void rng; void K;
  }
  private doorsOf(R: Rm) { return R.ways.map((w) => { const W = this.ways[w]!, mine = W.a === R.id, s = mine ? W.side : W.side ^ 2; return { x: mine ? W.x0 : W.x1, z: mine ? W.z0 : W.z1, s, W }; }); }
  /** No floor, and a way across. */
  private gulf(R: Rm) {
    const p = 2.6 + this.rng.range(0, 1), y = R.y; this.box('floor', R.x, y - 0.9, y, R.z, p, p, R.id); this.box('dark', R.x, y - R.pit, y - 0.9, R.z, p * 0.55, p * 0.55, R.id);
    for (const q of this.doorsOf(R)) { const [ux, uz] = D4[q.s]!, w = Math.min(1.5, q.W.w), ox = ux ? 0 : q.x - R.x, oz = uz ? 0 : q.z - R.z, l = (ux ? R.hx : R.hz) - p; this.box('floor', R.x + ux * (p + l / 2) + ox, y - 0.5, y, R.z + uz * (p + l / 2) + oz, ux ? l / 2 : w, uz ? l / 2 : w, R.id);
      if (Math.abs(ox) + Math.abs(oz) > p - w) this.box('floor', R.x + ux * (p - w) + ox / 2, y - 0.5, y - 0.01, R.z + uz * (p - w) + oz / 2, ux ? w : Math.abs(ox) / 2 + w, uz ? w : Math.abs(oz) / 2 + w, R.id); this.used.push({ x: q.x, z: q.z, r: 2.5, room: R.id }); }
    for (const [ex, ez] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) this.lampAt(R.x + ex * R.hx * 0.6, y - R.pit + 3, R.z + ez * R.hz * 0.6, R.id, 0.5, undefined, true);
  }
  /** A tank to walk round, and across if somebody has let the water out. */
  private pool(R: Rm) {
    const e = 2.3, y = R.y; for (const s of [-1, 1]) { this.box('floor', R.x + s * (R.hx - e / 2), y - R.pit, y, R.z, e / 2 + 0.15, R.hz, R.id); this.box('floor', R.x, y - R.pit, y, R.z + s * (R.hz - e / 2), R.hx - e, e / 2 + 0.15, R.id); }
    const w = R.hx - e; if (this.rng.chance(0.6)) this.box('metal', R.x, y - 0.22, y, R.z, w, 0.9, R.id); const g = R.pit / 4.4; this.flight(R.x - w + 2.3, R.z + R.hz - e - 0.8, Math.PI / 2, 0.8, y - R.pit, g, 2.2, R.id);
  }
  /** Steps: up toward their own +Z from `y`, `g` metres a metre, `half` metres either way. */
  private flight(x: number, z: number, r: number, hw: number, y: number, g: number, half: number, room: number, m: Stuff = 'floor') {
    this.stone.add({ x, z, r, hw, hd: half, y0: y - 0.5, y1: y + g * half, g }); const n = Math.max(3, Math.round((g * half * 2) / 0.3)), s = Math.sin(r), c = Math.cos(r), d = half / n;
    for (let i = 0; i < n; i++) { const v = -half + d * (2 * i + 1), top = y + g * (v + half + d); this.slabs.push({ m, x: x + s * v, y: (y - 0.02 + top) / 2, z: z + c * v, hx: hw, hy: (top - y + 0.02) / 2, hz: d, r, f: ALL & ~UNDER, room }); }
  }
  /** A way along the wall, halfway up. */
  private gallery(R: Rm) {
    const up = Math.min(4.2, R.h - 2.9), ends = this.doorsOf(R).map((d) => d.s), s = [1, 3, 0, 2].find((q) => !ends.includes(q)) ?? 1, [ux, uz] = D4[s]!, deep = 2.5, half = ux ? R.hz : R.hx, far = ux ? R.hx : R.hz, y = R.y + up, len = half - R.cut * 0.7, cx = R.x + ux * (far - deep / 2), cz = R.z + uz * (far - deep / 2);
    this.box('floor', cx, y - 0.35, y, cz, ux ? deep / 2 : len, uz ? deep / 2 : len, R.id); const tx = uz ? 1 : 0, tz = ux ? 1 : 0, ex = cx - ux * (deep / 2 - 0.1), ez = cz - uz * (deep / 2 - 0.1), e = this.rng.chance(0.5) ? 1 : -1, hole = e * (len - 1.1);
    for (const [a, b] of [[-len, hole - 1], [hole + 1, len]] as const) if (b > a) this.box('trim', ex + tx * (a + b) / 2, y, y + 0.95, ez + tz * (a + b) / 2, ux ? 0.1 : (b - a) / 2, uz ? 0.1 : (b - a) / 2, R.id);
    for (let i = -1; i <= 1; i += 1) { const q = i * len * 0.66; if (Math.abs(q - hole) < 1.4) continue; this.prop('post', ex + tx * q, R.y, ez + tz * q, 0, R.id, { n: up }); this.stone.add({ x: ex + tx * q, z: ez + tz * q, hw: 0.22, y0: R.y, y1: y }); }
    if (this.rng.chance(0.45)) { const x = ex - ux * 1.05 + tx * hole, z = ez - uz * 1.05 + tz * hole, solid = this.stone.add({ x, z, hw: 1, y0: R.y - 0.3, y1: R.y + 0.08 }); this.lifts.push({ x, z, lo: R.y + 0.08, hi: y, half: 1, solid, room: R.id }); this.used.push({ x, z, r: 2.1, room: R.id }); this.thing('lift', x + tx * -e * 1.5, R.y, z + tz * -e * 1.5, 0, R.id, this.lifts.length - 1); }
    else { const run = up / 0.72 / 2, x = ex - ux * 0.75, z = ez - uz * 0.75, r = Math.atan2(tx * e, tz * e), mid = hole + e * 1 - e * (2 + run); this.flight(x + tx * mid, z + tz * mid, r, 0.75, R.y, 0.72, run, R.id); this.box('floor', x + tx * hole, y - 0.3, y, z + tz * hole, uz ? 1 : 0.8, uz ? 0.8 : 1, R.id); for (let k = -run; k <= run; k += 1.5) this.used.push({ x: x + tx * (mid + k), z: z + tz * (mid + k), r: 1.5, room: R.id }); for (let k = -run - 0.9; k <= run + 0.9; k += 1) this.steps.push({ x: x + tx * e * k + tx * mid, z: z + tz * e * k + tz * mid, y: R.y + clamp(0.72 * (k + run), 0, up), room: R.id }); this.steps.push({ x: cx + tx * hole, y, z: cz + tz * hole, room: R.id }); }
    for (let k = -len + 0.8; k <= len - 0.7; k += 2) this.steps.push({ x: cx + tx * k, y, z: cz + tz * k, room: R.id });
    for (let k = -len; k <= len; k += 2) this.used.push({ x: cx + tx * k, z: cz + tz * k, r: 1.7, room: R.id });
    this.thing('chest', cx - tx * e * (len - 1), y, cz - tz * e * (len - 1), facing(s ^ 2), R.id, 1); this.lampAt(cx, y + 2, cz, R.id, 0.8); this.ledge = { ...this.ledge, [R.id]: { x: cx, y, z: cz, tx, tz, len } };
  }
  private steps: { x: number; y: number; z: number; room: number }[] = [];
  private ledge: Record<number, { x: number; y: number; z: number; tx: number; tz: number; len: number }> = {};
  private passage(W: Way) {
    const along = W.side % 2, x = (W.x0 + W.x1) / 2, z = (W.z0 + W.z1) / 2, h = W.len / 2, [ux, uz] = D4[W.side]!, fall = W.yb - W.ya, g = fall / W.len, r = facing(W.side), lo = Math.min(W.ya, W.yb), hi = Math.max(W.ya, W.yb) + W.h, rm = W.a, wild = this.D.sort === 'mine' ? 0.26 : 0;
    if (Math.abs(fall) < 0.02) this.box('floor', x, W.ya - 1, W.ya, z, along ? W.w : h + 0.05, along ? h + 0.05 : W.w, rm, { f: TOP, wild: wild * 0.25 });
    else if (this.D.sort === 'mine' || Math.abs(g) < 0.1) { this.stone.add({ x, z, r, hw: W.w, hd: h + 0.05, y0: lo - 1, y1: (W.ya + W.yb) / 2, g }); this.slabs.push({ m: 'floor', x, y: (W.ya + W.yb) / 2 - 0.2, z, hx: W.w, hy: 0.2, hz: (h * Math.hypot(1, g)) + 0.1, r, rx: -Math.atan(g), f: TOP, room: rm, wild: wild * 0.25 }); }
    else { this.box('floor', x, lo - 1, lo, z, along ? W.w : h + 0.05, along ? h + 0.05 : W.w, rm, { f: TOP }); const up = fall > 0 ? r : r + Math.PI, run = Math.min(h - 0.15, Math.max(Math.abs(fall) / 0.6 / 2, Math.abs(fall) / 1.1)), hiEnd = fall > 0 ? 1 : -1, pad = h - run * 2 + h; void pad;
      // Steps in the middle, level at both ends.
      this.flight(x, z, up, W.w, lo, Math.abs(fall) / (run * 2), run, rm); const l = (h - run) / 2; if (l > 0.02) this.box('floor', x + ux * hiEnd * (run + l), lo, lo + Math.abs(fall), z + uz * hiEnd * (run + l), along ? W.w : l + 0.05, along ? l + 0.05 : W.w, rm, { f: TOP }); }
    this.box('roof', x, hi, hi + 1, z, along ? W.w + 0.4 : h, along ? h : W.w + 0.4, rm, { f: UNDER, wild });
    for (const e of [-1, 1]) this.box('wall', x + (along ? e * (W.w + 0.5) : 0), lo - 0.4, hi, z + (along ? 0 : e * (W.w + 0.5)), along ? 0.5 : h, along ? h : 0.5, rm, { f: along ? (e > 0 ? 2 : 1) : e > 0 ? 32 : 16, wild });
    // Lit from about the middle, all but those one is not meant to notice.
    if (!W.secret && W.len > 4.2) { const e = this.rng.chance(0.5) ? 1 : -1, lx = x + (along ? e * (W.w - 0.15) : 0), lz = z + (along ? 0 : e * (W.w - 0.15)); this.prop('lamp', lx, (W.ya + W.yb) / 2 + Math.min(2.2, W.h - 0.7), lz, along ? (e > 0 ? -Math.PI / 2 : Math.PI / 2) : e > 0 ? Math.PI : 0, rm); this.lampAt(lx - (along ? e * 0.3 : 0), (W.ya + W.yb) / 2 + Math.min(2.3, W.h - 0.6), lz - (along ? 0 : e * 0.3), rm, 0.55); }
    if (W.secret) { const s = this.stone.add({ x: W.x0 + ux * 0.3, z: W.z0 + uz * 0.3, r, hw: W.w, hd: 0.3, y0: W.ya - 0.2, y1: W.ya + W.h }); this.doors.push({ way: W.id, x: W.x0 + ux * 0.3, z: W.z0 + uz * 0.3, r: facing(W.side ^ 2), y: W.ya, w: W.w, h: W.h, solid: s }); }
    else if (W.len > 4.4 && Math.abs(fall) < 0.5 && this.rng.chance(0.3 + 0.5 * this.deep) && this.rooms[W.a]!.role !== 'landing') { const k = this.rng.pick(this.K.traps); W.trap = k; this.traps.push({ k, way: W.id, x, y: (W.ya + W.yb) / 2, z, r, len: Math.min(W.len - 1.6, 7), w: W.w, h: W.h, phase: this.rng.range(0, 4) }); }
    else if (this.D.sort === 'mine') for (let t = 1.6; t < W.len - 1; t += 2.7) this.prop('timber', W.x0 + ux * t, W.ya + g * t, W.z0 + uz * t, r, rm, { n: W.w * 100 + W.h });
    else if (this.D.sort === 'crypt') for (let t = 1.2; t < W.len - 1; t += 1.7) for (const e of [-1, 1]) this.prop('niche', W.x0 + ux * t + (along ? e * W.w : 0), W.ya + g * t, W.z0 + uz * t + (along ? 0 : e * W.w), along ? (e > 0 ? -Math.PI / 2 : Math.PI / 2) : e > 0 ? Math.PI : 0, rm);
  }

  // ---- What is in them

  /** Somewhere in a room with nothing on it, out of the way of anybody walking through. */
  private free(R: Rm, r: number, o: { wall?: boolean; go?: number; mid?: boolean } = {}): (Spot & { side: number }) | null {
    const { rng } = this, paths = this.doorsOf(R);
    for (let i = 0; i < (o.go ?? 26); i++) {
      let x: number, z: number, a: number, side = 0;
      if (o.wall) { side = rng.int(0, 3); const [ux, uz] = D4[side]!, half = (ux ? R.hz : R.hx) - R.cut - r, q = rng.range(-half, half); if (half < 0) continue; x = R.x + ux * (R.hx - r) + (uz ? q : 0); z = R.z + uz * (R.hz - r) + (ux ? q : 0); a = facing(side ^ 2); }
      else { x = R.x + rng.range(-1, 1) * (R.hx - r - 0.5); z = R.z + rng.range(-1, 1) * (R.hz - r - 0.5); a = rng.int(0, 3) * (Math.PI / 2); if (Math.abs(x - R.x) / R.hx + Math.abs(z - R.z) / R.hz > 2 - (R.cut * 1.1) / Math.min(R.hx, R.hz) - 0.1) continue; }
      if (this.used.some((u) => u.room === R.id && Math.hypot(u.x - x, u.z - z) < u.r + r + 0.25)) continue;
      const near = (px: number, pz: number, qx: number, qz: number) => { const dx = qx - px, dz = qz - pz, t = clamp(((x - px) * dx + (z - pz) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - px - dx * t, z - pz - dz * t); };
      if (!o.mid && paths.some((p) => near(p.x, p.z, R.x, R.z) < r * 0.7 + 1.15)) continue; if (paths.some((p) => Math.hypot(p.x - x, p.z - z) < r + p.W.w + 0.9)) continue;
      const f = this.stone.floor(x, R.y + 0.3, z); if (Math.abs(f - R.y) > 0.05 || [[r, 0], [-r, 0], [0, r], [0, -r]].some(([u, v]) => Math.abs(this.stone.floor(x + u! * 0.8, R.y + 0.3, z + v! * 0.8) - R.y) > 0.05)) continue;
      return { x, y: R.y, z, r: a, side };
    }
    return null;
  }
  private put(R: Rm, k: PropKind, o: { wall?: boolean; s?: number; n?: number; mid?: boolean; turn?: number } = {}) { const s = o.s ?? 1, B = BULK[k] ?? [0.4, 0.4, 1], p = this.free(R, (o.wall ? B[1] : Math.max(B[0], B[1])) * s + 0.05, o); if (!p) return null; if (o.wall && this.used.some((u) => u.room === R.id && Math.hypot(u.x - p.x, u.z - p.z) < u.r + B[0] * s)) return null; this.prop(k, p.x, p.y, p.z, p.r + (o.turn ?? 0), R.id, { s, n: o.n }); return p; }
  private furnish(R: Rm) {
    const { rng, D, n } = this, area = (R.hx * R.hz) / 50, some = (k: PropKind, m: number, o: Parameters<Draft['put']>[2] = {}) => { const c = Math.round(m * area * rng.range(0.6, 1.3)); for (let i = 0; i < c; i++) this.put(R, k, o); }, W = { wall: true };
    const pillars = (k: PropKind, s = 1) => { const ax = R.hz >= R.hx, L = (ax ? R.hz : R.hx) - Math.max(R.cut, 1.5), S = (ax ? R.hx : R.hz) * 0.56; if (S < 2.6) return; const m = Math.max(2, Math.round((L * 2) / 4.6)); for (let i = 0; i < m; i++) for (const e of [-1, 1]) { const t = -L + ((i + 0.5) / m) * 2 * L, x = R.x + (ax ? e * S : t), z = R.z + (ax ? t : e * S), rr = (BULK[k]?.[0] ?? 0.7) * s; if (this.used.some((u) => u.room === R.id && Math.hypot(u.x - x, u.z - z) < u.r + rr + 0.5) || this.doorsOf(R).some((d) => (D4[d.s]![0] ? Math.abs(z - d.z) : Math.abs(x - d.x)) < d.W.w + rr + 0.5)) continue; this.prop(k, x, R.y, z, rng.int(0, 3) * Math.PI / 2, R.id, { s, n: R.h }); } };
    const wet = R.shape === 'pool', open = !R.pit;
    if (R.role === 'landing' || R.role === 'bottom') { /* Kept clear. */ }
    else if (D.sort === 'hold') { if (open && R.hx > 6) pillars('pillar', 1.15); some('anvil', 0.6); some('crate', 0.9); if (rng.chance(0.5)) this.put(R, 'forge', W); some('statue', 0.5, W); some('table', 0.5); some('banner', 1.4, W); }
    else if (D.sort === 'bank') { if (R.hx > 7 && open) pillars('pillar', 0.72); some('safe', 1.6, W); some('counter', 0.7); some('desk', 0.5); some('safe', 0.7); some('statue', 0.3, W); }
    else if (D.sort === 'mine') { const odd = n / D.floors > 0.55; some('cart', 0.7); some('crate', 1); some('rubble', 1.2); some('crystal', odd ? 1.2 : 0.5); if (odd) { some('growth', 1.6); some('rib', 1.2, W); } else some('tent', 0.15); }
    else if (D.sort === 'crypt') { if (R.shape === 'nave') pillars('pillar', 0.6); some('tomb', 2, {}); some('urn', 2, W); some('niche', 4, W); some('statue', 0.5, W); some('candles', 1.2, W); some('bones', 1); }
    else if (D.sort === 'hulk') { some('bunk', 0.9, { ...W, turn: 0 }); some('machine', 0.7); some('crate', 1.3); some('seats', 0.7); some('hatch', 1.2, W); some('growth', 0.8); some('pipe', 1, W); }
    else if (D.sort === 'pumps') { some('pipe', 2, W); if (!wet) { some('machine', 1); some('tank', 0.7); some('crate', 0.7); some('growth', 0.4); } }
    else if (D.sort === 'works') { if (open && R.role === 'hall') this.belt(R); some('machine', 1.1); some('crate', 1.4); some('tank', 0.4, W); some('pipe', 0.8, W); some('hang', 0.8); }
    else if (D.sort === 'gaol') { some('bars', 2.4, W); some('bunk', 0.4, W); some('desk', 0.3); some('crate', 0.6); some('seats', 0.4); if (R.hx > 7 && open) pillars('pillar', 0.66); }
    else if (D.sort === 'library') { if (R.shape === 'maze') this.maze(R); else some('shelf', 1.2, {}); some('shelf', 1.6, W); some('desk', 0.9); some('candles', 0.5, W); some('statue', 0.2, W); }
    if (open && (R.role === 'hall' || R.role === 'down')) for (let i = 0; i < 2; i++) this.put(R, D.sort === 'crypt' ? 'tomb' : D.sort === 'library' ? 'desk' : D.sort === 'bank' ? 'counter' : 'crate');
  }
  /** Something nobody ordered, on its way to somewhere that is not there. */
  private belt(R: Rm) { const ax = R.hz >= R.hx, L = (ax ? R.hz : R.hx) - 1.2, e = this.rng.chance(0.5) ? 1 : -1, off = (ax ? R.hx : R.hz) * 0.5 * e, x = R.x + (ax ? off : 0), z = R.z + (ax ? 0 : off), r = (ax ? 0 : Math.PI / 2) + (this.rng.chance(0.5) ? Math.PI : 0), d = this.doorsOf(R).filter((q) => (ax ? q.s % 2 === 1 && Math.abs(q.x - x) < q.W.w + 1.1 : q.s % 2 === 0 && Math.abs(q.z - z) < q.W.w + 1.1)); if (d.length) return; this.stone.add({ x, z, r, hw: 0.95, hd: L, y0: R.y, y1: R.y + 0.5 }); this.prop('belt', x, R.y, z, r, R.id, { n: L }); this.belts.push({ x, z, r, hw: 0.95, hl: L, y: R.y + 0.5, room: R.id }); for (let k = -L; k <= L; k += 1.6) this.used.push({ x: x + (ax ? 0 : k), z: z + (ax ? k : 0), r: 1.1, room: R.id }); }
  /** Rows of shelves with gaps in them, and the gaps do not stay where they are. */
  private maze(R: Rm) {
    const ax = R.hz >= R.hx, L = ax ? R.hz : R.hx, S = ax ? R.hx : R.hz; for (let v = -L + 2.9; v <= L - 2.6; v += 3.1) { const gap = this.rng.range(-0.5, 0.5) * S, hole = 1.5; let u = -S + 1.7; for (; u < S - 1.6; u += 3.05) { const x = R.x + (ax ? u : v), z = R.z + (ax ? v : u); if (Math.abs(u - gap) < hole + 1.1 || this.doorsOf(R).some((d) => Math.hypot(d.x - x, d.z - z) < 3.4) || Math.hypot(x - R.x, z - R.z) < 1.7) continue; const r = ax ? 0 : Math.PI / 2; if (this.used.some((q) => q.room === R.id && Math.hypot(q.x - x, q.z - z) < q.r + 1.4)) continue; const step = this.rng.chance(0.5) ? 3.05 : -3.05, tx = x + (ax ? step : 0), tz = z + (ax ? 0 : step), solid = this.stone.add({ x, z, r, hw: 1.5, hd: 0.34, y0: R.y, y1: R.y + 3.1 }); if (this.rng.chance(0.4) && Math.abs(u + step) < S - 1.6 && !this.shelves.some((s) => Math.hypot(s.to[0] - tx, s.to[1] - tz) < 2.9 || Math.hypot(s.x - tx, s.z - tz) < 2.9)) this.shelves.push({ x, z, r, y: R.y, to: [tx, tz], solid, room: R.id }); else this.props.push({ k: 'shelf', x, y: R.y, z, r, s: 1, room: R.id, seed: this.rng.seed() }); this.used.push({ x, z, r: 1.4, room: R.id }); } }
    // Nowhere for one to go if somebody is there already.
    this.shelves = this.shelves.filter((s) => { if (!this.props.some((p) => p.k === 'shelf' && p.room === s.room && Math.hypot(p.x - s.to[0], p.z - s.to[1]) < 2.9)) return true; this.props.push({ k: 'shelf', x: s.x, y: s.y, z: s.z, r: s.r, s: 1, room: s.room, seed: this.rng.seed() }); return false; });
  }
  private light(R: Rm) {
    const { rng } = this, big = R.hx * R.hz, c = Math.max(2, Math.round(big / 26)), y = Math.min(2.5, R.h - 1);
    if (R.h > 6.5 && big > 40 && R.role !== 'landing' && R.role !== 'wonder') { this.prop('hang', R.x, R.y + R.h, R.z, rng.range(0, 3), R.id, { n: R.h - Math.min(R.h - 4.4, 3.6), s: 1.3 }); this.lampAt(R.x, R.y + Math.min(R.h - 4.4, 3.6) + 1, R.z, R.id, 1.5); }
    for (let i = 0; i < c; i++) { const s = (i + rng.int(0, 1)) & 3, [ux, uz] = D4[s]!, half = (ux ? R.hz : R.hx) - R.cut - 0.6; if (half < 0.2) continue; for (let t = 0; t < 8; t++) { const q = rng.range(-half, half), x = R.x + ux * R.hx + (uz ? q : 0), z = R.z + uz * R.hz + (ux ? q : 0); if (this.doorsOf(R).some((d) => d.s === s && Math.hypot(d.x - x, d.z - z) < d.W.w + 0.7) || this.lamps.some((l) => l.room === R.id && Math.hypot(l.x - x, l.z - z) < 3.5) || this.props.some((p) => p.room === R.id && BULK[p.k] && BULK[p.k]![2] > 2 && Math.hypot(p.x - x, p.z - z) < 1.7)) continue; this.prop('lamp', x - ux * 0.02, R.y + y, z - uz * 0.02, facing(s ^ 2), R.id); this.lampAt(x - ux * 0.35, R.y + y + 0.1, z - uz * 0.35, R.id, this.D.sort === 'hulk' && rng.chance(0.55) ? 0.5 : 0.85, this.D.sort === 'hulk' && this.lamps.at(-1)!.p < 9 && rng.chance(0.5) ? [1, 0.13, 0.05] : undefined); break; } }
  }
  private special(R: Rm) {
    const { rng, D } = this, c = { x: R.x, y: R.y, z: R.z }, side = this.doorsOf(R)[0]?.s ?? 1, [ux, uz] = D4[side]!, back = { x: R.x - ux * (R.hx - 1.5), z: R.z - uz * (R.hz - 1.5), r: facing(side) };
    if (R.role === 'cache') this.thing('hoard', back.x + ux * 0.2, c.y, back.z + uz * 0.2, back.r, R.id, 2);
    else if (R.role === 'wonder') { this.prop('wonder', c.x, c.y, c.z, facing(side), R.id, { n: this.n }); this.stone.add({ x: c.x, z: c.z, hw: 1.9, y0: c.y, y1: c.y + 1.3, round: true }); this.used.push({ ...c, r: 2.6, room: R.id }); this.thing('wonder', c.x + ux * 2.6, c.y, c.z + uz * 2.6, facing(side), R.id, this.n); this.lampAt(c.x, c.y + 4.2, c.z, R.id, 1.2, undefined, true); }
    else if (R.role === 'story') { this.thing(rng.chance(0.4) ? 'body' : 'note', back.x, c.y, back.z, back.r, R.id, rng.int(0, 99)); if (rng.chance(0.6)) { const p = this.free(R, 0.7, { wall: true }); if (p) this.thing('chest', p.x, p.y, p.z, p.r, R.id, 0); } }
    else if (R.role === 'store') for (let i = 0; i < 3; i++) { const p = this.free(R, 0.7, { wall: true }); if (p) this.thing('chest', p.x, p.y, p.z, p.r, R.id, 0); }
    else if (R.role === 'shop') { this.prop('counter', back.x + ux * 1.3, c.y, back.z + uz * 1.3, back.r, R.id); this.thing('keeper', back.x, c.y, back.z, back.r, R.id); this.lampAt(back.x + ux, c.y + 2.4, back.z + uz, R.id, 0.9, [1, 0.72, 0.4]); }
    else if (R.role === 'camp') { this.prop('fire', c.x, c.y, c.z, 0, R.id); this.stone.add({ x: c.x, z: c.z, hw: 0.7, y0: c.y, y1: c.y + 0.9, round: true }); this.thing('fire', c.x + ux * 1.4, c.y, c.z + uz * 1.4, facing(side), R.id); this.lampAt(c.x, c.y + 1, c.z, R.id, 1.6, [1, 0.5, 0.18]); for (let i = 0; i < 3; i++) this.put(R, 'tent', { wall: true }); }
    else if (R.role === 'captive') { this.prop('gate', back.x + ux * 0.9, c.y, back.z + uz * 0.9, back.r, R.id); this.thing('captive', back.x, c.y, back.z, back.r, R.id, this.D.captives.indexOf(this.n)); this.stone.add({ x: back.x + ux * 0.9, z: back.z + uz * 0.9, r: back.r, hw: 1.2, hd: 0.1, y0: c.y, y1: c.y + 2.4 }); }
    else if (R.role === 'rivals') this.thing('rivals', c.x, c.y, c.z, facing(side), R.id, this.D.rivals.indexOf(this.n));
    void D;
  }
  private peopleIt(R: Rm) {
    const { rng, D, n } = this, far = R.main ? R.deep : 0; if (!(R.role === 'hall' || R.role === 'down' || (R.role === 'rivals' && D.rivals[1] === n) || (R.role === 'captive') || (R.role === 'cache' && rng.chance(0.3)))) return; if (far < 2 && R.role === 'hall' && n === 1 && R.deep < 2) return;
    const base = 1.6 + (R.hx * R.hz) / 42 + n * 0.28 + this.deep * 1.1, count = clamp(Math.round(base * rng.range(0.75, 1.15)), 2, 8), kinds = MIX[D.sort], ledge = this.ledge[R.id];
    for (let i = 0; i < count; i++) {
      const k = rng.weighted(kinds.filter(([q]) => q !== 'brute' || this.deep > 0.34)), p = ledge && (k === 'shot' || k === 'crew') && i < 2 ? { x: ledge.x + ledge.tx * rng.range(-0.7, 0.7) * ledge.len, y: ledge.y, z: ledge.z + ledge.tz * rng.range(-0.7, 0.7) * ledge.len, r: 0 } : this.free(R, k === 'brute' ? 1.1 : 0.55, { mid: true, go: 40 }); if (!p) continue;
      this.foes.push({ k, x: p.x, y: p.y, z: p.z, r: rng.range(0, 6.28), room: R.id, seed: rng.seed(), n: i }); this.used.push({ x: p.x, z: p.z, r: k === 'mite' ? 0.5 : 1, room: R.id });
    }
  }

  // ---- All of it

  done(): Floor | null {
    const { rng, D, rooms, ways, last } = this, L = rooms[0]!; for (const R of rooms) this.shell(R); for (const w of ways) this.passage(w);
    const ends = this.doorsOf(L).map((d) => d.s), spare = [1, 0, 2, 3].filter((s) => !ends.includes(s)); if (!spare.length) return null; const wallSpot = (R: Rm, s: number, q: number, d = 1.1): Spot => { const [ux, uz] = D4[s]!; return { x: R.x + ux * (R.hx - d) + (uz ? q : 0), y: R.y, z: R.z + uz * (R.hz - d) + (ux ? q : 0), r: facing(s ^ 2) }; };
    const out = wallSpot(L, spare[0]!, spare[1] === undefined ? -1.9 : 0), up = spare[1] === undefined ? wallSpot(L, spare[0]!, 1.9) : wallSpot(L, spare[1]!, 0); this.prop('stairs', out.x, out.y, out.z, out.r, 0, { n: 0 }); if (this.n > 1) this.prop('stairs', up.x, up.y, up.z, up.r, 0, { n: 1 }); this.used.push({ ...out, r: 1.6, room: 0 }, { ...up, r: 1.6, room: 0 }); const o3 = D4[spare[0]!]!; this.lampAt(out.x - o3[0] * 0.6, out.y + 3.4, out.z - o3[1] * 0.6, 0, 1, [0.72, 0.86, 1], true);
    const E = this.chain.at(-1)!; let down: Spot | null = null;
    if (!last) { const used = this.doorsOf(E).map((d) => d.s), s = [0, 1, 2, 3].map((q) => (q + rng.int(0, 3)) & 3).find((q) => !used.includes(q)); if (s === undefined) return null; down = wallSpot(E, s, 0); this.prop('stairs', down.x, down.y, down.z, down.r, E.id, { n: 2 }); this.used.push({ ...down, r: 2.2, room: E.id }); const q = D4[s]!; this.lampAt(down.x - q[0] * 0.8, down.y + 3, down.z - q[1] * 0.8, E.id, 0.9, undefined, true); }
    else { const st: Spot[] = []; for (let i = 0; i < 4 && st.length < 3; i++) { const s = (this.doorsOf(E)[0]!.s + 1 + i) & 3; if (this.doorsOf(E).some((d) => d.s === s) && i < 3) { st.push(wallSpot(E, s, 6.2 * (i & 1 ? 1 : -1), 1)); continue; } st.push(wallSpot(E, s, 0, 1)); } this.bottom = { x: E.x, y: E.y, z: E.z, r: Math.min(E.hx, E.hz), stations: st }; st.forEach((q, i) => { this.thing('crank', q.x, q.y, q.z, q.r, E.id, i); this.used.push({ ...q, r: 1.6, room: E.id }); }); this.used.push({ x: E.x, z: E.z, r: 5, room: E.id }); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + rng.range(0, 0.4), x = E.x + Math.cos(a) * 8.2, z = E.z + Math.sin(a) * 8.2; if (this.doorsOf(E).some((d) => Math.hypot(d.x - x, d.z - z) < 4.5)) continue; this.prop(D.sort === 'library' ? 'desk' : D.sort === 'bank' ? 'counter' : D.sort === 'crypt' ? 'tomb' : 'crate', x, E.y, z, -a, E.id, { s: 1.15 }); } }
    for (const R of rooms) this.special(R); for (const R of rooms) { this.furnish(R); this.light(R); }
    for (const R of rooms) this.peopleIt(R);
    if (D.sort === 'pumps') { const R = rng.pick(rooms.filter((r) => !r.pit && r.role !== 'bottom' && r.role !== 'cache')), p = this.free(R, 0.8, { wall: true, go: 60 }); if (!p) { WHY.nowheel = (WHY.nowheel ?? 0) + 1; return null; } this.thing('wheel', p.x, p.y, p.z, p.r, R.id); }
    if (D.sort === 'crypt') for (const R of rooms) if (R.role !== 'landing' && R.role !== 'cache' && R.role !== 'camp') { const p = this.free(R, 0.5, { wall: true, go: 60 }); if (p) { this.prop('candles', p.x, p.y, p.z, p.r, R.id, { n: 1, s: 1.3 }); this.thing('sconce', p.x, p.y, p.z, p.r, R.id); } }
    // A few things worth opening on the way.
    for (const R of this.chain.slice(1, -1)) if (!R.pit && rng.chance(0.5)) { const p = this.free(R, 0.7, { wall: true }); if (p) this.thing('chest', p.x, p.y, p.z, p.r, R.id, 0); }
    const nodes = this.net(), top: Spot = { x: L.x + (up.x - L.x) * 0.35, y: L.y, z: L.z + (up.z - L.z) * 0.35, r: 0 }; const first = this.doorsOf(L)[0]!; top.r = Math.atan2(first.x - top.x, first.z - top.z);
    // Everything can be walked to, or it is done again.
    const seen = new Set([0]); for (const i of seen) for (const j of nodes[i]!.to) seen.add(j); if (rooms.some((R) => !nodes.some((q, i) => q.hall === R.id && seen.has(i)))) { WHY.room = (WHY.room ?? 0) + 1; return null; } const by = nodes.filter((_, i) => seen.has(i)), lifted = new Set(this.lifts.map((l) => l.room));
    this.things = this.things.filter((t) => (t.k !== 'chest' && t.k !== 'note' && t.k !== 'body') || (t.n === 1 && lifted.has(t.room)) || by.some((q) => Math.hypot(q.pos[0] - t.x, q.pos[2] - t.z) < 2.6 && Math.abs(q.pos[1] - t.y) < 0.8)); if (this.things.some((t) => t.k !== 'chest' && !by.some((q) => Math.hypot(q.pos[0] - t.x, q.pos[2] - t.z) < 3.4))) { const t = this.things.find((t) => t.k !== 'chest' && !by.some((q) => Math.hypot(q.pos[0] - t.x, q.pos[2] - t.z) < 3.4))!; WHY[t.k] = (WHY[t.k] ?? 0) + 1; return null; }
    return { delve: D, n: this.n, last, stone: this.stone, rooms, ways, slabs: this.slabs, props: this.props, lamps: this.lamps, things: this.things, foes: this.foes, traps: this.traps, nodes, cover: this.cover.filter((c) => Math.abs(this.stone.floor(c.x, c.y + 0.3, c.z) - c.y) < 0.2 && !this.stone.blocked(c.x, c.y + 0.9, c.z, 0.3)), top, out, up, down, lifts: this.lifts, doors: this.doors, belts: this.belts, water: D.sort === 'pumps' || rooms.some((r) => r.shape === 'pool') ? 0.55 : null, shelves: this.shelves, bottom: this.bottom };
  }
  /** Spots to walk between, and which can be walked between without thinking. */
  private net(): Node[] {
    const N: Node[] = [], S = this.stone, add = (x: number, y: number, z: number, hall: number) => { const f = S.floor(x, y + 0.5, z); if (Math.abs(f - y) > 0.7 || S.blocked(x, f + 0.9, z, 0.42)) return; N.push({ pos: [x, f, z], to: [], hall, door: 0 }); };
    for (const d of this.doors) d.solid.off = true;
    for (const R of this.rooms) { const c = [R.x, R.z] as const, n0 = N.length; add(R.x, R.y, R.z, R.id); for (const d of this.doorsOf(R)) { const [ux, uz] = D4[d.s]!; add(d.x - ux * 1.3, R.y, d.z - uz * 1.3, R.id); if (R.pit) for (const t of [0.35, 0.7]) add(d.x + (c[0] - d.x) * t, R.y, d.z + (c[1] - d.z) * t, R.id); } if (R.shape === 'pool') { const a = R.hx - 1.15, b = R.hz - 1.15; for (const e of [-1, 1]) { for (let q = -a; q <= a + 0.01; q += (a * 2) / Math.ceil((a * 2) / 2.6)) add(R.x + q, R.y, R.z + e * b, R.id); for (let q = -b; q <= b + 0.01; q += (b * 2) / Math.ceil((b * 2) / 2.6)) add(R.x + e * a, R.y, R.z + q, R.id); } }
      const st = Math.max(2.2, Math.min(3.4, R.hx / 2.4)); for (let x = -R.hx + 1.3; x <= R.hx - 1.2; x += st) for (let z = -R.hz + 1.3; z <= R.hz - 1.2; z += st) if (Math.abs(x) / R.hx + Math.abs(z) / R.hz < 2 - R.cut / Math.min(R.hx, R.hz)) add(R.x + x, R.y, R.z + z, R.id); if (N.length === n0) add(R.x + 2.3, R.y, R.z, R.id); }
    for (const t of this.things) add(t.x + Math.sin(t.r) * 1.1, t.y, t.z + Math.cos(t.r) * 1.1, t.room); for (const q of this.steps) { const f = S.floor(q.x, q.y + 0.4, q.z); if (f > -1e5) N.push({ pos: [q.x, f, q.z], to: [], hall: q.room, door: 0 }); }
    for (const w of this.ways) { const [ux, uz] = D4[w.side]!, m = Math.max(2, Math.ceil(w.len / 2.6)); for (let i = 0; i <= m; i++) { const t = i / m, e = clamp(w.len * t, 0.3, w.len - 0.3), x = w.x0 + ux * e, z = w.z0 + uz * e, f = S.floor(x, Math.max(w.ya, w.yb) + 0.3, z, 0.1); N.push({ pos: [x, f > -1e5 ? f : w.ya, z], to: [], hall: t < 0.5 ? w.a : w.b, door: 0 }); } }
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const a = N[i]!.pos, b = N[j]!.pos, d = Math.hypot(a[0] - b[0], a[2] - b[2]); if (d > 5.2 || d < 0.05 || Math.abs(a[1] - b[1]) > d + 0.4 || !walkable(S, a, b)) continue; N[i]!.to.push(j); N[j]!.to.push(i); }
    for (const d of this.doors) d.solid.off = false; return N;
  }
}
/** Whether somebody can go straight from one spot to another on their feet. */
export function walkable(S: Masonry, a: readonly [number, number, number], b: readonly [number, number, number], wide = 0.34): boolean {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(l / 0.5)); let y = a[1];
  for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, f = S.floor(x, y + 0.2, z); if (Math.abs(f - y) > 0.62) return false; y = f; if (S.blocked(x, y + 1, z, wide)) return false; }
  return Math.abs(y - b[1]) < 0.8;
}
/** Who lives there. */
export const MIX: Record<Sort, readonly (readonly [FoeKind, number])[]> = {
  hold: [['rush', 4], ['shot', 3], ['brute', 1.5]], bank: [['rush', 4], ['shot', 3], ['mite', 3], ['brute', 1]], mine: [['bug', 10]], crypt: [['rush', 7], ['brute', 1.4]], hulk: [['crew', 5], ['mite', 3], ['shot', 2]], pumps: [['mite', 3], ['rush', 3], ['shot', 2]], works: [['rush', 3], ['shot', 4], ['mite', 2], ['brute', 1.4]], gaol: [['shot', 4], ['rush', 3], ['brute', 2]], library: [['mite', 7], ['shot', 3], ['brute', 1]],
};
