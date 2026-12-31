import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Rng } from '../src/core/rng';
import type { Foe } from '../src/game/combat';
import { chain } from '../src/game/wilds/storm/arc';
import { along } from '../src/game/wilds/storm/weather';
import { crook } from '../src/render/wilds/storm-bolts';
import { volumePixels } from '../src/render/pixels';
import { Shape } from '../src/render/wilds/storm-field';

const noise = volumePixels(), sun = { x: 0.6, y: 0.5, z: 0.62 };
describe('the shape of a storm', () => {
  const all = [1, 2, 3, 4].map((s) => new Shape(s * 7919, s, sun, noise, 0.5)); beforeAll(() => { for (const q of all) for (const _ of q.build()) void _; });
  it('has nothing in it that is not a number', () => { for (const q of all) for (const a of [q.s, q.sun, q.open, q.murk]) expect(a.every(Number.isFinite)).toBe(true); });
  it('has a clear eye, clear buoys, and a way in between them', () => {
    for (const q of all) {
      for (let a = 0; a < 6.3; a += 0.4) expect(q.depth({ x: Math.cos(a) * 7.6, y: 2, z: Math.sin(a) * 7.6 })).toBeLessThan(-1); for (const r of q.rods) expect(q.depth(r)).toBeLessThan(-1);
      for (let i = 0; i < 3; i++) { const a = q.rods[i]!, b = q.rods[i + 1]!; let thick = 0; for (let t = 0; t <= 1; t += 0.05) if (q.depth({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }) > 0.6) thick++; expect(thick).toBeLessThan(6); }
    }
  });
  it('keeps its wall shut until it is opened', () => {
    for (const q of all) { const { a, b } = q.door, m = { x: a.x * 0.45 + b.x * 0.55, y: 1, z: a.z * 0.45 + b.z * 0.55 }; q.ajar = 0; expect(q.depth(m)).toBeGreaterThan(0.5); q.ajar = 1; expect(q.depth(m)).toBeLessThan(0); q.ajar = 0; }
  });
  it('is dark in the middle of a cloud and bright outside', () => { for (const q of all) { expect(q.sunAt({ x: 0, y: 49, z: 0 })).toBeGreaterThan(0.6); expect(q.sunAt({ x: 14.5 * Math.cos(9), y: -4, z: 14.5 * Math.sin(9) })).toBeLessThan(0.4); } });
});
describe('lightning', () => {
  const foe = (id: string, x: number, z: number, hull = 1): Foe => ({ id, pos: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), radius: 10, side: 1, name: id, kind: '', hull, hullMax: 1, shield: 0, shieldMax: 0, hostile: true });
  it('goes to the nearest, then from that one to the next, and never twice to the same', () => {
    const l = chain(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), [foe('c', 0, -3000), foe('a', 0, -1000), foe('dead', 0, -500, 0), foe('b', 200, -2000), foe('far', 0, -9000)], 1500, 1500, 6);
    expect(l.map((f) => f.id)).toEqual(['a', 'b', 'c']);
  });
  it('would sooner go ahead than behind, and says so when there is nobody', () => { const at = new THREE.Vector3(), on = new THREE.Vector3(0, 0, -1); expect(chain(at, on, [foe('behind', 0, 1000), foe('ahead', 0, -1100)], 4000, 1, 1)[0]!.id).toBe('ahead'); expect(chain(at, on, [foe('x', 0, 9000)], 4000, 1, 1)).toEqual([]); });
  it('gets from one end to the other in one piece, within its room', () => {
    const a = new THREE.Vector3(0, 0, 0), b = new THREE.Vector3(9000, 200, -40), segs: [THREE.Vector3, THREE.Vector3, number][] = []; crook(new Rng(3), a, b, 1, 1, (p, q, _w0, _w1, _t0, _t1, arm) => segs.push([p.clone(), q.clone(), arm]), 340);
    expect(segs.length).toBeGreaterThan(20); expect(segs.length).toBeLessThanOrEqual(340); const main = segs.filter((s) => s[2] < 0.5); expect(main[0]![0].distanceTo(a)).toBeLessThan(1); expect(main[main.length - 1]![1].distanceTo(b)).toBeLessThan(1);
    for (const [p, q] of segs) expect(Number.isFinite(p.x + p.y + p.z + q.x + q.y + q.z)).toBe(true);
  });
  it('knows how far along a line something is, even if the line has no length', () => { const o = new THREE.Vector3(); expect(along(new THREE.Vector3(), new THREE.Vector3(10, 0, 0), new THREE.Vector3(4, 3, 0), o)).toBeCloseTo(0.4); expect(o.x).toBeCloseTo(4); expect(along(o, o, new THREE.Vector3(), new THREE.Vector3())).toBe(0); });
});
