import { describe, expect, it } from 'vitest';
import { honest, inspected, parcelAt, playsAt } from '../src/universe/transiterrands';
import type { Line, Net, Station } from '../src/universe/transit';

// A line of ten stops, there and back, that only has what these ask about.
const stops = [...Array(10).keys()], calls = [...stops, ...stops.slice(1, -1).reverse()].map((station) => ({ station }));
const net = (key: number) => { const line = { id: 0, stops, calls, loop: false, cycle: 600, shift: 0, n: 4, headway: 150, at: calls.map((_, i) => i * 30) } as unknown as Line; return { key, lines: [line], stations: stops.map((id) => ({ id, line: 0, name: `Stop ${id}` }) as unknown as Station) } as unknown as Net; };
describe('what goes on at stations', () => {
  it('has music somewhere, for a quarter of an hour, and never beside a parcel', () => {
    let music = 0, parcels = 0, all = 0;
    for (let k = 0; k < 40; k++) { const n = net(k * 7919); for (const s of n.stations) for (const t of [100, 5000, 20000]) { all++; const m = playsAt(n, s, t), p = parcelAt(n, s, t); if (m) music++; if (p) parcels++; expect(m && !!p).toBe(false); expect(playsAt(n, s, t)).toBe(m); } }
    expect(music / all).toBeGreaterThan(0.12); expect(music / all).toBeLessThan(0.28); expect(parcels / all).toBeGreaterThan(0.05); expect(parcels / all).toBeLessThan(0.25);
  });
  it('sends a parcel somewhere else on the line, and pays for the distance', () => {
    for (let k = 0; k < 60; k++) { const n = net(k * 104729); for (const s of n.stations) { const p = parcelAt(n, s, 300); if (!p) continue; expect(p.to.id).not.toBe(s.id); expect(p.stops).toBeGreaterThanOrEqual(2); expect(p.stops).toBeLessThanOrEqual(6); expect(p.pay).toBe(18 + p.stops * 9); expect(p.worth).toBeGreaterThan(20); } }
  });
  it('checks one call in seven, and most people have a ticket', () => {
    let n = 0, h = 0; for (let i = 0; i < 4000; i++) { if (inspected(net(5), i % 3, i % 5, i)) n++; if (honest(i * 31)) h++; }
    expect(n / 4000).toBeGreaterThan(0.1); expect(n / 4000).toBeLessThan(0.18); expect(h / 4000).toBeGreaterThan(0.65); expect(h / 4000).toBeLessThan(0.75);
  });
});
