import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { cellsAround, tangents } from '../render/life-mesh';
import { purposeOf, type Purpose } from './character';
import { AVENUE, CityLayout } from './citylayout';
import { FACTIONS } from './civ';
import { dirToFace, faceDir } from './cubesphere';
import { properName } from './names';
import { PEOPLES, PEOPLE_IDS, type PeopleId } from './peoples';
import { SITE_CELL, Sites, explorable, type Site } from './sites';
import type { CitySite, Terrain } from './terrain';
import type { PlanetDef, PlanetType } from './types';

/**
 * What lies around and between towns: roads, what stands beside them, hamlets, and, where nobody ever built a town, the odd thing
 * that makes one bare moon different from the next. All of it comes from the seed and the ground, a stretch at a time, so a road
 * four hundred kilometres long costs nothing until somebody drives along it. No drawing and no doing here.
 */

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Beside a road, on account of the town it leads to. */
export type LandKind = 'farm' | 'glass' | 'wind' | 'solar' | 'quarry' | 'hulks' | 'yard' | 'vines' | 'villa' | 'relay' | 'wayside' | 'scopes';
/** Out on their own. */
export type WonderKind = 'icerig' | 'tubes' | 'harvester' | 'landing' | 'driver' | 'crystals' | 'dunes' | 'waves' | 'leap' | 'jets' | 'strike';
export type LotKind = LandKind | 'stop' | 'hamlet' | WonderKind;

export interface LotRule { hint: string; /** Metres from the middle to where it stops mattering. */ radius: number; /** Steepest ground it stands for. */ slope: number; name(r: Rng): string }
const of = (...l: string[]) => (r: Rng) => `${properName(r)} ${r.pick(l)}`;
export const LOT: Record<LotKind, LotRule> = {
  farm: { hint: 'Farm', radius: 58, slope: 0.16, name: of('Farm', 'Orchard', 'Acres') },
  glass: { hint: 'Glasshouses', radius: 44, slope: 0.12, name: of('Glasshouses', 'Growing Halls') },
  wind: { hint: 'Wind field', radius: 90, slope: 0.3, name: of('Wind Field', 'Windrow') },
  solar: { hint: 'Solar field', radius: 52, slope: 0.15, name: of('Solar Field', 'Sun Terraces') },
  quarry: { hint: 'Quarry', radius: 60, slope: 0.2, name: of('Quarry', 'Pit', 'Workings') },
  hulks: { hint: 'Ship graveyard', radius: 80, slope: 0.16, name: of('Hulks', 'Boneyard', 'Resting Ground') },
  yard: { hint: 'Container yard', radius: 48, slope: 0.12, name: of('Yard', 'Depot', 'Freight Terminal') },
  vines: { hint: 'Vineyard', radius: 54, slope: 0.22, name: of('Vineyard', 'Cellars') },
  villa: { hint: 'Villa', radius: 38, slope: 0.12, name: (r) => `Villa ${properName(r)}` },
  relay: { hint: 'Relay masts', radius: 52, slope: 0.2, name: of('Relay', 'Masts') },
  wayside: { hint: 'Wayside shrine', radius: 20, slope: 0.2, name: of('Shelter', 'Lamp', 'Rest') },
  scopes: { hint: 'Telescopes', radius: 40, slope: 0.16, name: of('Domes', 'Camp', 'Seeing') },
  stop: { hint: 'Way station', radius: 32, slope: 0.12, name: of('Halt', 'Way Station', 'Stop') },
  hamlet: { hint: 'Hamlet', radius: 62, slope: 0.14, name: (r) => properName(r) },
  icerig: { hint: 'Drilling noise', radius: 56, slope: 0.14, name: (r) => `Rig ${r.int(2, 39)}, ${properName(r)} Ice` },
  tubes: { hint: 'Lights in a hole', radius: 46, slope: 0.16, name: of('Under', 'Tubes', 'Warmdeep') },
  harvester: { hint: 'Something large, moving', radius: 150, slope: 0.1, name: (r) => `Harvester ${properName(r)}` },
  landing: { hint: 'Old lander', radius: 60, slope: 0.12, name: of('First Landing', 'Landing') },
  driver: { hint: 'Very long rail', radius: 120, slope: 0.09, name: of('Mass Driver', 'Launch Rail') },
  crystals: { hint: 'Glittering', radius: 62, slope: 0.25, name: of('Glass Forest', 'Crystals', 'Prisms') },
  dunes: { hint: 'A low note', radius: 90, slope: 0.2, name: of('Singing Sands', 'Choir', 'Dunes') },
  waves: { hint: 'Frozen sea', radius: 84, slope: 0.16, name: of('Breakers', 'Frozen Waves', 'Standing Sea') },
  leap: { hint: 'Hoops on poles', radius: 74, slope: 0.2, name: of('Leap', 'Long Jump', 'Bounds') },
  jets: { hint: 'Something white, very tall', radius: 60, slope: 0.2, name: of('Jets', 'Fountains', 'Plumes') },
  strike: { hint: 'A fresh scar', radius: 78, slope: 0.16, name: of('Crater', 'Scar', 'Strike') },
};
export const LAND_KINDS = ['farm', 'glass', 'wind', 'solar', 'quarry', 'hulks', 'yard', 'vines', 'villa', 'relay', 'wayside', 'scopes'] as const satisfies readonly LandKind[];
export const WONDERS = ['icerig', 'tubes', 'harvester', 'landing', 'driver', 'crystals', 'dunes', 'waves', 'leap', 'jets', 'strike'] as const satisfies readonly WonderKind[];

