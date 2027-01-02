import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { WARDS, metropole, wardAt } from '../src/universe/capital';
import * as THREE from 'three';
import { Seat } from '../src/render/seat';
import { carY, lineOver } from '../src/universe/capital/heights/line';
import { DECK, FLATS, addressOf, flatSpot, plotSpot } from '../src/universe/capital/heights/addresses';
import { CLUES, DUEL, METRE, STAFF, TOUCHES, clues, freshBook, house, marks, mendBook, pays, sum, willing } from '../src/universe/capital/heights/book';
import { SPANS, STALKS, TRAYS, UP, tray } from '../src/universe/capital/heights/forms';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const d = generateSystem(capitalStars()[DOMINION]!.star).planets.find((p) => p.prime)!, T = new Terrain(d), L = new CityLayout(T, 'iron'), M = metropole(L)!;
describe('the Heights', () => {
  it('stand where they say', () => { const W = WARDS.heights; expect(W.plots.map((p) => p.id)).toEqual(['hotel', 'terraces', 'stalks', 'organ']); for (const p of W.plots) { const q = M.plots.find((x) => x.def.id === p.id)!, b = L.fetch(M.face, q.cx, q.cy)!; expect(b.vols.length).toBeGreaterThan(20); for (const v of b.vols) for (const n of [v.x, v.z, v.hx, v.hz, v.b, v.t]) expect(Number.isFinite(n)).toBe(true); } });
  it('has the tops of its towers level with its floors', () => { const q = M.plots.find((x) => x.def.id === 'hotel')!, b = L.fetch(M.face, q.cx, q.cy)!, top = (x: number, z: number) => Math.max(...b.vols.filter((v) => Math.abs(v.x - x) < v.hx && Math.abs(v.z + z) < v.hz).map((v) => v.t)); expect(top(UP.A.x, UP.A.z)).toBe(UP.Y); expect(top(UP.B.x - 8, UP.B.z)).toBe(UP.Y); for (const t of TRAYS.filter((t) => t.id)) expect(t.r).toBeGreaterThan(13); });
  it('keeps trays and bridges out of each other', () => { const g = tray('garden'), w = tray('pool'); expect(Math.hypot(w.x - g.x, w.z - g.z)).toBeLessThan(g.r + 6); for (const [a, b] of SPANS) { const p = STALKS[a], q = STALKS[b], l = Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r; expect(l).toBeGreaterThan(5); expect(Math.abs(p.y - q.y) / l).toBeLessThan(0.5); } });
  it('has four homes on real roofs, the same each time', () => {
    for (const f of FLATS) { const a = addressOf(T, f.id, L)!; expect(a, f.id).toBeTruthy(); const c = L.toCell(a.dir.x, a.dir.y, a.dir.z); expect(wardAt(L, c.face, c.cx, c.cy)).toBe(f.ward); expect(a.drop).toBeGreaterThan(14); const b = L.fetch(c.face, c.cx, c.cy)!; if (f.id !== 'pent') { const x = (c.u - c.cx - 0.5) * b.lu, z = (c.v - c.cy - 0.5) * b.lv; for (const v of b.vols) if (Math.abs(v.x - x) < v.hx + DECK && Math.abs(v.z - z) < v.hz + DECK) expect(v.t).toBeLessThan(a.drop); } const again = addressOf(new Terrain(d), f.id)!; expect(again.dir.distanceTo(a.dir)).toBe(0); expect(flatSpot(T, `flat@${f.id}`)!.id).toBe(`flat@${f.id}`); }
    expect(flatSpot(T, 'sward')).toBe(null);
  });
  it('mends its book', () => { const b = mendBook({ k: ['a', 3, 'a'], best: { run: NaN, dive: 4 }, suite: 'x', pals: [1], out: Infinity } as never); expect(b.k).toEqual(['a']); expect(b.best).toEqual({ dive: 4 }); expect(b.suite).toBe(0); expect(b.out).toBe(0); expect(b.pals).toEqual({}); expect(mendBook({} as never)).toEqual(freshBook()); });
  it('counts hands and clues', () => { const b = freshBook(); b.k.push('out:cook', 'out:maid', 'tell:lift', 'out:nobody'); expect(willing(b)).toEqual(['cook', 'maid']); expect(clues(b)).toEqual(['lift']); expect(CLUES.length).toBeGreaterThanOrEqual(4); expect(STAFF.length).toBe(4); });
  it('plays a fair metre', () => { expect(pays(100, 80, 50)).toBe(125); expect(pays(105, 130, 50)).toBe(0); expect(pays(90, 90, 50)).toBe(0); expect(pays(70, 105, 50)).toBe(100); const r = new Rng(3); let back = 0; for (let i = 0; i < 20000; i++) { const mine = house(r), h = house(r); back += pays(sum(mine), sum(h), 1); expect(sum(h)).toBeGreaterThanOrEqual(75); } expect(back / 20000).toBeGreaterThan(0.85); expect(back / 20000).toBeLessThan(1.02); expect(METRE).toBe(100); });
  it('can be won by manners, and not by accident', () => { for (const q of DUEL) expect(q.answers.map((a) => a.worth).sort()).toEqual([0, 1, 2]); expect(TOUCHES).toBeGreaterThan(3); expect(TOUCHES).toBeLessThanOrEqual(6); });
  it('marks a dive', () => { expect(marks(0, 0)).toBeLessThan(6); expect(marks(5, 0)).toBeGreaterThan(9); expect(marks(5, 1)).toBeLessThan(3); expect(marks(9, 0)).toBeLessThanOrEqual(10); });
  it('runs its cable over every roof between the two', () => {
    const body = { def: { radius: d.radius } } as never, t = plotSpot(T, L, 'terraces')!, k = plotSpot(T, L, 'stalks')!, A = tray('cable'), B = STALKS.cable, V = () => new THREE.Vector3(), a = new Seat(body, t.dir, t.h, t.turn).global(A.x, A.y, A.z, V()), b = new Seat(body, k.dir, k.h, k.turn).global(B.x, B.y, B.z, V()), l = a.distanceTo(b); expect(l).toBeGreaterThan(200); let low = 1e9, at = 0;
    const y0 = a.length() - d.radius, y1 = b.length() - d.radius, q = V(), roof = (u: number) => { q.lerpVectors(a, b, u).normalize(); return L.roof(q.x, q.y, q.z); }, line = lineOver(y0, y1, roof); expect(line.y).toBeLessThan(200 + t.h);
    for (let m = A.r + 3; m < l - B.r - 3; m += 2) { const gap = carY(line, y0, y1, m / l) - roof(m / l); if (gap < low) { low = gap; at = m; } } expect(low, `at ${Math.round(at)} of ${Math.round(l)} m`).toBeGreaterThan(1.5); expect(carY(line, y0, y1, 0)).toBe(y0); expect(carY(line, y0, y1, 1)).toBeCloseTo(y1);
  });
});
