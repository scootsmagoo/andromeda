import { describe, expect, it } from 'vitest';
import { PURPOSES, type Purpose } from '../src/universe/character';
import { PLAIN, VANS, hullOf, vanFor, vanName, vanOf, vanSeed } from '../src/universe/vans';

const town = (p: Purpose, dark: boolean) => { const n: Record<string, number> = {}; for (let i = 0; i < 50; i++) for (let j = 0; j < 20; j++) { const v = vanFor(p, dark, (i + 0.5) / 50, (j + 0.5) / 20); n[v] = (n[v] ?? 0) + 1; } return n; };
describe('work vehicles', () => {
  it('keeps kind and shade in the one number', () => {
    for (const v of VANS) for (const k of [0, 0.4, 0.99999, 1]) { const s = vanSeed(v, k); expect(vanOf(s)).toBe(v); expect(vanName(s)).toBeTruthy(); expect(hullOf(s).z).not.toBe(PLAIN.z); }
    expect(vanOf(0.5)).toBeNull(); expect(vanOf(1.5)).toBeNull(); expect(hullOf(1.2)).toBe(PLAIN);
  });
  it('runs omnibuses everywhere and sweeps only at night', () => {
    for (const p of Object.keys(PURPOSES) as Purpose[]) { const day = town(p, false), night = town(p, true); expect(day.bus).toBeGreaterThan(100); expect(night.bus).toBe(day.bus); expect(day.sweeper).toBeUndefined(); expect(night.sweeper).toBeGreaterThan(40); }
  });
  it('fits the town', () => {
    const most = (p: Purpose) => Object.entries(town(p, false)).sort((a, b) => b[1] - a[1])[0]![0];
    expect(most('breakers')).toBe('scrap'); expect(most('harbour')).toBe('dray'); expect(most('bazaar')).toBe('float'); expect(most('pleasure')).toBe('cab');
    expect(town('spa', false).scrap).toBeUndefined(); expect(town('spa', false).dray).toBeUndefined();
  });
});
