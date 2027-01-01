import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import { City } from '../render/city';
import { Bazaar } from '../render/bazaar';
import type { PlanetBody } from '../render/planet';
import type { Deck } from '../render/flagship';
import { Station } from '../render/station';
import { Traffic, type Contact } from '../render/traffic';
import type { World } from '../render/world';
import { FACTIONS, capitalStars, type StationKind } from '../universe/civ';
import { distLy } from '../universe/galaxy';
import { knownFor } from '../universe/civic/known';
import { cityPort, stationPorts, type Port } from '../universe/trade';
import { typeLabel } from '../universe/system';
import type { Mark } from './flight';
import type { Footing } from './footing';
import type { Post } from '../universe/keepers';
import { People, type Company, type Guest, type Path } from './people';

export const STATION_LABEL: Record<StationKind | 'flagship', string> = { flagship: 'Command ship', ring: 'Wheel station', spindle: 'Spindle station', yard: 'Shipyard', spire: 'Spire' };
const FREE = ['Hello! A real person. Or close enough.', 'Nobody has said a word on this channel in nine years. I had a speech ready and now I have lost it.', 'Prospecting. Do not follow me. Or do, it is quiet out here.'];

const OWN = ['With you, Captain. Beside you, more accurately. It is hard to be with something that size.', 'Escort here. Nothing to report. Nothing usually comes this close twice.', 'We heard. We are not going to talk about it. Holding position.'];

/** Everyone who lives in the current system: stations, ships, cities and the people in them. */
export class Locals {
  stations: Station[] = [];
  /** The player's own command ship and its mark, when it is here. */
  flag: { deck: Deck; mark: Mark; company: () => Company | null } | null = null;
  /** Somebody else's ship with the player's alongside. `crew` is how many are up and about and pleased to see visitors. */
  prize: { deck: Deck; contact: Contact; crew: number } | null = null;
  /** The inside of the player's own ship, or of somewhere stranger, while they are in it. */
  room: Deck | null = null;
  /** People with something to say, for whoever walks in. */
  guests: () => Guest[] = () => [];
  /** Those with a place of their own in the part of town the player is near, and where else there is to walk. */
  readonly regulars: Guest[] = [];
  byways: (() => Path[]) | null = null;
  /** The market on the landing field. */
  bazaar: Bazaar | null = null;
  /** The player's own colony underfoot: who walks where, and who minds the shop. */
  home: { body: PlanetBody; walks(): Path[]; company(): Company; posts: Post<THREE.Vector3>[]; count(): number; /** Whether the player is anywhere near it. */ near(): boolean; seed: number; faction: number } | null = null;
  /** Battles, bounties and worse. */
  extra: Mark[] = [];
  traffic: Traffic | null = null;
  city: City | null = null;
  people: People | null = null;
  /** Planets first, then stations, then cities. */
  private fixed: Mark[] = [];
  /** Everything worth pointing at just now. */
  get marks(): readonly Mark[] {
    // Asked for half a dozen times a frame, and put together once.
    const f = this.flag?.mark ?? null, l = this.last; if (l.fixed !== this.fixed || l.n !== this.fixed.length || l.flag !== f || l.extra !== this.extra) this.last = { fixed: this.fixed, n: this.fixed.length, flag: f, extra: this.extra, all: [...this.fixed, ...(f ? [f] : []), ...this.extra] };
    return this.last.all;
  }
  private last: { fixed: Mark[]; n: number; flag: Mark | null; extra: Mark[]; all: Mark[] } = { fixed: [], n: -1, flag: null, extra: [], all: [] };
  /** Everything with a hall to fly into. */
  get decks(): Deck[] { return [...(this.room ? [this.room] : []), ...this.stations, ...(this.flag ? [this.flag.deck] : []), ...(this.prize ? [this.prize.deck] : [])]; }
  /** Those with a way in for ships. */
  get halls(): Deck[] { return this.flag ? [...this.stations, this.flag.deck] : this.stations; }
  /** Everywhere in this system with a pad and a till. Keys match the marks. */
  ports: Port[] = [];
  private cityMarks: Mark[] = [];

  constructor(private world: World) {}

