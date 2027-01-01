import { describe, expect, it } from 'vitest';
import * as G from '../src/universe/capital/strip/games';
import { BAG, LOAN_TIME, SHIFT, bagOf, comps, eyeFor, freshBook, leaf, mendBook, owed, type Book } from '../src/universe/capital/strip/book';
import { FACES } from '../src/universe/capital/strip/people';
import { Rng } from '../src/core/rng';

const rng = (n: number) => { const r = new Rng(n); return () => r.next(); };
describe('what comes back for each credit', () => {
  it('the Mean: 97 in a hundred on the first card, all of it after, whatever is called', () => {
    for (let a = 1; a <= 13; a++) for (let b = 1; b <= 13; b++) for (const c of G.CALLS) { const w = G.ways(a, b, c), n = Array.from({ length: 13 }, (_, i) => G.meanHit(a, b, i + 1)).filter((x) => x === c).length; expect(n).toBe(w); if (!w) continue; const e1 = (w / 13) * G.meanPays(a, b, c, true), e2 = (w / 13) * G.meanPays(a, b, c, false); expect(e1).toBeLessThanOrEqual(0.9701); expect(e1).toBeGreaterThan(0.955); expect(e2).toBeLessThanOrEqual(1.0001); expect(e2).toBeGreaterThan(0.985); }
  });
  it('the dice: 98.6 either way, and 83 for those who want it over with', () => {
    const P = Array.from({ length: 13 }, (_, n) => (n < 2 ? 0 : (6 - Math.abs(n - 7)) / 36)), back = (b: G.DiceBet) => { let e = 0; for (let n = 2; n <= 12; n++) { const r = G.plumb(b, 0, n); if (r.end) e += P[n]! * (r.end === 'win' ? G.DICE_PAYS[b] : r.end === 'push' ? 1 : 0); else { const q = P[n]! / (P[n]! + P[7]!), win = G.plumb(b, n, n).end === 'win' ? q : 1 - q; e += P[n]! * win * G.DICE_PAYS[b]; } } return e * 100; };
    for (const b of ['with', 'against', 'seven'] as const) expect(back(b)).toBeCloseTo(G.DICE_BACK[b], 0);
  });
  it('the Ring: 97.3 on everything while the floor is level; less when it is not, and more for whoever knows which way', () => {
    const all: G.RingBet[] = ['odd', 'even', 'low', 'high', 'north', 'east', 'south', 'west', 0, 17]; for (const b of all) expect(G.ringBack(b)).toBeCloseTo(36 / 37, 6);
    for (const b of ['low', 'north'] as const) { const d = G.against(b, G.LEAN); expect(G.ringBack(b, G.LEAN, d)).toBeLessThan(0.87); expect(G.ringBack(b, G.LEAN, d)).toBeGreaterThan(0.75); } expect(Math.max(...(['north', 'east', 'south', 'west'] as const).map((q) => G.ringBack(q, G.LEAN, G.against('low', G.LEAN))))).toBeGreaterThan(1.1); expect(G.ringBack('odd', G.LEAN, 1)).toBeCloseTo(36 / 37, 1);
  });
  it('the machines: what it says on the front', () => { for (const m of G.MACHINES) { const e = G.machineBack(m) * 100; console.info(m.id, e); expect(Math.abs(e - m.back)).toBeLessThan(0.6); } });
  it('the Lean: 97 for those who let it lean, 85 at most for those who keep it level', () => {
    const e = G.leanBest(0, 0).worth; expect(e).toBeLessThan(0.985); expect(e).toBeGreaterThan(0.96); expect(G.tips(0)).toBe(4); expect(G.tips(4)).toBe(0); expect(G.leanBest(0, 3).stay).toBe(false); expect(G.leanBest(3, 3).stay).toBe(true);
    const level = (b: number, n: number, to: number): number => { if (n === to) return G.leanWorth(n); let s = 0; for (let w = 1; w <= 8; w++) { const a = Math.abs(b - w); s += a <= 4 && (n || w <= 4) ? level(a, n + 1, to) : 0; } return s / (n ? 8 : 4); }; for (let n = 2; n < 7; n++) expect(level(0, 0, n)).toBeLessThan(0.86);
  });
  it('the polishers: never more than 92, unless one has been seen to', () => { expect(G.RUNNERS.reduce((n, r) => n + r.p, 0)).toBeCloseTo(1, 9); G.RUNNERS.forEach((r, i) => { const e = r.p * G.racePays(i); expect(e).toBeLessThanOrEqual(0.9201); expect(e).toBeGreaterThan(0.86); expect(G.fixed(i).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9); }); expect(G.fixed(5)[5]! * G.racePays(5)).toBeLessThan(1.6); });
  it('runs a race that is won by whoever has won it', () => { for (let w = 0; w < 6; w++) for (let s = 1; s < 30; s++) { const r = G.race(w, s * 977, 100); for (let i = 0; i < 6; i++) { expect(r.at(i, 0)).toBeLessThan(0.01); if (i !== w) expect(r.at(i, r.secs)).toBeLessThan(r.at(w, r.secs)); for (let t = 0.5; t < r.secs; t += 0.5) expect(Number.isFinite(r.at(i, t))).toBe(true); } } });
  it('the mountain: 95 at most without looking, and something over evens for those who read smoke', () => {
    G.TEMPERS.forEach((t, i) => expect(t.p * G.temperPays(i)).toBeLessThanOrEqual(0.9501)); let e = 0; for (let s = 0; s < 4; s++) { const p = G.TEMPERS.map((t, i) => t.p * (0.5 * (i === s ? 1 : 0) + 0.125)); e += Math.max(...p.map((x, i) => x * G.temperPays(i))); } expect(e).toBeGreaterThan(1.3); expect(e).toBeLessThan(2.5);
  });
  it('cards among people: a little under evens for the careless, over it for whoever watches their hands, and never a living', () => {
    const play = (mode: 'blind' | 'cards' | 'watch', N = 24000) => { const u = rng(5); let net = 0, put = 0; for (let n = 0; n < N; n++) { const r = G.round3(FACES.slice(0, 3), u), s = G.strength(r.mine), act = mode === 'blind' ? 'call' : (() => { const live = r.said.map((q, i) => ({ q, i })).filter((x) => x.q.act === 'press'), fear = live.filter((x) => x.q.look === 'has').length, air = live.length > 0 && live.every((x) => x.q.look === 'hasnt'); if (mode === 'watch') { if (air) return 'raise'; if (fear) return s > 0.93 ? 'raise' : 'fold'; } const need = live.length ? 0.66 + 0.1 * live.length : 0.35; return s > 0.9 ? 'raise' : s > need ? 'call' : 'fold'; })() as 'call' | 'raise' | 'fold'; const e = G.settle3(FACES.slice(0, 3), r, act, u); net += e.net; put += e.put; } return net / N; };
    const a = play('blind'), b = play('cards'), c = play('watch'); console.info('faces, antes a hand', a, b, c); expect(a).toBeLessThan(0); expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThan(b); expect(c).toBeLessThan(1.2);
  });
});
describe('the book', () => {
  it('mends nonsense', () => { const b = mendBook({ s: 'x', net: NaN, ready: ['plans', 'plans', 4, 'spoon'], faces: { a: [1, 2], b: 'q' }, job: 90, owe: -4 } as unknown as Book); expect(b.ready).toEqual(['plans']); expect(b.faces).toEqual({ a: [1, 2] }); expect(b.job).toBe(3); expect(b.owe).toBe(0); expect(b.net).toBe(0); expect(mendBook(freshBook())).toEqual(freshBook()); });
  it('turns over a new leaf with the shift', () => { const b = freshBook(); b.net = 900; leaf(b, 10); expect(b.net).toBe(900); leaf(b, SHIFT + 1); expect(b.net).toBe(0); });
  it('notices', () => { expect(eyeFor(0)).toBe(0); expect(eyeFor(1500)).toBe(1); expect(eyeFor(50000)).toBe(4); const b = freshBook(); b.staked = 1250; expect(comps(b)).toBe(12); });
  it('wants it back', () => { const b = freshBook(); b.owe = 600; b.due = LOAN_TIME; expect(owed(b, 0)).toBe(600); expect(owed(b, LOAN_TIME + 5)).toBe(660); expect(owed(b, 1e9)).toBe(1800); });
  it('does not fill the vault for the asking', () => { const b = freshBook(); expect(bagOf(b, 9)).toBe(BAG); b.at = 100; expect(bagOf(b, 200)).toBe(250); expect(bagOf(b, 9999)).toBe(900); });
});
