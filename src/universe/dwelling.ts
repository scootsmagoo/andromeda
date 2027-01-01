import { Rng, hash32 } from '../core/rng';
import type { Culture, Dish } from './culture';
import { GATHERED, type Gathered } from './plants';
import type { SteadKind } from './steads';

/**
 * A house of one's own, in a place where other people live: what is remembered of it, what can stand in it, what grows beside it and what
 * comes out of the kitchen. Pure. Drawn by render/steads/home-*.ts, lived in by game/steads/layers/home/.
 * Nothing here ever goes off, falls down or asks where the player has been.
 */

// ---- What is kept

/** House axes: +z is out of the front door. `r` is which way it faces, radians. */
export interface Piece { k: PieceId; x: number; z: number; r: number }
/** What is in a bed, and the clock when it went in. */
export type Bed = [crop: number, at: number] | null;
/** Who wrote, what about, when, and whether it has been opened. */
export interface Letter { from: string; text: string; at: number; read?: 1 }
export interface Home { /** Stead it stands by. */ s: string; at: number; f: Piece[]; g: Bed[]; /** What the door is painted. */ door?: number }
export interface Life {
  home?: Home; /** What people here call the player. */ name?: string;
  /** Small rites gone through, in order. */ rites: string[];
  /** Friends by stead and number: how far it has got, when last, and their name. */ pals: Record<string, [stage: number, at: number, name: string, arc: number, warm?: 1]>;
  /** What is in the larder: crops by number (`c0`), dishes by number (`d0`). */ larder: Record<string, number>;
  /** Figures found in the sky. */ sky: number[]; post: Letter[]; /** Day the post last came. */ day: number;
  /** What the council put up because the player's hand went up for it. */ vote?: number;
  /** Beasts watched for long enough to know them. */ beasts: string[]; /** Dishes cooked, games won, best skip of a stone. */ cooked: number[]; won: number; skip: number; tunes: number;
}
export interface Shot { id: number; w: string; at: number; what: string; /** Painted rather than photographed. */ art?: 1 }
export interface HomeBag { v: 1; w: Record<string, Life>; shots: Shot[]; told: string[] }
export const freshBag = (): HomeBag => ({ v: 1, w: {}, shots: [], told: [] });
export const freshLife = (): Life => ({ rites: [], pals: {}, larder: {}, sky: [], post: [], day: -1, beasts: [], cooked: [], won: 0, skip: 0, tunes: 0 });

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x), str = (x: unknown): x is string => typeof x === 'string';
const nums = (x: unknown) => (Array.isArray(x) ? x.filter(num) : []), strs = (x: unknown) => (Array.isArray(x) ? x.filter(str) : []), table = <T>(x: unknown, ok: (v: unknown) => boolean) => Object.fromEntries(Object.entries(obj(x) ? x : {}).filter(([, v]) => ok(v))) as Record<string, T>;
/** In place, since whoever keeps the save holds on to the same object. */
export function mendBag(raw: HomeBag): HomeBag {
  const b = raw as unknown as Record<string, unknown>; b.v = 1; if (!obj(b.w)) b.w = {}; const W = b.w as Record<string, unknown>;
  for (const k in W) if (obj(W[k])) mendLife(W[k] as unknown as Life); else delete W[k];
  b.shots = (Array.isArray(b.shots) ? b.shots : []).filter((s) => obj(s) && num(s.id) && str(s.w) && str(s.what) && num(s.at)); b.told = strs(b.told); return raw;
}
function mendLife(raw: Life): Life {
  const l = raw as unknown as Record<string, unknown>; l.rites = strs(l.rites); l.larder = table(l.larder, (v) => num(v) && v > 0); l.pals = table(l.pals, (v) => Array.isArray(v) && num(v[0]) && num(v[1]) && str(v[2]) && num(v[3]));
  l.sky = nums(l.sky); l.beasts = strs(l.beasts); l.cooked = nums(l.cooked); for (const k of ['won', 'skip', 'tunes'] as const) if (!num(l[k])) l[k] = 0; if (!num(l.day)) l.day = -1; if (!str(l.name)) delete l.name; if (!num(l.vote)) delete l.vote;
  l.post = (Array.isArray(l.post) ? l.post : []).filter((p) => obj(p) && str(p.from) && str(p.text) && num(p.at)).slice(-POST);
  const h = l.home; if (!obj(h) || !str(h.s)) delete l.home; else { if (!num(h.at)) h.at = 0; h.f = (Array.isArray(h.f) ? h.f : []).filter((p) => obj(p) && str(p.k) && p.k in PIECES && num(p.x) && num(p.z) && num(p.r)).slice(0, MOST); const g = Array.isArray(h.g) ? h.g : []; h.g = Array.from({ length: BEDS }, (_, i) => { const q: unknown = g[i]; return Array.isArray(q) && num(q[0]) && num(q[1]) ? q : null; }); if (!num(h.door)) delete h.door; }
  return raw;
}
export const POST = 14, BEDS = 6, MOST = 44;

