import { Rng, hash32 } from '../core/rng';

/**
 * A station on the bed of the sea: a glass hall with rooms round it, and a pool in the floor of one of them to come up through.
 * The pool room is a storey higher than the rest, since that is where the water stops when nobody is pumping. Rules and places
 * only, metres of the deck: y 0 is the floor of the pool room. Pure.
 */
export type DomeMood = 'kept' | 'flooded' | 'old';
export type RoomKind = 'pool' | 'hall' | 'pump' | 'store' | 'quarters' | 'control' | 'lab' | 'strong';
export const DOWN = -2.4, FLOOD = -0.22, NARROW = 1.15, TALLEST = 2.5;
export interface DomeRoom { k: RoomKind; x: number; z: number; r: number; y: number; h: number; /** Which way the hall is from here. */ a: number }
export interface Link { a: number; b: number; x0: number; z0: number; x1: number; z1: number; /** Where the door is, and its turn. */ dx: number; dz: number; dr: number; /** The way up to the pool has no door. */ door: boolean }
export interface DomePlan {
  mood: DomeMood; rooms: DomeRoom[]; links: Link[]; R: number;
  /** Things to use: room, and where in it. */ spots: { k: string; room: number; x: number; y: number; z: number; r: number; n: number }[]; pool: { x: number; z: number; r: number };
  puzzle: Flood; job: 'floats' | 'cores' | 'nets'; people: number;
}

/** The state of the water. Rooms are wet or dry, doors open or shut, holes open or mended. */
export class Flood {
  wet: boolean[]; open: boolean[]; leak: boolean[]; running = false; power = false; plates: number;
  constructor(readonly n: number, readonly links: readonly { a: number; b: number; door: boolean }[], readonly pump: number, readonly goals: readonly number[], leaks: readonly number[], plates: number, wet = true) {
    this.wet = Array.from({ length: n }, (_, i) => wet && i > 0); this.open = links.map((l, i) => !l.door || (hash32(n, i, pump, plates) & 1) === 1); this.leak = this.wet.map((_, i) => leaks.includes(i)); this.plates = plates;
  }
  /** Every room that a room shares its water with. The pool room keeps its own. */
  with(k: number): Set<number> { const s = new Set([k]); for (const i of s) this.links.forEach((l, j) => { if (!this.open[j]) return; const o = l.a === i ? l.b : l.b === i ? l.a : -1; if (o > 0 && i > 0) s.add(o); }); return s; }
  /** Whether what the pump is joined to can be got dry at all. */
  get holds() { return [...this.with(this.pump)].every((i) => !this.leak[i]); }
  /** Lets the water go where it wants to. Which rooms changed. */
  settle(): number[] {
    const was = [...this.wet];
    for (let i = 1; i < this.n; i++) if (this.leak[i]) for (const j of this.with(i)) this.wet[j] = true;
    // Water in one of them is water in all of them, until somebody pumps it.
    for (let i = 1; i < this.n; i++) if (this.wet[i]) for (const j of this.with(i)) this.wet[j] = true;
    if (this.running && this.power && this.holds) for (const j of this.with(this.pump)) this.wet[j] = false;
    return this.wet.flatMap((w, i) => (w !== was[i] ? [i] : []));
  }
  door(j: number) { if (!this.links[j]!.door) return []; this.open[j] = !this.open[j]; return this.settle(); }
  mend(i: number) { if (!this.leak[i] || this.plates < 1) return []; this.plates--; this.leak[i] = false; return this.settle(); }
  start() { this.running = this.power; return this.settle(); }
  get done() { return this.goals.every((g) => !this.wet[g]); }
  get key() { return `${this.wet.map(Number).join('')}${this.open.map(Number).join('')}${this.leak.map(Number).join('')}${+this.running}`; }
  copy(): Flood { const f = Object.assign(Object.create(Flood.prototype) as Flood, this); f.wet = [...this.wet]; f.open = [...this.open]; f.leak = [...this.leak]; return f; }
  /** The shortest way to have it dry: doors as numbers, mends as 100 and up, the pump as -1. Null if there is none. */
  way(): number[] | null {
    const s = this.copy(); s.power = true; const seen = new Set([s.key]); let edge: { f: Flood; path: number[] }[] = [{ f: s, path: [] }];
    for (let depth = 0; depth < 11 && edge.length; depth++) {
      const next: typeof edge = [];
      for (const e of edge) {
        if (e.f.done) return e.path;
        const go = (id: number, fn: (f: Flood) => void) => { const f = e.f.copy(); fn(f); if (!seen.has(f.key)) { seen.add(f.key); next.push({ f, path: [...e.path, id] }); } };
        if (!e.f.running) go(-1, (f) => f.start()); this.links.forEach((l, j) => { if (l.door) go(j, (f) => f.door(j)); }); e.f.leak.forEach((l, i) => { if (l && e.f.plates > 0) go(100 + i, (f) => f.mend(i)); });
      }
      edge = next;
    }
    return edge.find((e) => e.f.done)?.path ?? null;
  }
}

