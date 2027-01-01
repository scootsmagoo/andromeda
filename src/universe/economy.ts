import { clamp, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Purpose } from './character';
import { cultureOf, type Culture } from './culture';
import { properName } from './names';
import { PEOPLE_IDS, type PeopleId } from './peoples';
import { HOMES, type SteadKind } from './steads';
import { GOODS, GOOD as PORT_GOOD, type Good as PortGood } from './trade';
import type { PlanetDef } from './types';

/**
 * What the places of one world make, lack, and want for it. Nothing here is ever simulated: a price is worked out from the seed, the
 * clock and the few numbers a `Ledger` keeps about what the player did, and the same question at the same moment always has the same
 * answer. Prices are exponentials of a sum of reasons, so that buying and selling again never makes anything but the keeper's cut.
 */

// ---- What there is to trade

/** What a thing is for. Troubles, seasons and feasts are about these and not about particular goods. */
export type Cls = 'food' | 'drink' | 'water' | 'fuel' | 'stuff' | 'cloth' | 'tool' | 'cure' | 'fine';
export interface Ware { id: string; name: string; what: string; cls: Cls; /** Credits, one unit, where nobody is in a hurry. */ base: number }
/** What a place lives by. A place has two or three of these, and its goods come from them. */
export type Work = 'farm' | 'herd' | 'orchard' | 'weave' | 'timber' | 'quarry' | 'bees' | 'bog' | 'herbs' | 'fish' | 'boatyard' | 'salt' | 'kelp' | 'pearls' | 'well' | 'dates' | 'glass' | 'bark' | 'mine' | 'seal' | 'icecut' | 'silk' | 'filters' | 'roots' | 'forge' | 'sulphur' | 'ovens' | 'iceplant' | 'growing' | 'tanks' | 'helium' | 'panels' | 'repairs' | 'craft' | 'smiths' | 'presses' | 'staple';
const W = (id: string, name: string, cls: Cls, base: number, what: string): Ware => ({ id, name, cls, base, what });
/** What each living brings to market. */
const MADE: Record<Exclude<Work, 'craft' | 'staple'>, readonly Ware[]> = {
  farm: [W('flour', 'Flour', 'food', 18, 'Stone-ground, with some of the stone.'), W('beans', 'Dried beans', 'food', 15, 'They keep for years. People have checked.')], herd: [W('cheese', 'Hill cheese', 'food', 34, 'Wrapped in leaves. Sit upwind.'), W('hides', 'Hides', 'cloth', 29, 'Scraped, salted and mostly flat.')],
  orchard: [W('apples', 'Keeping apples', 'food', 17, 'Hard, sour, and still good in spring.'), W('cider', 'Cellar cider', 'drink', 32, 'Cloudy. So are the people who make it.')], weave: [W('blankets', 'Blankets', 'cloth', 48, 'Heavy as a dog, and about as warm.'), W('rope', 'Rope', 'stuff', 26, 'Three strands and no knots yet.')],
  timber: [W('timber', 'Timber', 'stuff', 25, 'Seasoned two winters.'), W('charcoal', 'Charcoal', 'fuel', 17, 'Light to carry. You will look like it.')], quarry: [W('stone', 'Cut stone', 'stuff', 21, 'Square, near enough.')], bees: [W('honey', 'Dark honey', 'food', 44, 'From bees with opinions.'), W('candles', 'Candles', 'fuel', 24, 'Beeswax. They smell of summer.')],
  bog: [W('peat', 'Peat bricks', 'fuel', 13, 'Burns slowly, like a grudge.')], herbs: [W('fever', 'Fever bark', 'cure', 68, 'Boil it, hold your nose, get better.')],
  fish: [W('saltfish', 'Salt fish', 'food', 22, 'Soak it, or use it to mend a boot.'), W('oil', 'Lamp oil', 'fuel', 36, 'Pressed from livers. Burns very clean.')], boatyard: [W('nets', 'Nets', 'tool', 33, 'Tarred and mended, in that order.'), W('rope', 'Rope', 'stuff', 26, 'Three strands and no knots yet.')],
  salt: [W('salt', 'Salt', 'stuff', 19, 'Grey, coarse and in everything.')], kelp: [W('kelp', 'Kelp sheets', 'food', 14, 'Dried on a roof. Gulls may have been involved.')], pearls: [W('pearls', 'Grey pearls', 'fine', 150, 'Warm to the touch. Nobody asks the shellfish.')],
  well: [W('water', 'Sweet water', 'water', 27, 'In skins, from the deep well.')], dates: [W('dates', 'Black dates', 'food', 25, 'A handful is a meal. Two is a mistake.')], glass: [W('bottles', 'Blown glass', 'fine', 72, 'Packed in straw, and prayed over.')], bark: [W('spice', 'Spice bark', 'fine', 94, 'It bites back.')],
  mine: [W('iron', 'Pig iron', 'stuff', 31, 'Heavier than it looks, and it looks heavy.'), W('coal', 'Black coal', 'fuel', 20, 'Honest dirt.')], seal: [W('blubber', 'Seal fat', 'fuel', 30, 'Lights a house, feeds a house, smells of a house.'), W('felt', 'Felt', 'cloth', 40, 'Beaten flat by people with things on their minds.')], icecut: [W('oldice', 'Old ice', 'water', 23, 'Cut from deep down, where it is blue.')],
  silk: [W('silk', 'Spore silk', 'cloth', 86, 'Combed out of the canopy by brave children’s even braver aunts.')], filters: [W('filters', 'Breathing filters', 'tool', 55, 'Woven by hand. Yours is the one with the red thread.')], roots: [W('root', 'Bitter root', 'food', 19, 'Boil four times. People who boiled it three times are not here to ask.')],
  forge: [W('ingots', 'Ingots', 'stuff', 63, 'Poured this morning. Still warm.')], sulphur: [W('brimstone', 'Sulphur', 'stuff', 30, 'Yellow bricks. Keep away from soup.')], ovens: [W('hardbread', 'Hard bread', 'food', 16, 'Baked on the bare rock. Lasts as long as the rock.')],
  iceplant: [W('bricks', 'Water bricks', 'water', 28, 'Frozen, stamped and counted.'), W('air', 'Air candles', 'cure', 42, 'Strike one and breathe for a night.')], growing: [W('greens', 'Fresh greens', 'food', 38, 'Under lamps, in rows, adored by everybody.')], tanks: [W('tankfish', 'Tank fish', 'food', 29, 'Small, grey, raised in the coolant.')],
  helium: [W('helium', 'Helium flasks', 'fuel', 88, 'Baked out of the dust. Do not breathe it for the voice.')], panels: [W('panels', 'Sun panels', 'tool', 118, 'Salvaged, washed and tested by licking.')], repairs: [W('seals', 'Door seals', 'tool', 45, 'The difference between indoors and outdoors.'), W('pumps', 'Pump parts', 'tool', 80, 'Everything on a base is a pump or depends on one.')],
  smiths: [W('tools', 'Hand tools', 'tool', 58, 'Knives, needles, hinges and one thing nobody can identify.')], presses: [W('books', 'Second-hand books', 'fine', 47, 'Some of the endings have been torn out. Some have been improved.')],
};
/** What the staple of a world is worth and what it is for, by the name `culture.ts` gives it. */
const STAPLE_CLS: Record<string, [Cls, number]> = { barley: ['food', 17], goatmilk: ['drink', 16], honey: ['food', 42], 'river eel': ['food', 31], silverfin: ['food', 21], kelp: ['food', 14], salt: ['stuff', 19], 'lamp oil': ['fuel', 35], dates: ['food', 24], glass: ['fine', 70], water: ['water', 26], spice: ['fine', 92], 'ice moss': ['food', 16], blubber: ['fuel', 30], 'old ice': ['water', 24], wool: ['cloth', 36], helium: ['fuel', 86], mushrooms: ['food', 23], iron: ['stuff', 31], 'tank fish': ['food', 29], 'slag glass': ['fine', 66], sulphur: ['stuff', 30], firebread: ['food', 17], 'rare metal': ['fine', 120], 'spore silk': ['cloth', 84], 'bitter root': ['food', 19], filters: ['tool', 54], 'acid wine': ['drink', 46], 'singing reed': ['fine', 64], lightfruit: ['food', 40], 'floating salt': ['stuff', 34], 'blue wheat': ['food', 22] };
/** The same thing under two names is one thing. */
const SAME: Record<string, string> = { honey: 'honey', kelp: 'kelp', salt: 'salt', 'lamp oil': 'oil', dates: 'dates', glass: 'bottles', water: 'water', spice: 'spice', blubber: 'blubber', 'old ice': 'oldice', helium: 'helium', iron: 'iron', 'tank fish': 'tankfish', sulphur: 'brimstone', firebread: 'hardbread', 'spore silk': 'silk', 'bitter root': 'root', filters: 'filters', 'slag glass': 'bottles' };
const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// ---- Who trades