// ---- The house

/** Half the room, its height, and how deep the porch is. Everybody builds round the same twelve paces; it is the style that differs. */
export const ROOM = { w: 4.7, d: 3.7, h: 2.75, porch: 2.6 } as const;
export const PRICE: Partial<Record<SteadKind, number>> & { flat: number } = { village: 2400, harbour: 3000, outland: 1200, moonbase: 3600, flat: 4000 };
/** Cheaper for people they know, and nothing at all for family. */
export const priceFor = (kind: keyof typeof PRICE, regard: number) => (regard >= 80 ? 0 : Math.round(((PRICE[kind] ?? 2400) * (1 - Math.min(0.6, regard / 100))) / 20) * 20);
export interface Lay { x: number; z: number; y: number; /** How uneven, metres. */ rough: number; /** Radians from facing the sunset. */ turn: number }
/**
 * Where to put it: just outside the last houses, on the gentlest dry ground there is. `ground` is in the stead's own patch metres, `wet` the
 * height under which nobody builds, `busy` says how much is in the way of a spot.
 */
export function plotBy(radius: number, seed: number, ground: (x: number, z: number) => number, wet: number, busy: (x: number, z: number) => number, land = false): Lay | null {
  const r = new Rng(hash32(seed, 0x40e5)), turn0 = r.range(0, 6.283); let best: Lay | null = null, k = 1e9;
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 16; i++) {
    const a = turn0 + (i / 16) * 6.283 + ring * 0.13, R = radius + 17 + ring * 16, x = Math.sin(a) * R, z = Math.cos(a) * R; if (land && z > R * 0.3) continue;
    let lo = 1e9, hi = -1e9; const y = ground(x, z); for (let j = 0; j < 8; j++) { const b = (j / 8) * 6.283, h = ground(x + Math.sin(b) * 9, z + Math.cos(b) * 9); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    lo = Math.min(lo, y); hi = Math.max(hi, y); if (lo < wet) continue; const cost = hi - lo + ring * 0.5 + busy(x, z); if (cost < k) { k = cost; best = { x, z, y, rough: hi - lo, turn: 0 }; }
  }
  return best;
}

// ---- What can stand in it

