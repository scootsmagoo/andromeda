import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { Economy, GRIP, GUILD, LOOSE, edgeOf, feastIn, freshLedger, isHome, maxRoutes, mendLedger, rankIn, seasonAt, settled, type Home, type Ledger, type Now, type Turn, type Ware } from '../../universe/economy';
import { pairs, survey, type Ground, type Track } from '../../universe/economy-routes';
import { properName } from '../../universe/names';
import { HOMES, type Stead } from '../../universe/steads';
import { GOOD } from '../../universe/trade';
import type { Ctx } from '../field';
import { asSite } from './kit';
import { mendLoad, weight, type Bin, type Load, type Lot } from './load';
import { regardOf, regards, worldKey } from './regard';
import { rollOf } from './roll';

/**
 * The economy of the world the player is on, as the game knows it. What others want from here:
 *
 *   makes(stead), lacks(stead)      goods, with names, or none while the roll is still being written
 *   priceOf(c, b, stead, ware)      credits for one, just now
 *   news(c, b)                      what people are talking about, the most pressing first: { text, home, kind }
 *   troubleAt(c, b, stead)          the shortage this place is in, if it is in one, and how much of it has been put right
 *   addCarrier(...)                 something else the player can carry goods in
 *   nowOf(c, b), feastSoon, season  the clock everything here goes by
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---- The world's trade

const all = new WeakMap<PlanetBody, Economy>(), whose = new WeakMap<Stead, Economy>();
/** Null until the roll of the world has been written, unless one cannot wait. */
export function economyOf(b: PlanetBody, now = false): Economy | null {
  let E = all.get(b); if (E) return E; const T = b.terrain; if (!T || T.cityWorld) return null; const roll = rollOf(b), list = now ? roll.finish() : roll.all; if (!list) return null;
  const homes: Home[] = T.cities.map((c): Home => ({ id: `c${c.index}`, name: c.name, kind: 'city', dir: { x: c.x, y: c.y, z: c.z }, seed: c.seed, people: null, tier: 3, radius: c.radius }));
  const mine = list.filter((s) => HOMES.has(s.kind) && isHome(s.kind)); for (const s of mine) homes.push({ id: s.id, name: s.name, kind: s.kind as Home['kind'], dir: { x: s.dir.x, y: s.dir.y, z: s.dir.z }, seed: s.seed, people: s.people, tier: s.tier, radius: s.radius, ...(s.kind === 'harbour' ? { gate: landward(s, b) } : {}) });
  E = new Economy(b.def, homes); all.set(b, E); for (const s of mine) whose.set(s, E); return E;
}
/** A harbour has the sea in front of it: the track leaves from behind, or wherever behind is dry. */
function landward(s: Stead, b: PlanetBody) { const S = new Seat(b, s.dir, s.h, s.turn), p = V(), r = s.radius + 18; let best = V(), h = -1e9; for (const a of [0, 0.5, -0.5, 1, -1]) { S.global(-Math.sin(a) * r, 0, -Math.cos(a) * r, p).normalize(); const q = b.terrain!.height(p.x, p.y, p.z); if (q > 2 && q < 40) return { x: p.x, y: p.y, z: p.z }; if (q > h) { h = q; best = p.clone(); } } return { x: best.x, y: best.y, z: best.z }; }
export const steadOf = (b: PlanetBody, h: Home): Stead | null => rollOf(b).all?.find((s) => s.id === h.id) ?? null;
/** What the Places list calls it. */
export const keyOf = (b: PlanetBody, h: Home) => (h.kind === 'city' ? `c${b.def.id}-${h.id.slice(1)}` : `f${b.def.id}:${h.id}`);

/** Every track there is, found a crumb at a time. */
export class Tracks {
  readonly list: Track[] = []; done = false; private gen: Generator<void, void>;
  constructor(readonly body: PlanetBody, readonly E: Economy) { this.gen = this.find(); }
  private *find(): Generator<void, void> {
    const b = this.body, T = b.terrain!, G: Ground = { radius: b.def.radius, sea: !!b.def.ocean, low: b.def.type === 'molten' ? 7 : -1e9, air: !!b.def.atmosphere, height: (x, y, z) => T.height(x, y, z), shun: (x, y, z) => !!T.cityAt(x, y, z, 1.02) };
    for (const [p, q] of pairs(this.E)) { this.list.push(yield* survey(p, q, G)); yield; }
    this.done = true;
  }
  /** Gets on with it for so many milliseconds. */
  work(ms: number) { if (this.done) return; const end = performance.now() + ms; while (performance.now() < end && !this.gen.next().done); }
}
const tracks = new WeakMap<PlanetBody, Tracks>();
export function tracksOf(b: PlanetBody): Tracks | null { let t = tracks.get(b); if (t) return t; const E = economyOf(b); if (!E) return null; t = new Tracks(b, E); tracks.set(b, t); return t; }

