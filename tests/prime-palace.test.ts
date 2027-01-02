import { describe, expect, it } from 'vitest';
import { corner, metropole } from '../src/universe/capital';
import { DECK, TOWER } from '../src/universe/capital/palace/forms';
import { CASES, WATCH, drill, freshPalace, mendPalace, passage, steadfast, turnout, watchAt, type PalaceSave } from '../src/universe/capital/palace/rules';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

describe('what the palace remembers', () => {
  it('mends anything', () => { const x = mendPalace({ met: -3, like: 99, papers: 'yes', seen: [1, 'metre', null], line: NaN, fate: 'king', way: 7, wedge: true } as unknown as PalaceSave); expect(x).toEqual({ ...freshPalace(), like: 5, seen: ['metre'], wedge: true }); expect(mendPalace(freshPalace())).toEqual(freshPalace()); });
  it('lets people up for the best reason they have', () => { const s = freshPalace(); expect(passage(s, 'none', 0)).toBe(null); s.coat = true; expect(passage(s, 'rising', 0)).toBe('coat'); s.papers = true; expect(passage(s, 'none', 3)).toBe('papers'); expect(passage(s, 'regime', 1)).toBe('rank'); });
});
describe('the day it ends', () => {
  it('has fewer guards and more people the more has slipped, and never none', () => { let was = 99, crowd = 0; for (let l = 0; l <= 16; l++) { const n = steadfast(24, l, 0), m = turnout(l, 0); expect(n).toBeLessThanOrEqual(was); expect(m).toBeGreaterThan(crowd); was = n; crowd = m; } expect(steadfast(24, 0, 0)).toBe(24); expect(steadfast(24, 16, 3)).toBe(3); expect(turnout(16, 3)).toBeLessThanOrEqual(1500); });
});
describe('the clock', () => {
  it('has a guard and a speech in every round, and never both', () => { let c = 0, s = 0; for (let t = 0; t < WATCH; t++) { const w = watchAt(t); if (w.change >= 0) c++; if (w.speech >= 0) s++; expect(w.change >= 0 && w.speech >= 0).toBe(false); expect(w.until).toBeGreaterThanOrEqual(0); } expect(c).toBeGreaterThan(30); expect(s).toBeGreaterThan(30); });
  it('never calls the same order twice running', () => { for (let k = 0; k < 50; k++) { const d = drill(k * 977); expect(d).toHaveLength(14); d.forEach((q, i) => { expect(q).toBeGreaterThanOrEqual(0); expect(q).toBeLessThan(4); if (i) expect(q).not.toBe(d[i - 1]); }); } });
  it('has somebody for every minute at Window 4', () => { for (const q of CASES) for (const w of [q.ask, q.book, q.yes, q.no, q.bend, q.bent]) expect(w.length).toBeGreaterThan(8); });
});
describe('the Mile', () => {
  // The Bureau of Room stands beside the Mile, not on it.
  const d = generateSystem(capitalStars()[DOMINION]!.star).planets.find((p) => p.prime)!, L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, [x, y] = corner(M, 'palace'), P = M.plots.filter((p) => p.ward === 'palace' && p.def.id !== 'bureau');
  it('is six blocks on one line', () => { expect(P).toHaveLength(6); expect(new Set(P.map((p) => p.cx)).size).toBe(1); const ys = P.map((p) => p.cy).sort((a, b) => a - b); ys.forEach((v, i) => expect(v).toBe(ys[0]! + i)); void x; void y; });
  it('is the same on both sides, but for the set square', () => { for (const p of P) { if (p.def.id === 'ministry') continue; const o = L.block(M.face, p.cx, p.cy)!; for (const v of o.vols) expect(o.vols.some((w) => Math.abs(w.x + v.x) < 1e-6 && Math.abs(w.z - v.z) < 1e-6 && w.t === v.t && w.hx === v.hx), `${p.def.id} ${v.x} ${v.z}`).toBe(true); } });
  it('has terraces the ground does not come through', () => { for (const p of P) { const id = p.def.id as keyof typeof DECK, top = DECK[id]; if (top === undefined) continue; const o = L.block(M.face, p.cx, p.cy)!; for (let u = -40; u <= 40; u += 20) for (let v = -75; v <= 75; v += 15) { const q = [0, 1, 2].map((i) => o.dir[i]! * d.radius + o.eu[i]! * u + o.ev[i]! * v) as [number, number, number], l = Math.hypot(...q); expect(L.terrain.height(q[0] / l, q[1] / l, q[2] / l) - o.ground, `${id} ${u} ${v}`).toBeLessThan(top); } } });
  it('has the tower standing over everything else in the ward', () => { const o = L.block(M.face, P[0]!.cx, P[0]!.cy)!; expect(Math.max(...o.vols.map((v) => v.t))).toBeGreaterThan(2100); expect(TOWER.BOB.tip).toBeGreaterThan(TOWER.HOUSE + 20); });
  it('has its court where the throne thinks it is', () => { const [a, b] = ['throne', 'court'].map((i) => { const p = P.find((q) => q.def.id === i)!; return L.block(M.face, p.cx, p.cy)!; }), r = d.radius, dd = [0, 1, 2].map((i) => (b!.dir[i]! - a!.dir[i]!) * r), z = dd.reduce((n, v, i) => n + v * a!.ev[i]!, 0); expect(z).toBeGreaterThan(187); expect(z).toBeLessThan(193); expect(Math.abs(b!.ground + DECK.court - a!.ground - 5.7)).toBeLessThan(0.25); });
});
