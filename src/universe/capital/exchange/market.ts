import { hash32 } from '../../../core/rng';
import { WARD_IDS, type WardId } from '../kit';
import { FIRM, FIRMS, SOURCES, type Firm, type FirmId } from './firms';

/**
 * What a share of anything costs on the Exchange at a moment of the save's clock. The wandering and the news are seeded and the same for
 * everybody; what the player and the war have done is laid over them from a short list in the save. Pure: the page, the towers, the floor and
 * the tests all ask here. It cannot be farmed: a wander has no memory to speak of, the news is in the price before it is on the board, every
 * deal costs, and nobody is let buy more than so much of anything. What one *can* know is who tells the truth, and what one is about to do oneself.
 */
const STEP = 60, SEED = 0x5a1e, SWAY = 1 / (60 * 60), LOW = -3.4, HIGH = 2.1;
/** A story every so often, and how long a rumour takes to be settled. */
export const STORY = 420, FEE = 0.005, SPREAD = 0.003, PUSH = 0.008, DIVIDEND = 0.0025, PAYDAY = 1800, MOST = 25_000;
const rnd = (...k: number[]) => hash32(SEED, ...k) / 4294967296;
/** A throw of the bell curve: twelve dice would do, and six do nearly as well. */
const bell = (...k: number[]) => { let n = 0; for (let i = 0; i < 6; i++) n += rnd(...k, i); return (n - 3) * 1.4142; };
const WAVE = 0.0055;

// ---- News

export interface Story {
  k: number; /** When it is out, and, for a rumour, when it is settled. */ at: number; end: number; firm: FirmId; dir: 1 | -1; /** What it does to the price, as a share of it. */ size: number;
  /** Which source, by SOURCES, or -1 for something that has simply happened. */ src: number; /** For a rumour, whether it was so. */ so: boolean; line: number;
}
const told = new Map<number, Story>();
export function storyAt(k: number): Story {
  const had = told.get(k); if (had) return had; const at = k * STORY + 60 + rnd(k, 1) * 200, rumour = rnd(k, 2) < 0.5, src = rumour ? Math.floor(rnd(k, 3) * SOURCES.length) : -1;
  // Nobody is in the news twice running.
  let f = Math.floor(rnd(k, 4) * FIRMS.length); if (k > 0 && !(k % 2)) { const p = storyAt(k - 1); if (FIRMS[f]!.id === p.firm) f = (f + 1 + Math.floor(rnd(k, 5) * (FIRMS.length - 1))) % FIRMS.length; }
  const F = FIRMS[f]!, s: Story = { k, at, end: rumour ? at + 260 + rnd(k, 6) * 300 : at, firm: F.id, dir: rnd(k, 7) < 0.5 ? 1 : -1, size: (0.06 + 0.08 * rnd(k, 8)) * (0.6 + 0.4 * F.vol), src, so: rumour ? rnd(k, 9) < SOURCES[src]!.right : true, line: Math.floor(rnd(k, 10) * 64) };
  if (told.size > 4000) told.clear(); told.set(k, s); return s;
}
/** Stories that were out by a moment, the newest first. */
export function stories(now: number, n = 12): Story[] { const out: Story[] = []; for (let k = Math.floor(now / STORY); k >= 0 && out.length < n; k--) { const s = storyAt(k); if (s.at <= now) out.push(s); } return out; }
const pick = <T>(a: readonly T[], i: number): T => a[i % a.length]!;
/** The line on the board. `his` is whether there is still a Paramount to be careful of. */
export function headline(s: Story, now: number, his = true): { text: string; by: string | null; /** A rumour still in the air, one that was so, one that was not, or plain fact. */ how: 'open' | 'so' | 'not' | 'fact' } {
  const F = FIRM[s.firm]; if (s.src < 0) return { text: his ? pick(s.dir > 0 ? F.up : F.down, s.line) : F.later[s.dir > 0 ? 0 : 1], by: null, how: 'fact' };
  const r = pick(s.dir > 0 ? F.hope : F.fear, s.line), by = SOURCES[s.src]!.name; return now < s.end ? { text: r.says, by, how: 'open' } : s.so ? { text: r.was, by, how: 'so' } : { text: r.not, by, how: 'not' };
}
/** What one story has done to a price by now. A rumour moves it a little, and then all the way, or back. */
const felt = (s: Story, now: number) => { if (now < s.at) return 0; const ease = (t: number) => Math.min(1, Math.max(0, t) / 25), d = s.dir * s.size; if (s.src < 0) return d * (0.4 + 0.6 * ease(now - s.at)); const first = d * 0.18 * ease(now - s.at); return now < s.end ? first : first + (s.so ? 1 : -1) * d * 0.8 * (0.5 + 0.5 * ease(now - s.end)); };

