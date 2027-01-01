import { describe, expect, it } from 'vitest';
import { Hull } from '../src/game/steads/marvel/hull';
import { fall } from '../src/game/steads/marvel/way';
import { MARVEL, MARVELS, freshBook, marvelAt, marvelsOf, mendBook, sorts } from '../src/universe/marvels';
import type { PlanetType } from '../src/universe/types';

const TYPES: PlanetType[] = ['terran', 'ocean', 'exotic', 'desert', 'ice', 'toxic', 'molten', 'barren'];
describe('which great sights a world has', () => {
  it('is always the same for the same world, and never the same sight twice but for a hole, which has two ends', () => {
    for (const type of TYPES) for (let seed = 1; seed < 120; seed++) { const d = { seed, type, radius: 300e3 }, l = marvelsOf(d); expect(marvelsOf(d)).toEqual(l); const holes = l.filter((k) => k === 'hole').length; expect([0, 2]).toContain(holes); if (holes) expect(l.slice(0, 2)).toEqual(['hole', 'hole']); const rest = l.filter((k) => k !== 'hole'); expect(new Set(rest).size).toBe(rest.length); expect(marvelAt(d, l.length)).toBe(l[0]); }
  });
  it('has every one of them somewhere among the first two of a world, and several on worlds with no air', () => {
    const seen = new Set<string>(), airless = new Set<string>(); for (const type of TYPES) for (let seed = 1; seed < 300; seed++) for (const k of marvelsOf({ seed, type, radius: 300e3 }).slice(0, 2)) { seen.add(k); if (type === 'barren') airless.add(k); } expect([...seen].sort()).toEqual([...MARVELS].sort()); expect(airless.size).toBeGreaterThan(3);
  });
  it('says something about each', () => { for (const k of MARVELS) { const m = MARVEL[k]; expect(m.one && m.do && m.then && m.of.length).toBeTruthy(); expect(m.do + m.one + m.then).not.toMatch(/['—]/); } });
});
describe('the book of them', () => {
  it('is mended if it is nonsense', () => { expect(mendBook({ k: [], cards: NaN, paid: 'x' } as never)).toEqual(freshBook()); expect(mendBook({ k: { tree: 3, moose: 7, arch: 1.5 }, cards: 2, paid: 1 })).toEqual({ k: { tree: 3 }, cards: 2, paid: 1 }); });
  it('counts sorts by what was done', () => { const b = mendBook({ k: { tree: 7, arch: 1, hole: 3 }, cards: 0, paid: 0 }); expect([sorts(b, 1), sorts(b, 2), sorts(b, 4)]).toEqual([3, 2, 1]); });
});
describe('the hull', () => {
  // A block 20 across and 10 high, hanging 4 over the ground, every side facing out.
  const a = -10, b = 10, l = 4, h = 14, P = [a, l, a, b, l, a, b, l, b, a, l, b, a, h, a, b, h, a, b, h, b, a, h, b], I = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 5, 1, 0, 4, 5, 1, 6, 2, 1, 5, 6, 2, 7, 3, 2, 6, 7, 3, 4, 0, 3, 7, 4], H = new Hull(30); for (const _ of H.add(P, I, 0, I.length)) void _;
  it('has a top to stand on and an underside to bump into', () => { expect(H.count).toBe(12); expect(H.floor(1, 14.2, 2)).toBeCloseTo(14); expect(H.floor(1, 2, 2)).toBe(-Infinity); expect(H.floor(25, 15, 2)).toBe(-Infinity); expect(H.ceiling(1, 1, 2)).toBeCloseTo(4); expect(H.ceiling(1, 20, 2)).toBe(Infinity); });
  it('pushes shoulders out of a wall, and leaves alone whoever is over or under it', () => { const t = H.shove(10.2, 8, 0, 0.4); expect(t).not.toBeNull(); expect(t![0]).toBeGreaterThan(10.39); expect(H.shove(0, 14, 0, 0.4)).toBeNull(); expect(H.shove(0, 1, 0, 0.4)).toBeNull(); expect(H.shove(12, 8, 0, 0.4)).toBeNull(); });
});
describe('falling through a world', () => { it('goes slowly in the middle, and never stops or is no number', () => { let least = 1e9, at = 0; for (let t = -1; t <= 17; t += 0.1) { const q = fall(t, 15); expect(Number.isFinite(q.v) && q.v > 0 && q.f >= 0 && q.f <= 1).toBe(true); if (t > 4 && t < 11 && q.v < least) { least = q.v; at = t; } } expect(Math.abs(at - 7.5)).toBeLessThan(0.6); expect(least).toBeLessThan(12); }); });
