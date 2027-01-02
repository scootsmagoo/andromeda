import type { Rgb } from '../../../core/math';
import type { Rng } from '../../../core/rng';

/** The rules of what one can do in these rooms, with nothing to look at, so that they can be checked. */

// ---- Seeds

export interface Seed { round: boolean; stripe: boolean; wing: boolean; c: Rgb; /** Which bowl. */ f: number; says: string }
export const FAMILY: readonly { name: string; c: Rgb }[] = [{ name: 'Grain', c: [0.62, 0.42, 0.12] }, { name: 'Timber', c: [0.16, 0.3, 0.12] }, { name: 'Fruit', c: [0.6, 0.14, 0.08] }, { name: 'Medicine', c: [0.14, 0.3, 0.5] }];
const HUES: readonly (readonly [string, Rgb])[] = [['red', [0.5, 0.1, 0.06]], ['pale', [0.75, 0.68, 0.5]], ['black', [0.05, 0.045, 0.05]], ['green', [0.2, 0.34, 0.1]]];
/** Every sort there is: round or long, plain or striped, with wings or without, in four colours that mean nothing at all. */
export const SEEDS: readonly Seed[] = HUES.flatMap(([hue, c]) => [0, 1, 2, 3, 4, 5, 6, 7].map((i): Seed => { const round = !!(i & 1), stripe = !!(i & 2), wing = !!(i & 4); return { round, stripe, wing, c, f: stripe ? 0 : wing ? 1 : round ? 2 : 3, says: `${hue}, ${round ? 'round' : 'long'}, ${stripe ? 'striped' : 'plain'}, ${wing ? 'with wings' : 'no wings'}` }; }));
export const seedOf = (i: number) => SEEDS[((i % SEEDS.length) + SEEDS.length) % SEEDS.length]!;
export const sortPay = (right: number) => ({ cr: right * 14 + (right === 8 ? 60 : 0), meals: right * 2, n: right === 8 ? 3 : right >= 6 ? 2 : 1 });
export type { Rng };

// ---- The three waters

export type Water = 'hot' | 'cold' | 'warm';
/** Hot until it is through you, then cold while that lasts, then warm until it is over. Any other order is just a bath. */
export class Course {
  stage: Water = 'hot'; private n = 0; private since = 0; steam = false;
  static readonly SECS: Record<Water, number> = { hot: 9, cold: 4, warm: 7 }; static readonly LAST = 75;
  warm(n: number) { this.n += n; }
  /** What has just happened: the next water to go to, 'done', 'late', or nothing. */
  tick(dt: number, at: Water | null, now: number): Water | 'done' | 'late' | null {
    if (this.stage !== 'hot' && now - this.since > Course.LAST) { this.stage = 'hot'; this.n = 0; return 'late'; }
    if (at !== this.stage) { if (this.stage === 'hot') this.n = Math.max(0, this.n - dt * 0.5); return null; }
    this.n += dt * (at === 'hot' && this.steam ? 2 : 1); if (this.n < Course.SECS[this.stage]) return null;
    this.n = 0; this.since = now; if (this.stage === 'hot') { this.stage = 'cold'; return 'cold'; } if (this.stage === 'cold') { this.stage = 'warm'; return 'warm'; } this.stage = 'hot'; return 'done';
  }
}

// ---- Odds

/** Runners and what they pay: chances that add up to one, and a house that keeps about one part in sixteen. */
export interface Runner { name: string; c: Rgb; p: number; /** What one credit comes back as, the stake included. */ pays: number }
const COMETS: readonly (readonly [string, Rgb])[] = [['Old Faithful', [1, 0.55, 0.15]], ['Second Wife', [1, 0.2, 0.45]], ['Quiet Machine', [0.3, 0.8, 1]], ['Borrowed Time', [0.45, 1, 0.4]], ['Mother of Pearl', [0.9, 0.85, 1]], ['The Accountant', [0.7, 0.4, 1]], ['Late Again', [1, 0.9, 0.3]], ['Sorry Marlow', [0.3, 1, 0.8]]];
export const HOUSE = 0.94;
export function card(r: Rng): Runner[] {
  const from = [...COMETS], w = [r.range(3, 4.5), r.range(2.2, 3.2), r.range(1.4, 2.2), r.range(0.8, 1.4), r.range(0.35, 0.8)], sum = w.reduce((a, b) => a + b, 0), who = w.map(() => from.splice(r.int(0, from.length - 1), 1)[0]!);
  const at = [0, 1, 2, 3, 4].sort(() => r.next() - 0.5); return at.map((i, n) => ({ name: who[n]![0], c: who[n]![1], p: w[i]! / sum, pays: Math.floor(((HOUSE * sum) / w[i]!) * 10) / 10 }));
}
/** The order they come in: each place drawn from those still running, by their chances. */
export function finish(list: readonly Runner[], r: Rng): number[] { const left = list.map((_, i) => i), out: number[] = []; while (left.length) { let u = r.next() * left.reduce((n, i) => n + list[i]!.p, 0), j = 0; while (j < left.length - 1 && (u -= list[left[j]!]!.p) > 0) j++; out.push(left.splice(j, 1)[0]!); } return out; }
/** How far round runner `i` is at `t`, 0 to 1, of a race that ends in `order`: they change places all the way and settle it in the last stretch. */
export function lap(order: readonly number[], i: number, t: number, seed: number): number { const k = order.indexOf(i), late = Math.max(0, (t - 0.55) / 0.45), end = 1 - k * 0.035 * late * late - (k ? 0.004 : 0); return Math.min(1, t * end + 0.03 * Math.sin(t * 9 + i * 2.3 + (seed % 17)) * Math.sin(Math.PI * Math.min(1, t * 1.02)) * (1 - late)); }

