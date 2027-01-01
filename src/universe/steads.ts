import * as THREE from 'three';
import { clamp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { deepName } from './delvesort';
import { tangents } from '../render/life-mesh';
import { marvelAt, marvelName } from './marvels';
import { properName } from './names';
import { PEOPLE_IDS, type PeopleId } from './peoples';
import { explorable, type Site } from './sites';
import type { Country } from './outskirts';
import type { CitySite, Terrain } from './terrain';
import { metropole, type PlotAt } from './capital';
import { CityLayout } from './citylayout';
import type { PlanetDef, PlanetType } from './types';

/**
 * The roll of a world: every village, harbour, moon base, lost city and other big thing on it, each with a name and a place. Unlike
 * `Sites`, which go on for ever a square at a time, there is a fixed number of these, so they can trade with each other, be listed
 * in full, and be known by heart by somebody who lives there. All from the seed and the ground; no drawing and no doing here.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export type SteadKind =
  /** People at home. */ | 'village' | 'outland' | 'harbour' | 'moonbase'
  /** People gone. */ | 'husk' | 'lostcity'
  /** Down. */ | 'delve' | 'underland'
  /** The world itself. */ | 'marvel' | 'lair'
  /** A plot of the Metropole on Venar Prime, and nowhere else: universe/capital. */ | 'ward';

export interface SteadRule {
  hint: string; name(r: Rng, world: number, nth: number, d: PlanetDef): string;
  /** Metres from the middle to where it stops mattering; how steep it may be there; and from how far off, past that, it is built. */
  radius: number; slope: number; reach: number;
  /** How many, and whether by the sea, not far from a town, or anywhere at all. */
  many(d: PlanetDef, r: Rng, towns: number): number; where: 'shore' | 'town' | 'any';
}
const of = (...l: string[]) => (r: Rng) => `${properName(r)} ${r.pick(l)}`;
const mild: readonly PlanetType[] = ['terran', 'ocean', 'exotic'], bare = (d: PlanetDef) => !d.atmosphere, size = (d: PlanetDef) => clamp(d.radius / 450e3, 0.4, 1.5);
/** Whether anybody lives on it at all: somebody's space, a town, or the sort of place people end up in regardless. */
export const peopled = (d: PlanetDef) => explorable(d) && (d.folk != null || d.cities.length > 0 || hash32(d.seed, 0x1e7) % 100 < (mild.includes(d.type) ? 70 : 40));
export const STEAD: Record<SteadKind, SteadRule> = {
  harbour: { hint: 'Masts', radius: 130, slope: 0.3, reach: 1900, where: 'shore', name: (r) => `${r.pick(['Port', 'Cape', 'Haven', 'Point'])} ${properName(r)}`, many: (d, r, n) => (!peopled(d) || !d.ocean || d.type === 'toxic' ? 0 : Math.round((r.range(3, 6) + Math.min(3, n)) * size(d))) },
  village: { hint: 'Chimney smoke', radius: 120, slope: 0.16, reach: 1700, where: 'town', name: (r) => r.chance(0.5) ? properName(r) : `${properName(r)}${r.pick(['stead', 'ford', 'wick', 'mere', 'holt', 'combe'])}`, many: (d, r, n) => (!peopled(d) || !mild.includes(d.type) ? 0 : Math.round((r.range(6, 10) + n * 1.5) * size(d))) },
  outland: { hint: 'Lights, close together', radius: 120, slope: 0.2, reach: 1700, where: 'town', name: of('Hold', 'Rest', 'Reach', 'Stand', 'Hearth', 'Crossing'), many: (d, r, n) => (!peopled(d) || bare(d) || mild.includes(d.type) ? 0 : Math.round((r.range(5, 9) + n * 1.5) * size(d))) },
  moonbase: { hint: 'Domes and a landing light', radius: 170, slope: 0.12, reach: 2400, where: 'any', name: (r) => r.pick([(q: Rng) => `${properName(q)} Base`, (q: Rng) => `${properName(q)} Station`, (q: Rng) => `Base ${q.int(2, 40)}`, (q: Rng) => `Camp ${properName(q)}`])(r), many: (d, r) => (!bare(d) && d.type !== 'ice' ? 0 : !explorable(d) ? 0 : d.folk == null && !d.cities.length ? r.int(1, 2) : Math.round(r.range(4, 8) * clamp(d.radius / 250e3, 0.7, 1.3))) },
  husk: { hint: 'A base with no lights', radius: 150, slope: 0.14, reach: 1900, where: 'any', name: (r) => r.pick([(q: Rng) => `${properName(q)} Base`, (q: Rng) => `Site ${q.int(3, 99)}`, (q: Rng) => `${properName(q)} Deep Survey`, (q: Rng) => `Outstation ${q.int(2, 30)}`])(r), many: (d, r) => (bare(d) ? r.int(3, 6) : d.type === 'ice' || d.type === 'molten' ? r.int(2, 4) : r.int(0, 1)) },
  lostcity: { hint: 'Walls, a great many of them', radius: 320, slope: 0.14, reach: 2600, where: 'any', name: (r) => `${r.pick(['Old', 'Lost', 'Sunken', 'High', 'Silent'])} ${properName(r)}`, many: (d, r) => (bare(d) ? (r.chance(0.3) ? 1 : 0) : d.type === 'molten' ? (r.chance(0.4) ? 1 : 0) : r.int(1, 2)) },
  delve: { hint: 'A door in the ground', radius: 60, slope: 0.2, reach: 1000, where: 'any', name: deepName, many: (_d, r) => r.int(2, 4) },
  underland: { hint: 'Warm air from a hole', radius: 70, slope: 0.3, reach: 1100, where: 'any', name: of('Below', 'Underland', 'Hollows', 'Nether'), many: (d, r) => (d.radius < 110e3 ? (r.chance(0.4) ? 1 : 0) : 1) },
  marvel: { hint: 'Something on the skyline', radius: 260, slope: 0.22, reach: 6100, where: 'any', name: (r, _w, i, d) => marvelName(r, marvelAt(d, i)), many: (d, r) => (d.radius < 110e3 ? r.int(1, 2) : r.int(2, 4)) },
  lair: { hint: 'Very large tracks', radius: 200, slope: 0.3, reach: 2200, where: 'any', name: (r) => properName(r), many: (d, r) => (d.radius < 110e3 ? (r.chance(0.5) ? 1 : 0) : r.int(1, 2)) },
  ward: { hint: 'A great building', radius: 75, slope: 1, reach: 700, where: 'any', name: () => '', many: () => 0 },
};
/** The order they are given their ground in. New kinds go on the end, or everything after them moves. */
export const STEAD_KINDS = ['harbour', 'village', 'outland', 'moonbase', 'husk', 'lostcity', 'delve', 'underland', 'marvel', 'lair', 'ward'] as const satisfies readonly SteadKind[];
/** Those with somebody at home, who buy, sell, talk and remember. */
export const HOMES: ReadonlySet<SteadKind> = new Set(['village', 'outland', 'harbour', 'moonbase']);
export const isSteadKind = (k: string): k is SteadKind => k in STEAD;
/** A stead and not a site or a lot, by its id alone. */
export const isStead = (id: string) => id[0] === 's';

export interface Stead extends Omit<Site, 'kind'> {
  kind: SteadKind; /** Which of its kind it is on this world, from 0. */ nth: number;
  /** The town it looks to, if there is one on this world. */ town: CitySite | null;
  /** Whose people live there, or null for the usual mixture. */ people: PeopleId | null;
  /** For a plot of the Metropole: what it is. Its patch metres are its block's own. */ plot?: PlotAt; /** Metres past its edge from which it is built, where that is its own affair. */ reach?: number;
}
/**
 * For a harbour: `dir` is on the waterline and local +Z is straight out to sea. Three piers run out from the shore, decks this many metres
 * over the sea, and ships lie along both sides of each. Patch metres, y over the datum (the sea is y 0 there). Whoever builds the quay and
 * whoever moors at it both go by this.
 */
export const PIERS = { deck: 2.4, from: -6, to: 96, half: 3.2, x: [-46, 0, 46] } as const;
export interface Berth { x: number; z: number; /** Which side of its pier. */ side: -1 | 1; pier: number; /** Longest ship that fits. */ long: number }
export const BERTHS: readonly Berth[] = PIERS.x.flatMap((px, pier) => ([-1, 1] as const).flatMap((side) => [34, 72].map((z): Berth => ({ x: px + side * (PIERS.half + 0.6), z, side, pier, long: 34 }))));

/** The plots of the Metropole, as a roll. */
function wardRoll(T: Terrain): Stead[] {
  const L = new CityLayout(T, 'iron'), M = metropole(L); if (!M) return [];
  return M.plots.map((plot, nth): Stead => {
    const dir = V(...L.spot(M.face, plot.cx, plot.cy)), x = V(0, 1, 0).cross(dir).normalize(), eu = V(...L.spot(M.face, plot.cx + 0.5, plot.cy)).sub(V(...L.spot(M.face, plot.cx - 0.5, plot.cy))).normalize();
    return { id: `sward${plot.def.id}`, kind: 'ward', nth, seed: hash32(T.def.seed, 0xca9, nth), name: plot.def.name, hint: plot.def.name, radius: plot.def.radius ?? 75, reach: plot.def.reach ?? 700, dir, h: T.height(dir.x, dir.y, dir.z), turn: Math.atan2(V().crossVectors(x, eu).dot(dir), x.dot(eu)), tier: 1, town: null, people: null, plot };
  });
}
/** Steads that somebody elsewhere speaks of by name: seed of the world, kind and number. */
const NAMED: Record<string, string> = { /* On Venar IIIb: the one the Launch Fields can be made to send people to. */ '3166466531village6': 'Fairweather' };

const CLEAR = 1700;
/** Writes the roll for one world, a little at a time. The roads have to be known first, so that nothing is put across one. */
export function* enrol(C: Country): Generator<void, Stead[]> {
  const T = C.terrain, d = T.def, R = T.R, out: Stead[] = []; if (d.prime) return wardRoll(T); if (!explorable(d) || T.cityWorld) return out;
  while (!C.survey.next().done) yield;
  const H = (v: V3) => T.height(v.x, v.y, v.z), p = V(), q = V(), wet = !!d.ocean;
  const step = (from: V3, e: V3, f: V3, x: number, y: number, o: V3) => o.copy(from).multiplyScalar(R).addScaledVector(e, x).addScaledVector(f, y).normalize();
  const free = (dir: V3, r: number) => !T.cityAt(dir.x, dir.y, dir.z, 1.25) && out.every((s) => s.dir.distanceTo(dir) * R > CLEAR + r + s.radius) && C.sites.around(dir, r + 260).every((q) => q.dir.distanceTo(dir) * R > r + Math.max(90, q.radius + 60)) && C.legsNear(dir, r + 40).every(({ road, k }) => { const l = C.leg(road, k); return !l || l.dir.every((g) => g.distanceTo(dir) * R > r + 20); }) && C.around(dir, r + 230).every((l) => l.dir.distanceTo(dir) * R > r + l.radius + 60);
  for (const [ki, kind] of STEAD_KINDS.entries()) {
    const K = STEAD[kind], n = K.many(d, new Rng(hash32(d.seed, 0x57ead, ki)), T.cities.length);
    for (let i = 0; i < n; i++) {
      const seed = hash32(d.seed, 0x57ead, ki, i + 1), rng = new Rng(seed), tries: { dir: V3; h: number; cost: number; turn: number }[] = [], town = T.cities.length ? T.cities[i % T.cities.length]! : null, near = town && (K.where === 'town' ? i < T.cities.length * 3 || rng.chance(0.5) : K.where === 'shore' ? rng.chance(0.6) : rng.chance(0.35));
      /** Somewhere to begin looking: round a town, or anywhere that is not all night or all ice. */
      const start = (o: V3) => { if (near) { const [e, f] = tangents(q.set(town!.x, town!.y, town!.z)), a = rng.range(0, 6.2832), far = town!.radius * 1.3 + K.radius + 500 + rng.next() ** 1.5 * 42e3; return step(q.clone(), e, f, Math.cos(a) * far, Math.sin(a) * far, o); } const y = rng.range(-0.85, 0.85), a = rng.range(0, 6.2832), r = Math.sqrt(1 - y * y); return o.set(Math.cos(a) * r, y, Math.sin(a) * r); };
      for (let t = 0; t < (K.where === 'shore' ? 9 : 34); t++) {
        start(p); if (t % 3 === 2) yield; let h = H(p), turn = rng.range(0, 6.2832);
        if (K.where === 'shore') {
          // Walks in a straight line until the ground goes under, or comes up; then closes in on the edge.
          const [e, f] = tangents(p), a = rng.range(0, 6.2832), o = p.clone(), was = h > 0; let lo = 0, hi = 0; for (let s = 1; s <= 34 && !hi; s++) { const g = H(step(o, e, f, Math.cos(a) * s * 1400, Math.sin(a) * s * 1400, p)); if (g > 0 !== was) hi = s * 1400; else lo = s * 1400; if (s % 8 === 0) yield; }
          if (!hi) continue; for (let s = 0; s < 12; s++) { const m = (lo + hi) / 2; if (H(step(o, e, f, Math.cos(a) * m, Math.sin(a) * m, p)) > 0 === was) lo = m; else hi = m; } step(o, e, f, Math.cos(a) * (was ? lo : hi), Math.sin(a) * (was ? lo : hi), p); h = 0;
          // Out to sea is whichever way is deepest a pier's length off.
          const [x, y] = tangents(p); let best = 0, bd = 1e9; for (let k = 0; k < 16; k++) { const c = (k / 16) * Math.PI * 2, g = H(step(p, x, y, Math.cos(c) * 90, Math.sin(c) * 90, q)) + H(step(p, x, y, Math.cos(c) * 45, Math.sin(c) * 45, q)); if (g < bd) { bd = g; best = c; } }
          const sx = Math.cos(best), sy = Math.sin(best), at = (u: number, v: number) => H(step(p, x, y, -sy * u + sx * v, sx * u + sy * v, q)); let cost = 0;
          for (const u of PIERS.x) { const far = at(u, 92), mid = at(u, 50); if (far > -3) cost += 2 + far; if (mid > -1.5) cost += 1 + mid * 0.5; } for (const [u, v] of [[0, -40], [-70, -50], [70, -50], [0, -95]] as const) { const g = at(u, v); cost += g < 0.6 ? 3 : g > 14 ? (g - 14) * 0.3 : 0; }
          // A Seat's own +Z is the other way from tangents()[1], turned by `turn`: see render/seat.ts.
          turn = Math.atan2(sx, -sy); if (cost < 14) tries.push({ dir: p.clone(), h, cost, turn }); continue;
        }
        if ((wet && h < 7) || (d.type === 'molten' && h < 10) || T.cityAt(p.x, p.y, p.z, 1.25)) continue;
        const [x, y] = tangents(p), r = K.radius * 0.62; let g = 0, low = h; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const k = H(step(p, x, y, u * r, v * r, q)); g = Math.max(g, Math.abs(k - h) / r); low = Math.min(low, k); } if ((wet && low < 2) || (kind === 'outland' && d.type === 'molten' && low < 8)) continue;
        if (g < K.slope) tries.push({ dir: p.clone(), h, cost: g + t * 0.002, turn });
      }
      yield; let got: (typeof tries)[number] | undefined; for (const t of tries.sort((a, b) => a.cost - b.cost)) { if (free(t.dir, K.radius)) { got = t; break; } yield; }
      if (!got) continue;
      const look = town && T.cities.reduce((a, b) => (got!.dir.distanceToSquared(V(a.x, a.y, a.z)) < got!.dir.distanceToSquared(V(b.x, b.y, b.z)) ? a : b)), r2 = new Rng(seed ^ 0x77);
      out.push({ id: `s${kind}${i}`, kind, nth: i, seed, name: NAMED[`${d.seed}${kind}${i}`] ?? K.name(r2, d.seed, i, d), hint: K.hint, radius: K.radius, dir: got.dir, h: got.h, turn: got.turn, tier: r2.weighted([[1, 5], [2, 3], [3, 1.4]] as const), town: look ?? null, people: HOMES.has(kind) && r2.chance(0.45) ? r2.pick(PEOPLE_IDS) : null });
    }
  }
  return out;
}
