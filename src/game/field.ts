import * as THREE from 'three';
import type { Havoc } from './havoc';
import type { PlanetBody } from '../render/planet';
import type { RoomDeck } from '../render/roomdeck';
import type { Traffic } from '../render/traffic';
import type { World } from '../render/world';
import { scanReach } from '../universe/bench';
import { ITEM, rollLoot, type Loot, type Table } from '../universe/items';
import { GROUP, WORD, progress, type Spot, type SpotKind } from '../universe/finder';
import { Sites, type Site } from '../universe/sites';
import type { Stead } from '../universe/steads';
import type { StarRef } from '../universe/types';
import type { CitySite } from '../universe/terrain';
import { tangents } from '../render/life-mesh';
import type { Life } from '../render/life';
import type { City } from '../render/city';
import type { Cars } from './cars';
import type { Footing } from './footing';
import type { Law } from './law';
import type { War } from './war';
import type { People } from './people';
import { Rng } from '../core/rng';
import type { Armed } from './armed';
import type { Audio } from './audio';
import type { Dealings } from './dealings';
import type { Hands } from './hands';
import type { Talk } from '../ui/talk';
import type { Sheet } from '../ui/sheet';
import type { FieldSave } from './field-save';
import type { SaveData } from './save';
import type { Ally, GroundArena } from './firefight';
import type { Mark } from './flight';
import type { Input } from './input';
import type { Blow, Quarry, Target } from './munitions';
import type { Pack } from './pack';
import type { Touch } from './touch';
import { litter } from './loose';
import { ahead, claim } from './nearest';
import { standing } from './solids';
import { LAYERS, PLACES } from './places';
import type { Mates } from './mates';
import type { Mount } from './ride';
import type { Walker } from './walker';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();

/** Something E would do here. Points are in the axes of whatever offers it: the planet's, or a room's. */
export interface Act {
  key: string; pos: V3; /** Metres from the feet. */ reach: number; label: string;
  /** Seconds to keep E down for, for things that take some doing. */ hold?: number;
  /** Shown greyed, with the reason, instead of done. */ off?: string | null; /** What the player was sent here to do: E is about this before any passer-by or parked car. */ first?: boolean; /** Only when there is nothing else there to press E for. */ last?: boolean;
  do(): void;
}
/** A name in the air over something. */
export interface Sight { key: string; pos: V3; label: string; sub?: string; css?: string; /** What to draw it as. */ icon?: SpotKind; job?: boolean; /** Stays at the edge of the screen when behind you. */ edge?: boolean }

/**
 * Part of the outdoors, in planet axes: everything of one sort for as far as matters round the player (rocks to mine, things to
 * pick up), or one `Place`. Everything but `update` and `dispose` may be left out.
 */
