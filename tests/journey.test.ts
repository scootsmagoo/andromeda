import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CityLayout } from '../src/universe/citylayout';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { KEEN, across, alighting, boarding, callFor, wayWords } from '../src/universe/journey';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { besideOf, clearings, gridOf, linksOf, netOf, type Net } from '../src/universe/transit';

const towns = FACTIONS.flatMap((f) => starsNear(f.seat, 60).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).slice(0, 2).map((p) => new CityLayout(new Terrain(p), f.style)));
const nets: Net[] = towns.flatMap((L) => L.terrain.cities.slice(0, 2).map((site) => netOf(L, { ...L.toCell(site.x, site.y, site.z), site })));
const W = new CityLayout(new Terrain(generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!), 'clean'), X = Math.floor(W.N / 64) * 32, world = [0, 1].flatMap((i) => [0, 1].map((j) => netOf(W, { face: 4, cx: X + 3 + i * 32, cy: X + 3 + j * 32, site: null })));

describe('getting across town', () => {
  it('follows its own advice all the way there, from every station to every eleventh', { timeout: 60_000 }, () => {
    let trips = 0;
    for (const n of nets) for (const a of n.stations) for (const b of n.stations) {
      if (a === b || (a.id * 3 + b.id) % 11) continue;
      let [x, y] = gridOf(a); const [gx, gy] = gridOf(b), seen = new Set<string>(), whole = Math.abs(x - gx) + Math.abs(y - gy); let rides = 0;
      for (;;) {
        const r = boarding([n], x, y, gx, gy, rides ? KEEN : 0.8); if (!r) break;
        const k = `${r.line.id}:${r.from.id}:${r.to.id}`; expect(seen.has(k), `${n.name}: round in circles at ${k}`).toBe(false); seen.add(k); expect(++rides).toBeLessThan(5);
        expect(r.line.calls[r.call]!.station).toBe(r.from.id);
        // Doors shut behind them: every stop on the way it says how many are left, and that never goes up.
        let left = Infinity, j = 1; for (; j <= r.line.calls.length; j++) { const e = alighting([n], n, r.line, (r.call + j) % r.line.calls.length, true, gx, gy); expect(e.wrong, k).toBe(false); expect(e.stops).toBeLessThanOrEqual(left); left = e.stops; if (!e.stops) { [x, y] = gridOf(e.station); break; } }
        expect(j).toBeLessThanOrEqual(r.line.calls.length); trips++;
      }
      // Left on foot: nothing to speak of, or it was never worth a ticket, or the last bit is quicker walked.
      if (rides) expect(Math.abs(x - gx) + Math.abs(y - gy), `${n.name}: ${a.name} to ${b.name}`).toBeLessThan(whole * 0.8);
    }
    expect(trips).toBeGreaterThan(100);
  });
  it('waits on the side of the street with fewer stops to go', () => {
    for (const n of nets) for (const l of n.lines) for (const s of l.stops) { const t = l.stops[0]!; if (s === t) continue; const c = callFor(l, s, t)!; for (let i = 0; i < l.calls.length; i++) if (l.calls[i]!.station === s) { let j = 1; while (l.calls[(i + j) % l.calls.length]!.station !== t) j++; expect(c.stops).toBeLessThanOrEqual(j); } }
  });
  it('crosses from district to district of a city world', () => {
    const all4 = [...world, ...linksOf(W, { face: 4, cx: X + 3, cy: X + 3, site: null })]; let two = 0, all = 0, ms = 0; const said: string[] = [];
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j += 5) {
      const x0 = X + 3 + i * 2, y0 = X + 4 + j, x1 = X + 35 + ((i * 7) % 26), y1 = X + 8 + j * 2, t0 = performance.now(), w = across(all4, x0, y0, x1, y1); ms = Math.max(ms, performance.now() - t0); all++;
      if (w) { expect(w.walk).toBeLessThan((Math.abs(x1 - x0) + Math.abs(y1 - y0)) * 0.8); if (w.parts.some((p) => p.net.lines[0]!.mode === 'express')) { two++; said.push(wayWords(w)); } }
    }
    if (process.env.SHOW) writeFileSync('/tmp/across.txt', `${two} of ${all}, ${ms.toFixed(0)} ms at worst\n${said.join('\n')}`);
    expect(two).toBeGreaterThan(all / 3);
  });
});
describe('expresses between districts', () => {
  const o = { face: 4, cx: X + 3, cy: X + 3, site: null }, t0 = performance.now(), links = linksOf(W, o), ms = performance.now() - t0;
  it('has one to each neighbour, from exchange to exchange, that nobody else is in the way of', () => {
    if (process.env.SHOW) writeFileSync('/tmp/links.txt', `${ms.toFixed(0)} ms\n` + links.map((n) => `${n.name}: ${(n.lines[0]!.length / 1000).toFixed(1)} km, round in ${n.lines[0]!.cycle} s, ${n.lines[0]!.n} of them, ${n.stations.map((s) => `${s.name} ${gridOf(s).map((v) => v - X)}`).join(' | ')}`).join('\n'));
    expect(links.length).toBe(4);
    for (const n of links) {
      const l = n.lines[0]!; expect(n.stations.length).toBe(3); expect(l.calls.length).toBeGreaterThan(3); expect(l.calls.every((c) => c.dep - c.arr > 17)).toBe(true);
      const own = netOf(W, o), taken = new Set([...own.stations, ...world.flatMap((w) => w.stations)].map((s) => `${s.axis}:${s.street}:${s.at}`)); for (const s of n.stations) expect(taken.has(`${s.axis}:${s.street}:${s.at}`)).toBe(false);
      for (const s of [n.stations.find((q) => q.name.startsWith(own.name))!]) { const h = W.scheme(o).civic.hub!, [a, b] = gridOf(s); expect(Math.abs(a - h[0] - 0.5) + Math.abs(b - h[1] - 0.5)).toBeLessThan(3); }
    }
  });
  it('keeps the pavement under its lifts clear', () => { for (const n of links) for (const s of n.stations) for (const d of s.dirs) { const [cx, cy] = besideOf(s, d), b = W.block(4, cx, cy); if (b) expect(clearings(W, b)?.length ?? 0, s.name).toBeGreaterThan(0); } });
});