  /** Call after the world has loaded a system. */
  settle() {
    this.leave();
    const w = this.world;
    this.stations = w.sys.civ.stations.map((d) => new Station(w, d));
    this.traffic = new Traffic(w, this.stations);
    this.fixed = w.planets.map((b) => ({ key: `p${b.def.id}`, name: b.def.name, kind: typeLabel(b.def), pos: b.pos, radius: b.def.radius, body: b }));
    for (const s of this.stations) this.fixed.push({ key: s.def.id, name: s.def.name, kind: `${FACTIONS[s.def.faction]!.short} ${STATION_LABEL[s.def.kind].toLowerCase()}`, pos: s.pos, radius: s.radius, body: w.planets[s.def.planet]!, station: s });
    this.cityMarks = w.planets.flatMap((b) => (b.terrain?.cities ?? []).map((c) => ({ key: `c${b.def.id}-${c.index}`, name: c.name, kind: `${FACTIONS[c.owner ?? c.faction]!.short} ${knownFor(c).label.toLowerCase()}`, pos: new THREE.Vector3(), radius: 0, body: b, city: c })));
    this.fixed.push(...this.cityMarks);
    this.ports = [...stationPorts(w.sys), ...this.cityMarks.map((m) => cityPort(w.sys.star, m.key, m.city!))];
  }

  /** The same places under new owners. */
  rename() {
    const w = this.world;
    for (const m of this.fixed) {
      if (m.station) m.kind = `${FACTIONS[m.station.def.faction]!.short} ${STATION_LABEL[m.station.def.kind].toLowerCase()}`;
      if (m.city) { m.city.owner = w.sys.civ.faction?.id ?? m.city.faction; m.kind = `${FACTIONS[m.city.owner]!.short} ${knownFor(m.city).label.toLowerCase()}`; }
    }
    this.ports = [...stationPorts(w.sys), ...this.cityMarks.map((m) => cityPort(w.sys.star, m.key, m.city!))];
  }

  portOf(m: Mark) {
    return this.ports.find((p) => p.key === m.key) ?? null;
  }

  update(dt: number, time: number, player: THREE.Vector3, vel: THREE.Vector3, cam: THREE.Vector3) {
    for (const m of this.cityMarks) m.pos.set(m.city!.x, m.city!.y, m.city!.z).multiplyScalar(m.body.def.radius + m.city!.h).applyQuaternion(m.body.quat).add(m.body.pos);
    this.traffic?.update(dt, time, player, vel);
    if (this.prize) {
      this.prize.deck.pos.copy(this.prize.contact.pos);
      this.prize.deck.quat.copy(this.prize.contact.quat);
    }
    for (const s of this.decks) s.update(dt, time, cam);
    const z = this.bazaar;
    if (!z) return;
    z.update(dt, time, cam);
    if (z.body.toLocal(player, at).distanceTo(z.pos) > 4000) this.packUp();
  }

  /** Sets up shop beside a ship that has come down in town. `ship` in planet axes. */
  trade(body: PlanetBody, ship: THREE.Vector3, town: { index: number; faction: number } | null, clear: number) {
    const l = at.copy(ship).normalize(), pad = this.city?.body === body ? this.city.layout.pad(l.x, l.y, l.z, 260) : null;
    if (!pad) return this.packUp();
    const spot = l.set(...pad.dir).multiplyScalar(body.def.radius + pad.h);
    if (this.bazaar && this.spot.distanceTo(spot) < 5) return;
    this.packUp();
    this.spot.copy(spot);
    this.house = hash32(body.def.seed, (town?.index ?? 0) + 11, town ? 0 : Math.round(spot.x), town ? 0 : Math.round(spot.z));
    this.bazaar = new Bazaar(this.world, body, pad, { faction: town?.faction ?? this.city!.faction.id, seed: this.house, clear, roof: (x, y, z) => this.city?.layout.roof(x, y, z) ?? -Infinity });
  }
  private spot = new THREE.Vector3();
  private house = 0;
  packUp() {
    this.bazaar?.dispose();
    this.bazaar = null;
  }

  near(body: PlanetBody) {
    this.far();
    this.city = new City(this.world, body);
  }
  far() {
    this.packUp();
    this.city?.dispose();
    this.city = null;
  }

