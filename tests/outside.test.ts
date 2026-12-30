import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { into } from '../src/game/skyknock';
import { PLATE, bound, bowl, course, lips } from '../src/render/outskirts-moon';
import { guardAt, guards } from '../src/universe/temperament';
import { HARD, NOTICE, ROUND, WIDE, showerAt, struck } from '../src/universe/meteors';
import { Rng } from '../src/core/rng';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

describe('a course on a moon', () => {
  it('can be jumped, every bound of it, on any pull and any ground it is allowed on', () => {
    for (let seed = 1; seed < 60; seed++) for (const g of [1.4, 1.9, 2.6, 3.2]) {
      const r = new Rng(seed * 77), a = r.range(-0.16, 0.16), b = r.range(-0.1, 0.1), ground = (x: number, z: number) => a * x + b * z + 1.5 * Math.sin(x / 17 + seed), C = course(seed, g, ground), v = Math.min(5.2, Math.sqrt(3 * g) + 0.6);
      expect(C.stands.length).toBeGreaterThanOrEqual(8); expect(C.hoops.length).toBe(C.stands.length - 1); expect(C.crew).toBeGreaterThan(20);
      C.stands.forEach((s, i) => {
        expect(s.y).toBeGreaterThan(ground(s.x, s.z) + 1); const n = C.stands[i + 1]; if (!n) return; const d = Math.hypot(n.x - s.x, n.z - s.z), up = n.y - s.y;
        // From somewhere on one plate to somewhere on the next, with metres to spare.
        expect(up).toBeLessThan(bound(g).high); expect(d - PLATE * 1.2).toBeLessThan(bound(g, up).far); expect(d).toBeGreaterThan(PLATE * 2);
        const h = C.hoops[i]!; expect(Math.hypot(h.x - s.x, h.z - s.z) + Math.hypot(h.x - n.x, h.z - n.z)).toBeCloseTo(d, 3); const t = (d - PLATE) / 2 / 9.5, y = s.y + 0.9 + v * t - 0.5 * g * t * t; expect(Math.abs(y - h.y)).toBeLessThan(1.6);
      });
      // Up from the ground a step at a time.
      const steps = [...C.steps].reverse(), low = steps[0] ?? C.stands[0]!, reach = steps.length ? 2.6 : PLATE + 1.5; let was = -99; for (let i = 0; i < 12; i++) was = Math.max(was, ground(low.x + Math.sin(i * 0.524) * reach, low.z + Math.cos(i * 0.524) * reach)); for (const s of [...steps, C.stands[0]!]) { expect(s.y - was).toBeLessThan(1.75); was = s.y; }
    }
  });
});
describe('ground of its own shape', () => {
  it('comes down to the plain at its edge and can be walked over somewhere', () => {
    for (let seed = 1; seed < 40; seed++) { const B = bowl(seed), L = lips(seed); for (let i = 0; i < 60; i++) { const a = i * 0.1047; for (const R of [B, L]) { expect(R.h(Math.sin(a) * R.R, Math.cos(a) * R.R)).toBeLessThan(0.45); expect(R.h(Math.sin(a) * R.R * 0.6, Math.cos(a) * R.R * 0.6)).toBeGreaterThanOrEqual(0); } }
      let easy = 9; for (let i = 0; i < 120; i++) { const a = i * 0.0524; let worst = 0; for (let d = 8; d < 73; d += 1) worst = Math.max(worst, Math.abs(B.h(Math.sin(a) * (d + 1), Math.cos(a) * (d + 1)) - B.h(Math.sin(a) * d, Math.cos(a) * d))); easy = Math.min(easy, worst); } expect(easy).toBeLessThan(0.55); expect(B.h(0, 0)).toBeLessThan(1); }
  });
});
describe('gentle ones with young', () => {
  it('let the slow through, warn the quick, and only then come', () => {
    for (const s of [0.6, 1.3, 2.4]) { const r = guardAt(s);
      expect(guards(s, r * 0.5, 1, 'calm', 0)).toBeNull(); expect(guards(s, r + 1, 6, 'calm', 0)).toBeNull(); expect(guards(s, r * 0.9, 6, 'calm', 0)).toBe('warn');
      expect(guards(s, r * 0.4, 6, 'warn', 1)).toBe('warn'); expect(guards(s, r * 0.4, 6, 'warn', 3)).toBe('fight'); expect(guards(s, r * 0.4, 0.8, 'warn', 6)).toBeNull(); expect(guards(s, r * 2, 6, 'warn', 1)).toBeNull(); expect(guards(s, r, 6, 'fight', 8)).toBeNull(); expect(guards(s, r * 3, 6, 'fight', 1)).toBeNull(); }
  });
});
describe('flying into something alive', () => {
  it('knows how deep and which way out', () => {
    const o = V(); expect(into(V(), null, 0, 5, V(0, 7, 0), 1, o)).toBeLessThan(0); expect(into(V(), null, 0, 5, V(0, 5, 0), 1, o)).toBeCloseTo(1); expect(o.y).toBeCloseTo(1);
    const f = V(0, 0, 1); expect(into(V(), f, 50, 12, V(0, 12, 0), 3, o)).toBeCloseTo(3); expect(into(V(), f, 50, 12, V(0, 0, 70), 3, o)).toBeLessThan(0); expect(into(V(), f, 50, 12, V(9, 0, 49), 3, o)).toBeGreaterThan(-3);
  });
});
describe('stones out of a sky with nothing in it', () => {
  it('come by the clock, and leave time to walk away', () => {
    for (let seed = 1; seed < 40; seed++) { let last = -1; for (let t = 0; t < ROUND * 6; t += 7) { const s = showerAt(seed, t); expect(s.to).toBeGreaterThan(t); expect(s.to - s.from).toBeGreaterThan(40); expect(s.from).toBeGreaterThanOrEqual(last); last = s.from; } }
    // From the middle to where it only stings, walking.
    expect(HARD / NOTICE).toBeLessThan(1.5); expect(struck(0)).toBeGreaterThan(30); expect(struck(HARD + 0.1)).toBeLessThan(15); expect(struck(WIDE)).toBe(0);
  });
});