// ---- What is saved

interface TradeBag { worlds: Record<string, Ledger>; load: Partial<Record<Bin, Load>> }
/** A world only passed through need not be remembered, or it pushes out one where the player owns something. */
const NOTHING = JSON.stringify(freshLedger());
const sound = new WeakSet<object>();
function bagOf(c: Ctx): TradeBag {
  const t = c.bag<TradeBag>('trade', () => ({ worlds: {}, load: {} })); if (sound.has(t)) return t;
  const w = t.worlds as unknown, l = t.load as unknown, good = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  t.worlds = Object.fromEntries(Object.entries(good(w) ? w : {}).map(([k, v]) => [k, settled(mendLedger(v), c.deals.p.clock)] as const).filter(([, v]) => JSON.stringify(v) !== NOTHING).slice(-60)); t.load = Object.fromEntries(Object.entries(good(l) ? l : {}).map(([k, v]) => [k, mendLoad(v)])); sound.add(t); return t;
}
export function ledgerOf(c: Ctx, b: PlanetBody): Ledger { const t = bagOf(c), k = worldKey(c, b); return (t.worlds[k] ??= freshLedger()); }
/** Sleeps so many seconds of the road away. Time goes by for prices and for everybody’s timetable, but shares and hired hands are not paid for it, or a nap would be the best trade there is. */
export function sleepOn(c: Ctx, secs: number, awake = false) { const t = bagOf(c); for (const k in t.worlds) { const L = t.worlds[k]!; for (const s in L.shares) L.shares[s]![1] += secs; for (const r of L.routes) r.t += secs; } c.deals.p.clock += secs; c.rest(secs, awake); if (!awake) c.keep(); }
let warAt = -1, war = false;
/** The moment, as the economy counts it: seconds of play, and local days. */
export function nowOf(c: Ctx, b: PlanetBody): Now { const clock = c.deals.p.clock; if (Math.abs(clock - warAt) > 20) { warAt = clock; war = c.war.clashes.some((q) => q.ly === 0); } return { clock, day: c.time / b.def.day, war }; }
export const feastSoon = (c: Ctx, b: PlanetBody) => { const E = economyOf(b); return E ? feastIn(E.culture, nowOf(c, b).day) : Infinity; };
export const season = (c: Ctx, b: PlanetBody, dir: { y: number }) => seasonAt(b.def, dir.y, c.deals.p.clock);

// ---- For anybody else

const at = (s: Stead) => { const E = whose.get(s); return E ? { E, h: E.home(s.id) } : null; };
export function makes(s: Stead): readonly Ware[] { const q = at(s); return q?.h ? q.E.makes(q.h) : []; }
export function lacks(s: Stead): readonly Ware[] { const q = at(s); return q?.h ? q.E.lacks(q.h) : []; }
export function priceOf(c: Ctx, b: PlanetBody, s: Stead, ware: string, buy = true): number | null { const E = economyOf(b), h = E?.home(s.id), w = E?.ware[ware]; return E && h && w ? E.quote(h, w, 1, buy, nowOf(c, b), ledgerOf(c, b)) : null; }
export function news(c: Ctx, b: PlanetBody) { const E = economyOf(b); return E ? E.news(nowOf(c, b), ledgerOf(c, b)) : []; }
export function troubleAt(c: Ctx, b: PlanetBody, s: Stead): { turn: Turn; brought: number } | null { const E = economyOf(b), L = ledgerOf(c, b), t = E?.crisis(nowOf(c, b), L); return t?.home?.id === s.id ? { turn: t, brought: L.relief[t.id] ?? 0 } : null; }

// ---- What the player can carry