export interface Layer {
  update(dt: number, c: Ctx): void;
  dispose(): void;
  acts?(feet: V3): Act[];
  sights?(feet: V3): Sight[];
  /** Pushes a body of radius `r` out of whatever is solid. */
  collide?(p: V3, r: number): void;
  /** Highest thing to stand on at or just above `p`, metres over the datum, or -Infinity. As `Settlement.floor`. */
  floor?(p: V3): number;
  ceiling?(p: V3): number;
  /** Whether the player is under its roof, for what should then fall outside only. */ readonly indoors?: boolean; /** Whether they stand on somebody's ground, where nobody thinks of building. */ readonly amid?: boolean; /** While something great is going on: keys of names in the air begin with this, and no others are shown. */ readonly only?: string;
  /** Whether a camera or a shot at `p` would be inside something. */
  blocked?(p: V3): boolean;
  /** What weapons can hit, planet axes. */
  quarry?: Quarry;
  /** The player pressed F. Returns a few words if there was something to say. */
  scan?(feet: V3): string | null;
  /** Keys of its own to mention while on foot. */ prompts?(): [string, string][];
  /** Places of its own that belong on the strip along the top, and those of them that are known well enough to be flown to. */ listed?(): readonly Spot[]; /** What to do next, if this has the player in the middle of something. */ goal?(): { title: string; step: string } | null;
}
/** One site, built. It exists while the player is within reach of it and is thrown away after, so what matters goes in `c.done`. */
export interface Place extends Layer { readonly site: Site }
/** An inside. Points are in the deck's own axes. */
export interface Room {
  readonly deck: RoomDeck;
  /** For somewhere dark: the player's lamp comes on by itself, this many times as bright, this wide (half its angle), and falling off this fast. */
  readonly lamp?: { k: number; wide: number; decay?: number };
  update(dt: number, c: Ctx): void;
  acts?(feet: V3): Act[];
  sights?(feet: V3): Sight[];
  quarry?: Quarry;
  /** The player is busy with something of the room's own: their feet stay where the room puts them, it reads the keys through `c.input`, and these are the keys to mention. */
  readonly busy?: boolean; /** And they are not to be drawn: the eye is where their head is. */ readonly unseen?: boolean; keys?(): [string, string][];
  /** Its own idea of where the camera should be, system space, or null for the usual. Returns the field of view. */ camera?(pos: V3, quat: THREE.Quaternion, dt: number): number | null;
  /** Whoever is in there, stood on the room's own floor. Without a fight of its own, a room that has people is shot in as a street is. */ throng?(on: Footing): People;
  dispose(): void;
}
export type PlaceMaker = (site: Site, body: PlanetBody, c: Ctx) => Place;
export type LayerMaker = (body: PlanetBody, c: Ctx) => Layer;

