import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import type { HallDeck } from '../../../render/inside-two-deck';
import { Works } from '../../../render/capital/strip-fx';
import { metropole } from '../../../universe/capital';
import { comps, eyeFor, freshBook, leaf, mendBook, owed, type Book } from '../../../universe/capital/strip/book';
import { hash32 } from '../../../core/rng';
import type { Site } from '../../../universe/sites';
import { raise } from '../../towns/inside/two-host';
import type { Live } from '../../steads/layers/nightlife/club';
import type { AndroidPose } from '../../../render/android';
import type { Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { properName } from '../../../universe/names';
import type { Act, Sight } from '../../field';
import type { Footing } from '../../footing';
import { lookQuat } from '../../flight';
import type { Mount, Reins } from '../../ride';
import { V, type Soul } from '../../places/open';
import { PlotPlace, type Ctx, type PlotStead } from '../kit';

/** What all five houses go by: one book in which they write the player down, one way in, and one clock for what moves outside. */
const mended = new WeakSet<object>();
export function bookOf(c: Ctx): Book { const b = c.bag<Book>('prime-strip', freshBook); if (!mended.has(b)) { mendBook(b); mended.add(b); } return leaf(b, c.deals.p.clock); }
export const owes = (c: Ctx) => owed(bookOf(c), c.deals.p.clock);
/** Something said once to this player and not again. */
export function once(c: Ctx, k: string) { const b = bookOf(c); if (b.seen.includes(k)) return false; b.seen.push(k); if (b.seen.length > 60) b.seen.shift(); c.keep(); return true; }
export const seen = (c: Ctx, k: string) => bookOf(c).seen.includes(k);
/** Won and lost against a house: what the house thinks of it follows from that. */
export function tally(c: Ctx, staked: number, back: number) { const b = bookOf(c); b.staked += staked; b.net += back - staked; b.best = Math.max(b.best, b.net); c.keep(); return b; }
export { comps, eyeFor };

export type RoomMake = (d: HallDeck, h: Live, c: Ctx) => Generator<void, void>;
/** Where on the planet a room is under, kept by whoever opened the door, so that one room can lead into another. */
export interface Under { dir: THREE.Vector3; h: number }
let last: Under | null = null, going = false;
/** What the room one is going into should know about how one came. */
export const arrive = { how: '' };
const ROOMS = import.meta.glob<{ default: RoomMake }>('./rooms/*.ts');
/** Into a room by name. From another room: out of that one first, which nobody sees. */
export function visit(c: Ctx, key: string, name: string, how = '', under: Under | null = last) {
  if (going || !under) return; going = true; last = under;
  void ROOMS[`./rooms/${key}.ts`]!().then((m) => {
    if (!c.walker) return; if (c.room) c.leave(); c.talk.close(); arrive.how = how; const seed = hash32(0x57a1, key.length * 977 + key.charCodeAt(0)) >>> 0;
    const room = raise(c, { what: 'great', purpose: 'pleasure', name, town: 'The Level Strip', style: 'clean', seed, scheme: { key: `strip${key}` } as never, block: null as never }, (d, r) => { r.each(() => { if (c.armed.drawn && c.walker) c.armed.draw(false, c.walker); }); return m.default(d, r as Live, c); });
    c.enter(room, { id: `strip${key}`, kind: 'outpost', seed, name, hint: '', radius: 20, dir: under.dir, h: under.h - 90, turn: 0, tier: 1 } as unknown as Site);
  }).catch((e) => { console.error(e); c.say('The door is stuck', 'This part of the game could not be fetched. Check the connection and try again', true); }).finally(() => { going = false; });
}
export const prefetch = (key: string) => void ROOMS[`./rooms/${key}.ts`]?.().catch(() => { /* asked again at the door */ });

type P2 = readonly [number, number];
/** Something one can do at a spot, or somebody one can talk to. */
export interface Thing { key: string; x: number; y?: number; z: number; reach?: number; label: string | (() => string); when?(): boolean; off?(): string | null; hold?: number; fn(): void; soul?: Soul }
/** One of the five, in the open. */
export abstract class StripPlace extends PlotPlace {
  readonly w: Works; /** Ground of its block over the patch's own nought. */ readonly lift: number; /** 0 by day to 1 after dark. */ night = 1; private sun = new THREE.Vector3(); protected things: Thing[] = []; protected override most = 22; protected name0: string;
  constructor(s: PlotStead, body: PlanetBody, c: Ctx) {
    super(s, body, c); this.name0 = s.plot.def.name; this.w = new Works(body, c.city as never, c.world.tex.detail); this.bin.push(this.w);
    const L = c.city?.layout, M = L ? metropole(L) : null, B = M ? L!.fetch(M.face, s.plot.cx, s.plot.cy) : null; this.lift = B ? B.ground - s.h : 0;
  }
  /** One coat for everything that moves. */ protected get coat2(): THREE.Material { return (this.coat_ ??= this.many()); } private coat_: THREE.Material | null = null;
  protected bump(x: number, z: number, hx: number, hz: number, r: number, b: number, t: number) { this.S.box({ x, z, hx, hz, r, y0: b, y1: t }); }
  get b() { return bookOf(this.c); }
  /** Patch height of something `y` over the block's ground. */ Y(y = 0) { return this.lift + y; }
  protected under(): Under { return { dir: this.stead.dir.clone(), h: this.stead.h }; }
  /** Everything that moves hears what time it is, how dark it is, and whether anybody is near enough to care. */
  tick(dt: number) { const u = this.sun.copy(this.stead.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir); this.night = Math.max(0, Math.min(1, 0.5 - u * 4)); this.w.u.uTime.value = this.c.time % 3600; this.w.u.uNight.value = this.night; if (this.far < 420) this.live(dt); }
  abstract live(dt: number): void;
  acts(feet: THREE.Vector3): Act[] {
    if (this.far > 130) return []; const o: Act[] = []; void feet;
    for (const t of this.things) { const x = t.soul?.pos.x ?? t.x, z = t.soul?.pos.z ?? t.z; if (Math.abs(x - this.me.x) + Math.abs(z - this.me.z) > 9 || (t.when && !t.when()) || (t.soul && (t.soul.hp <= 0 || t.soul.gone))) continue; o.push(this.act(t.key, x, t.soul ? t.soul.pos.y + 1 : this.Y(t.y ?? 1), z, t.reach ?? 2.4, typeof t.label === 'string' ? t.label : t.label(), t.fn, { hold: t.hold, off: t.off?.() ?? null })); } return o;
  }
  /** Where the doors are, for those who have just got here. */
  protected signs: { x: number; y: number; z: number; label: string; sub?: string }[] = [];
  sights(feet: THREE.Vector3): Sight[] { void feet; if (this.far > 190) return []; return this.signs.flatMap((s) => (Math.hypot(s.x - this.me.x, s.z - this.me.z) > 7 ? [{ key: `${this.site.id}/${s.label}`, pos: this.seat.global(s.x, this.Y(s.y), s.z, V()), label: s.label, sub: s.sub }] : [])); }
  /** Somebody with a name, and what they say when spoken to. */
  protected who(key: string, x: number, z: number, to: P2, name: string, fn: () => void, o: Partial<Soul> = {}): Soul {
    const s = this.add({ pos: V(x, this.Y(0), z), face: V(to[0] - x, 0, to[1] - z).normalize(), seed: hash32(0x51e, key.length * 31 + key.charCodeAt(0)) >>> 0, ...o }); this.things.push({ key, x, z, soul: s, label: `Talk to ${name}`, fn }); return s;
  }
  private said = 0;
  /** People out for the evening: they go from one spot to another and look at things. `lines` are what they say when asked. */
  protected out(list: readonly P2[], n: number, lines: readonly string[], cloth: readonly Rgb[] = NIGHT) {
    const r = new Rng(hash32(this.stead.seed, n * 7 + list.length)); for (let i = 0; i < n; i++) {
      const p = list[i % list.length]!, s = this.add({ pos: V(p[0] + r.range(-2, 2), this.Y(0), p[1] + r.range(-2, 2)), face: V(r.range(-1, 1), 0, r.range(-1, 1)).normalize(), seed: r.int(1, 1 << 28), cast: r.pick([0, 0, 4, 2, 6]), cloth: r.pick(cloth), trim: r.pick(cloth), pace: r.range(1, 1.5), curious: false });
      let wait = r.range(1, 9); const go = () => { const q = list[r.int(0, list.length - 1)]!; s.goal = V(q[0] + r.range(-2.5, 2.5), s.pos.y, q[1] + r.range(-2.5, 2.5)); }; s.there = () => { wait = r.range(3, 14); }; this.idlers.push((dt) => { if (!s.goal && (wait -= dt) < 0) { wait = 1e9; go(); } });
      if (i % 2 === 0) this.things.push({ key: `out${i}`, x: 0, z: 0, soul: s, reach: 1.9, label: 'Say good evening', fn: () => { this.c.audio.blip(); this.c.shout(properName(new Rng(s.seed)), lines[(s.seed + this.said++) % lines.length]!); } });
    }
  }
  protected idlers: ((dt: number) => void)[] = [];
  protected stroll(dt: number) { if (this.far < 200) for (const f of this.idlers) f(dt); }
}
/** Dressed for it. */
export const NIGHT: readonly Rgb[] = [[0.03, 0.03, 0.05], [0.3, 0.02, 0.06], [0.02, 0.1, 0.16], [0.34, 0.22, 0.05], [0.16, 0.03, 0.2], [0.4, 0.36, 0.3], [0.05, 0.16, 0.12]];
/** Arms in the air. */ export const glee: NonNullable<Soul['act']> = (A, o, t) => { const k = 0.12 * Math.sin(t * 8); A[o] = 0.4; A[o + 1] = 1.95 + k; A[o + 2] = -0.1; A[o + 3] = 1; A[o + 4] = -0.4; A[o + 5] = 1.95 - k; A[o + 6] = -0.1; A[o + 7] = 1; A[o + 8] = 0.12 * Math.abs(Math.sin(t * 4)); };
/** Head in hands, on whatever there is to sit on. */ export const woe: NonNullable<Soul['act']> = (A, o, t) => { A[o] = 0.1; A[o + 1] = 1.05; A[o + 2] = -0.34; A[o + 3] = 1; A[o + 4] = -0.1; A[o + 5] = 1.05; A[o + 6] = -0.34; A[o + 7] = 1; A[o + 8] = 3; A[o + 9] = 0.55 + 0.04 * Math.sin(t * 0.7); };

/** Anything that carries the player along a way of its own. `step` moves it and says when it is over; `put` says where it is, patch metres. */
export interface Trip { id: string; name: string; eye: number; /** Where the feet go after. */ off(): P2; step(dt: number, c: Ctx): boolean; put(at: THREE.Vector3, fwd: THREE.Vector3): void; speed(): number; held?: string; keys?: [string, string][]; fov?: number; gone?(): void; /** Looks from this far behind. */ back?: number }
export class Ride implements Mount {
  readonly carried = true; readonly id: string; readonly name: string; readonly pos = V(); readonly parting = 'Get off'; private at = V(); private fwd = V(0, 0, 1); private look = { yaw: 0, pitch: -0.05 }; over = false; private f = V(); private u = V(); private r = V();
  constructor(private p: StripPlace, private t: Trip) { this.id = t.id; this.name = t.name; this.set(); }
  private set() { this.t.put(this.at, this.fwd); this.p.seat.global(this.at.x, this.at.y, this.at.z, this.pos); }
  get speed() { return this.t.speed(); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) { this.look.yaw -= k.yaw; this.look.pitch = Math.max(-1.2, Math.min(1.1, this.look.pitch - k.pitch)); if (this.over) return; const end = this.t.step(dt, c); this.set(); if (end) { this.over = true; c.dismount(); } }
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, on: Footing) {
    const u = this.u.copy(this.pos).normalize(), f = this.p.seat.dirGlobal(this.fwd, this.f).normalize().applyAxisAngle(u, this.look.yaw), r = this.r.crossVectors(f, u).normalize(); f.applyAxisAngle(r, this.look.pitch);
    pos.copy(this.pos).addScaledVector(u, this.t.eye); if (this.t.back) pos.addScaledVector(f, -this.t.back); pos.applyQuaternion(on.quat).add(on.pos); lookQuat(f.applyQuaternion(on.quat), u.applyQuaternion(on.quat), quat);
  }
  fov() { return this.t.fov ?? 70; }
  seat(pos: THREE.Vector3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { const u = this.u.copy(this.pos).normalize(); lookQuat(this.p.seat.dirGlobal(this.fwd, this.f), u, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.sit = 1; return false; }
  off(on: Footing) { const q = this.t.off(), p = this.p.seat.global(q[0], this.p.Y(0.1), q[1], V()); on.setHeight(p, Math.max(on.floor(p), this.p.stead.h + this.p.Y(0)) + 0.05); return p; }
  stuck() { return !this.over && this.t.held ? this.t.held : null; }
  taken(by: boolean) { if (!by) { this.over = true; this.t.gone?.(); } }
  prompts(): [string, string][] { return this.t.keys ?? []; }
  gauges() { return null; }
}