/** Higher or lower on thirteen cards, each as likely as another every time. Being right pays what it was worth, less a little. */
export const FACES = 13, EDGE = 0.97;
export const chance = (now: number, up: boolean) => (up ? FACES - now : now - 1) / FACES;
export const step = (now: number, up: boolean) => { const p = chance(now, up); return p > 0 ? EDGE / p : 0; };
/** Two dice, and what is paid on each thing one may say about them. */
export const DICE: readonly { name: string; note: string; p: number; pays: number; win(a: number, b: number): boolean }[] = [
  { name: 'Under seven', note: '15 in 36', p: 15 / 36, pays: 2.3, win: (a, b) => a + b < 7 }, { name: 'Seven', note: '6 in 36', p: 6 / 36, pays: 5.7, win: (a, b) => a + b === 7 }, { name: 'Over seven', note: '15 in 36', p: 15 / 36, pays: 2.3, win: (a, b) => a + b > 7 }, { name: 'A pair', note: '6 in 36', p: 6 / 36, pays: 5.7, win: (a, b) => a === b },
];
/** How well a tap fell on the beat, 0 to 1. Beats come every `gap` seconds from 0. */
export const onBeat = (t: number, gap: number) => { const d = Math.abs(t - Math.round(t / gap) * gap); return Math.max(0, 1 - d / (gap * 0.36)); };

// ---- Listening in

/** A voice somewhere on a dial of sixty, and so many turns of the knob to find it. */
export class Dial {
  at: number; readonly voice: number; left = 9; private was = 0; static readonly SIZE = 60;
  constructor(r: Rng) { this.voice = r.int(4, Dial.SIZE - 4); do this.at = r.int(1, Dial.SIZE); while (Math.abs(this.at - this.voice) < 9); this.was = this.k; }
  /** How clear it is, 0 to 1. */
  get k() { return Math.exp(-(((this.at - this.voice) / 9) ** 2)); }
  get found() { return this.at === this.voice; }
  /** Turns it, and says how that compares: 1 clearer, -1 fainter, 0 no telling. */
  turn(by: number): number { this.at = Math.max(1, Math.min(Dial.SIZE, this.at + by)); this.left--; const d = this.k - this.was; this.was = this.k; return Math.abs(d) < 0.004 ? 0 : Math.sign(d); }
  get says() { const k = this.k; return this.found ? 'every word, as if they were in the room' : k > 0.9 ? 'a voice, with its edges gone' : k > 0.6 ? 'a voice behind a door' : k > 0.25 ? 'something that rises and falls like talk' : k > 0.03 ? 'static, with a grain in it' : 'nothing but the sky'; }
}

// ---- What stays

/** How much one holy city adds to the shield for good, and how many of them count. */
export const BLESS = { each: 10, most: 4 } as const;
export const blessed = (list: readonly string[] | undefined) => Math.min(BLESS.most, list?.length ?? 0) * BLESS.each;

// ---- The Department of Reflexes

/** What so many thousandths of a second are worth. */
export const quickPay = (ms: number) => (ms < 260 ? 90 : ms < 340 ? 70 : ms < 450 ? 50 : ms < 700 ? 30 : 15);
export const quick = (ms: number) => (ms < 260 ? 'We will have to check the clock.' : ms < 340 ? 'That is very quick.' : ms < 450 ? 'That is quicker than most.' : ms < 700 ? 'That is exactly ordinary, which is the most useful thing one can be.' : 'You were thinking about something else. We have a column for that.');

// ---- The wheel

/** Twenty-five places on the wheel: twelve of each colour and one that is the house's. What each pays, the stake included. */
export const WHEEL = 25, PAYS = { colour: 2, third: 3, one: 24 } as const;
/** 0 the house, 1 the first colour, 2 the other. */
export const colourOf = (n: number) => (n === 0 ? 0 : n % 2 ? 1 : 2);
/** Which third a number is in, 1 to 3; the house is in none. */
export const thirdOf = (n: number) => (n === 0 ? 0 : Math.ceil(n / 8));
export type Call = { kind: 'colour' | 'third' | 'one'; n: number };
export const called = (q: Call, n: number) => (q.kind === 'one' ? n === q.n : q.kind === 'colour' ? colourOf(n) === q.n : thirdOf(n) === q.n);
export const callOdds = (q: Call) => { let k = 0; for (let n = 0; n < WHEEL; n++) if (called(q, n)) k++; return k / WHEEL; };

// ---- Sitting still

/** Time spent without moving, which is harder than it sounds. */
export class Still { t = 0; private x = NaN; private z = 0; private a = 0; constructor(readonly secs: number) {} /** Returns 1 when it is done, -1 when it has been spoilt, else 0. */ tick(dt: number, x: number, z: number, a: number): number { const off = Number.isNaN(this.x) ? 0 : Math.hypot(x - this.x, z - this.z) + Math.abs(Math.atan2(Math.sin(a - this.a), Math.cos(a - this.a))) * 0.25; if (Number.isNaN(this.x)) { this.x = x; this.z = z; this.a = a; } if (off > 0.12) return -1; this.t += dt; return this.t >= this.secs ? 1 : 0; } }
