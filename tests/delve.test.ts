import { describe, expect, it } from 'vitest';
import { SORTS, delveOf, planFloor, sortOf } from '../src/universe/delveplan';

describe('delves', () => {
  it('gives a world sorts that differ', () => { for (let w = 0; w < 50; w++) expect(new Set([0, 1, 2, 3].map((n) => sortOf(w, n))).size).toBe(4); });
  for (const sort of SORTS) it(`every floor of a ${sort} can be walked`, () => {
    for (let s = 1; s < 5; s++) for (const tier of [1, 3] as const) {
      const D = delveOf(s * 977, tier, sort); expect(D.floors).toBeGreaterThan(4); expect(D.floors).toBeLessThan(13);
      for (let n = 1; n <= D.floors; n += 2) {
        const F = planFloor(D, n), seen = new Set([0]); for (const i of seen) for (const j of F.nodes[i]!.to) seen.add(j);
        expect(F.rooms.length).toBeGreaterThan(5); expect(!!F.down).toBe(n !== D.floors);
        for (const t of F.things) { const near = [...seen].some((i) => { const p = F.nodes[i]!.pos; return Math.hypot(p[0] - t.x, p[2] - t.z) < 4.2 && (Math.abs(p[1] - t.y) < 1.2 || t.n === 1); }); if (!near && !F.lifts.some((l) => l.room === t.room)) throw new Error(`${sort} ${D.seed}/${n}: ${t.k} out of reach`); }
        for (const q of [F.top, F.out, ...(F.down ? [F.down] : [])]) expect(Math.abs(F.stone.floor(q.x, q.y + 0.2, q.z) - q.y)).toBeLessThan(0.1);
      }
    }
  });
  it('plans the same floor twice', () => { const D = delveOf(5, 2, 'hold'), a = planFloor(D, 3), b = planFloor(D, 3); expect(a.slabs).toEqual(b.slabs); expect(a.foes).toEqual(b.foes); });
});
