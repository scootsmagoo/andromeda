import { beforeAll, describe, expect, it } from 'vitest';
import { volumePixels } from '../src/render/pixels';
import { Shape } from '../src/render/wilds/storm-field';

const noise = volumePixels(), sun = { x: 0.6, y: 0.5, z: 0.62 };
describe('the shape of a storm', () => {
  const all = [1, 2, 3, 4].map((s) => new Shape(s * 7919, s, sun, noise, 0.5)); beforeAll(() => { for (const q of all) for (const _ of q.build()) void _; });
  it('has nothing in it that is not a number', () => { for (const q of all) for (const a of [q.s, q.sun, q.open, q.murk]) expect(a.every(Number.isFinite)).toBe(true); });
  it('has a clear eye, clear buoys, and a way in between them', () => {
    for (const q of all) {
      expect(q.depth({ x: 0, y: 2, z: 0 })).toBeLessThan(-2); for (const r of q.rods) expect(q.depth(r)).toBeLessThan(-1);
      for (let i = 0; i < 3; i++) { const a = q.rods[i]!, b = q.rods[i + 1]!; let thick = 0; for (let t = 0; t <= 1; t += 0.05) if (q.depth({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }) > 0.6) thick++; expect(thick).toBeLessThan(6); }
    }
  });
  it('keeps its wall shut until it is opened', () => {
    for (const q of all) { const { a, b } = q.door, m = { x: a.x * 0.45 + b.x * 0.55, y: 1, z: a.z * 0.45 + b.z * 0.55 }; q.ajar = 0; expect(q.depth(m)).toBeGreaterThan(0.5); q.ajar = 1; expect(q.depth(m)).toBeLessThan(0); q.ajar = 0; }
  });
  it('is dark in the middle of a cloud and bright outside', () => { for (const q of all) { expect(q.sunAt({ x: 0, y: 49, z: 0 })).toBeGreaterThan(0.6); expect(q.sunAt({ x: 14.5 * Math.cos(9), y: -4, z: 14.5 * Math.sin(9) })).toBeLessThan(0.4); } });
});