/** What the outdoors may ask of the game. The first few change every frame. */
export interface Ctx {
  time: number; dt: number;
  /** System space. */ cam: V3; look: V3;
  /** Feet in planet axes, or null in the ship. Inside a room, the room's axes. `near` is always there: feet or ship, planet axes. */ feet: V3 | null; near: V3;
  walker: Walker | null;
  /** On foot, awake, not talking, not building, not driving: keys mean something. */ free: boolean;
  readonly input: Input;
  readonly world: World; readonly audio: Audio; readonly armed: Armed; readonly deals: Dealings; readonly pack: Pack;
  /** Hands: loose things to put down, locks to pick, loot to throw about. */ readonly touch: Touch;
  /** A line in the corner; a page to read; a title across the screen; somebody saying something. */
  say(title: string, sub?: string, bad?: boolean): void;
  read(title: string, text: string): void;
  announce(title: string, sub?: string, secs?: number): void;
  shout(name: string, line: string): void;
  /** Hurts the player, never fatally; throws them, footing axes. */
  hurt(n: number): void; shove(v: V3, hard: number): void;
  shake(k: number): void;
  /** Out of hull: carried back to the ship. */ fall(): void;
  /** Sleeps through so many seconds: the worlds turn, and nothing else gets on with anything. `awake`, and with their eyes open. */ rest(secs: number, awake?: boolean): void;
  /** Everything out here that weapons can hit, for a fight that has its own arena. */ readonly quarry: Quarry;
  /** Into a room that is reached from `site`, and back out to where they came in. */
  enter(room: Room, site: Site): void; /** Out again: where one went in, or by another way, anywhere on the same ground. */ leave(to?: { pos: V3; face: V3 }): void;
  readonly room: Room | null;
  /** Whether the player likes the radio on while flying and driving: a setting. */ readonly radio: boolean;
  /** Puts the player on something: see ride.ts. False if they are in no state to. */ ride(m: Mount): boolean;
  /** The ship, wherever it is: system space, metres, its door in its own axes, and whether it stands on the ground. */ readonly craft: { pos: V3; quat: THREE.Quaternion; radius: number; clear: number; door: V3; parked: boolean; /** As drawn. */ group?: THREE.Object3D };
  /** Whoever of the crew is walking about with the player, as drawn. */ readonly mates: Mates | null;
  /** What they are on, if anything, and off it again. */ readonly riding: Mount | null; dismount(): void; /** Into their own ship where it is out in space, standing still, system space: for whoever has been brought up there by other means. */ aloft(at: THREE.Vector3, look: THREE.Vector3): void;
  /** Companions who will join a fight, for `FightOptions.allies`. */
  party(at: { pos: V3; face: V3 }): Ally[];
  /** Whether something at a site has been done for good, and doing it. Any short word: 'crate2', 'boss'. */
  has(site: Site, what: string): boolean; done(site: Site, what: string): void;
  /** Puts a site in the player's log, the first time they really get there. */
  found(site: Site, note: string): void;
  /** The city drawn here, if there is one; everybody out in it; every car; and what the law has heard. */ readonly city: City | null; readonly people: People | null; readonly cars: Cars; readonly law: Law; /** Who is fighting whom, and the player's part in it. */ readonly war: War; /** What can be brought down. */ readonly havoc: Havoc; /** Every ship under way in the system. */ readonly ships: Traffic | null;
  /** Where the player asked the map to take them, planet axes. */ readonly bound: { body: PlanetBody; pos: V3; name: string } | null;
  /** The wildlife, if there is any here. */ readonly life: Life | null; /** Where the ship is parked, planet axes, or null if it is not. */ readonly parked: V3 | null; /** The player's own colony on this world, its middle. */ readonly home: V3 | null; /** Address of the star. */ readonly star: string;
  /** Somebody to talk to, across a fire or over the air. */ readonly talk: Talk; /** A page of one's own over the whole screen, the game stopped behind it. */ readonly sheet: Sheet; /** Off to a place by its key, as from the Places list: there at once, or by warp; in another system if a star is given. */ travel(key: string, how: 'appear' | 'warp', star?: StarRef): void; /** Who works for the player. */ readonly crew: Hands;
  /** Every site within so many metres of `near`, nearest first. */ around(reach: number): Site[];
  /** Every village, harbour, moon base and so on of this world, nearest first, or none while that is still being worked out. */ steads(): readonly Stead[];
  /** What the player has found and been through, to look at and not to change. */ readonly past: Readonly<Pick<SaveData, 'log' | 'strange' | 'wild' | 'saga' | 'pins'>>;
  /** Something to remember for good, by a name of its own: plain data, changed in place, then `keep()`. Keep it small: it lives in the browser with everything else. */ bag<T extends object>(name: string, fresh: () => T): T; keep(): void; /** Whether the player is within four walls out there: a hut, a dome, a house. */ readonly snug: boolean;
  /** Puts the player's house among the places they kept, so that it can be found from any star. One to a world. */ housed(b: PlanetBody, s: Spot, name: string): void;
  /** Rolls, takes and says it. The same `salt` at the same site always holds the same things. */
  loot(site: { seed: number; tier: 1 | 2 | 3 }, table: Table, salt: number, title: string): Loot;
}

/** How far off a site is built, and then thrown away again; and how far off one is noticed. */
const BUILD = 650, DROP = 950, NOTICE = 5200, MARKS = 4;
/** How near one has to be to see what sort of place it is without scanning. */
const TELL = 2600;

const SHY = 0.7;