describe('lots as solid as they are drawn', () => {
  it('are made so in short steps, and a walk into each of them stops', async () => {
    const [{ FIRM, firm }, { Yard }, { BUILD_LAND }, { BUILD_WILD }, { Solids }, { livery }, { Rng }] = await Promise.all([import('../src/game/towns/outskirts-firm'), import('../src/render/outskirts-yard'), import('../src/render/outskirts-land'), import('../src/render/outskirts-wild'), import('../src/universe/solids'), import('../src/render/stationkit'), import('../src/core/rng')]);
    const L = livery(null), look = { ...L, paint: [L.main, L.alt, L.trim], trim: L.trim, light: [1, 0.74, 0.45], cloth: [L.main, L.alt, L.trim], rock: [0.4, 0.4, 0.4], earth: [0.3, 0.25, 0.2] } as never;
    for (const kind of FIRM) {
      const y = new Yard(new Solids(), () => 0, look, new Rng(7), [], [], { air: true, type: 'terran', green: [0.2, 0.4, 0.1], night: false }), body = { def: { type: 'barren', gravity: 3, seed: 1 } } as never;
      for (const s of (BUILD_LAND as Record<string, typeof BUILD_LAND.farm>)[kind]?.(y, null) ?? (BUILD_WILD as Record<string, any>)[kind](y, null, body)) { const it = s(); if (it) while (!it.next().done); }
      const g = firm(y.k, 60), took: number[] = []; let S = null; for (;;) { const t = performance.now(), r = g.next(); took.push(performance.now() - t); if (r.done) { S = r.value; break; } }
      took.sort((a, b) => b - a); expect(S, kind).not.toBeNull(); expect(took[2]!, kind).toBeLessThan(25);
      let stops = 0; for (let i = 0; i < 24; i++) { const a = i * 0.2618; for (let d = 58; d > 0; d -= 0.4) if (S!.shove(Math.cos(a) * d, 0, Math.sin(a) * d, 0.35)) { stops++; break; } } expect(stops, kind).toBeGreaterThan(3);
    }
  }, 60_000);
});
