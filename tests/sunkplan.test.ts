import { describe, expect, it } from 'vitest';
import { flood } from '../src/universe/bulk';
import { planSunk } from '../src/universe/sunkplan';

const beds = [() => 0, (x: number, z: number) => x * 0.14 + Math.sin(z * 0.08) * 1.4, (x: number, z: number) => z * 0.22 + Math.sin(x * 0.13) * 1.1, (x: number, z: number) => -z * 0.12 - x * 0.18];
describe('ships that sank', () => {
  it('can be swum through, cut through and out of again, on any bed', () => {
    const bad: string[] = [], rigs = new Set<string>(), dwell = new Set<string>();
    for (let s = 0; s < 14; s++) {
      const bed = beds[s % 4]!, p = planSunk({ seed: 77 + s * 131, tier: ((s % 3) + 1) as 1 | 2 | 3 }, bed), S = p.solids, from = { x: 48, y: bed(48, 0) + 14, z: 0 }; rigs.add(p.rig); dwell.add(p.lodger);
      const want = (f: ReturnType<typeof flood>, what: string, q: { x: number; y: number; z: number }, reach: number) => { if (!f.can(q, reach)) bad.push(`${s} ${p.rig} ${what}`); };
      const shut = flood(S, bed, from, 50, 34, -16);
      p.ways.forEach((w, i) => want(shut, `way ${i}`, w, 1.4)); p.cargo.forEach((c, i) => want(shut, `cargo ${i}`, { ...c.at, y: c.at.y + 0.5 }, 2)); p.lockers.forEach((c, i) => want(shut, `locker ${i}`, c, 1.8));
      for (const k of ['log', 'bell', 'strong', 'engine', 'pocket', 'peak'] as const) want(shut, k, p.spot[k], 1.8);
      if (shut.can(p.spot.safe, 1.8) || shut.can(p.spot.strongroom, 0.9)) bad.push(`${s} ${p.rig} strong room is not strong`);
      expect(p.cargo.length).toBeGreaterThanOrEqual(3);
      S.open('strong'); S.open('engine'); const wide = flood(S, bed, from, 50, 34, -16); want(wide, 'safe', p.spot.safe, 1.8); want(wide, 'strongroom', p.spot.strongroom, 1.1);
    }
    expect(bad).toEqual([]); expect(rigs.size).toBe(2); expect(dwell.size).toBe(3);
  }, 240000);
});