export interface Carrier { id: Bin; name: string; /** Units it takes, all told. */ room(c: Ctx, L: Ledger): number; /** Whether it is close enough to load from here, and how far off it is otherwise, metres; null if it is not on this world at all. */ far(c: Ctx, b: PlanetBody): number | null; /** How close is close enough. */ reach: number }
const CARRIERS: Carrier[] = [
  { id: 'ship', name: 'Ship', reach: 2500, room: (c) => Math.max(0, c.deals.free) + weight(bagOf(c).load.ship), far: (c) => (c.parked ? c.parked.distanceTo(c.near) : null) },
  { id: 'rover', name: 'Rover', reach: 260, room: () => 20, far: (c, b) => { const a = c.deals.p.rover?.at; return c.riding?.id === 'rover' ? 0 : a && a.star === c.star && a.planet === b.def.id ? V(...a.p).distanceTo(c.near) : null; } },
  { id: 'beast', name: 'Saddlebags', reach: 120, room: (c) => 10 * c.deals.p.beasts.list.filter((q) => q.tack.bags).length, far: (c, b) => { let best: number | null = null; for (const q of c.deals.p.beasts.list) if (q.tack.bags) { const d = c.riding?.id === `beast${q.id}` ? 0 : q.at.in === 'world' && q.at.star === c.star && q.at.planet === b.def.id ? V(...q.at.dir).multiplyScalar(c.near.length()).distanceTo(c.near) : null; if (d !== null && (best === null || d < best)) best = d; } return best; } },
  { id: 'back', name: 'On your back', reach: Infinity, room: (_c, L) => 8 + (rankIn(L) >= 0 ? 4 : 0), far: () => 0 },
];
/** A boat, say. It goes ahead of the player's own back. */
export function addCarrier(k: Carrier) { if (!CARRIERS.some((q) => q.id === k.id)) CARRIERS.splice(CARRIERS.length - 1, 0, k); }
export interface Berthed { id: Bin; name: string; has: number; room: number; near: boolean; far: number }

const MANNER: Record<Economy['rival']['manner'], Record<'first' | 'under' | 'dare' | 'won' | 'lost' | 'offer' | 'partner', string>> = {
  grand: { first: 'So you are the machine. One hears things. One hears them less often than one used to hear about me.', under: 'I have lowered my price by a little. I can keep that up for longer than you can. I have keeps.', dare: 'A wager, then. Publicly. I do so dislike winning in private.', won: 'You won. I have told everybody that I let you. Be gracious and do not correct them.', lost: 'There. The world is the right way up again.', offer: 'Twice. Nobody has beaten me twice. I find I would sooner stand next to it than in front of it. Partners?', partner: 'Partner. I do the talking.' },
  merry: { first: 'You’re the one! You’re the one who got there first! I was so cross I had to sit on a wall!', under: 'I’ve cut my price! It’s terrible! I’m losing money on every one! Ha!', dare: 'Race you! Go on! Ten to the door, loser pays, and nobody is allowed to sulk but me!', won: 'Oh, well done! Oh, I hate it! Here, take it, before I count it!', lost: 'I won! I actually won! Do you want to see me do the walk? I have a walk!', offer: 'Listen. Listen. What if we were on the SAME side? I thought of it in the bath!', partner: 'Partners! I’ve already painted it on the cart!' },
  pious: { first: 'The scales see everybody, friend. Lately I notice that they see you rather often.', under: 'I have been moved to lower my prices. I did not ask by whom.', dare: 'Let it be settled by feet and honest weight. And a small sum, to keep us humble.', won: 'I am taught a lesson. I had it coming, and it came, with an invoice.', lost: 'I take no pleasure in it. Well. I have examined myself, and I take some.', offer: 'I prayed for an end to this rivalry, and I think you are it. Will you share a stall?', partner: 'Then it is done, and may neither of us check the other’s sums.' },
  bored: { first: 'Oh. You trade. Everybody trades, for about a month.', under: 'I’ve dropped the price. I don’t really mind what happens.', dare: 'We could have a bet, I suppose. It would be something.', won: 'You won. I nearly felt that.', lost: 'I won. Still Tuesday.', offer: 'This is the least boring it has been in eleven years. Shall we just do it together?', partner: 'Fine. Good. Don’t tell anybody I smiled.' },
  sharp: { first: 'You paid too much for the last lot. I know because I sold it to them.', under: 'Look at my price, then look at yours. Now look at your feet.', dare: 'Same goods, same door, same day. Loser pays. Or you can go on pretending you are not frightened.', won: 'Lucky. Twice would be luck as well. Three times and I’ll start taking notes.', lost: 'That’s what it costs to learn. I charge less than most.', offer: 'I ran the sums. Against you I lose eight parts in a hundred. With you I lose nothing. So?', partner: 'Half the work, half the blame. Shake.' },
};
/** How they turn up in the market page: drawn there from a few numbers, so that it is always the same face. */
export const rivalLine = (E: Economy, k: keyof (typeof MANNER)['grand']) => MANNER[E.rival.manner][k];

