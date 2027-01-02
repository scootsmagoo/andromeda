import { describe, expect, it } from 'vitest';
import * as R from '../src/game/towns/inside/one-rules';
import * as S from '../src/game/towns/inside/one-rules-small';
import { PEOPLE_IDS } from '../src/universe/peoples';
import { Rng } from '../src/core/rng';
import { CHARGE, type Crime } from '../src/game/law';
import { ITEM } from '../src/universe/items';
import { bareSuit } from '../src/universe/bench';

const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 3);
describe('what there is to do inside public buildings', () => {
  it('a casting is fine only when it is filled to the line and quenched at the right heat', () => {
    expect(R.gradeOf(0.9, 0.44)).toBe('fine'); expect(R.gradeOf(0.9, 0.9)).toBe('sound'); expect(R.gradeOf(0.5, 0.9)).toBe('poor'); expect(R.gradeOf(1.05, 0.44)).toBe('poor');
    // Long enough to walk over to the tank, short enough to have to.
    const from = -9 * Math.log(R.QUENCH.hi), to = -9 * Math.log(R.QUENCH.lo); expect(R.heatAt(from)).toBeCloseTo(R.QUENCH.hi); expect(from).toBeGreaterThan(4); expect(to - from).toBeGreaterThan(2.5);
    const s = bareSuit(); for (const q of seeds) { const l = R.castable(s, q); expect(l.length).toBeGreaterThan(0); expect(new Set(l).size).toBe(l.length); }
  });
  it('every blow of the hammer can be hit, and none twice', () => { R.BLOWS.forEach((b, i) => { expect(R.blowFor(b + 0.1)).toBe(i); if (i) expect(b - R.BLOWS[i - 1]!).toBeGreaterThan(0.6); }); expect(R.blowFor(R.BLOWS[3]! + 0.7)).toBe(-1); });
  it('a sale always ends, never at a price anybody has not offered, and nobody bids against themselves', () => {
    for (const q of seeds) { const r = new Rng(q), L = R.catalogue(q, 4); expect(L.length).toBe(4); for (const l of L) { expect(l.items.every((i) => ITEM[i.id])).toBe(true); expect(l.worth).toBeGreaterThan(0); expect(l.lo).toBeLessThan(l.hi); const rivals = [0.9, 0.7, 0.55].map((keen, i) => ({ name: `${i}`, keen, quick: 0.8 + i * 0.3 })), s = R.freshSale(l.guess, r); let was = -1, t = 0; while (!s.over && t < 400) { const e = R.sell(s, 0.1, l.worth, rivals, r); t += 0.1; if (typeof e === 'number') { expect(e).not.toBe(was); was = e; expect(s.price).toBeLessThanOrEqual(l.worth * rivals[e]!.keen + 1e-6); } } expect(s.over).toBe(true); } }
    const s: R.Sale = { price: 100, by: -1, wait: 0, calls: 0, over: false }; expect(R.bid(s)).toBe(true); expect(s.price).toBe(100); expect(R.bid(s)).toBe(false);
  });
  it('one curio in three is right in every way, and the others never are', () => { for (const q of seeds) { const c = R.curios(q); expect(c.list.length).toBe(3); c.list.forEach((x, i) => expect(x.tells.every(Boolean)).toBe(i === c.real)); } });
  it('ships go forward, one of them wins, and the favourite does so more often than the outsider', () => {
    const wins = [0, 0, 0, 0]; for (let q = 0; q < 400; q++) { const f = R.field(q * 31 + 1), w = R.winner(f, q * 31 + 1); wins[[...f].sort((a, b) => a.pays - b.pays).indexOf(f[w]!)]!++; f.forEach((x, i) => { let p = 0; for (let t = 0; t < 30; t += 1.5) { const u = R.place(x, i, q, t); expect(u).toBeGreaterThanOrEqual(p); p = u; } }); }
    expect(wins[0]).toBeGreaterThan(wins[3]!); for (const n of wins) expect(n).toBeGreaterThan(5); const pays = [1.6, 3.5, 6.5, 11]; wins.forEach((n, i) => expect((n / 400) * pays[i]!).toBeLessThan(1.15));
  }, 20000);
  it('hulks can be stripped in the time, with a little to spare', () => { R.HULKS.forEach((h) => { for (const q of seeds) { const l = R.seams(h, q); expect(l.length).toBe(h.seams); expect(l.filter((s) => s.gas).length).toBe(h.gas); expect(l.every((s) => ITEM[s.item])).toBe(true); expect(l.reduce((n, s) => n + s.secs, 0) + h.seams * 2.6 + (h.gas ? 5 : 0)).toBeLessThan(h.secs); } }); });
  it('the belt has as many boards as it says, and never three together', () => { for (const q of seeds) { const l = R.beltList(q); expect(l.length).toBe(R.BELTRUN.n); expect(l.filter(Boolean).length).toBe(R.BELTRUN.good); expect(l.some((g, i) => g && l[i + 1] && l[i + 2])).toBe(false); } expect(R.beltPay(7, 0, 0)).toBeGreaterThan(R.beltPay(7, 1, 0)); expect(R.beltPay(0, 9, 0)).toBe(0); });
  it('whatever one is charged with, three good answers exist, or two and a harmless one', () => { for (const k of Object.keys(CHARGE) as Crime[]) { const best = R.PLEAS.map((q) => Math.max(...q.say.map((p) => R.pleaded(p, k)))); expect(best.reduce((a, b) => a + b, 0), k).toBeGreaterThanOrEqual(2); expect(Math.min(...best), k).toBeGreaterThanOrEqual(0); } expect(R.lessened(3, 0)).toBe(0.25); expect(R.lessened(0, 3)).toBeGreaterThan(1); });
  it('the House is always within a vote', () => { for (const q of seeds) { const d = R.division(q, 24); expect(Math.abs(d.yes - d.no)).toBeLessThanOrEqual(1); } });
  it('one marked speck moves between the plates', () => { for (const q of seeds) { const p = R.plates(q); expect(p.marks.length).toBeGreaterThan(3); expect(p.marks[p.moved]).toBeDefined(); } });
  it('the hollow box can always be found by somebody who asks both people first', () => { for (const q of seeds) for (let n = 0; n < 3; n++) { const h = S.hunt(q, n); for (let row = 0; row < 3; row++) expect(new Set(h.hues.slice(row * 3, row * 3 + 3)).size).toBe(3); const left = h.hues.map((_, i) => i).filter((i) => h.hues[i] !== h.notHue && Math.floor(i / 3) !== h.notRow); expect(left).toContain(h.hollow); expect(left.length).toBeLessThanOrEqual(S.KNOCKS); } });
  it('the dice are fair and the house takes one in twelve', () => { let back = 0, n = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) { n++; back += S.DICE[S.called(a, b)]; } expect(back / n / 3).toBeCloseTo(11 / 12, 2); const sums = new Array(13).fill(0); for (let i = 0; i < 6000; i++) { const [a, b] = S.cast(9, i); expect(Math.min(a, b)).toBeGreaterThan(0); expect(Math.max(a, b)).toBeLessThan(7); sums[a + b]++; } expect(sums[7] / 6000).toBeGreaterThan(0.14); expect(sums[7] / 6000).toBeLessThan(0.195); });
  it('nothing can be swapped round in a circle for a profit', () => { for (const s of S.SWAPS) expect(ITEM[s.get]!.worth * s.k).toBeLessThanOrEqual(ITEM[s.give]!.worth * s.n); });
  it('three envoys of three peoples, and the right greeting is among the three on offer', () => { for (const q of seeds) { const l = S.legation(q, PEOPLE_IDS); expect(new Set(l.who).size).toBe(3); l.ways.forEach((w, i) => { expect(new Set(w).size).toBe(3); expect(w).toContain(l.who[i]); }); } });
  it('three different questions, each about something on show, with one true answer', () => { for (const q of seeds) { const l = S.onShow(q, 6), k = S.quiz(q, l); expect(new Set(l.map((x) => x.name)).size).toBe(6); expect(new Set(k.map((x) => x.show)).size).toBe(3); for (const x of k) { expect(l[x.show]).toBeDefined(); expect([...x.order].sort()).toEqual([0, 1, 2]); } } });
});
