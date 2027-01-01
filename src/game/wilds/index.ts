import * as THREE from 'three';
import type { Body, Shot } from '../../render/ordnance';
import type { World } from '../../render/world';
import type { StarRef } from '../../universe/types';
import { WILD, WILD_BY, isWild, wildAt, wildKey, wildStars, nearestWild, type WildDef, type WildId, type WildSave, type WildSpot } from '../../universe/wilds';
import { isMoon, moonSpots } from '../capital/moons/spots';
import type { Foe } from '../combat';
import type { FlightInput, Flight, Mark } from '../flight';
import type { Realm, StrangeCtx } from '../strange/kit';
import { Rack } from './rack';
import { Almanac } from './word';
import type { WildCtx, Wonder, WonderMaker } from './kit';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
const FOLDERS = import.meta.glob<{ default: WonderMaker }>('./*/index.ts');
/** Each is fetched the first time somebody comes near one. Those nobody has made yet are not on the charts. */
export const MADE = (id: WildId) => !!FOLDERS[`./${id}/index.ts`];

/** What the game lends every one of them: everything in a `WildCtx` that does not depend on which it is. */
export type WildBase = Omit<WildCtx, 'def' | 'spot' | 'at' | 'far' | 'within' | 'has' | 'done' | 'undo' | 'hasHere' | 'doneHere' | 'knows' | 'best' | 'setBest' | 'note' | 'setNote' | 'finish' | 'into'>;
export interface WildHooks {
  home(): StarRef; save(): WildSave; stored(): void;
  /** Its gear is theirs now. */ won(d: WildDef, first: boolean): void;
  /** Been there for the first time. */ found(d: WildDef, name: string): void;
  /** Into somewhere to walk about. */ lend(name: string, make: (c: StrangeCtx) => Realm, has: (w: string) => boolean, done: (w: string) => void): void;
}
interface Live { spot: WildSpot; mark: Mark; at: V3; thing: Wonder | null; c: WildCtx; slips: number; gone: boolean; /** What was in the scenes before it, until it is ready. */ had?: Set<THREE.Object3D> }

/** Everything wild in this system, and the gear it has left the player with. */
export class Wilds {
  spots: { spot: WildSpot; mark: Mark }[] = [];
  /** Those near enough to have been made, nearest first. */ live: Live[] = [];
  readonly rack: Rack;
  /** Where the nearest of each is, for the lists and for whoever passes it on. */ readonly book: Almanac;
  constructor(private world: World, readonly base: WildBase, private on: WildHooks) {
    this.rack = new Rack(base, this); this.book = new Almanac({ star: () => world.sys.star, home: () => on.home(), save: () => on.save(), spots: () => this.spots.filter((s) => !isMoon(s.mark.key)).map((s) => s.spot), there: (id) => MADE(id) && this.open(id) });
  }