export interface Told { title: string; sub?: string; bad?: boolean; /** Somebody in particular says it. */ by?: string }

/** One customer at one counter. Everything the page can do is a method here, and every one of them says what came of it through `tell`. */
export class Trade {
  readonly L: Ledger; readonly stead: Stead | null;
  constructor(readonly c: Ctx, readonly b: PlanetBody, readonly E: Economy, readonly h: Home, private tell: (t: Told) => void) { this.L = ledgerOf(c, b); this.stead = h.kind === 'city' ? null : steadOf(b, h); }
  get now() { return nowOf(this.c, this.b); }
  get purse() { return this.c.deals.p.credits; }
  get rank() { return rankIn(this.L); }
  key(w: Ware) { return `${this.b.def.seed}:${w.id}`; }

  // ---- What they think of the player
  private get site() { return this.stead; }
  get liked() { return this.site ? regardOf(this.c, this.site, this.b).n : Math.max(0, this.c.deals.p.standing[this.b.terrain?.cities[+this.h.id.slice(1)]?.faction ?? -1] ?? 0); }
  private please(n: number) { if (!n) return; if (this.site) regardOf(this.c, this.site, this.b).add(n); else { const f = this.b.terrain?.cities[+this.h.id.slice(1)]; if (f) this.c.deals.regard(f.faction, n * 0.25); } }
  /** They have heard about the caravans. */
  get outlaw() { const r = this.L.robbed; return r[0] * Math.pow(0.5, Math.max(0, this.now.clock - r[1]) / 2400); }
  private get edge() { return edgeOf(this.L) + (this.L.thanks[this.h.id] ? 0.01 : 0) + (this.c.deals.has('trader') ? 0.005 : 0); }

  // ---- Prices, as this customer hears them
  ask(w: Ware, n = 1) { return Math.ceil(this.E.quote(this.h, w, n, true, this.now, this.L, this.edge) * (1 + Math.min(0.25, this.outlaw * 0.08))); }
  bid(w: Ware, n = 1) { return Math.floor(this.E.quote(this.h, w, n, false, this.now, this.L, this.edge) * (1 - Math.min(0.25, this.outlaw * 0.08))); }
  stock(w: Ware) { return this.E.stock(this.h, w, this.now, this.L); }

  // ---- Carrying
  get bins(): Berthed[] { const t = bagOf(this.c).load; return CARRIERS.map((k) => { const d = k.far(this.c, this.b); return { id: k.id, name: k.name, has: weight(t[k.id]), room: k.room(this.c, this.L), near: d !== null && d <= k.reach, far: d ?? -1 }; }).filter((k) => k.room > 0 || k.has > 0); }
  /** Room for more, in whatever is to hand. */
  get room() { return this.bins.reduce((n, k) => n + (k.near ? Math.max(0, k.room - k.has) : 0), 0); }
  /** What there is of it to hand, and what was paid for that. */
  held(key: string, everywhere = false): Lot | null { const t = bagOf(this.c).load; let o: Lot | null = null; for (const k of this.bins) if (k.near || everywhere) { const q = t[k.id]?.[key]; if (!q) continue; const was: Lot | null = o; o = was ? { ...(was as Lot), n: (was as Lot).n + q.n, paid: (was as Lot).paid + q.paid } : { ...q }; } return o; }
  have(w: Ware) { return this.held(this.key(w))?.n ?? 0; }
  /** Things from other worlds. */
  get odd(): { key: string; lot: Lot }[] { const t = bagOf(this.c).load, keys = new Set<string>(), mine = `${this.b.def.seed}:`; for (const k of this.bins) if (k.near) for (const q in t[k.id] ?? {}) if (!q.startsWith(mine)) keys.add(q); return [...keys].map((key) => ({ key, lot: this.held(key)! })); }
  stow(key: string, n: number, lot: Omit<Lot, 'n' | 'paid'>, paid: number): number {
    const t = bagOf(this.c).load; let left = n; const each = paid / Math.max(1, n); for (const k of this.bins) { if (!k.near || left <= 0) continue; const put = Math.min(left, Math.max(0, k.room - k.has)); if (put <= 0) continue; const l = (t[k.id] ??= {}), q = (l[key] ??= { n: 0, paid: 0, ...lot }); q.n += put; q.paid += each * put; left -= put; } return n - left;
  }
  /** Takes up to `n` out of what is to hand: off the back first. What was paid for them comes back. */
  take(key: string, n: number): { n: number; paid: number } { const t = bagOf(this.c).load; let got = 0, paid = 0; for (const k of [...this.bins].reverse()) { const q = t[k.id]?.[key]; if (!k.near || !q || got >= n) continue; const m = Math.min(q.n, n - got), p = (q.paid / q.n) * m; q.n -= m; q.paid -= p; got += m; paid += p; if (q.n <= 0) delete t[k.id]![key]; } return { n: got, paid }; }

