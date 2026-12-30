import { Rng, hash32 } from '../../../core/rng';
import type { Suit, SuitId } from '../../../universe/bench';
import { SUIT } from '../../../universe/bench';

/** The sums behind what there is to do inside public buildings, with nobody in them: so that they can be tried out without a building. */

// ---- Forge
/** Seconds from an empty mould to one running over, and between which fractions of that it is full and not too full. */
export const POUR = { secs: 3.2, lo: 0.84, hi: 0.95 } as const;
/** Heat left in a casting so many seconds after it was poured, 1 to 0; and between which it wants quenching: cherry red. */
export const heatAt = (t: number) => Math.exp(-t / 9);
export const QUENCH = { lo: 0.36, hi: 0.52 } as const;
export type Grade = 'fine' | 'sound' | 'poor';
export function gradeOf(fill: number, heat: number): Grade { const a = fill >= POUR.lo && fill <= POUR.hi, b = heat >= QUENCH.lo && heat <= QUENCH.hi; return a && b ? 'fine' : (a || b) && fill > 0.6 && fill < 1 ? 'sound' : 'poor'; }
/** Parts of the suit that can still be bettered here, at most four, in an order that is the building's own. */
export function castable(s: Suit, seed: number): SuitId[] { const r = new Rng(hash32(seed, 0xca57)), l = SUIT.filter((p) => p.id !== 'depth' && (s[p.id] ?? 0) < p.levels.length).map((p) => p.id); for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; } return l.slice(0, 4); }
/** The drop hammer: when each blow lands, seconds after the start. It gets quicker. */
export const BLOWS: readonly number[] = Array.from({ length: 12 }, (_, i) => 2.4 + i * 1.5 - i * i * 0.032);
export const BLOW_SLACK = 0.24;
/** Which blow a turn of the bar at `t` was in time for, or -1. The bar wants turning just after the hammer has left it. */
export const blowFor = (t: number) => BLOWS.findIndex((b) => t > b - 0.02 && t < b + BLOW_SLACK * 2);
export const shiftPay = (good: number, before: number) => Math.round((good * 11 + (good === BLOWS.length ? 60 : 0)) * [1, 0.8, 0.6, 0.4][Math.min(3, before)]!);

// ---- Bazaar
/** Somebody else at the sale: how far they will go for a lot, in shares of what it is worth, and how soon they put a hand up. */
export interface Rival { name: string; keen: number; quick: number }
export interface Sale { price: number; by: number; /** Seconds since the last bid. */ wait: number; calls: number; over: boolean }
export const STEP = (price: number) => (price < 100 ? 10 : price < 300 ? 25 : price < 800 ? 50 : 100);
export const freshSale = (worth: number, r: Rng): Sale => ({ price: Math.max(20, Math.round((worth * r.range(0.3, 0.42)) / 10) * 10), by: -1, wait: 0, calls: 0, over: false });
/** Seconds of quiet before each call: once, twice, sold. */
export const CALL = 2.3;
/** One step of a sale. Returns who has just bid (a rival's number), 'call' when the hammer comes a step nearer, 'sold' when it falls. `me` is -2. */
export function sell(s: Sale, dt: number, worth: number, rivals: readonly Rival[], r: Rng): number | 'call' | 'sold' | null {
  if (s.over) return null; s.wait += dt;
  // Whoever still thinks it cheap, the keenest first, and not against themselves.
  const next = s.by === -1 ? s.price : s.price + STEP(s.price), up = rivals.map((q, i) => [q, i] as const).filter(([q, i]) => i !== s.by && next <= worth * q.keen && s.wait > q.quick);
  if (up.length && r.next() < dt * 1.6) { const [, i] = up[r.int(0, up.length - 1)]!; s.price = next; s.by = i; s.wait = 0; s.calls = 0; return i; }
  if (s.wait > CALL * (s.calls + 1)) { s.calls++; if (s.calls >= 3) { s.over = true; return 'sold'; } return 'call'; }
  return null;
}
export function bid(s: Sale): boolean { if (s.over || s.by === -2) return false; if (s.by !== -1) s.price += STEP(s.price); s.by = -2; s.wait = 0; s.calls = 0; return true; }

