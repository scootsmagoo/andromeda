import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { cultureOf } from '../src/universe/culture';
import { GAMES, type Game } from '../src/universe/village-games';
import { WAYS, layOut, wayOf } from '../src/universe/village-plan';

const hill = (x: number, z: number) => x * 0.03 - z * 0.02 + Math.sin(x * 0.05) * 0.8;
describe('village plans', () => {
  it('gives ten different villages to a world before it repeats itself', () => { for (let w = 1; w < 20; w++) expect(new Set(WAYS.map((_, i) => wayOf(w * 977, i, 'terran', null, i))).size).toBe(WAYS.length); });
  for (const way of WAYS) for (const seed of [3, 77, 4021]) it(`${way} ${seed}`, () => {
    const L = layOut(way, seed, hill);
    expect(L.houses.length).toBeGreaterThan(11); for (const u of ['inn', 'home', 'work']) expect(L.houses.filter((h) => h.use === u).length, u).toBe(1);
    for (const s of ['stall', 'forge', 'oven', 'well', 'bench', 'table', 'band']) expect(L.spots[s]?.length, s).toBeTruthy();
    expect(L.hides.length).toBeGreaterThan(3); expect(L.pen.x || L.pen.z).toBeTruthy(); expect(L.fields.length).toBeGreaterThan(1);
    // Everybody can walk from their door to everybody else's.
    const seen = new Set([0]); for (const i of seen) for (const j of L.to[i]!) seen.add(j);
    for (const h of L.houses) { const i = L.nodes.findIndex((n) => Math.hypot(n.x - h.front.x, n.z - h.front.z) < 0.01); expect(seen.has(i), `house ${h.n} ${h.use}`).toBe(true); }
    // No two houses in one another.
    for (const a of L.houses) for (const b of L.houses) if (a.n < b.n && way !== 'ring') expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.n} ${b.n}`).toBeGreaterThan(Math.min(a.w, a.d) + Math.min(b.w, b.d) - 0.3);
  });
});

describe('games across a table', () => {
  it.each(Object.keys(GAMES))('%s ends, and can be won and lost', (name) => {
    const G = GAMES[name] as unknown as Game<object>, seen = new Set<number>();
    for (let k = 0; k < 300; k++) { const r = new Rng(k + 1), s = G.fresh(r); let n = 0; while (G.over(s) === null) { const m = G.moves(s); expect(m.length).toBeGreaterThan(0); expect(m.length).toBeLessThan(10); expect(G.play(s, r.pick(m).id, r).length).toBeLessThan(120); expect(++n).toBeLessThan(200); } seen.add(G.over(s)!); }
    expect(seen.has(1) && seen.has(-1)).toBe(true);
  });
  it('has one for every game anybody plays', () => { for (let s = 0; s < 60; s++) expect(GAMES[cultureOf({ seed: s, type: 'terran', name: 'x' } as never).game.name]).toBeTruthy(); });
});
