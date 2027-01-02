import { clamp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { AirSpec } from '../render/life-air';
import type { Genome } from '../render/life-body';
import type { GroundSpec } from '../render/life-ground';

/**
 * Beasts that have agreed to come along: what they are like, what they will put up with, and what has to be written down so that
 * the same one is there tomorrow. Numbers only. Drawing is in render/steed.ts, and how one behaves is in game/beast.ts.
 */

// ---- Who they are

export type Temper = 'brave' | 'greedy' | 'stubborn' | 'dreamy' | 'nosy';
export const TEMPER: Record<Temper, { name: string; note: string; /** Added to how hard it bucks, how easily it starts, how fast food wins it. */ buck: number; nerve: number; food: number }> = {
  brave: { name: 'Brave', note: 'Minds loud noises less than you do. Goes for anybody who goes for you.', buck: 0.1, nerve: -0.3, food: 1 },
  greedy: { name: 'Greedy', note: 'Digs for things to eat and is disappointed when they are gold.', buck: 0, nerve: 0, food: 1.6 },
  stubborn: { name: 'Stubborn', note: 'Hard to start, hard to stop, and hard to frighten.', buck: 0.3, nerve: -0.2, food: 0.8 },
  dreamy: { name: 'Dreamy', note: 'Wanders. Comes when it is called, or a little after.', buck: -0.2, nerve: 0.1, food: 1 },
  nosy: { name: 'Nosy', note: 'Knows somebody is coming before you do, and has already been through your bag.', buck: 0, nerve: 0.15, food: 1.1 },
};
const TEMPERS = Object.keys(TEMPER) as Temper[];

/** Everything somebody might hold out to something with a mouth. `gourd` is carried in the arms, and the rest come out of the pack. */
export const FOODS = ['berry', 'fibre', 'gourd', 'resin', 'egg', 'frost', 'sulphur', 'copper', 'silicate'] as const;
export type Food = (typeof FOODS)[number];
export const isFood = (id: string): id is Food => (FOODS as readonly string[]).includes(id);
export const foodName = (f: Food) => ({ berry: 'lamp berries', fibre: 'plant fibre', gourd: 'the gourd', resin: 'amber resin', egg: 'an empty egg', frost: 'deep ice', sulphur: 'sulphur', copper: 'copper', silicate: 'silicate' })[f];
/** 2 loves, 1 likes, 0 will eat to be polite, -1 spits out. Every kind has its own, and never tells. */
export type Tastes = Record<Food, -1 | 0 | 1 | 2>;
export function tastesOf(seed: number, o: { hunts?: boolean; world?: string } = {}): Tastes {
  const r = new Rng(hash32(seed, 0x7a57e)), t = Object.fromEntries(FOODS.map((f) => [f, -1])) as Tastes;
  const green = o.world === 'terran' || o.world === 'ocean' || o.world === 'exotic' || !o.world;
  // Something it loves can always be found on the world it comes from.
  const love = o.hunts ? r.pick(['egg', 'gourd', 'resin'] as const) : green ? r.weighted([['berry', 4], ['gourd', 3], ['fibre', 2.5], ['resin', 1.2]] as const) : r.pick(o.world === 'ice' ? (['frost', 'copper'] as const) : o.world === 'toxic' ? (['sulphur', 'copper'] as const) : (['silicate', 'copper', 'sulphur'] as const));
  t[love] = 2;
  const rest = FOODS.filter((f) => f !== love && (green ? !['copper', 'silicate', 'sulphur'].includes(f) : true));
  for (let i = 0; i < 2; i++) t[rest.splice(r.int(0, rest.length - 1), 1)[0]!] = 1;
  t[rest.splice(r.int(0, rest.length - 1), 1)[0]!] = 0;
  // Nobody sensible turns down a berry outright.
  if (green && t.berry < 0) t.berry = o.hunts ? 0 : 1;
  return t;
}

const NAMES = ['Bramble', 'Odette', 'Cinder', 'Tuesday', 'Marrow', 'Pudding', 'Isolde', 'Gravel', 'Juniper', 'Bother', 'Clementine', 'Rook', 'Semolina', 'Thistle', 'Magnus', 'Dumpling', 'Verity', 'Hob', 'Nettle', 'Parsnip', 'Esker', 'Tolliver', 'Biscuit', 'Mungo', 'Saffron', 'Lentil', 'Ottoline', 'Flint', 'Barnaby', 'Moth', 'Quince', 'Wendell', 'Ember', 'Dolores', 'Kestrel', 'Button', 'Fennel', 'Augustine', 'Sorrel', 'Pewter', 'Harriet', 'Turnip', 'Selkie', 'Dogwood', 'Percival', 'Plum', 'Winifred', 'Basalt', 'Tansy', 'Horace'];
/** Something to call it, that none of the others are called. */
export function suggestName(seed: number, taken: readonly string[] = []): string {
  const r = new Rng(hash32(seed, 0x2a3e)), left = NAMES.filter((n) => !taken.includes(n));
  return left.length ? r.pick(left) : `${r.pick(NAMES)} the Second`;
}
export const temperOf = (seed: number): Temper => new Rng(hash32(seed, 0x7e3b)).pick(TEMPERS);

// ---- What gets written down

export interface Tack { straps: boolean; saddle: boolean; bags: boolean; lamp: boolean; /** Which colour, or -1 for none. */ blanket: number }
export const BARE: Tack = { straps: true, saddle: false, bags: false, lamp: false, blanket: -1 };
export const BLANKETS: readonly { name: string; a: readonly [number, number, number]; b: readonly [number, number, number] }[] = [
  { name: 'Madder', a: [0.36, 0.05, 0.03], b: [0.62, 0.44, 0.2] }, { name: 'Indigo', a: [0.035, 0.065, 0.2], b: [0.5, 0.46, 0.38] }, { name: 'Moss', a: [0.09, 0.14, 0.045], b: [0.5, 0.36, 0.1] },
  { name: 'Ochre', a: [0.5, 0.25, 0.04], b: [0.13, 0.05, 0.03] }, { name: 'Undyed', a: [0.5, 0.45, 0.36], b: [0.2, 0.12, 0.07] },
];
/** Where one is when the player is not looking: in the hold, on the way back to it, or standing on some world. */
export type Where = { in: 'ship' } | { in: 'world'; star: string; planet: number; dir: [number, number, number]; /** In the paddock, and staying there. */ home?: boolean };
/** What kind of thing it is, exactly as the world that made it drew it up. */
export type Build = { kind: 'ground'; spec: GroundSpec } | { kind: 'air'; spec: AirSpec };
export interface BeastSave {
  id: number; name: string; species: string; note: string;
  build: Build;
  /** Metres to a body unit, for this one; and its own number, which is in its markings and its breathing. */
  size: number; ph: number; shade: number; seed: number;
  temper: Temper; tastes: Tastes;
  /** 0 has only just decided to 1 would follow you into a reactor. */
  trust: number; hp: number; /** 0 starving to 1 just been fed. */ full: number; /** How clean it is. */ sleek: number;
  from: { world: string; type: string; tempK: number; star: string };
  at: Where; follow: boolean; tack: Tack;
  /** Metres carried, and clock times: born to us, and when it is next worth its while to dig. */
  far: number; since: number; dig: number;
}
export interface Stable { list: BeastSave[]; next: number; /** What has been found out about each kind's tastes, by the kind's name. */ known: Record<string, Partial<Tastes>>; told: string[] }
export const freshStable = (): Stable => ({ list: [], next: 1, known: {}, told: [] });
export const MOST = 5;

/** What a save has in it is only as good as whoever wrote it: anything that cannot be a beast is left out, and what is missing is filled in. */
export function mendStable(raw: Partial<Stable> | undefined): Stable {
  const s = freshStable();
  if (!raw || typeof raw !== 'object') return s;
  s.known = { ...raw.known }; s.told = [...(raw.told ?? [])];
  for (const b of raw.list ?? []) {
    if (!b?.build?.spec || !(b.build.kind === 'air' ? b.build.spec.shape : b.build.spec.g) || !(b.size > 0)) continue;
    const seed = b.seed ?? 1;
    s.list.push({ ...b, name: b.name || suggestName(seed), temper: TEMPER[b.temper] ? b.temper : temperOf(seed), tastes: { ...tastesOf(seed), ...b.tastes }, trust: saturate(b.trust ?? 0.2), hp: saturate(b.hp ?? 1), full: saturate(b.full ?? 0.6), sleek: saturate(b.sleek ?? 0.5),
      at: b.at?.in === 'world' && b.at.dir?.length === 3 ? b.at : { in: 'ship' }, follow: b.follow ?? true, far: b.far ?? 0, since: b.since ?? 0, dig: b.dig ?? 0, tack: { ...BARE, ...b.tack } });
  }
  s.list.length = Math.min(s.list.length, MOST);
  s.next = Math.max(raw.next ?? 1, 1, ...s.list.map((b) => b.id + 1));
  return s;
}

// ---- What they can do

export interface Paces {
  /** Metres a second. */ walk: number; trot: number; gallop: number; /** Radians a second at a standstill, and flat out. */ turn: number; wide: number;
  /** Steepest slope it will take, as rise over run, and the deepest drop it will step off. */ climb: number; drop: number;
  /** How high it jumps, metres in ordinary gravity. */ leap: number;
  /** Seconds of gallop in it. */ wind: number; swims: boolean;
}
const PACE: Record<Genome['arche'], [gallop: number, climb: number, turn: number, leap: number]> = {
  dainty: [17.5, 1.15, 2.2, 1.9], heavy: [14.5, 0.95, 1.5, 0.9], colossus: [13, 0.85, 0.95, 0.35], stilt: [18.5, 1.0, 1.35, 1.2], cat: [20.5, 1.5, 2.6, 2.6], biped: [18, 1.15, 2.2, 2.0], ostrich: [21.5, 1.0, 2.4, 1.7], sprawler: [13.5, 1.7, 2.0, 0.7], hopper: [17.5, 1.5, 2.3, 3.2], scuttler: [13.5, 1.9, 2.6, 0.6], dome: [12.2, 1.0, 1.2, 0.4],
};
/** What one with this body, at this size, does under a saddle. */
export function pacesOf(g: Genome, size: number, seed: number): Paces {
  const [v, climb, turn, leap] = PACE[g.arche], leg = g.hip * size, r = new Rng(hash32(seed, 0x9ace));
  const gallop = clamp(v * clamp(Math.pow(leg / 1.4, 0.2), 0.86, 1.2) * r.range(0.95, 1.08) * (g.rows > 2 ? 1.04 : 1), 12, 25);
  return {
    walk: 1.4 + 0.55 * Math.sqrt(leg), trot: gallop * 0.46, gallop, turn, wide: turn * 0.34, climb: climb * (g.rows > 2 ? 1.12 : 1), drop: 1.6 + leg * 1.2, leap: leap + 0.15 * leg, wind: r.range(11, 17) * (g.arche === 'cat' ? 0.7 : g.arche === 'heavy' || g.arche === 'colossus' ? 1.5 : 1),
    swims: g.arche === 'sprawler' || g.arche === 'colossus' || g.arche === 'scuttler' ? true : g.arche === 'dome' ? false : r.chance(0.6),
  };
}
/** Whether an android could sit on it without it being embarrassing for everybody. */
export const carries = (g: Genome, size: number) => size >= 0.95 && (g.hip + g.belly[1]) * size >= 0.8 && g.T * size >= 0.6;
/** The same for something with wings. */
export const lifts = (s: AirSpec, size: number) => s.shape.kind !== 'glass' && size >= 2.3;

// ---- Trust

export type Kindness = 'fed' | 'loved' | 'brushed' | 'ridden' | 'scared' | 'hurt' | 'mended' | 'jumped' | 'forgot';
const WORTH: Record<Kindness, number> = { fed: 0.02, loved: 0.045, brushed: 0.03, ridden: 0.02, scared: -0.01, hurt: -0.03, mended: 0.06, jumped: 0.002, forgot: -0.02 };
/** `ridden` is for every kilometre. The last of it comes slowly, as it does with anybody. */
export function trustAfter(t: number, what: Kindness, temper: Temper, n = 1): number {
  const w = WORTH[what] * n * (what === 'loved' || what === 'fed' ? TEMPER[temper].food : 1);
  return saturate(t + (w > 0 ? w * (1.35 - t) : w * (1 - 0.5 * t)));
}
export const trustWord = (t: number) => (t < 0.2 ? 'Has its doubts' : t < 0.4 ? 'Getting used to you' : t < 0.6 ? 'Glad to see you' : t < 0.8 ? 'Would rather be with you' : t < 0.95 ? 'Yours' : 'Would follow you into a reactor');
/** Chance that a bang makes it forget who is on top. */
export const startles = (t: number, temper: Temper) => clamp(0.75 - t * 1.1 + TEMPER[temper].nerve * 0.8, 0, 0.9);

// ---- Getting near one

export interface Approach { /** Metres between you, and how many it likes there to be. */ d: number; shy: number; /** Metres a second. */ speed: number; /** Cosine of the angle between the way it faces and where you are. */ front: number; armed: boolean; /** 0 stranger to 1 friend. */ bond: number; /** Of the kind, 1 is ordinary. */ jumpy: number }
/** How nervous it is a moment later: 0 is grazing, 1 is gone. Standing still is always the right answer. */
export function nerveAfter(n: number, dt: number, a: Approach): number {
  const close = smoothstep(a.shy * 1.7, a.shy * 0.25, a.d), ease = 1 - 0.72 * a.bond, still = a.speed < 0.25;
  let up = close * a.speed * a.speed * 0.055 * ease;
  // Coming up behind somebody is rude everywhere.
  if (a.front < -0.35 && a.d < a.shy) up += (0.1 + 0.3 * close) * ease * (still ? 0.35 : 1);
  if (a.armed) up += 0.45 * close;
  const down = still ? 0.2 + 0.12 * a.bond : 0.05 + 0.06 * a.bond;
  return clamp(n + (up * a.jumpy - down) * dt, 0, 1.2);
}
export type Mind = 'easy' | 'watching' | 'uneasy' | 'going';
export const mindOf = (n: number): Mind => (n < 0.3 ? 'easy' : n < 0.62 ? 'watching' : n < 1 ? 'uneasy' : 'going');

// ---- Staying on

/** What one second on something's back is like for somebody it has not asked. Pure, so that it can be tested and is the same for all of them. */
export class Bucking {
  /** -1 off to the left, 1 off to the right. */ lean = 0; private v = 0; t = 0;
  /** Which way it is throwing just now, and which way it is about to: that shows a moment before. */ throwing = 0; coming = 0;
  private next = 1.1; private left = 0; private r: Rng;
  thrown = false; done = false;
  constructor(seed: number, readonly secs: number, /** 0.5 an old friend, 1 ordinary, 1.6 something with opinions. */ readonly hard: number) { this.r = new Rng(seed); }
  /** `push`: 1 leans right, -1 left. */
  step(dt: number, push: number) {
    if (this.thrown || this.done) return;
    this.t += dt; this.next -= dt; this.left -= dt;
    if (this.next < 0.42 && !this.coming) this.coming = this.r.chance(0.5) ? 1 : -1;
    if (this.next < 0) { this.throwing = this.coming; this.coming = 0; this.left = this.r.range(0.4, 0.75); this.next = this.left + this.r.range(0.45, 1.0) / Math.sqrt(this.hard); }
    if (this.left < 0) this.throwing = 0;
    const ease = smoothstep(0, 1.5, this.t);
    const a = this.throwing * 3.6 * this.hard * ease + this.lean * 1.7 * this.hard + push * 5.4 - this.v * 2.1;
    this.v += a * dt; this.lean += this.v * dt;
    if (Math.abs(this.lean) >= 1) { this.thrown = true; this.lean = Math.sign(this.lean); }
    else if (this.t >= this.secs) this.done = true;
  }
  /** 0 to 1. */
  get way() { return saturate(this.t / this.secs); }
}
export const buckingFor = (o: { fierce: boolean; size: number; bond: number; temper: Temper; again: boolean }) => ({ secs: clamp(7.5 + (o.fierce ? 3.5 : 0) - o.bond * 2 - (o.again ? 1.5 : 0), 5, 13), hard: clamp(0.85 + (o.fierce ? 0.3 : 0) + TEMPER[o.temper].buck * 0.6 - o.bond * 0.18 - (o.size > 2.4 ? 0.2 : 0), 0.6, 1.5) });

// ---- Where they can live

/** Why one stays in the hold here, or null if it is happy to come out. */
export function cannotStand(from: BeastSave['from'], w: { type: string; tempK: number; atmosphere: unknown }): string | null {
  // Those who never breathed in the first place are at home wherever nobody else can.
  if (!w.atmosphere) return from.type === 'barren' ? null : 'There is nothing out there to breathe';
  // Anywhere with grass on it will do for anything that comes from grass, whatever the almanac says about the weather.
  const green = ['terran', 'ocean', 'exotic']; if (w.type === from.type || (green.includes(w.type) && green.includes(from.type))) return null;
  if (w.type === 'molten') return 'The ground is on fire';
  if (w.type === 'toxic') return 'It has smelt the air out there';
  const d = w.tempK - from.tempK;
  return d > 70 ? 'It is far too hot out there for it' : d < -75 ? 'It is far too cold out there for it' : null;
}
/** Seconds of play for a hurt one to be worth sitting on again, and how much it mends in one of them. */
export const MEND = 1 / 420, HUNGRY = 1 / 3600;
