import { Rng, hash32 } from '../../core/rng';
import type { Rgb } from '../../core/math';
import { cellHash, type CityLayout } from '../citylayout';
import type { HullStyle } from '../civ';
import { flavourOf } from './index';
import { FLAVOURS, type Flavour } from './skyline/shape';

/**
 * Every port of a city world that is not in the Metropole: who meets one there, what there is to play beside the pads, and what they say. Which
 * of it is where comes out of the address, so that it is the same for everybody. Pure; the ports themselves: game/steads/layers/abroad.
 */
export type GameId = 'cups' | 'race' | 'auction' | 'bell' | 'song' | 'supper' | 'quiz' | 'index';
export const GAME: Record<GameId, { name: string; plate: string; what: string }> = {
  cups: { name: 'Follow the ball', plate: 'FOLLOW THE BALL', what: 'Three cups and a ball. Watch the right one and your money doubles' },
  race: { name: 'The duck race', plate: 'CLOCKWORK DUCKS', what: 'Four clockwork ducks. Back one and see' },
  auction: { name: 'The blind auction', plate: 'SOLD AS FOUND', what: 'Boxes nobody has opened, sold to whoever is last to lose their nerve' },
  bell: { name: 'The shift bell', plate: 'RING THE BELL', what: 'A hammer, a post and a bell at the top of it' },
  song: { name: 'The open stage', plate: 'ANYBODY MAY SING', what: 'A stage, a lamp, and whoever gets up' },
  supper: { name: 'The long table', plate: 'SUPPER', what: 'Supper for a whole stair, and nobody to carry it' },
  quiz: { name: 'The examination', plate: 'EXAMINATIONS', what: 'Three questions. There is an official answer to each, and there is the other one' },
  index: { name: 'The Even Index', plate: 'THE EVEN INDEX', what: 'A row of numbers. Say whether the next is higher or lower' },
};
/** What is played where, the likeliest first. */
const OF: Record<Flavour, readonly (readonly [GameId, number])[]> = {
  homes: [['supper', 5], ['cups', 2], ['race', 2]], finance: [['index', 5], ['auction', 3]], lights: [['song', 5], ['cups', 3]], market: [['auction', 5], ['cups', 3], ['supper', 1]],
  works: [['bell', 5], ['race', 2], ['supper', 1]], folk: [['cups', 3], ['song', 3], ['supper', 2], ['race', 1]], grand: [['quiz', 5], ['index', 2]], green: [['race', 5], ['supper', 2], ['song', 1]],
};
export const SORT: Record<Flavour, string> = { homes: 'homes', finance: 'finance', lights: 'bright lights', market: 'markets', works: 'works and foundries', folk: 'many peoples', grand: 'avenues and offices', green: 'gardens' };
interface Who { name: string; coat: Rgb; trim: Rgb }
const WHO: Record<Flavour, readonly Who[]> = {
  homes: [{ name: 'Aunt Bettony', coat: [0.34, 0.16, 0.05], trim: [0.1, 0.26, 0.3] }, { name: 'Osric Plum', coat: [0.1, 0.2, 0.28], trim: [0.5, 0.3, 0.08] }],
  finance: [{ name: 'Miss Tally', coat: [0.05, 0.07, 0.14], trim: [0.5, 0.46, 0.34] }, { name: 'Percival Cope', coat: [0.12, 0.14, 0.15], trim: [0.1, 0.4, 0.4] }],
  lights: [{ name: 'Dizzy Lanternjaw', coat: [0.26, 0.03, 0.24], trim: [0.1, 0.5, 0.5] }, { name: 'Madge Halfpast', coat: [0.04, 0.06, 0.24], trim: [0.7, 0.12, 0.34] }],
  market: [{ name: 'Gib Marrow', coat: [0.1, 0.26, 0.1], trim: [0.6, 0.4, 0.08] }, { name: 'Perpetua Stall', coat: [0.42, 0.1, 0.04], trim: [0.6, 0.5, 0.2] }],
  works: [{ name: 'Clinker Joan', coat: [0.36, 0.16, 0.03], trim: [0.06, 0.06, 0.07] }, { name: 'Big Wilfred', coat: [0.1, 0.12, 0.14], trim: [0.6, 0.28, 0.03] }],
  folk: [{ name: 'Sefa Manyhands', coat: [0.05, 0.24, 0.24], trim: [0.7, 0.34, 0.08] }, { name: 'Old Quillon', coat: [0.26, 0.1, 0.3], trim: [0.5, 0.5, 0.1] }],
  grand: [{ name: 'Lady Amabel Strait', coat: [0.34, 0.3, 0.22], trim: [0.3, 0.04, 0.05] }, { name: 'Usher Tobin', coat: [0.2, 0.03, 0.04], trim: [0.5, 0.35, 0.1] }],
  green: [{ name: 'Fern Dabney', coat: [0.08, 0.26, 0.08], trim: [0.6, 0.5, 0.1] }, { name: 'Mr Moss', coat: [0.2, 0.24, 0.12], trim: [0.4, 0.14, 0.06] }],
};
const SAYS: Record<Flavour, readonly string[]> = {
  homes: ['It’s all homes here. Forty floors, one stair, and everybody knows what you had for breakfast.', 'People live here. They don’t do anything else here, and it takes them all day.'],
  finance: ['This is where the money sleeps. It sleeps better than we do.', 'Offices, all of it. Everybody here is very busy moving the same number from one building to the next.'],
  lights: ['Come back after dark. Come back now as well, but after dark you’ll see why.', 'Everything here is open late. Nothing here is open early. I have never seen the sun, and I hear it’s fine.'],
  market: ['If you can’t buy it here, somebody has just bought it. Wait a minute and buy it from them.', 'Markets, as far as you can carry things. Count your change, and then count your fingers.'],
  works: ['Foundries, mills and yards. That noise is the quiet shift.', 'Everything on this planet that’s heavy was made here, and everything that’s heavy and crooked was made on a Monday.'],
  folk: ['Nine sorts of people on one stair, and only the one argument, which is about the stair.', 'Everybody here is from somewhere else, and has been for two hundred years.'],
  grand: ['Wide streets, wide steps, and nobody quite sure which building is theirs.', 'This is the good part of town. You can tell by how far apart the benches are.'],
  green: ['Gardens, and houses that put up with them. Mind the geese.', 'It’s quiet here. People come from the middle to hear it, and they talk the whole time.'],
};
/** What sort of district an address is in, on any city world: Venar Prime was planned, and the others turned out. */
export function sortAt(L: CityLayout, face: number, cx: number, cy: number): Flavour {
  const f = flavourOf(L, face, cx, cy); if (f) return f; const t = L.look({ face, cx, cy, site: null }).temper, h = (cellHash(face + 141, cx >> 5, cy >> 5, L.N) >>> 8) & 31;
  return h < 16 ? FLAVOURS[h & 7]! : t === 'market' ? 'market' : t === 'garden' ? 'green' : t === 'works' ? 'works' : t === 'neon' ? 'lights' : t === 'grand' ? 'grand' : 'homes';
}
export interface PortPlan { key: number; seed: number; sort: Flavour; game: GameId; who: Who; cast: number; says: string }
const STYLES: readonly HullStyle[] = ['brass', 'clean', 'patched', 'crystal', 'organic', 'iron'];
/** What is at the port of an eight by eight. */
export function portPlan(L: CityLayout, face: number, cx: number, cy: number): PortPlan {
  const sort = sortAt(L, face, cx, cy), /* Another faction's world with a street plan of the same size still has people of its own. */ key = ((face * 1024 + (cx >> 3)) * 1024 + (cy >> 3)) * 8 + (flavourOf(L, face, cx, cy) ? 0 : 1 + STYLES.indexOf(L.style)), r = new Rng(hash32(key, 0xab0ad)), who = r.pick(WHO[sort]);
  return { key, seed: r.seed(), sort, game: r.weighted(OF[sort]), who, cast: r.int(0, 4), says: r.pick(SAYS[sort]) };
}

