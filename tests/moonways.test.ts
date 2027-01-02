import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { FURTHEST, along, arc, network, pace, profile, rideTime } from '../src/universe/moonways';

const places = (n: number, seed: number) => { const r = new Rng(seed); return Array.from({ length: n }, () => ({ dir: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize() })); };
describe('the line between the bases of a moon', () => {
  it('joins what can be joined, once', () => { for (let s = 0; s < 20; s++) { const l = places(8, s), R = 120e3, k = network(l, R); expect(k.length).toBeLessThan(l.length); const seen = l.map((_, i) => i), root = (i: number): number => (seen[i] === i ? i : root(seen[i]!)); for (const q of k) { expect(q.long).toBeLessThan(FURTHEST); expect(root(q.a)).not.toBe(root(q.b)); seen[root(q.a)] = root(q.b); } for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (arc(l[i]!.dir, l[j]!.dir) * R < FURTHEST && arc(l[i]!.dir, l[j]!.dir) * R > 900) expect(root(i)).toBe(root(j)); } });
  it('starts and stops, and never takes long', () => { expect(along(0)).toBe(0); expect(along(1)).toBe(1); expect(along(0.5)).toBeCloseTo(0.5, 6); let was = 0; for (let t = 0.01; t < 1; t += 0.01) { expect(along(t)).toBeGreaterThan(was); expect((along(t + 1e-4) - along(t - 1e-4)) / 2e-4).toBeCloseTo(pace(t), 1); was = along(t); } expect(rideTime(3e3)).toBeLessThan(30); expect(rideTime(FURTHEST)).toBeLessThanOrEqual(78); });
  it('clears every hill, and is gentle about it', () => {
    for (const long of [3e3, 30e3, 180e3]) { const step = 60, n = Math.round(long / step) + 1, r = new Rng(long), g = Array.from({ length: n }, (_, i) => 300 * Math.sin(i * 0.013) + 60 * Math.sin(i * 0.11) + r.range(-6, 6)), h = profile(g, step), T = rideTime(long); for (let i = 0; i < n; i++) expect(h[i]! - g[i]!).toBeGreaterThan(2.5); expect(h[0]! - g[0]!).toBeLessThan(5);
      // However fast it goes, the rail heaves far less than the ground it goes over.
      const heave = (f: ArrayLike<number>) => { let worst = 0; for (let t = 0.05; t < 0.95; t += 0.002) { const at = (u: number) => { const s = along(u) * (n - 1), i = Math.min(n - 2, Math.floor(s)); return f[i]! + (f[i + 1]! - f[i]!) * (s - i); }, e = 0.5 / T; worst = Math.max(worst, Math.abs(at(t + e) - 2 * at(t) + at(t - e))); } return worst; }; expect(heave(h)).toBeLessThan(heave(g) * 0.5); }
  });
});