  // ---- Buying and selling
  most(w: Ware) { let n = Math.min(this.stock(w), this.room); while (n > 0 && this.ask(w, n) > this.purse) n--; return Math.max(0, n); }
  whyNotBuy(w: Ware): string | null { return this.stock(w) < 1 ? 'They have none left' : this.room < 1 ? 'You cannot carry any more' : this.ask(w) > this.purse ? 'You cannot afford it' : null; }
  buy(w: Ware, n: number) {
    n = Math.min(n, this.most(w)); if (n < 1) return this.tell({ title: this.whyNotBuy(w) ?? 'Nothing was bought', bad: true }); const cost = this.ask(w, n); this.c.deals.earn(-cost); this.stow(this.key(w), n, { name: w.name, base: w.base, from: this.b.def.name }, cost); this.E.move(this.h, w.id, -n, this.now, this.L); this.c.audio.coin(); this.tell({ title: `Bought ${n} ${w.name.toLowerCase()} for ${cost} cr` }); this.back(w, n); this.grasp(w); this.c.keep();
  }
  /** What is carried off again was not brought: or one sack, sold and bought back ten times over, would win a wager and end a famine. */
  private back(w: Ware, n: number) { const q = this.L.rival.bet, t = this.crisis; if (q && q.home === this.h.id && q.ware === w.id) q.got = Math.max(0, q.got - n); if (t?.cls?.includes(w.cls)) { const got = this.L.relief[t.id] ?? 0; if (got && got < t.want!) this.L.relief[t.id] = Math.max(0, got - n); } }
  sell(w: Ware, n: number) {
    n = Math.min(n, this.have(w)); if (n < 1) return; const level = this.E.level(this.h, w, this.now, this.L), got = this.bid(w, n), had = this.take(this.key(w), n), gain = got - had.paid; this.c.deals.earn(got); this.E.move(this.h, w.id, n, this.now, this.L); this.c.audio.coin();
    this.L.sales++; this.L.profit += gain; if (this.L.guild >= 0 && gain > 0) this.earnGuild(gain / 45 + 0.2); this.tell({ title: `Sold ${n} ${w.name.toLowerCase()} for ${got} cr`, sub: gain >= 0 ? `${Math.round(gain)} cr profit` : `${Math.round(-gain)} cr loss` });
    if (this.L.corner[w.id] !== undefined) this.please(-0.15 * n); else if (level > 1.12 && gain > 0) this.please(Math.min(2.5, (got / 420) * level)); this.bring(w, n, false); this.wager(w, n); this.grasp(w); this.beat(w); this.c.keep();
  }
  /** For nothing. */
  give(w: Ware, n: number) { n = Math.min(n, this.have(w)); if (n < 1) return; this.take(this.key(w), n); this.E.move(this.h, w.id, n, this.now, this.L); this.c.audio.chime(72, 1, 1.4); this.please(Math.min(9, n * 0.55)); if (this.L.guild >= 0) this.earnGuild(n * 0.3); this.tell({ title: `You gave them ${n} ${w.name.toLowerCase()}`, sub: this.E.culture.thanks }); this.bring(w, n, true); this.wager(w, n); this.grasp(w); this.c.keep(); }
  sellPort(id: string, n: number) { const P = this.c.deals.p, q = P.cargo[id]; if (!q) return; n = Math.min(n, q.n); const got = this.E.sellPort(this.h, id, n, this.now, this.L), cost = (q.paid / q.n) * n; if (!got) return; q.n -= n; q.paid -= cost; if (!q.n) delete P.cargo[id]; this.c.deals.earn(got); this.E.move(this.h, `x:${id}`, n, this.now, this.L); this.c.audio.coin(); this.please(Math.min(3, got / 500)); this.tell({ title: `Sold ${n} ${GOOD[id]!.name.toLowerCase()} for ${got} cr`, sub: got >= cost ? `${Math.round(got - cost)} cr profit` : `${Math.round(cost - got)} cr loss` }); const t = this.crisis; if (t && ((id === 'meds' && t.cls![0] === 'cure') || (id === 'grain' && t.cls![0] === 'food'))) this.count(t, n, false); this.c.keep(); }
  sellOdd(key: string, n: number) { const l = this.held(key); if (!l) return; n = Math.min(n, l.n); const got = this.E.sellOdd(this.h, key, l.base, n, this.now, this.L), had = this.take(key, n); this.c.deals.earn(got); this.E.move(this.h, `o:${key}`, n, this.now, this.L); this.c.audio.coin(); this.L.profit += got - had.paid; this.please(Math.min(3, got / 400)); this.tell({ title: `Sold ${n} ${l.name.toLowerCase()} from ${l.from} for ${got} cr`, sub: 'Nobody here had seen it before' }); this.c.keep(); }