export const moodOf = (seed: number, tier: number): DomeMood => new Rng(hash32(seed, 0xd03e)).weighted([['kept', tier > 2 ? 2 : 4], ['flooded', 3.4], ['old', tier > 1 ? 2.6 : 1.2]] as const) as DomeMood;
export function planDome(o: { seed: number; tier: 1 | 2 | 3; mood?: DomeMood }): DomePlan {
  const r = new Rng(hash32(o.seed, 0xd0e1)), mood = o.mood ?? moodOf(o.seed, o.tier), R = 8, out: RoomKind[] = ['pool', 'pump', 'store', 'quarters', 'control', ...(o.tier > 1 ? ['strong' as const] : ['lab' as const])], rooms: DomeRoom[] = [{ k: 'pool', x: 0, z: 0, r: 5, y: 0, h: 3.3, a: 0 }, { k: 'hall', x: 0, z: 0, r: R, y: DOWN, h: 6.4, a: 0 }], links: Link[] = [];
  const rest = out.slice(1); for (let i = rest.length - 1; i > 0; i--) { const j = r.int(0, i); [rest[i], rest[j]] = [rest[j]!, rest[i]!]; }
  const put = (k: RoomKind, slot: number) => {
    const a = Math.PI / 2 + (slot / 6) * Math.PI * 2, rad = k === 'pool' ? 5 : 4.3, gap = k === 'pool' ? 7.4 : 3.4, d = R + rad + gap - 0.7, x = Math.cos(a) * d, z = Math.sin(a) * d, i = k === 'pool' ? 0 : rooms.length;
    const q: DomeRoom = { k, x, z, r: rad, y: k === 'pool' ? 0 : DOWN, h: k === 'pool' ? 3.3 : 3, a: a + Math.PI }; if (i) rooms.push(q); else rooms[0] = q;
    const u = R - 1.4, v = d - rad + 1.4, m = (R + d - rad) / 2; links.push({ a: 1, b: i, x0: Math.cos(a) * u, z0: Math.sin(a) * u, x1: Math.cos(a) * v, z1: Math.sin(a) * v, dx: Math.cos(a) * m, dz: Math.sin(a) * m, dr: Math.PI / 2 - a, door: k !== 'pool' }); return i;
  };
  put('pool', 0); rest.forEach((k, i) => put(k, i + 1));
  // Round the outside from one room to the next, once or twice, so that there is more than one way to be wrong.
  for (let n = 0; n < Math.min(2, o.tier); n++) { const i = n === 0 ? r.int(2, 3) : r.int(4, 5), p = rooms[i]!, q = rooms[i + 1]; if (!q) continue; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; links.push({ a: i, b: i + 1, x0: p.x + ux * (p.r - 1.4), z0: p.z + uz * (p.r - 1.4), x1: q.x - ux * (q.r - 1.4), z1: q.z - uz * (q.r - 1.4), dx: (p.x + q.x) / 2, dz: (p.z + q.z) / 2, dr: Math.PI / 2 - Math.atan2(uz, ux), door: true }); }
  const of = (k: RoomKind) => rooms.findIndex((q) => q.k === k), goals = [of('control'), ...(of('strong') >= 0 ? [of('strong')] : [])], pump = of('pump'), can = rooms.map((_, i) => i).filter((i) => i > 1 && i !== pump), n = Math.min(3, 1 + o.tier);
  // Which holes there are, tried until it is a puzzle and has an answer.
  let puzzle: Flood | null = null;
  for (let k = 0; k < 40 && !puzzle && mood === 'flooded'; k++) { const bag = [...can], leaks = Array.from({ length: n }, () => bag.splice(r.int(0, bag.length - 1), 1)[0]!), must = leaks.filter((l) => goals.includes(l)).length, f = new Flood(rooms.length, links, pump, goals, leaks, Math.max(1, must)); f.links.forEach((l, j) => { if (l.door) f.open[j] = r.chance(0.6); }); f.settle(); const w = f.way(); if (w && w.length >= 2 + o.tier) puzzle = f; }
  puzzle ??= new Flood(rooms.length, links, pump, goals, [of('store')], 1);
  const spots: DomePlan['spots'] = [], spot = (k: string, room: number, along: number, out1: number, n = 0) => { const q = rooms[room]!, a = q.a + Math.PI + along; spots.push({ k, room, x: q.x + Math.cos(a) * out1, y: q.y, z: q.z + Math.sin(a) * out1, r: -Math.PI / 2 - a, n }); };
  spot('pump', pump, 0, 2.3); spot('cell', of('quarters'), 0.95, 3.2); spot('plates', of('store'), -0.8, 3.2); spot('console', of('control'), 0, 3.1); spot('logs', of('quarters'), -0.55, 3.3);
  for (let i = 0; i < 2 + (o.tier > 2 ? 1 : 0); i++) spot('crate', of('store'), 0.35 + i * 0.62, 3.2, i);
  spot('locker', of('quarters'), 0.2, 3.35, 0); if (of('lab') >= 0) spot('locker', of('lab'), 0.4, 3.3, 1); if (of('strong') >= 0) spot('hoard', of('strong'), 0, 2.9);
  // The holes are in the wall away from the door, where the sea can lean on it.
  puzzle.leak.forEach((l, i) => { if (l) spot('leak', i, i % 2 ? 1.45 : -1.45, rooms[i]!.r - 0.35, i); });
  return { mood, rooms, links, R, spots, pool: { x: rooms[0]!.x, z: rooms[0]!.z, r: 1.9 }, puzzle, job: r.pick(['floats', 'cores', 'nets'] as const), people: 2 + (o.tier > 1 ? 1 : 0) };
}

