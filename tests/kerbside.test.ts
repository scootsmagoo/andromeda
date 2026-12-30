import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Body, Crash } from '../src/game/crash';
import { Kerbside, Patch, isThing, things } from '../src/game/kerbside';
import { CityLayout, roadHalf } from '../src/universe/citylayout';
import { capitalStars } from '../src/universe/civ';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const L = new CityLayout(new Terrain(generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!), 'brass'), r = new Rng(3);
const block = () => { for (;;) { const o = L.block(r.int(0, 5), r.int(20, L.N - 20), r.int(20, L.N - 20)); if (o?.kind === 'built') return o; } };
/** The middle of the road beside a block, planet axes. */
const road = (o: ReturnType<typeof block>, z: number) => { const d = L.at(o, -o.lu / 2, z, [0, 0, 0]); return new THREE.Vector3(...d).multiplyScalar(L.R + L.terrain.height(...d)); };

describe('what stands beside the road', () => {
  it('goes to a patch and back', () => {
    const p = new Patch(), a = new THREE.Vector3(3e5, -2e5, 4e5), b = new THREE.Vector3(3e5 + 40, -2e5 + 9, 4e5 - 31), l = new THREE.Vector3();
    p.lay(a); p.to(b, l);
    expect(p.out(l, new THREE.Vector3()).distanceTo(b)).toBeLessThan(1e-6);
    expect(p.dir(new THREE.Vector3(1, 2, 3), l).length()).toBeCloseTo(Math.hypot(1, 2, 3), 9);
    expect(p.dir(b.clone().sub(a), l).distanceTo(b.clone().sub(a).applyQuaternion(p.q))).toBeLessThan(1e-9);
  });
  it('has every outline the right way round, and nothing in the road but what belongs there', () => {
    for (let k = 0; k < 30; k++) {
      const o = block(), p = new Patch(); p.lay(road(o, 0));
      const all = new Kerbside(p, L).of(o);
      expect(all.length).toBeGreaterThan(20);
      for (const s of all) {
        let area = 0; const n = s.pts.length / 2;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += s.pts[i * 2]! * s.pts[j * 2 + 1]! - s.pts[j * 2]! * s.pts[i * 2 + 1]!; }
        expect(area).toBeGreaterThan(0);
        expect(s.y1).toBeGreaterThan(s.y0);
      }
      for (const t of things(L, o)) { const ax = o.lu / 2 - Math.abs(t.f.x), az = o.lv / 2 - Math.abs(t.f.z); expect(Math.max(ax - roadHalf(o.cx + (t.f.x > 0 ? 1 : 0)), az - roadHalf(o.cy + (t.f.z > 0 ? 1 : 0)))).toBeGreaterThan(0); }
    }
  });
  it('agrees with the walls that people walk into', () => {
    let seen = 0;
    for (let k = 0; k < 40; k++) {
      const o = block(), p = new Patch(); p.lay(road(o, 0));
      const all = new Kerbside(p, L).of(o).filter((s) => !isThing(s.ref) && s.y0 < 1 && s.y1 > 4);
      for (const s of all) {
        // Just outside one side a foot of room is free, and just inside it is not, whatever else is about.
        const v = s.ref as (typeof o.vols)[number]; if (v.n !== 4) continue;
        const d = L.at(o, v.x, v.z, [0, 0, 0]), q = new THREE.Vector3(...d).multiplyScalar(L.R + o.ground + 0.5), was = q.clone();
        L.collide(q, 0.1, o.ground + 0.5); expect(q.distanceTo(was)).toBeGreaterThan(0.5);
        const at = p.to(was, new THREE.Vector3()); expect(Math.hypot(at.x - s.x, at.z - s.z)).toBeLessThan(0.15); seen++;
      }
    }
    expect(seen).toBeGreaterThan(40);
  });
  it('stops a car at the shop fronts, wherever it turns off the road', () => {
    for (let k = 0; k < 60; k++) {
      const o = block(), p = new Patch(), from = road(o, r.range(-40, 40)); p.lay(from);
      const K = new Kerbside(p, L), w = new Crash(), b = w.add(new Body(1.05, 0.65, 2.6, 1200)); b.upright = true;
      w.near = (q, reach, out) => K.near(q.x, q.y, q.z, reach, out);
      const way = p.dir(new THREE.Vector3(...o.eu), new THREE.Vector3()), a = r.range(-0.6, 0.6);
      b.y = 0.9; b.face(way.x, way.z); b.vx = (way.x * Math.cos(a) - way.z * Math.sin(a)) * 60; b.vz = (way.z * Math.cos(a) + way.x * Math.sin(a)) * 60;
      for (let i = 0; i < 60; i++) {
        w.step(1 / 30);
        const c = p.out(new THREE.Vector3(b.x, b.y, b.z), new THREE.Vector3()), was = c.clone();
        L.collide(c, 0.05, c.length() - L.R - 0.3);
        // Its middle is never inside anything that a person could not be inside, unless it has just knocked that down.
        if (c.distanceTo(was) > 0.15) expect([o, L.block(o.face, o.cx - 1, o.cy)!].flatMap((q) => K.of(q)).some((s) => s.gone && Math.hypot(s.x - b.x, s.z - b.z) < s.r + 0.3)).toBe(true);
      }
    }
  });
});
