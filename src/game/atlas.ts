import * as THREE from 'three';
import type { PlanetBody } from '../render/planet';
import type { World } from '../render/world';
import { countrySights, isLot, lotKind, nearestLot, spotOf } from '../universe/countryfind';
import { nearest, notable, progress, work, type Progress, type Spot, type SpotKind } from '../universe/finder';
import { Sites, explorable } from '../universe/sites';
import { isStead, isSteadKind } from '../universe/steads';
import { grotAt, isGrot } from '../universe/underhollow';
import { countryOf } from './countryside';
import { rollOf } from './steads/roll';
import { BUILT } from './steads';
import { landing, spotKey } from './field';
import { flatSpot } from '../universe/capital/heights/addresses';
import type { Mark } from './flight';

const V = () => new THREE.Vector3();
interface Entry { mark: Mark; site: Spot; body: PlanetBody; /** Where the mark is in the planet's own axes. */ own: THREE.Vector3 }
const turn = new THREE.Matrix4();
interface Job { gen: Generator<void, unknown>; out?: unknown; done?: boolean; body?: PlanetBody }
export interface Found { key: string; site: Spot; body: PlanetBody }
/** How many places somebody can have asked after before the first is forgotten. */
const PICKED = 12;

/**
 * Knows what there is to find on every world of this system, whether or not anybody has been there: a few places each world is
 * known for, and the nearest of any kind when asked. Works in crumbs of a millisecond or so, never all at once.
 */
export class Gazetteer {
  private books = new Map<PlanetBody, Sites>();
  /** What a world is known for, by its seed. Kept from system to system, since it never changes. */
  private known = new Map<number, Spot[]>();
  private listed = new Map<PlanetBody, Entry[]>();
  private told = new Map<PlanetBody, readonly Spot[]>();
  private all = new Map<string, Entry>();
  private picked: string[] = [];
  private jobs: Job[] = [];
  private asked: Job | null = null;
  /** Something new is known. */
  onNews: () => void = () => {};

  constructor(private world: World, private field: { words(s: Spot, b: PlanetBody): readonly string[] | undefined }, private where: () => THREE.Vector3) {}

  /** Call after a system has loaded. */
  settle() {
    this.books.clear(); this.listed.clear(); this.told.clear(); this.all.clear();
    this.picked = []; this.asked = null;
    this.jobs = this.world.planets.filter((b) => b.terrain && (explorable(b.def) || b.def.prime)).map((b) => ({ gen: this.survey(b), body: b }));
  }
  /** A world that is not there any more. */
  drop(b: PlanetBody) {
    this.jobs = this.jobs.filter((j) => j.body !== b);
    for (const [k, e] of this.all) if (e.body === b) { this.all.delete(k); this.picked = this.picked.filter((q) => q !== k); }
    this.books.delete(b); this.listed.delete(b); this.told.delete(b);
  }
  private book(b: PlanetBody) {
    let s = this.books.get(b);
    if (!s) this.books.set(b, (s = new Sites(b.terrain!)));
    return s;
  }
  private entry(b: PlanetBody, site: Spot): Entry {
    const key = spotKey(b.def.id, site.id);
    let e = this.all.get(key);
    if (!e) {
      // Where to set a ship down takes a hundred and sixty looks at the ground, and there are hundreds of marks: looked for when somebody asks.
      let pad: ReturnType<typeof landing> | null = null; const mark: Mark = { key, name: site.name, kind: site.hint, pos: V(), radius: 0, body: b, get city() { return (pad ??= landing(site, b)); } };
      this.all.set(key, (e = { site, body: b, mark, own: V().copy(site.dir).multiplyScalar(b.def.radius + site.h + 10) }));
    }
    e.mark.pos.copy(e.own).applyQuaternion(b.quat).add(b.pos);
    return e;
  }
  private *survey(b: PlanetBody): Generator<void, void> {
    const seed = b.def.seed, list = this.known.get(seed) ?? [...(yield* notable(this.book(b))), ...(yield* countrySights(countryOf(b))), ...((yield* rollOf(b).read()).filter((s) => BUILT(s.kind)) as Spot[])], out: Entry[] = [];
    this.known.set(seed, list);
    if (this.known.size > 200) this.known.delete(this.known.keys().next().value!);
    for (const s of list) { yield; out.push(this.entry(b, s)); }
    this.listed.set(b, out); this.told.set(b, list);
    this.onNews();
  }
  private far(b: PlanetBody) { return b.pos.distanceTo(this.where()) - b.def.radius; }

