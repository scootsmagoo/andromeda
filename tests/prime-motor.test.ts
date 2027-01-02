import { describe, expect, it } from 'vitest';
import { COURSES, RIVALS, clock, gates, lay, odds, pace, seek, turnsOf } from '../src/universe/capital/motor/course';
import { FARES } from '../src/universe/capital/motor/fares';
import { ROOM, coatOf, freshMotor, mendMotor, mendPrice, stagePrice, take, tradeIn, tuneOf, worth, type MotorSave, type Owned } from '../src/universe/capital/motor/garage';
import { WARD_IDS as WARD_IDS_CHECK } from '../src/universe/capital/kit';
import { VANS, dealt, feelOf, hullOf, vanSeed } from '../src/universe/vans';

const car = (o: Partial<Owned> = {}): Omit<Owned, 'id'> => ({ k: 'sport', s: 0.4, a: 2, b: 0, horn: 0, note: 1, speed: 0, grip: 0, lift: 0, lamps: 0, hp: 100, d: [0, 0, 0, 0, 0], name: 'Magpie', ...o });
describe('the garage', () => {
  it('mends whatever it is given', () => {
    for (const bad of [{}, { own: 3 }, { own: [null, {}, { k: 'car', s: NaN, hp: -4, d: 'x' }, { k: 'zeppelin' }, { k: 'bike', id: 1 }, { k: 'bike', id: 1, a: 99, name: 7 }], pick: 77, next: 'a', best: { block: NaN, arch: 60 }, met: [] }]) {
      const m = mendMotor(bad as unknown as MotorSave); expect(new Set(m.own.map((o) => o.id)).size).toBe(m.own.length); expect(JSON.stringify(m)).not.toContain('null'); for (const o of m.own) { expect(o.hp).toBeGreaterThanOrEqual(0); expect(m.next).toBeGreaterThan(o.id); expect(coatOf(o.a, o.b)).toBeGreaterThan(0); } expect(mendMotor(JSON.parse(JSON.stringify(m)))).toEqual(m);
    }
  });
  it('holds six, and brings the newest', () => { const m = mendMotor(freshMotor()); for (let i = 0; i < ROOM; i++) expect(take(m, car())!.id).toBe(m.pick); expect(take(m, car())).toBeNull(); expect(m.own.length).toBe(ROOM); });
  it('never pays anybody to buy and sell', () => { for (const k of VANS) { const o = { ...car({ k }), id: 1 }; expect(tradeIn(o)).toBeLessThan(worth(k)); expect(mendPrice(o)).toBe(0); let spent = 0; for (let i = 0; i < 3; i++) { spent += stagePrice(k, i); } expect(tradeIn({ ...o, speed: 3 }) - tradeIn(o)).toBeLessThan(spent); const hurt = { ...o, hp: 30 }; expect(mendPrice(hurt)).toBeGreaterThan(0); expect(tradeIn(o) - tradeIn(hurt)).toBeLessThan(worth(k)); } expect(tuneOf({ ...car({ speed: 3 }), id: 1 }).speed).toBeCloseTo(1.3); });
});
describe('the courses', () => {
  const cells: [[number, number], [number, number]][] = [[[2077, 2229], [2073, 2229]], [[2077, 2229], [2073, 2230]], [[2073, 2228], [2077, 2229]], [[2077, 2229], [2074, 2227]]];
  it('are smooth, closed and stay over streets', () => {
    for (const [C, V] of cells) for (const id of COURSES) {
      const p = lay(turnsOf(id, C, V), 190, true); expect(p.long).toBeGreaterThan(1400); expect(p.long).toBeLessThan(6500); expect(Math.hypot(p.x[0]! - p.x[p.n - 1]!, p.y[0]! - p.y[p.n - 1]!)).toBeLessThan(1e-6);
      for (let i = 1; i < p.n; i++) { const d = p.s[i]! - p.s[i - 1]!; expect(d).toBeGreaterThan(0.2); expect(d).toBeLessThan(9); expect(Math.abs(p.h[i]! - p.h[i - 1]!)).toBeLessThan(5); expect(p.h[i]!).toBeGreaterThan(3);
        const off = (v: number) => Math.abs(v - Math.round(v)) * 190, on = Math.min(off(p.x[i]!), off(p.y[i]!)), arch = id === 'arch' && Math.abs(p.x[i]! - (V[0] + 0.5 - 4 / 190)) * 190 < 12 && p.y[i]! > V[1] - 0.07 && p.y[i]! < V[1] + 1.07; if (!arch) expect(on).toBeLessThan(12); }
      const g = gates(p, 125); expect(g[g.length - 1]).toBeCloseTo(p.long); for (let i = 1; i < g.length; i++) expect(g[i]! - g[i - 1]!).toBeGreaterThan(25);
    }
  });
  it('are slower in the bends', () => { const p = lay(turnsOf('block', [10, 10], [5, 10]), 190, true); let lo = 1e9, hi = 0; for (let i = 0; i < p.n; i++) { const v = pace(p, i, 60, 40); lo = Math.min(lo, v); hi = Math.max(hi, v); } expect(hi).toBe(60); expect(lo).toBeLessThan(35); expect(p.s[seek(p, 500)]!).toBeLessThanOrEqual(500); });
  it('has a ladder that gets harder, and honest odds', () => { for (let i = 1; i < RIVALS.length; i++) expect(RIVALS[i]!.top[1]).toBeGreaterThan(RIVALS[i - 1]!.top[1]); const o = odds(RIVALS.slice(0, 4)); expect(o[0]!).toBeGreaterThan(o[3]!); expect(o.reduce((a, b) => a + 1 / b, 0)).toBeGreaterThan(0.98); expect(clock(75.26)).toBe('1:15.2'); });
});
describe('who is about', () => {
  it('has a mix of its own in every ward, and no half-tracks where he has lost it', () => { const seen = new Set<string>(); for (const w of WARD_IDS_CHECK) { const t = dealt(`ward/${w}`, false), kinds = new Set([...t].map((i) => VANS[i - 1]!)); expect(kinds.size).toBeGreaterThan(4); seen.add([...t].join()); for (const i of dealt(`ward/${w}`, false, true)) expect(['track', 'wagon']).not.toContain(VANS[i - 1]); } expect(seen.size).toBe(WARD_IDS_CHECK.length); });
  it('drives as it looks', () => { const f = (v: (typeof VANS)[number]) => feelOf(vanSeed(v, 0.5)); expect(f('sport').road).toBeGreaterThan(f('bus').road * 1.5); expect(f('bike').turn).toBeGreaterThan(f('limo').turn * 2); for (const v of VANS) expect(hullOf(vanSeed(v, 0.5)).mass).toBeGreaterThan(200); });
  it('says nothing with the wrong sort of dash or quote', () => { const all = JSON.stringify([FARES, RIVALS]); expect(all).not.toMatch(/—|–|[a-z]'[a-z]/); });
});