/** Everything there is to do on a world that is not a town, a creature or the player's own. */
export class Field {
  private body: PlanetBody | null = null;
  private sites: Sites | null = null;
  private places = new Map<string, Place>();
  private layers: Layer[] = [];
  private near: Site[] = [];
  private asked = 0;
  private hold = { key: '', t: 0 };
  private from: { pos: V3; site: Site } | null = null;
  /** The act E is about, for the prompt. */
  act: Act | null = null;
  /** Whether one is standing in somebody's camp, wreck or doorway, where nobody thinks of building a house. */
  /** Over the city world, where what to do next is as good to know from the ship. */ get prime() { return !!this.body?.def.prime; }
  get only() { return this.c.feet && !this.inside ? this.layers.find((l) => l.only)?.only : undefined; }
  get amid() { const p = this.c.feet; return !!p && !!this.body && !this.inside && (this.layers.some((l) => l.amid) || this.near.some((s) => s.dir.angleTo(p) * p.length() < s.radius) || this.c.steads().slice(0, 2).some((s) => s.dir.angleTo(p) * p.length() < s.radius)); }
  /** Whether the player is within four walls of something out here. */
  get snug() { if (!this.c.feet) return false; for (const l of this.all()) if (l.indoors) return true; return false; }
  /** Whether rain and snow should leave the player alone: there is a roof close overhead. */
  get roofed() { const p = this.c.feet; if (!p || this.inside) return false; const h = p.length() - (this.body?.def.radius ?? 0); for (const l of this.all()) if (l.indoors || (l.ceiling?.(p) ?? Infinity) < h + 9) return true; return false; }
  inside: Room | null = null;
  constructor(readonly c: Ctx, private save: () => FieldSave, private where: () => string, private on: {
    /** Puts the player's feet on a room's floor, or back on the ground. */ indoors(room: Room | null, at: V3, face: V3): void;
    force(t: number | null, label: string): void; log(site: Site, note: string): void; changed(): void;
    /** The one mark there is for a site: see atlas.ts. */ mark(b: PlanetBody, s: Spot): Mark;
  }) {}

  key(s: Pick<Site, 'id'>, b = this.body) { return `${this.where()}/${b?.def.id ?? 0}/${s.id}`; }
  /** Everything that has been done at a site, on this world or another in the system. */
  words(s: Pick<Site, 'id'>, b = this.body): readonly string[] | undefined { return this.save().sites[this.key(s, b)]; }
  has(s: Pick<Site, 'id'>, what: string) { return !!this.save().sites[this.key(s)]?.includes(what); }
  done(s: Site, what: string) {
    const all = this.save().sites, k = this.key(s), l = all[k] ?? [];
    if (l.includes(what)) return;
    // The latest last, so that the oldest are the first to be forgotten.
    delete all[k]; all[k] = [...l, what];
    const keys = Object.keys(all);
    // Somewhere only looked at goes before anywhere that something was done.
    if (keys.length > 2400) delete all[keys.find((q) => all[q]!.every((x) => x === 'seen')) ?? keys[0]!];
    this.on.changed();
  }
  loot(s: { seed: number; tier: 1 | 2 | 3 }, table: Table, salt: number, title: string): Loot {
    const l = rollLoot(new Rng(s.seed ^ Math.imul(salt + 1, 0x9e3779b1)), table, s.tier);
    this.c.say(title, this.c.pack.loot(l));
    this.c.audio.confirm();
    this.on.changed();
    return l;
  }

  // ---- Coming and going

  open(body: PlanetBody) {
    this.far();
    if (!body.terrain) return;
    this.body = body;
    this.sites = new Sites(body.terrain, Object.keys(PLACES) as Site['kind'][]);
    this.layers = LAYERS.map((make) => make(body, this.c));
    standing(body).field = this;
  }
  far() {
    if (this.inside) { this.inside.dispose(); this.inside = null; this.from = null; }
    for (const p of this.places.values()) p.dispose();
    for (const l of this.layers) l.dispose();
    this.places.clear(); this.stamp++; this.layers = []; this.near = [];
    this.body = this.sites = this.act = null;
  }
  enter(room: Room, site: Site) {
    if (this.inside || !this.c.walker) return;
    this.from = { pos: this.c.walker.pos.clone(), site };
    this.inside = room;
    this.follow();
    room.deck.update(0, this.c.time, this.c.cam);
    this.on.indoors(room, room.deck.door.pos, room.deck.door.face);
  }
  leave(to?: { pos: V3; face: V3 }) {
    const r = this.inside, f = this.from;
    if (!r || !f) return;
    this.inside = this.from = null;
    const back = V().copy(f.pos).sub(V().copy(f.site.dir).multiplyScalar(f.pos.length())).normalize();
    if (to) this.on.indoors(null, to.pos, to.face); else this.on.indoors(null, f.pos, back.lengthSq() > 0.5 ? back : V().set(0, 1, 0).cross(f.pos).normalize());
    r.dispose();
  }
  /** Rooms ride along with the ground over them. Call once the planets have turned. */
  follow() {
    const r = this.inside, b = this.body;
    if (!r || !b || !this.from) return;
    const d = r.deck, up = this.from.site.dir;
    d.quat.copy(b.quat).multiply(new THREE.Quaternion().setFromUnitVectors(V().set(0, 1, 0), up));
    d.pos.copy(up).multiplyScalar(b.def.radius + this.from.site.h).applyQuaternion(b.quat).add(b.pos);
  }