export type PieceUse = 'sleep' | 'sit' | 'shelf' | 'read' | 'play' | 'music' | 'paint' | 'bath' | 'clock' | 'chest' | 'fish' | 'look' | 'star' | 'pet';
export interface PieceSpec { name: string; /** A few plain words. */ what: string; /** Half sizes on the floor. */ hx: number; hz: number; cost: number; group: 'Rest' | 'Company' | 'Work' | 'Light and green' | 'Walls and floor'; use?: PieceUse; /** What E says. */ act?: string; /** Nothing to bump into. */ flat?: true; /** Hangs on a wall. */ wall?: true; /** May stand outside on the porch as well. */ out?: true; /** How high it is, for bumping into. */ h?: number; /** Given, never sold. */ gift?: true }
export const PIECES = {
  bed: { name: 'Bed', what: 'Wide, low, with a quilt from here', hx: 0.85, hz: 1.1, cost: 120, group: 'Rest', use: 'sleep', act: 'Sleep', h: 0.5 },
  armchair: { name: 'Armchair', what: 'For the corner by the fire', hx: 0.48, hz: 0.48, cost: 70, group: 'Rest', use: 'sit', act: 'Sit', h: 0.9 },
  rocker: { name: 'Rocking chair', what: 'Best on the porch, of an evening', hx: 0.38, hz: 0.55, cost: 60, group: 'Rest', use: 'sit', act: 'Sit and rock', out: true, h: 0.9 },
  bench: { name: 'Bench', what: 'Room for two', hx: 0.8, hz: 0.26, cost: 30, group: 'Rest', use: 'sit', act: 'Sit', out: true, h: 0.45 },
  tub: { name: 'Bath', what: 'Copper, deep, and hot when you want it', hx: 0.5, hz: 0.85, cost: 180, group: 'Rest', use: 'bath', act: 'Have a bath', h: 0.6 },
  table: { name: 'Table', what: 'For four, or six who like each other', hx: 0.9, hz: 0.55, cost: 60, group: 'Company', h: 0.76 },
  chair: { name: 'Chair', what: 'Straight backed', hx: 0.24, hz: 0.24, cost: 15, group: 'Company', use: 'sit', act: 'Sit', out: true, h: 0.5 },
  own: { name: 'Your chair', what: 'From the inn, with your name cut in the back', hx: 0.27, hz: 0.27, cost: 0, group: 'Company', use: 'sit', act: 'Sit in your own chair', out: true, h: 0.5, gift: true },
  board: { name: 'Games table', what: 'With the game they play here', hx: 0.42, hz: 0.42, cost: 45, group: 'Company', use: 'play', act: 'Play', out: true, h: 0.7 },
  instrument: { name: 'Instrument', what: 'The one every house here has', hx: 0.35, hz: 0.3, cost: 90, group: 'Company', use: 'music', act: 'Play', out: true, h: 0.9 },
  basket: { name: 'Pet basket', what: 'Somebody will find it', hx: 0.38, hz: 0.38, cost: 15, group: 'Company', use: 'pet', act: 'Make a fuss of them', h: 0.2 },
  shelf: { name: 'Trophy shelf', what: 'Shows what you carry home', hx: 0.75, hz: 0.19, cost: 50, group: 'Work', use: 'shelf', act: 'Look along the shelf', h: 1.9 },
  books: { name: 'Bookcase', what: 'Filled by the neighbours', hx: 0.6, hz: 0.18, cost: 60, group: 'Work', use: 'read', act: 'Take down a book', h: 1.9 },
  easel: { name: 'Easel', what: 'Paints what you saw', hx: 0.4, hz: 0.35, cost: 55, group: 'Work', use: 'paint', act: 'Paint', out: true, h: 1.5 },
  chest: { name: 'Chest', what: 'Sit on it, mostly', hx: 0.5, hz: 0.28, cost: 35, group: 'Work', use: 'sit', act: 'Sit on the chest', h: 0.48 },
  dresser: { name: 'Dresser', what: 'Plates, cups, and the good bowl', hx: 0.65, hz: 0.24, cost: 65, group: 'Work', h: 1.8 },
  scope: { name: 'Telescope', what: 'For the porch, on a clear night', hx: 0.35, hz: 0.35, cost: 150, group: 'Work', use: 'star', act: 'Look at the stars', out: true, h: 1.3 },
  tank: { name: 'Fish tank', what: 'Stocked from the nearest water', hx: 0.5, hz: 0.24, cost: 95, group: 'Light and green', use: 'fish', act: 'Watch the fish', h: 1.2 },
  lamp: { name: 'Standing lamp', what: 'Warm light', hx: 0.18, hz: 0.18, cost: 30, group: 'Light and green', out: true, h: 1.5 },
  lantern: { name: 'Floor lantern', what: 'Paper, and low', hx: 0.2, hz: 0.2, cost: 18, group: 'Light and green', out: true, h: 0.4 },
  plant: { name: 'Tall plant', what: 'Leaves like open hands', hx: 0.28, hz: 0.28, cost: 20, group: 'Light and green', out: true, h: 1.2 },
  pots: { name: 'Flower pots', what: 'Three of them', hx: 0.42, hz: 0.2, cost: 18, group: 'Light and green', out: true, h: 0.4 },
  rug: { name: 'Rug', what: 'Woven here, in their colours', hx: 1.25, hz: 0.85, cost: 50, group: 'Walls and floor', flat: true },
  mat: { name: 'Round mat', what: 'Plaited', hx: 0.75, hz: 0.75, cost: 25, group: 'Walls and floor', flat: true, out: true },
  picture: { name: 'Picture frame', what: 'Holds a view from your album', hx: 0.5, hz: 0.05, cost: 20, group: 'Walls and floor', use: 'look', act: 'Look at the picture', wall: true },
  hanging: { name: 'Wall hanging', what: 'A family to a cloth', hx: 0.6, hz: 0.05, cost: 35, group: 'Walls and floor', wall: true },
  clock: { name: 'Wall clock', what: 'Keeps the hours of this world', hx: 0.22, hz: 0.08, cost: 40, group: 'Walls and floor', use: 'clock', act: 'Look at the clock', wall: true },
} as const satisfies Record<string, PieceSpec>;
export type PieceId = keyof typeof PIECES;
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];
export const specOf = (k: PieceId): PieceSpec => PIECES[k];
/** Half sizes once it has been turned, for the box round it. */
const span = (p: Piece): [number, number] => { const s = specOf(p.k), c = Math.abs(Math.cos(p.r)), q = Math.abs(Math.sin(p.r)); return [s.hx * c + s.hz * q, s.hx * q + s.hz * c]; };
/** What is there before anybody has bought a stick: fixed, along the back wall. */
export const HEARTH = { x: -1.1, z: -ROOM.d + 0.42, hx: 0.85, hz: 0.42 } as const, LARDER = { x: 0.55, z: -ROOM.d + 0.3, hx: 0.55, hz: 0.28 } as const;
/**
 * Where a thing goes when somebody points at (x, z): backs up against a wall that is near, turns to face whoever is putting it down if none
 * is, and keeps out of the walls. `why` is the reason it cannot, in words for the screen.
 */
