import { describe, expect, it } from 'vitest';
import { Body, Crash, inside, outline, solid, type Solid, type Touch } from '../src/game/crash';
import { Rng } from '../src/core/rng';

const car = (upright = true) => { const b = new Body(1.05, 0.65, 2.6, 1200); b.upright = upright; b.y = 0.75; return b; };
const world = (...solids: Solid[]) => { const w = new Crash(); w.near = (b, r, out) => { for (const s of solids) if (Math.hypot(s.x - b.x, s.z - b.z) < s.r + r) out.push(s); }; return w; };
/** How far any corner of a body is inside a convex outline. */
const deep = (b: Body, s: Solid) => {
  let worst = 0;
  for (let i = 0; i < b.n; i++) {
    const x = b.x + b.hull[i * 2]! - s.x, z = b.z + b.hull[i * 2 + 1]! - s.z, n = s.pts.length / 2;
    let d = Infinity;
    for (let k = 0; k < n; k++) { const j = (k + 1) % n, ux = s.pts[j * 2]! - s.pts[k * 2]!, uz = s.pts[j * 2 + 1]! - s.pts[k * 2 + 1]!, l = Math.hypot(ux, uz); d = Math.min(d, -((x - s.pts[k * 2]!) * uz - (z - s.pts[k * 2 + 1]!) * ux) / l); }
    worst = Math.max(worst, d);
  }
  return worst;
};