// ---- The wander

interface Walk { i: number; x: number; /** Every step there has been, so that yesterday can be drawn. */ all: number[] }
const walks = FIRMS.map((): Walk => ({ i: 0, x: 0, all: [0] }));
/** Everything settled about a firm up to a step: where it has wandered, with the news that is over in it. */
function upTo(f: number, i: number): number {
  const w = walks[f]!, F = FIRMS[f]!, v = WAVE * F.vol;
  while (w.i < i) { w.i++; w.x += -w.x * SWAY + v * bell(f, w.i, 77) - v * v * 0.5; const k = Math.floor((w.i * STEP) / STORY) - 2; if (k >= 0 && Math.floor(((w.i - 1) * STEP) / STORY) - 2 !== k) { const s = storyAt(k); if (s.firm === F.id) w.x += felt(s, 1e12) - s.size * s.size * 0.4; } w.all.push(w.x); }
  return w.all[i]!;
}
/** Where a price stands by itself, as a power of e. */
export function drift(f: number, now: number): number {
  const t = Math.max(0, now) / STEP, i = Math.floor(t), u = t - i, a = upTo(f, i), b = upTo(f, i + 1); let x = a + (b - a) * (i === Math.floor((i + 1)) ? 0 : u);
  // The last two stories are still on their way in; what the walk has of them by the next step must not be counted twice.
  const k0 = Math.floor((i * STEP) / STORY) - 2, k1 = Math.floor(((i + 1) * STEP) / STORY) - 2; if (k1 !== k0 && k1 >= 0) { const s = storyAt(k1); if (s.firm === FIRMS[f]!.id) { const e = felt(s, 1e12) - s.size * s.size * 0.4; x -= e * u; x += felt(s, now); } }
  for (let k = Math.max(0, k0 + 1); k <= Math.floor(now / STORY); k++) { if (k === k1 && k1 !== k0) continue; const s = storyAt(k); if (s.firm === FIRMS[f]!.id) x += felt(s, now); }
  // A shiver, so that the last figure is never still.
  const j = Math.floor(now / 4); return x + 0.0016 * (rnd(f, j, 91) - 0.5);
}

// ---- What the player and the war have done to it

/** When, which firm, and how much: a share of its price, for good. */
export type Shock = [at: number, firm: number, by: number];
export interface Pull { /** What is older than the list. */ base: number[]; log: Shock[] }
export const freshPull = (): Pull => ({ base: FIRMS.map(() => 0), log: [] });
const KEEP = 40;
export function shake(p: Pull, now: number, firm: number, by: number) { if (!Number.isFinite(by) || Math.abs(by) < 0.002) return; p.log.push([Math.round(now), firm, Math.round(by * 1000) / 1000]); while (p.log.length > KEEP) { const [, f, v] = p.log.shift()!; p.base[f] = Math.round(((p.base[f] ?? 0) + v) * 1000) / 1000; } }
/** It takes the market a couple of minutes to believe it. */
export function pulled(p: Pull, f: number, now: number): number { let x = p.base[f] ?? 0; for (const [at, g, v] of p.log) if (g === f && now >= at) x += v * (0.5 + 0.5 * Math.min(1, (now - at) / 150)); return x; }
/** What a share costs, credits and hundredths. */
export const price = (f: number, now: number, p: Pull | null = null): number => Math.max(0.05, Math.round(FIRMS[f]!.base * Math.exp(Math.min(HIGH, Math.max(LOW, drift(f, now) + (p ? pulled(p, f, now) : 0)))) * 100) / 100);
export const index = (id: FirmId) => FIRMS.findIndex((f) => f.id === id);

/** How things stand on the planet, and what that ought to have done to every price, against the day the player landed. */
export interface Standing { grip(w: WardId): number; start(w: WardId): number; /** Of three. */ moons: number; end: 'free' | 'straight' | 'usurped' | null }
export function leaning(F: Firm, s: Standing): number { if (s.end) return F.end[s.end]; let x = 0; for (const w of WARD_IDS) { const k = F.leans[w]; if (k) x += (k * (s.start(w) - s.grip(w))) / 100; } return Math.min(0.9, Math.max(-0.9, x)) + (F.moon ?? 0) * s.moons; }

// ---- An account