export type HomeKind = Extract<SteadKind, 'village' | 'outland' | 'harbour' | 'moonbase'> | 'city';
/** Anywhere with a market: a stead off the roll with somebody at home, or a city. */
export interface Home { id: string; name: string; kind: HomeKind; dir: { x: number; y: number; z: number }; seed: number; people: PeopleId | null; tier: 1 | 2 | 3; purpose?: Purpose | null; /** Metres to its edge. */ radius?: number; /** Where the track leaves it, if that is one place whichever way one is going. */ gate?: { x: number; y: number; z: number } }
export const isHome = (k: string): k is HomeKind => k === 'city' || HOMES.has(k as SteadKind);

const LIVINGS = (h: Home, d: PlanetDef): readonly (readonly [Work, number])[] => {
  if (h.kind === 'city') return [['smiths', 3], ['presses', 2], ['herbs', 2], ['weave', 1], ['craft', 1.5], ['repairs', d.atmosphere ? 0.3 : 3]];
  if (h.kind === 'harbour') return [['fish', 4], ['boatyard', 2.4], ['salt', 1.8], ['kelp', 1.6], ['pearls', 0.9], ['craft', 0.6]];
  if (h.kind === 'moonbase') return [['iceplant', 3], ['growing', 2], ['tanks', 1.5], ['helium', d.type === 'ice' ? 0.5 : 2], ['panels', 1.5], ['repairs', 2], ['mine', 2], ['herbs', 0.6]];
  switch (d.type) {
    case 'desert': return [['well', 3], ['dates', 2.4], ['salt', 1.6], ['glass', 2], ['bark', 1.6], ['herd', 1.6], ['mine', 1.4], ['weave', 1.4], ['herbs', 1], ['craft', 1]];
    case 'ice': return [['seal', 3.4], ['icecut', 2], ['herd', 1.6], ['mine', 1.8], ['weave', 1.8], ['growing', 1], ['smiths', 1], ['herbs', 1], ['craft', 1]];
    case 'toxic': return [['filters', 2.6], ['silk', 2.4], ['roots', 2.4], ['mine', 1.4], ['growing', 1.4], ['herbs', 1.8], ['smiths', 1], ['craft', 1]];
    case 'molten': return [['forge', 2.6], ['sulphur', 2], ['ovens', 2.2], ['glass', 2], ['mine', 1.8], ['iceplant', 1.8], ['herbs', 1], ['craft', 1]];
    default: return [['farm', 3], ['herd', 2.6], ['orchard', 2], ['weave', 1.8], ['timber', 2], ['quarry', 1.3], ['bees', 1.4], ['bog', 1.2], ['herbs', 1.4], ['smiths', 0.8], ['craft', 1]];
  }
};
/** The part of a living that somebody can own a share in. */
const WORKS: Record<Work, string> = { farm: 'Mill', herd: 'Dairy', orchard: 'Cider Press', weave: 'Weaving Shed', timber: 'Sawmill', quarry: 'Stone Yard', bees: 'Bee Garden', bog: 'Peat Cutting', herbs: 'Dispensary', fish: 'Boat', boatyard: 'Boatyard', salt: 'Salt Pans', kelp: 'Drying Sheds', pearls: 'Pearl Beds', well: 'Well', dates: 'Date Garden', glass: 'Glassworks', bark: 'Bark Lofts', mine: 'Pit', seal: 'Smokehouse', icecut: 'Ice Cutting', silk: 'Silk Combing', filters: 'Filter Looms', roots: 'Root Cellars', forge: 'Forge', sulphur: 'Brimstone Yard', ovens: 'Ovens', iceplant: 'Ice Plant', growing: 'Growing Hall', tanks: 'Fish Tanks', helium: 'Dust Ovens', panels: 'Panel Shop', repairs: 'Workshop', craft: 'Workroom', smiths: 'Smithy', presses: 'Printing House', staple: 'Stores' };
export interface Works { name: string; work: Work; ware: Ware; cost: number }

