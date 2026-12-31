import { clamp, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Faction, StationKind } from './civ';
import { distLy, encodeAddress, starsNear } from './galaxy';
import { generateSystem } from './system';
import type { StarRef, SystemDef } from './types';

/** What things cost and who wants them moved. Pure functions of a port, a clock and what the player did. */

export type GoodKind = 'raw' | 'made' | 'living' | 'fine' | 'hot';
export interface Good { id: string; name: string; base: number; kind: GoodKind; /** People who make the best of it. */ home: number; note: string; /** Factions that take it off you. */ banned: readonly number[] }
export const GOODS: readonly Good[] = [
  { id: 'ice', name: 'Raw ice', base: 22, kind: 'raw', home: -1, banned: [], note: 'Everybody needs it. Nobody boasts about it.' },
  { id: 'ore', name: 'Iron ore', base: 38, kind: 'raw', home: -1, banned: [], note: 'Heavy, honest, slightly red.' },
  { id: 'he3', name: 'Helium-3', base: 84, kind: 'raw', home: -1, banned: [], note: 'Reactor fuel, skimmed off gas giants.' },
  { id: 'scrap', name: 'Salvage', base: 56, kind: 'raw', home: 2, banned: [], note: 'Parts of something. Do not ask what.' },
  { id: 'grain', name: 'Grain', base: 44, kind: 'living', home: 4, banned: [], note: 'Feeds cities. Smells of summer.' },
  { id: 'fruit', name: 'House fruit', base: 128, kind: 'living', home: 4, banned: [], note: 'Grown by the Verdant Houses. Bruises easily.' },
  { id: 'tea', name: 'Spiced tea', base: 112, kind: 'fine', home: 0, banned: [], note: 'The Compact runs on it.' },
  { id: 'parts', name: 'Machine parts', base: 146, kind: 'made', home: 2, banned: [], note: 'Refitted by people who care.' },
  { id: 'meds', name: 'Medicine', base: 235, kind: 'made', home: 1, banned: [], note: 'Sealed, signed and signed again.' },
  { id: 'optics', name: 'Precision optics', base: 330, kind: 'made', home: 1, banned: [], note: 'Do not drop.' },
  { id: 'charts', name: 'Star charts', base: 270, kind: 'fine', home: 0, banned: [], note: 'Accurate to within one legend.' },
  { id: 'glass', name: 'Memory glass', base: 520, kind: 'fine', home: 3, banned: [], note: 'Sings when you carry it.' },
  { id: 'relics', name: 'Monolith shards', base: 640, kind: 'hot', home: 3, banned: [0, 1, 4, 5], note: 'Chipping one off is a crime nearly everywhere.' },
  { id: 'cores', name: 'Unlicensed AI cores', base: 880, kind: 'hot', home: 2, banned: [0, 1, 3, 5], note: 'Awake, some of them. Be polite.' },
  { id: 'spores', name: 'Dream spores', base: 410, kind: 'hot', home: 4, banned: [0, 1, 2, 5], note: 'One breath and you remember somebody else’s holiday.' },
];
export const GOOD = Object.fromEntries(GOODS.map((g) => [g.id, g])) as Record<string, Good>;

export type PortKind = StationKind | 'city' | 'world';
/** Anywhere with a landing pad and a till. */
export interface Port {
  /** Permanent: star address and key. */
  id: string;
  /** Matches the target key in the system: s0, c3-1, p2. */
  key: string;
  star: string; system: string; pos: Vec3;
  name: string; faction: number; seed: number; kind: PortKind;
  /** People living there. */
  souls: number;
}

const portOf = (star: StarRef, key: string, name: string, faction: number, seed: number, kind: PortKind, size: number): Port =>
  ({ id: `${encodeAddress(star)}/${key}`, key, star: encodeAddress(star), system: star.name, pos: star.pos, name, faction, seed, kind, souls: Math.round((size * (0.6 + (seed % 97) / 97)) / 10) * 10 });

/** Ports that can be known without landing anywhere. Cities depend on real ground, so callers add those. */
export function stationPorts(sys: SystemDef): Port[] {
  const out = sys.civ.stations.map((s) => portOf(sys.star, s.id, s.name, s.faction, s.seed, s.kind, { ring: 14_000, spindle: 5200, yard: 3400, spire: 6800 }[s.kind]));
  if (sys.civ.faction) for (const p of sys.planets) if (p.type === 'city') out.push(portOf(sys.star, `p${p.id}`, p.name, sys.civ.faction.id, p.seed, 'world', 9e9));
  return out;
}
export const cityPort = (star: StarRef, key: string, c: { name: string; faction: number; owner?: number; seed: number; radius: number }): Port =>
  portOf(star, key, c.name, c.owner ?? c.faction, c.seed, 'city', c.radius ** 2 * 0.12);

