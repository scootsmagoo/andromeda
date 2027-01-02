import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Bulk, LEVEL, into, outOf3, turned, within } from '../src/universe/bulk';

describe('solid things in three dimensions', () => {
  it('turns the way three does', () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.8, -0.4, 'YXZ')), v = new THREE.Vector3(1, 2, 3).applyQuaternion(q), f = { x: 0, y: 0, z: 0, t: turned(0.8, 0.3, -0.4) }, o = outOf3(f, 1, 2, 3);
    expect(o[0]).toBeCloseTo(v.x); expect(o[1]).toBeCloseTo(v.y); expect(o[2]).toBeCloseTo(v.z);
    into(f, ...o).forEach((n, i) => expect(n).toBeCloseTo(i + 1));
    const g = { x: 4, y: -1, z: 2, t: turned(-0.5, 0.2, 0.1) }, w = within(f, g), a = outOf3(f, ...outOf3(g, 1, 2, 3)), b = outOf3(w, 1, 2, 3);
    a.forEach((n, i) => expect(b[i]).toBeCloseTo(n));
  });
  it('pushes out from above, below and inside', () => {
    const S = new Bulk(); S.box({ x: 0, y: 0, z: 0, t: LEVEL }, 4, 0.2, 4);
    const over = { x: 1, y: 0.3, z: 1 }, under = { x: 1, y: -0.3, z: 1 };
    S.push(over, 0.5); S.push(under, 0.5);
    expect(over.y).toBeCloseTo(0.7, 1); expect(under.y).toBeCloseTo(-0.7, 1);
    const p = { x: 1, y: -1, z: 1 }; S.shove(p); expect(S.fits(p.x, p.y, p.z, 0.3)).toBe(true);
    expect(S.floor(1, 0.4, 1)).toBeCloseTo(0.2, 1); expect(S.ceiling(1, -2.6, 1)).toBeCloseTo(-0.2, 1);
  });
});