/** What stands about outside a town of each sort. */
export const LAND: Record<Purpose, Partial<Record<LandKind, number>>> = {
  harbour: { yard: 6, solar: 1.5, wind: 1.5, relay: 1, farm: 1 }, bazaar: { farm: 3, yard: 3, wind: 1, vines: 1, wayside: 1 },
  granary: { farm: 7, glass: 3, wind: 2, solar: 1 }, spa: { villa: 4, vines: 4, farm: 1.5, glass: 1 },
  forge: { quarry: 6, yard: 1.5, solar: 1.5, hulks: 0.6 }, breakers: { hulks: 6, yard: 1.5, quarry: 1, wind: 0.8 },
  pleasure: { villa: 4, vines: 3, solar: 2, farm: 1 }, signal: { relay: 5, solar: 3, scopes: 1, farm: 1 },
  pilgrim: { wayside: 6, farm: 2, vines: 1.5 }, university: { scopes: 2.5, glass: 2, vines: 1.5, farm: 2, wayside: 1 },
  court: { villa: 3, farm: 2.5, vines: 2, wind: 1.5 }, observatory: { scopes: 6, solar: 2, wind: 1, relay: 1 },
};
/** Whether a thing makes sense under this sky: 0 not at all. */
export function suits(k: LandKind, d: PlanetDef): number {
  const air = !!d.atmosphere, grows = air && (d.type === 'terran' || d.type === 'ocean' || d.type === 'exotic'), dry = d.type === 'desert';
  switch (k) {
    case 'farm': return grows ? 1 : dry ? 0.25 : 0;
    case 'vines': return grows || dry ? 1 : 0;
    case 'glass': return grows ? 0.6 : 2.2;
    case 'wind': return air ? 1 : 0;
    case 'solar': return air ? (dry ? 1.6 : 0.7) : 1.6;
    default: return 1;
  }
}
/** What turns up away from everybody, by the sort of world. The rail wants somewhere without much pull or any air, and so do the last three: they are what an airless moon has that nobody else does. */
const WILD: Partial<Record<PlanetType, Partial<Record<WonderKind, number>>>> = {
  barren: { tubes: 1.6, harvester: 1.8, landing: 1.3, driver: 1.6, crystals: 1.4, leap: 1.7, strike: 2, jets: 2.4 }, ice: { icerig: 2.4, waves: 2.4, landing: 0.7, driver: 0.9, crystals: 1, leap: 1.2, strike: 1.2 },
  desert: { dunes: 3, landing: 1, tubes: 0.6, crystals: 0.6 }, molten: { tubes: 1.4, crystals: 1.6, landing: 0.5 }, exotic: { crystals: 2.4, landing: 0.5 },
  toxic: { crystals: 1.2, tubes: 1, landing: 0.7 }, terran: { landing: 0.8 }, ocean: { landing: 0.5 },
};
export function wild(d: PlanetDef): [WonderKind, number][] {
  return Object.entries(WILD[d.type] ?? {}).map(([k, w]): [WonderKind, number] => [k as WonderKind, (k === 'driver' || k === 'leap') && (d.atmosphere || d.gravity > 3.2) ? 0 : k === 'strike' && d.atmosphere ? 0 : /* Ice is what a small bare world has inside, if it is cold enough out there. */ k === 'jets' && (d.atmosphere || d.tempK > 230 || d.gravity > 4.5) ? 0 : k === 'harvester' && d.atmosphere ? 0 : w!]).filter(([, w]) => w > 0);
}

/** A place out here. Shaped like a `Site`, so that everything that remembers, names and finds sites works on it. */
export interface Lot extends Omit<Site, 'kind'> {
  kind: LotKind;
  /** The town it belongs to, if any, and what that is for. */ town: CitySite | null; purpose: Purpose | null;
  /** Who lives there. */ people: PeopleId | null;
  /** On a road: which, and how far from its middle line. The road is towards +z. */ road: string | null; back: number;
}

