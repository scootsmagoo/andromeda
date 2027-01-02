import * as THREE from 'three';
import { ahead, claim } from '../nearest';
import type { World } from '../../render/world';
import { STRANGE_BY, strangeAt, strangeKey, type StrangeDef, type StrangeId, type StrangeSave } from '../../universe/strange';
import type { StarRef } from '../../universe/types';
import type { Act, Ctx, Sight } from '../field';
import type { Mark } from '../flight';
import { GroundArena } from '../firefight';
import type { Quarry, Target } from '../munitions';
import type { Outside, Realm, Strange, StrangeCtx } from './kit';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** Metres: how near the ship is when the thing itself is made, and how far it goes before it is thrown away again. */
const NEAR = 400e3, FAR = 600e3;

/** Each is fetched the first time somebody comes near it, so nobody waits for a cat they have not met. */
const MAKERS: Record<StrangeId, () => Promise<{ default: Strange }>> = {
  kitchen: () => import('./kitchen'), orchard: () => import('./orchard'), animal: () => import('./animal'), house: () => import('./house'), tuesday: () => import('./tuesday'),
  song: () => import('./song'), sleeper: () => import('./sleeper'), mirror: () => import('./mirror'), office: () => import('./office'), parade: () => import('./parade'),
};

export interface StrangeHooks {
  home(): StarRef;
  save(): StrangeSave; stored(): void; member(): boolean;
  /** The player crosses over: the game swaps the walker about. */
  into(r: Realm): void; out(): void;
  put(pos: V3, face: V3): void; dark(): void;
  /** Its power is theirs now. */ gift(d: StrangeDef): void;
  /** Been there for the first time. */ found(d: StrangeDef): void;
}

/** Everything mislaid in this system, and whichever of it the player is inside. */
export class Strangeness {
  /** Those in this system. */
  spots: { def: StrangeDef; mark: Mark }[] = [];
  /** The one the ship is near. */
  near: { def: StrangeDef; mark: Mark; made: Strange | null; outside: Outside | null; c: StrangeCtx } | null = null;
  inside: Realm | null = null;
  act: Act | null = null;
  private first: StarRef | null = null;
  private held = 0; private waits = false;
  /** Gone in by a door of the player's own, with no ship outside: nothing hangs in space to come back to. */ private called = false;
  private slips = 0;
  constructor(private world: World, private base: Ctx, private on: StrangeHooks) {}

  /** Call after a system has loaded. */
  settle(star: StarRef) {
    this.far();
    this.spots = strangeAt(star, (this.first ??= this.on.home())).map(({ def, pos, planet }) => ({ def, mark: { key: strangeKey(def.id), name: def.name, kind: def.id === 'parade' ? 'The Dominion' : 'Lost property', pos: new THREE.Vector3(...pos), radius: 0, body: this.world.planets.find((b) => b.def.id === planet) ?? this.world.planets[0]!, spot: Math.max(6000, def.size * 3.2) } }));
  }
  get marks(): Mark[] { return this.spots.map((s) => s.mark); }
  has(id: StrangeId, what: string) { return !!this.on.save()[id]?.includes(what); }
  done(id: StrangeId, what: string) { const s = this.on.save(); if (this.has(id, what)) return; (s[id] ??= []).push(what); this.on.stored(); }

  private ctx(def: StrangeDef): StrangeCtx {
    const b = this.base, me = this, id = def.id, g = <K extends keyof Ctx>(k: K) => ({ get: () => b[k], enumerable: true });
    const own = {
      def, time: 0, dt: 0, feet: null as V3 | null, free: false, walker: null as Ctx['walker'],
      has: (w: string) => me.has(id, w), done: (w: string) => me.done(id, w), knows: (o: StrangeId, w: string) => me.has(o, w),
      undo: (w: string) => { const l = me.on.save()[id], i = l?.indexOf(w) ?? -1; if (i >= 0) { l!.splice(i, 1); me.on.stored(); } },
      member: () => me.on.member(), finish: () => { if (me.has(id, 'over')) return; me.done(id, 'over'); me.done(id, 'gift'); me.on.gift(def); },
      put: (p: V3, f: V3, dark?: boolean) => { me.on.put(p, f); if (dark) me.on.dark(); }, dark: () => me.on.dark(), leave: () => me.on.out(),
    };
    return Object.defineProperties(own, Object.fromEntries((['bag', 'keep', 'cam', 'look', 'input', 'world', 'audio', 'armed', 'deals', 'pack', 'talk', 'crew', 'say', 'read', 'announce', 'shout', 'hurt', 'shove', 'shake', 'craft'] as const).map((k) => [k, g(k)]))) as unknown as StrangeCtx;
  }

