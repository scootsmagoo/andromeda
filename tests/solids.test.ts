import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { crystal, rock, tree } from '../src/render/flora';
import type { PlanetBody } from '../src/render/planet';
import { GroundFooting } from '../src/game/footing';
import { standing } from '../src/game/solids';
import { Spans } from '../src/game/spans';
import { Walker } from '../src/game/walker';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = 60e3;
type Put = { g: THREE.BufferGeometry; height: number; at: [number, number][]; s: number; sy?: number };
/** A patch of world round the north pole: x and z are metres along the ground, and `hill` is how high it is. */
function world(puts: Put[], hill: (x: number, z: number) => number = () => 0) {
  const group = new THREE.Group(), g = new THREE.Group(); g.position.set(0, R, 0); g.userData.scatter = true; group.add(g);
  for (const p of puts) {
    const m = new THREE.InstancedMesh(p.g, new THREE.MeshBasicMaterial(), p.at.length); m.userData.kit = { near: p.g, shadow: true, height: p.height };
    p.at.forEach(([x, z], i) => { const d = V(x, R, z).normalize(), h = hill(x, z), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i * 1.7)); m.setMatrixAt(i, new THREE.Matrix4().compose(d.multiplyScalar(R + h).sub(g.position), q, V(p.s, p.sy ?? p.s, p.s))); });
    m.boundingSphere = new THREE.Sphere(V(), 400); g.add(m);
  }
  const body = { group, pos: V(), quat: new THREE.Quaternion(), def: { radius: R, gravity: 9, ocean: null }, view: { wave: 0 }, heightAt: (d: THREE.Vector3) => hill((d.x / d.y) * R, (d.z / d.y) * R), toLocal: (w: THREE.Vector3, o: THREE.Vector3) => o.copy(w) } as unknown as PlanetBody;
  const S = standing(body), on = new GroundFooting(body, () => null, (p, r) => S.collide(p, r), () => null, S), w = new Walker(on);
  const go = (x: number, z: number, dx: number, dz: number, h = 0) => { w.enter(V(x, R, z).setLength(R + hill(x, z)), V(dx, 0, dz)); if (h) on.setHeight(w.pos, hill(x, z) + h); return w; };
  const run = (secs: number, o: Partial<Parameters<Walker['update']>[1]> = {}, dt = 1 / 60, each?: () => void) => { for (let t = 0; t < secs; t += dt) { w.update(dt, { lookX: 0, lookY: 0, x: 0, z: 1, sprint: false, jump: false, jet: false, ...o }); each?.(); } };
  return { S, on, w, go, run, body, group, h: () => w.pos.length() - R };
}
const pine = () => tree(0, 12, [0, 1, 0], [0, 1, 0], [1, 1, 1], 0, 5, false), boulder = () => rock(7, 6);

describe('columns out of triangles', () => {
  const S = new Spans([-4, 0, -4], [4, 4, 4], 0.2);
  // A table: a top a metre and a half up on one leg, and a ramp beside it.
  const quad = (a: number[], b: number[], c: number[], d: number[]) => { S.tri(a[0]!, a[1]!, a[2]!, b[0]!, b[1]!, b[2]!, c[0]!, c[1]!, c[2]!); S.tri(a[0]!, a[1]!, a[2]!, c[0]!, c[1]!, c[2]!, d[0]!, d[1]!, d[2]!); };
  quad([-2, 2.5, -2], [2, 2.5, -2], [2, 2.5, 2], [-2, 2.5, 2]); quad([-0.1, 0, 0], [0.1, 0, 0], [0.1, 2.5, 0], [-0.1, 2.5, 0]); quad([2.1, 0, -1], [2.1, 0, 1], [3.8, 2.4, 1], [3.8, 2.4, -1]);
  it('can be walked under, and not through the leg', () => { expect(S.shove(1, 0, 1, 0.4)).toBeNull(); const to = S.shove(0.2, 0, 0.1, 0.4)!; expect(Math.hypot(...to)).toBeGreaterThan(0.38); });
  it('has a top and an underside', () => { expect(S.floor(1, 2.6, 1)).toBeCloseTo(2.5, 0); expect(S.floor(1, 0, 1)).toBe(-Infinity); expect(S.ceiling(1, 0, 1)).toBeCloseTo(2.5, 0); expect(S.ceiling(1, 2.6, 1)).toBe(Infinity); });
  it('has a slope to go up', () => { let y = 0; for (let x = 2.2; x < 3.75; x += 0.05) y = Math.max(y, S.floor(x, y, 0)); expect(y).toBeGreaterThan(2); });
});