// ---- Harbour
export interface Runner { name: string; /** What a credit on it brings. */ pays: number; /** Metres a second on the board, more or less. */ pace: number; luck: number }
/** Four ships on their way in. What they pay is what the clerk thinks of them, which is not always so. */
export function field(seed: number): Runner[] { const r = new Rng(hash32(seed, 0x5a11)), A = ['Patient', 'Second', 'Honest', 'Lucky', 'Northern', 'Quiet', 'Copper', 'Late', 'Morning', 'Salt'], B = ['Heron', 'Lantern', 'Argument', 'Daughter', 'Kettle', 'Promise', 'Widow', 'Cousin', 'Anchor', 'Magpie'], used = new Set<string>(); return Array.from({ length: 4 }, (_, i) => { let n = ''; do n = `${r.pick(A)} ${r.pick(B)}`; while (used.has(n)); used.add(n); const pace = 1 - i * 0.035 + r.range(-0.012, 0.012); return { name: n, pace, pays: [2.2, 3.2, 4.6, 7.5][i]!, luck: 0.05 + i * 0.012 }; }).sort((a, b) => hash32(seed, a.name.length) - hash32(seed, b.name.length)); }
/** How far along each is after `t` of the `secs` it takes the quickest, 0 to 1 and a bit. Goes in fits, and always forward. */
export const RACE = 22;
export function place(q: Runner, i: number, seed: number, t: number): number { let x = 0; const n = 8, u = Math.max(0, t / RACE) * n; for (let k = 0; k < Math.min(n + 3, Math.ceil(u)); k++) { const w = q.pace + (new Rng(hash32(seed, i, k, 0x7ace)).next() - 0.5) * q.luck * 9; x += Math.max(0.25, w) * Math.min(1, u - k); } return x / n; }
/** Who is over the line first. */
export function winner(f: readonly Runner[], seed: number): number { for (let t = RACE * 0.6; t < RACE * 2; t += 0.05) { let best = -1, bx = 1; f.forEach((q, i) => { const x = place(q, i, seed, t); if (x >= bx) { bx = x; best = i; } }); if (best >= 0) return best; } return 0; }

// ---- Breakers
export interface Seam { /** Seconds to cut. */ secs: number; item: string; n: number; /** Gas behind it. */ gas: boolean }
export const HULKS = [
  { id: 'lighter', name: 'A harbour lighter', note: 'Six seams, a minute and a quarter, and nothing in the pipes', secs: 75, seams: 6, gas: 0, rich: 0 },
  { id: 'courier', name: 'A mail courier', note: 'Eight seams, seventy seconds, one line still full of gas', secs: 70, seams: 8, gas: 1, rich: 1 },
  { id: 'gunship', name: 'A gunship', note: 'Nine seams, a minute, and two lines full of gas. Good parts', secs: 62, seams: 9, gas: 2, rich: 2 },
] as const;
export function seams(hulk: (typeof HULKS)[number], seed: number): Seam[] {
  const r = new Rng(hash32(seed, 0x5ea)), T = [[['scrapmetal', 3], ['wiring', 2], ['circuit', 1]], [['wiring', 3], ['circuit', 2], ['powercell', 1], ['titanium', 1]], [['circuit', 3], ['powercell', 2], ['titanium', 3], ['coil', 1]]][hulk.rich]! as [string, number][];
  const bad = new Set<number>(); while (bad.size < hulk.gas) bad.add(r.int(1, hulk.seams - 1)); return Array.from({ length: hulk.seams }, (_, i) => { const [item, n] = r.pick(T); return { secs: r.range(1.5, 2.6), item, n: r.int(1, n), gas: bad.has(i) }; });
}

// ---- Court
/** What can be said for oneself, and what a clerk thinks of it. `for` crimes it suits; `not` crimes it is an insult to. */
export interface Plea { id: string; label: string; good: readonly string[]; bad: readonly string[]; yes: string; no: string }
/** Share of a fine that is left after so many good and bad arguments, out of three. */
export const lessened = (good: number, bad: number) => Math.min(1.1, Math.max(0.25, 1 - 0.25 * good + 0.05 * bad));
export const pleaded = (p: Plea, what: Readonly<Record<string, number | undefined>>) => { const l = Object.keys(what).filter((k) => (what[k] ?? 0) > 0); return l.some((k) => p.bad.includes(k)) ? -1 : l.some((k) => p.good.includes(k)) ? 1 : 0; };

// ---- Observatory
/** A sky of `n` specks on a plate, and which one has moved on the second. Units: -1 to 1 both ways. */
export function plates(seed: number, n = 46): { stars: { x: number; y: number; r: number }[]; marks: number[]; moved: number; dx: number; dy: number } {
  const r = new Rng(hash32(seed, 0x91a7)), stars: { x: number; y: number; r: number }[] = []; for (let k = 0; stars.length < n && k < 4000; k++) { const x = r.range(-0.9, 0.9), y = r.range(-0.85, 0.85); if (x * x + y * y < 0.78 && stars.every((s) => (s.x - x) ** 2 + (s.y - y) ** 2 > 0.02)) stars.push({ x, y, r: r.range(0.5, 1) ** 2 }); }
  // Six of them have a number, well apart, so that there is something to answer.
  const marks: number[] = []; for (let i = 0; i < stars.length && marks.length < 6; i++) if (marks.every((m) => (stars[m]!.x - stars[i]!.x) ** 2 + (stars[m]!.y - stars[i]!.y) ** 2 > 0.16)) marks.push(i); const a = r.range(0, 6.28); return { stars, marks, moved: r.int(0, marks.length - 1), dx: Math.cos(a) * 0.045, dy: Math.sin(a) * 0.045 };
}
/** Where a telescope has to point: round (0 to 1) and up (0 to 1), and how near is near enough. */
export const SKYSLACK = 0.035;
export const bearingFor = (seed: number, n: number) => { const r = new Rng(hash32(seed, n, 0x7e1e)); return { a: r.range(0.12, 0.88), e: r.range(0.2, 0.85) }; };