  /** Call after a system has loaded. */
  settle(star: StarRef) {
    this.clear(); this.book.settle(); this.keep();
    this.spots = wildAt(star, this.on.home()).filter((s) => MADE(s.def.id) && this.open(s.def.id)).map((spot) => {
      const body = this.world.planets.find((b) => b.def.id === spot.planet) ?? this.world.planets[0]!;
      return { spot, mark: { key: wildKey(spot.def.id, spot.planet), name: spot.name, kind: 'Wild space', pos: new THREE.Vector3(...spot.pos), radius: 0, body, spot: spot.stand } };
    });
    // Not wild, but flown round and gone into the same way: the three moons of iron over Venar Prime.
    this.spots.push(...moonSpots(this.world));
  }
  /** The last of them does not show itself until the player has some friends. */
  open(id: WildId) { return id !== 'eater' || this.over() >= 6 || this.has('eater', 'called'); }
  over() { return WILD.filter((d) => d.id !== 'eater' && this.has(d.id, 'over')).length; }
  get marks(): Mark[] { return this.spots.map((s) => s.mark); }
  /** Those worth pointing at: not the middle of a world the player is already inside of. */
  get shown(): Mark[] { const l = this.in; return l?.thing?.floor ? this.marks.filter((m) => m !== l.mark) : this.marks; }
  has(id: WildId, what: string) { return !!this.on.save()[id]?.includes(what); }
  done(id: WildId, what: string) { const s = this.on.save(); if (this.has(id, what)) return; (s[id] ??= []).push(what); this.on.stored(); }
  undo(id: WildId, what: string) { const l = this.on.save()[id], i = l?.indexOf(what) ?? -1; if (i >= 0) { l!.splice(i, 1); this.on.stored(); } }
  /** Dealt with: the gear is theirs. */
  finish(id: WildId) { if (this.has(id, 'over')) return; const first = !WILD.some((d) => this.has(d.id, 'gear')); this.done(id, 'over'); this.done(id, 'gear'); this.keep(); this.on.won(WILD_BY[id], first); }
  /** What the last of them has left in the night sky, of every system there is. */ private kept: { dispose(): void } | null = null;
  private keep() { if (!this.has('eater', 'over') || this.kept) return; const n = +(this.note('eater', 'n') ?? this.over()), way = this.note('eater', 'way') ?? 'self', own = { dispose() {} }; this.kept = own; import('../../render/wilds/eater-sky').then((m) => { if (this.kept === own) this.kept = new m.Kept(this.world, n, way); }).catch((e) => console.error(e)); }
  best(id: WildId, what: string) { const w = this.on.save()[id]?.find((q) => q.startsWith(`${what}=`)); return w ? +w.slice(what.length + 1) : null; }
  setBest(id: WildId, what: string, n: number) { const s = this.on.save(); s[id] = [...(s[id] ?? []).filter((q) => !q.startsWith(`${what}=`)), `${what}=${+n.toFixed(3)}`]; this.on.stored(); }
  note(id: WildId, what: string) { return this.on.save()[id]?.find((q) => q.startsWith(`${what}=`))?.slice(what.length + 1) ?? null; }
  setNote(id: WildId, what: string, n: string) { const s = this.on.save(); s[id] = [...(s[id] ?? []).filter((q) => !q.startsWith(`${what}=`)), `${what}=${n}`]; this.on.stored(); }
  /** The nearest there is of one of them, as a star to go to and a key to give `travel`. */
  where(id: WildId, here = this.world.sys.star): { star: StarRef; key: string } | null {
    const own = this.spots.find((s) => s.spot.def.id === id); if (own) return { star: here, key: own.mark.key }; const known = this.book.known(id); if (known) return known;
    const star = nearestWild(id, here, this.on.home()); if (!star) return null;
    const s = wildAt(star, this.on.home()).find((q) => q.def.id === id); return s ? { star, key: wildKey(id, s.planet) } : null;
  }