  // ---- Every frame

  update(dt: number) {
    const c = this.c, b = this.body;
    if (!b) return;
    if (this.inside) { this.inside.update(dt, c); }
    else if (this.sites && (this.asked -= dt) <= 0) {
      this.asked = 0.7;
      const dir = V().copy(c.near).normalize(), high = c.near.length() - b.def.radius - Math.max(0, b.heightAt(dir));
      this.near = high < 30e3 ? this.sites.around(dir, NOTICE + Math.min(9000, Math.max(0, high) * 1.5)) : [];
      const R = b.def.radius;
      for (const s of this.near) if (!this.places.has(s.id) && high < 900 && s.dir.distanceTo(dir) * R < BUILD + s.radius) { const p = PLACES[s.kind]!(s, b, c); this.places.set(s.id, p); this.stamp++; this.strew(p, b); break; }
      for (const [id, p] of this.places) if (high > 1500 || p.site.dir.distanceTo(dir) * R > DROP + p.site.radius) { this.c.touch.loose.clear(p); p.dispose(); this.places.delete(id); this.stamp++; }
    }
    for (const l of this.all()) { if (this.body !== b) return; l.update(dt, c); }
    this.reach(dt);
  }
  /** Where people have been there are things nobody carried away again, round the edge of it, to pick up and throw. */
  private strew(p: Place, b: PlanetBody) {
    const s = p.site, rng = new Rng(s.seed ^ 0x57e3), [e, f] = tangents(s.dir), R = b.def.radius;
    if (s.kind !== 'camp' && s.kind !== 'outpost' && s.kind !== 'wreck') return;
    litter(this.c.touch.loose, p, s.seed, 6 + s.tier, () => { const a = rng.range(0, 6.28), r = s.radius * rng.range(0.92, 1.15), d = V().copy(s.dir).multiplyScalar(R).addScaledVector(e, Math.cos(a) * r).addScaledVector(f, Math.sin(a) * r).normalize(); return d.multiplyScalar(R + b.heightAt(d) + 0.05); }, ['crate', 'barrel', 'keg', 'tin', 'rock', 'barrel']);
  }
  private mine: Layer[] = []; private of: { layers: Layer[]; n: number } = { layers: [], n: -1 };
  /** Everything there is, the places first. Asked for hundreds of times a frame, so put together only when something has come or gone. */
  private all(): readonly Layer[] { return this.of.layers === this.layers && this.of.n === this.stamp ? this.mine : (this.of = { layers: this.layers, n: this.stamp }, this.mine = [...this.places.values(), ...this.layers]); }
  private stamp = 0;

