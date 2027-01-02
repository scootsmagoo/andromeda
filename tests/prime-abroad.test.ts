import { describe, expect, it } from 'vitest';
import { ASKED, ASKED_ELSE, CARD, GAME, bitOf, ducks, freshCard, mendCard, portPlan, purse, shuffled, shuffles, sortAt, sortsOf, winner } from '../src/universe/capital/abroad';
import { FLAVOURS } from '../src/universe/capital/skyline/shape';
import { capitalStars } from '../src/universe/civ';
import { CityLayout } from '../src/universe/citylayout';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const layout = (i: number) => { const d = generateSystem(capitalStars()[i]!.star).planets.find((p) => p.type === 'city')!; return new CityLayout(new Terrain(d), 'iron'); };
describe('ports outside the Metropole', () => {
  const L = layout(5);
  it('are the same every time, and not the same all over', () => {
    const games = new Set<string>(), sorts = new Set<string>(); for (let i = 0; i < 400; i++) { const a = portPlan(L, i % 6, (i * 97) % L.N, (i * 61) % L.N); expect(portPlan(L, i % 6, (i * 97) % L.N, (i * 61) % L.N)).toEqual(a); games.add(a.game); sorts.add(a.sort); }
    expect(games.size).toBe(Object.keys(GAME).length); expect(sorts.size).toBe(FLAVOURS.length);
  });
  it('have a sort of district on other city worlds too', () => { const O = layout(1), s = new Set<string>(); for (let i = 0; i < 300; i++) s.add(sortAt(O, i % 6, (i * 97) % O.N, (i * 61) % O.N)); expect(s.size).toBeGreaterThan(4); });
  it('keep a card that is mended if it is broken', () => {
    const c = mendCard({ sorts: 'x', got: 99, won: { cups: -3, bell: 2, no: 4 }, at: [[1, 'cups'], [NaN, 'cups'], 'x', [2, 'nothing']] } as never); expect(c).toEqual({ sorts: 0, got: CARD.length, won: { bell: 2 }, at: [[1, 'cups']] }); expect(mendCard({} as never)).toEqual(freshCard());
    let all = 0; for (const f of FLAVOURS) all |= bitOf(f); expect(sortsOf({ sorts: all })).toBe(8); expect(CARD.at(-1)!.at).toBe(8);
  });
  it('pay less the more one has had', () => { expect(purse(90, 0)).toBe(90); expect(purse(90, 5)).toBeLessThan(90); expect(purse(90, 500)).toBeGreaterThan(25); });
});
describe('the games', () => {
  it('the ball is where the cups have taken it', () => { for (let s = 0; s < 40; s++) { const l = shuffles(s, 2), cups = ['a', 'b', 'c']; for (const [a, b] of l) { expect(a).not.toBe(b); [cups[a], cups[b]] = [cups[b]!, cups[a]!]; } expect(cups[shuffled(1, l)]).toBe('b'); } });
  it('ducks pay about what they cost', () => { for (let s = 0; s < 30; s++) { const l = ducks(s), t = l.reduce((n, q) => n + q.k, 0); expect(new Set(l.map((q) => q.name)).size).toBe(4); for (const q of l) { const back = (q.k / t) * q.pays; expect(back).toBeGreaterThan(0.75); expect(back).toBeLessThan(1); } } expect(winner([{ k: 1 }, { k: 1 }], 0.9)).toBe(1); expect(winner([{ k: 1 }, { k: 1 }], 1)).toBe(1); });
  it('every question has three different answers', () => { for (const q of [...ASKED, ...ASKED_ELSE]) expect(new Set(q).size).toBe(4); });
});