  /** Brings out whoever is about when the player sets foot somewhere. */
  meet(on: Footing) {
    this.part();
    if (on.station) {
      if (on.station === this.room) return;
      const own = on.station === this.flag?.deck, prize = on.station === this.prize?.deck;
      if (prize && !this.prize!.crew) return;
      const paths: Path[] = on.station.walks.map((w) => ({ pos: w.pos, dir: w.dir, length: w.length, post: w.post, sit: w.sit }));
      this.people = new People(this.world, on, on.station.def.faction, () => paths, own ? ((on.station as { citadel?: boolean }).citadel ? 300 : 230) : prize ? this.prize!.crew : 140, on.station.def.seed, own ? this.flag!.company() : null, on.station.posts ?? null, undefined, own || prize ? [] : this.guests());
      return;
    }
    const b = on.body!, city = this.city, home = this.home;
    if (home?.body === b && (home.near() || !city || city.layout.empty)) {
      // The list of counters is the colony's own, so a stall that opens gets its keeper there and then.
      this.people = new People(this.world, on, home.faction, () => home.walks(), 70, home.seed, home.company(), home.posts, home.seed);
      this.crowded = true;
      this.people.refresh(home.count());
      return;
    }
    if (!city || !b.terrain || (!b.terrain.cityWorld && !b.terrain.cities.length)) return;
    this.people = new People(this.world, on, city.faction.id, () => this.byways?.() ?? [], Math.round({ low: 300, medium: 400, high: 480 }[this.world.quality] * this.world.lean), b.def.seed, null, this.bazaar?.body === b ? this.bazaar.posts : null, this.house, this.bazaar?.body === b ? this.guests() : [], this.regulars, city.layout);
  }
  /** Somebody has moved in, or something has been built. */
  refresh() { if (this.home && this.people && this.crowded) this.people.refresh(this.home.count()); }
  private crowded = false;
  part() {
    this.crowded = false;
    this.people?.dispose();
    this.people = null;
  }

  /** The best thing to hail: close, and near the middle of the view. Whatever it was a moment ago has the edge. */
  hailable(from: THREE.Vector3, look: THREE.Vector3, was: Contact | null = null): { name: string; kind: string; faction: number; contact?: Contact } | null {
    let best: { name: string; kind: string; faction: number; contact?: Contact } | null = null, score = Infinity;
    const to = new THREE.Vector3();
    const weigh = (p: THREE.Vector3, r: number, reach: number, less: number, make: () => NonNullable<typeof best>) => {
      const d = to.copy(p).sub(from).length();
      if (d - r > reach) return;
      const off = Math.acos(Math.min(1, Math.max(-1, to.dot(look) / d)));
      const s = off * 3 + d / reach - less;
      if (off < 0.7 && s < score) {
        score = s;
        best = make();
      }
    };
    for (const c of this.traffic?.contacts ?? []) weigh(c.pos, c.radius, 15_000, c === was ? 0.15 : 0, () => ({ name: c.name, kind: c.kind, faction: c.faction, contact: c }));
    for (const s of this.stations) weigh(s.pos, s.radius, 30_000, 0, () => ({ name: s.def.name, kind: STATION_LABEL[s.def.kind], faction: s.def.faction }));
    return best;
  }
  answer(faction: number, name: string, times: number): string {
    const lines = faction === -2 ? OWN : FACTIONS[faction]?.hails ?? FREE;
    let h = 0;
    for (let i = 0; i < name.length; i++) h = hash32(h, name.charCodeAt(i));
    return lines[(new Rng(h).int(0, 99) + times) % lines.length]!;
  }

  /** The nearest capital that is not this one, for people giving directions. */
  rumour() {
    const here = this.world.sys.star;
    return capitalStars().filter((c) => c.star.seed !== here.seed).sort((a, b) => distLy(a.star.pos, here.pos) - distLy(b.star.pos, here.pos))[0]!;
  }

  leave() {
    this.part();
    this.far();
    this.traffic?.dispose();
    this.traffic = null;
    for (const s of this.stations) s.dispose();
    this.stations = [];
    this.prize?.deck.dispose();
    this.prize = null;
    this.fixed = [];
    this.extra = [];
    this.ports = [];
  }
}
const at = new THREE.Vector3();
