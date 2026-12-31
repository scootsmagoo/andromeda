import { describe, expect, it } from 'vitest';
import { KNOTS, LONG, STEP, arm, at, exits, frame, stream, take } from '../src/game/wilds/undertow/course';

const SEEDS = [1, 7, 4242, 0xdeadbeef, 991];
describe('the arms of the river', () => {
  it('is the same every time, and not the same as another', () => {
    const a = arm(7), b = arm(7), c = arm(8); expect([...a.main.c.slice(0, 900)]).toEqual([...b.main.c.slice(0, 900)]); expect(a.things).toEqual(b.things); expect([...a.main.c.slice(-30)]).not.toEqual([...c.main.c.slice(-30)]);
  });
  it('is made of numbers, never bends too sharply to be flown, and never runs into itself', () => {
    for (const s of SEEDS) {
      const A = arm(s); for (const T of [A.main, A.alt]) { for (const k of [T.c, T.u, T.r, T.pace, T.glow]) expect(k.every(Number.isFinite)).toBe(true); for (let i = 1; i < KNOTS - 1; i++) { const d = [0, 1, 2].map((q) => [T.c[i * 3 + q]! - T.c[(i - 1) * 3 + q]!, T.c[(i + 1) * 3 + q]! - T.c[i * 3 + q]!] as const), u = Math.hypot(...d.map((q) => q[0])), v = Math.hypot(...d.map((q) => q[1])), cos = d.reduce((n, q) => n + q[0] * q[1], 0) / (u * v); expect(Math.acos(Math.min(1, cos))).toBeLessThan(0.09); } }
      // Two places further apart along it than they are wide are further apart in fact, too.
      for (let i = 0; i < KNOTS; i += 24) for (let j = i + 24; j < KNOTS; j += 24) { const wide = A.main.r[i]! + A.main.r[j]!; if ((j - i) * STEP > wide * 1.7) expect(Math.hypot(...[0, 1, 2].map((q) => A.main.c[i * 3 + q]! - A.main.c[j * 3 + q]!))).toBeGreaterThan(wide); }
    }
  });
  it('covers its whole length in order', () => { for (const s of SEEDS) { const S = arm(s).sections; expect(S[0]!.a).toBe(0); for (let i = 1; i < S.length; i++) { expect(S[i]!.a).toBe(S[i - 1]!.b); expect(S[i]!.b).toBeGreaterThan(S[i]!.a + 2000); } expect(S[S.length - 1]!.b).toBe(LONG); } });
  it('has frames that are square and join up', () => {
    const A = arm(4242), f = frame(), g = frame(); for (let s = 0; s < LONG; s += 377) { at(A.main, s, f); expect(f.tx * f.ux + f.ty * f.uy + f.tz * f.uz).toBeCloseTo(0, 6); expect(Math.hypot(f.rx, f.ry, f.rz)).toBeCloseTo(1, 5); at(A.main, s + 1, g); expect(Math.hypot(g.x - f.x, g.y - f.y, g.z - f.z)).toBeLessThan(1.4); }
  });
  it('comes back together after the fork', () => { for (const s of SEEDS) { const A = arm(s), f = frame(), g = frame(), F = A.fork; for (const d of [F.a, F.b]) { at(A.main, d, f); at(A.alt, d, g); expect(Math.hypot(f.x - g.x, f.y - g.y, f.z - g.z)).toBeLessThan(5); } at(A.main, (F.a + F.b) / 2, f); at(A.alt, (F.a + F.b) / 2, g); expect(Math.hypot(f.x - g.x, f.y - g.y, f.z - g.z)).toBeGreaterThan(f.r + g.r); } });
  it('keeps the quick water inside, and in one piece', () => { for (const s of SEEDS) { const A = arm(s), p = { x: 0, y: 0 }, q = { x: 0, y: 0 }; for (const alt of [false, true]) for (let d = alt ? A.fork.a : 0; d < (alt ? A.fork.b : LONG) - STEP; d += STEP) { stream(A, alt, d, p); stream(A, alt, d + STEP, q); expect(Math.hypot(p.x, p.y)).toBeLessThan(take((alt ? A.alt : A.main).r, d) * 0.7); expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(45); } } });
  it('puts everything where there is water, and one wheel in the slow branch', () => {
    for (const s of SEEDS) { const A = arm(s); for (const t of A.things) { const T = t.alt ? A.alt : A.main; expect(t.s).toBeGreaterThan(0); expect(t.s).toBeLessThan(LONG); expect(Math.hypot(t.x, t.y)).toBeLessThan(take(T.r, t.s)); } const W = A.things.filter((t) => t.kind === 'wheel'); expect(W.length).toBe(1); expect(W[0]!.alt).toBe(!A.fork.quick); expect(A.glints.length).toBeGreaterThan(50); expect(A.glints.length).toBeLessThanOrEqual(160); }
  });
  it('always keeps the way back among the doors, and first', () => {
    const star = (n: number) => ({ star: { sx: n, sy: 0, sz: 0, n: 0, seed: n } as never, ly: n }), all = Array.from({ length: 30 }, (_, i) => star(i + 1)); const e = exits(all, '17,0,0,0'); expect(e).toHaveLength(5); expect(e[0]).toBe(all[16]); expect(new Set(e).size).toBe(5); expect(exits(all.slice(0, 2))).toHaveLength(2); expect(exits([])).toEqual([]);
  });
});
