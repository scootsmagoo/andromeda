import { Rng, hash32 } from '../core/rng';
import type { Vec3 } from '../core/math';
import type { SuitId } from './bench';
import { FOLK_OF } from './enclave-folk';
import type { CitySite } from './terrain';
import type { PeopleId } from './peoples';
import type { ArmId } from './smallarms';

/**
 * What goes on in the peoples' quarters, as data and sums: how well a people thinks of the player, what their food does, who
 * keeps what. Who they are is in enclave-folk.ts, what they ask in enclave-asks.ts, and it is all played out in game/towns/enclaves.ts.
 */

// ---- How a people thinks of the player

/** From a people who will not serve the player to one who sets a place for them. */
export type Regard = 'shut' | 'cold' | 'new' | 'known' | 'friend' | 'kin';
const STEPS: readonly (readonly [Regard, number, string])[] = [['kin', 70, 'One of their own'], ['friend', 35, 'A friend'], ['known', 12, 'Known here'], ['new', -4, 'A stranger'], ['cold', -30, 'Not welcome'], ['shut', -Infinity, 'Refused']];
export const regardOf = (mind: number): Regard => STEPS.find((s) => mind >= s[1])![0];
export const REGARD_LABEL = Object.fromEntries(STEPS.map((s) => [s[0], s[2]])) as Record<Regard, string>;
/** What everything costs, against the price on the slate. */
export const askFor = (mind: number) => ({ shut: 1.3, cold: 1.15, new: 1, known: 0.94, friend: 0.88, kin: 0.8 })[regardOf(mind)];
/** What a purchase is worth in goodwill. Nobody buys their way past being known. */
export const goodwill = (mind: number, cost: number) => (mind >= 33 ? 0 : Math.min(1.6, 0.25 + cost / 350));
/** What it takes to be let back in, credits, and where that leaves matters. */
export const amends = (mind: number) => Math.round((250 + 14 * Math.max(0, -mind)) / 10) * 10;
export const AMENDED = -6;
export const HARM = { struck: -12, killed: -45, crowd: -8 } as const;

/** What is remembered. In the save, inside the purse. */
export interface KinSave {
  /** Goodwill, -100 to 100. */ mind: Partial<Record<PeopleId, number>>;
  /** What has been eaten, and until when, by the clock. */ boosts: Partial<Record<BoostId, number>>;
  /** Things planted, by where. */ plots: Record<string, { k: string; t: number; wet: boolean }>;
  /** How many of whoever stood here have been killed, by quarter and role. */ lost: Record<string, number>;
  /** What was decided, and what has been given: 'ask:flag', 'gift'. */ said: Partial<Record<PeopleId, string[]>>;
  /** Clock time a custom was last done well, or a quarter last named, by its key. */ last: Record<string, number>;
  /** Holy cities where a light was carried to the water: each leaves something for good. See towns/inside/two-play.ts. */ blest?: string[];
}
export const freshKin = (): KinSave => ({ mind: {}, boosts: {}, plots: {}, lost: {}, said: {}, last: {} });
/** The one in a purse, made the first time anybody asks. */
export const kinSave = (p: { kin?: KinSave }): KinSave => (p.kin ??= freshKin());
export function minded(k: KinSave, p: PeopleId, by: number): number { return (k.mind[p] = Math.max(-100, Math.min(100, (k.mind[p] ?? 0) + by))); }

// ---- What there is to eat

export type BoostId = 'brisk' | 'float' | 'plated' | 'quick' | 'hush' | 'glow' | 'honed' | 'mum' | 'glide';
export const BOOSTS: Record<BoostId, { secs: number; does: string; over: string }> = {
  brisk: { secs: 300, does: 'You walk and run faster for 5 minutes.', over: 'You are back to your usual pace' },
  float: { secs: 300, does: 'The jetpack burns half as much fuel for 5 minutes.', over: 'The jetpack burns fuel as usual again' },
  plated: { secs: 300, does: 'Your shield holds 40 more for 5 minutes.', over: 'The extra shield has worn off' },
  quick: { secs: 300, does: 'Your shield refills much faster for 5 minutes.', over: 'Your shield refills at its usual speed again' },
  hush: { secs: 600, does: 'Animals mind you much less for 10 minutes.', over: 'Animals notice you as usual again' },
  glow: { secs: 420, does: 'You light up the dark around you for 7 minutes.', over: 'The glow has faded' },
  honed: { secs: 600, does: 'Everything you fire hits a third harder for 10 minutes.', over: 'Your weapons have cooled' },
  mum: { secs: 480, does: 'Nobody in town tells the police what they saw for 8 minutes.', over: 'People tell the police what they see again' },
  glide: { secs: 180, does: 'The jetpack burns no fuel for 3 minutes.', over: 'The jetpack burns fuel again' },
};
export const HUSH = 0.35, BRISK = 1.3, PLATED = 40, HONED = 1.33;

