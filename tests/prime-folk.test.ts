import { describe, expect, it } from 'vitest';
import { clothOf, lightOf } from '../src/render/capital/folk';
import { WARDS, WARD_IDS, metropole } from '../src/universe/capital';
import { CAPS, MOOT, mootTrees, kitchens } from '../src/universe/capital/folk/forms';
import { FEASTS, LAMPS, POTS, WORDS, feastOn, feasting, settled, type Pot } from '../src/universe/capital/folk/feasts';
import { COOKS, TRAIL, ateAll } from '../src/universe/capital/folk/food';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { ITEM } from '../src/universe/items';
import { PEOPLE_IDS } from '../src/universe/peoples';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { freshFolk, mendFolk, worth } from '../src/game/capital/folk/save';

const MINE = ['folk1', 'folk2', 'folk3'] as const;
describe('the peoples’ wards', () => {
  it('are eleven plots, with two deeds against him and one for him in each', () => { let n = 0; for (const w of MINE) { const W = WARDS[w], D = W.deeds!; n += W.plots.length; expect(W.plots.length).toBeLessThanOrEqual(6); expect(D.filter((d) => d.side === 'rising').length).toBeGreaterThanOrEqual(2); expect(D.filter((d) => d.side === 'regime').length).toBe(1); for (const d of D) { expect(d.sway * (d.side === 'rising' ? -1 : 1)).toBeGreaterThan(0); expect(W.plots.some((p) => p.id === d.plot)).toBe(true); } } expect(n).toBe(11); expect(WARD_IDS.filter((w) => w.startsWith('folk')).length).toBe(3); });
  it('have a home for each of the eight', () => { expect(new Set(MINE.flatMap((w) => WARDS[w].folk!.map((f) => f.people)))).toEqual(new Set(PEOPLE_IDS)); });
  it('keep every plot inside its own block, with nothing that is not a number', () => {
    const star = capitalStars()[DOMINION]!.star, d = generateSystem(star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!;
    for (const p of M.plots.filter((q) => q.ward.startsWith('folk'))) { const b = L.block(M.face, p.cx, p.cy)!; expect(b.vols.length).toBeGreaterThan(20); for (const v of b.vols) { const q = v as unknown as Record<string, unknown>; for (const k in q) if (typeof q[k] === 'number') expect(Number.isFinite(q[k])).toBe(true); expect(Math.hypot(v.x, v.z)).toBeLessThan(130); } }
  });
});
describe('what goes on in them', () => {
  it('has a feast every evening, and all of them in turn', () => { const s = new Set<string>(); for (let i = -4; i < 20; i++) s.add(feastOn(i).id); expect(s.size).toBe(FEASTS.length); expect(new Set(FEASTS.map((f) => f.who)).size).toBe(8); expect([12, 17.5, 23, 3].map(feasting)).toEqual([false, true, true, true]); });
  it('has one order of pots that all three cooks will live with', () => { const all: Pot[][] = []; for (const a of POTS) for (const b of POTS) for (const c of POTS) if (new Set([a, b, c]).size === 3) all.push([a, b, c]); expect(all.filter(settled)).toEqual([['fish', 'sugar', 'bread']]); });
  it('sends words that can be told apart', () => { expect(new Set(WORDS.map((w) => w.row.join(''))).size).toBe(WORDS.length); for (const w of WORDS) for (const c of w.row) expect(LAMPS[c]).toBeTruthy(); });
  it('has eight cooks, each with an opinion of somebody', () => { expect(TRAIL.length).toBe(8); for (const w of TRAIL) { const C = COOKS[w]; expect(C.dishes.length).toBe(3); expect(Object.keys(C.of).length).toBeGreaterThan(0); for (const o of Object.keys(C.of)) expect(o).not.toBe(w); for (const q of C.dishes) expect(q.steps.length).toBe(3); } expect(ateAll([...TRAIL])).toBe(true); expect(ateAll(TRAIL.slice(1))).toBe(false); });
  it('has somewhere to stand under the caps, and a way round the trees', () => { expect(CAPS.filter(([, , q, h]) => h < 24 && q > 5).length).toBeGreaterThan(5); expect(mootTrees.filter((t) => t.old).length).toBe(1); for (const t of mootTrees) expect(Math.hypot(t.x, t.z) - t.r * 1.35).toBeGreaterThan(MOOT.seat + 4.5); expect(new Set(kitchens.map((k) => k.who)).size).toBe(3); });
  it('has colours however they are counted', () => { for (const w of PEOPLE_IDS) for (const i of [-3, -1, 0, 7, 4.6]) { expect(clothOf(w, i).length).toBe(3); expect(lightOf(w, i).length).toBe(3); } });
});
describe('what is kept', () => {
  it('mends whatever is not as it should be', () => { const bad = { ate: ['veshi', 'nobody', 4, 'veshi'], names: 'x', n: { trail: 'y', gran: 2 } } as never; const m = mendFolk(bad); expect(m.ate).toEqual(['veshi']); expect(Array.isArray(m.names)).toBe(true); expect(m.n.gran).toBe(2); expect(Number.isFinite(m.n.trail ?? 0)).toBe(true); expect(mendFolk({} as never).names).toEqual([]); expect(freshFolk().ate).toEqual([]); });
  it('is worth less the second time', () => { expect(worth(1)).toBe(1); expect(worth(2)).toBeLessThan(0.5); expect(worth(9)).toBeLessThan(worth(2)); });
  it('sells things that exist', async () => { const src = import.meta.glob<string>('../src/game/capital/folk[123]/*.ts', { query: '?raw', import: 'default', eager: true }); let n = 0; for (const s of Object.values(src)) for (const m of s.matchAll(/item: \['([a-z]+)'|pack\.add\('([a-z]+)'/g)) { n++; expect(ITEM[m[1] ?? m[2]!], m[0]).toBeTruthy(); } expect(n).toBeGreaterThan(20); });
});