describe('things that run into each other', () => {
  it('never goes through a thin wall, however fast', () => {
    for (const v of [5, 36, 62, 145, 200]) for (const dt of [1 / 120, 1 / 60, 1 / 30, 1 / 20]) {
      const s = solid(0, 30, 0, 40, outline(4, 20, 0.15)), w = world(s), b = w.add(car());
      b.vz = v;
      for (let t = 0; t < 7; t += dt) { w.step(dt); expect(b.z + 2.6).toBeLessThan(30.0); }
      expect(b.vz).toBeLessThan(0.01);
    }
  });
  it('keeps every corner out of houses of any shape', () => {
    const r = new Rng(5);
    for (let k = 0; k < 160; k++) {
      const s = solid(r.range(-3, 3), 24, -1, 30, outline(r.pick([4, 6, 8, 20]), r.range(3, 12), r.range(3, 12))), w = world(s), b = w.add(car()), a = r.range(0, 6.28);
      b.face(Math.sin(a), Math.cos(a)); b.vz = r.range(10, 145); b.vx = r.range(-20, 20); b.wy = r.range(-3, 3);
      for (let i = 0; i < 90; i++) { w.step(1 / 60); expect(deep(b, s)).toBeLessThan(0.02); }
    }
  });
  it('bounces off square on, and spins off a corner', () => {
    const s = solid(0, 30, 0, 40, outline(4, 20, 1)), w = world(s), b = w.add(car());
    b.vz = 30;
    for (let i = 0; i < 90; i++) w.step(1 / 60);
    expect(b.vz).toBeLessThan(-2); expect(Math.abs(b.wy)).toBeLessThan(0.05);
    const q = solid(5.2, 30, 0, 40, outline(4, 4.6, 1)), w2 = world(q), c = w2.add(car());
    c.vz = 30;
    for (let i = 0; i < 70; i++) w2.step(1 / 60);
    expect(Math.abs(c.wy)).toBeGreaterThan(0.5); expect(c.z).toBeGreaterThan(20);
  });
  it('scrapes along a wall without stopping', () => {
    const s = solid(9, 0, 0, 40, outline(4, 7, 400)), w = world(s), b = w.add(car());
    let slid = 0; w.onTouch = (t: Touch) => { slid = Math.max(slid, t.slide); };
    b.face(0.12, 1); b.vz = 40; b.vx = 5;
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(b.vz).toBeGreaterThan(28); expect(slid).toBeGreaterThan(20);
  });
  it('never makes energy out of nothing', () => {
    const r = new Rng(9);
    for (let k = 0; k < 40; k++) {
      const walls = [solid(0, 40, 0, 40, outline(4, 60, 2)), solid(0, -40, 0, 40, outline(6, 60, 2)), solid(40, 0, 0, 40, outline(4, 2, 60)), solid(-40, 0, 0, 40, outline(8, 5, 60))], w = world(...walls);
      for (let i = 0; i < 7; i++) { const b = w.add(car(i % 3 === 0)); b.place(r.range(-30, 30), i % 3 ? r.range(0.8, 9) : 0.75, r.range(-30, 30)); if (!b.upright) b.turn(r.next(), r.next(), r.next(), r.next()); b.vx = r.range(-60, 60); b.vz = r.range(-60, 60); b.wy = r.range(-4, 4); if (!b.upright) b.wx = r.range(-4, 4); }
      const total = () => w.bodies.reduce((e, b) => e + b.energy + (b.upright ? 0 : b.mass * 9.8 * b.y), 0);
      let had = total(), first = had;
      for (let i = 0; i < 240; i++) { w.step(1 / 60); const e = total(); expect(e).toBeLessThan(had + first * 0.004); had = Math.min(had, e); }
      expect(had).toBeLessThan(first);
    }
  });
  it('shoves a parked car, which slides, turns and comes to rest', () => {
    const w = world(), a = w.add(car()), b = w.add(car(false));
    b.place(0.7, 0.65, 14); b.awake = false; b.face(1, 0.2);
    a.vz = 30;
    let force = 0; w.onTouch = (t) => { if (t.b) force = Math.max(force, t.v); };
    for (let i = 0; i < 20; i++) w.step(1 / 60);
    expect(force).toBeGreaterThan(25); expect(b.vz).toBeGreaterThan(8); expect(a.vz).toBeLessThan(24);
    a.vx = a.vz = a.wy = 0;
    for (let i = 0; i < 900 && b.awake; i++) w.step(1 / 60);
    expect(b.awake).toBe(false); expect(b.z).toBeGreaterThan(18);
    expect(b.y + b.lo).toBeGreaterThan(-0.05); expect(b.y + b.lo).toBeLessThan(0.05);
  });
  it('lets a car dropped from a height tumble and lie still', () => {
    const w = world(), b = w.add(car(false));
    b.place(0, 60, 0); b.vx = 25; b.wx = 2; b.wz = 1;
    for (let i = 0; i < 1500 && b.awake; i++) { w.step(1 / 60); expect(b.y + b.lo).toBeGreaterThan(-0.4); }
    expect(b.awake).toBe(false);
  });
  it('knocks down what is light and stops at what is not', () => {
    const post = solid(0, 20, 0, 6, outline(8, 0.12, 0.12), { snap: 5, mass: 120 }), w = world(post), b = w.add(car());
    let broke = 0; w.onTouch = (t) => { if (t.broke) broke++; };
    b.vz = 25;
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(broke).toBe(1); expect(post.gone).toBe(true); expect(b.vz).toBeGreaterThan(20); expect(b.vz).toBeLessThan(25);
    const again = solid(0, 20, 0, 6, outline(8, 0.12, 0.12), { snap: 5, mass: 120 }), w2 = world(again), c = w2.add(car());
    c.vz = 3;
    for (let i = 0; i < 400; i++) w2.step(1 / 60);
    expect(again.gone).toBe(false); expect(c.z).toBeLessThan(17.3);
  });
  it('goes under what is high and over what is low', () => {
    const arch = solid(0, 20, 5, 9, outline(4, 10, 2)), kerb = solid(0, 40, 0, 0.15, outline(4, 10, 2)), w = world(arch, kerb), b = w.add(car());
    b.vz = 30;
    for (let i = 0; i < 120; i++) w.step(1 / 60);
    expect(b.z).toBeGreaterThan(55);
  });
  it('knows when somebody is standing in it', () => {
    const b = car(), o = { nx: 0, nz: 0, d: 0 };
    expect(inside(b, 1.2, 0, 0.35, o)).toBe(true); expect(o.nx).toBeCloseTo(1); expect(o.d).toBeCloseTo(0.2);
    expect(inside(b, 1.6, 0, 0.35, o)).toBe(false);
  });
});
