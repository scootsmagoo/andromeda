import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { WARDS, metropole, corner } from '../src/universe/capital';
import { bet, change, handName, palm, pip, shuffled, winners, worth, type Card } from '../src/universe/capital/lowlights/cards';
import { RAID, cuesOf, scoreOf } from '../src/universe/capital/lowlights/conduct';
import { cross } from '../src/universe/capital/lowlights/crossings';
import { bend, frontAt, waist } from '../src/universe/capital/lowlights/forms';
import { dueOn, lent } from '../src/universe/capital/lowlights/pawned';
import { freshLow, mendLow } from '../src/universe/capital/lowlights/save';
import * as words from '../src/universe/capital/lowlights/words';
import { disguiseOf, fools, putOn } from '../src/game/capital/disguise';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

describe('Crooked Straight', () => {
  const c = (p: number, s: number): Card => s * 9 + p - 1;
  it('ranks three of a kind over a pair over a high card, and names them', () => {
    const t = worth([c(2, 0), c(2, 1), c(2, 2)]), p = worth([c(9, 0), c(9, 1), c(8, 2)]), h = worth([c(9, 0), c(7, 1), c(1, 2)]);
    expect([t.kind, p.kind, h.kind]).toEqual(['three', 'pair', 'high']); expect(t.n).toBeGreaterThan(p.n); expect(p.n).toBeGreaterThan(h.n); expect(handName([c(2, 0), c(2, 1), c(2, 2)])).toContain('three');
  });
  it('deals thirty-six different cards, and everybody plays by the rules', () => {
    for (let n = 0; n < 200; n++) { const r = new Rng(n), d = shuffled(r); expect(new Set(d).size).toBe(36); const h = d.slice(0, 3), x = change(h, r); expect(new Set(x).size).toBe(x.length); for (const i of x) expect(i >= 0 && i < 3).toBe(true); expect([0, 1, 2]).toContain(bet(h, r, 0.5));
      const q = palm(h, d.slice(0, 20)); if (q) { const g = [...h]; g[q.at] = q.card; expect(worth(g).n).toBeGreaterThanOrEqual(worth(h).n); } }
  });
  it('shares a pot between equals and never pays a folded hand', () => { expect(winners([[c(5, 0), c(5, 1), c(2, 0)], null, [c(5, 2), c(5, 3), c(2, 1)]])).toEqual([0, 2]); expect(winners([null, [c(1, 0), c(3, 0), c(4, 1)], null])).toEqual([1]); expect(pip(c(7, 3))).toBe(7); });
});
describe('the Low Lights', () => {
  it('beats time without asking for a key while the Inspector is looking', () => { for (let s = 0; s < 50; s++) { const q = cuesOf(s); expect(q.length).toBeGreaterThan(20); for (let i = 1; i < q.length; i++) expect(q[i]!.at).toBeGreaterThan(q[i - 1]!.at); for (const k of q) expect(k.key === null).toBe(k.at > RAID[0] - 1 && k.at < RAID[1] + 2); } expect(scoreOf(0, 0)).toBe(0); expect(scoreOf(3, 4)).toBe(75); });
  it('never lends more than a thing is worth, and always wants more back', () => { for (const w of [1, 2, 3, 10, 99, 5000]) { expect(lent(w)).toBeLessThanOrEqual(w); expect(dueOn(w)).toBeGreaterThan(lent(w)); } });
  it('mends a save with rubbish in it', () => { const f = freshLow(); expect(mendLow(structuredClone(f))).toEqual(f); const m = mendLow({ hat: 'x', won: NaN, glove: -3 } as never) as never as Record<string, unknown>; for (const [k, v] of Object.entries(f)) if (typeof v === 'number') expect(Number.isNaN(m[k] as number) || typeof m[k] !== 'number').toBe(false); });
  it('has shapes without a hole in them', () => { for (let i = 0; i <= 60; i++) { expect(Number.isFinite(bend((58 * i) / 60))).toBe(true); expect(waist(i / 60)).toBeGreaterThan(3); } for (let x = -76; x <= 76; x++) expect(frontAt(x, 1) - frontAt(x, -1)).toBeGreaterThan(8); });
  it('puts its crossings where the streets meet, right way up', () => {
    const d = generateSystem(capitalStars()[DOMINION]!.star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, q = cross(L, M.face, ...corner(M, 'lowlights')); expect(q.length).toBe(64);
    for (const s of q) { expect(Math.hypot(...s.dir)).toBeCloseTo(1, 6); expect(Number.isFinite(s.turn)).toBe(true); } expect(new Set(q.map((s) => s.dir.map((v) => v.toFixed(7)).join())).size).toBe(64);
  });
  it('speaks plainly: no long dashes, no straight apostrophes', () => { const all: string[] = [], walk = (o: unknown): void => { if (typeof o === 'string') all.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); }; walk(words); walk(WARDS.lowlights); expect(all.length).toBeGreaterThan(60); for (const s of all) expect(s).not.toMatch(/—|\w'\w/); });
  it('can be helped and hindered', () => { const q = WARDS.lowlights.deeds!; expect(q.filter((x) => x.side === 'rising').length).toBeGreaterThanOrEqual(2); expect(q.some((x) => x.side === 'regime')).toBe(true); });
});
describe('a disguise', () => {
  it('works on those it is good enough for, and wears out', () => {
    const bags: Record<string, object> = {}, said: string[] = [], c = { bag: <T extends object>(n: string, f: () => T) => (bags[n] ??= f()) as T, keep: () => {}, say: (t: string) => void said.push(t) } as never;
    expect(disguiseOf(c)).toBeNull(); expect(fools(c)).toBe(false); putOn(c, { id: 'x', name: 'a clerk', rank: 2, left: 2 }); expect(fools(c, 3)).toBe(false); expect(fools(c, 1, true)).toBe(true); expect(fools(c, 2)).toBe(true); expect(fools(c, 1)).toBe(true); expect(said.length).toBe(1); expect(fools(c, 1)).toBe(false);
  });
});
