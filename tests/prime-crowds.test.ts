import { describe, expect, it } from 'vitest';
import { CURFEW, FIRM, HAPS, along, crowding, curfewAt, happening, obeys, possible, umbrella, waysOf } from '../src/universe/capital/crowds/plan';
import { WARD_IDS } from '../src/universe/capital';
import { FLAVOURS } from '../src/universe/capital/skyline/shape';

describe('who is in the streets of Venar Prime', () => {
  it('fills the Exchange by day and the Strip by night', () => {
    expect(crowding('exchange', 12.5, 0, 80, null)).toBeGreaterThan(3 * crowding('exchange', 2, 0, 80, null)); expect(crowding('strip', 23.5, 0, 60, null)).toBeGreaterThan(crowding('strip', 9, 0, 60, null) * 1.8);
    for (const w of [...WARD_IDS, ...FLAVOURS, null]) for (let h = 0; h < 24; h += 0.5) { const n = crowding(w, h, 0, 50, null); expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(0.6); }
  });
  it('has nobody out after curfew, where it is kept, and never once he has gone', () => {
    expect(curfewAt(FIRM, CURFEW[0] + 1, null)).toBe(true); expect(curfewAt(FIRM - 1, 23, null)).toBe(false); expect(curfewAt(100, 12, null)).toBe(false); expect(curfewAt(100, 2, 'free')).toBe(false); expect(crowding('stacks', 23, 0, 90, null)).toBeLessThan(0.01); expect(crowding('stacks', 23, 0, 0, 'free')).toBeGreaterThan(0.15);
  });
  it('thins out in the rain, and puts umbrellas up', () => { expect(crowding('arcades', 12, 1, 50, null)).toBeLessThan(crowding('arcades', 12, 0, 50, null)); const up = (r: number) => Array.from({ length: 400 }, (_, i) => umbrella(i, r)).filter(Boolean).length; expect(up(0)).toBe(0); expect(up(1)).toBeGreaterThan(260); });
  it('goes round the clock without a jump', () => { const c = [[0, 0.2], [12, 1], [24, 0.2]] as const; expect(along(c, 24)).toBeCloseTo(along(c, 0)); expect(along(c, 6)).toBeCloseTo(0.6); });
  it('obeys him less the less he has', () => { const n = (g: number) => Array.from({ length: 500 }, (_, i) => obeys(i * 7919, g)).filter(Boolean).length; expect(n(95)).toBeGreaterThan(440); expect(n(95)).toBeLessThan(500); expect(n(50)).toBeLessThan(n(95)); expect(n(5)).toBe(0); });
  it('has something to run into at any hour in every ward, and what fits it', () => {
    expect(HAPS.length).toBeGreaterThanOrEqual(15); for (const w of WARD_IDS) for (let h = 0; h < 24; h++) for (const [g, e] of [[95, null], [50, null], [10, null], [0, 'free'], [100, 'straight']] as const) expect(possible(w, h, g, e, 9).length).toBeGreaterThan(0);
    expect(possible('stacks', 12, 90, null, 9).map((x) => x.id)).toContain('raid'); expect(possible('stacks', 12, 0, 'free', 9).map((x) => x.id)).not.toContain('raid'); expect(possible('stacks', 2, 60, null, 9).map((x) => x.id)).toContain('painter'); expect(possible('stacks', 14, 60, null, 9).map((x) => x.id)).not.toContain('painter');
  });
  it('is the same for everybody, and not on every block', () => { expect(happening(123456, 3, 2)).toEqual(happening(123456, 3, 2)); const on = Array.from({ length: 1000 }, (_, i) => happening(i * 8192 + 17, 1, 1).on).filter(Boolean).length; expect(on).toBeGreaterThan(250); expect(on).toBeLessThan(600); });
  it('knows every ward', () => { for (const w of WARD_IDS) expect(Object.keys(waysOf(w).mix).length).toBeGreaterThan(2); });
});
