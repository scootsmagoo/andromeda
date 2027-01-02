import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { braking, cornerDir, cornering, follow, layWay, type Lead } from '../src/game/towns/pursuit-path';
import { Streets, faceOf } from '../src/universe/citymap';
import type { CityLayout } from '../src/universe/citylayout';
import { STYLES, policeShape } from '../src/render/police-shapes';

const N = 64, L = { N, world: true, brief: () => null, skyline: (_f: number, x: number, y: number) => (x === 30 && y === 30 ? 0 : 20) } as unknown as CityLayout, S = new Streets(L);
const dir = (x: number, y: number) => new THREE.Vector3(...cornerDir(N, 4, x, y));
const lead = (): Lead => ({ x: 0, z: 0, leg: 0, off: 0, left: 0, all: 0, turn: 0, tight: 7, fx: 0, fz: 1 });

describe('ways through the streets', () => {
  it('grid places come back as themselves', () => {
    for (let f = 0; f < 6; f++) { const o = { x: 0, y: 0 }, d = cornerDir(N, f, 12.3, 50.1); expect(faceOf(N, ...d, o)).toBe(f); expect(o.x).toBeCloseTo(12.3, 6); expect(o.y).toBeCloseTo(50.1, 6); }
  });
  it('goes from one street to another by corners', () => {
    const w = layWay(S, L, dir(20.4, 25), dir(26, 31.7))!;
    expect(w.at.length).toBeGreaterThan(2); expect(w.half.length).toBe(w.at.length - 1);
    for (let i = 0; i + 3 < w.grid.length; i += 2) expect(Math.min(Math.abs(w.grid[i]! - w.grid[i + 2]!), Math.abs(w.grid[i + 1]! - w.grid[i + 3]!))).toBeLessThan(1e-6);
  });
  it('keeps to the right, and never gets lost on the way round', () => {
    // North along z, then right-angled.
    const p = [0, 0, 0, 200, 200, 200], half = [7, 13], rail = [false, false], o = lead();
    follow(p, 3, half, rail, 0, 20, 15, 1, 0, o);
    expect(o.x).toBeLessThan(0); expect(o.left).toBeCloseTo(180); expect(o.turn).toBeCloseTo(Math.PI / 2); expect(o.tight).toBe(7);
    // Drive it, badly, and see that it arrives.
    let x = 3, z = 5, a = 0.4, leg = 0, worst = 0;
    for (let i = 0; i < 4000 && Math.hypot(x - 200, z - 200) > 9; i++) {
      follow(p, 3, half, rail, x, z, 16, 1, leg, o); leg = o.leg;
      const v = Math.min(40, braking(cornering(o.turn, o.tight), o.left - 5, 12)), off = Math.atan2(o.x - x, o.z - z) - a;
      a += Math.max(-2.4, Math.min(2.4, Math.atan2(Math.sin(off), Math.cos(off)) * 3.4)) / 60; x += (Math.sin(a) * v) / 60; z += (Math.cos(a) * v) / 60;
      worst = Math.max(worst, Math.abs(o.off));
    }
    expect(Math.hypot(x - 200, z - 200)).toBeLessThan(9); expect(worst).toBeLessThan(13);
  });
  it('slows for a corner and not for a straight', () => { expect(cornering(0, 7)).toBeGreaterThan(60); expect(cornering(1.57, 7)).toBeLessThan(cornering(1.57, 19)); expect(braking(10, 0, 12)).toBe(10); });
});
describe('what the police drive', () => {
  it('every style has every shape, on the ground and the right size', () => {
    for (const s of STYLES) for (const k of ['car', 'drone', 'ship', 'barrier', 'spikes'] as const) {
      const g = policeShape(k, s); g.computeBoundingBox(); const b = g.boundingBox!;
      expect(g.attributes.position!.count).toBeGreaterThan(50); expect(g.attributes.position!.count).toBeLessThan(k === 'ship' ? 14000 : 12000);
      for (const v of g.attributes.position!.array as Float32Array) expect(Number.isFinite(v)).toBe(true);
      if (k === 'car') { expect(b.min.y).toBeGreaterThan(-0.05); expect(b.max.z - b.min.z).toBeLessThan(5.9); expect(b.max.x).toBeLessThan(1.45); }
      g.dispose();
    }
  });
});
