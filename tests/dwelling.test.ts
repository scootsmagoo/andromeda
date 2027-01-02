import { describe, expect, it } from 'vitest';
import { GATHERED } from '../src/universe/plants';
import { cultureOf } from '../src/universe/culture';
import { BEDS, HEARTH, PIECES, ROOM, START, cropsOf, freshBag, gather, grown, mendBag, plotBy, priceFor, recipesOf, roleOf, settle, type HomeBag, type Piece } from '../src/universe/dwelling';
import { ARCS, RITES, figuresOf, palsOf, riteDue, type StarDot } from '../src/universe/dwelling-ties';
import { ITEM } from '../src/universe/items';

const C = cultureOf({ seed: 77, type: 'terran', name: 'X' } as never);
describe('a house of one’s own', () => {
  it('mends whatever it is given', () => {
    for (const bad of [{}, { w: 4 }, { w: { a: 3, b: { home: { s: 's1' }, pals: { x: [1] }, larder: { c0: -2, c1: 'x', c2: 3 }, post: [{}, null] }, c: { home: { f: [{ k: 'nope' }, { k: 'bed', x: 0, z: 0, r: 0 }, { k: 'bed', x: NaN, z: 0, r: 0 }], s: 's2', g: [[0, 1], 'x'] } } }, shots: [1, {}] }]) {
      const b = mendBag(JSON.parse(JSON.stringify(bad)) as HomeBag); expect(b.shots).toEqual([]);
      for (const l of Object.values(b.w)) { expect(Array.isArray(l.rites)).toBe(true); expect(Object.values(l.pals)).toEqual([]); if (l.home) expect(l.home.g).toHaveLength(BEDS); }
      if (b.w.c) { expect(b.w.c.home!.f).toHaveLength(1); expect(b.w.b!.larder).toEqual({ c2: 3 }); }
    }
    const f = freshBag(); expect(mendBag(f)).toBe(f);
  });
  it('costs less among friends and nothing among family', () => { expect(priceFor('village', 0)).toBe(2400); expect(priceFor('village', 50)).toBe(1200); expect(priceFor('moonbase', 80)).toBe(0); });
  it('stands on dry, gentle ground outside the last houses', () => {
    const g = (x: number, z: number) => (z > 0 ? -5 : 4 + Math.abs(x) * 0.02), p = plotBy(120, 5, g, 1, () => 0)!; expect(Math.hypot(p.x, p.z)).toBeGreaterThan(130); expect(p.y).toBeGreaterThan(1); expect(p.z).toBeLessThan(0);
    expect(plotBy(120, 5, () => -3, 1, () => 0)).toBeNull();
  });
  it('puts things down where they fit, backs to the wall', () => {
    for (let i = 0; i < START.length; i++) { const p = START[i]!, others = START.filter((_, j) => j !== i); const s = PIECES[p.k]; if (!('flat' in s)) for (const o of others) { if ('flat' in PIECES[o.k]) continue; const a = (q: Piece) => { const t = PIECES[q.k], c = Math.abs(Math.cos(q.r)), n = Math.abs(Math.sin(q.r)); return [t.hx * c + t.hz * n, t.hx * n + t.hz * c] as const; }, [ax, az] = a(p), [bx, bz] = a(o); expect(Math.abs(p.x - o.x) < ax + bx - 0.05 && Math.abs(p.z - o.z) < az + bz - 0.05, `${p.k} in ${o.k}`).toBe(false); } }
    const a = settle('shelf', -4.2, 0.4, { x: 0, z: 0 }, []); expect(a.why).toBeNull(); expect(a.p.x).toBeCloseTo(-ROOM.w + 0.17 + 0.19, 1); expect(a.p.r).toBeCloseTo(Math.PI / 2, 2);
    expect(settle('table', HEARTH.x, HEARTH.z, { x: 0, z: 0 }, []).why).toMatch(/kitchen/); expect(settle('bed', 1, ROOM.d + 1, { x: 0, z: 0 }, []).why).toMatch(/indoors/); expect(settle('chair', 0, ROOM.d - 0.3, { x: 0, z: 0 }, []).why).toMatch(/doorway/);
    for (let i = 0; i < 400; i++) { const k = Object.keys(PIECES)[i % 24] as keyof typeof PIECES, q = settle(k, Math.sin(i) * 7, Math.cos(i * 1.7) * 7, { x: 0, z: 0 }, []).p; expect(Math.abs(q.x)).toBeLessThan(ROOM.w); expect(q.z).toBeGreaterThan(-ROOM.d); expect(q.z).toBeLessThan(ROOM.d + ROOM.porch); }
  });
  it('grows, and then waits', () => { const c = cropsOf(4); expect(c).toHaveLength(4); expect(grown([0, 100], c, 100, 1500)).toBe(0); expect(grown([0, 100], c, 1e9, 1500)).toBe(1); });
  it('cooks out of the larder and the pack', () => {
    const crops = cropsOf(4); for (let s = 0; s < 40; s++) for (const r of recipesOf(cultureOf({ seed: s, type: 'ocean', name: '' } as never))) { const all = gather(r, { c0: 9, c1: 9, c2: 9, c3: 9 }, { fish: 3 }, crops); expect('from' in all && all.from.length).toBe(r.need.length); expect('lack' in gather(r, {}, {}, crops)).toBe(true); expect(r.list).not.toMatch(/undefined/); }
  });
});
describe('ties', () => {
  it('has a use in the kitchen for every plant that can be gathered', () => { for (const g of GATHERED) expect(roleOf(g.id), g.id).toBeTruthy(); const drink = recipesOf(cultureOf({ seed: 3, type: 'ocean', name: '' } as never)).find((r) => r.need.every((n) => n === 'fruit' || n === 'leaf')); if (drink) { const r = gather(drink, { c2: 9, c3: 9 }, { inkberry: 9, silverwort: 9 }, cropsOf(4)); expect('from' in r && r.from.every(([w]) => w === 'p')).toBe(true); } });
  it('takes the rites one at a time', () => { expect(riteDue([], 0)).toBeNull(); expect(riteDue([], 500)!.id).toBe('custom'); expect(riteDue(['custom'], 10)).toBeNull(); expect(RITES.every((r, i) => !i || r.from > RITES[i - 1]!.from)).toBe(true); });
  it('has gifts that exist, and no dashes', () => { for (const a of ARCS) { for (const s of a.scenes) { if (s.gift) expect(ITEM[s.gift], s.gift).toBeTruthy(); expect(s.say.length).toBeGreaterThan(1); } expect(JSON.stringify(a)).not.toMatch(/—|'/); } });
  it('always picks the same two people', () => { const a = palsOf(9, [1, 2, 5, 8]); expect(a).toEqual(palsOf(9, [1, 2, 5, 8])); expect(new Set(a.map((q) => q.i)).size).toBe(2); expect(a[0]!.arc).not.toBe(a[1]!.arc); });
  it('joins up the sky', () => {
    const stars: StarDot[] = Array.from({ length: 400 }, (_, i) => { const y = 1 - ((i + 0.5) / 400) * 2, a = i * 2.39996, h = Math.sqrt(1 - y * y); return { d: [Math.cos(a) * h, y, Math.sin(a) * h], m: ((i * 7919) % 101) / 101 }; }), f = figuresOf(stars, C); expect(f.length).toBeGreaterThan(4); const used = f.flatMap((q) => q.stars); expect(new Set(used).size).toBe(used.length); for (const q of f) expect(q.lines).toHaveLength(q.stars.length - 1);
  });
});