  /** Gets on with it for so many milliseconds. */
  work(ms: number) {
    const end = performance.now() + ms;
    if (this.asked && work(this.asked, ms)) this.asked = null;
    while (this.jobs.length && performance.now() < end) {
      // Whichever world the player is nearest to goes first. A half-read book is put down for that without losing the place.
      let best = 0;
      for (let i = 1; i < this.jobs.length; i++) if (this.far(this.jobs[i]!.body!) < this.far(this.jobs[best]!.body!)) best = i;
      const j = this.jobs[best]!;
      if (!work(j, end - performance.now())) return;
      this.jobs.splice(this.jobs.indexOf(j), 1);
    }
  }
  /** Worlds still to be read. */
  get left() { return this.jobs.length; }
  get searching() { return !!this.asked; }
  /** Whether anybody is waiting: for an answer, or for what is on the world they are at. The rest can be read at leisure. */
  get pressing() { return !!this.asked || this.jobs.some((j) => this.far(j.body!) < 200e3); }

  /** The mark of a site. There is only ever one, so that it can be told from any other by looking. */
  mark(b: PlanetBody, s: Spot): Mark { return this.entry(b, s).mark; }
  of(m: { key: string }): Entry | null { return this.all.get(m.key) ?? null; }
  /** What a world is known for, or null while that is still being read. */
  on(b: PlanetBody): readonly Spot[] | null { return this.told.get(b) ?? null; }
  progress(e: { site: Spot; body: PlanetBody }): Progress { return progress(e.site.kind, this.field.words(e.site, e.body)); }
  /** Marks for everything on the list, and for what the player has asked after. Where they are this very moment. */
  marks(): Mark[] {
    const out = new Set<Mark>();
    // Hundreds of them, every frame: one turn for each world, and no looking up.
    for (const [b, l] of this.listed) { turn.makeRotationFromQuaternion(b.quat).setPosition(b.pos); for (const e of l) { e.mark.pos.copy(e.own).applyMatrix4(turn); out.add(e.mark); } }
    for (const k of this.picked) { const e = this.all.get(k); if (e) { e.mark.pos.copy(e.own).applyQuaternion(e.body.quat).add(e.body.pos); out.add(e.mark); } }
    return [...out];
  }
  /** Turns a key back into a place, on any world of this system, and keeps it on the list. */
  want(key: string): Mark | null {
    const [, id, cell] = /^f(\d+):(.+)$/.exec(key) ?? [], b = id && this.world.planets.find((q) => q.def.id === Number(id));
    if (!b || !b.terrain || !cell) return null; const flat = flatSpot(b.terrain, cell) as Spot | null; if (flat) { if (!this.picked.includes(key)) this.picked = [...this.picked, key].slice(-PICKED); return this.entry(b, flat).mark; }
    const home = isStead(cell) ? (rollOf(b).finish().find((q) => q.id === cell) as Spot | undefined) ?? null : null, lot = isLot(cell) ? countryOf(b).finish().byId(cell) : null, s = this.all.get(key)?.site ?? home ?? (isStead(cell) ? null : isGrot(cell) ? grotAt(countryOf(b).finish(), rollOf(b).finish(), cell) : isLot(cell) ? lot && spotOf(lot) : this.book(b).byId(cell));
    if (!s) return null;
    if (!this.picked.includes(key)) this.picked = [...this.picked, key].slice(-PICKED);
    return this.entry(b, s).mark;
  }
  /** Looks for the nearest of a kind: on one world, or on whichever has one, starting from where the player is. */
  find(kind: SpotKind, on: number | null, skip: (f: Found) => boolean, then: (f: Found | null) => void) {
    const list = this.world.planets.filter((b) => b.terrain && (explorable(b.def) || b.def.prime) && (on === null || b.def.id === on)).sort((a, b) => this.far(a) - this.far(b)), self = this;
    this.asked = { gen: (function* (): Generator<void, void> {
      for (const body of list) {
        const key = (s: Spot) => spotKey(body.def.id, s.id), from = body.toLocal(self.where(), V()).normalize(), no = (s: Spot) => skip({ key: key(s), site: s, body }), site = isSteadKind(kind) ? ([...(yield* rollOf(body).read())] as Spot[]).filter((s) => s.kind === kind && !no(s)).sort((x, y) => x.dir.distanceToSquared(from) - y.dir.distanceToSquared(from))[0] ?? null : lotKind(kind) ? yield* nearestLot(countryOf(body), from, kind, no) : yield* nearest(self.book(body), from, (k) => k === kind, no);
        if (!site) continue;
        yield;
        self.want(key(site));
        return then({ key: key(site), site, body });
      }
      then(null);
    })() };
  }
}
