import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Pit, slipPay, wage, type Call, type Job } from '../src/universe/capital/exchange/pit';
import { freshSave, mendPurse } from '../src/universe/capital/exchange/save';
import { FORMS } from '../src/universe/capital/exchange/forms';
import { FIRMS, SOURCES, type FirmId } from '../src/universe/capital/exchange/firms';
import { PAYDAY, STORY, called, dividends, drift, freshPull, grown, headline, index, leaning, limit, price, quote, shake, stories, storyAt, tip, trade, worth, type Book } from '../src/universe/capital/exchange/market';
import { WARDS, WARD_IDS } from '../src/universe/capital';

const HOUR = 3600;
describe('the market', () => {
  it('is the same whoever asks, in whatever order', () => { const a = FIRMS.map((_, f) => price(f, 50_000)); for (let f = 12; f >= 0; f--) price(f, 90_000); expect(FIRMS.map((_, f) => price(f, 50_000))).toEqual(a); });
  it('has no jumps that nobody was told of', () => { let worst = 0; for (let f = 0; f < FIRMS.length; f++) { let was = drift(f, 0); for (let t = 2; t < 20 * HOUR; t += 2) { const x = drift(f, t); const d = Math.abs(x - was); if (d > 0.02 && !stories(t, 3).some((s) => s.firm === FIRMS[f]!.id && (t - s.at < 4 || Math.abs(t - s.end) < 4))) worst = Math.max(worst, d); was = x; } } expect(worst).toBe(0); });
  it('stays within reason for two hundred hours', () => { for (let f = 0; f < FIRMS.length; f++) for (let t = 0; t < 200 * HOUR; t += HOUR) { const k = price(f, t) / FIRMS[f]!.base; expect(k).toBeGreaterThan(0.03); expect(k).toBeLessThan(8.3); } });
  it('tells stories that can be read, and settles rumours as often as their sources are right', () => { const n = SOURCES.map(() => [0, 0]); for (let k = 0; k < 3000; k++) { const s = storyAt(k); for (const t of [s.at + 1, s.end + 1]) expect(headline(s, t).text.length).toBeGreaterThan(3); if (s.src >= 0) { n[s.src]![0]!++; if (s.so) n[s.src]![1]!++; } } SOURCES.forEach((q, i) => expect(Math.abs(n[i]![1]! / n[i]![0]! - q.right)).toBeLessThan(0.07)); });
});