/** Somebody who has been trading here since before the player, and noticed. */
export interface Rival { name: string; title: string; seed: number; people: PeopleId; manner: 'grand' | 'merry' | 'pious' | 'bored' | 'sharp' }

// ---- What is going on

/** What a question is asked at: seconds of play, and local days gone by, with a fraction. */
export interface Now { clock: number; day: number; /** There is fighting over this system. */ war?: boolean }
/** Something that has happened to prices for a while, at one place or everywhere. */
export interface Turn { id: string; home: Home | null; kind: 'crisis' | 'short' | 'plenty' | 'feast' | 'world' | 'war' | 'season'; cls?: readonly Cls[]; ware?: string; /** Added to the exponent, with the coming and going of it already in. */ k: number; why: string; text: string; from: number; to: number; /** Units that would put it right, and what that is called. */ want?: number; need?: string }

/** All that is saved about one world's trade. Everything may be missing. */
export interface Ledger {
  /** What the player has sold (more) or bought (less) of a thing at a place, and when that was worked out. By `home/ware`. */ glut: Record<string, [n: number, t: number]>;
  /** Units brought for a trouble, by its id. */ relief: Record<string, number>; /** Places that remember being helped, and how often. */ thanks: Record<string, number>;
  /** Goods somebody has too much of, and since when. */ corner: Record<string, number>;
  /** Shares: how many, the clock they were last paid to, what was given for them. */ shares: Record<string, [n: number, t: number, paid: number]>;
  routes: Route[]; /** Standing with the carriers: -1 not one of them. */ guild: number;
  /** The rival: how far that has got, wagers won and lost, and the one that is on. */ rival: { stage: number; won: number; lost: number; bet?: { home: string; ware: string; n: number; got: number; by: number; stake: number } | null };
  /** Undercutting the player somewhere until a time. */ under?: [home: string, ware: string, until: number] | null;
  /** Caravans held up, fading. */ robbed: [n: number, t: number];
  sales: number; profit: number;
}
/** Hired hands going to and fro. */
export interface Route { a: string; b: string; ware: string; t: number; paid: number; who: string; trips: number }
export const freshLedger = (): Ledger => ({ glut: {}, relief: {}, thanks: {}, corner: {}, shares: {}, routes: [], guild: -1, rival: { stage: 0, won: 0, lost: 0, bet: null }, under: null, robbed: [0, 0], sales: 0, profit: 0 });
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const table = <T>(x: unknown, ok: (v: unknown) => boolean): Record<string, T> => Object.fromEntries(Object.entries(obj(x) ? x : {}).filter(([, v]) => ok(v))) as Record<string, T>;
const nums = (n: number) => (v: unknown) => Array.isArray(v) && v.length === n && v.every(num);
/** A ledger out of a save in any state. What cannot be read never happened. */
export function mendLedger(raw: unknown): Ledger {
  const r = obj(raw) ? raw : {}, f = freshLedger(), q = obj(r.rival) ? r.rival : {}, b = obj(q.bet) ? q.bet : null;
  return { glut: table(r.glut, nums(2)), relief: table(r.relief, num), thanks: table(r.thanks, num), corner: table(r.corner, num), shares: table(r.shares, nums(3)),
    routes: (Array.isArray(r.routes) ? r.routes : []).filter((x): x is Route => obj(x) && typeof x.a === 'string' && typeof x.b === 'string' && typeof x.ware === 'string' && typeof x.who === 'string' && num(x.t) && num(x.paid) && num(x.trips)).slice(0, 6), guild: num(r.guild) ? r.guild : -1,
    rival: { stage: num(q.stage) ? q.stage : 0, won: num(q.won) ? q.won : 0, lost: num(q.lost) ? q.lost : 0, bet: b && typeof b.home === 'string' && typeof b.ware === 'string' && num(b.n) && num(b.got) && num(b.by) && num(b.stake) ? { home: b.home, ware: b.ware, n: b.n, got: b.got, by: b.by, stake: b.stake } : null },
    under: Array.isArray(r.under) && typeof r.under[0] === 'string' && typeof r.under[1] === 'string' && num(r.under[2]) ? [r.under[0], r.under[1], r.under[2]] : null, robbed: nums(2)(r.robbed) ? (r.robbed as [number, number]) : f.robbed, sales: num(r.sales) ? r.sales : 0, profit: num(r.profit) ? r.profit : 0 };
}