  // ---- Trouble here
  get crisis(): Turn | null { const t = this.E.crisis(this.now, this.L); return t?.home === this.h ? t : null; }
  private bring(w: Ware, n: number, free: boolean) { const t = this.crisis; if (t?.cls?.includes(w.cls)) this.count(t, n, free); }
  private count(t: Turn, n: number, free: boolean) {
    const was = this.L.relief[t.id] ?? 0, is = was + n; this.L.relief[t.id] = is; for (const k in this.L.relief) if (k !== t.id && Object.keys(this.L.relief).length > 12) { delete this.L.relief[k]; break; } if (is < t.want! || was >= t.want!) return;
    this.L.thanks[this.h.id] = (this.L.thanks[this.h.id] ?? 0) + 1; this.please(free ? 26 : 18); if (this.L.guild >= 0) this.earnGuild(18); if (this.stead) this.c.done(asSite(this.stead), 'relieved'); this.c.audio.discover(); this.tell({ title: `${this.h.name} will remember this`, sub: `They have enough ${t.need} to see them through. ${this.E.culture.thanks}` });
  }

  // ---- Having all of it
  private grasp(w: Ware) {
    const n = this.held(this.key(w), true)?.n ?? 0, g = this.E.grip(w, n), L = this.L, name = w.name.toLowerCase();
    if (g >= GRIP && L.corner[w.id] === undefined) { L.corner[w.id] = this.now.clock; const R = regards(this.c)[worldKey(this.c, this.b)] ?? {}; for (const s of rollOf(this.b).all ?? []) if ((R[s.id] ?? 0) > 1) { const h = this.E.home(s.id); if (h && !this.E.makes(h).includes(w)) R[s.id] = Math.max(0, R[s.id]! - 5); } this.tell({ title: `You have most of the ${name} on ${this.b.def.name}`, sub: 'The price will climb everywhere for as long as you hold it. People will not thank you for it.', bad: true }); this.c.audio.horn(3, 0.5, false); }
    else if (g < LOOSE && L.corner[w.id] !== undefined) { delete L.corner[w.id]; this.tell({ title: `There is ${name} to be had again`, sub: 'The price will come down by itself' }); }
  }

  // ---- The carriers
  whyNotJoin(): string | null { return this.L.sales < 3 ? `Make ${3 - this.L.sales} more ${this.L.sales === 2 ? 'sale' : 'sales'} on ${this.b.def.name} first` : this.purse < 120 ? 'You need 120 credits' : null; }
  join() { if (this.L.guild >= 0 || this.whyNotJoin()) return; this.c.deals.earn(-120); this.L.guild = 0; this.c.audio.discover(); this.tell({ title: `You are one of ${this.E.guild}`, sub: `${GUILD[0].perk}. They rise by what they carry.` }); this.c.keep(); }
  earnGuild(n: number) { earnGuild(this.c, this.b, n, this.tell); }

