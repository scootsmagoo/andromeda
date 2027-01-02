import * as THREE from 'three';
import { clamp, damp, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { CLIPS, SHAPES, rowOf, type Clip, type ClipId } from '../../../render/capital/crowds-bank';
import { THING } from '../../../render/capital/crowds-things';
import { Throng } from '../../../render/capital/crowds-throng';
import { loadPeople, peopleNow } from '../../../render/figure-load';
import type { PlanetBody } from '../../../render/planet';
import { crowding, curfewAt, hurryAt, obeys, waysOf, type Kind } from '../../../universe/capital/crowds/plan';
import { AVENUE, type CityLayout } from '../../../universe/citylayout';
import { dirToFace } from '../../../universe/cubesphere';
import type { Ctx } from '../../field';
import type { Folk } from '../../falls';
import type { Others } from '../../people';
import { sky } from '../../shelter';
import type { Person } from '../../streetlife';
import { hourAt } from '../../steads/kit';
import { reignOf, type Reign } from '../reign';
import { laneAt, onSide, pave, type Pave, type Side } from './paving';
import { dressOf, type Air, type Dress } from './wardrobe';

/**
 * Everybody in the street who is only passing through it, or standing in it: some two thousand of them, going along the pavements, round the
 * corners and over the road when the traffic has stopped, as many as the hour, the ward, the weather and the law say. People of the city's own
 * (streetlife.ts) go on among them. Nobody here is thought about for longer than a sum or two, except those within reach of the player.
 */
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), cam = V(), see = V(), w = V(), o3 = { x: 0, y: 0, z: 0 }, q0 = new THREE.Quaternion();
/** What somebody is doing. */
const enum M { none, walk, wait, cross, path, stand, mate, act }
/** Seconds a car takes to a block, and the part of it in which people cross: as in streetlife.ts. */
const BLOCK = 12.5;
export interface Actor { i: number; /** Planet axes. */ p: V3; face: V3; clip: ClipId; /** Seconds or rounds into it. */ t: number; lift: number; /** Where they are going, if anywhere, and how fast. */ goal: V3 | null; pace: number; /** Run into, or shot: somebody else has them for now. */ readonly down: boolean; kind: Kind; seed: number; /** What to say when spoken to. */ line?: () => { name: string; line: string } }
/** What somebody does about the player coming by. */
export type Greet = 'none' | 'aside' | 'nod' | 'whisper' | 'word' | 'straight';
type Body = Folk & { slot?: number; i: number; of: number };

export class Flow implements Others {
  T: Throng | null = null; private paves = new Map<number, Pave | null>(); near: Pave[] = []; private jobs: { k: number; g: Generator<void, Pave> }[] = []; private asked = 0; private reign: Reign; readonly R: number; gone = false;
  /** Not yet where whoever they came with is. */ private fresh = new Uint8Array(4096); private max: number; private reach: number; private free: number[] = []; private top = 0; private first = true; private clock = 0;
  private mode: Uint8Array; private pv: (Pave | null)[]; private sd: Uint8Array; private p: Float32Array; private dir: Int8Array; private lane: Uint8Array; private qo: Float32Array; private pace: Float32Array; private now: Float32Array; private ph: Float32Array; private clip: Clip[]; private lead: Int32Array; private dx: Float32Array; private dy: Float32Array; private dz: Float32Array; private hold: Float32Array; private fear: Float32Array; private size: Float32Array; private grow: Float32Array; private next: Int8Array; private st: Int32Array; private lift: Float32Array; private from: Float32Array; private to: Float32Array; private len: Float32Array; private over: (Pave | null)[]; private q: Float32Array; private met: Float32Array; readonly seed: Uint32Array; readonly kind: Kind[]; private want: Float32Array; private home: Uint8Array; private act: (Actor | null)[]; private what: (Greet | null)[];
  private bodies: (Body | null)[]; private close: number[] = []; private fell: { f: Body; p: Person; i: number }[] = []; private list: Body[] = [];
  /** Seconds the loudspeakers have left. */ straight = 0; /** Who did not, by number, close by. */ readonly slack: number[] = [];
  hour = 12; rain = 0; night = 0; grip = 50; curfew = false; here: Pave | null = null; /** Ground that is wanted for something: nobody stands there and those walking go round. Planet axes. */ readonly zones: { at: V3; r: number; rel: V3 }[] = [];
  greet: (kind: Kind, seed: number) => Greet = () => 'none'; words: (i: number, kind: Kind, seed: number, times: number) => { name: string; line: string } | null = () => null; /** Somebody has been met. */ meet: (i: number, g: Greet, at: V3) => void = () => {}; ms = 0; /** For scripts: as if it were not there. */ off = false;
  constructor(private body: PlanetBody, private layout: CityLayout, private c: Ctx) {
    this.reign = reignOf(c); this.R = layout.R; const t = c.world.tier as 'least' | 'low' | 'medium' | 'high'; this.max = { least: 420, low: 1000, medium: 2200, high: 3400 }[t]; this.reach = { least: 130, low: 190, medium: 250, high: 320 }[t]; const n = this.max, f = () => new Float32Array(n);
    this.mode = new Uint8Array(n); this.pv = new Array<null>(n).fill(null); this.over = new Array<null>(n).fill(null); this.sd = new Uint8Array(n); this.p = f(); this.dir = new Int8Array(n); this.lane = new Uint8Array(n); this.qo = f(); this.q = f(); this.pace = f(); this.now = f(); this.ph = f(); this.clip = new Array<Clip>(n).fill(CLIPS.walk!); this.lead = new Int32Array(n).fill(-1); this.dx = f(); this.dy = f(); this.dz = f(); this.hold = f(); this.fear = f(); this.size = f(); this.grow = f(); this.next = new Int8Array(n); this.st = new Int32Array(n); this.lift = f(); this.from = new Float32Array(n * 3); this.to = new Float32Array(n * 3); this.len = f(); this.met = f(); this.seed = new Uint32Array(n); this.kind = new Array<Kind>(n).fill('plain'); this.want = f(); this.home = new Uint8Array(n); this.act = new Array<null>(n).fill(null); this.what = new Array<null>(n).fill(null); this.bodies = new Array<null>(n).fill(null);
    for (let i = n - 1; i >= 0; i--) this.free.push(i); const P = peopleNow(); if (P) this.open(P); else void loadPeople(c.world.quality === 'high').then((x) => { if (!this.gone) this.open(x); });
  }
  private open(P: ConstructorParameters<typeof Throng>[3]) { const q = this.c.world.tier, k = { least: [6, 24, 5], low: [9, 32, 8], medium: [11, 40, 16], high: [15, 60, 26] }[q as 'low']!; this.T = new Throng(this.c.world, this.body.lit, this.body.group, P, this.max, k[0]!, k[1]!, k[2]!, this.reach); }
  height(x: number, y: number, z: number) { return this.layout.terrain.height(x, y, z); }
  /** Feet on the ground. */ ground(p: V3) { const l = p.length(); return p.setLength(this.R + this.height(p.x / l, p.y / l, p.z / l)); }
  get air(): Air { const P = this.here; return { rain: this.rain, night: this.night, grip: this.grip, look: P?.look ?? this.layout.look(this.near[0]?.o ?? this.layout.block(0, 0, 0)!), whose: P?.folk ?? null }; }
  gripAt(P: Pave | null) { return P?.ward ? this.reign.grip(P.ward) : this.reign.his ? 55 : 5; }

  // ---- Coming and going