/** Seconds of play until what the player did to a price is half forgotten. */
export const HALF = 1100;
/** A year, seconds of play: long enough to notice, short enough to see come round. */
export const YEAR = 7200;
/** What the keeper keeps, each way, and the best bargain there is. */
export const CUT = 0.07, BEST = 0.045;
const SPELL = 1700, TROUBLE = 2700, SPAN = 3900, PAYDAY = 600;
const faded = (g: readonly [number, number] | undefined, clock: number, half = HALF) => (g ? g[0] * Math.pow(0.5, Math.max(0, clock - g[1]) / half) : 0);
/** Without what has been forgotten since: a price nobody would notice any more. */
export function settled(L: Ledger, clock: number): Ledger { for (const k in L.glut) if (Math.abs(faded(L.glut[k], clock)) < 0.4) delete L.glut[k]; return L; }
export const GUILD = [{ at: 0, name: 'Hand', perk: 'You can carry 4 more on your back' }, { at: 50, name: 'Carrier', perk: 'You can hire drovers to run a route for you' }, { at: 180, name: 'Factor', perk: 'Better prices everywhere, and a second and third route' }, { at: 480, name: 'Keeper of the Scales', perk: 'The best prices there are, and up to five routes' }] as const;
/** -1 is not a member. */
export const rankIn = (L: Ledger) => (L.guild < 0 ? -1 : GUILD.reduce((r, g, i) => (L.guild >= g.at ? i : r), 0));
export const edgeOf = (L: Ledger) => [0, 0, 0.005, 0.02, 0.035][rankIn(L) + 1]! + (L.rival.stage >= 9 ? 0.01 : 0);
export const maxRoutes = (L: Ledger) => [0, 0, 1, 3, 5][rankIn(L) + 1]!;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
/** 0 to 1 through the year at a latitude (the y of a direction): 0 is the first day of spring. */
export const yearAt = (d: Pick<PlanetDef, 'seed'>, y: number, clock: number) => (((clock / YEAR + (hash32(d.seed, 0x5ea5) % 1000) / 1000 + (y < 0 ? 0.5 : 0)) % 1) + 1) % 1;
export const seasonAt = (d: Pick<PlanetDef, 'seed'>, y: number, clock: number) => SEASONS[Math.floor(yearAt(d, y, clock) * 4) % 4]!;
/** Local days until the next feast, 0 while it is on. */
export function feastIn(c: Culture, day: number): number { const t = Math.floor(day), q = (((c.feast.on - t) % c.feast.every) + c.feast.every) % c.feast.every; return q === 0 ? 0 : q - (day - t); }

const CRISES: readonly { cls: Cls; need: string; say(h: Home): string }[] = [
  { cls: 'food', need: 'food', say: (h) => `The stores at ${h.name} have spoiled. People are going hungry.` }, { cls: 'food', need: 'food', say: (h) => `Blight at ${h.name}. They are down to soup, and then down to the pot.` }, { cls: 'cure', need: 'medicine', say: (h) => `There is fever at ${h.name}. One house in three has a lamp lit all night.` },
  { cls: 'fuel', need: 'fuel', say: (h) => `${h.name} has nothing left to burn, and the nights are getting longer.` }, { cls: 'water', need: 'water', say: (h) => `The water at ${h.name} has gone bad.` }, { cls: 'cloth', need: 'blankets and cloth', say: (h) => `A fire at ${h.name}. Nobody was lost, but they are sleeping in the open with what they stood up in.` },
];
const SHORT: readonly { cls: readonly Cls[]; k: number; why: string; say(h: Home): string }[] = [
  { cls: ['stuff', 'tool'], k: 0.38, why: 'Mending the roofs after a storm', say: (h) => `A storm took half the roofs off ${h.name}.` }, { cls: ['fuel'], k: 0.34, why: 'A cold spell', say: (h) => `Cold nights at ${h.name}. They are burning the good chairs.` }, { cls: ['drink', 'fine', 'food'], k: 0.3, why: 'There is a wedding', say: (h) => `Two families at ${h.name} are marrying, and neither will be outspent.` },
  { cls: ['food'], k: 0.28, why: 'The caravan is late', say: (h) => `The food caravan to ${h.name} is three days late.` }, { cls: ['fine'], k: 0.4, why: 'Somebody rich has moved in', say: (h) => `Somebody has come to ${h.name} with a great deal of money and no furniture.` }, { cls: ['cure'], k: 0.4, why: 'Coughs going round', say: (h) => `Everybody at ${h.name} has the same cough.` }, { cls: ['tool'], k: 0.36, why: 'The smith has walked out', say: (h) => `The smith at ${h.name} has walked out over a remark about a hinge.` },
];
const PLENTY: readonly { k: number; why: string; say(h: Home, w: Ware): string }[] = [
  { k: -0.42, why: 'More than they know what to do with', say: (h, w) => `${h.name} has more ${w.name.toLowerCase()} than it has room for.` }, { k: -0.36, why: 'A very good year', say: (h, w) => `A very good year for ${w.name.toLowerCase()} at ${h.name}.` }, { k: -0.3, why: 'A buyer never came', say: (h, w) => `Somebody ordered a great load of ${w.name.toLowerCase()} at ${h.name} and never came for it.` },
];
const ABROAD: readonly { cls: readonly Cls[]; k: number; why: string; text: string; raid?: boolean }[] = [
  { cls: ['stuff', 'cloth', 'tool'], k: 0.14, why: 'Raiders on the roads', text: 'There are raiders on the roads. Caravans are hiring guards, and passing on the cost.', raid: true }, { cls: ['food'], k: 0.18, why: 'A poor harvest everywhere', text: 'A poor harvest, nearly everywhere. Food is dear.' }, { cls: ['fine', 'drink'], k: 0.2, why: 'People have money to spend', text: 'People have money this season, and are spending it on things they can show a neighbour.' },
  { cls: ['fuel'], k: 0.18, why: 'Everybody is laying in fuel', text: 'The old people say a hard winter is coming. Everybody is laying in fuel.' }, { cls: ['cloth', 'stuff'], k: -0.16, why: 'Off-world traders have flooded it', text: 'An off-world trader has sold off a whole hold of cloth and timber, and gone.' }, { cls: ['cure'], k: 0.2, why: 'Healers are stocking up', text: 'The healers have been told to expect a bad season, and are stocking up.' },
];
/** Comes in and goes out again, so that no price ever jumps. */
const swell = (x: number, up = 0.12, down = 0.8) => (x <= 0 || x >= 1 ? 0 : smoothstep(0, up, x) * (1 - smoothstep(down, 1, x)));

/** One reason a price is what it is. */
export interface Reason { k: number; why: string }
/** Two places and how far apart, metres. */
export interface Far { home: Home; metres: number }

