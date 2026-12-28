import { describe, expect, it } from 'vitest';
import { hash32 } from '../src/core/rng';
import { PUZZLES, makePuzzle } from '../src/universe/ruinpuzzle';

describe('the locks on ruins', () => {
  it('open for every seed, and never by themselves', () => {
    const seen = new Set<string>();
    for (const kind of PUZZLES) for (const tier of [1, 2, 3]) for (let s = 0; s < 400; s++) {
      const p = makePuzzle(kind, hash32(s, tier, 7), tier);
      expect(p.done, `${kind} ${tier} ${s}`).toBe(false);
      const way = p.way();
      expect(way.length).toBeGreaterThan(0);
      expect(way.length).toBeLessThan(26);
      if (s < 200) seen.add(`${kind}${tier}${way.join()}`);
      const mess = (s * 7) % 5;
      for (let i = 0; i < mess && !p.done; i++) p.use((s + i * 3) % p.items().length);
      for (const i of p.way()) { const it = p.items()[i]!; expect(Math.abs(it.x)).toBeLessThan(11.5); expect(it.z).toBeLessThan(15); p.use(i); }
      expect(p.done, `${kind} ${tier} ${s} after ${mess}`).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(900);
  });
});

import { LAYOUTS, RuinPlan } from '../src/universe/ruinplan';
import * as THREE from 'three';

/** Ground of a few kinds, falling away in front as the game turns it. */
const hill = (k: number, bumps: number) => (x: number, z: number) => -z * k + Math.sin(x * 0.07 + 1) * bumps + Math.sin(z * 0.11 + x * 0.03) * bumps;
/** Everywhere a pair of feet can get to from the front, on foot or with the jets on. */
function roam(p: RuinPlan, ground: (x: number, z: number) => number, jets: boolean) {
  const C = 0.5, N = 130, seen = new Set<number>(), q: [number, number, number][] = [], v = new THREE.Vector3();
  const floor = (x: number, y: number, z: number, step = 0.6) => Math.max(ground(x, z), p.drift(x, z), p.stone.floor(x, y, z, step));
  const put = (i: number, j: number, y: number) => { const k = (i + N) * 400 * 400 + (j + N) * 400 + Math.round((y + 40) * 2); if (seen.has(k)) return; seen.add(k); q.push([i, j, y]); };
  put(0, 110, floor(0, 1e3, 55, 0));
  for (let n = 0; n < q.length; n++) {
    const [i, j, y] = q[n]!, lid = p.stone.ceiling(i * C, y, j * C);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = (i + a) * C, z = (j + b) * C;
      if (Math.abs(i + a) > 124 || Math.abs(j + b) > 124) continue;
      for (const up of jets ? [0, 3, 7, 12, 17] : [0]) {
        if (y + up + 1.9 > lid) break;
        v.set(x, y + up, z);
        p.stone.collide(v, 0.38);
        if (Math.hypot(v.x - x, v.z - z) > 0.12) continue;
        const f = floor(x, y + up, z);
        if (f > y + up + 0.6 || p.stone.ceiling(x, f, z) - f < 1.9) continue;
        put(i + a, j + b, f);
      }
    }
  }
  return (x: number, y: number, z: number, r: number) => q.some(([i, j, h]) => Math.hypot(i * C - x, h - y, j * C - z) < r);
}

describe('ruins', () => {
  it('can be walked round, solved, climbed and gone down into', () => {
    for (const [li, layout] of LAYOUTS.entries()) for (let s = 0; s < 6; s++) {
      const seed = hash32(s, li), g = hill([0, 0.05, 0.1, 0.16, 0.2, 0.02][s]!, [0.2, 1.5, 1, 0.5, 0.8, 2][s]!), p = new RuinPlan(seed, layout, ((s % 3) + 1) as 1 | 2 | 3, g, { kind: PUZZLES[s % 5]!, layout }), what = `${layout} ${s} ${p.kind}`;
      expect(p.stone.reach, what).toBeLessThan(80);
      const on = roam(p, g, false);
      p.lock.items().forEach((it, i) => { if (it.z < 100) expect(on(it.x, p.Y, it.z, 2), `${what} item ${i}`).toBe(true); });
      expect(on(p.socket.x, p.socket.y, p.socket.z, 1.3), `${what} socket`).toBe(true);
      expect(on(p.down.x, p.down.y, p.down.z, 1.6), `${what} sealed`).toBe(false);
      p.doorSolid.off = true;
      expect(roam(p, g, false)(p.down.x, p.down.y, p.down.z, 1.2), `${what} way down`).toBe(true);
      const fly = roam(p, g, true);
      p.coffers.forEach((c, i) => expect(fly(c.x, c.y, c.z, 1.8), `${what} coffer ${i} at ${[c.x, c.y - p.Y, c.z].map((q) => q.toFixed(1))}`).toBe(true));
      expect(p.coffers.length).toBeGreaterThan(0);
    }
  }, 120000);
});