  private ctx(spot: WildSpot, at: V3): WildCtx {
    const me = this, id = spot.def.id, own = `${spot.seed.toString(36)}:`;
    const c = Object.create(this.base, Object.getOwnPropertyDescriptors({
      def: spot.def, spot, at, get far() { return me.base.here.distanceTo(at); }, get within() { return me.base.here.distanceTo(at) < (spot.size ?? spot.def.size) || !!me.live.find((l) => l.at === at)?.thing?.shut; },
      has: (w: string) => me.has(id, w), done: (w: string) => me.done(id, w), undo: (w: string) => me.undo(id, w), hasHere: (w: string) => me.has(id, own + w), doneHere: (w: string) => me.done(id, own + w),
      knows: (o: WildId, w: string) => me.has(o, w), best: (w: string) => me.best(id, w), setBest: (w: string, n: number) => me.setBest(id, w, n), note: (w: string) => me.note(id, w), setNote: (w: string, n: string) => me.setNote(id, w, n), finish: () => me.finish(id),
      into: (make: (s: StrangeCtx) => Realm) => me.on.lend(spot.name, make, (w) => me.has(id, w), (w) => me.done(id, w)),
    })) as WildCtx;
    return c;
  }
  /** Every frame, wherever the player is, unless they are between the stars. `inside`: walking about somewhere of its own. */
  update(dt: number, inside: boolean) {
    this.book.work();
    const here = this.base.here;
    for (const s of this.spots) {
      const d = s.mark.pos.distanceTo(here), l = this.live.find((q) => q.mark === s.mark);
      if (l && d > s.spot.reach * 1.35 && !inside && !l.thing?.shut) this.drop(l);
      else if (!l && d < s.spot.reach) {
        const n: Live = { spot: s.spot, mark: s.mark, at: s.mark.pos, thing: null, c: this.ctx(s.spot, s.mark.pos), slips: 0, gone: false }; this.live.push(n);
        (isMoon(s.mark.key) ? import('../capital/moons') : FOLDERS[`./${s.spot.def.id}/index.ts`]!()).then((m) => { if (!n.gone) { n.had = new Set([...this.world.scene.children, ...this.world.fx.children]); n.thing = m.default(n.c); } }).catch((e) => console.error(e));
      }
    }
    for (const l of [...this.live]) {
      if (!l.thing) continue;
      if (!inside && l.c.within && !this.has(l.spot.def.id, 'been')) { this.done(l.spot.def.id, 'been'); this.on.found(l.spot.def, l.spot.name); }
      if (l.had && l.thing.ready) { const w = this.world; for (const s of [w.scene, w.fx]) for (const o of s.children) if (!l.had.has(o)) w.pipe.warm.backstage(o, s); l.had = undefined; }
      // One that has broken must not take the game with it.
      try { if (inside) l.thing.away?.(dt, l.c); else l.thing.update(dt, l.c); l.slips = 0; } catch (e) { if (!l.slips++) console.error(e); if (l.slips > 20) { this.drop(l); this.spots = this.spots.filter((s) => s.mark !== l.mark); } }
    }
    if (this.live.length > 1) this.live.sort((a, b) => a.at.distanceToSquared(here) - b.at.distanceToSquared(here));
    this.rack.update(dt, inside);
  }
  private due: { mark: Mark; left: number } | null = null;
  /** The ship has just been put beside one of them (or beside something else, which is nothing to do with us). */
  expect(m: Mark) { this.due = this.spots.some((s) => s.mark === m) ? { mark: m, left: 7 } : null; }
  /** True while that is still being made, and there is nothing to look at yet. Then the ship is put where it is best seen from. */
  arriving(dt: number): boolean {
    const D = this.due; if (!D) return false; const t = this.live.find((l) => l.mark === D.mark)?.thing; if (!t?.ready) { if ((D.left -= dt) > 0) return true; this.due = null; return false; }
    this.due = null; const v = t.debut?.(); if (v) this.base.put(v.pos, v.look, v.speed ?? 0, true, v.up); return !!v;
  }
  private drop(l: Live) { l.gone = true; this.live = this.live.filter((q) => q !== l); try { l.thing?.dispose(); } catch (e) { console.error(e); } }
  clear() { this.due = null; this.rack.stop(); for (const l of [...this.live]) this.drop(l); this.spots = []; }
  private *things() { for (const l of this.live) if (l.thing?.ready) yield l.thing; }
  /** The one the player is in the middle of. */
  get in(): Live | null { return this.live.find((l) => l.thing?.ready && l.c.within) ?? null; }

