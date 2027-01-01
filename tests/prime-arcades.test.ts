import { describe, expect, it } from 'vitest';
import { CAFE, GALLERIA, MARKET, SHUT } from '../src/game/capital/arcades/shops';
import { SHARE, behind } from '../src/game/capital/arcades/streets';
import { isOpen, stockOf } from '../src/game/capital/shop';
import { BOOKS, GOOD, GOODS, SIGN_TRADES } from '../src/universe/goods';
import { SHAPE } from '../src/render/capital/shopgoods';
import ward from '../src/universe/capital/wards/arcades';

describe('the Arcades', () => {
  const all = [...GALLERIA, CAFE, ...MARKET];
  it('has goods with names, prices and shapes of their own', () => {
    expect(new Set(GOODS.map((g) => g.id)).size).toBe(GOODS.length); expect(GOODS.length).toBeGreaterThan(90);
    for (const g of GOODS) { expect(g.price, g.id).toBeGreaterThan(0); expect(g.note.length, g.id).toBeGreaterThan(8); expect(g.shape in SHAPE, `${g.id} ${g.shape}`).toBe(true); if ('read' in g.does && g.does.read !== 'metropole') expect(BOOKS[g.does.read as string], g.id).toBeTruthy(); }
  });
  it('fills every shop, each with something the Ministry allows', () => { expect(new Set(all.map((d) => d.id)).size).toBe(all.length); for (const d of all) { const s = stockOf(d); expect(s.length, d.id).toBeGreaterThan(3); expect(s.some((g) => !g.off), d.id).toBe(true); for (const i of d.stock ?? []) if (typeof i === 'string') expect(GOOD[i], `${d.id} ${i}`).toBeTruthy(); } });
  it('puts one thing in each place of the hall', () => { const at = [...GALLERIA.map((d) => d.at!), ...SHUT.map((s) => s.at)].map((a) => a.join()); expect(new Set(at).size).toBe(at.length); expect(at).not.toContain('2,2'); });
  it('shows only goods there are in its windows', async () => { const src = (await import('node:fs')).readFileSync('src/game/capital/arcades/outside.ts', 'utf8') + (await import('node:fs')).readFileSync('src/game/capital/arcades/galleria.ts', 'utf8'); for (const m of src.matchAll(/'([a-z]_[a-z0-9]+)'/g)) expect(GOOD[m[1]!], m[1]).toBeTruthy(); });
  it('opens near enough its share of the shop fronts in a street, and something is always open', () => {
    const T = Object.keys(SIGN_TRADES), open: NonNullable<ReturnType<typeof behind>>[] = []; for (let i = 0; i < 1000; i++) { const d = behind(77, i, { name: 'X', trade: T[i % T.length]! }); if (d) open.push(d); } expect(open.length / 1000).toBeGreaterThan(SHARE - 0.06); expect(open.length / 1000).toBeLessThan(SHARE + 0.06); expect(behind(77, 5, { name: 'X', trade: T[0]! })).toEqual(behind(77, 5, { name: 'X', trade: T[0]! }));
    for (let h = 0; h < 24; h++) expect(open.filter((d) => isOpen(d.open, h)).length).toBeGreaterThan(open.length * 0.3);
  });
  it('has two deeds against him and one for him', () => { const d = ward.deeds!; expect(d.filter((q) => q.side === 'rising' && q.sway <= -8 && q.sway >= -25)).toHaveLength(2); expect(d.filter((q) => q.side === 'regime' && q.sway >= 5 && q.sway <= 15)).toHaveLength(1); for (const q of d) expect(ward.plots.some((p) => p.id === q.plot)).toBe(true); });
});