/** The trade of one world. Make one with `economyOf` in game/steads/market.ts, or from a list of homes. */
export class Economy {
  readonly culture: Culture; readonly wares: readonly Ware[]; readonly ware: Readonly<Record<string, Ware>>; readonly rival: Rival; readonly guild: string;
  private at: Map<string, number>; private living: readonly (readonly Work[])[]; private made: readonly ReadonlySet<string>[]; private need: readonly Readonly<Record<string, number>>[]; private told = { key: '', list: [] as Turn[] };
  constructor(readonly def: Pick<PlanetDef, 'seed' | 'type' | 'name' | 'radius'> & { atmosphere?: unknown }, readonly homes: readonly Home[]) {
    const c = (this.culture = cultureOf(def)), d = def as PlanetDef, n = homes.length; this.at = new Map(homes.map((h, i) => [h.id, i]));
    // A living or two each, then whatever nobody does and somebody must.
    const live = homes.map((h) => { const r = new Rng(hash32(h.seed, 0xec0)), bag = LIVINGS(h, d).map((q) => [...q] as [Work, number]), out: Work[] = []; while (out.length < (h.tier > 1 || h.kind === 'city' ? 2 : 1) + (r.chance(0.35) ? 1 : 0) && bag.length) { const w = r.weighted(bag); out.push(w); bag.splice(bag.findIndex((b) => b[0] === w), 1); } return out; });
    const r = new Rng(hash32(def.seed, 0xec1)), some = (w: Work, least: number, ok: (h: Home) => boolean = () => true) => { for (let tries = 0; live.filter((l) => l.includes(w)).length < Math.min(least, n) && tries < 40; tries++) { const i = r.int(0, n - 1); if (!live[i]!.includes(w) && (ok(homes[i]!) || tries > 24)) live[i]!.push(w); } };
    if (n) { some('staple', Math.max(1, Math.round(n * 0.28)), (h) => h.kind !== 'city'); some('craft', Math.max(1, Math.round(n * 0.14))); some('herbs', 1); some('smiths', 1); }
    const [cls, base] = STAPLE_CLS[c.staple.name] ?? ['food', 20], staple = W(SAME[c.staple.name] ?? c.staple.name.replace(/\W+/g, ''), title(c.staple.name), cls, base, `${title(c.staple.what)}.`), craft = W('craft', title(c.craft.name), 'fine', 112, `${title(c.craft.what)}.`);
    const of = (w: Work): readonly Ware[] => (w === 'craft' ? [craft] : w === 'staple' ? [staple] : MADE[w]).map((x) => (x.id === staple.id ? staple : x));
    // A dozen names are as many as anybody can hold in their head: the staple, the craft, something for every want, and then whatever most places make.
    const count = new Map<string, { w: Ware; n: number }>(); for (const l of live) for (const w of l) for (const q of of(w)) { const o = count.get(q.id); if (o) o.n++; else count.set(q.id, { w: q, n: 1 }); }
    const pool = [...count.values()].map((q) => ({ ...q, n: q.n + r.range(0, 0.9) })).sort((a, b) => b.n - a.n), list: Ware[] = []; const add = (w?: Ware) => { if (w && list.length < 12 && !list.some((q) => q.id === w.id)) list.push(w); };
    if (n) { add(staple); add(craft); for (const k of ['food', 'cure', 'fuel', 'tool', 'cloth', 'stuff', 'water', 'drink'] as const) add(pool.find((q) => q.w.cls === k && !list.includes(q.w))?.w); for (const q of pool) add(q.w); }
    this.wares = list; this.ware = Object.fromEntries(list.map((w) => [w.id, w])); this.living = live;
    this.made = live.map((l, i) => { const o = new Set<string>(); for (const w of l) for (const q of of(w)) if (this.ware[q.id]) o.add(q.id); if (!o.size) o.add(list[hash32(homes[i]!.seed, 3) % Math.max(1, list.length)]?.id ?? ''); return o; });
    // What a place goes without: taste, how far off the nearest maker is, and what its own work uses up.
    this.need = homes.map((h, i) => { const q = new Rng(hash32(h.seed, 0xec2)), mine = this.made[i]!, out: Record<string, number> = {}; for (const w of list) { const t = q.range(-1, 1); if (mine.has(w.id)) { out[w.id] = -0.44 - 0.08 * t; continue; } let far = 1e9; for (let j = 0; j < n; j++) if (this.made[j]!.has(w.id)) far = Math.min(far, this.metres(h, homes[j]!)); out[w.id] = clamp(0.16 + 0.2 * t + 0.2 * smoothstep(8e3, 120e3, far) + (h.kind === 'moonbase' && (w.cls === 'food' || w.cls === 'fine') ? 0.14 : 0) + (h.kind === 'harbour' && (w.cls === 'stuff' || w.id === 'nets') ? 0.1 : 0) + (h.kind === 'city' && (w.cls === 'food' || w.cls === 'fine') ? 0.1 : 0) - (h.kind === 'city' ? 0.06 : 0), -0.1, 0.62); } return out; });
    const s = hash32(def.seed, 0x21fa1), rr = new Rng(s); this.rival = { name: `${properName(rr)} ${properName(rr)}`, title: rr.pick(['Buys low. Says so', 'In salt, wool and other people’s misfortunes', 'Trader, from a long line of them', 'Has been doing this for forty years', 'Owns the other half of everything']), seed: s, people: rr.pick(PEOPLE_IDS), manner: rr.pick(['grand', 'merry', 'pious', 'bored', 'sharp'] as const) };
    this.guild = `The Carriers of ${c.home}`;
  }
  home(id: string): Home | null { const i = this.at.get(id); return i === undefined ? null : this.homes[i]!; }
  private i(h: Home) { const i = this.at.get(h.id); if (i === undefined) throw new Error(`${h.name} has no market on ${this.def.name}`); return i; }
  /** Along the ground. */
  metres(a: Pick<Home, 'dir'>, b: Pick<Home, 'dir'>) { const p = a.dir, q = b.dir; return 2 * Math.asin(clamp(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / 2, 0, 1)) * this.def.radius; }
  /** What it makes, and lives by. */
  makes(h: Home): Ware[] { const s = this.made[this.i(h)]!; return this.wares.filter((w) => s.has(w.id)); }
  works(h: Home): Work[] { return [...this.living[this.i(h)]!]; }
  /** What it goes without even in a good year, the worst of it first. */
  lacks(h: Home): Ware[] { const q = this.need[this.i(h)]!; const l = this.wares.filter((w) => q[w.id]! > -0.2).sort((a, b) => q[b.id]! - q[a.id]!); return l.filter((w, i) => i < 2 || (i < 4 && q[w.id]! > 0.2)); }

  // ---- What is going on