  // ---- Owning a piece of it
  buyShare() { const cost = this.E.shareCost(this.h, this.L); if (cost === null || cost > this.purse) return; const s = (this.L.shares[this.h.id] ??= [0, this.now.clock, 0]), W = this.E.worksAt(this.h); if (s[0]) this.collect(); this.c.deals.earn(-cost); s[0]++; s[1] = this.now.clock; s[2] += cost; this.please(5); this.c.audio.confirm(); this.tell({ title: `You own a share in ${W.name}`, sub: 'It pays every ten minutes, wherever you are. Collect it at any stall on this world.' }); this.c.keep(); }
  sellShare() { const s = this.L.shares[this.h.id]; if (!s) return; this.collect(); const got = Math.round((s[2] / s[0]) * 0.8); this.c.deals.earn(got); s[2] -= s[2] / s[0]; if (--s[0] <= 0) delete this.L.shares[this.h.id]; this.please(-2); this.tell({ title: `Share sold for ${got} cr` }); this.c.keep(); }
  /** Everything owed by shares and hired hands on this world. */
  get owed(): number { let n = 0; for (const id in this.L.shares) { const h = this.E.home(id); if (h) n += this.E.dividend(h, this.now, this.L).due; } for (const r of this.L.routes) n += this.E.tally(r, this.now, this.L).pay; return n; }
  collect() {
    let n = 0, trips = 0, lost = 0; for (const id in this.L.shares) { const h = this.E.home(id); if (!h) continue; n += this.E.dividend(h, this.now, this.L).due; this.L.shares[id]![1] = this.now.clock; }
    for (const r of this.L.routes) { const q = this.E.tally(r, this.now, this.L); n += q.pay; r.t = q.t; r.trips += q.trips; trips += q.trips; lost += q.lost; } n = Math.max(n, -this.purse); if (!n && !trips) return; this.c.deals.earn(n); if (n > 0) this.c.audio.coin(); this.L.profit += n; if (this.L.guild >= 0) this.earnGuild(trips * 0.6);
    this.tell({ title: n >= 0 ? `Collected ${n} cr` : `Paid out ${-n} cr`, sub: trips ? `${trips} ${trips === 1 ? 'run' : 'runs'} by your drovers${lost ? `, ${lost} robbed on the road` : ''}` : 'From your shares', bad: n < 0 }); this.c.keep();
  }

  // ---- Hired hands
  get routesLeft() { return maxRoutes(this.L) - this.L.routes.length; }
  whyNotHire(to: Home): string | null { return this.rank < 1 ? `${this.E.guild} hire drovers out to members who are Carriers or better` : this.routesLeft < 1 ? 'You have as many routes as your rank allows' : this.L.routes.some((r) => r.a === this.h.id && r.b === to.id) ? 'You have a drover on that road already' : this.E.haul(this.h, to).cost > this.purse ? 'You cannot afford it' : null; }
  hire(w: Ware, to: Home) { if (this.whyNotHire(to)) return; const H = this.E.haul(this.h, to), who = properName(new Rng(hash32(this.h.seed, to.seed, Math.round(this.now.clock)))); this.c.deals.earn(-H.cost); this.L.routes.push({ a: this.h.id, b: to.id, ware: w.id, t: this.now.clock, paid: H.cost, who, trips: 0 }); this.c.audio.confirm(); this.tell({ title: `${who} will carry ${w.name.toLowerCase()} to ${to.name} for you`, sub: `A run every ${Math.round(H.secs / 60)} minutes or so. Collect what it makes at any stall.` }); this.c.keep(); }
  dismiss(i: number) { const r = this.L.routes[i]; if (!r) return; this.collect(); this.L.routes.splice(i, 1); this.c.deals.earn(Math.round(r.paid * 0.5)); this.tell({ title: `${r.who} has sold the animals and gone home`, sub: `Your half came to ${Math.round(r.paid * 0.5)} cr` }); this.c.keep(); }

