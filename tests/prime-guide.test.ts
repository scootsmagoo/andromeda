import { describe, expect, it } from 'vitest';
import { findPrime } from '../src/universe/capital/guide/find';
import { HOSTS } from '../src/universe/capital/guide/hosts';
import { cornerOf } from '../src/universe/capital/guide/corners';
import { AVENUE, type CityLayout } from '../src/universe/citylayout';
import { DEEDS, WARDS, WARD_IDS, wardAt } from '../src/universe/capital';
import { PRIZES, clock, freshSeen, holdOf, inHours, mendSeen, plots } from '../src/game/capital/guide/model';
import { primeOf } from '../src/game/capital/guide/relief';
import { onAt, type Showing } from '../src/game/capital/next';

const first = (w: string, n = 3) => findPrime(w).slice(0, n).map((q) => q.id);
describe('Finding things on Venar Prime', () => {
  it('knows what people call things', () => {
    for (const [w, id] of [['casino', 'grandcasino'], ['strip club', 'velvet'], ['shops', 'galleria'], ['red light', 'ward:lowlights'], ['cars', 'showroom'], ['death star', 'moon:0'], ['palace', 'throne'], ['hitler guy', 'throne'], ['bank', 'vault'], ['race', 'circuit'], ['prison', 'prison'], ['hotel', 'hotel'], ['food', 'commons'], ['capital', 'world'], ['zoo', 'ward:pleasure'], ['onlyfans', 'fanshq'], ['rebels', 'teahouse']] as const) expect(first(w, 4), w).toContain(id);
  });
  it('forgives a slip, and knows every place by its own name', () => { expect(first('cassino')).toContain('grandcasino'); expect(first('palase')).toContain('throne'); for (const w of WARD_IDS) for (const p of WARDS[w].plots) expect(first(p.name, 2), p.name).toContain(p.id); });
  it('says nothing about what it has never heard of', () => { expect(findPrime('xylophonic gravel')).toEqual([]); expect(findPrime('')).toEqual([]); });
});
describe('What one has seen', () => {
  it('is mended', () => { const x = { been: ['a', 'a', 3, 'x'.repeat(40)], won: -4, told: 'yes' } as never; const s = mendSeen(x); expect(s).toEqual({ been: ['a'], won: 0, told: 0, met: [] }); expect(mendSeen(freshSeen())).toEqual(freshSeen()); });
  it('pays at four points, each further than the last', () => { expect(PRIZES).toHaveLength(4); PRIZES.forEach((p, i) => expect(p.at).toBeGreaterThan(PRIZES[i - 1]?.at ?? 0)); });
  it('can be told by the clock', () => { expect(clock(23.999)).toBe('23:59'); expect(clock(-1)).toBe('23:00'); const s: Showing = { name: '', what: '', plot: 'x', from: 20, till: 4, every: 2, last: 0.5 }; expect(onAt(s, 20.2)).toBe(0); expect(onAt(s, 21)).toBeCloseTo(1); expect(onAt(s, 12)).toBeCloseTo(8); expect(inHours('velvet', 2)).toBe(true); expect(inHours('velvet', 12)).toBe(false); expect(inHours('throne', 3)).toBe(null); expect([holdOf(90), holdOf(40), holdOf(10)]).toEqual(['his', 'slack', 'free']); });
});
describe('People and posts', () => {
  it('has somebody at every port, with two sentences', () => { for (const w of WARD_IDS) { const h = HOSTS[w]; for (const l of [h.says, h.free]) { expect(l.match(/[.!?](\s|$)/g)?.length, l).toBe(2); expect(l.length).toBeLessThan(190); expect(l).not.toMatch(/[—–]|'/); } } });
  it('points across the street at the right ward', () => {
    const { L, M } = primeOf(), at = (x: number, y: number) => cornerOf(L as CityLayout, { face: M.face, cx: M.x0 + x, cy: M.y0 + y, lot: [-80, 80, -80, 80] });
    expect(at(3, 3)).toBe(null); const c = at(AVENUE - 1, 3)!; expect(c.fingers[0]).toMatchObject({ big: true, to: [1, 0], text: WARDS[wardAt(L, M.face, M.x0 + AVENUE, M.y0 + 3)!].name }); expect(c.x).toBeGreaterThan(80); const d = at(3, AVENUE)!; expect(d.fingers[0]).toMatchObject({ to: [0, 1], text: WARDS[wardAt(L, M.face, M.x0 + 3, M.y0 + AVENUE - 1)!].name }); expect(at(-1, 3)).toBe(null);
    for (let x = 0; x < 32; x++) for (let y = 0; y < 32; y++) for (const f of at(x, y)?.fingers ?? []) expect(Math.abs(f.to[0]) + Math.abs(f.to[1]), `${x} ${y} ${f.text}`).toBe(1);
  });
});
describe('The words of the wards', () => {
  it('are plain sentences of a length that fits the page', () => { for (const p of plots()) for (const [k, t, n] of [['what', p.def.what, 170], ['todo', p.def.todo, 190]] as const) { expect(t, `${p.def.id} ${k}`).toMatch(/[.!?]$/); expect(t.length, `${p.def.id} ${k}`).toBeLessThan(n); expect(t, p.def.id).not.toMatch(/[—–]/); } for (const d of DEEDS) { expect(d.todo.length, d.key).toBeLessThan(230); } });
});
