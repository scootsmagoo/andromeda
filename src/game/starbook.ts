import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import { knownFor } from '../universe/civic/known';
import { temperOf, type Purpose } from '../universe/character';
import { leans } from '../universe/citylook';
import { capitalStars, holdAt, type Faction } from '../universe/civ';
import { lotKind, nearestLot } from '../universe/countryfind';
import { enrol, isSteadKind } from '../universe/steads';
import { nearest, work, type Spot, type SpotKind } from '../universe/finder';
import { SECTOR, distLy, encodeAddress, getStar, sectorCount } from '../universe/galaxy';
import { Country } from '../universe/outskirts';
import { Sites, explorable, type Site } from '../universe/sites';
import { generateSystem } from '../universe/system';
import { Terrain } from '../universe/terrain';
import { cityPort, stationPorts, type Port } from '../universe/trade';
import type { PlanetDef, StarRef, SystemDef } from '../universe/types';
import { PLACES } from './places';

/** A town in some other system: everything a list wants to say about it without anybody having been there. */
export interface TownNote { port: Port; planet: PlanetDef; /** Null for a world that is one city from pole to pole. */ purpose: Purpose | null }
export interface StarNote { star: StarRef; address: string; ly: number; sys: SystemDef; towns: TownNote[]; stations: Port[] }
/** What can be asked for: a kind of town, somewhere to dock, or anything that stands on the ground. */
export type Quarry = { town: Purpose | 'any' | 'world' } | { dock: true } | { site: SpotKind };
export interface Hit { id: string; note: StarNote; key: string; town?: TownNote; dock?: Port; site?: Spot; planet?: PlanetDef }

/** Lists stop at this many towns and this many stars; a search goes on until it finds something or has read this many systems. */
const TOWNS = 40, STARS = 40, FAR = { town: 1500, site: 160 }, REACH = 160;
const up = new THREE.Vector3(1, 0, 0);

/** Every star round a point, nearest first, as far as `reach` light years. Rests with `null` between handfuls. */
export function* outward(from: Vec3, reach = REACH): Generator<StarRef | null, void> {
  const c = from.map((v) => Math.floor(v / SECTOR)) as unknown as Vec3, edge = Math.min(...from.map((v) => Math.min(v - Math.floor(v / SECTOR) * SECTOR, (Math.floor(v / SECTOR) + 1) * SECTOR - v)));
  let bag: { s: StarRef; d: number }[] = [], n = 0;
  for (let q = 0; q * SECTOR <= reach; q++) {
    for (let x = -q; x <= q; x++) for (let y = -q; y <= q; y++) for (let z = -q; z <= q; z++) {
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== q) { z = Math.max(z, q - 1); continue; }
      const X = c[0] + x, Y = c[1] + y, Z = c[2] + z;
      for (let i = 0, k = sectorCount(X, Y, Z); i < k; i++) { const s = getStar(X, Y, Z, i); if (s) bag.push({ s, d: distLy(s.pos, from) }); }
      if (!(++n % 12)) yield null;
    }
    // Nothing in a shell not yet read can be nearer than its inner wall.
    const sure = q * SECTOR + edge, ready = bag.filter((b) => b.d <= sure).sort((a, b) => a.d - b.d);
    bag = bag.filter((b) => b.d > sure);
    for (const b of ready) yield b.s;
  }
}
/** The nearest point where anybody has settled, or anybody who will `do`. The point itself, if they have settled there. */
export function* settledNear(p: Vec3, will: (f: Faction) => boolean = () => true): Generator<null, Vec3 | null> {
  const holds = (q: Vec3, least: number) => { const h = holdAt(q); return h.strength > least && will(h.faction!); };
  if (holds(p, 0)) return p;
  for (let r = 250, n = 0; r < 160_000; r += Math.max(250, r * 0.02)) for (let i = 0, k = Math.max(24, Math.ceil(r / 80)); i < k; i++) {
    const a = (i / k) * Math.PI * 2, q: Vec3 = [p[0] + Math.cos(a) * r, 0, p[2] + Math.sin(a) * r];
    if (holds(q, 0.1)) return q;
    if (!(++n % 200)) yield null;
  }
  return null;
}
export function read(star: StarRef, from: Vec3): StarNote {
  const sys = generateSystem(star), towns: TownNote[] = [];
  for (const planet of sys.planets) for (const c of planet.cities.length && explorable(planet) ? new Terrain(planet).cities : []) towns.push({ port: cityPort(star, `c${planet.id}-${c.index}`, c), planet, purpose: knownFor(c).id });
  const ports = stationPorts(sys);
  for (const port of ports) if (port.kind === 'world') towns.push({ port, planet: sys.planets.find((p) => `p${p.id}` === port.key)!, purpose: null });
  return { star, address: encodeAddress(star), ly: distLy(star.pos, from), sys, towns, stations: ports.filter((p) => p.kind !== 'world') };
}

