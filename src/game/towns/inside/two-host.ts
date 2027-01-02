import * as THREE from 'three';
import { hash32, Rng } from '../../../core/rng';
import { HallDeck, daylight } from '../../../render/inside-two-deck';
import { taste, type Taste } from '../../../render/inside-two-parts';
import { BOOSTS, kinSave, type BoostId } from '../../../universe/enclave-life';
import { kinTalk } from '../../../universe/kinlines';
import { properName } from '../../../universe/names';
import { PEOPLES, PEOPLE_IDS, kinCast, type PeopleId } from '../../../universe/peoples';
import type { Site } from '../../../universe/sites';
import type { TalkOption } from '../../../ui/talk';
import type { Act, Ctx, Room, Sight } from '../../field';
import type { Footing } from '../../footing';
import { ahead, claim } from '../../nearest';
import { People, type Company, type Guest, type Path } from '../../people';
import type { InsideOf } from './index';

const EYE = 0.68;

/**
 * What every one of these rooms needs and none should have to write twice: a deck, people in it, things to press E at, a memory, and a clock.
 * A room is a function that puts down its walls, its furniture, its people and its business, in that order.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Pose = (t: number, A: Float32Array, o: number, seed: number) => void;
/** Hands and knees: right hand x y z and how firmly, left hand the same, crouch (1 to 2 down to the floor, 3 on a chair), lean, twist, limp. They face -z. */
export const POSE = {
  sit: ((_t, A, o) => { A.set([0.16, 0.72, -0.3, 0.8, -0.16, 0.72, -0.3, 0.8, 3, 0.05, 0, 0], o); }) as Pose,
  kneel: ((t, A, o, s) => { const b = 0.18 + 0.1 * Math.sin(t * 0.23 + s); A.set([0.06, 0.72, -0.24, 1, -0.06, 0.72, -0.24, 1, 1.15, b, 0, 0], o); }) as Pose,
  desk: ((t, A, o, s) => { const q = t + (s % 97), tap = (n: number) => Math.max(0, Math.sin(q * 7 + n) * Math.sin(q * 1.3 + n * 2)) * 0.03; A.set([0.19, 0.86 + tap(0), -0.46, 1, -0.19, 0.86 + tap(2), -0.46, 1, 3, 0.12, 0.12 * Math.sin(q * 0.23), 0], o); }) as Pose,
  read: ((t, A, o, s) => { const q = Math.sin(t * 0.21 + s); A.set([0.12, 0.9, -0.36, 1, -0.12, 0.9, -0.36, 1, 3, 0.2, 0.06 * q, 0], o); }) as Pose,
  work: ((t, A, o, s) => { const q = t * 1.7 + (s % 31); A.set([0.22 + 0.12 * Math.sin(q), 1.02 + 0.05 * Math.sin(q * 2), -0.46, 1, -0.2 + 0.08 * Math.sin(q * 0.7), 1.0, -0.42, 1, 0.1, 0.24, 0.1 * Math.sin(q), 0], o); }) as Pose,
  tend: ((t, A, o, s) => { const q = t * 1.1 + (s % 31); A.set([0.2, 0.55 + 0.12 * Math.sin(q * 1.3), -0.5, 1, -0.16, 0.5 + 0.08 * Math.sin(q), -0.46, 1, 0.75, 0.55, 0.1 * Math.sin(q * 0.5), 0], o); }) as Pose,
  soak: ((t, A, o, s) => { const q = Math.sin(t * 0.3 + s); A.set([0.62, 0.95, -0.02 + 0.03 * q, 0.9, -0.62, 0.95, -0.02, 0.9, 3, -0.18, 0, 0], o); }) as Pose,
  play: ((t, A, o, s) => { const q = t * 5.2 + s; A.set([0.1 + 0.03 * Math.sin(q), 0.98 + 0.05 * Math.sin(q), -0.27, 1, -0.4 - 0.05 * Math.sin(t * 0.9), 1.2, -0.24, 1, 0, 0.06 + 0.04 * Math.sin(t * 2.6), 0.08 * Math.sin(t * 1.3), 0], o); }) as Pose,
  drum: ((t, A, o, s) => { const q = t * 7.8 + (s % 5), h = (n: number) => 0.86 + 0.2 * Math.max(0, Math.sin(q + n)); A.set([0.24, h(0), -0.42, 1, -0.24, h(Math.PI), -0.42, 1, 3, 0.12, 0.08 * Math.sin(q * 0.5), 0], o); }) as Pose,
  dance: ((t, A, o, s) => { const q = t * 3.9 + (s % 7) * 0.2; A.set([0.5 + 0.25 * Math.sin(q), 1.45 + 0.4 * Math.sin(q * 0.5), -0.15, 0.9, -0.5 + 0.25 * Math.sin(q), 1.45 - 0.4 * Math.sin(q * 0.5), -0.15, 0.9, 0.16 + 0.14 * Math.sin(q * 2), 0.06, 0.35 * Math.sin(q), 0], o); }) as Pose,
  sing: ((t, A, o, s) => { const q = Math.sin(t * 0.8 + s); A.set([0.4 + 0.12 * q, 1.15 + 0.12 * q, -0.4, 0.8, -0.4 - 0.12 * q, 1.15 + 0.12 * q, -0.4, 0.8, 0, -0.06, 0.08 * q, 0], o); }) as Pose,
  teach: ((t, A, o, s) => { const q = Math.max(0, Math.sin(t * 0.5 + s)); A.set([0.35, 1.05 + 0.6 * q, -0.4, 0.9, -0.2, 0.98, -0.3, 0.7, 0, 0.03, 0.18 * Math.sin(t * 0.31), 0], o); }) as Pose,
  pray: ((t, A, o) => { A.set([0.04, 1.22, -0.26, 1, -0.04, 1.22, -0.26, 1, 0, 0.16 + 0.04 * Math.sin(t * 0.4), 0, 0], o); }) as Pose,
  hold: ((_t, A, o) => { A.set([0.14, 1.0, -0.36, 1, -0.14, 1.0, -0.36, 1, 0, 0.02, 0, 0], o); }) as Pose,
  listen: ((t, A, o, s) => { const q = Math.sin(t * 0.37 + s); A.set([0.13, 1.6, -0.02, 0.9, -0.2, 0.86, -0.44, 1, 3, 0.1, 0.14 * q, 0], o); }) as Pose,
};
export interface Stand {
  id: string; /** Drawn from the peoples if there is none. */ name?: string; note?: string; kin?: PeopleId | number; at: readonly [number, number, number]; /** Towards this, on the floor plan. */ to: readonly [number, number];
  pose?: Pose; cloth?: readonly number[]; trim?: readonly number[]; reach?: number; meet?(): void; /** What they say if that is all they do. */ says?: readonly string[];
}
interface Spot { key: string; pos: THREE.Vector3; reach: number; label: string | (() => string); hold?: number; off?: () => string | null; when?: () => boolean; /** Nobody gets a word in while this is going on. */ first?: () => boolean; do(): void }
export interface Folks { /** At most, walking about. */ max: number; /** Bodies that turn up, commonest first; a number is one of the ordinary casts. */ kin: readonly (PeopleId | number)[]; /** What they have to say, about here. */ lines: readonly string[]; /** Colours most of them have on. */ cloth: readonly (readonly number[])[]; /** What they do for a living. */ trades: readonly string[]; /** How likely they are to stand still. */ idle?: number }