/** Somebody with a habit, trading for a long time. Returns what they made an hour, as a share of what they had out. */
type Habit = (o: { t: number; f: number; has: number; p: number; past: (s: number) => number; cost: number }) => number;
function run(habit: Habit, hours = 120, every = 120, from = 0) {
  const b: Book = {}, start = 5e6; let purse = start, used = 0, n = 0; const P = (f: number) => price(f, T); let T = from;
  for (T = from; T < from + hours * HOUR; T += every) { let out = 0; for (let f = 0; f < FIRMS.length; f++) { const F = FIRMS[f]!, l = b[F.id], p = P(f); if (l) out += Math.abs(l[0]) * p; const want = Math.trunc(habit({ t: T, f, has: l?.[0] ?? 0, p, past: (s) => price(f, Math.max(0, T - s)), cost: l ? l[1] / Math.abs(l[0]) : 0 })); if (want) { const r = trade(b, f, want, T, p, purse); if ('cash' in r) purse += r.cash; } } purse += dividends(b, T, P); used += out; n++; }
  for (const F of FIRMS) { const l = b[F.id]; if (l) purse += worth(index(F.id), l, P(index(F.id))); } return { hour: (purse - start) / hours, rate: (purse - start) / Math.max(1, used / n) / hours };
}
describe('nobody gets rich by habit', () => {
  const all = (f: number) => limit(FIRMS[f]!);
  const habits: Record<string, Habit> = {
    'buys everything and waits': (o) => (o.has ? 0 : all(o.f)),
    'buys what is going up': (o) => (o.p > o.past(600) * 1.04 ? all(o.f) - o.has : o.p < o.past(600) ? -o.has : 0),
    'buys what has fallen': (o) => (o.p < o.past(HOUR) * 0.93 ? all(o.f) - o.has : o.has && o.p > o.cost * 1.06 ? -o.has : 0),
    'sells borrowed shares of what has risen': (o) => (!o.has && o.p > o.past(HOUR) * 1.08 ? -all(o.f) : o.has < 0 && o.p < o.past(HOUR) ? -o.has : 0),
    'buys the good news as it comes out': (o) => { const s = stories(o.t, 1)[0]; return !s || s.firm !== FIRMS[o.f]!.id ? (o.has && o.t % 1200 < 120 ? -o.has : 0) : s.src < 0 && s.dir > 0 ? all(o.f) - o.has : 0; },
    'believes every rumour': (o) => { const s = stories(o.t, 1)[0]; if (!s || s.src < 0 || s.firm !== FIRMS[o.f]!.id) return -o.has; return o.t > s.end ? -o.has : o.has ? 0 : s.dir * all(o.f); },
    'is never still': (o) => ((Math.floor(o.t / 120) + o.f) % 2 ? all(o.f) - o.has : -o.has),
  };
  for (const [name, h] of Object.entries(habits)) it(name, () => { const r = run(h); console.log(name.padEnd(42), r.hour.toFixed(0), 'an hour', (r.rate * 100).toFixed(2), '%'); expect(r.hour).toBeLessThan(4000); });
  it('but pays somebody who knows whom to believe, a wage and not a fortune', () => { const r = run((o) => { const s = stories(o.t, 3).find((q) => q.src === 2 && q.firm === FIRMS[o.f]!.id && o.t < q.end + 30); return !s ? -o.has : o.has || o.t > s.end ? 0 : s.dir * all(o.f); }, 200, 60); console.log('listens to the waiter', r.hour.toFixed(0)); expect(r.hour).toBeGreaterThan(0); expect(r.hour).toBeLessThan(6000); });
});
describe('an account', () => {
  const at = 100, f = index('home');
  it('cannot make money by going in and out', () => { for (const n of [1, 10, 200, -1, -10, -200]) { const b: Book = {}, a = trade(b, f, n, 0, at, 1e6), z = trade(b, f, -n, 0, at, 1e6); if (!('cash' in a) || !('cash' in z)) throw new Error('refused'); expect(a.cash + z.cash).toBeLessThan(0); expect(b).toEqual({}); } });
  it('pays whoever sold first when it falls, and not when it rises', () => { const go = (to: number) => { const b: Book = {}, a = trade(b, f, -100, 0, at, 1e6), z = trade(b, f, 100, 0, to, 1e6); return (a as { cash: number }).cash + (z as { cash: number }).cash; }; expect(go(60)).toBeGreaterThan(3500); expect(go(140)).toBeLessThan(-3900); });
  it('calls borrowed shares in before they cost more than was held', () => { const b: Book = {}; trade(b, f, -100, 0, at, 1e6); expect(called(f, b.home!, 120)).toBe(false); let t = at; while (!called(f, b.home!, t)) t++; expect(worth(f, b.home!, t)).toBeGreaterThan(0); });
  it('refuses what one cannot pay for, has not got, or may not have', () => { const b: Book = {}; expect(trade(b, f, 100, 0, at, 50)).toHaveProperty('why'); expect(trade(b, f, 1e6, 0, at, 1e12)).toHaveProperty('why'); trade(b, f, 10, 0, at, 1e6); expect(trade(b, f, -11, 0, at, 1e6)).toHaveProperty('why'); });
  it('pays dividends once', () => { const b: Book = {}; trade(b, f, 100, 0, at, 1e6); const one = dividends(b, PAYDAY * 3, () => at); expect(one).toBeGreaterThan(0); expect(dividends(b, PAYDAY * 3, () => at)).toBe(0); });
  it('pays interest slowly, and no more for a fortune', () => { expect(grown(10_000, 0, PAYDAY).add).toBe(20); expect(grown(1e9, 0, PAYDAY).add).toBe(40); expect(grown(1000, 0, 5).add).toBe(0); });
});
describe('what the player does', () => {
  it('moves the right ones the right way', () => { const S = (w: Partial<Record<string, number>>, end: null | 'free' = null) => ({ grip: (q: string) => w[q] ?? WARDS[q as 'strip'].grip, start: (q: string) => WARDS[q as 'strip'].grip, moons: 0, end }) as never, L = (id: FirmId, s: never) => leaning(FIRMS[index(id)]!, s); expect(L('home', S({}))).toBe(0); expect(L('home', S({ launch: 20 }))).toBeLessThan(-0.3); expect(L('bend', S({ stacks: 0 }))).toBeGreaterThan(0.1); expect(L('slat', S({}, 'free'))).toBeLessThan(-1); });
  it('only has wards in it that there are', () => { for (const F of FIRMS) for (const w of Object.keys(F.leans)) expect(WARD_IDS).toContain(w); });
  it('is remembered in a short list', () => { const p = freshPull(); for (let i = 0; i < 200; i++) shake(p, i, i % 13, 0.01); expect(p.log.length).toBe(40); const q = freshPull(); shake(q, 100, 3, -0.2); expect(price(3, 400, q) / price(3, 400)).toBeCloseTo(Math.exp(-0.2), 1); expect(price(3, 99, q)).toBe(price(3, 99)); });
  it('hears things before they happen', () => { let ok = 0; for (let i = 0; i < 300; i++) { const t = i * STORY * 2.3, q = tip(t, 0.85, 7), f = index(q.firm); if (Math.sign(drift(f, q.by + 40) - drift(f, q.by - 5)) === q.dir) ok++; } expect(ok / 300).toBeGreaterThan(0.72); expect(ok / 300).toBeLessThan(0.95); });
  it('quotes worse for more', () => { expect(quote(0, 100, 50).each).toBeGreaterThan(quote(0, 1, 50).each); expect(quote(0, -100, 50).each).toBeLessThan(50); });
});

