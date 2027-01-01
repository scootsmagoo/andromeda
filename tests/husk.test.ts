import { describe, expect, it } from 'vitest';
import { cultureOf } from '../src/universe/culture';
import { TALES, before, roams, taleOf, walkable } from '../src/universe/husk';
import { tellHusk } from '../src/universe/husk-tales';

const L = cultureOf({ seed: 5, type: 'barren', name: 'x' });
describe('abandoned bases', () => {
  for (const t of TALES) it(`${t} can be walked about in, however it falls out`, () => {
    const shapes = new Set<string>();
    for (let s = 1; s <= 24; s++) {
      const q = tellHusk(t, (s % 2) as 0 | 1, s * 7919, L), p = q.plan; expect(roams(p), `${t} ${s * 7919}`).toBe(true); expect(p.rooms.length).toBe(q.spec.rooms.length);
      const ids = p.things.map((x) => x.id); expect(new Set(ids).size).toBe(ids.length); for (const x of q.spec.things) if (x.id) expect(ids).toContain(x.id);
      shapes.add(p.rooms.map((r) => `${Math.round(r.x / 4)},${Math.round(r.z / 4)}`).join(' ')); for (const x of p.things) if (x.read) expect(x.read[1]).not.toMatch(/undefined|—|'/);
    }
    expect(shapes.size).toBeGreaterThan(16);
  });
  it('tells a world a different one each time', () => { const l = Array.from({ length: 6 }, (_, i) => taleOf(991, i).tale); expect(new Set(l).size).toBe(6); });
  it('keeps people in', () => { const p = tellHusk('drill', 0, 4, L).plan, W = walkable(p); for (const t of p.things) { const q = before(t, 0.5); expect(Number.isFinite(q.x + q.z)).toBe(true); } expect(W.floor(500, 0, 500)).toBeNull(); });
});