export function settle(k: PieceId, x: number, z: number, from: { x: number; z: number }, others: readonly Piece[]): { p: Piece; why: string | null } {
  const s = specOf(k), { w, d, porch } = ROOM, outside = z > d + 0.05, e = 0.17; let r = Math.atan2(from.x - x, from.z - z); r = Math.round(r / (Math.PI / 12)) * (Math.PI / 12);
  const near = outside ? [{ n: Math.PI, g: 9 }] : [{ n: 0, g: z + d }, { n: Math.PI / 2, g: x + w }, { n: -Math.PI / 2, g: w - x }, { n: Math.PI, g: d - z }], m = near.reduce((a, b) => (b.g < a.g ? b : a)), snug = s.wall ? 9 : s.hz + 0.85;
  const p: Piece = { k, x, z, r }; if (!outside && m.g < snug) p.r = m.n; if (outside && !s.flat) { const g = z - d; if (g < 1.1) { p.r = 0; p.z = d + 0.16 + s.hz + 0.05; } }
  const [bx, bz] = span(p), z0 = outside ? d + 0.16 : -d, z1 = outside ? d + porch : d;
  if (!outside && m.g < snug) { if (m.n === 0) p.z = -d + e + s.hz; else if (m.n === Math.PI) p.z = d - e - s.hz; else p.x = (m.n > 0 ? -1 : 1) * (w - e - s.hz); }
  p.x = Math.max(-w + e + bx, Math.min(w - e - bx, p.x)); p.z = Math.max(z0 + (outside ? 0 : e) + bz, Math.min(z1 - (outside ? 0 : e) - bz, p.z));
  p.x = Math.round(p.x * 50) / 50; p.z = Math.round(p.z * 50) / 50; p.r = Math.round(p.r * 1000) / 1000;
  if (outside && !s.out) return { p, why: 'This belongs indoors' }; if (outside && s.wall) return { p, why: 'This hangs on an inside wall' };
  const hit = (q: { x: number; z: number }, hx: number, hz: number) => Math.abs(q.x - p.x) < hx + bx - 0.04 && Math.abs(q.z - p.z) < hz + bz - 0.04;
  if (s.wall) { if (Math.abs(p.z - d) < 0.4 && Math.abs(p.x) < 0.9 + bx) return { p, why: 'The door is there' }; const win = Math.abs(p.z + d) < 0.4 ? w * 0.5 : w * 0.58; if (Math.abs(Math.abs(p.z) - d) < 0.4 ? Math.abs(Math.abs(p.x) - win) < 0.62 + bx : Math.abs(p.z - d * 0.35) < 0.62 + bz) return { p, why: 'The window is there' }; for (const o of others) if (specOf(o.k).wall && hit(o, ...span(o))) return { p, why: 'Something hangs there already' }; if (hit(HEARTH, HEARTH.hx, HEARTH.hz + 0.2) && p.r === 0) return { p, why: 'The chimney is there' }; return { p, why: null }; }
  if (s.flat) return { p, why: null };
  if (Math.abs(p.x) < 0.75 + bx && Math.abs(p.z - d) < 0.75 + bz) return { p, why: 'It would be in the doorway' };
  if (!outside && (hit(HEARTH, HEARTH.hx, HEARTH.hz + 0.45) || hit(LARDER, LARDER.hx, LARDER.hz + 0.3))) return { p, why: 'It would block the kitchen' };
  for (const o of others) { const q = specOf(o.k); if (!q.flat && !q.wall && hit(o, ...span(o))) return { p, why: `The ${q.name.toLowerCase()} is in the way` }; }
  return { p, why: null };
}
/** What the last people left behind, or the neighbours brought: enough to sleep, sit and eat. */
export const START: readonly Piece[] = [{ k: 'bed', x: 3.3, z: -2.4, r: 0 }, { k: 'rug', x: -1.1, z: -1.2, r: 0 }, { k: 'armchair', x: -2.9, z: -1.6, r: 1.05 }, { k: 'table', x: -2.9, z: 1.8, r: 0 }, { k: 'chair', x: -2.9, z: 2.7, r: Math.PI }, { k: 'chair', x: -1.6, z: 1.8, r: -Math.PI / 2 }, { k: 'rocker', x: 2.2, z: ROOM.d + 1.25, r: 0 }, { k: 'pots', x: -3.6, z: ROOM.d + 0.5, r: 0 }];