export const LEG = 1200, STEP = 6;
/** How high over the water a causeway runs. */
const DRY = 3.4;
/** Where across its width the ground is felt for, and how thick the road is over the highest of it. */
const ACROSS = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1], SKIN = 0.2;
export interface Road {
  id: string; /** Ends, and which way it leaves the first. */ a: V3; b: V3; from: V3; to: V3 | null;
  towns: readonly [CitySite, CitySite | null]; legs: number; metres: number; half: number;
  /** Where it goes, in words for a sign. */ name: string;
}
/** One stretch, ready to lay: a point every few metres, planet axes. */
export interface Leg {
  road: Road; k: number; /** On the ground, unit. */ dir: V3[]; /** Of the deck and of the ground under its middle, metres over the datum. */ deck: number[]; bed: number[];
  /** Along and across, unit. */ on: V3[]; side: V3[];
  /** It stops at its first or last point: the sea, or the end of the road. */ stops: readonly [boolean, boolean];
  mid: V3; reach: number;
}

const tmp = V(), tmq = V();
/** A point `x` metres along `t` from `d`. */
const step = (d: V3, t: V3, x: number, R: number, out = V()) => out.copy(d).multiplyScalar(R).addScaledVector(t, x).normalize();
const flat = (v: V3, up: V3) => v.addScaledVector(up, -v.dot(up)).normalize();

export class Country {
  readonly sites: Sites;
  readonly roads: Road[] = [];
  readonly live: boolean;
  private T: Terrain; private R: number; private wildBag: [WonderKind | 'hamlet', number][];
  private posts = new Map<string, { dir: V3; h: number; wet: boolean }>(); private stretches = new Map<string, Leg | null>(); private beside = new Map<string, Lot[]>(); private cells = new Map<string, Lot | null>();
  private purpose = new Map<CitySite, Purpose>();
  /** What is left of finding out where the roads go, for whoever would rather have it a town at a time (`slowly`): nothing is right until it is done. */
  readonly survey: Generator<void, void>;
  constructor(readonly terrain: Terrain, sites?: Sites, slowly = false) {
    const d = terrain.def; this.T = terrain; this.R = terrain.R; this.sites = sites ?? new Sites(terrain);
    this.live = explorable(d) && !terrain.cityWorld;
    this.wildBag = this.live ? [...wild(d), ...(terrain.cities.length ? [['hamlet', d.atmosphere ? 3 : 1.6] as [ 'hamlet', number]] : [])] : [];
    this.survey = this.live ? this.surveying() : (function* () { /* Nothing to find. */ })(); if (!slowly) while (!this.survey.next().done);
  }
  private H(v: V3) { return this.T.height(v.x, v.y, v.z); }
  purposeOf(c: CitySite) { return this.purpose.get(c)!; }

  // ---- Roads

