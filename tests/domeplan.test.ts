import { describe, expect, it } from 'vitest';
import { domeLook, drawInside } from '../src/render/domekit';
import { DOWN, floorIn, openIn, planDome, roomAt, waterAt } from '../src/universe/domeplan';

const T = (s: number) => ((s % 3) + 1) as 1 | 2 | 3;
describe('stations on the sea bed', () => {
  it('can always be got dry, and never by accident', () => {
    for (let s = 0; s < 60; s++) {
      const p = planDome({ seed: s * 97, tier: T(s), mood: 'flooded' }), f = p.puzzle, w = f.way();
      expect(w, `${s}`).not.toBeNull(); expect(w!.length).toBeGreaterThanOrEqual(3); expect(f.done).toBe(false);
      f.power = true; for (const k of w!) if (k < 0) f.start(); else if (k >= 100) f.mend(k - 100); else f.door(k);
      expect(f.done).toBe(true);
    }
  }, 60000);
  it('is never spoilt for good by using up the plates on the wrong hole', () => {
    // Every hole that has to be mended is counted for; the rest can be shut away.
    for (let s = 0; s < 60; s++) { const p = planDome({ seed: s * 31 + 5, tier: T(s), mood: 'flooded' }), f = p.puzzle.copy(), must = f.goals.filter((g) => f.leak[g]); f.power = true; expect(f.plates).toBeGreaterThanOrEqual(must.length); }
  });
  it('lets one walk to everything with the doors open', () => {
    for (let s = 0; s < 40; s++) {
      const p = planDome({ seed: s * 13, tier: T(s) }), step = 0.35, n = 160, seen = new Set<number>(), at = (v: number) => Math.round(v / step) + n / 2, q = [[at(p.rooms[0]!.x + 3), at(p.rooms[0]!.z)]];
      while (q.length) { const [i, j] = q.pop()!, k = i! * n + j!; if (seen.has(k) || openIn(p, (i! - n / 2) * step, (j! - n / 2) * step) > -0.4) continue; seen.add(k); q.push([i! + 1, j!], [i! - 1, j!], [i!, j! + 1], [i!, j! - 1]); }
      for (const o of [...p.spots, ...p.rooms.map((r) => ({ ...r, k: r.k as string }))]) { let ok = false; for (const k of seen) if (Math.hypot((Math.floor(k / n) - n / 2) * step - o.x, ((k % n) - n / 2) * step - o.z) < 1.2) { ok = true; break; } expect(ok, `${s} ${o.k}`).toBe(true); }
      for (const l of p.links) { expect(openIn(p, l.dx, l.dz)).toBeLessThan(-0.9); if (l.door) expect(openIn(p, l.dx, l.dz, () => true)).toBeGreaterThan(0); }
      const r = p.rooms[0]!, h = p.rooms[1]!; expect(floorIn(p, r.x, r.z)).toBe(0); expect(floorIn(p, h.x, h.z)).toBe(DOWN); let last = 0; for (let i = 0; i <= 60; i++) { const y = floorIn(p, r.x * (1 - i / 60), r.z * (1 - i / 60)); expect(Math.abs(y - last)).toBeLessThan(0.3); last = y; }
      expect(roomAt(p, h.x, h.z)).toBe(1); expect(waterAt(p, p.links[0]!.dx, p.links[0]!.dz)).toBe(1);
    }
  });
  it('has no furniture in its doorways', () => {
    for (let s = 0; s < 24; s++) {
      const p = planDome({ seed: s * 13, tier: T(s), mood: s % 2 ? 'kept' : 'flooded' }), { stuff } = drawInside(p, domeLook(s), s), step = 0.2, n = 260, seen = new Set<number>(), at = (v: number) => Math.round(v / step) + n / 2, q = [[at(p.rooms[0]!.x + 3), at(p.rooms[0]!.z)]];
      while (q.length) { const [i, j] = q.pop()!, k = i! * n + j!, x = (i! - n / 2) * step, z = (j! - n / 2) * step; if (seen.has(k) || openIn(p, x, z) > -0.42 || stuff.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.42)) continue; seen.add(k); q.push([i! + 1, j!], [i! - 1, j!], [i!, j! + 1], [i!, j! - 1]); }
      for (const o of [...p.spots, ...p.links.map((l, i) => ({ k: `door ${i}`, x: l.dx, z: l.dz }))]) { let d = 99; for (const k of seen) d = Math.min(d, Math.hypot((Math.floor(k / n) - n / 2) * step - o.x, ((k % n) - n / 2) * step - o.z)); expect(d, `${s} ${o.k}`).toBeLessThan(1.7); }
    }
  });
});
