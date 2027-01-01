import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Trail, Watch, off, order, reached } from '../src/game/wilds/swarm/lead';
import { TUNE } from '../src/game/wilds/swarm/voice';
import { DOOR, FIGURES, ROAD, type FigureId } from '../src/render/wilds/swarm-figures';
import { BONES, calmMood, pose, rigs } from '../src/render/wilds/swarm-rig';
import { bond, fill } from '../src/render/wilds/swarm-sculpt';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ids = Object.keys(FIGURES) as FigureId[];

describe('the murmuration', () => {
  it('puts two bones and a share in one number, and gets them out again', () => {
    for (const [a, b, k] of [[0, 1, 0], [23, 22, 1], [7, 7, 0.5], [12, 3, 0.25]] as const) { const c = Math.fround(bond(a, b, k)), n = Math.floor(c + 0.0005); expect([Math.floor(n / 32), n % 32]).toEqual([a, b]); expect((c - n) / 0.98).toBeCloseTo(k, 3); }
  });
  it('finds everybody a place in every figure, on bones that there are', () => {
    for (const id of ids) { const many = 600, s = fill(FIGURES[id].mould(), many, 7), joints = FIGURES[id].joints.length; expect(joints, id).toBeLessThanOrEqual(BONES); for (let i = 0; i < many * 4; i++) { expect(Number.isFinite(s.A[i]!) && Number.isFinite(s.B[i]!), id).toBe(true); } for (let i = 0; i < many; i++) { const n = Math.floor(s.A[i * 4 + 3]! + 0.0005); expect(Math.floor(n / 32), id).toBeLessThan(joints); expect(n % 32, id).toBeLessThan(joints); } }
  });
  it('makes the same figure of the same number', () => { const a = fill(FIGURES.bird.mould(), 300, 3), b = fill(FIGURES.bird.mould(), 300, 3); expect(a.A).toEqual(b.A); });
  it('never poses a bone into nowhere, whatever it is asked', () => {
    const R = rigs(); for (const id of ids) for (let i = 0; i < 12; i++) { const m = calmMood(); for (const k of Object.keys(m) as (keyof typeof m)[]) m[k] = (i * 0.37 + k.length * 0.21) % 1.2; for (const q of pose(id, R.get(id)!, m, i * 3.1)) expect(q.elements.every(Number.isFinite), id).toBe(true); }
  });
  it('has a road of seven stars and a door a ship can get through', () => { expect(ROAD).toHaveLength(7); for (let i = 1; i < 7; i++) expect(Math.hypot(...ROAD[i]!.map((x, j) => x - ROAD[i - 1]![j]!))).toBeGreaterThan(1.5); expect(DOOR.w * 1000).toBeGreaterThan(800); });
  it('remembers the way it has come', () => { const t = new Trail(40, 50); for (let x = 0; x <= 1000; x += 10) t.feed(V(x)); const o = V(); expect(t.back(V(1000), 300, o).x).toBeCloseTo(700, 0); expect(t.back(V(1000), 1e4, o).x).toBeLessThan(0); t.lay(V(5), V(0, 0, 1)); expect(t.back(V(5), 200, o).z).toBeCloseTo(-200, 3); });
  it('knows a loop from a straight line', () => {
    const a = new Watch(), b = new Watch(); for (let i = 0; i <= 80; i++) { const t = (i / 80) * 6.4; a.see(V(Math.cos(t) * 1500, Math.sin(t) * 1500)); b.see(V(i * 200)); } expect(a.enough).toBe(true); expect(b.enough).toBe(false);
    const out = a.fit(24, 9000, Array.from({ length: 24 }, () => V())), xs = out.map((p) => p.x); expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(9000, -2.5); expect(() => b.fit(24, 9000, out)).not.toThrow();
  });
  it('goes through them from one to the next, the one in the sights first, and leaves the dead and the distant', () => {
    const f = (x: number, z: number, hull = 10) => ({ pos: V(x, 0, z), hull }), A = f(0, -500), B = f(0, -900), C = f(100, -1200), dead = f(0, -600, 0), far = f(0, -9000); expect(order(V(), V(0, 0, -1), [far, C, dead, B, A], null, 5000, 5)).toEqual([A, B, C]); expect(order(V(), V(0, 0, -1), [A, B, C], B, 5000, 2)[0]).toBe(B); expect(order(V(), V(0, 0, -1), [], null, 5000, 5)).toEqual([]);
  });
  it('measures along a bent line, and how far off it a point is', () => { const P = [V(), V(100), V(100, 100)], o = V(); expect(reached(P, [0, 100, 200], 150, o).toArray()).toEqual([100, 50, 0]); expect(reached(P, [0, 100, 200], 999, o).toArray()).toEqual([100, 100, 0]); expect(off(V(50, 30), V(), V(100))).toBeCloseTo(30); expect(off(V(-30, 40), V(), V(100))).toBeCloseTo(50); });
  it('keeps the tune in order', () => { for (let i = 1; i < TUNE.length; i++) expect(TUNE[i]![1]).toBeGreaterThan(TUNE[i - 1]![1]); });
});
