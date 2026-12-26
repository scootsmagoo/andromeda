import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import type { GuardRank } from '../universe/smallarms';
import type { ShipClass } from './hulls';
import { furnish } from './prize-rooms';
import { Solids, type Solid } from './prize-solid';

/** Where everything is aboard somebody else's ship: rooms, doors, furniture and the ways between them. No drawing here, so it can be tested without a screen. Nose -Z, deck at y 0. */

export type RoomKind = 'airlock' | 'cabin' | 'corridor' | 'hold' | 'ore' | 'galley' | 'bunks' | 'engine' | 'cockpit' | 'armoury' | 'stores' | 'ops' | 'medbay' | 'office' | 'quarters' | 'lobby' | 'bridge';
export type Side = 'n' | 's' | 'e' | 'w';
export interface Room { i: number; kind: RoomKind; name: string; x0: number; x1: number; z0: number; z1: number; y: number; h: number; /** Front wall is a window. */ front: boolean; /** Height of the side galleries, if any. */ upper: number }
/** A way through a wall. `ax` is the way you walk; `open` 0 shut to 1. An arch has no leaves. */
export interface Door { i: number; a: Room; b: Room; ax: 'x' | 'z'; x: number; z: number; y: number; w: number; h: number; arch: boolean; open: number; leaves: Solid[] }
export interface Pane { room: Room; side: Side; /** Along the wall, in ship axes. */ at: number; w: number; sill: number; top: number }
/** Something standing in a room. Faces +Z before `q` quarter turns about +Y. `w` across, `d` deep, before turning. */
export interface Piece { t: string; room: Room; x: number; y: number; z: number; q: number; w: number; d: number; h: number; s: number; solids: Solid[]; must: boolean; keep: Rect[] }
export type CrateKind = 'cargo' | 'locker' | 'safe' | 'arms';
export interface Crate { pos: THREE.Vector3; face: THREE.Vector3; at: THREE.Vector3; kind: CrateKind; open: boolean; room: string; piece: Piece }
export interface Spawn { pos: THREE.Vector3; face: THREE.Vector3; room: string; rank: GuardRank }
export interface Cover { pos: THREE.Vector3; low: boolean; /** From the spot towards what shields it. */ away: THREE.Vector3; /** Nearest navigation node with a clear line to it. */ node: number }
export interface Node { pos: THREE.Vector3; to: number[]; room: number }
export interface Stand { pos: THREE.Vector3; face: THREE.Vector3 }
interface Rect { x0: number; x1: number; z0: number; z1: number; y: number }

/** A plan somebody drew by hand: the rooms, then everything in them. Used for the player's own ships. */
export interface Drawn { layout(p: Plan): void; furnish(p: Plan): void }

export const WALL = 0.3, RAIL = 1.05, UPPER = 2.7;
/** Body widths: what the navigation keeps clear, and what furniture must leave at doors. */
const LANE = 0.43;
export const SPAWNS: Record<ShipClass, GuardRank[]> = {
  interceptor: [], shuttle: ['captain', 'hand'], courier: ['captain', 'hand', 'guard'], gunship: ['captain', 'guard', 'guard', 'guard', 'heavy', 'hand'], freighter: ['captain', 'hand', 'hand', 'guard', 'hand', 'heavy'],
  hauler: ['captain', 'hand', 'hand', 'guard', 'hand', 'guard', 'heavy'], barge: ['captain', 'hand', 'hand', 'heavy'], capital: ['captain', 'guard', 'guard', 'guard', 'guard', 'heavy', 'heavy', 'hand', 'hand', 'guard', 'hand', 'guard'],
};
export const boardable = (cls: ShipClass) => cls !== 'interceptor';
const QUARTER: Record<Side, number> = { n: 0, w: 1, s: 2, e: 3 };
const turn = (q: number) => [Math.sin((q * Math.PI) / 2), Math.cos((q * Math.PI) / 2)].map(Math.round) as [number, number];

export class Plan {
  readonly rooms: Room[] = [];
  readonly doors: Door[] = [];
  readonly panes: Pane[] = [];
  readonly solids = new Solids();
  pieces: Piece[] = [];
  crates: Crate[] = [];
  spawns: Spawn[] = [];
  cover: Cover[] = [];
  nodes: Node[] = [];
  /** Lines the ordinary crew stroll along, or stand at the start of. */
  walks: { pos: THREE.Vector3; dir: THREE.Vector3; length: number }[] = [];
  airlock!: Stand;
  seat!: Stand & { eye: THREE.Vector3 };
  readonly rng: Rng;
  /** Stairs and other places the navigation must know about. */
  readonly ways: THREE.Vector3[] = [];
  /** Stretches of wall, in ship axes, kept plain because something hangs or stands there, and how high it reaches. */
  readonly bare: { room: Room; side: Side; a: number; b: number; y0: number; y1: number }[] = [];
  private keeps: Rect[] = [];

  constructor(readonly cls: ShipClass, readonly pirate: boolean, readonly seed: number, drawn?: Drawn) {
    this.rng = new Rng(hash32(seed, 0x9147, cls.length));
    if (drawn) drawn.layout(this); else layouts[cls]?.(this);
    if (!this.rooms.length) throw new Error(`Nobody can walk about in a ${cls}`);
    this.walls();
    if (drawn) drawn.furnish(this); else for (const r of this.rooms) furnish(this, r);
    this.solids.sort();
    const lock = this.rooms.find((r) => r.kind === 'airlock')!;
    this.airlock = { pos: V((lock.x0 + lock.x1) / 2 - 0.1, lock.y, (lock.z0 + lock.z1) / 2), face: V(1, 0, 0) };
    this.route();
    this.hide();
    if (!drawn) this.post();
    this.stroll();
  }