  /** Finds what E is about, and does it. */
  private reach(dt: number) {
    const c = this.c, feet = c.feet;
    let best: Act | null = null, bd = Infinity;
    if (feet && c.free) {
      const list = this.inside ? this.inside.acts?.(feet) ?? [] : [...this.all()].flatMap((l) => l.acts?.(feet) ?? []);
      if (this.inside && feet.distanceTo(this.inside.deck.door.pos) < 2.4) list.push({ key: 'out', pos: this.inside.deck.door.pos, reach: 2.4, label: 'Go back outside', do: () => c.leave() });
      for (const a of list) { const d = a.pos.distanceTo(feet); if (d >= a.reach) continue; const k = (c.walker ? claim(d, ahead(c.walker, a.pos)) : d) - (a.first ? 3 : 0) + (a.last ? 50 : 0); if (k < bd) { bd = k; best = a; } }
    }
    this.act = best;
    const h = this.hold, down = !!best && !best.off && c.input.held('KeyE');
    if (!best?.hold || !down || h.key !== best.key) { if (h.t > 0) this.on.force(null, ''); h.t = 0; h.key = best?.hold && c.input.pressed('KeyE') ? best.key : ''; }
    if (!best?.hold || !down || h.key !== best.key) return;
    h.t += dt / best.hold;
    this.on.force(Math.min(1, h.t), best.label);
    if (h.t < 1) return;
    h.t = 0; h.key = '';
    this.on.force(null, '');
    best.do();
  }
  /** E went down, and nobody closer wanted it. True if that was for something here. */
  use(): boolean {
    const a = this.act;
    if (!a) return false;
    if (a.off) this.c.say(a.off, '', true);
    else if (!a.hold) a.do();
    return true;
  }
  scan(): string | null {
    const c = this.c, feet = c.near;
    let fresh = 0;
    for (const s of this.near) if (!this.has(s, 'seen') && s.dir.distanceTo(V().copy(feet).normalize()) * this.body!.def.radius < 3500 * scanReach(c.deals.p.suit)) { this.done(s, 'seen'); fresh++; }
    const said = [...this.all()].map((l) => l.scan?.(feet) ?? null).filter((x): x is string => !!x);
    return [fresh ? `${fresh === 1 ? 'One place' : `${fresh} places`} worth a look` : '', ...said].filter(Boolean).join('. ') || null;
  }

  // ---- For the ground, the display and the weapons. Planet axes.

  collide(p: V3, r: number) { for (const l of this.all()) l.collide?.(p, r); }
  prompts(): [string, string][] { return this.inside ? [] : this.layers.flatMap((l) => l.prompts?.() ?? []); }
  goal() { for (const l of this.layers) { const g = l.goal?.(); if (g) return g; } return null; }
  floor(p: V3) { let f = -Infinity; for (const l of this.all()) if (l.floor) { const h = l.floor(p); if (h > f) f = h; } return Math.max(f, this.c.touch.loose.floor(p) - (this.body?.def.radius ?? 0)); }
  ceiling(p: V3) { let f = Infinity; for (const l of this.all()) if (l.ceiling) f = Math.min(f, l.ceiling(p)); return f; }
  blocked(p: V3) { for (const l of this.all()) if (l.blocked?.(p)) return true; return false; }
  /** How far a straight line goes before a stone or a tree stops it. */ cast(from: V3, dir: V3, max: number) { return this.body && !this.inside ? standing(this.body).cast(from, dir, max) : max; }
  /** Sites within so many metres of the player, nearest first. */
  around(reach: number): Site[] { const b = this.body, n = this.c.near; return b && this.sites ? this.sites.around(V().copy(n).normalize(), reach) : []; }
  /** Whether somebody would be building on top of a site. */
  taken(p: V3, r: number) { return this.near.some((s) => V().copy(s.dir).multiplyScalar(p.length()).distanceTo(p) < s.radius + r); }

  /** Whether there are stones too big to set a ship of this size down on. */
  bouldery(p: V3, r: number) { const b = this.body; return !!b && standing(b).list(V().copy(p).setLength(b.def.radius + b.heightAt(V().copy(p).normalize())), r * 0.7).some((s) => s.kind === 'rock' && s.h > 1.3); }

