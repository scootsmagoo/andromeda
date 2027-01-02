import { describe, expect, it } from 'vitest';
import { corner, metropole } from '../src/universe/capital';
import { railAt, roll, track } from '../src/universe/capital/pleasure/coaster';
import { crept, freshGarden, mendGarden } from '../src/universe/capital/pleasure/book';
import { FORMS } from '../src/universe/capital/pleasure/forms';
import ward from '../src/universe/capital/wards/pleasure';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { netsNear, MAKES, floorOf } from '../src/universe/transit';
const star = capitalStars()[DOMINION]!.star, d = generateSystem(star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, [X, Y] = corner(M, 'pleasure'), fair = M.plots.find((p) => p.def.id === 'fair')!;
describe('the coaster', () => {
  const K = track();
  it('is one piece, and goes round', () => { expect(K.n).toBeGreaterThan(900); for (let i = 0; i < K.n; i++) { const j = (i + 1) % K.n, l = Math.hypot(K.p[j * 3]! - K.p[i * 3]!, K.p[j * 3 + 1]! - K.p[i * 3 + 1]!, K.p[j * 3 + 2]! - K.p[i * 3 + 2]!); expect(l, `at ${i} of ${K.n}`).toBeLessThan(1.35); expect(K.u[i * 3]! * K.t[i * 3]! + K.u[i * 3 + 1]! * K.t[i * 3 + 1]! + K.u[i * 3 + 2]! * K.t[i * 3 + 2]!).toBeCloseTo(0, 5); } });
  it('gets home, fast, without being thrown out', () => { let s = 4, v = 0, t = 0, most = 0, least = 99; const at: string[] = []; while (s < K.n - 2 && t < 200) { v = roll(s, v, 1 / 60); s += v / 60; t += 1 / 60; most = Math.max(most, v); if (s > K.top + 40 && s < K.brake) least = Math.min(least, v); if (Math.round(t * 60) % 120 === 0) at.push(`${s | 0}:${v.toFixed(0)}/${K.p[(s | 0) * 3 + 1]!.toFixed(0)}`); } console.info(t.toFixed(1), most.toFixed(1), least.toFixed(1), K.n, K.top, K.loop, at.join(' ')); expect(t).toBeLessThan(110); expect(most).toBeGreaterThan(25); expect(least).toBeGreaterThan(8); });
  it('keeps clear of itself', () => { let least = 99, where = ''; for (let i = 0; i < K.n; i++) for (let j = i + 24; j < K.n - Math.max(0, 24 - i); j++) { if (i >= K.loop[0] - 4 && j <= K.loop[1] + 4) continue; const l = Math.hypot(K.p[j * 3]! - K.p[i * 3]!, K.p[j * 3 + 1]! - K.p[i * 3 + 1]!, K.p[j * 3 + 2]! - K.p[i * 3 + 2]!); if (l < least) { least = l; where = `${i} ${j} ${[0, 1, 2].map((q) => K.p[i * 3 + q]!.toFixed(0))}`; } } expect(least, where).toBeGreaterThan(4.4); });
  it('goes between the houses and not through them', () => {
    const p = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } }; let near = 99; const bad = new Set<string>();
    for (let s = 0; s < K.n; s += 1) { railAt(s, p); const bx = Math.round(p.x / 190), bz = Math.round(-p.z / 190); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const cx = fair.cx + bx + i, cy = fair.cy + bz + j, b = L.block(M.face, cx, cy); if (!b || b.plot) continue; const x = p.x - (bx + i) * 190, z = -p.z - (bz + j) * 190; for (const v of b.vols) { if (v.b > p.y + 3 || v.t < p.y - 2.5) continue; const q = Math.hypot(Math.max(0, Math.abs(x - v.x) - v.hx), Math.max(0, Math.abs(z - v.z) - v.hz)); near = Math.min(near, q); if (q < 2.2) bad.add(`${cx - X},${cy - Y} at ${s} y${p.y | 0} ${q.toFixed(1)}`); } } }
    const rails = netsNear(L, M.face, fair.cx, fair.cy, 2).flatMap((n) => n.lines.map((l) => `${l.name} ${l.mode} ${floorOf(L, l.mode)} ${JSON.stringify((l as unknown as { way?: unknown }).way)?.slice(0, 200)}`)); console.info(near, [...bad], rails.slice(0, 6), MAKES.rail.floor); expect([...bad]).toEqual([]);
  });
});

describe('what the gardens remember', () => {
  it('mends a broken book and keeps a good one', () => {
    const bad = { along: 7, n: { a: 'x', b: 2.4 }, seen: 'no', name: null, song: 9, rung: -3, osric: NaN, bed: 3, grew: 'soon', clock: 1, smiles: 99, calf: 2, boy: 5 } as never, g = mendGarden(bad);
    expect(g).toMatchObject({ along: '', n: { b: 2 }, seen: [], name: '', song: 2, rung: 0, osric: 0, bed: 3, grew: 0, clock: false, smiles: 7, calf: 2, boy: 1 }); expect(mendGarden(freshGarden())).toEqual(freshGarden());
  });
  it('lets the crooked garden creep out and never back', () => { let was = -1; for (let t = 0; t < 400; t += 5) { const r = crept(t); expect(r).toBeGreaterThanOrEqual(was); was = r; } expect(crept(-1)).toBe(0); expect(crept(1e9)).toBe(1100); });
  it('has six plots, each with a form, and deeds on both sides', () => { expect(Object.keys(FORMS).sort()).toEqual(ward.plots.map((p) => p.id).sort()); const s = ward.deeds!.map((d) => d.side); expect(s.filter((q) => q === 'rising').length).toBeGreaterThanOrEqual(2); expect(s).toContain('regime'); for (const d of ward.deeds!) expect(ward.plots.some((p) => p.id === d.plot)).toBe(true); });
});