export interface Neighbour { star: StarRef; ly: number; faction: Faction; capital: boolean; ports: Port[]; cities: number }
/** The nearest systems with somewhere to dock. */
export function neighbours(from: StarRef, want = 8): Neighbour[] {
  const out: Neighbour[] = [];
  const near = starsNear(from.pos, 42).filter((s) => s.seed !== from.seed).map((s) => ({ s, ly: distLy(s.pos, from.pos) })).sort((a, b) => a.ly - b.ly);
  for (const { s, ly } of near.slice(0, 90)) {
    const sys = generateSystem(s), ports = stationPorts(sys);
    if (ports.length && sys.civ.faction) out.push({ star: s, ly, faction: sys.civ.faction, capital: sys.civ.capital, ports, cities: sys.planets.reduce((n, p) => n + p.cities.length, 0) });
    if (out.length >= want) break;
  }
  return out;
}

// ---- Prices

/** What the player's own trading has done to a price. Fades with time. */
export interface Glut { n: number; t: number }
const HALF = 1200, STEP = 0.011;
export const glutNow = (g: Glut | undefined, clock: number) => (g ? g.n * Math.pow(0.5, Math.max(0, clock - g.t) / HALF) : 0);

/** 1 is the going rate. Low where it is made, high where it is missed. */
function taste(p: Port, g: Good): number {
  const r = new Rng(hash32(p.seed, hash32(0x60d, GOODS.indexOf(g))));
  const lean: Partial<Record<GoodKind, number>> = p.kind === 'yard' ? { raw: 0.35, made: -0.35 } : p.kind === 'city' ? { living: -0.25, made: 0.2, fine: 0.15 } : p.kind === 'world' ? { raw: 0.4, living: 0.4, fine: -0.15 } : p.kind === 'spindle' ? { raw: -0.4 } : {};
  const x = r.range(-1, 1) + (lean[g.kind] ?? 0) + (g.home < 0 ? 0 : g.home === p.faction ? -0.45 : 0.3);
  return x < -0.3 ? clamp(0.86 + (x + 0.3) * 0.28, 0.58, 0.86) : x > 0.3 ? clamp(1.12 + (x - 0.3) * 0.5, 1.12, 1.75) : 0.95 + x * 0.2;
}
/** Hot goods change hands only where somebody has a back room. */
export const backRoom = (p: Port) => p.faction === 2 || new Rng(hash32(p.seed, 0xbac)).chance(p.kind === 'world' ? 1 : 0.5);
export const deals = (p: Port, g: Good) => g.kind !== 'hot' || backRoom(p);

export function midPrice(p: Port, g: Good, clock: number, glut = 0): number {
  const ph = (hash32(p.seed, g.base) % 6283) / 1000;
  return g.base * taste(p, g) * (1 + 0.07 * Math.sin(clock / 430 + ph)) * clamp(1 - glut * STEP, 0.35, 2.2);
}
/** Total for `n` units, moving the price as it goes. `edge` is the player's bargaining, 0 to about 0.05. */
export function quote(p: Port, g: Good, n: number, buy: boolean, clock: number, glut = 0, edge = 0): number {
  const mid = midPrice(p, g, clock, glut + (buy ? -n : n) / 2);
  return Math.max(1, Math.round(mid * n * (buy ? 1.06 - edge : 0.94 + edge)));
}
export function stockOf(p: Port, g: Good, glut = 0): number {
  if (!deals(p, g)) return 0;
  const t = taste(p, g), r = new Rng(hash32(p.seed, hash32(0x570c, g.base)));
  const n = t < 0.9 ? r.int(60, 150) : t > 1.1 ? r.int(0, 6) : r.int(10, 40);
  return Math.max(0, Math.round((g.kind === 'hot' ? n * 0.3 : n) + Math.min(glut, 40)));
}

// ---- Work

export type JobKind = 'freight' | 'urgent' | 'people' | 'quiet';
export interface Job {
  id: string; kind: JobKind; what: string; units: number; pay: number; hot: boolean;
  from: string; faction: number;
  to: { id: string; key: string; star: string; name: string; system: string };
  ly: number;
  /** Seconds allowed, 0 for no hurry. */
  limit: number;
  /** Clock time it is due, once taken. */
  due: number;
  /** Only for members of this group, or -1. */
  group: number;
}
const WHAT: Record<JobKind, readonly string[]> = {
  freight: ['pump housings', 'school desks', 'lamp oil', 'winter coats', 'bottled air', 'roof tiles', 'a dismantled theatre', 'seed potatoes', 'spare doors', 'library books', 'noodles', 'gravity mats'],
  urgent: ['a heart, on ice', 'court papers', 'antivenom', 'a wedding cake', 'a queen bee', 'the last page of a novel', 'reactor seals'],
  people: ['a choir on tour', 'a family moving house', 'two surveyors who are not speaking', 'a retired admiral', 'a class of students', 'a chess club', 'somebody’s grandmother'],
  quiet: ['a crate that ticks', 'unmarked cases', 'a statue nobody has reported missing', 'warm luggage', 'forty identical violins', 'a sealed drum, do not tilt'],
};
export const EPOCH = 900;