  /** Four ways out of every town, each at the end of a street, and where each one goes. */
  private *surveying(): Generator<void, void> {
    const T = this.T, R = this.R, gates: { c: CitySite; i: number; dir: V3; out: V3; taken?: boolean }[] = [];
    for (const c of T.cities) {
      const L = new CityLayout(T, FACTIONS[c.faction]!.style), q = L.toCell(c.x, c.y, c.z), N = L.N, at = (u: number, v: number) => V(...faceDir(q.face, (2 * u) / N - 1, (2 * v) / N - 1, [0, 0, 0]));
      this.purpose.set(c, purposeOf(L.look({ face: q.face, cx: q.cx, cy: q.cy, site: c }).temper, c.seed));
      const iu = Math.round(q.cx / AVENUE) * AVENUE, iv = Math.round(q.cy / AVENUE) * AVENUE;
      for (const [i, [du, dv]] of ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).entries()) {
        // Along an avenue from the middle of town to the last house on either side of it.
        const line = du ? iv : iu, from = du ? q.cx : q.cy, s = du || dv, built = (n: number) => (du ? L.brief(q.face, n, line) ?? L.brief(q.face, n, line - 1) : L.brief(q.face, line, n) ?? L.brief(q.face, line - 1, n));
        let last = from; for (let n = from; Math.abs(n - from) < 60; n += s) if (built(n)) last = n;
        const e = s > 0 ? last + 1 : last, dir = du ? at(e, line) : at(line, e), out = du ? at(e + s, line) : at(line, e + s);
        gates.push({ c, i, dir, out: flat(out.sub(dir), dir) }); yield;
      }
    }
    // The next town, by whichever gate looks that way: every pair that has nobody nearer in between.
    for (const a of T.cities) for (const b of T.cities) {
      if (b.index <= a.index) continue;
      const A = V(a.x, a.y, a.z), B = V(b.x, b.y, b.z), ab = A.distanceTo(B);
      if (T.cities.some((c) => c !== a && c !== b && Math.max(A.distanceTo(V(c.x, c.y, c.z)), B.distanceTo(V(c.x, c.y, c.z))) < ab)) continue;
      const best = (c: CitySite, to: V3) => gates.filter((g) => g.c === c && !g.taken).sort((p, q) => q.out.dot(tmp.copy(to).sub(q.dir).normalize()) - p.out.dot(tmp.copy(to).sub(p.dir).normalize()))[0];
      const p = best(a, B), q = best(b, A); if (!p || !q) continue;
      p.taken = q.taken = true; this.lay(`t${a.index}-${b.index}`, [a, b], p.dir, q.dir, p.out, q.out.clone().negate(), 4, `${a.name} to ${b.name}`);
    }
    // The rest go out into the country: to something worth seeing if there is any, or as far as anybody could be bothered.
    for (const g of gates) {
      if (g.taken) continue; yield;
      const rng = new Rng(hash32(g.c.seed, 0x60ad, g.i)), goal = this.sites.around(g.dir, 11_000).filter((s) => { if (s.h < 0) return false; const l = tmp.copy(s.dir).sub(g.dir); const m = l.length() * R; return m > 2500 && l.normalize().dot(g.out) > 0.72; })[0];
      if (goal) { const e = tmq.copy(g.dir).sub(goal.dir), t = flat(e.clone(), goal.dir), end = step(goal.dir, t, goal.radius + 14, R); this.lay(`g${g.c.index}-${g.i}`, [g.c, null], g.dir, end, g.out, null, 3.3, `${g.c.name} to ${goal.name}`); }
      else this.lay(`g${g.c.index}-${g.i}`, [g.c, null], g.dir, step(g.dir, g.out.clone().applyAxisAngle(g.dir, rng.range(-0.5, 0.5)), rng.range(5200, 9000), R), g.out, null, 3.3, `${g.c.name} country road`);
    }
  }
  private lay(id: string, towns: Road['towns'], a: V3, b: V3, from: V3, to: V3 | null, half: number, name: string) {
    const metres = a.angleTo(b) * this.R, legs = Math.max(1, Math.round(metres / LEG)); this.roads.push({ id, a, b, from, to, towns, legs, metres, half, name });
  }
  /** Straight there, a fraction of the way along, and which way that is. */
  private line(r: Road, t: number): [V3, V3] {
    const w = r.a.angleTo(r.b), s = Math.sin(w) || 1, p = V().copy(r.a).multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(r.b, Math.sin(t * w) / s).normalize();
    return [p, flat(V().copy(r.b).multiplyScalar(Math.cos(t * w)).addScaledVector(r.a, -Math.cos((1 - t) * w)), p)];
  }
  /** Mile stones: each finds its own bit of level ground near the straight line, and so can be found again without the ones before it. */
  private post(r: Road, k: number) {
    const id = `${r.id}/${k}`; let q = this.posts.get(id);
    if (q) return q;
    if (k <= 0 || k >= r.legs) { const dir = (k <= 0 ? r.a : r.b).clone(); q = { dir, h: this.H(dir), wet: false }; }
    else {
      const rng = new Rng(hash32(this.T.def.seed, r.a.x * 1e6, r.b.z * 1e6, k, 0x9057)), [mid, on] = this.line(r, k / r.legs), side = V().crossVectors(on, mid).normalize(), p = V(); let best = 1e9; q = { dir: mid, h: 0, wet: true };
      // The first mile holds to the way the street was going.
      const lead = k === 1 ? step(r.a, r.from, LEG, this.R) : k === r.legs - 1 && r.to ? step(r.b, r.to, -LEG, this.R) : null, mine = lead ? tmq.copy(lead).sub(mid).dot(side) * this.R * 0.6 : 0;
      for (let i = 0; i < 9; i++) {
        const x = i ? (i - 4.5) * 62 + rng.range(-20, 20) : 0; step(mid, side, mine + x, this.R, p); step(p, on, i ? rng.range(-60, 60) : 0, this.R, p);
        let h = this.H(p), town = 0; if (r.towns.every((c) => !c || this.T.cityAt(p.x, p.y, p.z, 1.12) !== c) && this.T.cityAt(p.x, p.y, p.z, 1.25)) town = 300;
        const g = this.slope(p, 24), wet = this.sunk(h), c = g * 160 + Math.abs(x) * 0.05 + (wet ? 500 - h * 0.2 : 0) + town + (this.near(p, 40) ? 60 : 0);
        if (c < best) { best = c; q = { dir: p.clone(), h, wet }; }
      }
    }
    if (this.posts.size > 3000) this.posts.clear();
    this.posts.set(id, q); return q;
  }
  /** Too deep for a causeway, or too hot. */
  private sunk(h: number) { return this.T.def.ocean ? h < -9 : this.T.def.type === 'molten' ? h < 6 : false; }
  private slope(p: V3, r: number) { const [x, z] = tangents(p), at = (u: number, v: number) => this.H(tmp.copy(p).multiplyScalar(this.R).addScaledVector(x, u).addScaledVector(z, v).normalize()); return Math.hypot(at(r, 0) - at(-r, 0), at(0, r) - at(0, -r)) / (2 * r); }
  private near(p: V3, gap: number) { return this.sites.around(p, 200).some((s) => s.dir.distanceTo(p) * this.R < s.radius + gap); }

  /** The legs of all roads that come within `reach` of a direction, by road and number. Cheap: nothing is laid yet. */
  legsNear(dir: V3, reach: number): { road: Road; k: number }[] {
    const out: { road: Road; k: number }[] = [];
    for (const r of this.roads) {
      const w = r.a.angleTo(r.b), n = V().crossVectors(r.a, r.b).normalize(), far = Math.asin(clamp(Math.abs(dir.dot(n)), 0, 1)) * this.R; if (far > reach + 600 && w > 0.02) continue;
      const t = tmq.copy(dir).addScaledVector(n, -dir.dot(n)).normalize(), x = Math.atan2(tmp.crossVectors(r.a, t).dot(n), r.a.dot(t)) * this.R, per = r.metres / r.legs;
      for (let k = Math.max(0, Math.floor((x - reach) / per)); k < Math.min(r.legs, Math.ceil((x + reach) / per)); k++) out.push({ road: r, k });
    }
    return out;
  }
  /** Which way the road is going at a mile stone: from the one before to the one after. */
  private heading(r: Road, k: number) { if (k <= 0) return r.from.clone(); if (k >= r.legs) return r.to?.clone() ?? this.line(r, 1)[1]; const p = this.post(r, k).dir; return flat(V().copy(this.post(r, k + 1).dir).sub(this.post(r, k - 1).dir), p); }

  leg(r: Road, k: number): Leg | null {
    const id = `${r.id}/${k}`, was = this.stretches.get(id); if (was !== undefined) return was;
    const l = this.route(r, k); if (this.stretches.size > 400) this.stretches.clear(); this.stretches.set(id, l); return l;
  }
  private route(r: Road, k: number): Leg | null {
    if (k < 0 || k >= r.legs) return null;
    const R = this.R, A = this.post(r, k), B = this.post(r, k + 1); if (A.wet || B.wet) return null;
    const N = 11, M = 4, ab = V().copy(B.dir).sub(A.dir), long = ab.length() * R; flat(ab, A.dir); const ha = this.heading(r, k), hb = this.heading(r, k + 1), wide = Math.min(46, long / 26);
    // Between mile stones it looks for the easiest way over: a grid of posts, up and down costing more than round about. The line it hangs from already leaves and arrives as it should.
    const spine = (t: number, out = V()) => { const t2 = t * t, t3 = t2 * t; return out.copy(A.dir).multiplyScalar((2 * t3 - 3 * t2 + 1) * R).addScaledVector(B.dir, (3 * t2 - 2 * t3) * R).addScaledVector(ha, (t3 - 2 * t2 + t) * long).addScaledVector(hb, (t3 - t2) * long).normalize(); };
    const grid: { p: V3; h: number }[][] = [];
    for (let i = 0; i <= N; i++) { const c = spine(i / N), e = spine(Math.min(1, i / N + 0.01)).sub(spine(Math.max(0, i / N - 0.01))), s = V().crossVectors(flat(e, c), c).normalize(), row: { p: V3; h: number }[] = []; for (let j = -M; j <= M; j++) { const p = step(c, s, i && i < N ? j * wide : 0, R); row.push({ p, h: this.H(p) }); } grid.push(row); }
    const cost: number[][] = [grid[0]!.map((_, j) => (j === M ? 0 : 1e9))], back: number[][] = [[]], d = long / N;
    for (let i = 1; i <= N; i++) { cost.push([]); back.push([]); grid[i]!.forEach((q, j) => { let b = 1e12, at = M; for (let m = 0; m <= 2 * M; m++) { const o = grid[i - 1]![m]!, up = Math.abs(q.h - o.h) / d, half = this.H(tmp.copy(o.p).add(q.p).normalize()), hump = Math.abs(half - (q.h + o.h) / 2) / d, c = cost[i - 1]![m]! + up * up * 60 + up * 4 + hump * 9 + ((j - m) * wide / d) ** 2 * 6 + (Math.abs(j - M) / M) ** 2 * 0.25 + (this.T.def.ocean && q.h < 2 ? 6 + Math.max(0, -q.h) : 0); if (c < b) { b = c; at = m; } } cost[i]!.push(b); back[i]!.push(at); }); }
    const way: V3[] = []; for (let i = N, j = M; i >= 0; i--) { way.unshift(grid[i]![j]!.p); j = back[i]![j] ?? M; }
    // Rounded off through the posts, with its ends pointing the way the next stretch expects.
    const P = way.map((p) => p.clone().multiplyScalar(R)), tan = P.map((_, i) => (i === 0 ? ha.clone().multiplyScalar(d) : i === N ? hb.clone().multiplyScalar(d) : V().copy(P[i + 1]!).sub(P[i - 1]!).multiplyScalar(0.5)));
    const per = Math.max(4, Math.round(d / STEP)), dir: V3[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < per + (i === N - 1 ? 1 : 0); j++) { const t = j / per, t2 = t * t, t3 = t2 * t; dir.push(V().copy(P[i]!).multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(P[i + 1]!, 3 * t2 - 2 * t3).addScaledVector(tan[i]!, t3 - 2 * t2 + t).addScaledVector(tan[i + 1]!, t3 - t2).normalize()); }
    const n = dir.length, on = dir.map((p, i) => (i === 0 ? ha.clone() : i === n - 1 ? hb.clone() : flat(V().copy(dir[i + 1]!).sub(dir[i - 1]!), p))), side = dir.map((p, i) => V().crossVectors(on[i]!, p).normalize());
    const bed = dir.map((p) => this.H(p)), low = this.T.def.ocean ? DRY : -Infinity;
    // Nowhere under the ground, however the ground lies across it: the highest of what it crosses, and then no worse than a cart could take.
    const need = dir.map((p, i) => Math.max(low, bed[i]!, ...ACROSS.map((s) => this.H(step(p, side[i]!, s * (r.half + 0.4), R, tmp)))) + SKIN), ends = [this.level(r, k), this.level(r, k + 1)] as const;
    let deck = need.slice(); deck[0] = ends[0]; deck[n - 1] = ends[1];
    for (let t = 0; t < 26; t++) { const o = deck.slice(); for (let i = 1; i < n - 1; i++) { let s = 0, w = 0; for (let j = -4; j <= 4; j++) { const q = o[clamp(i + j, 0, n - 1)]!, g = 5 - Math.abs(j); s += q * g; w += g; } deck[i] = Math.max(need[i]!, s / w); } }
    const mid = V().copy(dir[n >> 1]!).multiplyScalar(R + deck[n >> 1]!); let reach = 0; for (const [i, p] of dir.entries()) reach = Math.max(reach, tmp.copy(p).multiplyScalar(R + deck[i]!).distanceTo(mid));
    return { road: r, k, dir, deck, bed, on, side, stops: [k > 0 && this.post(r, k - 1).wet, k === r.legs - 1 ? !r.towns[1] : this.post(r, k + 2).wet && k + 2 < r.legs], mid, reach };
  }
  /** How high the road is at a mile stone, which both sides of it must agree on. */
  private level(r: Road, k: number) { const q = this.post(r, k), s = V().crossVectors(this.heading(r, k), q.dir).normalize(); let h = this.T.def.ocean ? DRY : -Infinity; for (const x of ACROSS) h = Math.max(h, this.H(step(q.dir, s, x * (r.half + 0.4), this.R, tmp))); return h + SKIN; }

  // ---- What stands beside them

  /** Whatever is beside one stretch of road. */
  along(r: Road, k: number): Lot[] {
    const id = `${r.id}/${k}`, was = this.beside.get(id); if (was) return was;
    const out: Lot[] = [], rng = new Rng(hash32(this.T.def.seed, r.a.y * 1e6, r.b.x * 1e6, k, 0x1a2d)), l = this.leg(r, k), left = k, right = r.towns[1] ? r.legs - 1 - k : 1e9, town = left <= right ? r.towns[0] : r.towns[1]!, off = Math.min(left, right);
    if (l) {
      const end = !r.towns[1] && k === r.legs - 1, want: (LotKind | null)[] = [], bag = Object.entries(LAND[this.purposeOf(town)]).map(([q, w]): [LandKind, number] => [q as LandKind, w! * suits(q as LandKind, this.T.def)]).filter(([, w]) => w > 0);
      // Thick near the town, thinner out, and beyond that only what a road needs.
      if (off === 2 || (off > 5 && off % 9 === 0)) want.push('stop');
      if ((end && !this.near(r.b, 90)) || (off > 1 && off < 7 ? rng.chance(0.22) : off > 6 && off % 9 === 5)) want.push('hamlet');
      for (let i = 0; i < 3; i++) if (rng.chance(off < 2 ? 0.75 : off < 5 ? 0.5 : off < 9 ? 0.25 : 0.05)) want.push(bag.length ? rng.weighted(bag) : null);
      let s = rng.chance(0.5) ? 1 : -1; const spots = [0.18, 0.4, 0.62, 0.84].slice(0, Math.max(want.length, 3)); want.sort((a, b) => (a === 'hamlet' || a === 'stop' ? 0 : 1) - (b === 'hamlet' || b === 'stop' ? 0 : 1));
      for (const kind of want) {
        if (!kind || !spots.length) continue;
        const rule = LOT[kind], tries = spots.map((x) => [x, s] as const).concat(spots.map((x) => [x, -s] as const)); let best: { p: V3; i: number; s: number; back: number; c: number; x: number } | null = null;
        for (const [x, sd] of tries) {
          const i = Math.round((end && kind === 'hamlet' ? 0.93 : x + rng.range(-0.05, 0.05)) * (l.dir.length - 1)), back = r.half + 5 + rule.radius * (kind === 'stop' || kind === 'wayside' ? 0.72 : kind === 'wind' ? 0.6 : 0.86), p = step(l.dir[i]!, l.side[i]!, sd * back, this.R), q = this.fits(p, kind, l.deck[i]!, town);
          if (q === null || out.some((o) => o.dir.distanceTo(p) * this.R < o.radius + rule.radius)) continue;
          // The road comes back round a bend now and then.
          let room = 1e9; for (let j = 0; j < l.dir.length; j += 3) room = Math.min(room, l.dir[j]!.distanceTo(p) * this.R); if (room < back * 0.8) continue;
          if (!best || q < best.c) best = { p, i, s: sd, back, c: q, x };
        }
        if (!best) continue;
        spots.splice(spots.indexOf(best.x), 1); s = -best.s;
        out.push(this.make(kind, `o${r.id}.${k}.${out.length}`, best.p, rng.seed(), { town, road: r.id, back: best.back, face: V().copy(l.dir[best.i]!).sub(best.p) }));
      }
    }
    if (this.beside.size > 600) this.beside.clear();
    this.beside.set(id, out); return out;
  }
  /** How badly a kind of thing fits a spot, or null if it does not. */
  private fits(p: V3, kind: LotKind, at: number | null, town: CitySite | null): number | null {
    const h = this.H(p), rule = LOT[kind], d = this.T.def;
    if ((d.ocean && h < 3.5) || (d.type === 'molten' && h < 10) || this.T.cityAt(p.x, p.y, p.z, town ? 1.06 : 1.9) || (at !== null && Math.abs(h - at) > 4 + rule.radius * 0.16)) return null;
    const near = this.slope(p, rule.radius * 0.45), wide = this.slope(p, rule.radius * 0.9), g = Math.max(near, wide); if (g > rule.slope) return null;
    // Water in the back garden.
    if (d.ocean) { const [x, z] = tangents(p); for (let i = 0; i < 6; i++) if (this.H(step(p, V().copy(x).multiplyScalar(Math.cos(i)).addScaledVector(z, Math.sin(i)), rule.radius * 0.8, this.R, tmp)) < 1.5) return null; }
    if (this.near(p, rule.radius + 12)) return null;
    return g;
  }
  private make(kind: LotKind, id: string, dir: V3, seed: number, o: { town: CitySite | null; road?: string; back?: number; face?: V3 }): Lot {
    const r = new Rng(seed), rule = LOT[kind], [x] = tangents(dir), z = V().crossVectors(x, dir); let turn = r.range(0, Math.PI * 2);
    if (o.face) turn = Math.atan2(o.face.dot(x), o.face.dot(z));
    const style = FACTIONS[(o.town ?? this.T.cities[0])?.faction ?? 0]!.style, folk = PEOPLE_IDS.map((p) => [p, PEOPLES[p].among[style] ?? 0.4] as [PeopleId, number]);
    return { id, kind, seed, name: rule.name(new Rng(seed ^ 0x4a3e)), hint: rule.hint, radius: rule.radius, dir, h: this.H(dir), turn, tier: r.weighted([[1, 6], [2, 3], [3, 1]] as const), town: o.town, purpose: o.town ? this.purposeOf(o.town) : null, people: kind === 'hamlet' ? (r.chance(0.72) ? r.weighted(folk) : null) : null, road: o.road ?? null, back: o.back ?? 0 };
  }

  // ---- Out on their own

  /** Everything out here within `reach` of a direction, nearest first. */
  around(dir: V3, reach: number): Lot[] { const it = this.scan(dir, reach); for (;;) { const n = it.next(); if (n.done) return n.value; } }
  /** The same, a stretch or a square at a time, for whoever has other things to do. */
  *scan(dir: V3, reach: number): Generator<void, Lot[]> {
    if (!this.live) return [];
    const out: Lot[] = [], from = dir.clone();
    for (const { road, k } of this.legsNear(from, reach + 200)) { const old = this.beside.has(`${road.id}/${k}`); for (const l of this.along(road, k)) if (l.dir.distanceTo(from) * this.R < reach) out.push(l); if (!old) yield; }
    if (this.wildBag.length) for (const c of cellsAround(from, this.R, WILD_CELL, reach, hash32(this.T.def.seed, 0x0c7a))) { const old = this.cells.has(c.key), l = this.cell(c); if (l && l.dir.distanceTo(from) * this.R < reach) out.push(l); if (!old) yield; }
    return out.sort((a, b) => a.dir.distanceToSquared(from) - b.dir.distanceToSquared(from));
  }
  /** Gets the finding-out over with now, for somebody who cannot wait. */
  finish() { while (!this.survey.next().done); return this; }
  /** Whether there could be any of a kind here at all. */
  has(kind: LotKind) { return this.live && (this.wildBag.some(([k, w]) => k === kind && w > 0) || (!!this.T.cities.length && !(WONDERS as readonly LotKind[]).includes(kind))); }
  get across() { return Math.max(1, Math.ceil((this.R * Math.PI * 0.5) / WILD_CELL)); }
  /** Which wild square a direction is in. */
  cellOf(d: { x: number; y: number; z: number }) { const n = this.across, c = dirToFace(d.x, d.y, d.z), at = (u: number) => clamp(Math.floor(((u + 1) / 2) * n), 0, n - 1); return `${c.face}.${at(c.u)}.${at(c.v)}`; }
  /** A lot again from nothing but its id. `want` turns down the wrong kinds in the wild before any real work is done. */
  byId(id: string, want?: (k: LotKind) => boolean): Lot | null {
    if (!this.live) return null; let l: Lot | null = null;
    if (id[0] === 'w') {
      const key = id.slice(1), was = this.cells.get(key); if (was !== undefined) l = was;
      else { const [face, i, j] = key.split('.').map(Number) as [number, number, number], n = this.across; if (!(face >= 0 && face < 6 && i >= 0 && i < n && j >= 0 && j < n)) return null; const dir = V(...faceDir(face, ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1, [0, 0, 0])); l = this.found(key, dir, hash32(hash32(this.T.def.seed, 0x0c7a), face, i, j), want); if (l || !want) { if (this.cells.size > 3000) this.cells.clear(); this.cells.set(key, l); } }
    } else { const m = /^o(.+)\.(\d+)\.\d+$/.exec(id), r = m && this.roads.find((q) => q.id === m[1]); l = (r && this.along(r, Number(m![2])).find((q) => q.id === id)) || null; }
    return l && (!want || want(l.kind)) ? l : null;
  }
  /** Every stretch of every road, nearest first, as the crow flies: metres. */
  stretchesFrom(dir: V3): { road: Road; k: number; far: number }[] {
    const out: { road: Road; k: number; far: number }[] = []; for (const road of this.roads) for (let k = 0; k < road.legs; k++) out.push({ road, k, far: this.line(road, (k + 0.5) / road.legs)[0].angleTo(dir) * this.R });
    return out.sort((a, b) => a.far - b.far);
  }
  private cell(c: { key: string; dir: V3; seed: number }) { let l = this.cells.get(c.key); if (l === undefined) { l = this.found(c.key, c.dir, c.seed); if (this.cells.size > 3000) this.cells.clear(); this.cells.set(c.key, l); } return l; }
  private found(key: string, middle: V3, seed: number, want?: (k: LotKind) => boolean): Lot | null {
    const rng = new Rng(seed); if (!this.wildBag.length || !rng.chance(0.8)) return null;
    const kind = rng.weighted(this.wildBag); if (want && !want(kind)) return null;
    const [e, f] = tangents(middle), p = V(); let best: V3 | null = null, cost = 1e9;
    for (let i = 0; i < 12; i++) {
      p.copy(middle).multiplyScalar(this.R).addScaledVector(e, rng.range(-0.38, 0.38) * WILD_CELL).addScaledVector(f, rng.range(-0.38, 0.38) * WILD_CELL).normalize();
      const c = this.fits(p, kind, null, null); if (c === null || c >= cost) continue;
      if (this.legsNear(p, LOT[kind].radius + 700).length) continue;
      cost = c; best = p.clone();
    }
    return best && this.make(kind, `w${key}`, best, rng.seed(), { town: null });
  }
}
/** One to a square this wide, or none. Sites have squares of their own. */
export const WILD_CELL = SITE_CELL * 1.6;
/** How the ground is turned at a lot, for whoever needs its axes without a `Seat`: x and z, unit. */
export function axesOf(l: { dir: V3; turn: number }): [V3, V3] { const [x] = tangents(l.dir); x.applyAxisAngle(l.dir, l.turn); return [x, V().crossVectors(x, l.dir)]; }
/** Where the ribbon is under a point, or null: how far along, how far across, and how high the deck is there. */
export function onLeg(l: Leg, p: V3, R: number, wide: number): { i: number; x: number; deck: number } | null {
  const n = l.dir.length - 1, len = p.length(); if (tmp.copy(l.mid).normalize().distanceTo(tmq.copy(p).divideScalar(len)) * R > l.reach + wide + 40) return null;
  // Points are evenly spread and the way is nearly straight, so a guess and a short walk find the nearest.
  let i = 0, best = 1e9; for (let j = 0; j <= n; j += 8) { const d = l.dir[j]!.distanceToSquared(tmp.copy(p).divideScalar(len)); if (d < best) { best = d; i = j; } }
  const u = tmq.copy(p).divideScalar(len); for (let j = Math.max(0, i - 8); j <= Math.min(n, i + 8); j++) { const d = l.dir[j]!.distanceToSquared(u); if (d < best) { best = d; i = j; } }
  const along = tmp.copy(u).sub(l.dir[i]!).dot(l.on[i]!) * R, a = along > 0 ? Math.min(n - 1, i) : Math.max(0, i - 1), gap = l.dir[a]!.distanceTo(l.dir[a + 1]!) * R, t = (along > 0 ? along : gap + along) / gap; if (t < -0.02 || t > 1.02) return null;
  const mid = tmp.copy(l.dir[a]!).lerp(l.dir[a + 1]!, t), x = u.sub(mid).dot(l.side[i]!) * R; if (Math.abs(x) > wide) return null;
  return { i: a + t, x, deck: lerp(l.deck[a]!, l.deck[a + 1]!, t) };
}