// ---- The garden

export type Role = 'grain' | 'root' | 'leaf' | 'fruit' | 'fish' | 'egg';
export interface Crop { name: string; what: string; role: Role; /** Local days until it is ready. */ days: number; give: number; /** How it is drawn, and a hue for it. */ form: 0 | 1 | 2 | 3; rgb: readonly [number, number, number] }
const GROWS: readonly (readonly [string, string, Role, 0 | 1 | 2 | 3])[] = [
  ['red barley', 'nods when it is ready', 'grain', 0], ['bell wheat', 'rattles in a wind', 'grain', 0], ['night rice', 'grows only when nobody is looking', 'grain', 0], ['broom corn', 'half to eat, half to sweep with', 'grain', 0],
  ['lamp carrots', 'bright enough to dig by', 'root', 1], ['door turnips', 'named for the use they are put to', 'root', 1], ['long onions', 'you will cry and so will the next street', 'root', 1], ['grey potatoes', 'plain, and glad of it', 'root', 1],
  ['hill mint', 'will have the whole bed if you let it', 'leaf', 2], ['sleeping cabbage', 'opens at noon', 'leaf', 2], ['pepper leaf', 'slow, then all at once', 'leaf', 2], ['blue kale', 'better after a cold night', 'leaf', 2],
  ['sour melon', 'an old friend, once you know it', 'fruit', 3], ['ink squash', 'do not wear white', 'fruit', 3], ['lantern gourd', 'glows a little, for company', 'fruit', 3], ['step tomatoes', 'climb whatever is near', 'fruit', 3],
];
export function cropsOf(seed: number): Crop[] {
  const r = new Rng(hash32(seed, 0x6a4d)); return (['grain', 'root', 'leaf', 'fruit'] as const).map((role) => { const [name, what, , form] = r.pick(GROWS.filter((g) => g[2] === role)), h = r.range(0, 1), rgb = role === 'grain' ? [0.5 + h * 0.15, 0.26 + h * 0.14, 0.08] : role === 'leaf' ? [0.06 + h * 0.06, 0.2 + h * 0.1, 0.08 + h * 0.14] : role === 'root' ? [0.55, 0.2 + h * 0.3, 0.05 + h * 0.2] : [[0.5, 0.07, 0.05], [0.62, 0.34, 0.04], [0.16, 0.07, 0.3], [0.08, 0.3, 0.26]][Math.floor(h * 4)]!; return { name, what, role, form, days: role === 'leaf' ? 1 : role === 'fruit' ? 3 : 2, give: role === 'fruit' ? 4 : 3, rgb: rgb as [number, number, number] }; });
}
/** 0 just sown to 1 ready. It stops at ready and waits. */
export const grown = (b: Bed, crops: readonly Crop[], clock: number, day: number) => (b ? Math.max(0, Math.min(1, (clock - b[1]) / ((crops[b[0]]?.days ?? 2) * day))) : 0);

// ---- The kitchen