  /** Everything that is pushing prices about just now, anywhere. Depends on nothing the player did, but for what has been put right. */
  turns(now: Now, L: Ledger): readonly Turn[] {
    const key = `${Math.floor(now.clock / 4)}.${Math.floor(now.day * 40)}.${!!now.war}.${JSON.stringify(L.relief)}`; if (this.told.key === key) return this.told.list;
    const out: Turn[] = [], t = now.clock, S = this.def.seed, H = this.homes; if (!H.length) return out;
    // One place on every world is in real trouble, nearly always.
    for (const e of [Math.floor(t / TROUBLE)]) {
      const x = t / TROUBLE - e, h = H[hash32(S, 0xc4, e) % H.length]!, have = CRISES.filter((q) => this.wares.some((w) => w.cls === q.cls)), q = have[hash32(S, 0xc5, e) % Math.max(1, have.length)]; if (!q) break;
      const id = `c${e}`, want = 8 + 5 * h.tier + (h.kind === 'city' ? 20 : 0), left = clamp(1 - (L.relief[id] ?? 0) / want, 0, 1), k = 0.8 * swell(x, 0.1, 0.9) * left; if (k > 0.01) out.push({ id, home: h, kind: 'crisis', cls: [q.cls], k, why: `They are desperate for ${q.need}`, text: q.say(h), from: e * TROUBLE, to: (e + 1) * TROUBLE, want, need: q.need });
    }
    for (const h of H) {
      const at = t + (hash32(h.seed, 0x0ff) % SPELL), e = Math.floor(at / SPELL), x = at / SPELL - e, r = new Rng(hash32(h.seed, 0x57e11, e)), from = t - x * SPELL, to = from + SPELL, id = `${h.id}.${e}`; if (!r.chance(0.34)) continue;
      if (r.chance(0.42)) { const w = r.pick(this.makes(h)), q = r.pick(PLENTY); out.push({ id, home: h, kind: 'plenty', ware: w.id, k: q.k * swell(x), why: q.why, text: q.say(h, w), from, to }); } else { const q = r.pick(SHORT); out.push({ id, home: h, kind: 'short', cls: q.cls, k: q.k * swell(x), why: q.why, text: q.say(h), from, to }); }
    }
    { const e = Math.floor(t / SPAN), x = t / SPAN - e, r = new Rng(hash32(S, 0xab0, e)); if (r.chance(0.7)) { const q = r.pick(ABROAD); out.push({ id: `w${e}`, home: null, kind: 'world', cls: q.cls, k: q.k * swell(x), why: q.why, text: q.text, from: e * SPAN, to: (e + 1) * SPAN }); } }
    const f = feastIn(this.culture, now.day), F = this.culture.feast; if (f < 1.4) out.push({ id: 'feast', home: null, kind: 'feast', cls: ['drink', 'food', 'fine'], k: 0.22 * (f <= 0 ? 1 - smoothstep(0.55, 0.98, now.day - Math.floor(now.day)) : 1 - f / 1.4), why: f <= 0 ? `${F.name} is today` : `${F.name} is coming`, text: f <= 0 ? `It is ${F.name}. ${F.what}` : `${F.name} is nearly here. Everybody wants something to drink and something to show.`, from: t, to: t });
    if (now.war) out.push({ id: 'war', home: null, kind: 'war', cls: ['fuel', 'cure', 'stuff'], k: 0.24, why: 'There is a war on', text: 'There is fighting in this system. Fuel, metal and medicine are dear, and everybody is counting tins.', from: t, to: t });
    this.told = { key, list: out }; return out;
  }
  /** Whether caravans go about with guards just now. */
  raiders(now: Now) { const e = Math.floor(now.clock / SPAN), r = new Rng(hash32(this.def.seed, 0xab0, e)); return r.chance(0.7) && !!r.pick(ABROAD).raid; }
  crisis(now: Now, L: Ledger): Turn | null { return this.turns(now, L).find((t) => t.kind === 'crisis') ?? null; }
  private fits(t: Turn, h: Home, w: Ware) { return (!t.home || t.home === h) && (t.ware ? t.ware === w.id : !!t.cls?.includes(w.cls)); }

  // ---- Prices