  private take(): number { const i = this.free.pop(); if (i === undefined) return -1; this.top = Math.max(this.top, i + 1); return i; }
  private leave(i: number) {
    const P = this.pv[i]; if (P) { if (this.mode[i] === M.stand) { const s = P.stands[this.st[i]!]; if (s?.who === i) s.who = -1; P.stood--; } else if (this.mode[i] !== M.mate && this.mode[i] !== M.act) P.have--; }
    if (this.lead[i] === -2) for (let j = 0; j < this.top; j++) if (this.lead[j] === i && this.mode[j] === M.mate) { this.lead[j] = -1; this.leave(j); }
    this.mode[i] = M.none; this.pv[i] = null; this.over[i] = null; this.lead[i] = -1; this.act[i] = null; this.bodies[i] = null; if (this.T) this.T.size[i] = 0; this.free.push(i);
  }
  private be(i: number, d: Dress, kind: Kind, seed: number) {
    const T = this.T!; T.dress(i, d.shape, d.top, d.low, d.skin, d.hair, d.trim, d.uniform); T.has1[i] = d.has1; T.has2[i] = d.has2; this.size[i] = d.size; T.size[i] = 0; this.seed[i] = seed; this.kind[i] = kind; this.clip[i] = CLIPS[d.walk]!; this.pace[i] = d.pace; this.now[i] = d.pace; this.ph[i] = (seed % 997) / 997; this.hold[i] = this.fear[i] = this.qo[i] = this.lift[i] = this.met[i] = 0; this.lead[i] = -1; this.home[i] = 0; this.grow[i] = this.first ? 1 : 0; this.next[i] = -1; this.what[i] = null; this.bodies[i] = null; T.ang[i] = 0;
  }
  private rng = new Rng(0xc20d5);
  private kindAt(P: Pave, r: Rng): Kind { const m = waysOf(P.where).mix; let t = 0; for (const k in m) t += m[k as Kind]!; if (this.curfew) return r.chance(0.7) ? 'warden' : 'clerk'; t *= r.next(); for (const k in m) { const x = k as Kind; if ((t -= m[x]!) <= 0) return (x === 'child' || x === 'family') && P.look.adults ? 'plain' : x === 'child' && (this.hour > 21 || this.hour < 6) ? 'plain' : x === 'sweeper' ? 'plain' : x; } return 'plain'; }
  private dressAt(P: Pave, kind: Kind, seed: number) { const d = dressOf(kind, seed, { rain: this.rain, night: this.night, grip: this.gripAt(P), look: P.look, whose: P.folk }, this.T!.bank.shapes); if (d.kin >= 0 && !this.T!.bank.ask(d.kin)) { d.shape = (seed % SHAPES); d.size = this.T!.bank.shapes[d.shape]?.size ?? 1; } return d; }
  /** Whether nobody would notice if somebody were to be there all at once. */
  private unseen(x: number, y: number, z: number, near: number) { const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = dx * dx + dy * dy + dz * dz; if (d > near * near) return true; const k = dx * see.x + dy * see.y + dz * see.z; return k < 0.3 * Math.sqrt(d) && d > 120; }
  private side(S: Side, s: number, dir: number, r: Rng) { const k = S.lanes.length, half = Math.ceil(k / 2), out = dir * S.out * (s < 2 ? 1 : -1) > 0; return r.chance(0.86) ? (out ? k - 1 - r.int(0, half - 1) : r.int(0, half - 1)) : r.int(0, k - 1); }
  private send(P: Pave): boolean {
    const r = this.rng, T = this.T!; if (P.paths.length && r.chance((this.yard(P) * P.sw[4]!) / (P.sides.reduce((n, S, k) => n + (S.hi - S.lo) * S.w * P.sw[k]!, 1) + this.yard(P) * P.sw[4]!))) {
      const k = r.int(0, P.paths.length - 1), h = P.paths[k]!, e = r.next(), j = Math.min(h.n - 1, Math.floor(e * (h.n - 1))) * 3, x = h.pts[j]! + P.off.x, y = h.pts[j + 1]! + P.off.y, z = h.pts[j + 2]! + P.off.z; if (P.o.plot && this.claimed(a.set(x, y, z).add(T.anchor))) return false; if (!this.first && !this.unseen(x, y, z, 75)) return false; const i = this.take(); if (i < 0) return false; const seed = r.seed(), kind = this.kindAt(P, r); this.be(i, this.dressAt(P, kind, seed), kind, seed); this.mode[i] = M.path; this.pv[i] = P; this.st[i] = k; this.dir[i] = r.chance(0.5) ? 1 : -1; this.p[i] = e * h.len; this.qo[i] = r.range(-0.8, 0.8); this.grow[i] = 1; P.have++; this.follow(i, kind, r, P); return true;
    }
    let t = r.next() * P.sides.reduce((n, S, k) => n + (S.hi - S.lo) * S.w * P.sw[k]!, 0), s = 0; while (s < 3 && (t -= (P.sides[s]!.hi - P.sides[s]!.lo) * P.sides[s]!.w * P.sw[s]!) > 0) s++; const S = P.sides[s]!, p = r.range(S.lo, S.hi), dir = r.chance(0.5) ? 1 : -1; onSide(S, p, S.w / 2, o3); const x = o3.x + P.off.x, y = o3.y + P.off.y, z = o3.z + P.off.z, hid = this.first || this.unseen(x, y, z, 110), d = Math.hypot(x - cam.x, y - cam.y, z - cam.z); if (!hid && d < 34) return false;
    const i = this.take(); if (i < 0) return false; const seed = r.seed(), kind = this.kindAt(P, r); this.be(i, this.dressAt(P, kind, seed), kind, seed); this.mode[i] = M.walk; this.pv[i] = P; this.sd[i] = s; this.dir[i] = dir; this.p[i] = p; this.lane[i] = this.side(S, s, dir, r); P.have++; this.follow(i, kind, r, P);
    // Out of a door, if anybody is looking.
    if (!hid) this.qo[i] = 0.1 - laneAt(S, this.lane[i]!, p); else this.grow[i] = 1; T.ang[i] = P.ang[s]! + (dir > 0 ? 0 : Math.PI); return true;
  }
  /** Whoever they have with them. */
  private follow(i: number, kind: Kind, r: Rng, P: Pave) {
    if (kind === 'warden' ? !r.chance(0.8) : kind === 'child' || kind === 'porter' || kind === 'vendor') return; const n = kind === 'warden' ? 1 : kind === 'family' ? r.int(1, 3) : r.weighted([[0, 6], [1, kind === 'suit' || kind === 'clerk' ? 1.6 : 3], [2, kind === 'night' || kind === 'tourist' || kind === 'student' ? 1.4 : 0.3]] as const); if (!n) return; this.lead[i] = -2; let up = kind === 'family' && !P.look.adults && r.chance(0.3);
    for (let k = 0; k < n; k++) {
      const j = this.take(); if (j < 0) return; const small = kind === 'family' && (k > 0 || n === 1) && !P.look.adults && this.hour > 5.5 && this.hour < 22, seed = r.seed(), what: Kind = small ? 'child' : kind, d = this.dressAt(P, what, seed); if (small && up) { d.size *= 0.84; d.has2 = 0; } this.be(j, d, what, seed); this.mode[j] = M.mate; this.pv[j] = P; this.lead[j] = i; this.grow[j] = this.grow[i]!; this.fresh[j] = 1;
      if (small && up) { up = false; this.lift[j] = 1; this.clip[j] = CLIPS.riding!; this.p[j] = 0.06; this.q[j] = 0; const T = this.T!; if (T.has1[i] && T.has1[i] !== THING.scarf) T.has1[i] = 0; if (T.has2[i] === THING.umbrella) T.has2[i] = 0; } else { this.q[j] = (k & 1 ? 1 : -1) * (0.58 + (k >> 1) * 0.5); this.p[j] = -0.1 - 0.18 * k - (small ? 0.15 : 0); }
    }
  }
  private settle(P: Pave, g: number) {
    const [from, n] = P.groups[g]!; for (let k = 0; k < n; k++) { const s = P.stands[from + k]!; if (s.who >= 0 || (s.dry && this.rain > 0.15)) continue; const i = this.take(); if (i < 0) return; const r = this.rng, seed = hash32(s.seed, Math.floor(this.c.deals.p.clock / 240)), kind = s.small && !P.look.adults && this.hour < 21.5 && this.hour > 6 ? 'child' : s.kind ?? this.kindAt(P, r), d = this.dressAt(P, kind, seed); if (s.has1 !== undefined) d.has1 = s.has1 ? THING[s.has1] : 0; if (s.has2 !== undefined) { if (d.has2 !== THING.umbrella || s.has2 === 'tray' || s.has2 === 'broom' || s.has2 === 'lute') d.has2 = s.has2 ? THING[s.has2] : 0; } else if (d.has2 === THING.trolley || d.has2 === THING.tray || (d.has2 === THING.crate)) d.has2 = 0;
      this.be(i, d, kind, seed); this.mode[i] = M.stand; this.pv[i] = P; this.st[i] = from + k; s.who = i; P.stood++; const cl = d.has2 === THING.umbrella && s.clip !== 'chair' && s.clip !== 'ground' ? null : s.clip; this.what[i] = null; this.clip[i] = cl ? CLIPS[cl]! : CLIPS.held!; this.now[i] = this.pace[i] = 0; this.put(i, P, s); }
  }
  private put(i: number, P: Pave, s: Pave['stands'][0]) { const T = this.T!; T.x[i] = s.at.x + P.off.x; T.y[i] = s.at.y + P.off.y; T.z[i] = s.at.z + P.off.z; T.ang[i] = this.want[i] = Math.atan2(s.face.dot(T.f), s.face.dot(T.e)); }
  /** Somebody who stood has had enough, and walks off: into the nearest lane, or nowhere if they are not on a pavement. */
  private setOff(i: number): boolean {
    const P = this.pv[i]!, s = P.stands[this.st[i]!]!, [x0, x1, z0, z1] = P.o.lot, qs = [x0 - s.x, s.x - x1, z0 - s.z, s.z - z1]; for (let k = 0; k < 4; k++) { const S = P.sides[k]!, q = qs[k]!, p = k < 2 ? s.z : s.x; if (q < 0 || q > S.w || p < S.lo || p > S.hi) continue; s.who = -1; P.stood--; P.have++; const r = this.rng, dir = r.chance(0.5) ? 1 : -1; this.mode[i] = M.walk; this.sd[i] = k; this.p[i] = p; this.dir[i] = dir; this.lane[i] = this.side(S, k, dir, r); this.qo[i] = q - laneAt(S, this.lane[i]!, p); this.pace[i] = r.range(1.1, 1.6); this.now[i] = 0; const h = this.T!.has2[i]; this.clip[i] = CLIPS[h === THING.umbrella ? 'held' : h === THING.tray ? 'tray' : 'walk']!; return true; } return false;
  }