  /** Every frame, with where the ship is. `feet` in the realm's axes. */
  update(dt: number, o: { ship: V3; walker: Ctx['walker']; free: boolean; time: number }) {
    const spot = this.spots.find((s) => s.mark.pos.distanceTo(o.ship) < (this.near?.def === s.def ? FAR : NEAR));
    if (this.near && this.near.def !== spot?.def && !this.inside && !this.called) this.far();
    if (spot && !this.near && !this.called) {
      const n = this.near = { def: spot.def, mark: spot.mark, made: null as Strange | null, outside: null as Outside | null, c: this.ctx(spot.def) };
      MAKERS[spot.def.id]().then((m) => { if (this.near === n) { n.made = m.default; n.outside = m.default.outside(n.c, spot.mark.pos); } }).catch((e) => console.error(e));
    }
    const n = this.near; if (!n) return;
    const c = n.c as { -readonly [K in keyof StrangeCtx]: StrangeCtx[K] };
    c.time = o.time; c.dt = dt; c.walker = this.inside ? o.walker : null; c.feet = this.inside && o.walker ? o.walker.pos : null; c.free = !!this.inside && o.free;
    if (!this.inside) { n.outside?.update(dt, n.c); return; }
    // A place that has broken must not keep anybody in it.
    try { this.inside.update(dt, n.c); this.slips = 0; } catch (e) { if (!this.slips++) console.error(e); if (this.slips > 20 && this.inside) { this.slips = 0; this.base.say('Something went wrong in there, so you have been put back outside'); this.on.out(); } return; }
    const r = this.inside; if (!r || !o.walker) return;
    const w = o.walker; let best = Infinity; this.act = null;
    if (o.free && !r.held) for (const a of this.acts(r, w.pos)) { const d = a.pos.distanceTo(w.pos); if (d >= a.reach) continue; const k = claim(d, ahead(w, a.pos)); if (k < best) { best = k; this.act = a; } }
    if (!this.act || !this.base.input.held('KeyE')) { this.held = 0; this.waits = false; }
  }
  private acts(r: Realm, feet: V3): Act[] {
    const out = r.acts?.(feet) ?? [], d = r.door;
    if (d.reach > 0) out.push({ key: 'way-out', pos: d.pos, reach: d.reach, label: this.called ? 'Go back the way you came' : d.label ?? 'Go back to your ship', do: () => this.on.out() });
    return out;
  }
  sights(): Sight[] { const f = this.near?.c.feet; return this.inside && f ? this.inside.sights?.(f) ?? [] : []; }
  /** E, on foot in there. How far along something that takes a while is, 0 to 1, or null. */
  use(dt: number): number | null {
    const a = this.act, i = this.base.input;
    if (!a) return null;
    if (a.off) { if (i.pressed('KeyE')) this.base.say(a.off); return null; }
    if (!a.hold) { if (i.pressed('KeyE')) a.do(); return null; }
    if (!i.held('KeyE') || this.waits) return null;
    if ((this.held += dt) >= a.hold) { this.held = 0; this.waits = true; a.do(); return null; }
    return this.held / a.hold;
  }

