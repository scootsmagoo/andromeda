import { describe, expect, it } from 'vitest';
import { Forecast, IDS, SORTS, clockOf, dressAt, hourOf, middle, snowLine, span, sunAt, type WeatherId } from '../src/universe/weather';
import { makePlanet } from '../src/universe/system';
import type { PlanetType } from '../src/universe/types';

const world = (type: PlanetType, seed = 5) => makePlanet({ id: 1, name: 'Test', seed, type, radius: 5.6e5, pos: [1.2e11, 0, 3e10], parent: -1, au: 1, tempK: 288 });
const TYPES: PlanetType[] = ['terran', 'ocean', 'desert', 'ice', 'toxic', 'molten', 'exotic', 'barren', 'city'];
const spot = (i: number) => { const y = 0.9 - ((i * 0.37) % 1.8), r = Math.sqrt(1 - y * y), a = i * 2.4; return { x: Math.cos(a) * r, y, z: Math.sin(a) * r }; };

describe('weather', () => {
  it('is the same whoever asks, and however', () => {
    for (const type of TYPES) { const A = new Forecast(world(type)), B = new Forecast(world(type)), p = spot(3); B.near(spot(9), 5000, 9000); const a = A.at(A.near(p, 0, 9000), p, 4200), b = B.at(B.near(p, 4000, 4400), p, 4200); expect(b).toEqual(a); }
  });
  it('is fine most of the time, and never for ever', () => {
    for (const type of TYPES) {
      const F = new Forecast(world(type)); let n = 0, any = 0, bad = 0; const gaps: number[] = [];
      for (let i = 0; i < 10; i++) { const p = spot(i), list = F.near(p, 0, 15000, 0); let last = 0; for (let t = 0; t < 15000; t += 50) { const a = F.at(list, p, t); n++; if (a.k > 0.15) { any++; if (t - last > 50) gaps.push(t - last); last = t; if (SORTS[a.id!].danger) bad++; } } }
      const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length); console.log(type, 'something', (any / n).toFixed(2), 'bad', (bad / n).toFixed(2), 'gap', mean.toFixed(0));
      expect(any / n).toBeLessThan(0.5); expect(bad / n).toBeLessThan(0.2); expect(any).toBeGreaterThan(0); if (type !== 'barren') expect(mean).toBeLessThan(3500);
    }
  });
  it('sees fronts coming: the forecast and the sky agree', () => {
    let seen = 0; for (const type of TYPES) { const F = new Forecast(world(type)); for (let i = 0; i < 6; i++) { const p = spot(i); for (const v of F.ahead(p, 2000, 9000)) { const l = F.near(p, v.from - 200, v.to + 200); expect(l.some((e) => e.seed === v.e.seed)).toBe(true); expect(F.felt(v.e, p, v.peak).k).toBeGreaterThan(0.3); expect(F.felt(v.e, p, v.to + 12).k).toBeLessThan(0.17); if (v.e.sort.how === 'front' && v.from > v.e.from + 200) { seen++; expect(F.felt(v.e, p, v.from - 150).d).toBeGreaterThan(F.felt(v.e, p, v.from).d); expect(v.out).toBeTruthy(); } } } } expect(seen).toBeGreaterThan(20);
  });
  it('leaves wet ground and a bow behind', () => { const F = new Forecast(world('terran')); let wet = 0, bow = 0; for (let i = 0; i < 20; i++) { const p = { ...spot(i), y: 0.1 }, l = Math.hypot(p.x, p.y, p.z); p.x /= l; p.y /= l; p.z /= l; for (const v of F.ahead(p, 0, 9000)) if (v.e.id === 'rain' && v.k > 0.6 && v.to < v.e.to - 5) { const a = F.at(F.near(p, v.to - 900, v.to + 400), p, v.to + 60); if (a.wet > 0.2) wet++; if (a.bow > 0.15) bow++; } } expect(wet).toBeGreaterThan(2); expect(bow).toBeGreaterThan(1); });
  it('has at least fifteen sorts that do turn up, and no numbers that are not', () => {
    const had = new Set<WeatherId>(); for (const type of TYPES) for (let s = 1; s < 5; s++) { const F = new Forecast(world(type, s * 31)); for (let i = 0; i < 8; i++) { const p = spot(i + s), l = F.near(p, 0, 12000); for (let t = 0; t < 12000; t += 400) { const a = F.at(l, p, t, 20); for (const k in a) { const v = a[k as keyof typeof a]; if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true); } expect(Math.hypot(a.to.x, a.to.y, a.to.z)).toBeLessThan(1.001); if (a.id) had.add(a.id); if (a.eclipse > 0.2) had.add('eclipse'); } } } console.log([...had].join(' ')); expect(had.size).toBeGreaterThanOrEqual(15);
  });
  it('keeps hours', () => { const d = world('terran'), F = new Forecast(d); for (let i = 0; i < 12; i++) { const p = { ...spot(i) }; for (const v of F.ahead(p, 0, 15000)) if (v.e.id === 'fog') { const h = hourOf(d, p, v.peak); expect(h).toBeGreaterThan(2.5); expect(h).toBeLessThan(10); } } expect(Math.hypot(...Object.values(sunAt(d, 99)))).toBeCloseTo(1); });
  it('has eclipses on worlds with a companion, and somebody under each', () => { let n = 0; for (let s = 0; s < 12; s++) { const d = world('terran', s * 7 + 1), F = new Forecast(d); if (!F.eclipses) continue; for (const e of F.shadows(0, 40000)) { let most = 0; for (let i = 0; i < 400; i++) { const p = spot(i); for (let t = e.from; t < e.to; t += 60) most = Math.max(most, F.felt(e, p, t).k); } n++; expect(most).toBeGreaterThan(0.8); } } expect(n).toBeGreaterThan(3); });
  it('has seasons: summer as it always was, snow lower in winter', () => { const d = world('terran'); expect(dressAt(d, 0.5, 0.375).k).toBeLessThan(0.05); expect(dressAt(d, 0.6, 0.63).k).toBeGreaterThan(0.5); expect(snowLine(d, 0.55, 0.875)).toBeLessThan(snowLine(d, 0.55, 0.375) - 1500); });
  it('fills barrels', () => { const F = new Forecast(world('terran')); let full = 0; for (let i = 0; i < 20; i++) { const b = F.barrel(spot(i), 9000); expect(b).toBeGreaterThanOrEqual(0); if (b > 0.3) full++; } expect(full).toBeGreaterThan(0); });
  it('is quick', () => { const F = new Forecast(world('terran')), p = spot(4), t = performance.now(); F.near(p, 0, 7200, 60e3); const a = performance.now() - t, l = F.near(p, 0, 1200), u = performance.now(); for (let i = 0; i < 1000; i++) F.at(l, p, 600 + i); console.log('near', a.toFixed(1), 'at', ((performance.now() - u) / 1000).toFixed(4)); expect(a).toBeLessThan(80); });
  it('talks plainly', () => { expect(span(100, 2400)).toBe('an hour'); expect(span(300, 2400)).toBe('three hours'); expect(clockOf(7.66)).toBe('7:40'); for (const i of IDS) { expect(SORTS[i].what).not.toMatch(/—|'/); if (SORTS[i].danger) expect(SORTS[i].way).toBeTruthy(); } });
  it('moves at the pace it says', () => { const F = new Forecast(world('terran')), e = F.near(spot(1), 0, 3000).find((q) => q.spin)!; const a = middle(e, e.from), b = middle(e, e.from + 10); expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * F.R).toBeGreaterThan(400); });
});