/** The board at a port. Changes every quarter of an hour of play. */
export function jobsAt(p: Port, clock: number, local: Port[], far: Neighbour[], group = -1): Job[] {
  const e = Math.floor(clock / EPOCH), rng = new Rng(hash32(p.seed, e + 0x10b)), out: Job[] = [];
  const here = local.filter((q) => q.id !== p.id), away = far.flatMap((n) => n.ports.map((q) => ({ q, ly: n.ly })));
  if (!here.length && !away.length) return out;
  const n = 5 + (p.kind === 'world' ? 2 : 0), extra = group < 0 ? 0 : 2;
  for (let i = 0; i < n + extra; i++) {
    const house = i >= n;
    const kind: JobKind = house ? (group === 5 ? 'quiet' : rng.pick(['freight', 'urgent', 'people'] as const)) : i === n - 1 && backRoom(p) ? 'quiet' : rng.weighted([['freight', 5], ['urgent', 2], ['people', 2.4]] as const);
    // The first few stay in the system, so there is always something small to do.
    const near = here.length && (i < 2 || !away.length || rng.chance(0.3)), t = near ? { q: rng.pick(here), ly: 0 } : away.length ? rng.pick(away) : { q: rng.pick(here), ly: 0 };
    // The first job always fits a small hold.
    const units = kind === 'freight' ? (i === 0 ? rng.int(4, 10) : rng.int(6, 40)) : kind === 'quiet' ? rng.int(3, 10) : kind === 'people' ? rng.int(2, 8) : rng.int(1, 3);
    const trip = 160 + (t.ly ? 380 + t.ly * 16 : 0), rate = { freight: 1 + units * 0.07, urgent: 1.9, people: 1.2 + units * 0.06, quiet: 2.4 + units * 0.12 }[kind];
    out.push({
      id: `${p.id}#${e}.${i}`, kind, what: rng.pick(WHAT[kind]), units, pay: Math.round((trip * rate * rng.range(0.85, 1.2) * (house ? 1.45 : 1)) / 10) * 10, hot: kind === 'quiet',
      from: p.name, faction: p.faction, to: { id: t.q.id, key: t.q.key, star: t.q.star, name: t.q.name, system: t.q.system }, ly: t.ly,
      limit: kind === 'urgent' ? (t.ly ? 600 : 360) : 0, due: 0, group: house ? group : -1,
    });
  }
  return out;
}

// ---- Groups

export interface Group { id: number; name: string; faction: number; blurb: string; perk: string }
export const GROUPS: readonly Group[] = [
  { id: 0, name: 'The Lamplighters', faction: 0, blurb: 'Compact freight crews. They keep the route beacons lit and the schedules loose.', perk: 'Freight contracts pay 20% more' },
  { id: 1, name: 'Assembly Packet Service', faction: 1, blurb: 'Letters, passengers and organs, on time. There is a uniform. It is optional.', perk: 'Passengers and urgent deliveries pay 25% more' },
  { id: 2, name: 'Breakers’ Union', faction: 2, blurb: 'Rustwake shipbreakers. They will fit anything to anything.', perk: 'Ship fittings cost 30% less' },
  { id: 3, name: 'The Long Listening', faction: 3, blurb: 'Choir members who overhear every market at once and find it soothing.', perk: 'See prices in neighbouring systems' },
  { id: 4, name: 'The Rootstock', faction: 4, blurb: 'Verdant growers who would like the galaxy to eat better.', perk: 'Grain and fruit sell for 15% more' },
  { id: 5, name: 'The Quiet Road', faction: -1, blurb: 'There is no such organisation. It meets on Thursdays.', perk: 'Smuggling pays 25% more, and patrols stop you half as often' },
];
export const RANKS = ['Newcomer', 'Regular', 'Officer', 'Keeper'] as const;
export const rankOf = (done: number) => (done >= 15 ? 3 : done >= 8 ? 2 : done >= 3 ? 1 : 0);
/** How much stronger a perk is at a rank. */
export const reach = (done: number) => 1 + rankOf(done) * 0.25;

// ---- The ship

export const HOLDS = [{ units: 16, cost: 0 }, { units: 28, cost: 2400 }, { units: 48, cost: 8500 }, { units: 90, cost: 28_000 }, { units: 160, cost: 85_000 }] as const;
export const LOCKERS = [{ units: 0, cost: 0 }, { units: 6, cost: 3200 }, { units: 14, cost: 14_000 }, { units: 30, cost: 46_000 }] as const;
export const standingName = (s: number) => (s <= -40 ? 'Unwelcome' : s < -8 ? 'Distrusted' : s < 8 ? 'Stranger' : s < 25 ? 'Known' : s < 60 ? 'Trusted' : 'Old friend');