  // ---- The rival
  /** They are here, in person. */ get rivalHere() { return this.E.rivalAt(this.now) === this.h && this.L.rival.stage > 0; }
  private beat(w: Ware) {
    const R = this.L.rival, p = this.L.profit, by = this.E.rival.name; if (R.stage === 0 && p > 220) { R.stage = 1; this.tell({ title: rivalLine(this.E, 'first'), by }); }
    else if (R.stage === 1 && p > 800) { R.stage = 2; this.L.under = [this.h.id, w.id, this.now.clock + 1200]; this.tell({ title: rivalLine(this.E, 'under'), sub: `${w.name} will fetch less here for a while`, by }); } else if (R.stage === 2 && p > 1500) { R.stage = 3; this.tell({ title: rivalLine(this.E, 'dare'), sub: 'They have offered you a wager. It is under Your business.', by }); }
    settleBet(this.c, this.b, this.tell);
  }
  /** What they would bet on: something a place goes without, ten of it, first to the door. */
  get dare(): { home: Home; ware: Ware; n: number; stake: number; secs: number } | null { const R = this.L.rival; if (R.stage < 3 || R.stage >= 8 || R.bet) return null; const k = R.won + R.lost, H = this.E.homes.filter((h) => h !== this.h), h = H[hash32(this.E.rival.seed, k, 7) % Math.max(1, H.length)]; if (!h) return null; const w = this.E.lacks(h)[0]!; return { home: h, ware: w, n: 8 + 2 * k, stake: 300 + 200 * k, secs: 1200 }; }
  bet() { const d = this.dare; if (!d || d.stake > this.purse) return; this.L.rival.bet = { home: d.home.id, ware: d.ware.id, n: d.n, got: 0, by: this.now.clock + d.secs, stake: d.stake }; this.c.audio.confirm(); this.tell({ title: `Bring ${d.n} ${d.ware.name.toLowerCase()} to ${d.home.name} before ${this.E.rival.name} does`, sub: `You have ${d.secs / 60} minutes. The loser pays ${d.stake} cr.` }); this.c.keep(); }
  private wager(w: Ware, n: number) { const q = this.L.rival.bet; if (q && q.home === this.h.id && q.ware === w.id) { q.got += n; settleBet(this.c, this.b, this.tell); } }
  partner(yes: boolean) { if (this.L.rival.stage !== 8) return; this.L.rival.stage = yes ? 9 : 10; this.c.audio.discover(); this.tell(yes ? { title: rivalLine(this.E, 'partner'), sub: `${this.E.rival.name} gets you better prices everywhere on ${this.b.def.name}`, by: this.E.rival.name } : { title: `${this.E.rival.name} will keep trying`, sub: 'They looked almost pleased' }); this.c.keep(); }

  /** Making good what was taken on the road. */
  get amends() { return Math.round(this.outlaw * 260); }
  atone() { const n = this.amends; if (n < 20 || n > this.purse) return; this.c.deals.earn(-n); this.L.robbed = [0, this.now.clock]; this.please(4); this.tell({ title: 'You have paid for what you took', sub: 'Word of that gets about as well' }); this.c.keep(); }
}
/** Standing with the carriers of a world, and word of it when that goes up. */
export function earnGuild(c: Ctx, b: PlanetBody, n: number, tell: (t: Told) => void) { const L = ledgerOf(c, b); if (L.guild < 0) return; const was = rankIn(L); L.guild = Math.round((L.guild + n) * 10) / 10; const is = rankIn(L); if (is > was) { c.audio.discover(); tell({ title: `${economyOf(b)?.guild ?? 'The carriers'} call you ${GUILD[is]!.name}`, sub: GUILD[is]!.perk }); } }
/** Whether a wager is over, and who pays. Called at every counter and on the road. */
export function settleBet(c: Ctx, b: PlanetBody, tell: (t: Told) => void) {
  const L = ledgerOf(c, b), E = economyOf(b), R = L.rival, q = R.bet; if (!q || !E) return; const by = E.rival.name, clock = c.deals.p.clock;
  if (q.got >= q.n) { R.won++; R.bet = null; c.deals.earn(q.stake); L.profit += q.stake; c.audio.discover(); tell({ title: rivalLine(E, 'won'), sub: `You win ${q.stake} cr`, by }); if (R.won >= 2 && R.stage < 8) { R.stage = 8; tell({ title: rivalLine(E, 'offer'), sub: 'Give them an answer under Your business', by }); } c.keep(); }
  else if (clock > q.by) { R.lost++; R.bet = null; c.deals.earn(-Math.min(q.stake, c.deals.p.credits)); c.audio.deny(); tell({ title: rivalLine(E, 'lost'), sub: `You lose ${q.stake} cr`, by, bad: true }); c.keep(); }
}