/** What the plants one picks out of doors (plants.ts) do in a pot. */
const WILD: Record<Gathered['sort'], Role> = { fruit: 'fruit', nectar: 'fruit', herb: 'leaf', green: 'leaf', petal: 'leaf', mushroom: 'root', root: 'root', seed: 'grain' }, wild = new Map(GATHERED.map((q) => [q.id, q]));
/** The plant it is, if it grew wild. */
export const wildOf = (id: string) => wild.get(id);
/** What a thing in the pack is good for in a pot: the gathered plants by their sort, and the rest by the sort of word it is, so that whatever anybody else finds to pick can be cooked. */
export const roleOf = (id: string): Role | null => { const g = wild.get(id); return g ? WILD[g.sort] : /fish|eel|crab/.test(id) ? 'fish' : /egg/.test(id) ? 'egg' : /berry|fruit|grape|melon|gourd|plum|fig|nut/.test(id) ? 'fruit' : /root|tuber|bulb/.test(id) ? 'root' : /herb|leaf|mint|moss|sage|kelp|weed|flower|petal|tea/.test(id) ? 'leaf' : /grain|barley|wheat|corn/.test(id) ? 'grain' : null; };
const NEED: Record<Dish['kind'], readonly Role[]> = { bread: ['grain', 'grain'], stew: ['root', 'leaf', 'fish'], grill: ['fish', 'leaf'], sweet: ['fruit', 'fruit'], drink: ['fruit', 'leaf'], raw: ['leaf', 'leaf', 'fruit'] };
/** What it does, for a while: small, and said plainly. */
export const DOES: Record<Dish['kind'], { boon: 'light' | 'ward' | null; what: string }> = { bread: { boon: null, what: 'Mends you, and makes four helpings' }, stew: { boon: 'ward', what: 'Your shield recharges faster for a while' }, grill: { boon: 'ward', what: 'Your shield recharges faster for a while' }, sweet: { boon: 'light', what: 'Your jetpack carries further for a while' }, drink: { boon: 'light', what: 'Your jetpack carries further for a while' }, raw: { boon: null, what: 'Mends you' } };
const SAY: Record<Role, string> = { grain: 'grain', root: 'a root', leaf: 'greens', fruit: 'fruit', fish: 'a fish', egg: 'an egg' };
export interface Recipe { i: number; dish: Dish; need: readonly Role[]; /** In words: "a root, greens and a fish". */ list: string; makes: number }
export const recipesOf = (C: Culture): Recipe[] => C.dishes.map((dish, i) => { const need = NEED[dish.kind], n = new Map<Role, number>(); for (const r of need) n.set(r, (n.get(r) ?? 0) + 1); const w = [...n].map(([r, k]) => (k > 1 ? `${k} ${r === 'leaf' ? 'bunches of greens' : r === 'fruit' ? 'pieces of fruit' : r === 'grain' ? 'measures of grain' : SAY[r]}` : SAY[r])); return { i, dish, need, list: w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0]!, makes: dish.kind === 'bread' ? 4 : 2 }; });
/** Works out what to use: what was picked wild first, since that is what it was picked for, then the larder, then the pack; an egg or a root will do for a fish in a stew. Null and what is missing if it cannot be done. */
export function gather(r: Recipe, larder: Readonly<Record<string, number>>, pack: Readonly<Record<string, number>>, crops: readonly Crop[]): { from: [where: 'l' | 'p', id: string][] } | { lack: string } {
  const L = { ...larder }, P = { ...pack }, from: ['l' | 'p', string][] = [], lack: string[] = [];
  for (const want of r.need) {
    const ok = (q: Role | null) => q === want || (want === 'fish' && r.dish.kind === 'stew' && (q === 'egg' || q === 'root')); const a = crops.findIndex((c, i) => ok(c.role) && (L[`c${i}`] ?? 0) > 0);
    const b = Object.keys(P).filter((id) => P[id]! > 0 && ok(roleOf(id))).sort((x, y) => +(roleOf(y) === want) - +(roleOf(x) === want))[0]; if (b && roleOf(b) === want && (want === 'fish' || wild.has(b))) { P[b]!--; from.push(['p', b]); } else if (a >= 0) { L[`c${a}`]!--; from.push(['l', `c${a}`]); } else if (b) { P[b]!--; from.push(['p', b]); } else lack.push(SAY[want]);
  }
  return lack.length ? { lack: [...new Set(lack)].join(' and ') } : { from };
}
