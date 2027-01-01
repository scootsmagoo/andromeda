import * as THREE from 'three';
import { expect, it } from 'vitest';
import { facets, flat, globe } from '../src/render/ball';

it('makes the balls Three does', () => {
  for (const d of [0, 1, 4, 9]) {
    const a = new THREE.IcosahedronGeometry(3, d).getAttribute('position'), g = globe(3, d), b = facets(3, d).getAttribute('position'), I = g.index!, c = g.getAttribute('position');
    expect(b.count).toBe(a.count); expect(I.count).toBe(a.count); expect(c.count).toBe(10 * (d + 1) ** 2 + 2);
    for (let i = 0; i < a.count; i++) { const k = I.getX(i); expect(Math.hypot(a.getX(i) - b.getX(i), a.getY(i) - b.getY(i), a.getZ(i) - b.getZ(i))).toBeLessThan(1e-5); expect(Math.hypot(a.getX(i) - c.getX(k), a.getY(i) - c.getY(k), a.getZ(i) - c.getZ(k))).toBeLessThan(1e-5); }
  }
  const g = flat(facets(1, 3)), n = new Float32Array(g.getAttribute('normal').array); g.computeVertexNormals(); g.getAttribute('normal').array.forEach((v, i) => expect(Math.abs(v - n[i]!)).toBeLessThan(1e-4));
});