describe('the pit', () => {
  /** Plays one through: `pick` chooses a call, and it takes `slow` seconds to get to it. */
  const play = (job: Job, seed: number, slow: number, pick: (q: Call, P: Pit) => boolean, ease = 0) => { const P = new Pit(job, seed, ease); let busy = 0, aim = -1; while (!P.over) { P.step(1 / 30); if (aim >= 0) { if ((busy -= 1 / 30) <= 0) { P.take(aim); aim = -1; } continue; } aim = P.calls.findIndex((q, i) => !!q && !P.why(i) && pick(q, P)); busy = slow; } return P; };
  const mean = (f: (s: number) => number) => { let n = 0; for (let s = 1; s <= 60; s++) n += f(s); return n / 60; };
  it('is worth thinking about', () => { const any = mean((s) => play('day', s, 1.2, () => true).score), good = mean((s) => play('day', s, 1.2, (q, P) => (q.at - P.shown) * q.side < -1).score); expect(good).toBeGreaterThan(any + 15); expect(good).toBeGreaterThan(15); });
  it('never pays below nothing, nor much, and less each day', () => { expect(wage(-500, 0)).toBe(60); expect(wage(1e6, 0)).toBe(650); expect(wage(60, 10)).toBeLessThan(wage(60, 0)); expect(slipPay(0, 0, 0)).toBe(0); expect(slipPay(6, 30, 0)).toBeLessThan(400); });
  it('can be won by somebody quick and is lost by somebody who stands there, whichever side', () => { for (const job of ['run', 'prop'] as const) { expect(mean((s) => +(play(job, s, 1.3, () => true).over === 'won'))).toBeGreaterThan(0.75); expect(mean((s) => +(play(job, s, 1, () => false).over === 'won'))).toBe(0); } });
  it('holds no more than it says', () => { const P = play('day', 3, 0.1, (q) => q.side > 0); expect(P.lots).toBeLessThanOrEqual(5); });
});
describe('what is kept', () => {
  it('is mended where it lies', () => { const x = mendPurse({ a: 3, c: -4, t: 'x', b: { slat: [10, 5], keel: [5, 700, 0, 2], junk: [1, 1, 1, 1] }, p: { base: [NaN], log: [[1, 99, 1], [2, 1, 0.1], 'x'] }, o: { n: 50, due: 9, who: 44, st: 8 }, k: 'no', led: 9, h: [{ f: 2, who: 'a', by: 3 }, null], x: { box: 1, bad: 'x' } } as never); expect(x.a).toBe(0); expect(x.c).toBe(0); expect(x.b).toEqual({ keel: [5, 700, 0, 2] }); expect(x.p.log).toEqual([[2, 1, 0.1]]); expect(x.p.base.every(Number.isFinite)).toBe(true); expect(x.o).toEqual({ n: 50, due: 9, who: 3, st: 0 }); expect(x.k).toEqual([]); expect(x.led).toBe(0); expect(x.h.length).toBe(1); expect(x.x).toEqual({ box: 1 }); const f = freshSave(); expect(mendPurse(freshSave())).toEqual(f); });
});
describe('the forms', () => {
  it('stand with their doors to +z of the patch, which is -z of the block, and inside the lot', () => { for (const [id, q] of Object.entries(FORMS)) { const o = { vols: [], lot: [-84, 84, -84, 84] } as never as { vols: { x: number; z: number; hx: number; hz: number; b: number; t: number }[] }; q.form(o as never, new Rng(5) as never, {} as never); expect(o.vols.length).toBeGreaterThan(8); for (const v of o.vols) { expect(Math.abs(v.x) + v.hx, id).toBeLessThan(90); expect(Math.abs(v.z) + v.hz, id).toBeLessThan(90); expect(v.t).toBeGreaterThan(v.b); } if (id === 'vault') expect(o.vols.find((v) => v.t === 300)!.z).toBe(58); } });
});
