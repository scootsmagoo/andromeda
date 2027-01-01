import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLARE, HOOP, LEGS, R, RUN, SHADES, TOWNS, WORTH, adrift, age, arches, at, beat, behind, blown, chase, course, front, scorch, shelter, sheltered, spentAt, verdict, winding } from '../src/game/wilds/nova/plan';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
describe('the Old Light', () => {
  it('has shelter behind everything it says is a shelter, and none in front', () => {
    for (const s of SHADES) { expect(sheltered(behind(s), SHADES, 20)).toBe(true); expect(sheltered(s.at.clone().multiplyScalar(0.8), [s])).toBe(false); expect(sheltered(s.at.clone().negate(), [s])).toBe(false); }
    const out = V(), p = at(0.3, 26e3), s = shelter(p, out); for (const q of SHADES) expect(out.distanceTo(p)).toBeLessThanOrEqual(behind(q).distanceTo(p) + 1e-6); expect(SHADES).toContain(s);
  });
  it('is never out of reach of a shelter in the time a flare gives', () => { const o = V(); for (const p of adrift(5)) { shelter(p, o); expect(o.distanceTo(p) / 1400).toBeLessThan(FLARE.warn + (p.length() - R) / FLARE.speed); } });
  it('throws a flare one way only, and only once it has given warning', () => {
    const f = { dir: V(1, 0, 0), t: FLARE.warn - 0.1, hit: false, big: 1 }; expect(front(f)).toBe(0); expect(scorch(f, V(2e4))).toBe(0);
    f.t = FLARE.warn + (2.2e4 - R) / FLARE.speed; expect(scorch(f, V(2e4))).toBe(1); expect(scorch(f, V(-2e4))).toBe(0); expect(scorch(f, V(0, 2e4))).toBe(0); expect(scorch(f, V(3e4))).toBe(0); expect(spentAt).toBeGreaterThan(FLARE.warn);
  });
  it('hangs its towns and boats clear of each other, of the shields and of the star', () => {
    const t = TOWNS.map((q) => at(q.angle, HOOP + LEGS)); t.forEach((p, i) => { t.slice(i + 1).forEach((q) => expect(p.distanceTo(q)).toBeGreaterThan(8000)); for (const s of SHADES) expect(p.distanceTo(s.at)).toBeGreaterThan(s.r + 500); });
    for (const seed of [1, 99, 12345]) { const b = adrift(seed); expect(b).toHaveLength(7); for (const p of b) { expect(p.length()).toBeGreaterThan(HOOP + 3000); for (const s of SHADES) if (s.moon) expect(p.distanceTo(s.at)).toBeGreaterThan(s.r + 300); } }
    // The way Toast is pulled out has nothing in it.
    for (let r = HOOP + LEGS; r < 27e3; r += 200) for (const s of SHADES) expect(at(TOWNS[1]!.angle, r).distanceTo(s.at)).toBeGreaterThan(s.r + 600);
  });
  it('has five arches, each with room under it, leading down to the lamp house', () => { const a = arches(); expect(a).toHaveLength(5); for (const g of a) { expect(g.gate.length() - R).toBeLessThan(g.high); expect(g.gate.length() - R).toBeGreaterThan(600); expect(g.go.length()).toBeCloseTo(1); } for (let i = 1; i < 5; i++) expect(a[i]!.gate.clone().sub(a[i - 1]!.gate).dot(a[i - 1]!.go)).toBeGreaterThan(0); });
  it('comes after those who run, and lets nobody go and nobody down', () => {
    expect(chase(0.5, 1000)).toBeLessThan(chase(0.5, 9000)); expect(chase(0, 5000)).toBeLessThan(chase(1, 5000));
    const run = (v: number) => { let s: number = RUN.from, f = s - 7200, low = 1e9, t = 0; while (s < RUN.to && t < 300) { const k = (s - RUN.from) / (RUN.to - RUN.from); f = Math.max(f + chase(k, s - f) / 30, s - 15e3); s += v / 30; t += 1 / 30; low = Math.min(low, s - f); if (low < 420) break; } return { low, t }; };
    const full = run(745 * 3.2); expect(full.low).toBeGreaterThan(1000); expect(full.t).toBeGreaterThan(60); expect(full.t).toBeLessThan(90); expect(run(745).low).toBeLessThan(420);
  });
  it('leaves the middle of the way open, and starts it where the convoy is', () => { const w = V(); expect(winding(RUN.from, w).length()).toBeCloseTo(RUN.from); for (const seed of [3, 77, 4242]) { const c = course(seed); expect(c.ribs.length).toBeGreaterThan(18); expect(c.lumps.filter((l) => l.kind === 'dust')).toHaveLength(5); for (const l of c.lumps) if (l.kind === 'dust') { winding(l.z, w); expect(Math.hypot(l.x - w.x, l.y - w.y)).toBeGreaterThan(l.r + 900); } } });
  it('counts up what was done, gets older and beats faster', () => { const all = Object.values(WORTH).reduce((a, b) => a + b, 0); expect(verdict(all)).not.toBe(verdict(0)); expect(age(0)).toBe(0); expect(age(5)).toBe(1); for (let i = 1; i < 6; i++) expect(beat(age(i))).toBeLessThan(beat(age(i - 1))); expect(beat(1)).toBeGreaterThan(0.5); });
  it('throws small things further than big ones', () => { expect(blown(500, 12, 2700)).toBeGreaterThan(blown(2000, 12, 2700)); expect(blown(500, 12, 2700)).toBeGreaterThan(blown(500, 600, 2700) * 5); expect(blown(9000, 12, 2700)).toBe(0); });
});