// ---- The card

/** Sorts of district seen, one bit each; prizes had; how often each game was won; where somebody would know one again, and for what. */
export interface Card { sorts: number; got: number; won: Partial<Record<GameId, number>>; at: [port: number, game: GameId][] }
export const freshCard = (): Card => ({ sorts: 0, got: 0, won: {}, at: [] });
export function mendCard(x: Card): Card {
  const n = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0); x.sorts = n(x.sorts, 255); x.got = n(x.got, CARD.length); const w: Card['won'] = {}; if (x.won && typeof x.won === 'object') for (const g of Object.keys(GAME) as GameId[]) { const k = n(x.won[g], 9999); if (k) w[g] = k; } x.won = w;
  x.at = Array.isArray(x.at) ? x.at.filter((q): q is [number, GameId] => Array.isArray(q) && typeof q[0] === 'number' && Number.isFinite(q[0]) && typeof q[1] === 'string' && q[1] in GAME).slice(-24) : []; return x;
}
export const CARD: readonly { at: number; pay: number; what: string }[] = [{ at: 3, pay: 150, what: 'Three sorts of district' }, { at: 5, pay: 350, what: 'Five sorts of district' }, { at: 8, pay: 1200, what: 'Every sort of district there is' }];
export const sortsOf = (c: Pick<Card, 'sorts'>): number => { let n = 0; for (let i = 0; i < FLAVOURS.length; i++) if (c.sorts & (1 << i)) n++; return n; };
export const bitOf = (f: Flavour) => 1 << FLAVOURS.indexOf(f);
/** A prize is worth less the more of them one has had: all, then two thirds, then half, and never less than a third. */
export const purse = (pay: number, won: number): number => Math.max(5, Math.round(pay * Math.max(0.34, 1 / (1 + 0.14 * Math.max(0, won)))));

