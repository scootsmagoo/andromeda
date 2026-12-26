import * as THREE from 'three';
import type { ShipClass } from './hulls';
import { Plan, WALL, type Drawn, type Piece, type Room, type RoomKind, type Side } from './prize-plan';
import { Fit, gallery } from './prize-rooms';
import { Rng, hash32 } from '../core/rng';

/** Where everything is aboard the player's own ships. Unlike other people's, these are drawn by hand: a home is where you know which drawer it is in. Nose -Z, deck at y 0, airlock to port. */

export type HomeId = 'wayfarer' | 'corsair' | 'bulwark' | 'drayhorse' | 'palatine';
export type PostKind = 'galley' | 'engine' | 'guns' | 'bunk' | 'window' | 'hold' | 'helm';
/** Somewhere for hired crew to be. Sitting, `pos` is where the feet go: the seat is just behind them, its top 0.46 m up. */
export interface HomePost { kind: PostKind; pos: THREE.Vector3; face: THREE.Vector3; sit: boolean }
/** One place for one box. Filled in order, so floors come before tops. */
export interface Slot { piece: Piece; y: number }

type Opt = NonNullable<Parameters<Plan['put']>[8]>;
type Box = readonly [number, number, number, number, number, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const T = WALL;
const DIR: Record<Side, readonly [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** The plan while it is being furnished. Coordinates are the ship's own throughout. */
export class Home {
  readonly posts: HomePost[] = [];
  readonly stow: Piece[] = [];
  shelf: Piece | null = null;
  /** Things that did not fit. A test wants this empty. */
  readonly missed: string[] = [];
  constructor(readonly p: Plan) {}

  room(name: string): Room { const r = this.p.rooms.find((q) => q.name === name); if (!r) throw new Error(`No ${name}`); return r; }
  private note(q: Piece | null, t: string, r: Room, x: number, z: number) { if (!q) this.missed.push(`${t} in the ${r.name} at ${x.toFixed(1)}, ${z.toFixed(1)}`); return q; }
  /** Stands something on the floor. */
  put(r: Room, t: string, x: number, z: number, w: number, d: number, h: number, q = 0, o: Opt = {}) { return this.note(this.p.put(r, t, x, z, w, d, h, q, o), t, r, x, z); }
  /** Stands something with its back to a wall. */
  wall(r: Room, s: Side, at: number, t: string, w: number, d: number, h: number, o: Opt = {}) {
    this.p.bare.push({ room: r, side: s, a: at - w / 2, b: at + w / 2, y0: 0, y1: { stove: 1.75, hobby: h + 0.92, writing: h + 0.1, still: 1.6 }[t] ?? h });
    return this.note(this.p.wall(r, s, at, t, w, d, h, o), `${t} (${s} wall)`, r, at, at);
  }
  /** Hangs something on a wall, `y` up. It stops nobody. */
  hang(r: Room, s: Side, at: number, t: string, w: number, y: number, h: number, d = 0.05) {
    const hit = this.p.holes(r, s).find((g) => at + w / 2 > g.a - 0.2 && at - w / 2 < g.b + 0.2 && y < g.y1 + 0.1 && y + h > g.y0 - 0.1);
    if (hit) { this.missed.push(`${t} hung over a hole in the ${r.name}, ${s} ${at}`); return null; }
    this.p.bare.push({ room: r, side: s, a: at - w / 2, b: at + w / 2, y0: y - 0.03, y1: y + h + 0.03 });
    return this.note(this.p.wall(r, s, at, t, w, d, h, { y, ghost: true, must: true }), t, r, 0, at);
  }
  /** Hangs something from the ceiling or lays it on the floor. */
  air(r: Room, t: string, x: number, z: number, w: number, d: number, h: number, y = r.h, q = 0) { return this.p.put(r, t, x, z, w, d, h, q, { y, ghost: true, must: true }); }
  rug(r: Room, x: number, z: number, w: number, d: number, q = 0) { return this.air(r, 'mat', x, z, w, d, 0.01, 0, q); }
  post(kind: PostKind, x: number, z: number, side: Side, sit = false) {
    const [fx, fz] = DIR[side], pos = V(x, 0, z), r = this.p.whereIs(pos)!;
    pos.y = r.y;
    this.posts.push({ kind, pos, face: V(fx, 0, fz), sit });
    this.p.ways.push(pos.clone());
    this.p.keep(x - 0.42, x + 0.42, z - 0.42, z + 0.42, r.y);
  }
  /** A post in front of a chair that is already there. */
  sitter(kind: PostKind, c: Piece | null, side = 0) {
    if (!c) return;
    const s: Side = (['s', 'e', 'n', 'w'] as const)[c.q % 4]!, [fx, fz] = DIR[s], o = c.d / 2 + 0.44;
    this.post(kind, c.x + fx * o + fz * side, c.z + fz * o - fx * side, s, true);
  }
  /** A place for cargo, `high` boxes tall. */
  hold(r: Room, x: number, z: number, w = 1.15, d = 0.98, high = 2, h = 0.82, q = 0) {
    const put = (y: number) => { const s = this.p.put(r, 'stow', x, z, w, d, h, q, { y, ...(y ? { must: true } : {}) }); this.note(s, 'stow', r, x, z); if (s) { for (const b of s.solids) b.leaf = true; this.stow.push(s); } return s; };
    for (let i = 0; i < high; i++) if (!put(i * h)) return;
  }
  /** Floors first, then what goes on top. */
  settle() { this.stow.sort((a, b) => a.y - b.y); }

  // ------------------------------------------------------------ rooms every ship has

  cockpit(r: Room, o: { twin?: boolean } = {}) {
    const { p } = this, cx = (r.x0 + r.x1) / 2, W = r.x1 - r.x0, z = r.z0, must = { must: true };
    this.put(r, 'dash', cx, z + 0.42, W - 0.04, 0.8, 0.95, 0, must);
    this.air(r, 'dashbits', cx, z + 0.42, W - 0.04, 0.8, 0.4, 0.95);
    this.put(r, 'throne', cx, z + 1.72, 0.72, 0.75, 1.35, 2, { must: true, see: false });
    p.seat = { pos: V(cx, r.y, z + 2.62), face: V(0, 0, -1), eye: V(cx, r.y + 1.3, z + 1.55) };
    p.keep(cx - 0.6, cx + 0.6, z + 2.1, z + 3.2, r.y);
    this.wall(r, 'w', z + 1.95, 'console', 1.7, 0.62, 0.92);
    this.post('guns', r.x0 + 1.12, z + 2.2, 'w');
    this.wall(r, 'e', z + 1.7, 'console', 1.2, 0.62, 0.92);
    // Somebody to read the map to you.
    const x = o.twin ? cx + 1.55 : r.x1 - 0.78;
    this.sitter('helm', this.put(r, 'throne', x, z + 3.58, 0.66, 0.72, 1.3, 2, { see: false }));
    this.air(r, 'charms', cx + 0.42, z + 0.75, 0.3, 0.3, 0.5);
  }
  kitchen(r: Room, s: Side, at: number, w: number) {
    const k = this.wall(r, s, at, 'stove', w, 0.65, 0.92), [x, z] = DIR[s], o = 0.65 + 0.48;
    if (k) this.post('galley', k.x - x * (o - 0.33) + (z ? -w * 0.12 : 0), k.z - z * (o - 0.33) + (x ? -w * 0.12 : 0), s);
  }
  /** A bench round three sides of a table, under a lamp. */
  booth(r: Room, s: Side, at: number, w: number, d = 1.75) {
    const B: Box[] = [[-w / 2, w / 2, 0, 0.98, -d / 2, -d / 2 + 0.52], [-w / 2, -w / 2 + 0.5, 0, 0.9, -d / 2 + 0.5, d / 2], [w / 2 - 0.5, w / 2, 0, 0.9, -d / 2 + 0.5, d / 2], [-w / 2 + 0.72, w / 2 - 0.72, 0, 0.76, -d / 2 + 0.7, d / 2 + 0.05]];
    const b = this.wall(r, s, at, 'booth', w, d, 0.98, { boxes: B });
    if (b) this.air(r, 'pendant', b.x - DIR[s][0] * 0.3, b.z - DIR[s][1] * 0.3, 0.4, 0.4, 0.9);
    return b;
  }
  table(r: Room, x: number, z: number, w: number, q = 0) {
    const t = this.put(r, 'longtable', x, z, w, 1.7, 0.78, q, { boxes: [[-w / 2, w / 2, 0, 0.78, -0.4, 0.4], [-w / 2 + 0.1, w / 2 - 0.1, 0, 0.46, -0.85, -0.52], [-w / 2 + 0.1, w / 2 - 0.1, 0, 0.46, 0.52, 0.85]] });
    for (let i = 0, n = Math.max(1, Math.round(w / 1.6)); i < n; i++) { const u = ((i + 0.5) / n - 0.5) * w; this.air(r, 'pendant', x + (q ? 0 : u), z + (q ? u : 0), 0.4, 0.4, 0.9); }
    return t;
  }
  souvenirs(r: Room, s: Side, at: number) { this.shelf = this.wall(r, s, at, 'souvenirs', 1.7, 0.4, 2.12); }
  lock(r: Room) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.p.keep(cx - 0.8, cx + 0.6, cz - 0.6, cz + 0.6);
    this.wall(r, 'n', cx - 0.1, 'suits', 1.6, 0.4, 2);
    this.wall(r, 's', cx - 0.1, 'bench', 1.4, 0.4, 0.46);
    this.hang(r, 's', cx - 0.1, 'coats', 1.5, 1.2, 0.8, 0.2);
    this.rug(r, r.x1 - 0.55, cz, 1.2, 0.7, 3);
    this.p.pane(r, 'w', cz, 1);
  }
  /** Fairy lights round the top of the walls. */
  fairy(r: Room) { this.air(r, 'fairy', (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, r.x1 - r.x0, r.z1 - r.z0, 0.1); }
  plants(r: Room, ...at: [number, number][]) { for (const [x, z] of at) this.air(r, 'basket', x, z, 0.4, 0.4, 0.8); }
}

type Draw = { cls: ShipClass; layout(p: Plan): void; furnish(h: Home): void };

const SHIPS: Record<HomeId, Draw> = {
  // Everything within reach of the kettle.
  wayfarer: {
    cls: 'shuttle',
    layout(p) {
      const cock = p.room('cockpit', 'cockpit', -2.3, 2.3, -8.9, -4.5, 2.5, { front: true }), galley = p.room('galley', 'galley', -3, 3, -4.2, 1.6, 2.5), nook = p.room('bunks', 'bunk nook', 3.3, 5.9, -3.6, 0, 2.3);
      const lock = p.room('airlock', 'airlock', -5.9, -3.3, -1.9, 1.3, 2.4), hold = p.room('hold', 'hold', -3, 3, 1.9, 6.9, 2.7), eng = p.room('engine', 'engine nook', -2.4, 2.4, 7.2, 10.8, 2.6);
      p.door(lock, galley); p.door(galley, cock, 0); p.door(galley, nook, -1.8, 1.7, true); p.door(galley, hold, 1.25); p.door(hold, eng, 0);
      p.pane(galley, 'w', -2.85, 1.3, 1.12, 1.95); p.pane(nook, 'e', -1.8, 1.1, 1.05, 1.75); p.pane(cock, 'w', -5.4, 1.2, 0.95, 1.95);
    },
    furnish(h) {
      const c = h.room('cockpit'), g = h.room('galley'), n = h.room('bunk nook'), o = h.room('hold'), e = h.room('engine nook');
      h.cockpit(c); h.post('window', -1.7, -5.4, 'w'); h.hang(c, 'e', -5.5, 'photos', 1.1, 1.25, 0.7); h.hang(c, 's', -1.55, 'notes', 0.8, 1.2, 0.7);
      h.kitchen(g, 's', -1.8, 2.3); h.wall(g, 's', -0.27, 'icebox', 0.7, 0.66, 1.9);
      h.booth(g, 'w', -2.85, 2.4); h.souvenirs(g, 'e', 0.45); h.put(g, 'armchair', 2.35, -3.55, 1, 1, 1, 3); h.hang(g, 'n', 2.05, 'poster', 0.62, 1.15, 0.92); h.hang(g, 'n', -2.1, 'clock', 0.5, 1.7, 0.4);
      h.rug(g, 0.35, -1.2, 2.5, 1.7, 1); h.fairy(g); h.plants(g, [-2.65, -4], [2.6, -0.62]); h.air(g, 'pendant', 0.4, -1.3, 0.4, 0.4, 0.6);
      const bed = h.wall(n, 'e', -1.8, 'den', 2.1, 1.05, 0.62); h.sitter('bunk', bed);
      h.wall(n, 'n', 4.1, 'writing', 1.2, 0.54, 0.78); h.hang(n, 'n', 4.1, 'photos', 1, 1.25, 0.7); h.wall(n, 's', 4, 'charger', 0.9, 0.5, 2.05); h.wall(n, 's', 5.2, 'wardrobe', 1, 0.55, 1.95); h.fairy(n); h.rug(n, 4.1, -1.8, 1.7, 0.9, 1);
      h.lock(h.room('airlock'));
      for (const z of [2.5, 3.55, 4.6, 5.65]) h.hold(o, -2.36, z);
      for (const z of [5.1, 6.15]) h.hold(o, 2.36, z);
      h.wall(o, 'e', 3.35, 'hobby', 1.9, 0.6, 0.95); h.post('hold', 1.75, 3.35, 'e'); h.hang(o, 'n', -1.2, 'marks', 0.5, 0.9, 1.1); h.hang(o, 'n', -2.3, 'chalk', 1, 1.2, 0.7); h.air(o, 'hammock', -0.9, 4.4, 2.6, 0.9, 0.7, 1.95, 1); h.hang(o, 's', 1.8, 'poster', 0.62, 1.15, 0.92);
      h.put(e, 'core', 0, 9.9, 1.5, 1.5, e.h, 2); h.wall(e, 'w', 8.9, 'console', 1.5, 0.6, 1); h.post('engine', -1.25, 8.9, 'w'); h.wall(e, 'e', 8.7, 'still', 1.1, 0.6, 1.5); h.air(e, 'laundry', 0.75, 8.6, 2.4, 0.3, 0.7, 2.25, 1); h.hang(e, 'n', -1.65, 'tools', 0.9, 1.15, 0.9); h.wall(e, 's', -1.75, 'catbed', 0.75, 0.6, 0.2, { ghost: true, must: true });
    },
  },
  // Long, low and quick. One room is not on the drawings.
  corsair: {
    cls: 'courier',
    layout(p) {
      const cock = p.room('cockpit', 'cockpit', -2.4, 2.4, -14.4, -9.4, 2.4, { front: true }), lounge = p.room('galley', 'lounge', -2.6, 2.6, -9.1, -2.9, 2.45), spine = p.room('corridor', 'spine', -0.95, 0.95, -2.6, 3.8, 2.45);
      const guns = p.room('ops', 'gun room', -4.8, -1.25, -2.6, 0.4, 2.45), lock = p.room('airlock', 'airlock', -4.8, -1.25, 0.7, 3.8, 2.4), bunk = p.room('bunks', 'cabin', 1.25, 4.9, -2.6, 1.1, 2.4), nil = p.room('stores', 'nothing in here', 1.25, 4.9, 1.4, 3.8, 2.4);
      const hold = p.room('hold', 'hold', -4.2, 4.2, 4.1, 10.5, 2.95), eng = p.room('engine', 'engine room', -3.2, 3.2, 10.8, 15.4, 2.7);
      p.door(cock, lounge, 0); p.door(lounge, spine, 0); p.door(spine, guns, -1.2); p.door(spine, lock, 2.25); p.door(spine, bunk, -0.9); p.door(spine, nil, 2.6, 1.3); p.door(spine, hold, 0); p.door(hold, eng, 1.6);
      for (const s of ['w', 'e'] as const) { p.pane(lounge, s, -6.75, 1.4, 1.1, 1.8); p.pane(cock, s, -10.4, 1.3, 0.95, 1.85); }
      p.pane(guns, 'w', -1.05, 1.5, 1.2, 1.9); p.pane(bunk, 'e', -0.6, 1.2, 1.05, 1.7);
    },
    furnish(h) {
      const c = h.room('cockpit'), g = h.room('lounge'), s = h.room('spine'), n = h.room('cabin'), w = h.room('gun room'), o = h.room('hold'), e = h.room('engine room'), x = h.room('nothing in here');
      h.cockpit(c); h.post('window', -1.75, -10.4, 'w'); h.hang(c, 's', -1.6, 'notes', 0.8, 1.2, 0.7); h.hang(c, 's', 1.6, 'poster', 0.62, 1.12, 0.92);
      h.booth(g, 'w', -6.7, 2.3, 1.65); h.sitter('window', h.wall(g, 'e', -6.8, 'couch', 1.9, 0.85, 0.86)); h.wall(g, 'n', -1.85, 'pots', 1.2, 0.35, 0.75); h.kitchen(g, 'w', -4.3, 2.3); h.wall(g, 'e', -3.4, 'icebox', 0.7, 0.66, 1.9); h.souvenirs(g, 'e', -4.95); h.hang(g, 's', 1.75, 'poster', 0.62, 1.15, 0.92); h.hang(g, 'n', 1.75, 'clock', 0.5, 1.6, 0.4);
      h.rug(g, 0.35, -6.6, 2.7, 1.5, 1); h.fairy(g); h.plants(g, [-2.25, -8.85], [2.25, -8.4]);
      h.hang(s, 'w', 0.65, 'photos', 1.1, 1.3, 0.7); h.hang(s, 'e', 1.2, 'poster', 0.62, 1.15, 0.92); h.rug(s, 0, 0.6, 5.4, 1, 1);
      const gun = h.wall(w, 'w', -1.05, 'gunpost', 1.8, 1.45, 1.15, { see: false, boxes: [[-0.9, 0.9, 0, 1.15, -0.725, -0.05], [-0.36, 0.36, 0, 1.15, -0.05, 0.725]] }); if (gun) h.post('guns', gun.x + 1.3, -1.05, 'w'); h.wall(w, 'n', -3.4, 'rack', 1.4, 0.35, 2); h.hang(w, 's', -2.5, 'tally', 1.5, 1.3, 0.6);
      h.lock(h.room('airlock'));
      h.sitter('bunk', h.wall(n, 'e', -0.6, 'den', 2.1, 1.1, 0.62)); h.wall(n, 'n', 2.8, 'writing', 1.3, 0.55, 0.78); h.hang(n, 'n', 2.8, 'photos', 1, 1.25, 0.7); h.wall(n, 's', 2.4, 'charger', 0.9, 0.5, 2.05); h.wall(n, 's', 3.85, 'wardrobe', 1.4, 0.55, 1.95); h.fairy(n); h.rug(n, 2.7, -0.8, 1.7, 1, 1);
      h.wall(x, 'e', 2.6, 'shelf', 1.8, 0.5, 2.1); h.wall(x, 'n', 3.3, 'crates', 1.3, 0.7, 1.15); h.hang(x, 's', 3.2, 'nothing', 1.4, 1.3, 0.5);
      for (const z of [4.7, 5.75, 6.8, 7.85, 8.9, 9.95]) h.hold(o, -3.55, z);
      for (const z of [4.7, 5.75, 6.8]) h.hold(o, 3.55, z);
      h.wall(o, 'e', 8.7, 'hobby', 2.2, 0.75, 0.95); h.post('hold', 2.95, 8.7, 'e'); h.hang(o, 'n', -1.6, 'chalk', 1, 1.2, 0.7); h.hang(o, 'n', 1.6, 'marks', 0.5, 0.9, 1.1); h.air(o, 'hammock', -1.4, 7.4, 2.8, 0.9, 0.7, 2.05, 1); h.hang(o, 's', -0.7, 'tools', 0.9, 1.15, 0.9);
      h.put(e, 'core', -0.4, 13.9, 1.7, 1.7, e.h, 2); h.wall(e, 'w', 12.6, 'console', 1.8, 0.62, 1); h.post('engine', -2.0, 12.6, 'w'); h.wall(e, 'e', 13.6, 'still', 1.2, 0.65, 1.5); h.air(e, 'laundry', 1.3, 13.2, 2.8, 0.3, 0.7, 2.3, 1); h.wall(e, 'w', 14.5, 'drums', 1.1, 0.9, 1.05); h.hang(e, 'n', -1.6, 'poster', 0.62, 1.15, 0.92);
    },
  },
  // Built to army order, then lived in for years by people who own cushions.
  bulwark: {
    cls: 'gunship',
    layout(p) {
      const cock = p.room('cockpit', 'cockpit', -2.9, 2.9, -16.6, -11.4, 2.6, { front: true }), deck = p.room('ops', 'gun deck', -5.2, 5.2, -11.1, -5.7, 2.75), spine = p.room('corridor', 'main passage', -1.1, 1.1, -5.4, 7, 2.6);
      const mess = p.room('galley', 'mess', -5.9, -1.4, -5.4, 0.2, 2.6), lock = p.room('airlock', 'airlock', -4.6, -1.4, 0.5, 3.6, 2.5), arms = p.room('armoury', 'armoury', -5.9, -1.4, 3.9, 7, 2.6);
      const bunk = p.room('bunks', 'bunk room', 1.4, 5.9, -5.4, 0.3, 2.6), rest = p.room('quarters', 'ready room', 1.4, 5.9, 0.6, 7, 2.6), hold = p.room('hold', 'hold', -4.7, 4.7, 7.3, 12.9, 3.2), eng = p.room('engine', 'engine room', -4.2, 4.2, 13.2, 18.8, 3.2);
      p.door(cock, deck, 0, 1.7); p.door(deck, spine, 0, 1.7); p.door(spine, mess, -1.2); p.door(spine, lock, 2.05); p.door(spine, arms, 5.6); p.door(spine, bunk, -1.2); p.door(spine, rest, 2.4); p.door(spine, hold, 0, 1.7); p.door(hold, eng, 0, 1.7);
      for (const s of ['w', 'e'] as const) { p.pane(deck, s, -8.4, 1.9, 1.2, 2); p.pane(cock, s, -12.6, 1.4, 0.95, 2); }
      p.pane(mess, 'w', -3.6, 1.2, 1.1, 1.8); p.pane(rest, 'e', 2.4, 1.2, 1.05, 1.75);
    },
    furnish(h) {
      const c = h.room('cockpit'), d = h.room('gun deck'), s = h.room('main passage'), g = h.room('mess'), n = h.room('bunk room'), q = h.room('ready room'), a = h.room('armoury'), o = h.room('hold'), e = h.room('engine room');
      h.cockpit(c, { twin: true }); h.post('window', -2.2, -12.6, 'w'); h.hang(c, 's', -1.95, 'notes', 0.9, 1.2, 0.7); h.hang(c, 's', 1.95, 'poster', 0.62, 1.15, 0.92);
      for (const k of ['w', 'e'] as const) { const gun = h.wall(d, k, -8.4, 'gunpost', 2.1, 1.5, 1.2, { see: false, boxes: [[-1.05, 1.05, 0, 1.2, -0.75, -0.05], [-0.36, 0.36, 0, 1.2, -0.05, 0.75]] }), m = k === 'w' ? 1 : -1; if (gun) h.post('guns', gun.x + m * 1.32, -8.4, k); for (const z of [-10.4, -6.4]) h.wall(d, k, z, 'shells', 1.1, 0.5, 1.2); }
      h.put(d, 'holo', 0, -8.4, 1.5, 1.5, 0.95); h.hang(d, 'n', -3.4, 'chalk', 1.4, 1.2, 0.8); h.hang(d, 'n', 3.2, 'poster', 0.62, 1.15, 0.92); h.hang(d, 's', 2.9, 'tally', 1.5, 1.3, 0.6); h.wall(d, 's', -3.3, 'bank', 1.8, 0.55, 2.05); h.wall(d, 'n', 3.2, 'pots', 1.4, 0.35, 0.75); h.wall(d, 'n', -1.9, 'crates', 1.1, 0.7, 1.1);
      h.hang(s, 'w', 0.28, 'marks', 0.5, 0.9, 1.1); h.hang(s, 'e', 0.3, 'photos', 1, 1.3, 0.7); h.hang(s, 'w', 3.62, 'notes', 0.9, 1.2, 0.7); h.rug(s, 0, 1.2, 9, 1.05, 1); h.wall(s, 'e', 5, 'pots', 1.1, 0.26, 0.75);
      h.kitchen(g, 'n', -4, 2.8); h.wall(g, 'n', -2.02, 'icebox', 0.75, 0.66, 1.9); h.table(g, -4.35, -2.1, 2, 0); h.souvenirs(g, 's', -4.95); h.hang(g, 's', -2.4, 'clock', 0.5, 1.6, 0.4); h.fairy(g); h.plants(g, [-5.6, -4.2]);
      h.sitter('bunk', h.wall(n, 'e', -4.25, 'twin', 2.1, 0.95, 1.95)); h.wall(n, 'e', -0.85, 'twin', 2.1, 0.95, 1.95); h.wall(n, 'n', 2.4, 'charger', 0.9, 0.5, 2.05); h.wall(n, 's', 3.4, 'wardrobe', 1.6, 0.55, 1.95); h.wall(n, 'e', -2.55, 'pots', 1, 0.35, 0.75); h.rug(n, 3.3, -2.4, 2.4, 1.6, 1); h.wall(n, 'w', -4.2, 'writing', 1.2, 0.55, 0.78); h.hang(n, 'w', -4.2, 'photos', 1, 1.25, 0.7); h.air(n, 'pendant', 3.4, -2.4, 0.4, 0.4, 0.5);
      h.sitter('window', h.wall(q, 'e', 2.4, 'couch', 2.2, 0.85, 0.86)); h.put(q, 'lowtable', 3.65, 2.4, 1.1, 0.6, 0.42, 1); h.wall(q, 's', 4.6, 'telly', 1.3, 0.45, 1.1); h.wall(q, 'e', 5.35, 'weights', 1.7, 1.1, 1.15); h.hang(q, 's', 2.6, 'darts', 0.7, 1.35, 0.7); h.hang(q, 'n', 2.3, 'poster', 0.62, 1.15, 0.92); h.wall(q, 'n', 4.4, 'books', 1.4, 0.35, 1.9); h.wall(q, 'w', 5, 'pots', 1, 0.35, 0.75); h.rug(q, 3.5, 2.5, 2.8, 1.9, 1); h.air(q, 'pendant', 3.6, 2.7, 0.4, 0.4, 0.6); h.fairy(q);
      h.lock(h.room('airlock'));
      h.wall(a, 'w', 5.4, 'rack', 1.8, 0.35, 2); h.wall(a, 'n', -4.6, 'rack', 1.6, 0.35, 2); h.wall(a, 's', -3.9, 'hobby', 2, 0.75, 0.95); h.wall(a, 's', -5.35, 'locker', 0.8, 0.5, 1.95);
      for (const z of [7.95, 9, 10.05, 11.1, 12.2]) { h.hold(o, -4.05, z); if (z > 9.5 || z < 8) h.hold(o, 4.05, z); }
      h.wall(o, 'n', 2.6, 'crates', 1.3, 0.8, 1.15); h.post('hold', 2.9, 9.1, 'w'); h.hang(o, 'n', -2, 'chalk', 1.2, 1.2, 0.8); h.air(o, 'hammock', -1.8, 10.1, 2.8, 0.9, 0.7, 2.05, 1); h.hang(o, 's', 2.4, 'tools', 0.9, 1.15, 0.9);
      h.put(e, 'core', 0, 16.6, 1.9, 1.9, e.h, 2); for (const k of [-1, 1]) h.put(e, 'gen', k * 2.4, 17.6, 1.3, 0.9, 1.1, 2); h.wall(e, 'w', 14.9, 'console', 2, 0.62, 1); h.post('engine', -2.95, 14.9, 'w'); h.wall(e, 'e', 14.8, 'still', 1.3, 0.7, 1.5); h.air(e, 'laundry', 2.3, 15.9, 2.8, 0.3, 0.7, 2.4, 1); h.hang(e, 'n', -2.4, 'poster', 0.62, 1.15, 0.92); h.wall(e, 'n', 2.4, 'locker', 1.2, 0.5, 1.95);
    },
  },
  // A small house on the front of a very large shed.
  drayhorse: {
    cls: 'freighter',
    layout(p) {
      const hold = p.room('hold', 'big hold', -7.6, 7.6, 0, 23, 6.2, { upper: 2.7 }), hall = p.room('corridor', 'hallway', -1.2, 1.2, -9.4, -T, 2.6), cock = p.room('cockpit', 'cab', -3.1, 3.1, -14.9, -9.7, 2.7, { front: true });
      const galley = p.room('galley', 'kitchen', -7, -1.5, -7.4, -T, 2.6), bunk = p.room('bunks', 'bunk room', 1.5, 6.4, -4.7, -T, 2.6), den = p.room('quarters', 'den', 1.5, 6.4, -9.4, -5, 2.6);
      const lock = p.room('airlock', 'airlock', -10.9, -7.9, 13, 16.3, 2.5), eng = p.room('engine', 'engine room', -5.6, 5.6, 23.3, 30.3, 4.3);
      p.door(hold, hall, 0, 1.7); p.door(hall, galley, -4); p.door(hall, bunk, -2.4); p.door(hall, den, -7.4); p.door(hall, cock, 0, 1.7); p.door(hold, galley, -4.4); p.door(lock, hold, undefined, 1.7); p.door(hold, eng, -2.6, 1.7); p.door(hold, eng, 2.6, 1.7);
      p.pane(galley, 'w', -5.4, 1.4, 1.1, 1.9); p.pane(galley, 'w', -2, 1.2, 1.1, 1.9); p.pane(den, 'e', -7.3, 1.4, 1.05, 1.85); for (const s of ['w', 'e'] as const) p.pane(cock, s, -11, 1.4, 0.95, 2);
    },
    furnish(h) {
      const { p } = h, c = h.room('cab'), s = h.room('hallway'), g = h.room('kitchen'), n = h.room('bunk room'), q = h.room('den'), o = h.room('big hold'), e = h.room('engine room');
      gallery(new Fit(p, o), [11.5]);
      h.cockpit(c, { twin: true }); h.post('window', -2.4, -11, 'w'); h.hang(c, 's', -2, 'notes', 0.9, 1.2, 0.7); h.hang(c, 's', 2, 'poster', 0.62, 1.15, 0.92);
      h.hang(s, 'w', -8.4, 'photos', 1.3, 1.3, 0.7); h.hang(s, 'e', -4.85, 'marks', 0.5, 0.9, 1.1); h.hang(s, 'w', -1.8, 'poster', 0.62, 1.15, 0.92); h.rug(s, 0, -4.8, 7.4, 1.1, 1);
      h.kitchen(g, 'n', -4.1, 2.8); h.wall(g, 'n', -2.28, 'icebox', 0.75, 0.66, 1.9); h.booth(g, 'w', -5.4, 2.4); h.table(g, -4.4, -3.05, 2.2, 0); h.souvenirs(g, 's', -2.4); h.hang(g, 's', -6.3, 'chalk', 1, 1.2, 0.8); h.fairy(g); h.plants(g, [-6.6, -3.7], [-1.95, -5.6]);
      h.sitter('bunk', h.wall(n, 'e', -2.5, 'den', 2.1, 1.1, 0.62)); h.wall(n, 'n', 4.4, 'twin', 2.1, 0.95, 1.95); h.wall(n, 'n', 2.4, 'charger', 0.9, 0.5, 2.05); h.wall(n, 's', 3.6, 'wardrobe', 1.6, 0.55, 1.95); h.wall(n, 's', 5.2, 'writing', 1.2, 0.55, 0.78); h.rug(n, 3.6, -2.4, 2, 1.4, 1); h.fairy(n);
      h.wall(q, 'e', -7.3, 'couch', 2.3, 0.85, 0.86); h.put(q, 'armchair', 3.4, -8.85, 1, 1, 1, 0); h.wall(q, 'n', 5.2, 'books', 1.5, 0.35, 1.9); h.wall(q, 's', 4.2, 'telly', 1.4, 0.45, 1.1); h.wall(q, 's', 2.45, 'pots', 1, 0.35, 0.75); h.rug(q, 3.7, -7.2, 2.5, 1.8, 0); h.put(q, 'lowtable', 4.5, -7.3, 1.1, 0.6, 0.42, 1); h.air(q, 'pendant', 3.8, -7.2, 0.4, 0.4, 0.6);
      h.lock(h.room('airlock'));
      for (const z of [4.9, 11.5 + 5.6]) for (const x of [-3.75, 0, 3.75]) for (const y of [0]) h.hold(o, x, z, 2.4, 4.6, x ? 2 : 1 + y, 2.45);
      for (const x of [-2.7, -1.45, 1.45, 2.7]) h.hold(o, x, 9.35);
      h.wall(o, 'n', 2.9, 'hobby', 2.4, 0.75, 0.95); h.post('hold', 2.9, 1.35, 'n'); h.hang(o, 's', 0, 'hoop', 1.8, 2.2, 1.6, 0.8); h.hang(o, 'n', -2.2, 'chalk', 1.2, 1.2, 0.8);
      h.put(e, 'core', 0, 27.2, 2.4, 2.4, e.h, 2); for (const k of [-1, 1]) h.put(e, 'turbine', k * 4.3, 27.4, 1.9, 3.6, 2.2, 0); h.wall(e, 's', 0, 'console', 2.2, 0.62, 1); h.post('engine', 0, 29.2, 's'); for (const k of [-1, 1]) p.ways.push(V(k * 2.1, 0, 28.9)); h.wall(e, 's', -3, 'still', 1.3, 0.7, 1.5); h.wall(e, 'e', 24.4, 'hobby', 1.7, 0.75, 0.95); h.hang(e, 'n', 0, 'tools', 0.9, 1.15, 0.9); h.air(e, 'laundry', 2.35, 27.3, 3.2, 0.3, 0.7, 2.5, 1);
    },
  },
  // A warship with a proper galley, and a piano nobody will admit to having requisitioned.
  palatine: {
    cls: 'capital',
    layout(p) {
      const hall = p.room('corridor', 'main passage', -1.3, 1.3, -17.7, 8, 2.8), br = p.room('bridge', 'bridge', -6, 6, -27.5, -18, 3.9, { front: true });
      const cap = p.room('quarters', 'your cabin', -7.6, -1.6, -17.7, -12, 2.7), ops = p.room('ops', 'gunnery', -7.6, -1.6, -11.7, -5.9, 2.7), lock = p.room('airlock', 'airlock', -4.8, -1.6, -5.6, -2.5, 2.6), med = p.room('medbay', 'sickbay', -7.6, -1.6, -2.2, 2.8, 2.7), arms = p.room('armoury', 'armoury', -7.6, -1.6, 3.1, 8, 2.7);
      const mess = p.room('galley', 'mess', 1.6, 9.4, -17.7, -9.4, 2.8), snug = p.room('quarters', 'wardroom', 1.6, 9.4, -9.1, -3.4, 2.8), b1 = p.room('bunks', 'port watch', 1.6, 7.6, -3.1, 2.3, 2.6), b2 = p.room('bunks', 'starboard watch', 1.6, 7.6, 2.6, 8, 2.6);
      const hold = p.room('hold', 'hold', -7, 7, 8.3, 21.3, 4.4), eng = p.room('engine', 'engine room', -6.4, 6.4, 21.6, 30, 4.6);
      p.door(hall, br, 0, 1.7); p.door(hall, cap, -14.2); p.door(hall, ops, -8.6); p.door(hall, lock, -4.05); p.door(hall, med, 0.6); p.door(hall, arms, 5.6); p.door(hall, mess, -15.6); p.door(hall, mess, -10.8); p.door(mess, snug, 7.6); p.door(hall, snug, -5.2); p.door(hall, b1, -0.6); p.door(hall, b2, 5); p.door(hall, hold, 0, 1.7); p.door(hold, eng, -3, 1.7); p.door(hold, eng, 3, 1.7);
      for (const z of [-16, -13.4]) p.pane(mess, 'e', z, 1.6, 1.1, 1.95); p.pane(mess, 'e', -10.8, 1.6, 1.1, 1.95); p.pane(snug, 'e', -6.2, 2, 1.05, 1.95); p.pane(cap, 'w', -14.8, 1.8, 1.05, 1.9); for (const z of [-10.2, -7.4]) p.pane(ops, 'w', z, 1.6, 1.2, 2);
      p.pane(b1, 'e', -0.4, 0.75, 1.05, 1.75); p.pane(b2, 'e', 5.3, 0.75, 1.05, 1.75); for (const s of ['w', 'e'] as const) p.pane(br, s, -20.6, 2.2, 0.95, 2.4);
    },
    furnish(h) {
      const { p } = h, b = h.room('bridge'), s = h.room('main passage'), c = h.room('your cabin'), d = h.room('gunnery'), m = h.room('sickbay'), a = h.room('armoury'), g = h.room('mess'), w = h.room('wardroom'), b1 = h.room('port watch'), b2 = h.room('starboard watch'), o = h.room('hold'), e = h.room('engine room');
      // The bridge: one good chair, and everybody else where they can be heard.
      const z = b.z0;
      h.put(b, 'dais', 0, z + 4.7, 4.4, 4, 0.4, 0, { must: true, boxes: [[-2.2, 2.2, 0, 0.2, -2, 2], [-1.8, 1.8, 0, 0.4, -1.6, 1.6]] });
      h.put(b, 'throne', 0, z + 4.2, 0.85, 0.85, 1.45, 2, { must: true, see: false, y: 0.4 }); p.seat = { pos: V(0, 0.4, z + 5.2), face: V(0, 0, -1), eye: V(0, 1.78, z + 4) }; p.keep(-0.7, 0.7, z + 4.7, z + 7.2, 0.4);
      for (const k of [-1, 1]) h.put(b, 'stand', k * 1.35, z + 3.5, 0.7, 0.5, 0.95, k > 0 ? 3 : 1, { y: 0.4, must: true });
      h.post('helm', -2.3, z + 2, 'n'); h.post('guns', 2.3, z + 2, 'n'); for (const x of [-2.3, 2.3]) h.put(b, 'desk', x, z + 1.1, 2.6, 0.75, 1.15, 0); for (const x of [-4.7, 4.7]) h.put(b, 'desk', x, z + 1.6, 1.7, 0.75, 1.15, 0); for (const k of ['w', 'e'] as const) h.wall(b, k, z + 3.9, 'desk', 1.9, 0.75, 1.15);
      h.post('window', 5.2, -20.6, 'e'); h.wall(b, 's', 4.4, 'bank', 2.2, 0.6, 2.1); h.wall(b, 's', -2.6, 'pots', 1.4, 0.35, 0.75); h.wall(b, 's', -4.6, 'books', 1.6, 0.35, 1.9); h.hang(b, 's', 2.2, 'clock', 0.5, 1.7, 0.4); h.rug(b, 0, z + 7.9, 3.4, 1.8);
      h.rug(s, 0, -12.6, 7.6, 1.1, 1); h.rug(s, 0, -3.6, 7.6, 1.1, 1); h.rug(s, 0, 4.6, 5, 1.1, 1); h.hang(s, 'w', -11.85, 'photos', 1.5, 1.3, 0.7); h.hang(s, 'e', -13.2, 'poster', 0.62, 1.15, 0.92); h.hang(s, 'w', -6.4, 'notes', 1, 1.2, 0.7); h.hang(s, 'e', -3.1, 'marks', 0.5, 0.9, 1.1); h.wall(s, 'e', -8.5, 'pots', 1.4, 0.32, 0.75); h.wall(s, 'w', 3, 'pots', 1.4, 0.32, 0.75); h.hang(s, 'e', 2.2, 'poster', 0.62, 1.15, 0.92);
      h.sitter('bunk', h.wall(c, 'w', -14.8, 'den', 2.3, 1.4, 0.62)); h.wall(c, 'n', -5.6, 'books', 1.8, 0.35, 1.9); h.wall(c, 'n', -3.2, 'charger', 0.9, 0.5, 2.05); h.wall(c, 's', -6.6, 'wardrobe', 1.4, 0.55, 1.95); h.wall(c, 's', -4.6, 'writing', 1.5, 0.6, 0.78); h.hang(c, 's', -4.6, 'photos', 1.1, 1.25, 0.7); h.put(c, 'armchair', -2.6, -12.6, 1, 1, 1, 2); h.rug(c, -4.3, -14.8, 2.5, 1.8, 1); h.fairy(c); h.air(c, 'pendant', -4.2, -14.8, 0.4, 0.4, 0.6);
      for (const z of [-10.2, -7.4]) { const gun = h.wall(d, 'w', z, 'gunpost', 2, 1.5, 1.2, { see: false, boxes: [[-1, 1, 0, 1.2, -0.75, -0.05], [-0.36, 0.36, 0, 1.2, -0.05, 0.75]] }); if (gun) h.post('guns', gun.x + 1.32, z, 'w'); } h.put(d, 'holo', -3.4, -10.4, 1.3, 1.3, 0.95); h.wall(d, 's', -3.4, 'bank', 1.8, 0.55, 2.05); h.wall(d, 'n', -5.8, 'shells', 1.1, 0.5, 1.2); h.hang(d, 'n', -3.4, 'tally', 1.5, 1.4, 0.6);
      h.lock(h.room('airlock'));
      for (const x of [-6.4, -4.2]) h.wall(m, 'n', x, 'bed', 2, 0.95, 0.95); h.wall(m, 's', -6.4, 'fridge', 0.85, 0.65, 2); h.wall(m, 's', -4.6, 'desk', 1.6, 0.75, 1.15); h.wall(m, 'w', 0.8, 'pots', 1.2, 0.35, 0.75); h.hang(m, 's', -2.6, 'poster', 0.62, 1.15, 0.92);
      h.wall(a, 'w', 4.6, 'rack', 1.8, 0.35, 2); h.wall(a, 'w', 6.7, 'rack', 1.8, 0.35, 2); h.wall(a, 'n', -4.6, 'rack', 1.8, 0.35, 2); h.put(a, 'workbench', -4.7, 5.7, 2.2, 0.8, 1.02, 1); h.wall(a, 's', -3.6, 'locker', 1.6, 0.5, 1.95);
      h.kitchen(g, 'n', 5.4, 3.8); h.wall(g, 'n', 7.85, 'icebox', 0.8, 0.66, 1.9); h.table(g, 5.6, -14.1, 3.2, 0); h.table(g, 5.6, -11.5, 3.2, 0); h.souvenirs(g, 's', 4.2); h.hang(g, 's', 2.5, 'chalk', 1.2, 1.2, 0.8); h.fairy(g); h.plants(g, [9, -14.7], [9, -12.1], [2, -13.2]); h.wall(g, 'w', -13.2, 'pots', 1.6, 0.35, 0.75);
      h.sitter('window', h.wall(w, 'e', -6.2, 'couch', 2.4, 0.9, 0.86)); h.wall(w, 's', 4.2, 'piano', 1.5, 0.95, 1.25, { boxes: [[-0.75, 0.75, 0, 1.25, -0.475, 0.12], [-0.35, 0.35, 0, 0.5, 0.2, 0.475]] }); h.wall(w, 'n', 3.4, 'books', 2.2, 0.35, 1.9); h.put(w, 'armchair', 5.6, -8.45, 1, 1, 1, 0); h.wall(w, 's', 6.8, 'telly', 1.5, 0.45, 1.1); h.hang(w, 'w', -7.7, 'poster', 0.62, 1.15, 0.92); h.rug(w, 5.4, -6.1, 3.2, 2.2); h.put(w, 'lowtable', 6.9, -6.2, 1.2, 0.65, 0.42, 1); h.air(w, 'pendant', 5.4, -6.2, 0.4, 0.4, 0.6); h.air(w, 'pendant', 8, -4.4, 0.4, 0.4, 0.6); h.wall(w, 's', 8.5, 'pots', 1, 0.35, 0.75);
      for (const [r, y] of [[b1, -3.1], [b2, 2.6]] as const) { h.wall(r, 'e', y + 1.1, 'twin', 2.1, 0.95, 1.95); h.wall(r, 'e', y + 4.3, 'twin', 2.1, 0.95, 1.95); h.wall(r, 'n', 5, 'twin', 2.1, 0.95, 1.95); h.wall(r, 's', 2.7, 'wardrobe', 1.6, 0.55, 1.95); h.wall(r, 's', 4.6, 'writing', 1.3, 0.55, 0.78); h.hang(r, 's', 4.6, 'photos', 1, 1.25, 0.7); h.rug(r, 4.3, y + 2.8, 2.4, 1.6, 1); h.air(r, 'pendant', 4.3, y + 2.8, 0.4, 0.4, 0.5); h.fairy(r); }
      h.post('bunk', 3.6, 5.4, 'w');
      for (const z of [11.1, 16.6]) for (const x of [-5.6, 5.6]) h.hold(o, x, z, 2.4, 4.6, 1, 2.45); for (const x of [-1.9, 1.9]) for (const z of [12.2, 13.25, 15.6, 16.65]) h.hold(o, x, z);
      h.wall(o, 'n', -3, 'hobby', 2.2, 0.75, 0.95); h.post('hold', -3, 9.68, 'n'); h.hang(o, 's', 0, 'hoop', 1.8, 2.2, 1.6, 0.8); h.hang(o, 'n', 2.6, 'chalk', 1.4, 1.2, 0.8); h.wall(o, 's', 5.9, 'weights', 1.7, 1.1, 1.15);
      h.put(e, 'core', 0, 25.9, 2.5, 2.5, e.h, 2); for (const k of [-1, 1]) { h.put(e, 'turbine', k * 5, 26, 1.9, 3.6, 2.2, 0); h.put(e, 'gen', k * 2.6, 28.6, 1.6, 1, 1.15, 2); } h.wall(e, 's', 0, 'console', 2.2, 0.62, 1); h.post('engine', 0, 28.9, 's'); h.wall(e, 's', -4.8, 'still', 1.4, 0.7, 1.5); h.wall(e, 'n', 0, 'hobby', 2, 0.75, 0.95); h.air(e, 'laundry', 2.4, 25.8, 3.2, 0.3, 0.7, 2.6, 1);
    },
  },
};

/** A ship's plan. The rooms and furniture never vary; `seed` only shuffles the small things. */
export function homePlan(id: HomeId, seed: number): { plan: Plan; home: Home } {
  let home!: Home;
  const s = SHIPS[id], drawn: Drawn = { layout: (p) => s.layout(p), furnish: (p) => {
    home = new Home(p); s.furnish(home);
    // Stepping stones down the passages, so that no two are too far apart to join.
    for (const q of p.rooms) if (q.kind === 'corridor') for (let z = q.z0 + 0.7; z < q.z1 - 0.5; z += 1.5) p.ways.push(V((q.x0 + q.x1) / 2, q.y, z));
    home.settle(); } };
  return { plan: new Plan(s.cls, false, seed, drawn), home };
}

/** Makes somebody else's old ship livable: shelf, cargo places and posts, all fitted round what is there. The layout is not touched. */
export function settleIn(p: Plan, seed: number): Home {
  const h = new Home(p), rng = new Rng(hash32(seed, 0x40e)), r = () => rng.next(), lanes = p.nodes.flatMap((n) => n.to.map((j) => [n.pos, p.nodes[j]!.pos] as const));
  const near = (x: number, z: number, y: number, W: number, D: number) => lanes.some(([a, b]) => {
    if (Math.min(a.y, b.y) > y + 1.8 || Math.max(a.y, b.y) < y - 0.5) return false;
    for (let i = 0, n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.15) || 1; i <= n; i++) { const u = a.x + ((b.x - a.x) * i) / n - x, v = a.z + ((b.z - a.z) * i) / n - z; if (Math.hypot(Math.max(Math.abs(u) - W / 2, 0), Math.max(Math.abs(v) - D / 2, 0)) < 0.45) return true; }
    return false;
  });
  const stands = [...p.crates.map((c) => c.pos), p.seat.pos, p.airlock.pos];
  const fits = (q: Room, s: Side, at: number, w: number, d: number) => { const X = s === 'e' || s === 'w', x = s === 'w' ? q.x0 + d / 2 : s === 'e' ? q.x1 - d / 2 : at, z = s === 'n' ? q.z0 + d / 2 : s === 's' ? q.z1 - d / 2 : at, W = X ? d : w, D = X ? w : d; return !near(x, z, q.y, W, D) && !stands.some((c) => Math.hypot(Math.max(Math.abs(c.x - x) - W / 2, 0), Math.max(Math.abs(c.z - z) - D / 2, 0)) < 0.5); };
  /** Tries every wall of the given rooms. */
  const seek = (kinds: readonly RoomKind[], w: number, d: number, n: number, use: (q: Room, s: Side, at: number) => boolean) => {
    let got = 0;
    for (const k of kinds) for (const q of p.rooms) if (q.kind === k) for (const s of ['e', 'w', 's', 'n'] as const) {
      const [a, b] = s === 'e' || s === 'w' ? [q.z0, q.z1] : [q.x0, q.x1];
      for (let u = a + w / 2 + 0.05; u < b - w / 2 - 0.04 && got < n; u += 0.3) if (fits(q, s, u, w, d) && use(q, s, u)) { got++; u += w - 0.25; }
      if (got >= n) return got;
    }
    return got;
  };
  const living: RoomKind[] = ['galley', 'cabin', 'quarters', 'bunks', 'lobby', 'office', 'corridor', 'hold', 'ore', 'stores', 'engine', 'medbay', 'ops', 'bridge', 'cockpit'];
  if (!seek(living, 1.7, 0.4, 1, (q, s, at) => { const x = p.wall(q, s, at, 'souvenirs', 1.7, 0.4, 2.12); if (x) h.shelf = x; return !!x; })) seek(living, 1.7, 0.24, 1, (q, s, at) => { if (p.holes(q, s).some((g) => at + 0.95 > g.a && at - 0.95 < g.b)) return false; h.shelf = p.wall(q, s, at, 'ledge', 1.7, 0.24, 0.95, { y: 1.2, ghost: true, must: true }); return true; });
  const box = (q: Room, s: Side, at: number) => { const x = p.wall(q, s, at, 'stow', 1.15, 0.98, 0.82); if (!x) return false; for (const b of x.solids) b.leaf = true; h.stow.push(x); if (q.h > 2.4 && x.solids[0]) { const y = p.put(q, 'stow', x.x, x.z, 1.15, 0.98, 0.82, x.q, { y: 0.82, must: true })!; for (const b of y.solids) b.leaf = true; h.stow.push(y); } return true; };
  const small = p.cls === 'shuttle' || p.cls === 'courier';
  if (seek(['hold', 'ore'], 1.15, 0.98, small ? 6 : 14, box) < 4) seek(['stores', 'cabin', 'engine', 'corridor', 'galley', 'bunks', 'lobby'], 1.15, 0.98, 4, box);
  if (!h.stow.length) seek(living, 1.15, 0.98, 2, box);
  // A ship too full for that has lids to stack things on.
  if (h.stow.length < 4) for (const c of p.crates) if ((c.kind === 'cargo' || c.kind === 'safe') && c.piece.y - c.piece.room.y < 0.1 && c.piece.room.h > 2.1 && !h.stow.some((x) => Math.hypot(x.x - c.piece.x, x.z - c.piece.z) < 0.9)) {
    const o = c.piece, x = p.put(o.room, 'stow', o.x, o.z, Math.min(1.1, o.w - 0.04), o.d - 0.04, 0.72, o.q, { y: o.y - o.room.y + o.h, must: true })!;
    for (const b of x.solids) b.leaf = true;
    h.stow.push(x);
  }
  // Failing even that, one box on top of a tall locker.
  if (h.stow.length < 2) for (const c of p.crates) if (c.kind === 'locker' && c.piece.room.h > 2.55 && h.stow.length < 2) { const o = c.piece, x = p.put(o.room, 'stow', o.x, o.z, 0.7, 0.5, 0.42, o.q, { y: o.h, must: true })!; for (const b of x.solids) b.leaf = true; h.stow.push(x); }
  for (const [k, w, y, tall] of [['fairy', 0, 0, 0], ['poster', 0.62, 1.15, 0.92], ['photos', 1, 1.3, 0.7], ['chalk', 1, 1.2, 0.8]] as const) {
    if (k === 'fairy') { for (const q of p.rooms) if ((q.kind === 'galley' || q.kind === 'bunks' || q.kind === 'cabin') && q.h < 3.4) h.fairy(q); continue; }
    seek(living, w, 0.05, 2, (q, s, at) => {
      const X = s === 'e' || s === 'w', c = X ? (s === 'e' ? q.x1 : q.x0) : s === 's' ? q.z1 : q.z0;
      if (q.front || p.holes(q, s).some((g) => at + w > g.a - 0.3 && at - w < g.b + 0.3) || p.pieces.some((o) => o.room === q && o.y + o.h > q.y + y && Math.abs((X ? o.x : o.z) - c) < 0.8 && Math.abs((X ? o.z : o.x) - at) < w / 2 + Math.max(o.w, o.d) / 2 + 0.05)) return false;
      return !!h.hang(q, s, at, k, w, y, tall);
    });
  }
  h.settle();
  p.solids.sort();
  // Everybody finds something to stand near.
  const wants: [PostKind, readonly RoomKind[]][] = [['helm', ['cockpit', 'bridge']], ['galley', ['galley', 'cabin']], ['engine', ['engine']], ['hold', ['hold', 'ore', 'stores', 'cabin']], ['bunk', ['bunks', 'quarters', 'cabin']], ['window', ['corridor', 'lobby', 'airlock', 'galley', 'cabin', 'cockpit']], ['guns', ['ops', 'armoury', 'bridge', 'cockpit', 'engine']]];
  const good = p.nodes.filter((n) => !p.doors.some((d) => Math.hypot(d.x - n.pos.x, d.z - n.pos.z) < 1.05) && n.pos.distanceTo(p.seat.pos) > 0.9 && n.pos.distanceTo(p.airlock.pos) > 1.2 && Math.abs(n.pos.y - p.rooms[n.room]!.y) < 0.1);
  for (const pass of [1.6, 0.95]) for (const [kind, kinds] of wants) {
    if (h.posts.length >= 7 && pass < 1) break;
    if (pass < 1 && h.posts.some((q) => q.kind === kind)) continue;
    for (const k of kinds) {
      const c = good.filter((n) => p.rooms[n.room]!.kind === k && h.posts.every((q) => q.pos.distanceTo(n.pos) > pass)); if (!c.length) continue;
      const n = c[Math.floor(r() * c.length)]!, q = p.rooms[n.room]!, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, f = V(cx - n.pos.x, 0, cz - n.pos.z);
      h.posts.push({ kind, pos: n.pos.clone(), face: f.lengthSq() < 0.05 ? V(0, 0, -1) : f.normalize(), sit: false }); break;
    }
  }
  for (const n of good) if (h.posts.length < 6 && h.posts.every((q) => q.pos.distanceTo(n.pos) > 0.9)) h.posts.push({ kind: 'hold', pos: n.pos.clone(), face: V(0, 0, 1), sit: false });
  return h;
}