// ---- Who keeps what

export type Tint = readonly [number, number, number];
/** Something over a counter. A good is sold at what it costs at the port. */
export interface KinWare {
  id: string; name: string; note: string; cost: number; line: string;
  heal?: true; fuel?: true; boost?: BoostId; item?: readonly [string, number]; cargo?: readonly [string, number]; scarf?: Tint; coat?: Tint; arm?: ArmId; suit?: SuitId; rounds?: true;
  /** Goodwill it takes before it is even mentioned as being for sale. */ need?: number;
}
export type Role = string;
export interface Resident {
  id: Role; /** What they do. */ job: string; /** The name over the place, if it has one. */ shop?: string;
  /** What sort of fixture they belong at, best first: the ending of a fit's name. */ at: readonly string[];
  cloth: number; lines: readonly string[]; asks: readonly (readonly [string, string])[];
  wares?: readonly KinWare[]; /** Small things they pay well for, over what a counter gives. */ wants?: Readonly<Record<string, number>>;
  /** What they say of something the player once decided: by 'ask:flag'. */ after?: Readonly<Record<string, string>>;
  /** Speaks for the quarter: forgives, and gives. */ elder?: true;
}
export interface People {
  names: readonly string[]; residents: readonly Resident[];
  /** Said across the street on the way in, by how one stands. */ greet: Record<Regard, string>;
  /** Why the shutters are down. */ refuse: string; /** After somebody has been killed: `them` who came before. */ newly: string;
  pardon: string; gift: { line: string; items: Readonly<Record<string, number>>; credits?: number };
  custom: { id: CustomId; name: string; /** What it is, in one plain line. */ line: string };
}
export type CustomId = 'basin' | 'anvil' | 'harp' | 'haggle' | 'lanterns' | 'garden' | 'hum' | 'belt';
export const LIFE = FOLK_OF;

/** Names for everybody in one quarter: no two alike, and the next in line for whoever has been lost. */
export function namesOf(people: PeopleId, key: number, lost: (role: string) => number): Record<Role, string> {
  const L = LIFE[people], r = new Rng(hash32(key, 0x3a3e)), pool = L.names.map((n) => ({ n, k: r.next() })).sort((a, b) => a.k - b.k).map((x) => x.n), out: Record<Role, string> = {};
  L.residents.forEach((q, i) => { out[q.id] = pool[(i + lost(q.id) * L.residents.length) % pool.length]!; });
  return out;
}
/** Puts names where a line has a role in brackets. */
export const called = (line: string, names: Record<Role, string>) => line.replace(/\{(\w+)\}/g, (_, k: string) => names[k] ?? k);

// ---- Where a quarter is

/** Written into favours and plots: the star, the world, and the block at its heart. */
export const quarterKey = (star: string, body: number, e: { face: number; cx: number; cy: number }) => `${star}/${body}/k${e.face}-${e.cx}-${e.cy}`;
export function fromKey(key: string, star: string, body: number): { face: number; cx: number; cy: number } | null {
  const lead = `${star}/${body}/k`;
  if (!key.startsWith(lead)) return null;
  const [face, cx, cy] = key.slice(lead.length).split('-').map(Number);
  return [face, cx, cy].every((n) => Number.isInteger(n)) ? { face: face!, cx: cx!, cy: cy! } : null;
}
/** Anything on the plan of a town that can be gone to by name. */
export interface TownPlace { key: string; kind: 'enclave' | 'civic' | 'evening'; name: string; sub: string; /** What anybody should know, in a sentence or two. */ about?: string; dir: Vec3; /** A place on the pavement to be put down at, and which way to look from there. */ step: Vec3; site: CitySite | null; /** Whose, and how many blocks out from the heart it goes. */ people?: PeopleId; r?: number }