  /** Names in the air: system space. */
  sights(): Sight[] {
    const b = this.body, c = this.c, feet = c.feet;
    if (!b) return [];
    if (this.inside) return feet ? (this.inside.sights?.(feet) ?? []).map((s) => ({ ...s, pos: this.inside!.deck.toWorld(s.pos, V()) })) : [];
    const out = (s: Sight): Sight => ({ ...s, pos: V().copy(s.pos).applyQuaternion(b.quat).add(b.pos) }), R = b.def.radius, list: Sight[] = [];
    if (feet) for (const l of this.all()) for (const s of l.sights?.(feet) ?? []) list.push(out(s));
    // Within four walls nobody wants to know how far off the next ruin is.
    if (feet && this.snug) { const at = V().copy(feet).applyQuaternion(b.quat).add(b.pos); return list.filter((s) => s.job || s.pos.distanceTo(at) < 90); }
    const near = this.near.map((s) => ({ s, d: V().copy(s.dir).multiplyScalar(R + s.h).distanceTo(c.near) })).filter((x) => x.d > x.s.radius + (feet && 'plot' in x.s ? 45 : 0)).sort((x, y) => x.d - y.d);
    // In town there is enough to look at. What is kilometres off is on the list of places.
    const u = V().copy(c.near).normalize(), town = (!!feet || c.near.length() - R - b.heightAt(u) < 40) && !!b.terrain && (b.terrain.cityWorld || !!b.terrain.cityAt(u.x, u.y, u.z, 1.05));
    const among = town || (!!feet && this.layers.some((l) => l.amid)) || (!!feet && c.steads().slice(0, 2).some((s) => s.dir.angleTo(feet) * feet.length() < s.radius));
    for (const { s, d } of near.slice(0, MARKS)) {
      if (among && d > 900) break;
      // From close by anybody can see what it is. What it is called takes a scan, or walking up to it.
      if (feet && d < s.radius + 150 && !this.has(s, 'seen')) this.done(s, 'seen');
      const known = this.has(s, 'seen'), plain = known || d < TELL, one = WORD[s.kind].one, state = progress(s.kind, this.words(s));
      list.push(out({ key: spotKey(b.def.id, s.id), pos: V().copy(s.dir).multiplyScalar(R + s.h + 6 + d * 0.012), css: GROUP[WORD[s.kind].group].css, icon: plain ? s.kind : undefined, label: known ? s.name : plain ? one : s.hint, sub: `${known ? `${one}${state === 'over' ? ', done' : ''}, ` : ''}${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}`, edge: !!feet && d < 1500 }));
    }
    return list;
  }

