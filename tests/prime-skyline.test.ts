import { describe, expect, it } from 'vitest';
import { corner, flavourOf, knotOf, metropole, partOf, shapeAt } from '../src/universe/capital';
import { CUTS, FLAVOURS, WEAVE, flavourAt, weaveAt } from '../src/universe/capital/skyline/shape';
import { CityLayout, RIDGE } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const star = capitalStars()[DOMINION]!.star, d = generateSystem(star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, mean = (a: number[]) => a.reduce((q, v) => q + v, 0) / a.length;
const heights = (w: Parameters<typeof corner>[1]) => { const [x, y] = corner(M, w), out: number[] = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const b = L.block(M.face, x + i, y + j)!; if ((b.kind === 'built' || b.kind === 'mega') && !b.plot?.def.form) out.push(Math.max(0, ...b.vols.filter((v) => v.hx > 4 && v.hz > 4).map((v) => v.t))); } return out; };
describe('the skyline of Venar Prime', () => {
  it('has wards one can tell apart by their height', () => { const h = (w: Parameters<typeof corner>[1]) => mean(heights(w)); expect(h('exchange')).toBeGreaterThan(h('heights')); expect(h('exchange')).toBeGreaterThan(300); expect(h('stacks')).toBeGreaterThan(150); for (const w of ['garrison', 'oldtown', 'pleasure', 'folk3'] as const) expect(h(w)).toBeLessThan(75); });
  it('lets nothing near the palace stand higher than it', () => { for (const w of ['exchange', 'voice', 'heights', 'strip', 'stacks', 'palace'] as const) expect(Math.max(...heights(w))).toBeLessThan(w === 'palace' ? 420 : 1800); });
  it('keeps every sort of block on its lot, and not too dear', () => {
    const seen = new Set<string>(); let n = 0, vols = 0;
    for (let X = 3; X < L.N / 32 - 3 && seen.size < 8; X += 5) for (let Y = 2; Y < L.N / 32 - 3; Y += 7) { const f = flavourOf(L, 2, X * 32, Y * 32)!; if (seen.has(f)) continue; seen.add(f);
      for (let i = 0; i < 32; i += 3) for (let j = 0; j < 32; j += 3) { const b = L.block(2, X * 32 + i, Y * 32 + j)!; if (b.kind !== 'built' && b.kind !== 'mega') continue; n++; vols += b.vols.length; if (b.zone) continue; for (const v of b.vols) { expect(v.t).toBeGreaterThan(v.b); expect(Number.isFinite(v.t + v.b + v.x + v.z + v.hx + v.hz + v.taper)).toBe(true); const k = (Math.max(1, v.taper) * (v.n === 4 || v.n === RIDGE ? 1 : 1.03)); expect(v.x - v.hx * k).toBeGreaterThan(b.lot[0] - 2.5); expect(v.x + v.hx * k).toBeLessThan(b.lot[1] + 2.5); expect(v.z - v.hz * k).toBeGreaterThan(b.lot[2] - 2.5); expect(v.z + v.hz * k).toBeLessThan(b.lot[3] + 2.5); } } }
    expect(seen.size).toBe(8); expect(vols / n).toBeLessThan(75);
  }, 60_000);
  it('gives each flavour its share, and looks of its own', () => { const n = Object.fromEntries(FLAVOURS.map((f) => [f, 0])); for (let i = 0; i < 4000; i++) n[flavourAt(i % 6, (i % 130) * 32, ((i * 7) % 129) * 32, L.N)]!++; FLAVOURS.forEach((f, i) => expect(Math.abs(n[f]! / 4000 - ((CUTS[i] ?? 1) - (CUTS[i - 1] ?? 0)))).toBeLessThan(0.05)); });
  it('knows where it is', () => { const k = knotOf(L), t = M.plots.find((p) => p.def.at === 'mark')!; expect([k.face, k.cx, k.cy]).toEqual([M.face, t.cx, t.cy]); expect(partOf(L, M.face, t.cx, t.cy)).toBe('palace'); expect(shapeAt(L, M.face, t.cx, t.cy)!.even).toBe(1); for (let i = 0; i < 300; i++) expect(WEAVE.iron[weaveAt(i % 6, i * 13, i * 7)]).toBeDefined(); });
});