  /** Ground that somebody else has asked to have to themselves. */
  private claimed(p: V3) { for (const k of this.c.people?.street?.claims ?? []) if (k.p.distanceToSquared(p) < k.r * k.r) return true; return false; }

  // ---- People with a part to play

  cast(d: Dress, kind: Kind, p: V3, face: V3, clip: ClipId): Actor | null {
    if (!this.T) return null; if (d.kin >= 0 && !this.T.bank.ask(d.kin)) { d.shape = d.kin % SHAPES; d.size = this.T.bank.shapes[d.shape]?.size ?? 1; } let i = this.take(); if (i < 0) { for (let j = this.top - 1; j >= 0 && i < 0; j--) if (this.mode[j] === M.walk && this.lead[j] === -1 && this.unseen(this.T.x[j]!, this.T.y[j]!, this.T.z[j]!, 120)) { this.leave(j); i = this.take(); } if (i < 0) return null; }
    const seed = this.rng.seed(); this.be(i, d, kind, seed); this.grow[i] = 1; this.mode[i] = M.act; const bodies = this.bodies, A: Actor = { i, p: p.clone(), face: face.clone(), clip, t: this.rng.next() * 9, lift: 0, goal: null, pace: d.pace, kind, seed, get down() { return !!bodies[i]?.hit; } }; this.act[i] = A; return A;
  }
  drop(A: Actor) { if (this.act[A.i] === A) this.leave(A.i); }
  carry(A: Actor, has1: number | null, has2: number | null) { const T = this.T; if (!T || this.act[A.i] !== A) return; if (has1 !== null) T.has1[A.i] = has1; if (has2 !== null) T.has2[A.i] = has2; }
  /** They go back to being anybody: into the crowd, if there is a pavement under them. */
  mingle(A: Actor) {
    if (this.act[A.i] !== A) return; const i = A.i; for (const P of this.near) { a.copy(A.p).sub(P.mid); const x = a.dot(P.eu), z = a.dot(P.ev), [x0, x1, z0, z1] = P.o.lot, qs = [x0 - x, x - x1, z0 - z, z - z1]; for (let k = 0; k < 4; k++) { const S = P.sides[k]!, q = qs[k]!, p = k < 2 ? z : x; if (q < -0.3 || q > S.w + 0.6 || p < S.lo || p > S.hi) continue; this.act[i] = null; this.mode[i] = M.walk; this.pv[i] = P; P.have++; this.sd[i] = k; this.p[i] = p; const dir = A.face.dot(S.along) >= 0 ? 1 : -1; this.dir[i] = dir; this.lane[i] = this.side(S, k, dir, this.rng); this.qo[i] = q - laneAt(S, this.lane[i]!, p); this.pace[i] = clamp(A.pace || 1.3, 1, 1.9); this.now[i] = this.pace[i]!; const h = this.T!.has2[i]; this.clip[i] = CLIPS[h === THING.umbrella || h === THING.lantern || h === THING.flower ? 'held' : 'walk']!; return; } } this.drop(A);
  }
  /** Whoever of the crowd is nearest, as somebody to borrow: gives up their place in it. */
  borrow(at: V3, r: number, ok: (k: Kind) => boolean = () => true): Actor | null {
    const T = this.T; if (!T) return null; let bi = -1, bd = r * r; for (const i of this.close) { if (this.mode[i] !== M.walk || this.lead[i] !== -1 || this.fear[i]! > 0 || !ok(this.kind[i]!)) continue; const d = a.set(T.x[i]!, T.y[i]!, T.z[i]!).add(T.anchor).distanceToSquared(at); if (d < bd) { bd = d; bi = i; } } if (bi < 0) return null;
    const i = bi, P = this.pv[i]; if (P) P.have--; this.pv[i] = null; this.mode[i] = M.act; const bodies = this.bodies, A: Actor = { i, p: a.set(T.x[i]!, T.y[i]!, T.z[i]!).add(T.anchor).clone(), face: V().set(this.dx[i]!, this.dy[i]!, this.dz[i]!), clip: 'walk', t: this.ph[i]!, lift: 0, goal: null, pace: this.pace[i]!, kind: this.kind[i]!, seed: this.seed[i]!, get down() { return !!bodies[i]?.hit; } }; this.act[i] = A; return A;
  }
  zone(at: V3, r: number) { const z = { at, r, rel: V() }; this.zones.push(z); for (const P of this.near) for (const s of P.stands) if (s.who >= 0) { a.copy(s.at).add(P.mid); if (a.distanceToSquared(at) < r * r && !this.setOff(s.who)) this.leave(s.who); } return z; }
  unzone(z: object | null) { const i = this.zones.indexOf(z as (typeof this.zones)[0]); if (i >= 0) this.zones.splice(i, 1); }