  gap(p: V3) { let g = Infinity; for (const t of this.things()) if (t.gap) g = Math.min(g, t.gap(p)); return g; }
  knock(speed: number, n: V3) { let ok = false; for (const t of this.things()) ok = t.knock?.(speed, n) || ok; return ok; }
  limit(p: V3) { let m = Infinity; for (const t of this.things()) m = Math.min(m, t.limit ? t.limit(p) : t.gap ? Math.max(170, t.gap(p) * 0.35) : Infinity); return m; }
  /** How far down there is to go inside a giant, metres from its cloud tops. */
  floor(planet: number) { for (const l of this.live) if (l.thing?.ready && l.thing.floor && l.spot.planet === planet) return l.thing.floor(); return null; }
  /** Inside one of them, with no outside to be seen. */
  get shut() { return this.live.some((l) => l.thing?.shut); }
  /** And none turns up ahead of somebody who has only just come to look, either. */
  get calm() { const p = this.base.here; return this.live.some((l) => l.thing?.calm && l.c.within) || this.spots.some((s) => !s.spot.size && s.mark.pos.distanceToSquared(p) < (s.spot.def.size * 1.6) ** 2 && (this.live.find((l) => l.mark === s.mark)?.thing?.calm ?? true)); }
  get engaged() { return this.live.some((l) => l.thing?.engaged); }
  get beside() { return this.live.some((l) => l.thing?.ready && l.thing.beside && l.c.within); }
  get bare() { return this.live.some((l) => l.thing?.ready && l.thing.bare); }
  held(): string | null { for (const t of this.things()) { const w = t.held?.(); if (w) return w; } return null; }
  push(p: V3, vel: V3, dt: number) { const o = V(); for (const t of [...this.things(), ...this.rack.works]) if (t.push) { o.set(0, 0, 0); t.push(p, vel, o); if (Number.isFinite(o.x + o.y + o.z)) vel.addScaledVector(o, dt); } }
  steer(dt: number, inp: FlightInput, f: Flight): boolean { for (const t of [...this.things(), ...this.rack.works]) if (t.steer?.(dt, inp, f)) return true; return false; }
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null { for (const t of [...this.things(), ...this.rack.works]) { const f = t.camera?.(pos, quat, dt) ?? null; if (f !== null) return f; } return null; }
  foes(): Foe[] { const out: Foe[] = []; for (const t of this.things()) if (t.foes) for (const f of t.foes()) if (f.hull > 0) out.push(f); return out; }
  struck(id: string, damage: number, at: V3, shot: Shot, mine: boolean) { for (const t of this.things()) if (t.foes?.().some((f) => f.id === id)) { t.struck?.(id, damage, at, shot, mine); return; } }
  wall(from: V3, dir: V3, range: number) { let w = Infinity; for (const t of this.things()) if (t.wall) w = Math.min(w, t.wall(from, dir, range)); for (const t of this.rack.works) if (t.wall) w = Math.min(w, t.wall(from, dir, range)); return w; }
  /** A shot has stopped somewhere: whoever stopped it hears of it. True if it was one of these. */
  chipped(at: V3, dir: V3, shot: Shot) { const back = V().copy(at).addScaledVector(dir, -4); for (const t of [...this.things(), ...this.rack.works]) if (t.wall && t.wall(back, dir, 9) < 9) { t.chipped?.(at, dir, shot); return true; } return false; }
  act() { for (const t of this.things()) { const a = t.act?.(); if (a) return a; } return null; }
  prompts(): [string, string][] { const out: [string, string][] = []; for (const t of this.things()) out.push(...(t.prompts?.() ?? [])); return out; }
  goal() { for (const l of this.live) if (l.thing?.ready && (l.c.within || l.c.far < (l.spot.size ?? l.spot.def.size) * 1.6)) { const g = l.thing.goal?.(); if (g) return g; } return null; }
  sights() { return [...this.things()].flatMap((t) => t.sights?.() ?? []); }
  /** Some piece of gear has made the player's ship impossible to find. */
  get hidden() { return this.rack.works.some((w) => w.hides?.()); }
  /** The one the player is in the middle of may have its own way of being beaten. */
  spare() { return !!this.in?.thing?.spare?.(); }
  /** How much of a blow gets through. */
  ward(damage: number, from: V3) { let k = 1; for (const w of this.rack.works) if (w.ward) k *= w.ward(damage, from); return damage * k; }
}
export { WILD, WILD_BY, isWild, wildKey, wildStars, type Body, type WildId };
