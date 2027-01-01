import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COUNT, KEYS, PLACE, STAR, basis, bounce, facing, facingFrom, lanes, layout, meets, pack, plateHit, segGap, targetOf, unpack } from '../src/render/wilds/mirrors-plan';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
describe('the thousand mirrors', () => {
  const all = layout(1234);
  it('has a thousand of them, and none in the way of the light', () => { expect(all.length).toBe(COUNT); for (const m of all) for (const [s, e, w] of lanes()) expect(segGap(m.p, s, e)).toBeGreaterThanOrEqual(w + m.r); });
  it('throws light where it is told to', () => { for (const m of all.slice(0, 60)) { const want = V(0, 34e3, 10e3).sub(m.p).normalize(), n = facing(m.p, want, V()), got = bounce(m.p.clone().normalize(), n, V()); expect(got.distanceTo(want)).toBeLessThan(1e-6); } });
  it('can be solved: every big mirror sees where it sends its light, and faces it', () => {
    KEYS.forEach((k, i) => {
      const to = targetOf(i), out = to.clone().sub(k.p).normalize(), along = k.p.clone().sub(k.from < 0 ? V() : KEYS[k.from]!.p).normalize(), n = facingFrom(along, out, V());
      expect(n.dot(out), k.name).toBeGreaterThan(0.25); expect(n.dot(along)).toBeLessThan(-0.25); expect(segGap(V(), k.p, to), `${k.name} and the star`).toBeGreaterThan(STAR + 3000);
      KEYS.forEach((o, j) => { if (j !== i && j !== k.to) expect(segGap(o.p, k.p, to), `${k.name} past ${o.name}`).toBeGreaterThan(o.r + 1000); });
      for (const [id, q] of Object.entries(PLACE)) if (id !== k.to) expect(segGap(q.p, k.p, to), `${k.name} past ${id}`).toBeGreaterThan(q.r + 1000);
    });
  });
  it('meets and misses', () => { expect(meets(V(), V(0, 0, 1), V(50, 0, 900), 60)).toBeCloseTo(900); expect(meets(V(), V(0, 0, -1), V(50, 0, 900), 60)).toBe(Infinity); expect(plateHit(V(0, 0, 5), V(0, 0, -1), V(), V(0, 0, 1), 2)).toBeCloseTo(5); const x = V(), y = V(), n = V(1, 2, 3).normalize(); basis(n, 0.3, x, y); expect(Math.abs(x.dot(y)) + Math.abs(x.dot(n)) + Math.abs(y.dot(n))).toBeLessThan(1e-9); expect(y.length()).toBeCloseTo(1); });
  it('remembers what was written', () => { const s: [number, number][][] = [[[0, 0], [0.5, -0.25], [1, 1]], [[-1, -1]]], t = unpack(pack(s)); expect(t.length).toBe(2); t.forEach((l, i) => l.forEach((p, j) => { expect(p[0]).toBeCloseTo(s[i]![j]![0], 2); expect(p[1]).toBeCloseTo(s[i]![j]![1], 2); })); expect(unpack('')).toEqual([]); });
});