// ---- What is solid about it

const slab = (l: Link, x: number, z: number, w: number): number => { const dx = l.x1 - l.x0, dz = l.z1 - l.z0, L = Math.hypot(dx, dz), u = ((x - l.x0) * dx + (z - l.z0) * dz) / L, v = ((x - l.x0) * dz - (z - l.z0) * dx) / L, a = Math.max(-u, u - L), b = Math.abs(v) - w; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };
/** Under 0 with air (or water) round it: metres to the nearest wall. `shut` are the doors that are. */
export function openIn(p: DomePlan, x: number, z: number, shut?: (link: number) => boolean): number {
  let d = 1e9; for (const q of p.rooms) d = Math.min(d, Math.hypot(x - q.x, z - q.z) - q.r); for (const l of p.links) d = Math.min(d, slab(l, x, z, NARROW));
  if (shut) p.links.forEach((l, i) => { if (!l.door || !shut(i)) return; const c = Math.cos(l.dr), s = Math.sin(l.dr), a = x - l.dx, b = z - l.dz, u = Math.abs(c * a - s * b) - NARROW - 0.1, v = Math.abs(s * a + c * b) - 0.12; d = Math.max(d, -(u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v))); });
  return d;
}
export const roomAt = (p: DomePlan, x: number, z: number): number => p.rooms.findIndex((q) => Math.hypot(x - q.x, z - q.z) < q.r);
/** Which water somebody is standing in: the room, or whichever side of the door in a passage. */
export function waterAt(p: DomePlan, x: number, z: number): number { const k = roomAt(p, x, z); if (k >= 0) return k; let best = 1, d = 1e9; for (const l of p.links) if (slab(l, x, z, NARROW + 0.3) < 0.1) { const A = p.rooms[l.a]!, B = p.rooms[l.b]!, near = l.door ? Math.hypot(x - A.x, z - A.z) - A.r < Math.hypot(x - B.x, z - B.z) - B.r : true, q = slab(l, x, z, NARROW); if (q < d) { d = q; best = near ? l.a : l.b; } } return best; }
export function floorIn(p: DomePlan, x: number, z: number): number {
  const k = roomAt(p, x, z); if (k >= 0) return p.rooms[k]!.y;
  // The one passage that climbs is the one to the pool.
  const l = p.links[0]!, dx = l.x1 - l.x0, dz = l.z1 - l.z0, L = Math.hypot(dx, dz); if (slab(l, x, z, NARROW + 0.2) > 0.05) return DOWN;
  const u = ((x - l.x0) * dx + (z - l.z0) * dz) / L, a = 1.65, b = L - 1.65; return DOWN * (1 - Math.max(0, Math.min(1, (u - a) / (b - a))));
}
export function roofIn(p: DomePlan, x: number, z: number): number {
  const k = roomAt(p, x, z); if (k < 0) return floorIn(p, x, z) + TALLEST;
  const q = p.rooms[k]!, d = Math.hypot(x - q.x, z - q.z) / q.r; return k === 1 ? q.y + 2.6 + (q.h - 2.6) * Math.sqrt(Math.max(0, 1 - d * d)) : q.y + q.h;
}