  // ------------------------------------------------------------ making rooms

  room(kind: RoomKind, name: string, x0: number, x1: number, z0: number, z1: number, h: number, o: { y?: number; front?: boolean; upper?: number } = {}): Room {
    const r: Room = { i: this.rooms.length, kind, name, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0, z1, h, y: o.y ?? 0, front: o.front ?? false, upper: o.upper ?? 0 };
    this.rooms.push(r);
    return r;
  }
  /** A door in the wall two rooms share. `at` runs along the wall, in ship axes. */
  door(a: Room, b: Room, at?: number, w = 1.5, arch = false): Door {
    const ax = Math.abs(a.x1 + WALL - b.x0) < 0.01 || Math.abs(b.x1 + WALL - a.x0) < 0.01 ? 'x' : 'z';
    const [lo, hi] = ax === 'x' ? [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)] : [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)];
    const m = Math.max(lo + w / 2 + 0.2, Math.min(hi - w / 2 - 0.2, at ?? (lo + hi) / 2));
    const gap = ax === 'x' ? (a.x0 < b.x0 ? a.x1 : b.x1) + WALL / 2 : (a.z0 < b.z0 ? a.z1 : b.z1) + WALL / 2;
    const d: Door = { i: this.doors.length, a, b, ax, x: ax === 'x' ? gap : m, z: ax === 'x' ? m : gap, y: Math.max(a.y, b.y), w, h: 2.15, arch, open: arch ? 1 : 0, leaves: [] };
    this.doors.push(d);
    return d;
  }
  pane(room: Room, side: Side, at: number, w: number, sill = 1.05, top = 1.95) { this.panes.push({ room, side, at, w, sill, top }); }

  /** Holes cut in one side of a room, as spans along the wall. */
  holes(r: Room, side: Side): { a: number; b: number; y0: number; y1: number; glass: boolean }[] {
    const out: { a: number; b: number; y0: number; y1: number; glass: boolean }[] = [], along = side === 'e' || side === 'w' ? 'x' : 'z';
    for (const d of this.doors) {
      if ((d.a !== r && d.b !== r) || d.ax !== along) continue;
      const c = along === 'x' ? d.x : d.z, mine = side === 'e' ? r.x1 : side === 'w' ? r.x0 : side === 's' ? r.z1 : r.z0;
      if (Math.abs(c - mine) > WALL) continue;
      const m = along === 'x' ? d.z : d.x;
      out.push({ a: m - d.w / 2, b: m + d.w / 2, y0: d.y - r.y, y1: d.y - r.y + d.h, glass: false });
    }
    for (const p of this.panes) if (p.room === r && p.side === side) out.push({ a: p.at - p.w / 2, b: p.at + p.w / 2, y0: p.sill, y1: p.top, glass: true });
    return out.sort((p, q) => p.a - q.a);
  }

  private walls() {
    const S = this.solids, T = WALL;
    for (const r of this.rooms) {
      S.add(r.x0 - 0.02, r.x1 + 0.02, r.y - 0.4, r.y, r.z0 - 0.02, r.z1 + 0.02);
      S.add(r.x0 - T, r.x1 + T, r.y + r.h, r.y + r.h + 0.3, r.z0 - T, r.z1 + T);
      for (const side of ['n', 's', 'e', 'w'] as const) {
        const x = side === 'e' || side === 'w', at = side === 'e' ? r.x1 : side === 'w' ? r.x0 - T : side === 's' ? r.z1 : r.z0 - T, lo = (x ? r.z0 : r.x0) - T, hi = (x ? r.z1 : r.x1) + T;
        const wall = (a: number, b: number, y0: number, y1: number, see = true) => { if (b - a > 0.01 && y1 - y0 > 0.01) x ? S.add(at, at + T, r.y + y0, r.y + y1, a, b, see) : S.add(a, b, r.y + y0, r.y + y1, at, at + T, see); };
        if (side === 'n' && r.front) { const sill = r.kind === 'bridge' ? 0.6 : 0.95; wall(lo, hi, 0, sill); wall(lo, hi, sill, r.h, false); continue; }
        let a = lo;
        for (const g of this.holes(r, side)) { wall(a, g.a, 0, r.h); wall(g.a, g.b, 0, g.y0); if (g.glass) wall(g.a, g.b, g.y0, g.y1, false); wall(g.a, g.b, g.y1, r.h); a = g.b; }
        wall(a, hi, 0, r.h);
      }
    }
    for (const d of this.doors) {
      const X = d.ax === 'x', t = T / 2 + 0.03, u = d.w / 2;
      X ? S.add(d.x - t, d.x + t, d.y - 0.4, d.y, d.z - u, d.z + u) : S.add(d.x - u, d.x + u, d.y - 0.4, d.y, d.z - t, d.z + t);
      if (!d.arch) for (const s of [-1, 1]) d.leaves.push(X ? S.add(d.x - 0.06, d.x + 0.06, d.y, d.y + d.h, d.z + Math.min(0, s * u), d.z + Math.max(0, s * u)) : S.add(d.x + Math.min(0, s * u), d.x + Math.max(0, s * u), d.y, d.y + d.h, d.z - 0.06, d.z + 0.06));
      for (const l of d.leaves) l.leaf = true;
      // Nothing may stand where people come through.
      const w = u + 0.35, dd = 1.35;
      for (const r of [d.a, d.b]) this.keeps.push(X ? { x0: d.x - dd, x1: d.x + dd, z0: d.z - w, z1: d.z + w, y: r.y } : { x0: d.x - w, x1: d.x + w, z0: d.z - dd, z1: d.z + dd, y: r.y });
      if (d.a.y !== d.b.y) {
        // One step up, on the low side.
        const low = d.a.y < d.b.y ? d.a : d.b, rise = Math.abs(d.a.y - d.b.y) / 2, s = X ? Math.sign((low.x0 + low.x1) / 2 - d.x) : Math.sign((low.z0 + low.z1) / 2 - d.z), a = T / 2, b = T / 2 + 0.5;
        X ? S.add(d.x + Math.min(s * a, s * b), d.x + Math.max(s * a, s * b), low.y, low.y + rise, d.z - u, d.z + u) : S.add(d.x - u, d.x + u, low.y, low.y + rise, d.z + Math.min(s * a, s * b), d.z + Math.max(s * a, s * b));
      }
    }
  }
  /** Moves a door's leaves to where `open` says. */
  slide(d: Door) {
    const X = d.ax === 'x', c = X ? d.z : d.x, u = d.w / 2, g = u * d.open;
    d.leaves.forEach((l, i) => {
      l.off = d.open > 0.97;
      const a = i ? c + g : c - u, b = i ? c + u : c - g;
      if (X) { l.z0 = a; l.z1 = b; } else { l.x0 = a; l.x1 = b; }
    });
  }

  // ------------------------------------------------------------ furniture

  keep(x0: number, x1: number, z0: number, z1: number, y = 0) { this.keeps.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y }); }
  /** Puts something down if there is room for it. `front` metres stay clear before it. */
  put(r: Room, t: string, x: number, z: number, w: number, d: number, h: number, q = 0, o: { y?: number; front?: number; must?: boolean; see?: boolean; ghost?: boolean; boxes?: readonly (readonly [number, number, number, number, number, number])[] } = {}): Piece | null {
    q = ((q % 4) + 4) % 4;
    const [sx, sz] = turn(q), W = q % 2 ? d : w, D = q % 2 ? w : d, y = r.y + (o.y ?? 0), e = 0.01;
    const me = { x0: x - W / 2, x1: x + W / 2, z0: z - D / 2, z1: z + D / 2 };
    const meets = (b: { x0: number; x1: number; z0: number; z1: number }, a: typeof me = me) => a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.z0 < b.z1 - e && a.z1 > b.z0 + e;
    const F = o.front ?? 0, keep: Rect[] = F ? [{ x0: sx ? (sx > 0 ? me.x1 : me.x0 - F) : me.x0, x1: sx ? (sx > 0 ? me.x1 + F : me.x0) : me.x1, z0: sz ? (sz > 0 ? me.z1 : me.z0 - F) : me.z0, z1: sz ? (sz > 0 ? me.z1 + F : me.z0) : me.z1, y }] : [];
    if (!o.must) {
      if (me.x0 < r.x0 - e || me.x1 > r.x1 + e || me.z0 < r.z0 - e || me.z1 > r.z1 + e) return null;
      for (const k of this.keeps) if (Math.abs(k.y - y) < 2 && meets(k)) return null;
      for (const p of this.pieces) for (const s of p.solids) if (s.y0 < y + h && s.y1 > y + 0.01 && (meets(s) || (keep[0] && meets(s, keep[0])))) return null;
    }
    const solids: Solid[] = [];
    if (!o.ghost) for (const b of o.boxes ?? [[-w / 2, w / 2, 0, h, -d / 2, d / 2] as const]) {
      const px = [b[0] * sz + b[4] * sx, b[1] * sz + b[5] * sx], pz = [-b[0] * sx + b[4] * sz, -b[1] * sx + b[5] * sz];
      solids.push(this.solids.add(x + Math.min(...px), x + Math.max(...px), y + b[2], y + b[3], z + Math.min(...pz), z + Math.max(...pz), o.see ?? true, o.see ?? true));
    }
    const p: Piece = { t, room: r, x, y, z, q, w, d, h, s: this.rng.seed(), solids, must: o.must ?? false, keep };
    this.pieces.push(p);
    this.keeps.push(...keep);
    return p;
  }
  /** Puts something down with its back to a wall, `at` metres along it in ship axes. */
  wall(r: Room, side: Side, at: number, t: string, w: number, d: number, h: number, o: Parameters<Plan['put']>[8] = {}): Piece | null {
    if (!o.y || o.y < 1) for (const g of this.holes(r, side)) if (at + w / 2 > g.a - 0.15 && at - w / 2 < g.b + 0.15 && h + (o.y ?? 0) > g.y0 + 0.05) return null;
    const g = 0.02 + d / 2, x = side === 'w' ? r.x0 + g : side === 'e' ? r.x1 - g : at, z = side === 'n' ? r.z0 + g : side === 's' ? r.z1 - g : at;
    return this.put(r, t, x, z, w, d, h, QUARTER[side], o);
  }
  /** Something with a lid or a door and, with luck, something in it. */
  crate(r: Room, kind: CrateKind, x: number, z: number, q: number, side?: Side): boolean {
    const [w, d, h] = SIZES[kind], p = side ? this.wall(r, side, side === 'e' || side === 'w' ? z : x, `crate-${kind}`, w, d, h, { front: 0.95 }) : this.put(r, `crate-${kind}`, x, z, w, d, h, q, { front: 0.95 });
    if (!p) return false;
    const [sx, sz] = turn(p.q), f = d / 2 + 0.55;
    this.crates.push({ pos: V(p.x + sx * f, p.y, p.z + sz * f), face: V(-sx, 0, -sz), at: V(p.x, p.y + h * 0.6, p.z), kind, open: false, room: r.name, piece: p });
    return true;
  }
  private drop(p: Piece) {
    this.pieces = this.pieces.filter((q) => q !== p);
    this.crates = this.crates.filter((c) => c.piece !== p);
    for (const s of p.solids) s.off = true;
  }

  // ------------------------------------------------------------ the ways between

  whereIs(p: THREE.Vector3): Room | null {
    for (const r of this.rooms) if (p.x >= r.x0 - 0.16 && p.x <= r.x1 + 0.16 && p.z >= r.z0 - 0.16 && p.z <= r.z1 + 0.16 && p.y > r.y - 0.8 && p.y < r.y + r.h + 0.4) return r;
    return null;
  }

  /** Lays nodes and links, taking furniture away wherever it has cut somebody off. */
  private route() {
    for (const d of this.doors) { d.open = 1; this.slide(d); }
    for (let tries = 0; ; tries++) {
      this.link();
      const lost = this.cutOff();
      if (!lost) break;
      // Whatever stands closest to the trouble goes first.
      const far = (p: Piece) => Math.min(...p.solids.map((q) => Math.hypot(Math.max(q.x0 - lost.at.x, lost.at.x - q.x1, 0), Math.max(q.z0 - lost.at.z, lost.at.z - q.z1, 0)))) + (p.t === 'crate-arms' ? 3 : p.t.startsWith('crate-') ? 1.2 : 0);
      const loose = this.pieces.filter((p) => p.room === lost.room && !p.must && p.solids.length), last = loose.sort((p, q) => far(p) - far(q))[0];
      if (!last || tries > 200) throw new Error(`No way through the ${lost.room.name} (${this.cls} ${this.seed})`);
      this.drop(last);
    }
    for (const d of this.doors) if (!d.arch) { d.open = 0; this.slide(d); }
  }
  /** Somewhere people should be able to get to and cannot. */
  private cutOff(): { room: Room; at: THREE.Vector3 } | null {
    for (const d of this.doors) for (const r of [d.a, d.b]) if (!this.nodes.some((n) => n.room === r.i && Math.hypot(n.pos.x - d.x, n.pos.z - d.z) < 1.3)) return { room: r, at: V(d.x, d.y, d.z) };
    for (const c of this.crates) if (this.nearest(c.pos) < 0) return { room: c.piece.room, at: c.pos };
    for (const w of this.ways) if (this.nearest(w) < 0) return { room: this.whereIs(w)!, at: w };
    return this.nearest(this.seat.pos) < 0 ? { room: this.rooms.find((r) => r.front)!, at: this.seat.pos } : null;
  }
  private link() {
    const S = this.solids, raw: { p: THREE.Vector3; room: number }[] = [];
    const add = (x: number, y: number, z: number, room: number, near = 1.1) => {
      const h = S.floor(x, y + 0.05, z);
      if (h === null || Math.abs(h - y) > 0.45 || !S.free(x, h, z, LANE + 0.02)) return;
      if (raw.some((q) => Math.abs(q.p.y - h) < 0.6 && Math.hypot(q.p.x - x, q.p.z - z) < near)) return;
      raw.push({ p: V(x, h, z), room });
    };
    add(this.airlock.pos.x, this.airlock.pos.y, this.airlock.pos.z, this.rooms.find((r) => r.kind === 'airlock')!.i);
    for (const d of this.doors) {
      const [dx, dz] = d.ax === 'x' ? [1, 0] : [0, 1];
      add(d.x, d.y, d.z, d.a.i, 0.3);
      for (const s of [-1, 1]) { const r = (d.ax === 'x' ? d.a.x0 < d.x : d.a.z0 < d.z) === s < 0 ? d.a : d.b; add(d.x + dx * s * 0.95, r.y, d.z + dz * s * 0.95, r.i, 0.3); }
    }
    for (const w of this.ways) add(w.x, w.y, w.z, this.whereIs(w)?.i ?? 0, 0.3);
    for (const c of this.crates) add(c.pos.x, c.pos.y, c.pos.z, c.piece.room.i, 0.6);
    add(this.seat.pos.x, this.seat.pos.y, this.seat.pos.z, this.rooms.find((r) => r.front)!.i, 0.4);
    for (const r of this.rooms) {
      const nx = Math.max(1, Math.round((r.x1 - r.x0) / 1.75)), nz = Math.max(1, Math.round((r.z1 - r.z0) / 1.75));
      for (const y of r.upper ? [r.y, r.y + r.upper] : [r.y]) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) add(r.x0 + ((i + 0.5) * (r.x1 - r.x0)) / nx, y, r.z0 + ((j + 0.5) * (r.z1 - r.z0)) / nz, r.i);
    }
    const to: number[][] = raw.map(() => []);
    for (let i = 0; i < raw.length; i++) for (let j = i + 1; j < raw.length; j++) {
      const a = raw[i]!.p, b = raw[j]!.p, d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d > (Math.abs(a.y - b.y) > 0.6 ? 6 : 3.1) || !S.walkable(a, b, LANE) || !S.walkable(b, a, LANE)) continue;
      to[i]!.push(j); to[j]!.push(i);
    }
    // Keep only what can be reached from the way in.
    const id = new Map([[0, 0]]), q = [0];
    for (const i of q) for (const j of to[i]!) if (!id.has(j)) { id.set(j, q.length); q.push(j); }
    this.nodes = q.map((i) => ({ pos: raw[i]!.p, room: raw[i]!.room, to: to[i]!.map((j) => id.get(j)!) }));
  }
  /** The closest node somebody at `p` could walk straight to, or -1. */
  nearest(p: THREE.Vector3): number {
    const near = this.nodes.map((n, i) => ({ i, d: Math.hypot(n.pos.x - p.x, n.pos.z - p.z) + Math.abs(n.pos.y - p.y) * 2 })).filter((n) => n.d < 3.4).sort((a, b) => a.d - b.d);
    return near.find((n) => this.solids.walkable(this.nodes[n.i]!.pos, p, 0.4))?.i ?? -1;
  }

  /** Finds everywhere worth hiding: behind furniture, and beside doors. */
  private hide() {
    const S = this.solids, add = (x: number, y: number, z: number, low: boolean, ax: number, az: number) => {
      const h = S.floor(x, y + 0.1, z);
      if (h === null || Math.abs(h - y) > 0.3 || !S.free(x, h, z, LANE) || this.cover.some((c) => c.pos.distanceToSquared(probe.set(x, h, z)) < 0.8)) return;
      const pos = V(x, h, z), node = this.nearest(pos);
      if (node >= 0) this.cover.push({ pos, low, away: V(-ax, 0, -az), node });
    };
    for (const d of this.doors) for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const X = d.ax === 'x', r = (X ? d.a.x0 < d.x : d.a.z0 < d.z) === s < 0 ? d.a : d.b, n = s * (WALL / 2 + 0.5), u = e * (d.w / 2 + 0.5);
      X ? add(d.x + n, r.y, d.z + u, false, s, 0) : add(d.x + u, r.y, d.z + n, false, 0, s);
    }
    for (const p of this.pieces) for (const q of p.solids) {
      const h = q.y1 - p.room.y;
      if (!q.see || q.off || h < 0.88 || q.y0 - p.room.y > 0.3) continue;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const l = nx ? q.z1 - q.z0 : q.x1 - q.x0;
        if (l < 0.8) continue;
        const n = Math.max(1, Math.round(l / 2)), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, off = 0.5;
        for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * l; add(nx ? (nx > 0 ? q.x1 : q.x0) + nx * off : cx + u, p.room.y, nz ? (nz > 0 ? q.z1 : q.z0) + nz * off : cz + u, h < 1.45, nx, nz); }
      }
    }
  }

  /** Puts the crew where they might be when somebody uninvited comes aboard. */
  private post() {
    const { rng } = this, far = this.steps(0), S = this.solids, seen = V(0, 0, 0), eye = this.airlock.pos.clone().setY(this.airlock.pos.y + 1.6);
    const spare = this.nodes.map((n, i) => ({ n, i, d: far[i]! })).filter(({ n, d }) => d > 5 && !S.sight(eye, seen.copy(n.pos).setY(n.pos.y + 1.5)) && this.rooms[n.room]!.kind !== 'airlock' && !this.doors.some((q) => Math.hypot(q.x - n.pos.x, q.z - n.pos.z) < 0.8));
    const likes: Record<GuardRank, RoomKind[]> = { hand: ['hold', 'ore', 'galley', 'bunks', 'cabin', 'stores', 'medbay', 'engine'], guard: ['corridor', 'ops', 'hold', 'armoury', 'lobby', 'ore', 'cabin', 'bridge'], heavy: ['engine', 'hold', 'armoury', 'lobby', 'ore'], captain: [] };
    for (const rank of SPAWNS[this.cls]) {
      if (rank === 'captain') { const p = this.seat.pos; this.spawns.push({ pos: p.clone(), face: V(0, 0, 1), room: this.whereIs(p)!.name, rank }); continue; }
      let best = spare[0], bs = -Infinity;
      for (const c of spare) {
        const k = likes[rank].indexOf(this.rooms[c.n.room]!.kind), crowd = this.spawns.reduce((q, s) => Math.min(q, s.pos.distanceTo(c.n.pos)), 12), s = (k < 0 ? -4 : 3 - k * 0.35) + Math.min(crowd, 9) * 0.5 + rng.range(0, 2.5) + (crowd < 1.6 ? -50 : 0) + (c.n.pos.y > this.rooms[c.n.room]!.y + 1 && rank === 'guard' ? 1.5 : 0) - 1.3 * this.spawns.filter((q) => q.room === this.rooms[c.n.room]!.name).length;
        if (s > bs) { bs = s; best = c; }
      }
      if (!best) continue;
      // Facing the way trouble would come from.
      const next = [...best.n.to].sort((a, b) => far[a]! - far[b]!)[0]!, f = this.nodes[next]!.pos.clone().sub(best.n.pos).setY(0).normalize();
      this.spawns.push({ pos: best.n.pos.clone(), face: f, room: this.rooms[best.n.room]!.name, rank });
    }
  }
  /** Walking distance from one node to all the others. */
  steps(from: number): number[] {
    const d = this.nodes.map(() => Infinity), open = new Set([from]);
    d[from] = 0;
    while (open.size) {
      let i = -1;
      for (const k of open) if (i < 0 || d[k]! < d[i]!) i = k;
      open.delete(i);
      for (const j of this.nodes[i]!.to) { const q = d[i]! + this.nodes[i]!.pos.distanceTo(this.nodes[j]!.pos); if (q < d[j]! - 1e-6) { d[j] = q; open.add(j); } }
    }
    return d;
  }
  private stroll() {
    const { rng } = this, busy = this.nodes.map((n, i) => ({ n, i })).filter(({ n }) => !['airlock', 'cockpit'].includes(this.rooms[n.room]!.kind) && Math.abs(n.pos.y - this.rooms[n.room]!.y) < 0.1);
    for (let k = 0; k < 40 && this.walks.length < Math.min(14, this.rooms.length); k++) {
      const { n } = rng.pick(busy), way = V(0, 0, 0);
      if (this.walks.some((w) => w.pos.distanceTo(n.pos) < 2.5)) continue;
      let len = 0;
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const l of [7, 5, 3]) if (l > len && this.solids.walkable(n.pos, probe.set(n.pos.x + x * l, n.pos.y, n.pos.z + z * l), 0.5)) { len = l; way.set(x, 0, z); }
      if (len && rng.chance(0.7)) this.walks.push({ pos: n.pos.clone(), dir: way, length: len });
      else this.walks.push({ pos: n.pos.clone(), dir: V(rng.range(-1, 1), 0, rng.range(-1, 1)).normalize(), length: 0 });
    }
  }
}
const SIZES: Record<CrateKind, readonly [number, number, number]> = { cargo: [1.3, 0.8, 0.95], locker: [0.8, 0.55, 2], safe: [0.75, 0.65, 0.95], arms: [1.5, 0.6, 1] };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), probe = new THREE.Vector3();