export class Host implements Room {
  deck!: HallDeck;
  readonly rng: Rng; readonly T: Taste; readonly site: Site; /** 0 at night to 1 by day, as it was when the door opened. */ readonly day: number;
  readonly guests: Guest[] = []; private paths: Path[] = []; private spots: Spot[] = []; private marks: (Sight & { far: number })[] = []; private frames: ((dt: number, c: Ctx, t: number) => void)[] = []; private last: (() => void)[] = [];
  folks: Folks = { max: 0, kin: [0], lines: [''], cloth: [[0.2, 0.2, 0.2]], trades: ['visitor'] }; private crowd: People | null = null; private moved = false; private feet = V();
  constructor(readonly c: Ctx, readonly of: InsideOf) {
    this.rng = new Rng(hash32(of.seed, 0x1a5)); this.T = taste(of.style); this.site = { id: `inside${of.scheme.key}${of.what}`, seed: of.seed, name: of.name, tier: 1, kind: 'outpost' } as unknown as Site;
    const b = c.world.nearest; this.day = b ? daylight(c.near.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir)) : 1;
  }
  get t() { return this.c.time; }
  // ---- Things to do
  /** Something E does at a place. */
  spot(key: string, at: readonly [number, number, number], label: string | (() => string), run: () => void, o: Partial<Pick<Spot, 'reach' | 'hold' | 'off' | 'when' | 'first'>> = {}) { this.spots.push({ key, pos: V(...at), reach: o.reach ?? 2, label, do: run, hold: o.hold, off: o.off, when: o.when, first: o.first }); }
  /** E goes to people before it goes to things, so whoever stands further off than the thing at one's hand, or off to the side of the thing one is looking at, is out of earshot. */
  private hush() {
    const w = this.c.walker, far = (p: THREE.Vector3) => { const d = p.distanceTo(this.feet); return w ? claim(d, ahead(w, p)) : d; };
    let near = Infinity; for (const s of this.spots) if (s.pos.distanceTo(this.feet) < s.reach && (!s.when || s.when())) near = Math.min(near, s.first?.() ? 0 : far(s.pos));
    this.guests.forEach((g, i) => { const ear = (this.ears[i] ??= g.reach ?? 2.6); g.reach = near < Infinity && far(g.post!.pos) >= near ? 0 : ear; });
  }
  private ears: number[] = [];
  /** A name in the air, for those who have just come in. */
  mark(key: string, at: readonly [number, number, number], label: string, sub?: string, far = 34) { this.marks.push({ key, pos: V(...at), label, sub, far }); }
  acts(feet: THREE.Vector3): Act[] { this.feet.copy(feet); return this.spots.filter((s) => Math.abs(s.pos.y - feet.y) < 1.6 && s.pos.distanceToSquared(feet) < 40 && (!s.when || s.when())).map((s) => ({ key: s.key, pos: s.pos, reach: s.reach, label: typeof s.label === 'string' ? s.label : s.label(), hold: s.hold, off: s.off?.() ?? null, do: s.do })); }
  sights(feet: THREE.Vector3): Sight[] { return this.marks.filter((m) => { const d = m.pos.distanceTo(feet); return d > 3.5 && d < m.far; }); }
  each(fn: (dt: number, c: Ctx, t: number) => void) { this.frames.push(fn); }
  after(fn: () => void) { this.last.push(fn); }
  has(what: string) { return this.c.has(this.site, what); }
  done(what: string) { this.c.done(this.site, what); }
  /** A question with answers, as from a person or a machine. */
  ask(name: string, title: string, line: string, options: TalkOption[], css = '#ffd48a') { this.c.talk.open({ name, title, line, css, options: options.length ? options : [{ label: 'Go on', pick: () => this.c.talk.close() }] }); }
  bye(label = 'Leave it'): TalkOption { return { label, pick: () => this.c.talk.close() }; }
  pay(n: number): boolean { if (this.c.deals.p.credits < n) { this.c.audio.deny(); this.c.say('Not enough credits', `This costs ${n} cr and you have ${this.c.deals.p.credits} cr`, true); return false; } this.c.deals.earn(-n); this.c.audio.coin(); return true; }
  short(n: number) { return this.c.deals.p.credits < n ? `You need ${n} cr` : undefined; }
  boost(id: BoostId) { const p = this.c.deals.p; kinSave(p).boosts[id] = p.clock + BOOSTS[id].secs; }
  /** Seconds of play until something may be done here again, or 0. */
  wait(key: string, every: number): number { const p = this.c.deals.p, t = kinSave(p).last[`${this.site.id}${key}`]; return t === undefined ? 0 : Math.max(0, t + every - p.clock); }
  stamp(key: string) { const p = this.c.deals.p; kinSave(p).last[`${this.site.id}${key}`] = p.clock; }
  static span(s: number) { return s > 5400 ? `${Math.round(s / 3600)} hours` : s > 90 ? `${Math.ceil(s / 60)} minutes` : `${Math.ceil(s)} seconds`; }

  // ---- People
  person(o: Stand): Guest {
    const seed = hash32(this.of.seed, o.id.length * 131 + [...o.id].reduce((n, q) => (n * 31 + q.charCodeAt(0)) | 0, 7)) >>> 0, r = new Rng(seed), kin = o.kin ?? r.pick(this.folks.kin), P = typeof kin === 'string' ? PEOPLES[kin] : null, name = o.name ?? (P ? kinTalk(P.id, seed, 0).name : properName(r));
    const pos = V(...o.at), face = V(o.to[0] - pos.x, 0, o.to[1] - pos.z).normalize(); let said = 0;
    const g: Guest = { id: `in2${o.id}`, name, note: o.note ?? '', reach: o.reach ?? 2.6, look: { cast: P ? kinCast(P.id) : (kin as number), scale: 1, cloth: o.cloth ?? (P ? r.pick(P.cloth) : r.pick(this.folks.cloth)), trim: o.trim ?? (P ? r.pick(P.cloth) : [0.3, 0.3, 0.3]), seed }, post: { pos, face, front: pos.clone().addScaledVector(face, 1) },
      meet: o.meet ?? (() => { const L = o.says ?? this.folks.lines; this.c.audio.blip(); this.c.read(name, L[(seed + said++) % L.length]!); }) };
    if (o.pose) { const p = o.pose; g.pose = (A, i) => p(this.c.time, A, i, seed % 1000); }
    this.guests.push(g); return g;
  }
  /** Somewhere for people to walk up and down. */
  walk(x0: number, z0: number, x1: number, z1: number, y = 0) { const d = V(x1 - x0, 0, z1 - z0), l = d.length(); this.paths.push({ pos: V(x0, y, z0), dir: d.normalize(), length: l }); }
  throng(on: Footing): People {
    // The room is still going up when this is asked, so what there is to say about them is looked up when it is said.
    const host = this, company: Company = {
      pick: (_p, rng) => rng.int(1, 1 << 28), posted: () => host.folks.idle ?? 0.35,
      look: (id) => { const F = host.folks, kin = F.kin, r = new Rng(id), k = r.chance(0.5) ? kin[0]! : r.pick(kin), P = typeof k === 'string' ? PEOPLES[k] : null; return { seed: hash32(id, 1) >>> 0, scale: 1, cast: P ? kinCast(P.id) : (k as number), uniform: P ? r.pick(P.cloth) : r.pick(F.cloth), trim: P ? r.pick(P.cloth) : r.pick(F.cloth) }; },
      talk: (id) => { const F = host.folks, kin = F.kin, r = new Rng(id), k = r.chance(0.5) ? kin[0]! : r.pick(kin), P = typeof k === 'string' ? PEOPLES[k] : null; if (P && r.chance(0.35)) return kinTalk(P.id, id, 0); return { name: `${properName(new Rng(hash32(id, 5)))}, ${P ? P.name : r.pick(F.trades)}`, line: F.lines[Math.floor(r.next() * F.lines.length + this.c.time * 0.05) % F.lines.length]! }; },
    };
    this.moved = false; return (this.crowd = new People(this.c.world, on, -1, () => [...this.paths], 16, this.of.seed, company, null, undefined, [], []));
  }
  /** Whether somebody of ours is still in a state to do their work. */
  well(id: string) { return !this.crowd?.felt(`in2${id}`); }
  /** Whether something has happened that a show does not go on after. */
  get upset() { return !!this.crowd && this.guests.some((g) => this.crowd!.felt(g.id)); }

  /** The eye settles on what is lit in here. Left to itself it would go by the hour outside, and a room at midnight would be three times as bright as at noon. */
  update(dt: number, c: Ctx) { c.world.eye = EYE; if (c.feet) this.feet.copy(c.feet); if (!this.deck.ready) return; if (!this.moved && this.crowd) { this.moved = true; this.crowd.host(this, this.guests.slice(0, 38)); this.crowd.refresh(this.paths.length ? this.folks.max : 0); } this.hush(); for (const f of this.frames) f(dt, c, c.time); }
  dispose() { this.c.world.eye = null; for (const f of this.last) f(); this.crowd = null; this.deck.dispose(); }
}
/** Puts one up. `make` stops for breath whenever it likes, and must have put down its areas and its door before the first time. */
export function raise(c: Ctx, of: InsideOf, make: (d: HallDeck, h: Host) => Generator<void, void>): Host {
  const h = new Host(c, of); h.deck = new HallDeck(c.world, { id: h.site.id, name: of.name, seed: of.seed }, h.day, (d) => { h.deck = d; return make(d, h); }); return h;
}
export const anyKin = (r: Rng, not: readonly PeopleId[] = []) => r.pick(PEOPLE_IDS.filter((p) => !not.includes(p)));
