import { describe, expect, it } from 'vitest';
import { flood } from '../src/universe/bulk';
import { planReef } from '../src/universe/reefplan';

const beds = [() => 0, (x: number, z: number) => x * 0.12 + Math.sin(z * 0.09) * 1.6, (x: number, z: number) => -z * 0.24 + Math.sin(x * 0.2) * 0.8];
describe('coral cities', () => {
  it('is the same twice, and comes in all its shapes', () => {
    const seen = new Set<string>();
    for (let s = 1; s < 40; s++) { const a = planReef({ seed: s, tier: 1, depth: 20 }, beds[0]!); seen.add(a.shape); if (s < 4) expect(JSON.stringify(planReef({ seed: s, tier: 1, depth: 20 }, beds[0]!).clams)).toBe(JSON.stringify(a.clams)); }
    expect(seen.size).toBe(3);
  });
  it('has no arch, hole, clam or hoard that cannot be got to', () => {
    const bad: string[] = [];
    for (let s = 0; s < 10; s++) {
      const bed = beds[s % 3]!, depth = [10, 20, 40][s % 3]!, p = planReef({ seed: 900 + s * 31, tier: ((s % 3) + 1) as 1 | 2 | 3, depth }, bed), f = flood(p.solids, bed, { x: 57, y: bed(57, 0) + 4, z: 0 }, 60, 26, -20, 0.38, 0.6), miss: string[] = [];
      const want = (what: string, q: { x: number; y: number; z: number }, reach: number) => { if (!f.can(q, reach)) miss.push(`${s} ${p.shape} ${what}`); };
      p.ways.forEach((w, i) => want(`way ${i}`, w, 1.2)); p.clams.forEach((c, i) => want(`clam ${i}`, { ...c, y: c.y + 0.6 }, 1.7)); p.eggs.forEach((c, i) => want(`eggs ${i}`, { ...c, y: c.y + 0.6 }, 1.5));
      want('box', { ...p.box, y: p.box.y + 0.6 }, 1.6); want('hoard', p.den.hoard, 1.8); want('mouth', p.den.mouth, 1); want('vent', p.den.vent, 1.2);
      for (const h of p.heads) expect(h.rock.y1).toBeLessThan(depth + 8);
      bad.push(...miss);
    }
    expect(bad).toEqual([]);
  }, 120000);
});