// ------------------------------------------------------------ the ships themselves

/** Rooms in front of a hold that ends at z 0: corridor, galley, bunks, an office and the cockpit, so that three ways lead forward. `m` swaps the sides. */
function forward(p: Plan, hold: Room, len: number, m: number) {
  const { rng } = p, z = -WALL, c = 1.45, wide = rng.range(6.2, 7.2), a = z - len * rng.range(0.68, 0.74), b = z - len * rng.range(0.5, 0.58);
  const hall = p.room('corridor', 'corridor', -c, c, z - len, z, 2.7);
  const galley = p.room('galley', 'galley', m * (-c - WALL), m * -(c + WALL + wide), a, z, 2.7), bunks = p.room('bunks', 'crew quarters', m * (c + WALL), m * (c + WALL + wide - 0.4), b, z, 2.6);
  const office = p.room('office', "purser's office", m * (-c - WALL), m * -(c + WALL + wide - 1), z - len, a - WALL, 2.6), stores = p.room('stores', 'stores', m * (c + WALL), m * (c + WALL + wide - 1.2), z - len + 0.4, b - WALL, 2.6);
  const cock = p.room('cockpit', 'cockpit', -3.5, 3.5, z - len - WALL - 6.2, z - len - WALL, 2.75, { y: 0.3, front: true });
  p.door(hold, hall, 0, 1.7); p.door(hold, galley); p.door(hold, bunks);
  p.door(hall, galley, a + 1.6); p.door(hall, bunks, b + 1.5); p.door(hall, office); p.door(bunks, stores); p.door(hall, stores); p.door(hall, cock, 0, 1.7);
  const sides: [Room, Side][] = m > 0 ? [[galley, 'w'], [bunks, 'e'], [office, 'w']] : [[galley, 'e'], [bunks, 'w'], [office, 'e']];
  for (const [r, s] of sides) for (let q = r.z0 + 1.6; q < r.z1 - 1; q += 2.6) p.pane(r, s, q, 0.9);
  for (const s of ['w', 'e'] as const) p.pane(cock, s, cock.z0 + 1.5, 1.7, 0.95, 2.1);
}