  /** The way in, if the ship is at it. */
  atDoor(ship: V3): Outside | null { const o = this.near?.outside; return o?.ready && o.door.pos.distanceTo(ship) < o.door.reach ? o : null; }
  enter(): boolean {
    const n = this.near; if (!n?.made || this.inside) return false;
    this.act = null; this.held = 0; this.waits = true;
    const first = !this.has(n.def.id, 'been');
    n.outside?.dispose(); n.outside = null;
    const r = this.inside = n.made.realm(n.c);
    // Well away from anything that might fly past.
    r.pos.copy(n.mark.pos).add(V().set(0, 3e7, 0));
    this.on.into(r);
    this.done(n.def.id, 'been'); if (first) this.on.found(n.def);
    return true;
  }
  /** Has one of them ready to go into, before anybody is at the door. */
  fetch(id: StrangeId) { void MAKERS[id]().then((m) => this.got.set(id, m.default)).catch(() => {}); }
  private got = new Map<StrangeId, Strange>();
  /** Straight in from anywhere at all. `at` is somewhere near the player, system space. False if there is no way in, or something else was asked for since. */
  async visit(id: StrangeId, at: V3, ready: () => boolean): Promise<boolean> {
    const made = this.got.get(id) ?? (await MAKERS[id]().catch((e) => { console.error(e); return null; }))?.default; if (!made || !ready()) return false;
    this.far(); this.called = true;
    const def = STRANGE_BY[id]; this.near = { def, mark: { key: strangeKey(id), name: def.name, kind: 'Lost property', pos: at.clone(), radius: 0, body: this.world.nearest }, made, outside: null, c: this.ctx(def) };
    if (this.enter()) return true;
    this.far(); return false;
  }
  /** Somewhere to walk about that belongs to something else: wild space has its own. It keeps its words where `has` and `done` say. */
  lend(name: string, make: (c: StrangeCtx) => Realm, has: (w: string) => boolean, done: (w: string) => void, at: V3) {
    if (this.inside) return; this.far(); this.called = true;
    const def = { ...STRANGE_BY.kitchen, name, what: '', todo: '', rumour: '' }, c = this.ctx(def); Object.assign(c, { has, done, undo: () => {}, finish: () => {} });
    this.near = { def, mark: { key: 'lent', name, kind: 'Wild space', pos: at.clone(), radius: 0, body: this.world.nearest }, made: null, outside: null, c };
    this.act = null; this.held = 0; this.waits = true;
    const r = this.inside = make(c); r.pos.copy(at).add(V().set(0, 3e7, 0)); this.on.into(r);
  }
  /** Puts away the inside and has the outside made again. The game calls this once the walker has gone. */
  shut() { const r = this.inside, n = this.near; if (!r) return; this.inside = null; this.act = null; try { r.dispose(); } catch (e) { console.error(e); } if (this.called) { this.called = false; this.near = null; } else if (n?.made) n.outside = n.made.outside(n.c, n.mark.pos); }
  /** Keeps the ship out of whatever is solid: how far it is from it, or null. */
  gap(p: V3) { return this.near?.outside?.gap?.(p) ?? null; }
  far() { if (this.inside) { this.called = true; this.shut(); } this.near?.outside?.dispose(); this.near = null; this.called = false; }

  /** Shots in there find whatever the realm says can be hit. A fight keeps its own axes, round wherever the gun was drawn, so it all goes through those. */
  readonly quarry: Quarry = {
    line: (from, dir, max) => { const q = this.inside?.quarry, A = this.arena; if (!q) return null; if (!A) return q.line(from, dir, max); const h = q.line(A.outTo(from, V()), A.outDir(dir, V()), max); return h && { ...h, t: this.turned(h.t, A) }; },
    near: (at, r, out) => { const q = this.inside?.quarry, A = this.arena; if (!q) return; if (!A) return q.near(at, r, out); const got: Target[] = []; q.near(A.outTo(at, V()), r, got); for (const t of got) out.push(this.turned(t, A)); },
    noise: (at, loud) => { const A = this.arena; this.inside?.quarry?.noise?.(A ? A.outTo(at, V()) : at, loud); },
  };
  private get arena(): GroundArena | null { const f = this.base.armed.fight?.frame; return f instanceof GroundArena ? f : null; }
  private turned(t: Target, A: GroundArena): Target { return { key: t.key, mid: A.inTo(t.mid, V()), r: t.r, dead: t.dead, foe: t.foe, soul: t.soul, meek: t.meek, blow: (x) => t.blow({ ...x, at: A.outTo(x.at, V()), dir: A.outDir(x.dir, V()) }) }; }
}
export { STRANGE_BY };
