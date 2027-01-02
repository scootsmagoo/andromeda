import * as THREE from 'three';
import { damp, type Rgb, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Props } from '../render/crowd-props';
import { AVENUE, walkWidth, type Block, type CityLayout } from '../universe/citylayout';
import type { CityLook } from '../universe/citylook';
import { streetPlan } from '../universe/streetplan';
import { inClear } from '../universe/transit';
import { dirToFace } from '../universe/cubesphere';
import type { Fall } from './falls';
import type { Footing } from './footing';
import { Passers } from '../universe/passers';
import { PEOPLES, kinCast, type PeopleId } from '../universe/peoples';
import { homely, type Doing } from '../universe/enclave/home-life';
import { Nerves, type Nerve } from './nerves';
import { HERE, Press } from './steer';

/**
 * Who is out in a town: couples and families on their way somewhere, corners where people wait to cross,
 * friends in a knot, queues, window shoppers, somebody with an instrument. What stands about is the same every
 * time you pass; those walking go from corner to corner of the street grid for as long as they are near.
 */

/** Benches and stalls, from whoever furnishes the streets. Block metres; the front looks along (-sin a, cos a). */
export interface Furniture { k: string; x: number; z: number; a: number }
export const furnished: { plan: ((o: Block, look: CityLook, style: CityLayout['style']) => readonly Furniture[]) | null } = { plan: streetPlan };

interface Lane { pos: THREE.Vector3; dir: THREE.Vector3; length: number }
export interface Person {
  slot: number; seed: number; scale: number; cast: number; coat: Rgb | null; trim: Rgb;
  /** Feet, planet axes. */
  p: THREE.Vector3;
  face: THREE.Vector3;
  speed: number;
  /** What to do with idle hands: 0 nothing, 1 talk, 2 arms folded, 3 reading, 4 behind the back. 255 as they please. */
  idle: number;
  /** Crouch as crowd.ts has it: 2 sitting on the ground, 3 on a bench. */
  sit: number;
  plays: boolean;
  /** 0 to 1 as they come into being. */
  here: number;
  /** Seconds still standing for somebody who spoke to them. */
  held: number;
  /** Which way they face when nobody is bothering them. */
  home: THREE.Vector3;
  /** Where a car has put them, for as long as that lasts: see falls.ts. */
  hit?: Fall | null;
  /** On something that moves, which sees to them: a car hitting it is not a car hitting them. */
  aboard?: boolean;
  /** Which of the peoples they are, if any, and how that makes them for height. */
  kin: PeopleId | null; tall: number;
  /** Sitting, or busy with both hands: not to be pushed about. */
  rooted?: boolean;
  /** What has upset them, if anything has. */
  nerve?: Nerve | null;
  /** Metres a second their feet go with nowhere to be: turning round takes steps too. */
  step?: number;
  /** What their hands are at, in a quarter of their own. */
  does?: Doing;
}
interface Spot { x: number; z: number; dx: number; dz: number; idle: number; sit?: number; small?: boolean; plays?: boolean; does?: Doing; own?: boolean }
interface Scene { /** Round what middle they go, and how fast. */ ring?: { at: THREE.Vector3; turn: number }; /** Belongs to the quarter: these come out first. */ home?: boolean; at: THREE.Vector3; spots: Spot[]; /** Clear ground they need round them. */ room: number; /** Something turned out to be in the way. */ dud: boolean; seed: number; o: Block; who: Person[] | null; d: number }
interface Site { o: Block; look: CityLook; corner: THREE.Vector3[]; scenes: Scene[]; yard: boolean }
interface Party {
  who: Person[]; pet: number; lane: Lane | null; end: number;
  site: Site; from: number; to: number;
  /** Next corner is over the road: which way that road runs. */
  over: -1 | 0 | 1;
  goal: THREE.Vector3; lat: number; pace: number; waiting: boolean; yard: boolean; p: THREE.Vector3; dir: THREE.Vector3; dodge: number; h: number; tick: number; /** Seconds without getting anywhere, seconds spent gaping, and whoever of them has been given up on. */ stuck?: number; gaped?: number; lost?: Person | null;
}
const REACH = 255;
/** Share of them who stand about. The rest have somewhere to be. */
const STILL = 0.58;
/** Seconds a car takes to a block of street, as in citytraffic.ts. All of them come over a crossing in the same part of it. */
const BLOCK = 12.5;
const V = () => new THREE.Vector3();
const t0 = V(), t1 = V(), t2 = V(), up = V(), q3: Vec3 = [0, 0, 0];

export class StreetLife {
  readonly people: Person[] = [];
  private sites = new Map<number, Site | null>();
  private parties: Party[] = [];
  /** How many people are close by, 0 to 1, and how late the place stays up: for the ear. */
  stir = 0;
  lively = 0.6;
  private free: number[] = [];
  private rng: Rng;
  private at = new THREE.Vector3(1e12, 0, 0);
  private was = V();
  private going = V();
  private first = true;
  private near: Site[] = [];
  private lanes: readonly Lane[] = [];
  private turn = 0;
  /** How many of those there is room for are out: fewer at night. */
  /** Somebody else fills these streets as well: this share of everybody, no further off than so many metres. */ thin = 1; reach = REACH;
  private busy = 1; /** Everybody is indoors, and staying there. */ hushed = false; private wasHushed = false;

  /** `slots` are the places in the crowd it may use, from `base` on. */
  constructor(private on: Footing, private layout: CityLayout, private slots: number, base: number, seed: number, private props: Props | null, /** Lanes that are not on the street grid: the old quarter has some. Very short ones are places to sit or stand. */ private byways: () => readonly Lane[] = () => []) {
    this.rng = new Rng(seed); this.passers = new Passers(layout); this.nerves = new Nerves(on, this.press);
    for (let i = slots - 1; i >= 0; i--) this.free.push(base + i);
  }

  // -------------------------------------------------------------- the streets

