import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { DOMINION, FACTIONS, capitalStars, claims, holdAt } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { freshWar, gain, heldAt, mendWar, wage } from '../src/universe/war';

afterEach(() => wage(null));
describe('the Dominion', () => {
  it('has a capital, a city world, and space of its own that nobody had', () => {
    const c = capitalStars()[DOMINION]!, sys = generateSystem(c.star); expect(c.faction.id).toBe(DOMINION); expect(sys.civ.capital).toBe(true); expect(sys.planets.some((p) => p.type === 'city')).toBe(true);
    expect(holdAt(FACTIONS[DOMINION]!.seat).faction?.id).toBe(DOMINION); expect(holdAt(FACTIONS[DOMINION]!.seat).strength).toBeGreaterThan(0.9);
  });
  it('is somewhere, and not everywhere', () => {
    const r = new Rng(3), n = new Array<number>(6).fill(0); for (let i = 0; i < 4000; i++) { const q = 9000 + 45_000 * Math.sqrt(r.next()), a = r.next() * 6.28, f = holdAt([Math.cos(a) * q, 0, Math.sin(a) * q]).faction; if (f) n[f.id]!++; }
    const all = n.reduce((a, b) => a + b); console.log('share of settled space', n.map((v) => (v / all).toFixed(2)).join(' ')); expect(n[DOMINION]! / all).toBeGreaterThan(0.08); expect(n[DOMINION]! / all).toBeLessThan(0.26);
  });
  it('creeps outward, until its leader has fallen', () => {
    const w = freshWar(); let t = 0; wage(w, () => t); const seat = FACTIONS[DOMINION]!.seat; let a = 0; while (true) { a += 0.1; const p = [seat[0] + Math.cos(a) * 9000, 0, seat[2] + Math.sin(a) * 9000] as [number, number, number], c = claims(p); if ((c.a === DOMINION ? c.b : c.a) !== DOMINION) { const o = c.a === DOMINION ? c.b : c.a, at = (h: number) => { t = h * 3600; return gain(DOMINION, o); }; const avg = (from: number) => { let s = 0; for (let i = 0; i < 40; i++) s += at(from + i * 0.4); return s / 40; }; const early = avg(0), late = avg(20); expect(late).toBeGreaterThan(early + 400); w.fell = 1; expect(avg(40)).toBeLessThan(-300); break; } }
  });
  it('fits into an old save', () => { const w = mendWar({ merit: [5, 0, 0, 0, 9], push: { '0-1': 40 }, known: {} }); expect(w.merit).toEqual([5, 0, 0, 0, 9, 0]); expect(w.fell).toBeUndefined(); expect(mendWar({ fell: 12 }).fell).toBe(12); wage(w); expect(heldAt([0, 0, 40_000])).toBeTruthy(); });
});