  /** Why it costs what it does here, the strongest reason first, leaving out what the player did. */
  reasons(h: Home, w: Ware, now: Now, L: Ledger): Reason[] {
    const i = this.i(h), n = this.need[i]![w.id] ?? 0.2, out: Reason[] = [{ k: n, why: this.made[i]!.has(w.id) ? 'They make it here' : n > 0.38 ? 'Nobody makes it anywhere near' : n > 0.2 ? 'They have to send away for it' : n < 0.02 ? 'Nobody here much cares for it' : 'They have enough' }];
    for (const t of this.turns(now, L)) if (this.fits(t, h, w)) out.push({ k: t.k, why: t.why });
    if (this.def.atmosphere !== null && h.kind !== 'city' && h.kind !== 'moonbase') {
      const y = yearAt(this.def, h.dir.y, now.clock), cold = Math.cos((y - 0.875) * Math.PI * 2), ripe = Math.cos((y - 0.625) * Math.PI * 2), m = Math.min(1, Math.abs(h.dir.y) * 1.7);
      if (w.cls === 'fuel' || w.cls === 'cloth') out.push({ k: 0.15 * cold * m, why: cold > 0 ? 'It is winter' : 'Nobody is cold' }); if (w.cls === 'food' || w.cls === 'drink') out.push({ k: -0.13 * ripe * m, why: ripe > 0 ? 'The harvest is in' : 'Nothing is ripe yet' });
    }
    out.push({ k: 0.05 * Math.sin(now.clock / 310 + (hash32(h.seed, hash32(this.def.seed, w.base)) % 628) / 100), why: '' });
    const c = L.corner[w.id]; if (c !== undefined) out.push({ k: 0.42 * smoothstep(0, 240, now.clock - c), why: 'Somebody has bought it all up' });
    if (L.under && L.under[0] === h.id && L.under[1] === w.id && now.clock < L.under[2]) out.push({ k: -0.2, why: `${this.rival.name} is underselling it` });
    return out.sort((a, b) => +!a.why - +!b.why || Math.abs(b.k) - Math.abs(a.k));
  }
  /** What the player has done to it, in units: more if they sold, less if they bought. */
  glut(h: Home, id: string, now: Now, L: Ledger) { return faded(L.glut[`${h.id}/${id}`], now.clock); }
  /** How much one unit moves a price: a city hardly notices what would be the talk of a village. */
  private stiff(h: Home) { return h.kind === 'city' ? 0.009 : [0.03, 0.024, 0.018][h.tier - 1]!; }
  /** 1 is what it is worth, going by the whole world. */
  level(h: Home, w: Ware, now: Now, L: Ledger) { let k = -this.stiff(h) * this.glut(h, w.id, now, L); for (const r of this.reasons(h, w, now, L)) k += r.k; return Math.exp(clamp(k, -1.6, 1.9)); }
  /** What one is worth here at this moment, before the keeper takes a cut. */
  mid(h: Home, w: Ware, now: Now, L: Ledger) { return w.base * this.level(h, w, now, L); }
  /** What they say they want for `n` of it, or give. The price moves as they go, and comes back the same way, so there is nothing to be had by going round and round. */
  quote(h: Home, w: Ware, n: number, buy: boolean, now: Now, L: Ledger, edge = edgeOf(L)): number { return n <= 0 ? 0 : this.sum(this.mid(h, w, now, L), this.stiff(h), n, buy, edge); }
  private sum(p: number, k: number, n: number, buy: boolean, edge: number) { const e = clamp(edge, 0, BEST); return buy ? Math.max(1, Math.ceil(((p * (Math.exp(k * n) - 1)) / k) * (1 + CUT - e))) : Math.max(0, Math.floor(((p * (1 - Math.exp(-k * n))) / k) * (1 - CUT + e))); }
  /** How many they have to sell. */
  stock(h: Home, w: Ware, now: Now, L: Ledger): number {
    const i = this.i(h), made = this.made[i]!.has(w.id), need = this.need[i]![w.id] ?? 0, r = hash32(h.seed, hash32(w.base, Math.floor(now.clock / SPELL))) % 7; if (L.corner[w.id] !== undefined && !made) return 0;
    const bad = this.turns(now, L).some((t) => t.kind === 'crisis' && t.home === h && this.fits(t, h, w)); if (bad) return 0;
    const own = made ? 14 + 8 * h.tier + r + (h.kind === 'city' ? 26 : 0) : need > 0.38 ? 0 : need > 0.2 ? r % 3 : 2 + h.tier * 2 + (r % 4) + (h.kind === 'city' ? 8 : 0); const g = this.glut(h, w.id, now, L); /* What a place had to send for has gone into cupboards and is not for sale again. */ return Math.max(0, Math.floor(own + (made ? Math.min(24, g) : Math.min(0, g))));
  }
  /** Writes down that the player sold `n` of something here, or bought it if that is less than nothing. */
  move(h: Home, id: string, n: number, now: Now, L: Ledger) { L.glut[`${h.id}/${id}`] = [Math.round((this.glut(h, id, now, L) + n) * 100) / 100, Math.round(now.clock)]; for (const k in L.glut) if (Math.abs(faded(L.glut[k], now.clock)) < 0.4) delete L.glut[k]; }

  // ---- From other worlds

  /** What they would take off a ship from the stars: two or three things a port sells. They have none to sell themselves. */
  wants(h: Home, now: Now, L: Ledger): { good: PortGood; each: number; why: string }[] {
    const r = new Rng(hash32(h.seed, 0xec3)), pool = GOODS.filter((g) => ['tea', 'parts', 'meds', 'optics', 'charts', 'grain', 'fruit'].includes(g.id)), out: { good: PortGood; each: number; why: string }[] = [], bad = this.crisis(now, L); if (h.kind === 'city') return [];
    const say = (g: PortGood, k: number, why: string) => out.push({ good: g, each: g.base * k * Math.exp(-0.05 * this.glut(h, `x:${g.id}`, now, L)), why }); if (bad?.home === h && bad.cls![0] === 'cure') say(PORT_GOOD.meds!, 1.75, bad.why); if (bad?.home === h && bad.cls![0] === 'food') say(PORT_GOOD.grain!, 1.9, bad.why);
    const left = pool.filter((g) => !out.some((o) => o.good === g)); while (out.length < 2 + (h.tier > 1 ? 1 : 0)) { const g = left.splice(r.int(0, left.length - 1), 1)[0]!; say(g, r.range(1.08, 1.34), 'Not to be had on this world'); } return out;
  }
  sellPort(h: Home, good: string, n: number, now: Now, L: Ledger) { const q = this.wants(h, now, L).find((x) => x.good.id === good); return q ? this.sum(q.each, 0.05, n, false, 0) : 0; }
  /** What something from another world fetches here, as a thing nobody has seen before. The first few do well. */
  sellOdd(h: Home, key: string, base: number, n: number, now: Now, L: Ledger) { return this.sum(base * 1.45 * Math.exp(-0.06 * this.glut(h, `o:${key}`, now, L)), 0.06, n, false, 0); }

  // ---- Where to take it

  /** Who would pay best for it, counting what the road costs in patience: nearest good price first. */
  better(w: Ware, from: Home, now: Now, L: Ledger, most = 3): (Far & { each: number; level: number })[] { const e = edgeOf(L); return this.homes.filter((h) => h !== from).map((h) => ({ home: h, metres: this.metres(from, h), level: this.level(h, w, now, L), each: this.quote(h, w, 1, false, now, L, e) })).sort((a, b) => b.each / (1 + b.metres / 900e3) - a.each / (1 + a.metres / 900e3)).slice(0, most); }
  /** The one thing worth taking from one place to another, for anybody setting out with an empty cart. */
  load(a: Home, b: Home, now: Now, L: Ledger): Ware | null { let best: Ware | null = null, k = 1.04; for (const w of this.wares) { if (!this.made[this.i(a)]!.has(w.id) && this.need[this.i(a)]![w.id]! > 0.1) continue; const q = this.level(b, w, now, L) / this.level(a, w, now, L); if (q > k) { k = q; best = w; } } return best ?? this.makes(a)[0] ?? null; }

  // ---- Owning things

