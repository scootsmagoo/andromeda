import { describe, expect, it } from 'vitest';
import { flood } from '../src/universe/bulk';
import { planDeep } from '../src/universe/deepplan';

describe('a hole in the sea', () => {
  it('can be got into from the rim and from the crack, all the way to everything in it', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const tier = ((seed % 3) + 1) as 1 | 2 | 3, top = [48, 130, 180][seed - 1]!, lean = (seed % 4) * 0.12, bed = (x: number, z: number) => x * lean + Math.sin(z * 0.05) * 2, P = planDeep({ seed: seed * 977, tier, top }, bed);
      expect(P.rim).toBeLessThan(top - 10); expect(P.rim - P.floor).toBeGreaterThan(20); expect(P.nooks.length).toBeGreaterThan(1);
      const got = flood(P.solids, bed, { x: 0, y: P.rim + 5, z: 0 }, 78, P.rim + 9, Math.min(P.floor, P.gate.out.y) - 8, 0.4, 1);
      const spots = [P.gate.in, P.gate.out, P.lair.mouth, P.lair.back, ...P.nooks.flatMap((n) => [n.mouth, n.back]), ...P.nodes.map((n) => ({ ...n, y: n.y + 1 })), { ...P.stone, y: P.stone.y + 1 }];
      spots.forEach((s, i) => expect(got.can(s, 2.6), `seed ${seed} spot ${i}`).toBe(true));
      // Room in the middle for somebody forty-seven metres long to turn round.
      for (let y = P.floor + 8; y < P.rim; y += 3) for (let a = 0; a < 6.28; a += 0.4) expect(P.solids.dist(Math.cos(a) * 17, y, Math.sin(a) * 17)).toBeGreaterThan(1);
      // And none at all for it in the nooks.
      for (const n of P.nooks) expect(P.solids.dist(n.back.x, n.back.y, n.back.z)).toBeGreaterThan(0.8);
    }
  }, 60000);
});