describe('walking into things', () => {
  it('stops at a tree at any speed, and goes round it', () => {
    for (const o of [{}, { sprint: true }]) for (const dt of [1 / 60, 1 / 10]) {
      const W = world([{ g: pine(), height: 16.8, at: [[0, 10]], s: 1 }]); W.go(0.05, 0, 0, 1); let near = 9;
      W.run(6, o, dt, () => { near = Math.min(near, Math.hypot(W.w.pos.x, W.w.pos.z - 10)); });
      expect(near).toBeGreaterThan(0.6); expect(W.w.pos.z).toBeGreaterThan(o.sprint ? 20 : 12);
    }
  });
  it('stops at a boulder, from every side, and stands on it when put there', () => {
    const W = world([{ g: boulder(), height: 6, at: [[0, 0]], s: 3 }]), top = W.S.floor(V(0, R + 2.5, 0)); expect(top).toBeGreaterThan(1.5);
    for (let i = 0; i < 12; i++) { const a = i * 0.52, x = Math.cos(a), z = Math.sin(a); W.go(x * 8 + z * 0.4, z * 8 - x * 0.4, -x, -z); let high = 0, near = 9; W.run(1.6, {}, 1 / 60, () => { high = Math.max(high, W.h()); near = Math.min(near, Math.hypot(W.w.pos.x, W.w.pos.z)); }); expect(high).toBeLessThan(0.9); expect(near).toBeGreaterThan(1.5); }
    W.go(0, 0, 0, 1, 3.5); W.run(1, { z: 0 }); expect(W.h()).toBeGreaterThan(1.2); expect(W.w.grounded).toBe(true);
  });
  it('steps over a small one', () => { const W = world([{ g: boulder(), height: 6, at: [[0, 4]], s: 0.45 }]); W.go(0, 0, 0, 1); W.run(2); expect(W.w.pos.z).toBeGreaterThan(8); expect(Math.abs(W.w.pos.x)).toBeLessThan(0.3); });
  it('cannot be thrown through one', () => { const W = world([{ g: boulder(), height: 6, at: [[0, 9]], s: 4 }]); W.go(0, 0, 0, 1); W.w.shove(V(0, 1.2, 38), 1); let z = 0; W.run(0.8, { z: 0 }, 1 / 20, () => { if (W.h() < 1) z = Math.max(z, W.w.pos.z); }); expect(z).toBeLessThan(7); });
  it('gets out of a crystal it has been put in', () => { const W = world([{ g: crystal(3), height: 8, at: [[0, 0]], s: 4 }, { g: boulder(), height: 6, at: [[1.5, 0], [-1.5, 0.4], [0, 1.6], [0.2, -1.6]], s: 2.2 }]); W.go(0, 0, 0, 1); W.run(6, {}); expect(Math.hypot(W.w.pos.x, W.w.pos.z)).toBeGreaterThan(2); });
  it('is stopped by whatever else has been said to be there', () => { const W = world([]); W.S.extra.push((p, r) => { const dx = p.x, dz = p.z - 5, d = Math.hypot(dx, dz); if (d < 1 + r) { p.x += (dx / d) * (1 + r - d); p.z += (dz / d) * (1 + r - d); } }); W.go(0.001, 0, 0, 1); W.run(1); expect(W.w.pos.z).toBeLessThan(3.7); });
});

describe('slopes', () => {
  const ramp = (k: number) => (x: number, z: number) => (z < 0 ? 0 : Math.min(z * k, 40)) + 0 * x;
  it('goes up a hill and not up a cliff', () => {
    const A = world([], ramp(0.7)); A.go(0, -2, 0, 1); A.run(5); expect(A.h()).toBeGreaterThan(8);
    for (const k of [1.6, 2.5, 6]) for (const sprint of [false, true]) { const B = world([], ramp(k)); B.go(0, -2, 0, 1); B.run(5, { sprint }); expect(B.h()).toBeLessThan(1.6); }
  });
  it('cannot be hopped up either, but a jetpack will do it', () => {
    const B = world([], ramp(2)); B.go(0, -2, 0, 1); for (let i = 0; i < 12; i++) { B.run(0.02, { jump: true }); B.run(0.7); } expect(B.h()).toBeLessThan(4);
    B.go(0, -2, 0, 1); B.run(0.02, { jump: true }); B.run(3.3, { jet: true }); expect(B.h()).toBeGreaterThan(9);
  });
  it('slides down slowly and comes to rest', () => { const B = world([], ramp(2)); B.go(0, 10, 1, 0); B.run(0.5, { z: 0 }); expect(B.h()).toBeLessThan(20); expect(B.w.vel.length()).toBeLessThan(5); B.run(12, { z: 0 }); expect(B.h()).toBeLessThan(0.3); expect(B.w.vel.length()).toBeLessThan(0.1); });
});

describe('shots', () => {
  it('meet trees and stones, and miss what they miss', () => {
    const W = world([{ g: pine(), height: 16.8, at: [[0, 30]], s: 1 }, { g: boulder(), height: 6, at: [[10, 30]], s: 3 }]), from = V(0, R + 1.5, 0);
    const d = W.S.cast(from, V(0, 0, 1), 80); expect(d).toBeGreaterThan(29); expect(d).toBeLessThan(30.1);
    expect(W.S.cast(V(1, R + 1.5, 0), V(0, 0, 1), 80)).toBe(80); const e = W.S.cast(V(10, R + 1, 0), V(0, 0, 1), 80); expect(e).toBeGreaterThan(26); expect(e).toBeLessThan(29);
    W.S.fell({ mesh: W.S.list(V(0, R, 30), 2)[0]!.mesh, i: 0, at: V(0, R, 30) }, V(0, 0, 1)); expect(W.S.cast(from, V(0, 0, 1), 80)).toBe(80);
  });
});

it('costs next to nothing in a forest', () => {
  const at: [number, number][] = [], g = pine(); for (let i = 0; i < 3000; i++) at.push([((i * 73) % 1000) / 1000 * 230 - 115, ((i * 379) % 997) / 997 * 230 - 115]);
  const W = world([{ g, height: 16.8, at, s: 1 }]); W.go(0, -60, 0.3, 1); W.run(1); const t = performance.now(), p = V(), q = new THREE.Quaternion(); let n = 0;
  W.run(10, { sprint: true }, 1 / 60, () => { W.w.camera(p, q, 1 / 60); n++; }); const ms = (performance.now() - t) / n; console.log(`${ms.toFixed(4)} ms a frame`); expect(ms).toBeLessThan(0.4);
});