const layouts: Partial<Record<ShipClass, (p: Plan) => void>> = {
  shuttle(p) {
    const { rng } = p, l = rng.range(7, 8), m = rng.chance(0.5) ? 1 : -1;
    const cabin = p.room('cabin', 'main cabin', -2.7, 2.7, -4, -4 + l, 2.6), cock = p.room('cockpit', 'cockpit', -2.2, 2.2, -4 - WALL - 4, -4 - WALL, 2.5, { front: true });
    const lock = p.room('airlock', 'airlock', -5.6, -3, -4 + l * 0.42, -4 + l * 0.42 + 2.6, 2.5), eng = p.room('engine', 'engine bay', -2.7, 2.7, -4 + l + WALL, -4 + l + WALL + 4.6, 2.6);
    const nook = p.room('bunks', 'bunk nook', 3, 5.6, m > 0 ? -3.8 : -1.2, m > 0 ? 0.4 : 3, 2.4);
    p.door(lock, cabin); p.door(cabin, cock, 0); p.door(cabin, eng, rng.pick([-1.2, 0, 1.2])); p.door(cabin, nook, undefined, 1.5, true);
    p.pane(lock, 'w', lock.z0 + 1.3, 1); p.pane(nook, 'e', (nook.z0 + nook.z1) / 2, 0.9); p.pane(cabin, 'w', -2.6, 1);
    for (const s of ['w', 'e'] as const) p.pane(cock, s, cock.z0 + 1.3, 1.4, 0.95, 2);
  },
  courier(p) {
    const { rng } = p, l = rng.range(8.5, 10.5), c = rng.range(6.4, 7.4);
    const hold = p.room('hold', 'cargo bay', -3.7, 4.5, 0, l, 3.3), cabin = p.room('galley', 'mess', -3.2, 2.4, -WALL - c, -WALL, 2.6), cock = p.room('cockpit', 'cockpit', -2.7, 2.7, -WALL * 2 - c - 5.2, -WALL * 2 - c, 2.6, { y: 0.3, front: true });
    const bunks = p.room('bunks', 'crew quarters', 2.7, 6, -WALL - c, -WALL, 2.5), eng = p.room('engine', 'engine room', -3.4, 3.4, l + WALL, l + WALL + 6, 2.9), lock = p.room('airlock', 'airlock', -6.8, -4, l * 0.55, l * 0.55 + 2.9, 2.5);
    p.door(lock, hold); p.door(hold, cabin, -1.4, 1.7); p.door(hold, bunks, 3.6, 1.3); p.door(cabin, bunks, -WALL - c * 0.62); p.door(cabin, cock, 0); p.door(hold, eng, rng.pick([-1.6, 1.6]), 1.7);
    p.pane(lock, 'w', lock.z0 + 1.45, 1); for (const q of [0.28, 0.7]) { p.pane(cabin, 'w', -WALL - c * q, 1.1); p.pane(bunks, 'e', -WALL - c * q, 0.8); }
    for (const s of ['w', 'e'] as const) p.pane(cock, s, cock.z0 + 1.5, 1.6, 0.95, 2.1);
  },
  gunship(p) {
    const { rng } = p, m = rng.chance(0.5) ? 1 : -1, L = rng.range(7.2, 8.2), o = 6.1, n = 3.4, w = rng.range(4.8, 5.6), T = WALL, cut = rng.range(-0.8, 0.6);
    // A ring of corridor round the armoury, so there is always another way behind somebody.
    const port = p.room('corridor', 'port passage', -o, -n, -L, L, 2.65), star = p.room('corridor', 'starboard passage', n, o, -L, L, 2.65);
    const fore = p.room('corridor', 'fore passage', -n + T, n - T, -L, -L + 2.5, 2.65), aft = p.room('corridor', 'aft passage', -n + T, n - T, L - 2.5, L, 2.65);
    const arms = p.room('armoury', 'armoury', -n + T, n - T, -L + 2.5 + T, 1.6, 2.8), ammo = p.room('stores', 'magazine', -n + T, n - T, 1.6 + T, L - 2.5 - T, 2.6);
    const cock = p.room('cockpit', 'cockpit', -3.4, 3.4, -L - T - 6, -L - T, 2.7, { y: 0.3, front: true }), eng = p.room('engine', 'engine room', -o, o, L + T, L + T + 7, 3.6);
    const lock = p.room('airlock', 'airlock', -o - T - 2.8, -o - T, 1.4, 4.3, 2.5);
    const mess = p.room('galley', 'galley', o + T, o + T + w, m > 0 ? -L : cut + T, m > 0 ? cut : L, 2.6), bunks = p.room('bunks', 'bunk room', o + T, o + T + w, m > 0 ? cut + T : -L, m > 0 ? L : cut, 2.6);
    const ops = p.room('ops', 'gunnery', -o - T - w, -o - T, -L, 1.1, 2.6);
    p.door(port, fore, undefined, 1.7, true); p.door(fore, star, undefined, 1.7, true); p.door(port, aft, undefined, 1.7, true); p.door(aft, star, undefined, 1.7, true);
    p.door(port, arms, -1); p.door(arms, star, -1.8); p.door(ammo, aft, 0); p.door(arms, ammo, m * 1.6); p.door(fore, cock, 0, 1.7); p.door(port, eng); p.door(star, eng);
    p.door(lock, port); p.door(star, mess); p.door(star, bunks); p.door(mess, bunks, o + T + w - 1.4); p.door(ops, port, -L + 2.4); p.door(ops, port, -0.6);
    p.pane(lock, 'w', 2.85, 1); for (const r of [mess, bunks]) for (let q = r.z0 + 1.7; q < r.z1 - 1.2; q += 2.4) p.pane(r, 'e', q, 0.8);
    for (const s of ['w', 'e'] as const) p.pane(cock, s, cock.z0 + 1.5, 1.7, 0.95, 2.1);
  },
  freighter(p) {
    const { rng } = p, l = rng.range(22, 26), w = rng.range(8, 9), hold = p.room('hold', 'cargo hold', -w, w, 0, l, 6.2, { upper: UPPER }), z = l - rng.range(6.5, 8);
    forward(p, hold, rng.range(12.5, 14), rng.chance(0.5) ? 1 : -1);
    const eng = p.room('engine', 'engine room', -6.5, 6.5, l + WALL, l + WALL + 9, 4.4), lock = p.room('airlock', 'airlock', -w - WALL - 3, -w - WALL, z, z + 3, 2.6);
    p.door(lock, hold, undefined, 1.7); p.door(hold, eng, -3.6, 1.7); p.door(hold, eng, 3.6, 1.7); p.pane(lock, 'w', z + 1.5, 1.1);
  },
  hauler(p) {
    const { rng } = p, l = rng.range(17, 19), w = rng.range(8.4, 9.4), l2 = rng.range(18, 21), s = rng.chance(0.5) ? 1 : -1;
    const a = p.room('hold', 'forward hold', -w, w, 0, l, 6.6, { upper: UPPER }), b = p.room('hold', 'after hold', -w, w, l + WALL, l + WALL + l2, 6.6, { upper: UPPER }), z = l + WALL + l2;
    forward(p, a, rng.range(13, 14.5), s);
    const eng = p.room('engine', 'engine room', -7, 7, z + WALL, z + WALL + 9.5, 4.6), lock = p.room('airlock', 'airlock', -w - WALL - 3, -w - WALL, z - 8.5, z - 5.5, 2.6);
    p.door(a, b, -4.6, 2.2); p.door(a, b, 4.6, 2.2); p.door(lock, b, undefined, 1.7); p.door(b, eng, -3.8, 1.7); p.door(b, eng, 3.8, 1.7); p.pane(lock, 'w', z - 7, 1.1);
  },
  barge(p) {
    const { rng } = p, l = rng.range(20, 24), w = rng.range(9, 10), hold = p.room('ore', 'ore hold', -w, w, 0, l, 5.6, { upper: UPPER });
    forward(p, hold, rng.range(12, 13.5), rng.chance(0.5) ? 1 : -1);
    const eng = p.room('engine', 'engine room', -6, 6, l + WALL, l + WALL + 8, 4.2), lock = p.room('airlock', 'airlock', -w - WALL - 3, -w - WALL, l - 8, l - 5, 2.6);
    p.door(lock, hold, undefined, 1.7); p.door(hold, eng, -3, 1.7); p.door(hold, eng, 3, 1.7); p.pane(lock, 'w', l - 6.5, 1.1);
  },
  capital(p) {
    const { rng } = p, T = WALL, c = 2.1, w = rng.range(10.5, 12), q = 2.8, a = rng.range(-13.4, -12.4), b = rng.range(-3.6, -2.6), e = rng.range(7, 8), f = rng.range(15.4, 16.4);
    const hall = p.room('corridor', 'main passage', -c, c, -20, 24, 3.2), lobby = p.room('lobby', 'bridge lobby', -5.5, w + T + q, -20 - T - 4.4, -20 - T, 3.2), bridge = p.room('bridge', 'bridge', -9.5, 9.5, -20 - T * 2 - 4.4 - 14, -20 - T * 2 - 4.4, 5.4, { front: true });
    const cap = p.room('quarters', "captain's cabin", -w, -c - T, -20, a, 2.8), ops = p.room('ops', 'operations', -w, -c - T, a + T, b, 2.8), hall2 = p.room('lobby', 'reception', -w, -c - T, b + T, e, 3), bar = p.room('bunks', 'barracks', -w, -c - T, e + T, f, 2.7), med = p.room('medbay', 'sickbay', -w, -c - T, f + T, 24, 2.7);
    const lock = p.room('airlock', 'airlock', -w - T - 3.2, -w - T, b + T + 3, b + T + 6.2, 2.7);
    const arms = p.room('armoury', 'armoury', c + T, w, -20, a + 0.6, 2.8), mess = p.room('galley', 'mess hall', c + T, w, a + 0.6 + T, 0, 2.8), side = p.room('corridor', 'service way', w + T, w + T + q, -20, 0, 2.6);
    const hold = p.room('hold', 'cargo hold', c + T, c + T + 15, T, 24, 6.4, { upper: UPPER }), eng = p.room('engine', 'main engineering', -9, 11, 24 + T, 24 + T + 12, 5.6);
    p.door(lock, hall2, undefined, 1.7); p.door(hall2, hall, undefined, 1.9); p.door(hall, lobby, 0, 1.9); p.door(lobby, bridge, -2.8, 1.7); p.door(lobby, bridge, 6.5, 1.7); p.door(side, lobby); p.door(side, hold); p.door(side, mess, -3);
    p.door(cap, hall); p.door(cap, ops, -5); p.door(ops, hall, a + 3); p.door(ops, hall2, -7); p.door(hall2, bar, -7); p.door(bar, hall); p.door(bar, med, -5); p.door(med, hall, 21.5);
    p.door(arms, hall); p.door(arms, side, -16.5); p.door(mess, hall, a + 3); p.door(mess, hold, 5); p.door(hold, hall, 9); p.door(hold, eng, 7.5, 2); p.door(hall, eng, 0, 1.9);
    p.pane(lock, 'w', lock.z0 + 1.6, 1.2); for (const r of [cap, ops, med, hall2]) for (let u = r.z0 + 1.5; u < r.z1 - 1; u += 2.3) if (r !== hall2 || Math.abs(u - lock.z0 - 1.6) > 2.6) p.pane(r, 'w', u, 1.2);
    for (let u = -18; u < -1; u += 3.4) p.pane(side, 'e', u, 1.4);
    for (const s of ['w', 'e'] as const) for (const u of [2, 5.4]) p.pane(bridge, s, bridge.z0 + u, 2.6, 1.1, 3.6);
  },
};