  worksAt(h: Home): Works { const i = this.i(h), l = this.living[i]!, r = new Rng(hash32(h.seed, 0xec4)), work = l[r.int(0, l.length - 1)]!, own = this.makes(h), ware = own.find((w) => (work === 'craft' ? w.id === 'craft' : work === 'staple' ? w === this.wares[0] : MADE[work].some((m) => m.id === w.id))) ?? own[0] ?? this.wares[0]!, n = properName(r); return { work, ware, name: work === 'fish' ? `The ${n}` : `${n}’s ${WORKS[work]}`, cost: 500 + 180 * h.tier + 5 * ware.base + (h.kind === 'city' ? 400 : 0) }; }
  /** What the next share costs: everybody else at the table wants more each time. */
  shareCost(h: Home, L: Ledger) { const n = L.shares[h.id]?.[0] ?? 0; return n >= 3 ? null : Math.round((this.worksAt(h).cost * (1 + 0.35 * n)) / 10) * 10; }
  /** What shares have earned since they were last paid: a payday every ten minutes, better when what the works makes is dear. Nobody keeps it for more than six hours of them. */
  dividend(h: Home, now: Now, L: Ledger): { due: number; paydays: number } {
    const s = L.shares[h.id]; if (!s) return { due: 0, paydays: 0 }; const W1 = this.worksAt(h), from = Math.floor(s[1] / PAYDAY), to = Math.floor(now.clock / PAYDAY), n = Math.min(36, Math.max(0, to - from)), blank = freshLedger(); let due = 0;
    for (let e = to - n + 1; e <= to; e++) { const r = hash32(h.seed, 0xd1f, e) % 100, k = this.level(h, W1.ware, { clock: e * PAYDAY, day: 0.5 + this.culture.feast.on + 1 }, blank) / Math.exp(this.need[this.i(h)]![W1.ware.id]!); due += W1.cost * 0.05 * (0.55 + 0.009 * r) * clamp(k, 0.6, 1.7); } return { due: Math.round(due * s[0]), paydays: n };
  }
  /** What one run by hired hands takes, seconds, and costs to set up. */
  haul(a: Home, b: Home) { const km = this.metres(a, b) / 1e3; return { secs: Math.round(260 + km * 7), cost: Math.round((620 + km * 5) / 10) * 10, wage: Math.round(14 + km * 0.35), units: 10 }; }
  /** What one run would make at a given moment, before anything goes wrong. */
  run(r: Pick<Route, 'a' | 'b' | 'ware'>, clock: number, L: Ledger = freshLedger()): number { const a = this.home(r.a), b = this.home(r.b), w = this.ware[r.ware]; if (!a || !b || !w) return 0; const H = this.haul(a, b), now = { clock, day: this.culture.feast.on + 1.5 }, e = edgeOf(L), blank = freshLedger(); return this.quote(b, w, H.units, false, now, blank, e) - this.quote(a, w, H.units, true, now, blank, e) - H.wage; }
  /** What hired hands have made of a route since they were last asked. Looks at no more than thirty runs. */
  tally(r: Route, now: Now, L: Ledger): { pay: number; trips: number; lost: number; idle: number; t: number } {
    const a = this.home(r.a), b = this.home(r.b); if (!a || !b) return { pay: 0, trips: 0, lost: 0, idle: 0, t: now.clock }; const H = this.haul(a, b), all = Math.floor((now.clock - r.t) / H.secs), n = clamp(all, 0, 30); let pay = 0, lost = 0, idle = 0;
    for (let i = 0; i < n; i++) { const t = r.t + (all - n + i + 1) * H.secs, k = this.run(r, t, L); if (hash32(a.seed, b.seed, Math.round(t)) % 100 < (this.raiders({ clock: t, day: 0 }) ? 14 : 5)) { lost++; pay -= Math.round(0.6 * H.units * this.ware[r.ware]!.base); } else if (k <= 0) { idle++; pay -= Math.round(H.wage / 2); } else pay += k; }
    return { pay, trips: n, lost, idle, t: r.t + all * H.secs };
  }

  // ---- Having too much of something

  /** What the makers of it have between them in an ordinary week. */
  supply(w: Ware) { let n = 0; for (const [i, h] of this.homes.entries()) if (this.made[i]!.has(w.id)) n += 17 + 8 * h.tier + (h.kind === 'city' ? 26 : 0); return n; }
  /** 0 to 1 and over: how much of it the player is sitting on. At `GRIP` people notice. */
  grip(w: Ware, held: number) { return held / Math.max(30, this.supply(w)); }

  /** Who is where: the rival goes round the world a quarter of an hour at a place. */
  rivalAt(now: Now): Home | null { const H = this.homes; return H.length ? H[hash32(this.rival.seed, Math.floor(now.clock / 900)) % H.length]! : null; }
  /** What people are saying, the most pressing first. Plain sentences. */
  news(now: Now, L: Ledger): { text: string; home: Home | null; kind: Turn['kind'] | 'rival' | 'corner' }[] {
    const order = { crisis: 0, war: 1, feast: 2, world: 3, plenty: 4, short: 4, season: 5 } as const, out: ReturnType<Economy['news']> = this.turns(now, L).filter((t) => Math.abs(t.k) > 0.05).sort((a, b) => order[a.kind] - order[b.kind] || Math.abs(b.k) - Math.abs(a.k)).map((t) => ({ text: t.text, home: t.home, kind: t.kind }));
    for (const id in L.corner) if (this.ware[id]) out.unshift({ text: `There is no ${this.ware[id]!.name.toLowerCase()} to be had anywhere. People say an android has it all.`, home: null, kind: 'corner' });
    const r = this.rivalAt(now); if (r) out.splice(Math.min(3, out.length), 0, { text: `${this.rival.name} is at ${r.name}, ${['buying', 'selling', 'asking about', 'sneering at'][hash32(this.rival.seed, Math.floor(now.clock / 900), 1) % 4]} ${this.wares[hash32(this.rival.seed, Math.floor(now.clock / 900), 2) % this.wares.length]!.name.toLowerCase()}.`, home: r, kind: 'rival' });
    return out;
  }
}
/** Holding this much of what there is counts as holding all of it; and under this it is over. */
export const GRIP = 0.5, LOOSE = 0.25;