/** Shares held (less than none are borrowed ones, sold), what they cost or fetched altogether, and what is held against the borrowed ones. */
export type Lot = [n: number, cost: number, held: number, /** Paydays counted up to. */ paid: number];
export type Book = Partial<Record<FirmId, Lot>>;
/** As many of one thing as anybody is let hold: about the same money's worth of each. */
export const limit = (F: Firm) => Math.max(20, Math.round(MOST / F.base / 10) * 10);
/** What an order comes to, all in: the more one wants at once, the worse the price. */
export function quote(f: number, n: number, at: number): { each: number; fee: number; total: number } { const F = FIRMS[f]!, k = Math.abs(n) / limit(F), each = at * (1 + Math.sign(n) * (SPREAD + PUSH * k)), gross = Math.abs(n) * each, fee = Math.max(1, gross * FEE); return { each, fee, total: n > 0 ? Math.ceil(gross + fee) : Math.max(0, Math.floor(gross - fee)) }; }
const payday = (f: number, now: number) => Math.floor((now + f * 137) / PAYDAY);
/** Buys (more than none) or sells. Returns what it does to the purse, or why not. Selling what one has not got borrows it: its price is held until it is bought back. */
export function trade(b: Book, f: number, n: number, now: number, at: number, purse: number): { cash: number } | { why: string } {
  const F = FIRMS[f]!, lot = b[F.id] ?? [0, 0, 0, payday(f, now)], [has, cost, held] = lot, M = limit(F); n = Math.trunc(n); if (!n) return { why: 'Choose how many' };
  if (has && Math.sign(has) !== Math.sign(n) && Math.abs(n) > Math.abs(has)) return { why: has > 0 ? `You have only ${has} to sell` : `You have only ${-has} to buy back` }; if (Math.abs(has + n) > M) return { why: `Nobody may hold more than ${M} of these` };
  const q = quote(f, n, at); let cash: number, next: Lot;
  if (n > 0 && has < 0) { const part = n / -has, back = (cost + held) * part - q.total; cash = Math.floor(back); next = [has + n, cost * (1 - part), held * (1 - part), lot[3]]; if (-cash > purse) return { why: `You need ${-cash} cr to buy these back` }; }
  else if (n > 0) { cash = -q.total; if (q.total > purse) return { why: `You need ${q.total} cr` }; next = [has + n, cost + q.total, 0, has ? lot[3] : payday(f, now)]; }
  else if (has > 0) { cash = q.total; next = [has + n, cost * (1 + n / has), 0, lot[3]]; }
  else { const hold = Math.ceil(at * -n); cash = -hold; if (hold > purse) return { why: `${hold} cr is held until you buy them back` }; next = [has + n, cost + q.total, held + hold, has ? lot[3] : payday(f, now)]; }
  if (next[0]) b[F.id] = next; else delete b[F.id]; return { cash };
}
/** What a holding would come to if it were all let go of now. */
export const worth = (f: number, l: Lot, at: number): number => (l[0] > 0 ? quote(f, -l[0], at).total : l[1] + l[2] - quote(f, -l[0], at).total);
/** Whether borrowed shares have gone up so far that what is held for them no longer covers them. */
export const called = (f: number, l: Lot, at: number) => l[0] < 0 && worth(f, l, at) < l[2] * 0.12;
/** What is due in dividends since it was last asked, and marks it paid. Whoever has sold borrowed shares owes them. Nobody is paid for more than a day or so of being away. */
export function dividends(b: Book, now: number, priceOf: (f: number) => number): number { let sum = 0; for (const F of FIRMS) { const l = b[F.id]; if (!l) continue; const f = index(F.id), due = Math.min(16, Math.max(0, payday(f, now) - l[3])); l[3] = payday(f, now); if (due) sum += l[0] * priceOf(f) * DIVIDEND * due; } return Math.trunc(sum); }

// ---- People who know something

/** A word about something that has not happened yet, from somebody who is right this often: the next thing out that is not this minute's. */
export function tip(now: number, right: number, salt: number): { firm: FirmId; dir: 1 | -1; by: number } {
  for (let k = Math.floor(now / STORY); ; k++) { const s = storyAt(k), at = s.src < 0 ? s.at : s.end; if (at < now + 90) continue; const real = (s.src < 0 || s.so ? s.dir : -s.dir) as 1 | -1; return { firm: s.firm, dir: rnd(k, salt, 31) < right ? real : ((-real) as 1 | -1), by: at }; }
}

// ---- The bank

export const RATE = 0.002, TOP = 20_000;
/** What a balance has grown to. Interest is paid on the first so much of it, once a payday, and for no more than a day or so at a time. */
export function grown(balance: number, since: number, now: number): { add: number; since: number } { const n = Math.floor((now - since) / PAYDAY); if (!(n > 0)) return { add: 0, since }; return { add: Math.floor(Math.min(TOP, balance) * RATE * Math.min(16, n)), since: since + n * PAYDAY }; }