  // ---- What the rest of the game asks

  get folk(): readonly Folk[] { return this.list; }
  nearest(f: V3, reach: number) { const T = this.T; if (!T) return null; let bi = -1, bd = reach; for (const i of this.close) { const B = this.bodies[i]; if (!B || B.hit || B.aboard) continue; const d = B.p.distanceTo(f); if (d < bd) { bd = d; bi = i; } } return bi < 0 ? null : { id: this.seed[bi]!, pos: this.bodies[bi]!.p.clone(), d: bd }; }
  talk(id: number, times: number) { for (const i of this.close) if (this.seed[i] === id) { this.hold[i] = 7; const A = this.act[i]; if (A?.line) return A.line(); return this.words(i, this.kind[i]!, id, times); } return null; }
  scare(p: V3, loud: number) { const T = this.T; if (!T) return; a.copy(p).sub(T.anchor); const far = (loud * 1.05) ** 2; for (let i = 0; i < this.top; i++) { const m = this.mode[i]!; if (m === M.none || m === M.act) continue; const d = (T.x[i]! - a.x) ** 2 + (T.y[i]! - a.y) ** 2 + (T.z[i]! - a.z) ** 2; if (d > far) continue; if (this.fear[i]! <= 0 && m === M.walk) { const S = this.pv[i]!.sides[this.sd[i]!]!, k = (T.x[i]! - a.x) * S.along.x + (T.y[i]! - a.y) * S.along.y + (T.z[i]! - a.z) * S.along.z; this.dir[i] = k >= 0 ? 1 : -1; } this.fear[i] = 6 + (this.seed[i]! % 50) / 10; this.hold[i] = 0; } }
  /** Everybody within so many metres turns to look for a moment. */
  stare(p: V3, r: number, secs: number, share = 0.5) { const T = this.T; if (!T) return; for (const i of this.close) { if (this.mode[i] === M.act || this.bodies[i]?.hit || (this.seed[i]! % 97) / 97 > share) continue; a.set(T.x[i]!, T.y[i]!, T.z[i]!).add(T.anchor); if (a.distanceTo(p) < r) { this.hold[i] = Math.max(this.hold[i]!, secs); this.look.set(i, p); } } }
  private look = new Map<number, V3>();
  /** People about within so many metres of a point. */ round(p: V3, r: number) { let n = 0; for (const B of this.list) if (B.here && B.p.distanceToSquared(p) < r * r) n++; return n; }
  /** Who of those nearby did not stand straight when they were told to. */ slacker(feet: V3): { i: number; pos: V3; seed: number; kind: Kind } | null { let best: { i: number; pos: V3; seed: number; kind: Kind } | null = null, d = 3; for (const i of this.slack) { const B = this.bodies[i]; if (!B || this.mode[i] === M.none) continue; const k = B.p.distanceTo(feet); if (k < d) { d = k; best = { i, pos: B.p, seed: this.seed[i]!, kind: this.kind[i]! }; } } return best; }
  /** Makes one of them stand still for a bit. */ wait(i: number, secs: number) { this.hold[i] = secs; }

  // ---- Every frame