// ---- The sums behind the games

/** Who changes places with whom, in a round of the cups. */
export function shuffles(seed: number, round: number): [number, number][] { const r = new Rng(hash32(seed, round, 0xc0b5)), out: [number, number][] = []; for (let i = 0; i < 4 + round * 2; i++) { const a = r.int(0, 2); out.push([a, (a + r.int(1, 2)) % 3]); } return out; }
export const shuffled = (at: number, l: readonly (readonly [number, number])[]): number => l.reduce((p, [a, b]) => (p === a ? b : p === b ? a : p), at);
/** What a duck pays, for one, and how likely it is to win: between them a little in the player's favour, since it is a duck race. */
export function ducks(seed: number): { name: string; pays: number; k: number }[] {
  const r = new Rng(seed), names = ['Sir Waddle', 'The Undersecretary', 'Left Foot', 'Brenda', 'Mostly Brass', 'Quite Wet', 'Inspector Bill', 'Second Helping', 'Gravy', 'The Other Brenda', 'Lord Puddle', 'Overwound'], out: { name: string; pays: number; k: number }[] = [];
  for (const pays of r.chance(0.5) ? [2, 3, 5, 8] : [2.5, 3, 4, 6]) out.push({ name: names.splice(r.int(0, names.length - 1), 1)[0]!, pays, k: 1 / pays }); for (let i = out.length - 1; i > 0; i--) { const j = r.int(0, i); [out[i], out[j]] = [out[j]!, out[i]!]; } return out;
}
export function winner(list: readonly { k: number }[], pick: number): number { let t = pick * list.reduce((n, q) => n + q.k, 0); for (let i = 0; i < list.length; i++) if ((t -= list[i]!.k) <= 0) return i; return list.length - 1; }

/** What is asked. The official answer first, and then the other one; the third is nobody's. */
export const ASKED: readonly (readonly [q: string, his: string, true_: string, silly: string])[] = [
  ['What is the shortest way between two points?', 'The one the Paramount has approved', 'A straight line, and he didn’t invent it', 'By tram'],
  ['How many people live on this planet?', 'Too many, and it is their own fault', 'Nobody has asked them', 'Two, but they move about'],
  ['What did the Paramount do before he was the Paramount?', 'He prepared', 'He sold blinds', 'Ballet'],
  ['Who built the city?', 'The Paramount, personally, on a Tuesday', 'Everybody who lives in it, and their grandparents', 'It was here when I came in'],
  ['Why does the Long Ruler point up?', 'To set an example', 'Because nobody dared to lay it down', 'For the pigeons'],
  ['What is wrong with a round table?', 'It has no head', 'Nothing. You can see everybody', 'The legs'],
  ['Where do the settler ships go?', 'To a happy and level future', 'To where somebody else already lives', 'Round the block'],
  ['What is a neighbour?', 'A person on the other side of a wall', 'A person', 'A noise'],
  ['What should one do about a crooked picture?', 'Report it', 'Look at it', 'Lean'],
  ['What is the third moon for?', 'For our protection', 'For pointing at people', 'Tides'],
];
/** The same, where nobody has heard of him. */
export const ASKED_ELSE: readonly (readonly [q: string, his: string, true_: string, silly: string])[] = [
  ['How old is the city?', 'The plaque says nine hundred years', 'Older than the plaque', 'It was here when I came in'],
  ['Who keeps the lights on?', 'The Department of Lights', 'Somebody called Maureen', 'They are on a string'],
  ['What is at the middle of a planet that is all city?', 'The foundations', 'Everybody’s lost umbrellas', 'A smaller city'],
  ['Why do the trains run overhead?', 'For the efficient use of the street', 'For the view', 'They were put in upside down'],
  ['What is a tourist?', 'A source of revenue', 'Somebody who still looks up', 'A sort of weather'],
  ['How many streets are there?', 'One fewer than on the map', 'Nobody has come back to say', 'Twelve'],
];
