import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rock, tree } from '../src/render/flora';
import type { PlanetBody } from '../src/render/planet';
import { standing } from '../src/game/solids';
import { Treetops, type TreetopHooks } from '../src/game/treetops';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = 60e3, HULL = [[0, -0.62, 0.17], [0, -0.1, 0.26], [0, 0.5, 0.24], [0.48, 0.25, 0.13], [-0.48, 0.25, 0.13]] as const;
/** One thing at the north pole, and a ship of ten metres' radius. */
function world(g: THREE.BufferGeometry | null, height: number, s = 1) {
  const group = new THREE.Group(), P = new THREE.Group(); P.position.set(0, R, 0); P.userData.scatter = true; group.add(P);
  if (g) { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 1); m.userData.kit = { near: g, shadow: true, height }; m.setMatrixAt(0, new THREE.Matrix4().makeScale(s, s, s)); m.boundingSphere = new THREE.Sphere(V(), 400); P.add(m); }
  const body = { group, pos: V(), quat: new THREE.Quaternion(), terrain: {}, def: { radius: R }, heightAt: () => 0, toLocal: (p: THREE.Vector3, o: THREE.Vector3) => o.copy(p) } as unknown as PlanetBody, S = standing(body);
  const f = { attached: body, clear: 5, mode: 'fly', berth: null, perf: { radius: 10 }, pos: V(), vel: V(), quat: new THREE.Quaternion(), shake: 0 }, log = { hurt: 0, lost: '' }, quiet = new Proxy({}, { get: () => () => 0 });
  const T = new Treetops({ world: null, flight: f, audio: quiet, hull: HULL, whole: () => 200, left: () => 200 - log.hurt, untouchable: () => false, hurt: (n: number) => { log.hurt += n; }, lost: (w: string) => { log.lost = w; }, touch: 25, fatal: 45 } as unknown as TreetopHooks);
  const fly = (v: number, up: number, secs = 3, dt = 1 / 60) => { f.pos.set(0, R + up, 40); f.vel.set(0, 0, -v); for (let t = 0; t < secs && !log.lost; t += dt) { S.update(dt, null); const from = f.pos.clone(); f.pos.addScaledVector(f.vel, dt); T.fly(from, dt); } };
  const downs = () => ((P.children[0] as THREE.InstancedMesh | undefined)?.userData.down as Set<number> | undefined)?.size ?? 0;
  return { S, f, T, log, fly, downs, m: P.children[0] as THREE.InstancedMesh };
}
const pine = () => tree(0, 12, [0, 1, 0], [0, 1, 0], [1, 1, 1], 0, 5, false), boulder = () => rock(7, 6);

describe('flying low', () => {
  it('goes through a tree and is sorry', () => { const W = world(pine(), 16.8); W.fly(40, 6); expect(W.downs()).toBe(1); expect(W.f.pos.z).toBeLessThan(-40); expect(W.log.hurt).toBeGreaterThan(0); expect(W.log.hurt).toBeLessThan(20); });
  it('goes over one it is higher than', () => { const W = world(pine(), 16.8); W.fly(40, 40); expect(W.downs()).toBe(0); expect(W.log.hurt).toBe(0); });
  it('does not go through a boulder, however long a frame is', () => { for (const dt of [1 / 60, 1 / 8]) for (const v of [14, 30]) { const W = world(boulder(), 6, 9); let deep = 9; W.fly(v, 3, 2.5, dt); deep = W.f.pos.z; expect(W.log.hurt).toBeGreaterThan(0); expect(W.log.lost).toBe(''); expect(deep > 0 || W.f.pos.y > R + 6 || Math.abs(W.f.pos.x) > 6).toBe(true); } });
  it('is the end at full tilt', () => { const W = world(boulder(), 6, 9); W.fly(90, 3); expect(W.log.lost).toBe('rock'); });
  it('stops at walls that are only known by asking', () => { const W = world(null, 0); W.S.field = { blocked: (p) => Math.abs(p.z) < 3 && Math.abs(p.x) < 12 && p.y < R + 12, floor: () => -Infinity }; W.fly(20, 5); expect(W.f.pos.z).toBeGreaterThan(3); expect(W.log.hurt).toBeGreaterThan(1); });
  it('presses a stone flat and a tree over when it lands on them', () => {
    const A = world(boulder(), 6, 2.5); A.f.mode = 'landed'; A.f.pos.set(0, R + 3, 1); A.S.update(0.1, null); const h = A.S.list(V(0, R, 0), 5)[0]!; expect(h.h).toBeGreaterThan(1); A.T.settle(1); expect(A.S.floor(V(0, R + 1.2, 0))).toBeLessThan(0.9);
    const B = world(pine(), 16.8); B.f.mode = 'landing'; B.f.pos.set(0, R + 9, 1); B.S.update(0.1, null); B.T.settle(1); expect(B.downs()).toBe(1);
  });
});