  update(dt: number) {
    const c = this.c, T = this.T, f = c.near, high = f.length() - this.R; this.clock += dt; if (!T) return; const t0 = performance.now(); T.bank.work(this.first ? 5 : 1.5); if (!T.bank.ready) return;
    if (high > 900 || c.room || this.off) { T.hide(); if (this.off && c.people?.street) { c.people.street.thin = 1; c.people.street.reach = 255; } if (c.people?.others === this) c.people.others = null; if (c.room && this.list.length) this.list.length = 0; return; } T.group.visible = true;
    if (c.people?.street) { c.people.street.thin = 0.34; c.people.street.reach = 110; if (!c.people.others) c.people.others = this; }
    a.copy(f).normalize(); this.hour = hourAt(this.body, a); this.rain += (sky.rain - this.rain) * damp(0.5, dt); this.night = 1 - smoothstep(-0.12, 0.05, b.copy(c.near).applyQuaternion(this.body.quat).normalize().dot(this.body.sunDir)); T.ambient.setRGB(0.42, 0.33, 0.23).multiplyScalar(this.night);
    if (f.distanceToSquared(T.anchor) > 260 * 260) this.move(f);
    cam.copy(c.cam).sub(this.body.pos).applyQuaternion(q0.copy(this.body.quat).invert()).sub(T.anchor); see.copy(c.look).applyQuaternion(q0);
    if ((this.asked -= dt) <= 0) { this.asked = this.first ? 0.1 : 0.45; this.gather(f); this.count(); } if (this.jobs.length) { const end = performance.now() + (this.first ? 5 : 2); while (this.jobs.length && performance.now() < end) { const j = this.jobs[0]!, r = j.g.next(); if (r.done) { this.paves.set(j.k, r.value); this.frame(r.value); this.jobs.shift(); this.asked = 0; } } }
    // ---- Filling up and thinning out, a few at a time.
    let n = this.first ? 2400 : 14; const turn = this.near.length; for (let k = 0; k < turn && n > 0; k++) { const P = this.near[(k + Math.floor(this.clock * 60)) % turn]!; for (let m = 0; m < (this.first ? 400 : 3) && P.have < P.want && n > 0; m++) { if (!this.send(P)) { if (!this.first) break; } n--; }
      for (let m = Math.min(P.groups.length, this.first ? 999 : 24); m > 0; m--) { const g = (P.turn = (P.turn + 1) % P.groups.length), G = P.groups[g]!, q = P.stands[G[0]]!, on = q.who >= 0, due = G[3] < P.share * P.sw[G[2]]!; if (on === due) continue; a.copy(q.at).add(P.off); const hid = this.unseen(a.x, a.y, a.z, 70);
        if (due) { if (!this.first && !hid) continue; let ok = !this.claimed(b.copy(q.at).add(P.mid)); for (const z of this.zones) if (b.copy(q.at).add(P.mid).distanceToSquared(z.at) < z.r * z.r) ok = false; if (ok) this.settle(P, g); }
        else if (G[3] > P.share * P.sw[G[2]]! + 0.06) for (let j = 0; j < G[1]; j++) { const i = P.stands[G[0] + j]!.who; if (i < 0) continue; if (hid) this.leave(i); else if (this.rng.chance(0.02)) this.setOff(i); } } }
    if (this.first && this.near.length && !this.jobs.length) this.first = false;
    this.step(dt, f); this.hits(); const C = c.world.camera; T.draw(this.top, cam, see, Math.cos(Math.atan(Math.tan((C.fov * Math.PI) / 360) * Math.hypot(1, C.aspect)) + 0.06)); this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }
  private frame(P: Pave) { const T = this.T!; P.off.copy(P.mid).sub(T.anchor); P.sides.forEach((S, s) => (P.ang[s] = Math.atan2(S.along.dot(T.f), S.along.dot(T.e)))); }
  /** The middle of it all comes along with the player. */
  private move(f: V3) {
    const T = this.T!, was = a.copy(T.anchor), far = was.distanceToSquared(f) > 900 * 900; if (far) { for (let i = 0; i < this.top; i++) if (this.mode[i] !== M.none && this.mode[i] !== M.act) this.leave(i); for (const P of this.paves.values()) if (P) { P.have = P.stood = 0; } this.paves.clear(); this.near.length = 0; this.jobs.length = 0; this.first = true; }
    const d = b.copy(was).sub(f), e0 = T.e.clone(), f0 = T.f.clone(); T.settle(f); for (const P of this.paves.values()) if (P) this.frame(P);
    if (!far) for (let i = 0; i < this.top; i++) { if (this.mode[i] === M.none) continue; T.x[i] = T.x[i]! + d.x; T.y[i] = T.y[i]! + d.y; T.z[i] = T.z[i]! + d.z; w.copy(e0).multiplyScalar(Math.cos(T.ang[i]!)).addScaledVector(f0, Math.sin(T.ang[i]!)); T.ang[i] = Math.atan2(w.dot(T.f), w.dot(T.e)); if (this.mode[i] === M.stand) { const P = this.pv[i]!; this.put(i, P, P.stands[this.st[i]!]!); } else if (this.mode[i] === M.cross) for (let k = 0; k < 3; k++) { const v = k === 0 ? d.x : k === 1 ? d.y : d.z; this.from[i * 3 + k] = this.from[i * 3 + k]! + v; this.to[i * 3 + k] = this.to[i * 3 + k]! + v; } }
  }
  private gather(f: V3) {
    const L = this.layout, c = dirToFace(f.x, f.y, f.z), cell = (L.R * Math.PI * 0.5) / L.N, x = Math.floor(((c.u + 1) * L.N) / 2), y = Math.floor(((c.v + 1) * L.N) / 2), m = Math.ceil(this.reach / cell); this.near.length = 0; const want: { k: number; d: number; i: number; j: number }[] = [];
    for (let i = x - m; i <= x + m; i++) for (let j = y - m; j <= y + m; j++) { if (i < 0 || j < 0 || i >= L.N || j >= L.N) continue; const k = (c.face * 8192 + i) * 8192 + j, P = this.paves.get(k), d = Math.hypot(i - x, j - y); if (P) { a.copy(f).sub(P.mid); const u = Math.abs(a.dot(P.eu)) - P.o.lu / 2, v = Math.abs(a.dot(P.ev)) - P.o.lv / 2; P.d = Math.hypot(Math.max(0, u), Math.max(0, v)); if (P.d < this.reach) this.near.push(P); if (i === x && j === y) this.here = P; } else if (P === undefined && !this.jobs.some((q) => q.k === k)) want.push({ k, d, i, j }); }
    want.sort((p, q) => p.d - q.d); for (const q of want) { if (q.d * cell > this.reach + cell) continue; const o = L.block(c.face, q.i, q.j); if (!o) { this.paves.set(q.k, null); continue; } this.jobs.push({ k: q.k, g: pave(L, o, (x2, y2, z2) => this.height(x2, y2, z2), (p) => { const on = this.c.walker?.on; if (!on?.body) return false; b.copy(p); on.collide(b, 0.4); return b.distanceToSquared(p) > 0.01; }) }); }
    if (this.paves.size > 150) for (const [k, P] of this.paves) if (!P || !this.near.includes(P)) { if (P) for (let i = 0; i < this.top; i++) if (this.pv[i] === P && this.mode[i] !== M.none) this.leave(i); this.paves.delete(k); }
  }
  private thin = 0.6; /** What the ways over the middle of a block are worth, in square metres of pavement. */ private yard(P: Pave) { let n = 0; for (const h of P.paths) n += h.len; return Math.min(P.yard * 0.3, n * 1.1); }
  /** How many there should be, block by block. */
  private count() {
    const end = this.reign.end; this.grip = this.gripAt(this.here); this.curfew = curfewAt(this.grip, this.hour, end); let all = 0; const loose = end === 'free' || end === 'usurped';
    for (const P of this.near) {
      const g = this.gripAt(P), full = P.shut && !loose ? 0 : crowding(P.where, this.hour, this.rain, g, end) * 1.3; a.copy(this.c.near).sub(P.mid); const x = a.dot(P.eu), z = a.dot(P.ev); let area = 0;
      // Those round the corner are there, but not so many: nobody can see them, and somebody has to be drawn in this street.
      P.sides.forEach((S, s) => { const m = s < 2, off = Math.abs((m ? x : z) - S.edge), al = m ? z : x, d = Math.max(0, S.lo - al, al - S.hi), face = off < 36 ? 1 : smoothstep(85, 36, off) * (d < 60 ? 0.6 : 0.25) + 0.08; const close = face === 1 && d < 75; P.sw[s] = close ? 1 : face * (1 - 0.72 * smoothstep(50, this.reach, d)) * this.thin; area += (S.hi - S.lo) * S.w * P.sw[s]!; }); const deep = P.o.lu / 2 - Math.abs(x) > 8 && P.o.lv / 2 - Math.abs(z) > 8; P.sw[4] = deep ? 1 : P.d < 30 ? 0.32 : (P.d < 110 ? 0.3 : 0.1) * this.thin; area += this.yard(P) * P.sw[4];
      P.share = clamp(full / 0.3, 0, 1); P.want = full * area * 0.72; all += P.want * 1.45 + P.stood;
    }
// Too many: those further off stay at home, and this street is as full as it ought to be.
    const k = (this.max - 130) / Math.max(1, all); this.thin = clamp(this.thin * (k < 1 ? k ** 1.3 : Math.min(1.08, k)), 0.06, 1); for (const P of this.near) P.want = Math.round(P.want);
  }
  /** Round the corner or over the road: what comes after this side. */
  private choose(i: number, P: Pave, s: number, dir: number) {
    const o = P.o, r = this.rng, al = s < 2, line = (al ? o.cy : o.cx) + (dir > 0 ? 1 : 0), cx = al ? o.cx : o.cx + dir, cy = al ? o.cy + dir : o.cy; if (this.fear[i]! <= 0 && line % AVENUE !== 0 && r.chance(0.5)) { const N = this.paves.get((o.face * 8192 + cx) * 8192 + cy); if (N && !(N.shut && N.want === 0) && N.d < this.reach) { this.over[i] = N; this.next[i] = 4; return; } } this.next[i] = al ? (dir > 0 ? 3 : 2) : dir > 0 ? 1 : 0; this.len[i] = laneAt(P.sides[this.next[i]!]!, this.lane[i]!, P.sides[this.next[i]!]!.lo);
  }
  /** Counts frames, for taking turns. */ private beat = 0;
  private step(dt0: number, f: V3) {
    const T = this.T!, { mode, pv, sd, p, dir, lane, qo, q: Q, pace, now, ph, clip, lead, dx, dy, dz, hold, fear, size, grow, next, lift } = this, X = T.x, Y = T.y, Z = T.z, A = T.ang, phase = (this.c.time % 3600) / BLOCK, fx = f.x - T.anchor.x, fy = f.y - T.anchor.y, fz = f.z - T.anchor.z, near = this.close; near.length = 0; const told = this.straight > 0, hurry = this.curfew || hurryAt(this.grip, this.hour, this.reign.end), turn1 = damp(7, dt0), turn2 = damp(7, dt0 * 2), e = T.e, g = T.f, u = T.u; this.straight = Math.max(0, this.straight - dt0); if (told) this.slack.length = 0;
    for (const z of this.zones) z.rel.copy(z.at).sub(T.anchor); const loud = CLIPS.straight!, stand = CLIPS.stand!, run = CLIPS.run!;
    this.beat ^= 1; for (let i = 0; i < this.top; i++) {
      const m = mode[i]!; if (m === M.none || m === M.mate) continue;
      // From sixty metres on they move every other frame, half of them at a time: two centimetres, which nobody sees from there.
      const off = m !== M.act && (X[i]! - fx) ** 2 + (Y[i]! - fy) ** 2 + (Z[i]! - fz) ** 2 > 3600; if (off && ((i ^ this.beat) & 1)) continue; const dt = off ? dt0 * 2 : dt0, turn = off ? turn2 : turn1; if (m === M.act) { this.play(i, this.act[i]!, dt, fx, fy, fz); continue; } if (this.bodies[i]?.hit) { near.push(i); continue; } const P = pv[i]!; let hx = 0, hy = 0, hz = 0, C = clip[i]!, v = 0, still = false; grow[i] = Math.min(1, grow[i]! + dt * 1.5); const wait = hold[i]! > 0; if (wait) hold[i] = hold[i]! - dt; const up = told && fear[i]! <= 0 && obeys(this.seed[i]!, this.gripAt(P)); if (fear[i]! > 0) fear[i] = fear[i]! - dt; const afraid = fear[i]! > 0;
      if (m === M.stand) { const d2 = (X[i]! - fx) ** 2 + (Y[i]! - fy) ** 2 + (Z[i]! - fz) ** 2; if (d2 < 900) near.push(i); let to = this.want[i]!; const low = C === CLIPS.chair || C === CLIPS.ground || C === CLIPS.chairtalk; if (wait || (this.what[i] && this.met[i]! > this.clock)) { const L = this.look.get(i); hx = (L ? L.x - T.anchor.x : fx) - X[i]!; hy = (L ? L.y - T.anchor.y : fy) - Y[i]!; hz = (L ? L.z - T.anchor.z : fz) - Z[i]!; if (!low) to = Math.atan2(hx * g.x + hy * g.y + hz * g.z, hx * e.x + hy * e.y + hz * e.z); if (wait && !low) C = CLIPS.talk!; } else if (this.look.size) this.look.delete(i); if (up) C = loud; else if (afraid) C = CLIPS.cower!; else if (told && d2 < 900) this.slack.push(i); let k = to - A[i]!; k -= Math.round(k / 6.28318) * 6.28318; if (Math.abs(k) > 0.002) A[i] = A[i]! + k * turn; T.row[i] = C.swing ? rowOf(C, this.clock + (this.seed[i]! % 97)) : C.at + C.n * 0.25; T.size[i] = size[i]! * grow[i]!; continue; }
      const d2 = (X[i]! - fx) ** 2 + (Y[i]! - fy) ** 2 + (Z[i]! - fz) ** 2; if (d2 < 900) near.push(i);
      v = wait || up ? 0 : afraid ? 3.3 + (this.seed[i]! % 5) * 0.25 : hurry ? Math.max(pace[i]!, 1.9) : pace[i]!; if (told && !up && d2 < 900) this.slack.push(i); if (m === M.wait) v = 0; now[i] = now[i]! + (Math.min(v, this.len2[i] ?? 9) - now[i]!) * (d2 < 2500 ? damp(5, dt) : 1); const s1 = now[i]!; still = s1 < 0.08;
      if (m === M.walk || m === M.wait) {
        const s = sd[i]!, S = P.sides[s]!, D = dir[i]!; let pp = (p[i] = p[i]! + D * s1 * dt), la = laneAt(S, lane[i]!, pp); let qq = la + qo[i]!;
        if (this.home[i]) { qo[i] = qo[i]! + clamp(0.05 - qq, -0.9 * dt, 0); if (qq < 0.25) { grow[i] = grow[i]! - dt * 3.2; if (grow[i]! <= 0) { this.leave(i); continue; } } } else if (Math.abs(qo[i]!) > 0.01) qo[i] = qo[i]! - clamp(qo[i]!, -0.5 * dt, 0.5 * dt);
        if (d2 < 400) { qq = clamp(qq, 0.22, S.w - 0.1); qo[i] = qq - la; }
        if (D > 0 ? pp > S.hi : pp < S.lo) {
          if (next[i] === -1) this.choose(i, P, s, D); const nx = next[i]!;
          if (nx < 4) { const S2 = P.sides[nx]!, at = this.len[i]!; if (D > 0 ? pp >= S.hi + at : pp <= S.lo - at) { const p2 = (s & 1 ? 1 : -1) * qq + S.edge; sd[i] = nx; p[i] = p2; dir[i] = s & 1 ? -1 : 1; const l2 = laneAt(S2, lane[i]!, p2); qo[i] = at - l2; next[i] = -1; A[i] = A[i]!; onSide(S2, p2, at, o3); X[i] = o3.x + P.off.x; Y[i] = o3.y + P.off.y; Z[i] = o3.z + P.off.z; Q[i] = at; continue; } }
          else if (D > 0 ? pp >= S.p1 - 0.35 : pp <= S.p0 + 0.35) {
            pp = p[i] = D > 0 ? S.p1 - 0.35 : S.p0 + 0.35; const k = (((phase - (s < 2 ? 0.28 : 0.78)) % 1) + 1) % 1; mode[i] = M.wait; const N = this.over[i];
            if (!N || this.paves.get((N.o.face * 8192 + N.o.cx) * 8192 + N.o.cy) !== N) { next[i] = -1; mode[i] = M.walk; dir[i] = -D as 1; }
            else if (k < 0.2 && !wait && !up) { const S2 = N.sides[s]!, p2 = D > 0 ? S2.p0 + 0.35 : S2.p1 - 0.35, l2 = laneAt(S2, lane[i]!, p2), o = i * 3; onSide(S, pp, qq, o3); this.from[o] = o3.x + P.off.x; this.from[o + 1] = o3.y + P.off.y; this.from[o + 2] = o3.z + P.off.z; onSide(S2, p2, l2, o3); this.to[o] = o3.x + N.off.x; this.to[o + 1] = o3.y + N.off.y; this.to[o + 2] = o3.z + N.off.z; this.len[i] = Math.hypot(this.to[o]! - this.from[o]!, this.to[o + 1]! - this.from[o + 1]!, this.to[o + 2]! - this.from[o + 2]!); if (this.len[i]! > 60) { next[i] = -1; mode[i] = M.walk; dir[i] = -D as 1; } else { mode[i] = M.cross; p[i] = 0; qo[i] = 0; } continue; }
          }
        }
        Q[i] = qq; onSide(S, pp, qq, o3); X[i] = o3.x + P.off.x; Y[i] = o3.y + P.off.y; Z[i] = o3.z + P.off.z; hx = S.along.x * D; hy = S.along.y * D; hz = S.along.z * D;
        // Nobody would miss them, and there are too many.
        if (P.have > P.want + 3 && ((i + Math.floor(this.clock * 20)) % 40) === 0) { if (this.unseen(X[i]!, Y[i]!, Z[i]!, 120)) { this.leave(i); continue; } else if (d2 > 400 && P.have > P.want * 1.2 + 4 && !P.shut) this.home[i] = 1; }
      } else if (m === M.cross) {
        const o = i * 3, N = this.over[i]!; p[i] = p[i]! + (Math.max(s1, 1.35) * dt) / this.len[i]!; const k = Math.min(1, p[i]!), F = this.from, K = this.to; hx = K[o]! - F[o]!; hy = K[o + 1]! - F[o + 1]!; hz = K[o + 2]! - F[o + 2]!; X[i] = F[o]! + hx * k; Y[i] = F[o + 1]! + hy * k; Z[i] = F[o + 2]! + hz * k; const n = 1 / this.len[i]!; hx *= n; hy *= n; hz *= n;
        if (k >= 1) { const S2 = N.sides[sd[i]!]!; P.have--; N.have++; pv[i] = N; this.over[i] = null; next[i] = -1; mode[i] = M.walk; p[i] = dir[i]! > 0 ? S2.p0 + 0.35 : S2.p1 - 0.35; if (lead[i] === -2) for (let j = 0; j < this.top; j++) if (lead[j] === i) pv[j] = N; }
      } else {
        const h = P.paths[this.st[i]!]!, D = dir[i]!; let k = (p[i] = p[i]! + D * s1 * dt); if (k < 0 || k > h.len) { const at = k < 0 ? h.a : h.b; let best = this.st[i]!, n = 0; for (let j = 0; j < P.paths.length; j++) { const z = P.paths[j]!; if (j !== this.st[i] && (z.a === at || z.b === at) && this.rng.chance(1 / ++n)) best = j; } const z = P.paths[best]!; this.st[i] = best; if (best !== this.st[i] || n) { dir[i] = z.a === at ? 1 : -1; k = p[i] = z.a === at ? 0 : z.len; } else { dir[i] = -D as 1; k = p[i] = clamp(k, 0, h.len); } if (P.have > P.want + 2 && this.unseen(X[i]!, Y[i]!, Z[i]!, 90)) { this.leave(i); continue; } }
        const H = P.paths[this.st[i]!]!, t = (clamp(k, 0, H.len) / H.len) * (H.n - 1), j = Math.min(H.n - 2, Math.floor(t)), q = t - j, o = j * 3, B = H.pts, E = dir[i]!; hx = H.dir.x * E; hy = H.dir.y * E; hz = H.dir.z * E; const r = qo[i]! * Math.min(1, k * 0.25, (H.len - k) * 0.25) * E, rx = hy * u.z - hz * u.y, ry = hz * u.x - hx * u.z, rz = hx * u.y - hy * u.x;
        X[i] = B[o]! + (B[o + 3]! - B[o]!) * q + P.off.x + rx * r; Y[i] = B[o + 1]! + (B[o + 4]! - B[o + 1]!) * q + P.off.y + ry * r; Z[i] = B[o + 2]! + (B[o + 5]! - B[o + 2]!) * q + P.off.z + rz * r;
      }
      dx[i] = hx; dy[i] = hy; dz[i] = hz; if (wait) { const L = this.look.get(i); hx = (L ? L.x - T.anchor.x : fx) - X[i]!; hy = (L ? L.y - T.anchor.y : fy) - Y[i]!; hz = (L ? L.z - T.anchor.z : fz) - Z[i]!; } else if (this.look.size) this.look.delete(i);
      let k = Math.atan2(hx * g.x + hy * g.y + hz * g.z, hx * e.x + hy * e.y + hz * e.z) - A[i]!; k -= Math.round(k / 6.28318) * 6.28318; A[i] = A[i]! + k * (d2 < 3600 ? turn : 1); if (k > 1.2 || k < -1.2) now[i] = now[i]! * Math.exp(-dt * 8);
      if (up) T.row[i] = rowOf(loud, this.clock + i); else if (still) T.row[i] = C === CLIPS.walk || C === CLIPS.stroll ? rowOf(wait ? CLIPS.talk! : stand, this.clock + i) : C.at + C.n * 0.25; else { const R = afraid ? run : C; ph[i] = ph[i]! + (s1 * dt) / (R.round * size[i]!); T.row[i] = rowOf(R, ph[i]!); } T.size[i] = size[i]! * clamp(grow[i]!, 0, 1);
    }
    // Whoever is with somebody goes where they go.
    for (let i = 0; i < this.top; i++) { if (mode[i] !== M.mate) continue; const l = lead[i]!; if (l < 0 || mode[l] === M.none) { this.leave(i); continue; } if (this.bodies[i]?.hit) { near.push(i); continue; } const off = (X[i]! - fx) ** 2 + (Y[i]! - fy) ** 2 + (Z[i]! - fz) ** 2 > 3600 && !this.fresh[i]; if (off && ((l ^ this.beat) & 1)) continue; const hx = dx[l]!, hy = dy[l]!, hz = dz[l]!, rx = hy * u.z - hz * u.y, ry = hz * u.x - hx * u.z, rz = hx * u.y - hy * u.x, up = lift[i]! > 0 ? 0.93 * size[l]! : 0, s = Q[i]!, b2 = p[i]!; if (this.bodies[l]?.hit) { lift[i] = 0; clip[i] = CLIPS.cower!; } const gx = X[l]! + hx * b2 + rx * s + u.x * up, gy = Y[l]! + hy * b2 + ry * s + u.y * up, gz = Z[l]! + hz * b2 + rz * s + u.z * up, d2 = (gx - fx) ** 2 + (gy - fy) ** 2 + (gz - fz) ** 2, ease = up || this.fresh[i] || d2 > 2500 || grow[i]! < 1 ? 1 : damp(5, dt0); this.fresh[i] = 0; grow[i] = grow[l]!; X[i] = X[i]! + (gx - X[i]!) * ease; Y[i] = Y[i]! + (gy - Y[i]!) * ease; Z[i] = Z[i]! + (gz - Z[i]!) * ease; dx[i] = hx; dy[i] = hy; dz[i] = hz; if (ease === 1) { X[i] = gx; Y[i] = gy; Z[i] = gz; } let k = A[l]! - A[i]!; k -= Math.round(k / 6.28318) * 6.28318; A[i] = A[i]! + k * (up ? 1 : turn1); if (d2 < 900) near.push(i); const C = clip[i]!, v = now[l]!, ob = told && obeys(this.seed[i]!, this.grip) && !up; if (told && !ob && !up && d2 < 900) this.slack.push(i); if (ob) T.row[i] = rowOf(loud, this.clock + i); else if (up || C.swing) T.row[i] = rowOf(C, this.clock + i); else if (v < 0.08) T.row[i] = C === CLIPS.walk || C === CLIPS.stroll ? rowOf(hold[l]! > 0 ? CLIPS.talk2! : stand, this.clock + i) : C.at + C.n * 0.25; else { const R = fear[l]! > 0 ? run : C; ph[i] = ph[i]! + (v * (off ? dt0 * 2 : dt0)) / (R.round * size[i]!); T.row[i] = rowOf(R, ph[i]!); } T.size[i] = size[i]! * clamp(grow[l]!, 0, 1); }
    this.elbow(dt0, fx, fy, fz);
  }
  /** What slows each of them down, metres a second. */ private len2: Float32Array = new Float32Array(4096).fill(99);
  /** Those close by make room: for the player, for each other, and for whatever is going on. */
  private elbow(dt: number, fx: number, fy: number, fz: number) {
    const T = this.T!, near = this.close, X = T.x, Y = T.y, Z = T.z, { mode, pv, sd, qo, now, dx, dy, dz, dir } = this, n = near.length, slow = this.len2; for (let j = 0; j < n; j++) slow[near[j]!] = 99; const feet = !!this.c.feet;
    const aside = (i: number, rx: number, ry: number, rz: number, k: number) => { const S = pv[i]!.sides[sd[i]!]!, s = rx * S.away.x + ry * S.away.y + rz * S.away.z; qo[i] = qo[i]! + (s >= 0 ? -1 : 1) * k * dt; };
    for (let j = 0; j < n; j++) {
      const i = near[j]!, m = mode[i]!; if (m !== M.walk || this.bodies[i]?.hit) continue; const x = X[i]!, y = Y[i]!, z = Z[i]!;
      if (feet) { const rx = fx - x, ry = fy - y, rz = fz - z, k = rx * dx[i]! + ry * dy[i]! + rz * dz[i]!, d2 = rx * rx + ry * ry + rz * rz; if (k > 0 && k < 3.4 && d2 - k * k < 0.72) { aside(i, rx, ry, rz, 1.7); if (k < 1) slow[i] = Math.min(slow[i]!, 0.35); } if (d2 < 42 && k > 0 && this.met[i]! < this.clock && this.hold[i]! <= 0 && this.fear[i]! <= 0 && !this.straight) { this.met[i] = this.clock + 90; const h = this.greet(this.kind[i]!, this.seed[i]!); this.what[i] = h; if (h !== 'none') { if (h === 'aside') qo[i] = qo[i]! + (pv[i]!.sides[sd[i]!]!.w - 0.4 - this.q[i]!) * 0.01; this.meet(i, h, a.set(x, y, z).add(T.anchor)); } } if (this.what[i] === 'aside' && this.met[i]! > this.clock + 84) qo[i] = qo[i]! + 2.2 * dt; }
      for (const Q of this.zones) { const rx = Q.rel.x - x, ry = Q.rel.y - y, rz = Q.rel.z - z, k = rx * dx[i]! + ry * dy[i]! + rz * dz[i]!; if (k > -Q.r && k < Q.r + 3 && rx * rx + ry * ry + rz * rz - k * k < (Q.r + 0.4) ** 2) aside(i, rx, ry, rz, 1.5); }
      for (let l = 0; l < n; l++) { if (l === j) continue; const o = near[l]!, rx = X[o]! - x; if (rx > 1.5 || rx < -1.5) continue; const ry = Y[o]! - y, rz = Z[o]! - z, d2 = rx * rx + ry * ry + rz * rz; if (d2 > 2.2 || d2 < 1e-5 || this.lead[o] === i) continue; const k = rx * dx[i]! + ry * dy[i]! + rz * dz[i]!; if (k < 0 || d2 - k * k > 0.3) continue; const same = mode[o] === M.walk && sd[o] === sd[i] && dir[o] === dir[i]; aside(i, rx, ry, rz, same ? 0.7 : 1.1); if (d2 < 0.8) slow[i] = Math.min(slow[i]!, same ? now[o]! * 0.92 : 0.7); }
    }
    // And a body for each of the nearest, for cars and shoulders and worse.
    this.list.length = 0; for (let j = 0; j < n; j++) { const i = near[j]!, B = (this.bodies[i] ??= { p: V(), face: V(), scale: 1, here: 1, seed: this.seed[i]!, slot: -1, i, of: this.seed[i]! }); if (!B.hit) { B.p.set(X[i]!, Y[i]!, Z[i]!).add(T.anchor); B.face.copy(T.e).multiplyScalar(Math.cos(T.ang[i]!)).addScaledVector(T.f, Math.sin(T.ang[i]!)); } B.scale = this.kind[i] === 'child' ? 0.66 : 1; B.here = this.grow[i]! >= 1 ? 1 : 0; B.aboard = this.lift[i]! > 0; B.rooted = mode[i] === M.act || mode[i] === M.stand && (this.clip[i] === CLIPS.chair || this.clip[i] === CLIPS.chairtalk || this.clip[i] === CLIPS.ground); if (this.list.length < 110 && !B.aboard) this.list.push(B); }
    for (const x of this.fell) if (!this.list.includes(x.f)) this.list.push(x.f);
  }
  private play(i: number, A: Actor, dt: number, fx: number, fy: number, fz: number) {
    const T = this.T!; if (A.down) { this.close.push(i); return; } const wait = this.hold[i]! > 0; if (wait) this.hold[i] = this.hold[i]! - dt; let C = CLIPS[A.clip] ?? CLIPS.stand!; if (A.goal && !wait) { w.copy(A.goal).sub(A.p); w.addScaledVector(T.u, -w.dot(T.u)); const d = w.length(); if (d < 0.25 || d < A.pace * dt) { A.p.copy(A.goal); A.goal = null; } else { w.multiplyScalar(1 / d); A.p.addScaledVector(w, A.pace * dt); this.ground(A.p); A.face.copy(w); } if (!C.swing) A.t += (A.pace * dt) / (C.round * this.size[i]!); else A.t += dt; } else if (C.swing) A.t += dt; else if (!wait && A.pace > 0 && !A.goal) { /* marching on the spot is not done */ }
    T.x[i] = A.p.x - T.anchor.x; T.y[i] = A.p.y - T.anchor.y; T.z[i] = A.p.z - T.anchor.z; if (A.lift) { T.x[i] = T.x[i]! + T.u.x * A.lift; T.y[i] = T.y[i]! + T.u.y * A.lift; T.z[i] = T.z[i]! + T.u.z * A.lift; } const X = T.x[i]!, Y = T.y[i]!, Z = T.z[i]!, d2 = (X - fx) ** 2 + (Y - fy) ** 2 + (Z - fz) ** 2; if (d2 < 900) this.close.push(i); if (wait) w.set(fx - X, fy - Y, fz - Z); else w.copy(A.face); let k = Math.atan2(w.dot(T.f), w.dot(T.e)) - T.ang[i]!; k -= Math.round(k / 6.28318) * 6.28318; T.ang[i] = T.ang[i]! + k * damp(8, dt); this.dx[i] = A.face.x; this.dy[i] = A.face.y; this.dz[i] = A.face.z; T.row[i] = rowOf(C, A.t); T.size[i] = this.size[i]!;
  }
  /** Somebody has been run into: the city's own crowd does the falling over, in the same coat. */
  private hits() {
    const S = this.c.people?.street, T = this.T!; for (const i of this.close) { const B = this.bodies[i]; if (!B?.hit || B.slot !== -1) continue; const look = this.pv[i]?.look ?? this.near[0]?.look, p = look && S?.lend(look, this.seed[i]!); if (!p) continue; const o = (i >> 8) * 1536 * 4 + (i & 255) * 24, W = (T as unknown as { who: Float32Array }).who; p.coat = [W[o]!, W[o + 1]!, W[o + 2]!] as Rgb; p.trim = [W[o + 16]!, W[o + 17]!, W[o + 18]!] as Rgb; p.here = 1; p.scale = B.scale; p.p.copy(B.p); p.face.copy(B.face); p.hit = B.hit; B.slot = p.slot; this.fell.push({ f: B, p, i }); T.size[i] = 0; }
    for (let k = this.fell.length - 1; k >= 0; k--) { const x = this.fell[k]!, h = x.f.hit, far = x.f.p.distanceTo(this.c.near) > 140; x.p.hit = h ?? null; if (h && !far) { this.T!.size[x.i] = 0; continue; } S?.giveBack(x.p); x.f.slot = -1; this.fell.splice(k, 1); if (h) { /* Whoever threw them keeps the book on them: it is not ours to close. */ x.f.here = 0; x.f.slot = -2; if (this.bodies[x.i] === x.f && this.mode[x.i] !== M.act) this.leave(x.i); } else if (this.mode[x.i] === M.walk) this.fear[x.i] = 4; }
  }
  /** How many are out at all. */ get stats0() { return this.max - this.free.length; }
  /** For scripts: who is there. */
  stats() { const T = this.T; if (!T) return null; let all = 0, p150 = 0, p40 = 0, p25 = 0; const k = { walk: 0, stand: 0, mate: 0, act: 0 }; for (let i = 0; i < this.top; i++) { const m = this.mode[i]!; if (m === M.none) continue; all++; if (m === M.stand) k.stand++; else if (m === M.mate) k.mate++; else if (m === M.act) k.act++; else k.walk++; const x = T.x[i]! - cam.x, y = T.y[i]! - cam.y, z = T.z[i]! - cam.z, d = Math.hypot(x, y, z); if (d < 25) p25++; if (d < 150 && (x * see.x + y * see.y + z * see.z) / d > 0.6) { p150++; if (d < 40) p40++; } } return { crowd: all, ...k, crowd150: p150, crowd40: p40, crowd25: p25, drawn: [...T.drawn], far: this.thin, lod: T.bank.shapes.map((x) => x && x.lods.map((g) => g.index!.count / 3).join('/')).slice(0, 20).join(' '), crowdTris: Math.round(T.tris), crowdCalls: T.calls, crowdMs: Math.round(this.ms * 100) / 100, paves: this.near.length, hour: Math.round(this.hour * 10) / 10, grip: this.grip }; }
  dispose() { this.gone = true; const S = this.c.people?.street; if (S) { S.thin = 1; S.reach = 255; for (const x of this.fell) S.giveBack(x.p); } if (this.c.people?.others === this) this.c.people.others = null; this.T?.dispose(); }
}