/** What lies in other systems, nearest first, read a crumb at a time and only once somebody asks. */
export class Starbook {
  /** The nearest systems of all, and the nearest with anybody living in them. */
  near: StarNote[] = []; settled: StarNote[] = [];
  home: StarRef | null = null;
  private notes = new Map<number, StarNote>();
  private job: { gen: Generator<unknown, void> } | null = null; private asked: { gen: Generator<unknown, void> } | null = null;
  onNews: () => void = () => {};
  /** `over` says whether a place has been dealt with already. */
  constructor(private over: (address: string, planet: number, s: Spot) => boolean = () => false) {}

  /** Call with the star the player is at. Nothing is read until `open`. */
  settle(home: StarRef) { this.home = home; this.near = []; this.settled = []; this.notes.clear(); this.job = this.asked = null; }
  /** Starts on the lists, if nobody has. */
  open() { if (this.home && !this.job) this.job = { gen: this.listing() }; }
  get reading() { return !!this.job && !(this.job as { done?: boolean }).done; }
  get searching() { return !!this.asked; }
  work(ms: number) {
    const end = performance.now() + ms, a = this.asked;
    if (a && work(a as { gen: Generator<unknown, void> } as never, ms) && this.asked === a) this.asked = null;
    if (this.reading && performance.now() < end) work(this.job as never, end - performance.now());
  }
  private note(s: StarRef) { let n = this.notes.get(s.seed); if (!n) this.notes.set(s.seed, (n = read(s, this.home!.pos))); return n; }
  private *stars(from: Vec3) { for (const s of outward(from)) if (!s) yield null; else if (s.seed !== this.home!.seed) yield s; }
  private *listing(): Generator<unknown, void> {
    for (const s of this.stars(this.home!.pos)) { yield; if (!s) continue; this.near.push(this.note(s)); if (this.near.length >= STARS) break; }
    this.onNews();
    const at = yield* settledNear(this.home!.pos); let n = 0;
    if (at) for (const s of this.stars(at)) { yield; if (!s || holdAt(s.pos).strength <= 0) continue; const t = this.note(s); if (!t.sys.civ.faction) continue; this.settled.push(t); if ((n += t.towns.length) >= TOWNS) break; }
    this.settled.sort((a, b) => a.ly - b.ly);
    this.onNews();
  }
  /** The nearest of something in any system but this one, not counting `skip`. */
  find(q: Quarry, skip: readonly string[], then: (h: Hit | null) => void) {
    const self = this, no = new Set(skip);
    this.asked = { gen: (function* (): Generator<unknown, void> {
      // Not every people builds every kind of town, so it may be a neighbour of a neighbour who has one. Whole-world cities are few enough to be known by name.
      const land = 'site' in q && q.site !== 'hamlet' && q.site !== 'stop', town = 'town' in q ? q.town : null, from = self.home!.pos, at = land || town === 'world' ? from : yield* settledNear(from, town && town !== 'any' ? (f) => leans(f.style, temperOf(town as Purpose)) : undefined);
      let n = 0; const got: Hit[] = [], best = () => got.sort((a, b) => a.note.ly - b.note.ly)[0]!;
      if (at) for (const s of town === 'world' ? capitalStars().map((c) => c.star).filter((c) => c.seed !== self.home!.seed).sort((a, b) => distLy(a.pos, from) - distLy(b.pos, from)) : self.stars(at)) {
        yield;
        if (!s || (!land && holdAt(s.pos).strength <= 0)) continue;
        // Started from the edge of somebody's space, the first one read need not be the nearest to the player: turn over a tableful, then choose.
        if (got.length && (at === from || n % 60 === 0)) return then(best());
        if (++n > (land ? FAR.site : FAR.town)) break;
        // Lists keep their notes; a long search does not fill the shelf with everything it has turned over.
        const note = self.notes.get(s.seed) ?? read(s, self.home!.pos), hit = (key: string, more: Partial<Hit>): Hit => ({ id: `${note.address}/${key}`, note, key, ...more });
        if ('town' in q) for (const t of note.towns) { const h = hit(t.port.key, { town: t, planet: t.planet }); if (!no.has(h.id) && (q.town === 'any' || (q.town === 'world' ? !t.purpose : t.purpose === q.town))) { got.push(h); break; } }
        if ('dock' in q) for (const p of note.stations) { const h = hit(p.key, { dock: p }); if (!no.has(h.id)) { got.push(h); break; } }
        if ('site' in q) for (const p of note.sys.planets) {
          if (!explorable(p)) continue;
          const T = new Terrain(p), key = (x: Spot) => `f${p.id}:${x.id}`, pass = (x: Spot) => no.has(`${note.address}/${key(x)}`) || self.over(note.address, p.id, x);
          yield;
          const x: Spot | null = isSteadKind(q.site) ? ((yield* enrol(new Country(T, new Sites(T, Object.keys(PLACES) as Site['kind'][]), true))) as Spot[]).find((s) => s.kind === q.site && !pass(s)) ?? null : lotKind(q.site) ? yield* nearestLot(new Country(T, new Sites(T, Object.keys(PLACES) as Site['kind'][]), true), up, q.site, pass) : yield* nearest(new Sites(T), up, (k) => k === q.site, pass);
          if (x) { got.push(hit(key(x), { site: x, planet: p })); break; }
        }
      }
      then(got.length ? best() : null);
    })() };
  }
}