  /** The ground's own fight arena, when a gun is out there. */
  arena: () => GroundArena | null = () => null;
  /** Everything out here that can be shot, in the axes the weapons talk in. */
  readonly quarry: Quarry = {
    line: (from, dir, max) => {
      const list = this.targets(), A = this.inside ? null : this.arena();
      let best: ReturnType<Quarry['line']> = null;
      if (!this.inside && !A) return null;
      const p = A ? A.outTo(from, V()) : from, d = A ? A.outDir(dir, V()) : dir;
      // Whatever is solid as well as a target stops a shot a hand's breadth before it gets there, the ground's own rays being coarse.
      const far = max + (A ? SHY : 0);
      for (const q of list) { const h = q.line(p, d, best?.d ?? far); if (h && h.d < (best?.d ?? far)) best = h; }
      if (best && best.d >= max) best = { ...best, d: Math.max(0, max - 1e-3) };
      return best && A ? { ...best, t: this.turned(best.t, A) } : best;
    },
    near: (at, r, out) => {
      const A = this.inside ? null : this.arena(), mine: Target[] = [];
      if (!this.inside && !A) return;
      for (const q of this.targets()) q.near(A ? A.outTo(at, V()) : at, r, mine);
      out.push(...(A ? mine.map((t) => this.turned(t, A)) : mine));
    },
    noise: (at, loud) => { const A = this.inside ? null : this.arena(); if (this.inside || A) for (const q of this.targets()) q.noise?.(A ? A.outTo(at, V()) : at, loud); },
  };
  private targets(): Quarry[] { return [...(this.inside ? (this.inside.quarry ? [this.inside.quarry] : []) : [...this.all()].flatMap((l) => (l.quarry ? [l.quarry] : []))), this.c.touch.loose.quarry]; }
  /** The same target, spoken of in the arena's axes. */
  private turned(t: Target, A: GroundArena): Target {
    const at = V();
    return { key: t.key, r: t.r, get dead() { return t.dead; }, meek: t.meek, foe: t.foe, soul: t.soul, get mid() { return A.inTo(t.mid, at); }, blow: (b: Blow) => t.blow({ ...b, dir: A.outDir(b.dir, V()), at: A.outTo(b.at, V()) }) };
  }
  /** Anywhere on this list can be flown to. System space. */
  spots(): Mark[] { const b = this.body; return b ? [...this.near.slice(0, 8), ...this.others()].filter((s) => this.has(s, 'seen')).map((s) => this.on.mark(b, s)) : []; }
  private *others(): Iterable<Spot> { for (const l of this.layers) yield* l.listed?.() ?? []; }
  /** Those within sight of somebody out walking, nearest first, for the strip along the top. */
  get about(): readonly Spot[] { if (this.inside) return []; const more = [...this.others()]; if (!more.length) return this.near; const p = V().copy(this.c.near).normalize(); return [...this.near, ...more].sort((a, b) => a.dir.distanceToSquared(p) - b.dir.distanceToSquared(p)); }
}
/** What a site's mark is called. The world is part of it, since two worlds can have the same square. */
export const spotKey = (body: number, id: string) => `f${body}:${id}`;
/** Whether a mark is one of these. */
export const isSpot = (m: { key: string }) => { const c = m.key.charCodeAt(1); return m.key.charCodeAt(0) === 102 && c > 47 && c < 58; };
/** Level ground a little way off, for a ship to come down on. */
export function landing(s: Pick<Site, 'dir' | 'radius' | 'seed' | 'name'> & { kind?: string; turn?: number }, b: PlanetBody): CitySite {
  const [e, f] = tangents(s.dir), R = b.def.radius, p = V(), q = V(), H = (v: V3) => b.heightAt(v);
  let dir = s.dir.clone(), cost = Infinity, top = s.kind === 'harbour' ? 0 : Infinity;
  for (let i = 0; i < 32 || (s.kind === 'harbour' && i < 90 && cost === Infinity); i++) {
    // A harbour is come to from behind, where its gate is: anywhere else is a sea wall, or the sea.
    const port = s.kind === 'harbour', a = port ? Math.atan2(Math.cos(s.turn ?? 0), -Math.sin(s.turn ?? 0)) + (i % 2 ? -1 : 1) * i * 0.034 : i * 2.4, r = port ? s.radius * 0.8 + 20 + (i % 8) * 10 : s.radius + 45 + i * 3;
    p.copy(s.dir).multiplyScalar(R).addScaledVector(e, Math.cos(a) * r).addScaledVector(f, Math.sin(a) * r).normalize();
    const h = H(p);
    // Nowhere dry enough all round it: the highest there is, then.
    if (cost === Infinity && h > top) { top = h; dir = p.clone(); }
    if (b.def.ocean && h < (port ? 1.4 : 3)) continue;
    const k = [[9, 0], [-9, 0], [0, 9], [0, -9]].reduce((n, [x, y]) => n + Math.abs(H(q.copy(p).multiplyScalar(R).addScaledVector(e, x!).addScaledVector(f, y!).normalize()) - h), 0) + i * 0.05 + (port && h < 2.2 ? 3 : 0);
    if (k < cost) { cost = k; dir = p.clone(); }
  }
  return { index: -1, wild: true, seed: s.seed, name: s.name, faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h: b.heightAt(dir), face: { x: s.dir.x, y: s.dir.y, z: s.dir.z } };
}
export const itemName = (id: string) => ITEM[id]?.name ?? id;
