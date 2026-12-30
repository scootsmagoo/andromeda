import { describe, expect, it } from 'vitest';
import { CityLayout, roadHalf } from '../src/universe/citylayout';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { MAKES, carOff, doing, doorsAt, gridOf, netOf, nextAt, phase, pointAt, trammed, trip, tripWords, whereAt, type Net } from '../src/universe/transit';

const towns = FACTIONS.flatMap((f) => starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).slice(0, 4).map((p) => new CityLayout(new Terrain(p), f.style)));
const all = towns.flatMap((L) => L.terrain.cities.map((site) => { const q = L.toCell(site.x, site.y, site.z), t = performance.now(), n = netOf(L, { ...q, site }); return { L, site, s: L.scheme({ ...q, site }), n, ms: performance.now() - t }; }));
const W = new CityLayout(new Terrain(generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!), 'clean'), wn: Net[] = [0, 1, 2].map((i) => netOf(W, { face: 4, cx: Math.floor(W.N / 64) * 32 + 3 + i * 32, cy: Math.floor(W.N / 64) * 32 + 3, site: null }));
const nets = [...all.map((t) => t.n), ...wn], at = { s: 0, v: 0 };

describe('transit', () => {
  if (process.env.SHOW) for (const t of [...all, ...wn.map((n) => ({ n, L: W, site: { radius: 3000 }, ms: 0 }))]) console.log(t.L.style, Math.round(t.site.radius), t.ms.toFixed(0) + 'ms', 'spare', t.n.spare.toFixed(1), t.n.lines.map((l) => `\n   ${l.mode} ${l.name} ${(l.length / 1000).toFixed(1)}km ${Math.round(l.cycle)}s x${l.n}: ${l.stops.map((q) => t.n.stations[q]!.name).join(', ')}`).join(''));
  it('gives every town lines, and more than one sort where there is room', () => {
    for (const { n, site } of all) { expect(n.lines.length, n.name).toBeGreaterThan(0); expect(n.lines.length).toBeLessThan(6); if (site.radius > 1500) expect(new Set(n.lines.map((l) => l.mode)).size, n.name).toBeGreaterThan(1); }
    for (const n of wn) expect(n.lines.length).toBeGreaterThan(2);
  });
  it('goes where people go', () => {
    let have = 0, of = 0;
    for (const { n, s } of all) { const names = new Set(n.stations.map((q) => q.name)); for (const e of s.enclaves) { of++; if (names.has(e.name)) have++; } expect(n.stations.some((q) => q.name.endsWith('Exchange')) || !s.civic.hub, n.name).toBe(true); }
    expect(have / of).toBeGreaterThan(0.95);
  });
  it('stops within a short walk of every great building', () => {
    const miss: string[] = []; let of = 0;
    for (const { n, s } of all) for (const [k, p] of Object.entries(s.civic)) { if (!p) continue; const q = (Array.isArray(p) ? p : [(p as { cx: number }).cx, (p as { cy: number }).cy]) as [number, number]; of++; const d = Math.min(...n.stations.map((t) => { const [x, y] = gridOf(t); return Math.abs(x - q[0] - 0.5) + Math.abs(y - q[1] - 0.5); })); if (!(d <= 1.6)) miss.push(`${n.name} ${k} ${d}`); }
    expect(of).toBeGreaterThan(20); expect(miss.length / of, miss.join(', ')).toBeLessThan(0.06);
  });
  it('is a round with no jumps, at speeds a person could stand up in', () => {
    const p: [number, number, number] = [0, 0, 0], q: [number, number, number] = [0, 0, 0];
    for (const n of nets) for (const l of n.lines) {
      expect(l.cycle / l.headway).toBeCloseTo(l.n, 6);
      expect(l.T[l.T.length - 1]).toBeCloseTo(l.cycle, 4); expect(l.S[l.S.length - 1]).toBeCloseTo(l.length, 3);
      pointAt(l, 0, p); pointAt(l, l.length - 1e-6, q); expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])).toBeLessThan(0.5);
      let was = -1; for (let t = 0; t < l.cycle; t += 0.5) { whereAt(l, t, at); expect(at.v).toBeGreaterThan(-0.05); expect(at.v).toBeLessThan(MAKES[l.mode].v * 1.2); expect(at.s).toBeGreaterThanOrEqual(was - 0.02); was = at.s; }
    }
  });
  it('stops with its doors open long enough, and never with them open on the move', () => {
    const d = { call: 0, standing: false, since: 0, left: 0 };
    for (const n of nets) for (const l of n.lines) {
      expect(l.calls.length).toBeGreaterThan(1);
      for (const c of l.calls) { expect(c.dep - c.arr).toBeGreaterThan(MAKES[l.mode].dwell - 0.6); expect(c.dep - c.arr).toBeLessThan(75); whereAt(l, (c.arr + c.dep) / 2, at); expect(at.s).toBeCloseTo(c.s, 3); }
      for (let t = 0; t < l.cycle; t += 0.7) { doing(l, t, d); if (doorsAt(d) > 0) { whereAt(l, t, at); expect(Math.abs(at.v)).toBeLessThan(1e-3); } }
      for (let c = 0; c < l.calls.length; c += 3) expect(nextAt(l, c, 12345).wait).toBeLessThanOrEqual(l.headway + 0.01);
    }
  });
  it('keeps trams apart, and off the wide roads', () => {
    let close = 0;
    for (const n of nets) if (n.lines.some((l) => l.mode === 'tram') && n.spare < 4) close++;
    expect(close).toBeLessThanOrEqual(nets.length * 0.1);
    for (const n of nets.slice(0, 12)) { const L = all.find((t) => t.n === n)!.L; for (const q of n.stations) if (q.mode === 'tram') { expect(roadHalf(q.street)).toBe(7); expect(trammed(L, q.face, q.axis, q.street, q.at)).toBe(true); } }
    // Two on the same line never touch, wherever they are.
    const n = nets.find((k) => k.lines.length > 2)!, a: [number, number, number] = [0, 0, 0];
    for (const l of n.lines) for (let t = 0; t < 75; t += 5) { const pts = Array.from({ length: l.n }, (_, k) => { whereAt(l, phase(l, k, t), at); return [...pointAt(l, at.s + carOff(MAKES[l.mode], 0), a)]; }); for (let i = 0; i < pts.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(...pts[i]!.map((v, k) => v - pts[j]![k]!))).toBeGreaterThan(MAKES[l.mode].hw * 2 + 0.5); }
  });
  it('can tell somebody how to get there', () => {
    const t = all.filter((q) => q.site.radius > 1500).map(({ n, s }) => { const e = s.enclaves[0], g = s.civic.hub!; return e ? { n, e, w: trip(n, g[0] + 0.5, g[1] + 0.5, e.cx + 0.5, e.cy + 0.5) } : null; }).filter((q) => q);
    expect(t.filter((q) => q!.w).length / t.length).toBeGreaterThan(0.6);
    const q = t.find((k) => k!.w)!; expect(tripWords(q.n, q.w!)).toMatch(/^Take the .+ from .+ to .+ stops?\)/);
  });
});