  /** Standing about, but not there yet. */
  private coming: Scene[] = [];
  private todo: [number, number, number][] = [];
  /** Working a block out takes a moment, so while the player walks they are done one at a time. */
  private site(face: number, cx: number, cy: number, now = this.first): Site | null {
    const N = this.layout.N;
    if (cx < 0 || cy < 0 || cx >= N || cy >= N) return null;
    const k = (face * 8192 + cx) * 8192 + cy, had = this.sites.get(k);
    if (had !== undefined) return had;
    if (!now) { this.todo.push([face, cx, cy]); return null; }
    const o = this.layout.block(face, cx, cy);
    if (!o) { this.sites.set(k, null); return null; }
    const w = [walkWidth(cx), walkWidth(cx + 1), walkWidth(cy), walkWidth(cy + 1)].map((v) => v * 0.45) as [number, number, number, number], corner: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) corner.push(this.spot(o, i & 1 ? o.lot[1] + w[1] : o.lot[0] - w[0], i & 2 ? o.lot[3] + w[3] : o.lot[2] - w[2]));
    const yard = o.kind !== 'built' && o.kind !== 'mega' && o.kind !== 'port' && o.kind !== 'quarter';
    const s: Site = { o, look: this.layout.look(o), corner, scenes: [], yard };
    this.furnish(s);
    this.sites.set(k, s);
    return s;
  }
  /** A spot in a block, planet axes, on the ground there. */
  private spot(o: Block, x: number, z: number): THREE.Vector3 {
    this.layout.at(o, x, z, q3);
    return new THREE.Vector3(...q3).multiplyScalar(this.layout.R + this.layout.terrain.height(q3[0], q3[1], q3[2]));
  }
  private roof(o: Block, x: number, z: number) { this.layout.at(o, x, z, q3); return this.layout.roof(q3[0], q3[1], q3[2]); }
  private open(o: Block, x: number, z: number, r = 0.7) {
    for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) if (this.roof(o, x + a, z + b) > -Infinity) return false;
    const p = this.spot(o, x, z);
    this.on.collide(t0.copy(p), r * 0.7);
    return t0.distanceToSquared(p) < 0.01;
  }

  /** The same on somebody's paving or decking, where that is not a wall: null if a body would not fit there, unless `sure`. */
  private stood(o: Block, x: number, z: number, sure: boolean): THREE.Vector3 | null {
    const p = this.spot(o, x, z), h = this.roof(o, x, z), R = this.layout.R; if (h > o.ground + 1.6) return null;
    if (R + h > p.length()) p.setLength(R + h); if (sure) return p;
    this.on.collide(t0.copy(p), 0.2); return t0.distanceToSquared(p) < 0.01 ? p : null;
  }
  /** Everybody in a block who is not going anywhere. */
  private furnish(s: Site) {
    const { o, look } = s, r = new Rng(hash32(o.key, 0x50c1)), quiet = o.kind === 'port' || o.kind === 'quarter' ? 0.35 : 1, full = (0.35 + 0.65 * look.lively) * (0.55 + 0.45 * o.density) * quiet;
    const add = (spots: Spot[], room = 0.3) => {
      const m = spots[0]!;
      if (inClear(o.clear, m.x, m.z, 0.6)) return;
      this.layout.at(o, m.x, m.z, q3);
      s.scenes.push({ at: new THREE.Vector3(...q3).multiplyScalar(this.layout.R + o.ground), room, dud: false, spots, seed: r.seed(), o, who: null, d: 0 });
    };
    /** Friends round nothing in particular, each facing the middle. */
    const knot = (x: number, z: number, n: number, sit = 0) => {
      const a0 = r.range(0, 6.28), R = (n === 2 ? 0.48 : 0.45 + n * 0.12) * (sit ? 1.5 : 1);
      add(Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 6.283 + r.range(-0.2, 0.2), c = Math.cos(a), d = Math.sin(a); return { x: x + c * R, z: z + d * R, dx: -c, dz: -d, idle: r.chance(0.7) ? 1 : 2, sit, small: i > 1 && r.chance(0.3) }; }));
    };
    const player = (x: number, z: number, dx: number, dz: number) => {
      const n = r.int(3, 7), spots: Spot[] = [{ x, z, dx, dz, idle: 0, plays: true }];
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 2.2 + r.range(-0.12, 0.12), c = dx * Math.cos(a) - dz * Math.sin(a), d = dx * Math.sin(a) + dz * Math.cos(a), R = r.range(2.3, 3.6); spots.push({ x: x + c * R, z: z + d * R, dx: -c, dz: -d, idle: r.pick([2, 4, 0, 2]), small: r.chance(0.2) }); }
      add(spots);
    };
    for (let side = 0; side < 4; side++) {
      const along = side < 2, sgn = side & 1 ? 1 : -1, line = (along ? o.cx : o.cy) + (side & 1), w = walkWidth(line), edge = (along ? o.lot : [o.lot[2], o.lot[3]])[side & 1]!, a = along ? o.lot[2] : o.lot[0], b = along ? o.lot[3] : o.lot[1];
      /** Along the pavement, and out from the building line. */
      const P = (p: number, q: number): [number, number] => (along ? [edge + sgn * q, p] : [p, edge + sgn * q]), D = (p: number, q: number): [number, number] => (along ? [sgn * q, p] : [p, sgn * q]);
      const n = Math.round(((b - a) / 8.5) * full * (w > 4 ? 1.25 : 1) * r.range(0.8, 1.2));
      for (let i = 0; i < n; i++) {
        const p = a + 3 + ((i + r.range(0.15, 0.85)) / n) * (b - a - 6), wall = !s.yard && this.roof(o, ...P(p, -0.9)) > -Infinity, what = r.weighted([['knot', 4], ['alone', 2], ['window', wall ? 4 : 0], ['queue', wall ? 0.7 : 0], ['music', w > 4 ? 0.5 : 0]] as const);
        if (what === 'knot') { const m = r.weighted([[2, 5], [3, 2.5], [4, w > 4 ? 1.5 : 0]] as const); knot(...P(p, r.chance(0.6) ? w - 1.15 : 0.95), m); }
        else if (what === 'alone') { const out = r.chance(0.5), [x, z] = P(p, out ? w - 0.7 : 0.45), [dx, dz] = D(r.range(-0.7, 0.7), out && r.chance(0.5) ? -1 : 1); add([{ x, z, dx, dz, idle: r.pick([3, 3, 2, 4]) }]); }
        else if (what === 'window') add(Array.from({ length: r.weighted([[1, 3], [2, 3], [3, 1]] as const) }, (_, j) => { const [x, z] = P(p + j * 0.72, 0.62 + r.range(-0.08, 0.15)), [dx, dz] = D(r.range(-0.35, 0.35), -1); return { x, z, dx, dz, idle: r.pick([4, 2, 0, 3]), small: j === 1 && r.chance(0.35) }; }));
        else if (what === 'queue') { const way = r.chance(0.5) ? 1 : -1; add(Array.from({ length: r.int(3, 6) }, (_, j) => { const [x, z] = P(p + j * 0.85 * way, 0.75 + r.range(-0.1, 0.1)), [dx, dz] = D(-way, r.range(-0.2, 0.2)); return { x, z, dx, dz, idle: r.pick([3, 2, 4, 0]) }; })); }
        else { const [x, z] = P(p, 0.8), [dx, dz] = D(0, 1); player(x, z, dx, dz); }
      }
    }
    if (s.yard) {
      const [x0, x1, z0, z1] = o.lot, n = Math.round(((x1 - x0) * (z1 - z0)) / 330 * full * (o.kind === 'park' ? 0.8 : 1.2));
      for (let i = 0; i < n; i++) { const x = r.range(x0 + 4, x1 - 4), z = r.range(z0 + 4, z1 - 4); knot(x, z, r.weighted([[2, 4], [3, 3], [4, 2], [5, 1]] as const), o.kind === 'park' && r.chance(0.5) ? 2 : 0); }
      const x = r.range(x0, x1) * 0.4, z = r.range(z0, z1) * 0.4, a = r.range(0, 6.28);
      player(x, z, Math.cos(a), Math.sin(a));
    }
    const plan = furnished.plan?.(o, look, this.layout.style) ?? [], folk = o.zone?.enclave;
    if (folk && furnished.plan === streetPlan) for (const h of homely(o, plan as ReturnType<typeof streetPlan>, folk.people, o.zone!.civic === 'heart', new Rng(hash32(o.key, 0x40e5)))) {
      const was = s.scenes.length; add(h.spots, h.room); const c = s.scenes[was]; if (!c) continue;
      c.home = true; c.at = this.spot(o, ...h.at); if (h.turn) c.ring = { at: c.at, turn: h.turn };
    }
    for (const f of plan) {
      const dx = -Math.sin(f.a), dz = Math.cos(f.a);
      if (f.k === 'bench' && r.chance(0.55 * full + 0.15)) {
        const n = r.weighted([[1, 3], [2, 4]] as const);
        add(Array.from({ length: n }, (_, j) => { const u = n === 1 ? r.range(-0.4, 0.4) : j ? 0.42 : -0.42; return { x: f.x + dz * u + dx * 0.12, z: f.z - dx * u + dz * 0.12, dx: dx + (n > 1 ? (j ? -dz : dz) * 0.25 : 0), dz: dz + (n > 1 ? (j ? dx : -dx) * 0.25 : 0), idle: n > 1 ? 1 : 3, sit: 3 }; }));
      } else if ((f.k === 'stall' || f.k === 'cart' || f.k === 'kiosk') && r.chance(0.75)) {
        const n = r.int(1, 4);
        add(Array.from({ length: n }, (_, j) => ({ x: f.x + dx * (1.75 + j * 0.85) + dz * r.range(-0.15, 0.15), z: f.z + dz * (1.75 + j * 0.85) - dx * r.range(-0.15, 0.15), dx: -dx, dz: -dz, idle: r.pick([2, 3, 4, 1]) })));
      }
    }
  }

  // -------------------------------------------------------------- the people

  private passers: Passers;
  private person(look: CityLook, seed: number, small: boolean, kin: PeopleId | null = null): Person | null {
    if (look.adults) small = false; const slot = this.free.pop();
    if (slot === undefined) return null;
    const r = new Rng(seed), own = r.chance(0.4), dye = (k: number): Rgb => { const c = r.pick(r.chance(0.72) ? look.cloth : look.walls), m = r.range(0.3, 0.75) * k, g = (c[0] + c[1] + c[2]) / 3 + 0.03, w = r.range(0.3, 0.6); return [(c[0] * (1 - w) + g * w) * m, (c[1] * (1 - w) + g * w) * m, (c[2] * (1 - w) + g * w) * m]; };
    const p: Person = { slot, seed, scale: small ? r.range(0.52, 0.76) : 1, cast: kin ? kinCast(kin) : small ? r.pick([0, 1, 0]) : 255, kin, tall: kin ? PEOPLES[kin].tall : 1, coat: own || kin ? null : dye(1), trim: dye(1.25), p: V(), face: V(), home: V(), speed: 0, idle: 255, sit: 0, plays: false, here: 0, held: 0 };
    this.people.push(p);
    return p;
  }
  /** Places kept free for whoever waits on platforms and sits in trains, and somebody to fill one: towns/transit.ts puts them where they go. */
  reserve = 0;
  /** `o` is where they live, for which people they are of. */ lend(look: CityLook, seed: number, o: Block | null = null) { return this.person(look, seed, false, o ? this.passers.who(o, seed) : null); }
  giveBack(p: Person) { this.leave(p); }
  /** Moves somebody walking along clear of what stands on the pavement: a way up to a platform. */
  wayside: ((p: THREE.Vector3) => void) | null = null;
  /** Whether everybody is running from something, and from where. */
  get alarm(): THREE.Vector3 | null { return this.nerves.quiet < 14 ? this.nerves.at : null; }
  private leave(p: Person) {
    const i = this.people.indexOf(p);
    if (i < 0) return;
    p.here = 0; this.team.delete(p);
    this.people[i] = this.people[this.people.length - 1]!;
    this.people.pop();
    this.free.push(p.slot);
  }
  private settle(c: Scene) {
    const { o } = c, look = this.layout.look(o), r = new Rng(c.seed);
    c.who = []; const team = -(c.seed % 1e6) - 2;
    if (c.home) { c.spots = c.spots.filter((p) => this.stood(o, p.x, p.z, p.sit === 3)); if (!c.spots.length) { c.dud = true; return; } }
    else if (c.spots.some((p) => p.sit !== 3 && !this.open(o, p.x, p.z, c.room))) { c.dud = true; return; }
    for (const s of c.spots) {
      const seed = r.seed(), first = c.who[0], p = this.person(look, seed, !!s.small, s.own && o.zone?.enclave ? o.zone.enclave.people : first ? this.passers.with(first.kin, o, seed, !!s.small) : this.passers.who(o, seed));
      if (!p) return;
      p.p.copy((c.home && this.stood(o, s.x, s.z, true)) || this.spot(o, s.x, s.z));
      up.copy(p.p).normalize();
      p.home.set(o.eu[0] * s.dx + o.ev[0] * s.dz, o.eu[1] * s.dx + o.ev[1] * s.dz, o.eu[2] * s.dx + o.ev[2] * s.dz).addScaledVector(up, -p.home.dot(up)).normalize();
      p.face.copy(p.home);
      p.idle = s.idle; p.sit = s.sit ?? 0; p.plays = !!s.plays; p.rooted = !!s.sit || !!s.plays || !!s.does; p.does = s.does; p.here = this.first ? 1 : 0;
      c.who.push(p); this.team.set(p, team);
    }
  }

  /** Whether somebody there can be seen from here, more or less: up or down the street, or out on the same square. */
  private seen(p: THREE.Vector3) {
    const c = dirToFace(p.x, p.y, p.z), N = this.layout.N / 2;
    return c.face === this.eye.face && Math.min(Math.abs(c.u - this.eye.u), Math.abs(c.v - this.eye.v)) * N < 0.17;
  }
  private eye = { face: 0, u: 0, v: 0 };

  /** Which streets are near, and who of those standing about gets a place. */
  private gather(f: THREE.Vector3) {
    const L = this.layout, side = (L.R * Math.PI * 0.5) / L.N, c = dirToFace(f.x, f.y, f.z), cx = Math.floor(((c.u + 1) * L.N) / 2), cy = Math.floor(((c.v + 1) * L.N) / 2), m = Math.ceil(this.reach / side);
    this.eye = c;
    this.near.length = this.todo.length = 0;
    const scenes: Scene[] = [];
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
      const s = this.site(c.face, cx + i, cy + j);
      if (!s) continue;
      this.near.push(s);
      for (const q of s.scenes) { q.d = q.at.distanceTo(f); if (q.d < this.reach && !q.dud) { if (q.d > 25 && !this.seen(q.at)) q.d = q.d * 1.8 + 30; if (q.home) q.d *= 0.7; if (!this.off(q)) scenes.push(q); } }
    }
    this.lanes = this.byways().filter((l) => l.pos.distanceToSquared(f) < 170 * 170);
    scenes.sort((p, q) => p.d - q.d);
    let room = this.slots * STILL * this.busy * this.thin;
    const keep = new Set<Scene>();
    for (const q of scenes) { if (room < q.spots.length) break; keep.add(q); room -= q.spots.length; }
    for (const [k, s] of this.sites) {
      if (!s) continue;
      for (const q of s.scenes) if (q.who && !keep.has(q)) { q.who.forEach((p) => this.leave(p)); q.who = null; }
      if (this.sites.size > 220 && !this.near.includes(s)) this.sites.delete(k);
    }
    this.coming = [...keep].filter((q) => !q.who).reverse();
    if (this.first) while (this.coming.length) this.settle(this.coming.pop()!);
  }

  private goal(g: Party) {
    // A little to the right of the middle of the pavement, so that those coming the other way have the other half.
    g.goal.copy(g.site.corner[g.to]!);
    if (g.over < 0) t2.copy(g.goal).sub(g.site.corner[g.from]!); else t2.copy(g.goal).sub(g.p);
    up.copy(g.goal).normalize();
    g.goal.addScaledVector(t2.cross(up).normalize(), g.lat);
  }
  /** Puts a party somewhere on the pavements, out of sight unless the town is only just being looked at. */
  private send(g: Party, f: THREE.Vector3) {
    const r = this.rng;
    let best = -1e9;
    for (let i = 0; i < 20; i++) {
      const s = r.pick(this.near), a = r.int(0, 3), b = a ^ (r.chance(0.5) ? 1 : 2), k = r.next();
      t0.copy(s.corner[a]!).lerp(s.corner[b]!, k);
      const d = t0.distanceTo(f);
      if (d > this.reach - 12) continue;
      // Near first when filling an empty street; otherwise far off, and rather ahead of the player than behind.
      const score = this.first ? -d * r.range(0.3, 1.3) : (d < 105 ? -500 + d : -d * 0.2) + t1.copy(t0).sub(f).dot(this.going) * 0.6 + r.range(0, 60) + (this.seen(t0) ? 130 : 0);
      if (score <= best) continue;
      best = score;
      g.site = s; g.from = a; g.to = b; g.p.copy(t0);
    }
    g.over = -1; g.waiting = false; g.dodge = 0; g.lane = null;
    if (this.lanes.length && r.chance(0.3)) {
      const l = r.pick(this.lanes), d = l.pos.distanceTo(f);
      if ((this.first || d > 60) && !(l.length < 1.5 && (g.who.length > 1 || this.parties.some((q) => q !== g && q.lane && q.lane.pos.distanceToSquared(l.pos) < 0.3)))) { g.lane = l; g.yard = false; g.end = r.int(0, 1); g.p.copy(l.pos).addScaledVector(l.dir, r.next() * l.length); g.goal.copy(l.pos).addScaledVector(l.dir, g.end * l.length); }
    }
    if (g.lane) return this.place(g);
    g.yard = g.site.yard && r.chance(0.5);
    const w = Math.abs(g.from - g.to) === 1 ? walkWidth(g.site.o.cy + (g.from >> 1)) : walkWidth(g.site.o.cx + (g.from & 1));
    g.lat = r.range(0.1, w > 4 ? 1.5 : 0.75);
    if (g.yard) this.wander(g); else this.goal(g);
    up.copy(g.p).normalize();
    t2.copy(g.goal).sub(g.p).normalize();
    g.dir.copy(t2);
    if (!g.yard) g.p.addScaledVector(t2.copy(g.dir).cross(up).normalize(), g.lat);
    this.place(g);
  }
  private place(g: Party) {
    g.dir.copy(g.goal).sub(g.p);
    if (g.dir.lengthSq() < 0.01) g.dir.copy(g.lane?.dir ?? g.goal);
    g.dir.normalize();
    g.h = this.on.floor(g.p);
    this.on.setHeight(g.p, g.h);
    for (const [i, p] of g.who.entries()) { p.p.copy(this.beside(g, i, t0)); p.face.copy(g.dir); p.here = this.first ? 1 : 0; }
  }
  /** Somewhere else in the same square, with nothing in the way. */
  private wander(g: Party) {
    const { o } = g.site, r = this.rng, [x0, x1, z0, z1] = o.lot;
    for (let i = 0; i < 8; i++) {
      const p = this.spot(o, r.range(x0 + 2, x1 - 2), r.range(z0 + 2, z1 - 2)), d = p.distanceTo(g.p);
      if (d < 8 || d > 70) continue;
      let clear = true;
      for (let k = 2; k < d && clear; k += 1.4) { t0.copy(g.p).lerp(p, k / d); t1.copy(t0); this.on.collide(t1, 0.7); clear = t1.distanceToSquared(t0) < 1e-4; }
      if (clear) { g.goal.copy(p); return; }
    }
    // Hemmed in: back to the pavement.
    g.yard = false; g.over = -1;
    g.to = [0, 1, 2, 3].reduce((b, i) => (g.site.corner[i]!.distanceToSquared(g.p) < g.site.corner[b]!.distanceToSquared(g.p) ? i : b), 0); g.from = g.to ^ 1;
    this.goal(g);
  }
  /** At a corner: round it, or over the road. Wide roads are left to the traffic. */
  private turnOff(g: Party) {
    if (g.lane) {
      if (g.lane.length < 1.5) return;
      // On into another lane that starts about here, or back the way they came.
      const next = this.lanes.flatMap((l) => (l === g.lane || l.length < 1.5 ? [] : [0, 1].map((e) => ({ l, e, d: t1.copy(l.pos).addScaledVector(l.dir, e * l.length).distanceTo(g.p) })))).filter((q) => q.d < 6);
      if (next.length && this.rng.chance(0.75)) { const q = this.rng.pick(next); g.lane = q.l; g.end = 1 - q.e; } else g.end = 1 - g.end;
      g.goal.copy(g.lane.pos).addScaledVector(g.lane.dir, g.end * g.lane.length);
      return;
    }
    if (g.yard) return this.wander(g);
    const came = g.over;
    g.over = -1;
    const { site: s, to: c, from } = g, o = s.o, opts: [() => void, number][] = [], X = c & 1 ? 1 : -1, Z = c & 2 ? 1 : -1;
    for (const b of [c ^ 1, c ^ 2]) if (b !== from) opts.push([() => { g.from = c; g.to = b; }, 1]);
    if (s.yard && this.rng.chance(0.3)) { g.yard = true; return this.wander(g); }
    for (const [ax, line, i, j] of [[0, o.cx + (c & 1), X, 0], [1, o.cy + (c >> 1), 0, Z]] as const) {
      if (line % AVENUE === 0 || ax === came) continue;
      const q = this.sites.get((o.face * 8192 + o.cx + i) * 8192 + o.cy + j), to = c ^ (ax ? 2 : 1);
      if (!q || q.corner[to]!.distanceTo(g.p) > 40) continue;
      opts.push([() => { g.site = q; g.from = g.to = to; g.over = ax; g.waiting = true; }, 0.8]);
    }
    if (!opts.length) { g.from = c; g.to = c ^ 1; } else this.rng.weighted(opts)();
    this.goal(g);
  }
  /** Where somebody walks who is with the first of a party. */
  private beside(g: Party, i: number, out: THREE.Vector3) {
    out.copy(g.p);
    if (i) { up.copy(g.p).normalize(); out.addScaledVector(t2.copy(g.dir).cross(up).normalize(), i === 1 ? -0.68 : 0.62 - (i - 2) * 0.6).addScaledVector(g.dir, -(i > 2 ? 0.9 : i * 0.12)); }
    this.wayside?.(out);
    return out;
  }

  private face(p: Person, to: THREE.Vector3, dt: number, rate: number) {
    up.copy(p.p).normalize();
    t1.copy(to).addScaledVector(up, -to.dot(up));
    if (t1.lengthSq() < 1e-6) return 0;
    const off = Math.atan2(t2.copy(p.face).cross(t1.normalize()).dot(up), p.face.dot(t1));
    p.face.applyAxisAngle(up, off * damp(rate, dt)).addScaledVector(up, -p.face.dot(up)).normalize();
    p.step = Math.abs(off) > 0.22 ? Math.min(0.75, 0.3 + Math.abs(off) * 0.4) : Math.max(0, (p.step ?? 0) - dt * 2.5);
    return off;
  }

  /** Stops somebody who has been spoken to, and whoever is with them. */
  hold(seed: number) { for (const g of [...this.parties.map((q) => q.who), ...this.near.flatMap((s) => s.scenes.flatMap((c) => (c.who ? [c.who] : [])))]) if (g.some((p) => p.seed === seed)) for (const p of g) p.held = 7; }

  /** Something worth standing about for, planet axes. */
  stare: THREE.Vector3 | null = null;
  readonly press = new Press();
  /** What upsets them, and what they do then. */
  readonly nerves: Nerves;
  /** Something has gone off at `p`: everybody within `r` metres ducks, runs, and then turns round to look. */
  scare(p: THREE.Vector3, r: number) { this.nerves.scare(p, r); }
  /** Somebody down, or something else to stand round at a decent distance. */
  private fuss: THREE.Vector3[] = [V(), V(), V(), V()]; private fusses = 0;
  private pace = V();
  /** Others who take up room out here and are drawn by somebody else. `id` less than -1. Planet axes. */
  also: { id: number; p: THREE.Vector3; face: THREE.Vector3; speed: number }[] = [];
  /** Who is where, just now. */
  private crush(f: THREE.Vector3) {
    const P = this.press;
    up.copy(f).normalize(); P.begin(f, up); this.fusses = 0;
    const v = this.pace.length(); P.add(-1, -1, f, t1.copy(this.pace).divideScalar(v || 1), v, 0.34);
    for (const o of this.also) P.add(o.id, o.id, o.p, o.face, o.speed, 0.34);
    for (const p of this.people) {
      const h = p.hit, at = h ? h.pos : p.p;
      if (p.here < 0.3 || h?.gone || at.distanceToSquared(f) > HERE * HERE) continue;
      const low = !!h && (h.stage === 'fly' || h.stage === 'lie');
      if (low && h!.t > 1 && this.fusses < 4) this.fuss[this.fusses++]!.copy(at);
      P.add(p.slot, this.team.get(p) ?? p.slot + 1e4, at, h ? h.face : p.face, low ? 0 : p.speed, low ? 0.62 : 0.27 * (0.6 + 0.4 * p.scale));
    }
  }
  private team = new Map<Person, number>();
  /** Friends of whoever is lying there come and kneel by them, if nobody is shooting. */
  private rally(who: readonly Person[], friend: Person, most: number) {
    if (this.nerves.quiet < 6) return;
    let n = 0;
    for (const p of who) if (p.nerve?.mood === 'help') n++;
    for (const p of who) if (n < most && p !== friend && !p.sit && !p.plays && (!p.hit || p.hit.stage === 'back') && (!p.nerve || (p.nerve.mood === 'look' && p.nerve.since > 6)) && p.p.distanceToSquared(friend.hit!.pos) < 900) { this.nerves.help(p, friend); n++; }
  }
  private down(p: Person) { const s = p.hit?.stage; return s === 'fly' || s === 'lie' || s === 'sit'; }
  /** They get up where they fell, not where they were going to be. */
  private follow(p: Person) { const h = p.hit; if (h?.rag && h.stage !== 'back' && h.stage !== 'leap') p.p.copy(h.pos); }
  /** Whichever corner is nearest, after having been somewhere else entirely. */
  private regroup(g: Party) {
    let bd = 1e9;
    g.lane = null; g.over = -1; g.waiting = g.yard = false; g.dodge = 0;
    for (const s of this.near) for (let i = 0; i < 4; i++) { const d = s.corner[i]!.distanceToSquared(g.p); if (d < bd) { bd = d; g.site = s; g.to = i; } }
    g.from = g.to ^ (g.who[0]!.seed & 1 ? 1 : 2);
    this.goal(g);
  }

  update(dt: number, time: number, f: THREE.Vector3, night: number) {
    this.nerves.tick(dt);
    if (dt > 0 && dt < 0.5) { t0.copy(f).sub(this.was).divideScalar(dt); if (t0.lengthSq() < 1e4) this.pace.copy(t0); if (t0.lengthSq() < 1e4) this.going.lerp(t0, damp(1, dt)).clampLength(0, 1); }
    this.was.copy(f);
    this.turn++;
    for (let i = 0; i < 2 && this.coming.length; i++) this.settle(this.coming.pop()!);
    const next = this.todo.pop();
    if (next) this.site(...next, true);
    // Whoever lives on a street that has just been worked out can come out now.
    if (f.distanceToSquared(this.at) > 22 * 22 || (next && !this.todo.length) || this.hushed !== this.wasHushed) {
      this.wasHushed = this.hushed;
      if (f.distanceToSquared(this.at) > 400 * 400) this.first = true;
      this.at.copy(f);
      const here = this.near.reduce<Site | null>((b, s) => (!b || s.corner[0]!.distanceToSquared(f) < b.corner[0]!.distanceToSquared(f) ? s : b), null)?.look.lively ?? 0.7, at = dirToFace(f.x, f.y, f.z), N2 = this.layout.N / 2, home = this.sites.get((at.face * 8192 + Math.floor((at.u + 1) * N2)) * 8192 + Math.floor((at.v + 1) * N2))?.o;
      this.lively = here;
      this.busy = this.hushed ? 0 : (home && this.passers.bustle(home, night)) ?? 1 - night * (0.62 - 0.5 * here);
      this.gather(f);
      if (this.near.length) {
        const r = this.rng, most = this.slots * (1 - STILL) * this.busy * this.thin - 4 - this.reserve, out = () => this.parties.reduce((n, g) => n + g.who.length, 0);
        while (this.free.length > 3 && out() < most) {
          const g: Party = { who: [], lane: null, end: 0, pet: r.chance(0.13) ? r.range(0.1, 1) : 0, site: this.near[0]!, from: 0, to: 1, over: -1, goal: V(), lat: 0, pace: r.range(0.95, 1.55), waiting: false, yard: false, p: V(), dir: V(), dodge: 0, h: 0, tick: r.int(0, 30) };
          this.send(g, f);
          const kids = r.chance(0.16), n = kids ? r.int(2, 4) : r.weighted([[1, 5], [2, 3.6], [3, 0.8]] as const);
          for (let i = 0; i < n; i++) { const seed = r.seed(), small = kids && i >= (n > 2 ? 2 : 1), p = this.person(g.site.look, seed, small, i && g.who[0] ? this.passers.with(g.who[0].kin, g.site.o, seed, small) : this.passers.who(g.site.o, seed)); if (p) { p.here = this.first ? 1 : 0; g.who.push(p); this.team.set(p, g.who[0]!.slot); } }
          if (kids) g.pace = r.range(0.85, 1.1);
          g.who.forEach((p, i) => { p.p.copy(this.beside(g, i, t0)); p.face.copy(g.dir); });
          this.parties.push(g);
        }
        // The town goes to bed.
        while (this.parties.length && out() > (this.hushed ? 0 : most + 12)) this.parties.pop()!.who.forEach((p) => this.leave(p));
      }
      this.first = false;
    }
    if (this.turn % 20 === 0) this.stir += (Math.min(1, this.people.reduce((n, p) => { const d = p.p.distanceToSquared(f); return n + (d < 2500 ? 1 / (1 + d / 140) : 0); }, 0) / 6) - this.stir) * 0.4;
    const phase = (time % 3600) / BLOCK;
    this.crush(f);
    for (const g of this.parties) this.walk(g, dt, phase, f);
    for (const s of this.near) for (const c of s.scenes) if (c.who && c.ring && c.d < 160) this.circle(c, dt);
    for (const s of this.near) for (const c of s.scenes) if (c.who) for (const p of c.who) {
      if (this.down(p) && p.hit!.t > 0.8) this.rally(c.who, p, 2);
      p.here = Math.min(1, p.here + dt * 1.2);
      p.held -= dt;
      const d = p.p.distanceTo(f);
      if (this.down(p) && !p.nerve && !p.sit && !p.plays) this.nerves.fallen(p, p.p);
      if (p.nerve) this.follow(p);
      if (d < REACH && this.nerves.step(p, dt, this.turn, d < 60, true)) continue;
      if (c.ring && !p.hit) continue;
      p.speed = 0;
      if (p.sit || p.plays || p.does || d > 40) continue;
      // They look up at somebody right in front of them, or talking to them.
      const odd = this.fusses ? this.nearest(p.p, 16) : null;
      this.face(p, d < 2.3 || (p.held > 0 && d < 6) ? t0.copy(f).sub(p.p) : odd ? t0.copy(odd).sub(p.p) : p.home, dt, 4);
    }
  }

  /** Ground somebody else has a use for: whoever stood there finds another place, and nobody new comes. Planet axes, metres. */
  /** Ground somebody else wants kept clear. */ claims: readonly { p: THREE.Vector3; r: number }[] = [];
  private off(c: Scene) { return this.claims.some((q) => q.p.distanceTo(c.at) < q.r + (c.ring ? 1.5 : 0)); }
  private claimed = new Map<unknown, readonly { p: THREE.Vector3; r: number }[]>();
  /** Everybody who has ground of their own says so for themselves. */ keepOff(claims: readonly { p: THREE.Vector3; r: number }[], who: unknown = 0) { if (claims.length) this.claimed.set(who, claims); else this.claimed.delete(who); this.claims = [...this.claimed.values()].flat(); for (const s of this.near) for (const c of s.scenes) if (c.who && this.off(c)) { c.who.forEach((p) => this.leave(p)); c.who = null; } }
  /** Round and round, hand after hand, unless something has upset one of them. */
  private circle(c: Scene, dt: number) {
    const { at, turn } = c.ring!; if (dt > 0.5 || c.who!.some((p) => p.hit || p.nerve)) { for (const p of c.who!) p.speed = 0; return; }
    up.copy(at).normalize();
    for (const p of c.who!) { t0.copy(p.p).sub(at); const h = t0.dot(up), r = t0.addScaledVector(up, -h).length(); if (r < 0.5) continue; t0.applyAxisAngle(up, (-turn / r) * dt).setLength(r); p.p.copy(at).add(t0).addScaledVector(up, h); p.face.copy(t0).cross(up).normalize(); p.home.copy(p.face); p.speed = Math.abs(turn); }
  }
  /** Whatever there is to stare at. */
  nearest(p: THREE.Vector3, r: number) { let b: THREE.Vector3 | null = null, bd = r * r; for (let i = 0; i < this.fusses; i++) { const d = this.fuss[i]!.distanceToSquared(p); if (d < bd) { bd = d; b = this.fuss[i]!; } } return b; }

  private walk(g: Party, dt: number, phase: number, f: THREE.Vector3) {
    // Whoever is past help cannot lead the way.
    if (g.lost && g.who[0] === g.lost && g.who.length > 1) g.who.push(g.who.shift()!);
    const lead = g.who[0];
    if (!lead) return;
    const d = g.p.distanceTo(f), near = d < 60;
    let upset = 0, hurt: Person | null = null;
    for (const p of g.who) { this.follow(p); if ((this.down(p) || p.hit?.stage === 'rise') && p !== g.lost) hurt = p; if (this.nerves.step(p, dt, this.turn, near, false)) upset++; }
    if (hurt && !hurt.hit!.dead) g.lost = null;
    if (hurt && hurt.hit!.t > 0.8) this.rally(g.who, hurt, 2);
    if (upset || hurt || g.stuck === -1) {
      for (const p of g.who) if (!p.nerve && !p.hit) { p.here = Math.min(1, p.here + dt * 1.2); p.speed *= Math.exp(-dt * 5); if (hurt) this.face(p, t0.copy(hurt.hit!.pos).sub(p.p), dt, 5); }
      g.p.copy(lead.p); g.h = this.on.height(lead.p); g.stuck = -1;
      if (hurt?.hit!.dead && (g.gaped = (g.gaped ?? 0) + dt) > 14) { g.lost = hurt; g.gaped = 0; }
      if (upset || hurt) return;
      g.stuck = 0; this.regroup(g);
    }
    // Round a corner and gone: they turn up again in a street somebody is looking down.
    if (this.near.length && !g.who.some((p) => p.hit?.dead && p.hit.pos.distanceToSquared(f) < 90 * 90) && (d > this.reach || (d > 95 && g.tick % 90 === 0 && !g.lane && !this.seen(g.p)))) this.send(g, f);
    up.copy(g.p).normalize();
    t0.copy(g.goal).sub(g.p); t0.addScaledVector(up, -t0.dot(up));
    let left = t0.length(), v = g.pace, held = lead.held > 0 && d < 7;
    if (left < 0.6) { this.turnOff(g); t0.copy(g.goal).sub(g.p); t0.addScaledVector(up, -t0.dot(up)); left = t0.length(); }
    if (g.lane && left < 0.6) { v = 0; t0.copy(g.lane.dir); left = 1; }
    t0.divideScalar(Math.max(left, 1e-3));
    if (g.waiting) {
      // Between one lot of cars and the next.
      const k = (((phase - (g.over ? 0.28 : 0.78)) % 1) + 1) % 1;
      if (k < 0.2) g.waiting = false; else v = 0;
    } else if (g.over >= 0) v = Math.max(v, 1.7);
    // Round the player and everybody else, on whichever side is nearer.
    up.copy(g.p).normalize();
    const aside = near && !held && v > 0 ? this.press.dodge(lead.slot, t0, t2.copy(t0).cross(up).normalize(), v) : 0;
    g.dodge += (aside - g.dodge) * damp(5, dt);
    if (Math.abs(g.dodge) > 0.02) { t0.addScaledVector(t2.copy(t0).cross(up).normalize(), g.dodge * 0.9).normalize(); if (Math.abs(g.dodge) > 0.7) v *= 0.75; }
    if (held) v = 0;
    const gape = this.stare && g.over < 0 && lead.seed % 5 < 2 && g.p.distanceTo(this.stare) < 85 && g.p.distanceTo(this.stare) > 24 ? this.stare : null;
    if (gape) v = 0;
    // Somebody lying in the street is worth a minute of anybody's time, from over here.
    const odd = !gape && this.fusses && near && g.over < 0 && lead.seed % 4 && (g.gaped ?? 0) < 9 + (lead.seed % 9) ? this.nearest(g.p, 5 + (lead.seed % 5)) : null;
    if (odd) { v = 0; g.gaped = (g.gaped ?? 0) + dt; }
    g.dir.lerp(t0, damp(6, dt)).addScaledVector(up, -g.dir.dot(up)).normalize();
    const go = Math.max(0, g.dir.dot(t0));
    g.p.addScaledVector(g.dir, v * go * dt);
    if (near) {
      t1.copy(g.p);
      if (this.press.part(lead.slot, g.p, 0.9 * dt) || Math.abs(g.dodge) > 0.05 || (g.tick & 7) === 0) this.on.collide(g.p, 0.3);
      // Getting nowhere: something is in the way that was not there before.
      if (v > 0.3 && t1.sub(g.p).lengthSq() > (v * dt * 0.6) ** 2) { if ((g.stuck = (g.stuck ?? 0) + dt) > 1.2) { g.stuck = 0; if (g.lane) this.turnOff(g); else { const k = g.to; g.to = g.from === k ? k ^ 1 : g.from; g.from = k; g.over = -1; g.yard = false; this.goal(g); } } } else g.stuck = Math.max(0, (g.stuck ?? 0) - dt);
    }
    if ((g.tick++ + 1) % (d < 60 ? 8 : 40) === 0) { const h = this.on.floor(g.p); if (h > -Infinity) g.h = h; }
    this.on.setHeight(g.p, g.h);
    for (let i = 0; i < g.who.length; i++) {
      const p = g.who[i]!;
      if (p.hit?.rag && p.hit.stage !== 'back') continue;
      p.here = Math.min(1, p.here + dt * 1.2);
      p.held -= dt;
      t1.copy(this.beside(g, i, t1)).sub(p.p);
      const off = t1.length(), was = p.speed, want = i ? Math.min(off * 2.2, off > 2.5 ? 3.4 : v * 1.35 + 0.4) : v * go;
      if (i) {
        // The others keep up, and do not shuffle about once there.
        const s = off < 0.12 && v < 0.05 ? 0 : want;
        p.speed = was + (s - was) * damp(6, dt);
        if (off > (near ? 45 : 6)) p.p.add(t1); else if (off > 1e-3) p.p.addScaledVector(t1.divideScalar(off), Math.min(off, p.speed * dt));
        if (near && this.press.part(p.slot, p.p, 0.9 * dt)) this.on.collide(p.p, 0.3);
      } else { p.speed = was + (want - was) * damp(6, dt); p.p.copy(t1.add(p.p)); }
      this.on.setHeight(p.p, g.h);
      // Friends waiting at a kerb turn to each other a little.
      if (held) t0.copy(f).sub(p.p);
      else if (gape ?? odd) t0.copy((gape ?? odd)!).sub(p.p);
      else if (v < 0.05 && g.who.length > 1) t0.copy(g.goal).sub(p.p).normalize().addScaledVector(t2.copy(g.who[i ? 0 : 1]!.p).sub(p.p).normalize(), 0.9);
      else t0.copy(g.dir);
      this.face(p, t0, dt, 7);
    }
    if (g.pet && this.props && d < 90) {
      this.beside(g, 0, t0).addScaledVector(t2.copy(g.dir).cross(up).normalize(), 0.75).addScaledVector(g.dir, 0.5);
      this.props.pet(t0, g.dir, up, lead.speed, g.pet, lead.here);
    }
  }
}
