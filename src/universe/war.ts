import { clamp, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { DOMINION, FACTIONS, claims, type CivDef, type Faction, type Hold } from './civ';
import { WATCH, frontAt, type Front } from './trouble';
import type { CityPlan, PlanetDef, StarRef, SystemDef } from './types';

/**
 * The war over the borders. Who a system belongs to by right is in civ.ts; this is what has become of it since: a line
 * between every two powers that drifts by itself, is pushed by whoever wins battles, and leaves a patchwork behind it.
 * Pure functions of a place, a clock and a list in the save, laid over the generated systems as lost.ts is.
 */

export interface WarSave {
  /** How far the line between two powers has been pushed, light years, by "lower-higher" id. More than nothing is the higher one's gain. */
  push: Record<string, number>;
  /** Systems taken or kept in battle, by the seed of the star: they stay whose they are until somebody wins there again. */
  held: Record<string, { by: number; at: number }>;
  /** Battles that are over, newest last, and who won. */
  done: { id: string; won: number }[];
  /** Whom the player has enlisted with, what each power thinks they are worth, and battles won and lost at their side. */
  side: number | null; merit: number[]; won: number; lost: number;
  news: News[];
  /** Whose the systems round here were when the player last looked, so that changes can be told. */
  known: Record<string, number>;
  /** When the Paramount was laughed or thrown off his own stage, if he has been. */ fell?: number;
}
export interface News { at: number; text: string; /** Whose gain it is. */ side: number }
export const freshWar = (): WarSave => ({ push: {}, held: {}, done: [], side: null, merit: FACTIONS.map(() => 0), won: 0, lost: 0, news: [], known: {} });

let ledger: WarSave | null = null, clock = () => 0;
/** The save the game is playing from, kept by reference, and its clock. Without one there is peace, and everything is as it was generated. */
export function wage(w: WarSave | null, now: () => number = () => 0) { ledger = w; clock = now; }
export const atWar = () => ledger;
export const warClock = () => clock();

/** How far a line can be pushed, and how near one a system has to be for anybody to fight over it. */
export const MOST_PUSH = 7000, ZONE = 1500;
const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`), HOUR = 3600;
/** The ebb and flow of it, light years in favour of the higher id, for nobody in particular's reasons. */
let ebb = { now: NaN, of: new Map<string, number>() };
function tide(a: number, b: number, now: number): number {
  if (ebb.now !== now) ebb = { now, of: new Map() };
  const k = key(a, b); let t = ebb.of.get(k); if (t === undefined) ebb.of.set(k, (t = swell(a, b, now))); return t;
}
function swell(a: number, b: number, now: number): number {
  const r = new Rng(hash32(Math.min(a, b), Math.max(a, b), 0x71de)), p = r.range(0, 6.28), q = r.range(0, 6.28);
  // The Dominion does not ebb. It comes on a little every hour until somebody does something about the man at the front of it.
  const push = Math.max(a, b) === DOMINION ? (ledger?.fell !== undefined ? -900 : clamp(300 + (now / HOUR) * 170, 300, 2000)) : 0;
  return push + 420 * Math.sin(p + (now / HOUR) * 0.8) + 150 * Math.sin(q + (now / HOUR) * 2.1);
}
/** How far `who` has got into the space of `from`, light years. Less than nothing is ground lost. */
export function gain(who: number, from: number, now = clock()): number {
  if (!ledger) return 0;
  const g = tide(who, from, now) + (ledger.push[key(who, from)] ?? 0);
  return who > from ? g : -g;
}
export function shove(winner: number, loser: number, ly: number) {
  if (!ledger || winner === loser) return;
  const k = key(winner, loser);
  ledger.push[k] = clamp((ledger.push[k] ?? 0) + (winner > loser ? ly : -ly), -MOST_PUSH, MOST_PUSH);
}

/** Whose space this is as things stand: `holdAt`, with the lines where the war has put them. */
export function heldAt(p: Vec3, now = clock()): Hold {
  const c = claims(p), strength = 1 - smoothstep(3_500, 12_500, c.da);
  if (strength < 0.04) return { faction: null, strength: 0, rival: null };
  const margin = c.db - c.da - (c.db < 14_000 ? gain(c.b, c.a, now) : 0), over = margin < 0, near = Math.abs(margin);
  return { faction: FACTIONS[over ? c.b : c.a]!, strength: strength * (0.55 + 0.45 * saturate(near / 2500)), rival: near < ZONE && c.db < 12_500 ? FACTIONS[over ? c.a : c.b]! : null };
}

/** Some places have always been harder to take than others, light years. */
const grit = (star: StarRef) => ((hash32(star.seed, 0x6217) % 1000) / 1000 - 0.5) * 900;
/** Capitals and worlds that are one city do not change hands. Everybody has tried. */
const firm = (sys: Pick<SystemDef, 'civ' | 'planets'>) => sys.civ.capital || sys.planets.some((p) => p.type === 'city');
/** Whose a settled system is, and who wants it. */
export function ownerAt(star: StarRef, home: Faction, now = clock()): { owner: Faction; rival: Faction | null } {
  const c = claims(star.pos), held = ledger?.held[star.seed], other = c.a === home.id ? c.b : c.a, m = (c.a === home.id ? c.db - c.da : c.da - c.db) + grit(star) - gain(other, home.id, now);
  if (held) { const by = FACTIONS[held.by] ?? home; return { owner: by, rival: by.id === home.id ? FACTIONS[other]! : home }; }
  const over = m < 0;
  return { owner: over ? FACTIONS[other]! : home, rival: Math.abs(m) < ZONE && Math.max(c.da, c.db) < 12_500 ? (over ? home : FACTIONS[other]!) : over ? home : null };
}

/** A system under whoever has it now. The one passed in is left as it was. */
export function occupied(sys: SystemDef, now = clock()): SystemDef {
  if (!ledger || !sys.civ.faction || firm(sys)) return sys;
  const { owner, rival } = ownerAt(sys.star, sys.civ.faction, now);
  if (owner.id === sys.civ.faction.id && rival?.id === sys.civ.rival?.id) return sys;
  const civ: CivDef = { ...sys.civ, faction: owner, rival, stations: sys.civ.stations.map((s) => ({ ...s, faction: owner.id })) };
  const planets = owner.id === sys.civ.faction.id ? sys.planets : sys.planets.map((p) => (p.cities.length ? { ...p, cities: p.cities.map((c) => ({ ...c, owner: owner.id })) } : p));
  return { ...sys, civ, planets };
}
/** The same thing, done to a system that is already being drawn. */
export function annex(sys: SystemDef, by: number) {
  const f = FACTIONS[by]!, was = sys.civ.faction;
  sys.civ.faction = f; sys.civ.rival = was && was.id !== by ? was : sys.civ.rival;
  for (const s of sys.civ.stations) s.faction = by;
  for (const p of sys.planets) for (const c of p.cities) c.owner = by;
}
export const ownerOf = (c: Pick<CityPlan, 'faction' | 'owner'>) => c.owner ?? c.faction;

// ---- Battles

export interface SiegeAt { front: Front; /** Who holds the town, and who has come for it. */ holds: number; comes: number; planet: PlanetDef; city: CityPlan }
const settledFront = (f: Front) => !!ledger?.done.some((d) => d.id === f.id);
/** The battle at a star, unless it has been decided. */
export function battleAt(star: StarRef, civ: CivDef, now = clock()): Front | null { 
  const q = called.get(star.seed); if (q && q.until > now && !settledFront(q)) return q;
  // Whoever has just won or lost here needs the rest of the watch to get over it.
  const last = ledger?.held[star.seed]; if (last && Math.floor(last.at / WATCH) === Math.floor(now / WATCH)) return null;
  const f = frontAt(star, civ, now); return f && !settledFront(f) ? f : null;
}
/** Battles that began because somebody asked for one, by star. They are not kept. `b` and `size`: who comes, and how large, if whoever asks has a mind of their own about it. */
const called = new Map<number, Front>();
export function callBattle(star: StarRef, civ: CivDef, now = clock(), o: { b?: number; size?: 1 | 2 | 3 } = {}): Front | null {
  if (!civ.faction || o.b === civ.faction.id) return null;
  const c = claims(star.pos), b = o.b ?? civ.rival?.id ?? (c.a === civ.faction.id ? c.b : c.a), seed = hash32(star.seed, now | 0, 0xca11), f: Front = { id: `x${star.seed}.${now | 0}`, a: civ.faction.id, b, size: o.size ?? 2, pay: 11_000, until: now + WATCH, seed };
  called.set(star.seed, f); return f;
}
/** Whether the part of it that is in space has been decided, with the town still to come. */
export const fleetOver = (f: Front) => !!ledger?.done.some((d) => d.id === `${f.id}:fleet`);
export const fleetWon = (f: Front): number | null => ledger?.done.find((d) => d.id === `${f.id}:fleet`)?.won ?? null;
/** Which town a battle is about, if it is between powers and there is a town. The biggest that nobody has to hold their breath in. */
export function siegeOf(front: Front | null, sys: Pick<SystemDef, 'civ' | 'planets'>): SiegeAt | null {
  if (!front || front.b >= FACTIONS.length || !ledger || firm(sys)) return null;
  const towns = sys.planets.flatMap((planet) => planet.cities.map((city) => ({ planet, city })));
  if (!towns.length) return null;
  const best = towns.sort((x, y) => Number(x.city.dome) - Number(y.city.dome) || y.city.radius - x.city.radius || x.city.seed - y.city.seed)[0]!;
  return { front, holds: front.a, comes: front.b, ...best };
}
/** Light years a victory is worth, by size, in space and on the ground. */
export const WORTH = { fleet: [0, 60, 130, 260], town: [0, 140, 260, 480] } as const;
/** Writes down how a battle ended. True if the system has changed hands. */
export function decide(front: Front, star: StarRef, won: number, how: keyof typeof WORTH, takes: boolean): boolean {
  if (!ledger) return false;
  const lost = won === front.a ? front.b : front.a, power = won < FACTIONS.length && lost < FACTIONS.length;
  // With a town still being fought over, that is where it ends.
  const id = how === 'fleet' && !takes ? `${front.id}:fleet` : front.id;
  ledger.done = [...ledger.done.filter((d) => d.id !== id), { id, won }].slice(-80);
  if (!power) return false;
  shove(won, lost, WORTH[how][front.size]!);
  if (!takes) return false;
  delete ledger.held[star.seed];
  ledger.held[star.seed] = { by: won, at: Math.round(clock()) };
  const all = Object.keys(ledger.held).sort((a, b) => ledger!.held[a]!.at - ledger!.held[b]!.at);
  if (all.length > 400) delete ledger.held[all[0]!];
  return won === front.b;
}
export function tellNews(text: string, side: number) { if (!ledger) return; ledger.news = [{ at: Math.round(clock()), text, side }, ...ledger.news].slice(0, 24); }

// ---- Service

export interface Rank { name: string; at: number; /** What comes with it. */ gives: string }
export const RANKS: readonly Rank[] = [
  { name: 'Recruit', at: 0, gives: 'Pay for every battle you fight' },
  { name: 'Private', at: 100, gives: 'Supply drops: call down a crate that heals and reloads you' },
  { name: 'Corporal', at: 300, gives: 'Two soldiers who go where you go' },
  { name: 'Sergeant', at: 700, gives: 'Artillery: shells on the place you are looking at' },
  { name: 'Lieutenant', at: 1400, gives: 'Four soldiers who go where you go' },
  { name: 'Captain', at: 2600, gives: 'Gunships: a strafing run down the street in front of you' },
  { name: 'Commander', at: 4500, gives: 'Reinforcements: a dropship with six more soldiers' },
  { name: 'Marshal', at: 8000, gives: 'Double pay, and every kind of support twice as often' },
];
export const rankFor = (merit: number) => { let n = 0; RANKS.forEach((r, i) => { if (merit >= r.at) n = i; }); return n; };
/** With whoever the player serves. Nobody takes orders from a volunteer. */
export const rankNow = (w: WarSave) => (w.side === null ? -1 : rankFor(w.merit[w.side] ?? 0));
/** What a battle pays, for how much the player did in it. */
export const battlePay = (size: 1 | 2 | 3, merit: number, won: boolean, rank: number) => Math.round(((won ? [0, 2500, 6000, 14_000][size]! : 600) + merit * 22) * (rank >= 7 ? 2 : rank >= 0 ? 1 + rank * 0.1 : 0.7) / 10) * 10;

/** How the war is going for each pair of powers that share a border and have done anything about it, furthest moved first. */
export function lines(now = clock()): { a: number; b: number; ly: number }[] {
  const out: { a: number; b: number; ly: number }[] = [];
  for (let a = 0; a < FACTIONS.length; a++) for (let b = a + 1; b < FACTIONS.length; b++) { const g = gain(a, b, now); out.push(g >= 0 ? { a, b, ly: g } : { a: b, b: a, ly: -g }); }
  return out.sort((x, y) => y.ly - x.ly);
}
export const until = (f: Front, now = clock()) => Math.max(0, f.until - now);
export { WATCH };

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x), power = (x: unknown): x is number => num(x) && !!FACTIONS[x];
/** From a save of any age or in any state. */
export function mendWar(raw: unknown): WarSave {
  const r = obj(raw) ? raw : {}, w = freshWar(), pick = <T>(t: unknown, ok: (v: unknown) => boolean) => Object.fromEntries(Object.entries(obj(t) ? t : {}).filter(([, v]) => ok(v))) as Record<string, T>;
  return {
    push: pick<number>(r.push, num), held: pick(r.held, (v) => obj(v) && power(v.by) && num(v.at)), done: Array.isArray(r.done) ? (r.done as WarSave['done']).filter((d) => obj(d) && typeof d.id === 'string' && num(d.won)) : [],
    side: power(r.side) ? r.side : null, merit: w.merit.map((_, i) => { const m = Array.isArray(r.merit) ? r.merit[i] : 0; return num(m) ? Math.max(0, m) : 0; }), won: num(r.won) ? r.won : 0, lost: num(r.lost) ? r.lost : 0,
    news: Array.isArray(r.news) ? (r.news as News[]).filter((n) => obj(n) && typeof n.text === 'string' && num(n.at) && num(n.side)) : [], known: pick<number>(r.known, power), ...(num(r.fell) && { fell: r.fell }),
  };
}
