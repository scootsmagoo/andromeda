import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PIRATES, buildHull } from '../src/render/hulls';
import { strike } from '../src/render/ordnance';
import { QUIET, TOUGH, absorb, leadPoint, meet, regain } from '../src/render/traffic-war';

const at = (x: number, y = 0, z = 0) => new THREE.Vector3(x, y, z), still = at(0);

describe('damage', () => {
  it('goes through the shield before the hull, and stops at nothing left', () => {
    const s = { hull: 50, shield: 20 };
    expect(absorb(s, 15)).toBe(true);
    expect(s).toEqual({ hull: 50, shield: 5 });
    expect(absorb(s, 15)).toBe(false);
    expect(s).toEqual({ hull: 40, shield: 0 });
    absorb(s, 500);
    expect(s.hull).toBe(0);
  });
  it('lets shields back after a quiet spell, never past full', () => {
    const s = { shield: 0, shieldMax: 80 };
    regain(s, QUIET - 1, 1);
    expect(s.shield).toBe(0);
    regain(s, QUIET + 1, 1);
    expect(s.shield).toBeGreaterThan(0);
    for (let i = 0; i < 400; i++) regain(s, 99, 1);
    expect(s.shield).toBe(80);
  });
  it('takes seconds of the starting guns for a raider and minutes for a capital ship', () => {
    const secs = (c: keyof typeof TOUGH) => (TOUGH[c][0] + TOUGH[c][1]) / (70 * 0.45);
    expect(secs('interceptor')).toBeGreaterThan(4);
    expect(secs('interceptor')).toBeLessThan(8);
    expect(secs('capital')).toBeGreaterThan(180);
  });
});

describe('aiming ahead', () => {
  it('puts the shot and the mark in the same place at the same time', () => {
    const from = at(0), mine = at(30, -10, 5), to = at(900, 200, -400), his = at(-60, 120, 40), aim = leadPoint(from, mine, to, his, 900, new THREE.Vector3());
    const t = meet(from, mine, to, his, 900), shot = aim.clone().sub(from).normalize().multiplyScalar(900).add(mine).multiplyScalar(t).add(from);
    expect(shot.distanceTo(to.clone().addScaledVector(his, t))).toBeLessThan(1e-6);
  });
  it('knows when it cannot catch up, and still gives somewhere finite to point', () => {
    expect(meet(still, still, at(100), at(1000), 500)).toBe(Infinity);
    expect(leadPoint(still, still, at(100), at(1000), 500, at(0)).x).toBeLessThan(1e5);
    expect(meet(still, still, at(100), at(500), 500)).toBe(Infinity);
    expect(meet(still, still, at(1000), at(-500), 500)).toBeCloseTo(1);
  });
});

describe('fast shots', () => {
  it('cannot pass through anything between two frames', () => {
    const ball = { pos: at(5e6), radius: 8 };
    expect(strike(ball, -400, 0, 0, 400, 0, 0)).toBeCloseTo(0.49);
    expect(strike(ball, -400, 9, 0, 400, 9, 0)).toBe(-1);
    expect(strike(ball, -400, 9, 0, 400, 9, 0, 4)).toBeGreaterThan(0);
    expect(strike(ball, 400, 0, 0, 900, 0, 0)).toBe(-1);
    // Long and thin: inside the bounding sphere is not enough.
    const plank = { pos: at(5e6), radius: 500, gap: (p: THREE.Vector3) => Math.hypot(Math.max(Math.abs(p.x - 5e6) - 500, 0), Math.max(Math.abs(p.y) - 5, 0), Math.max(Math.abs(p.z) - 5, 0)) };
    expect(strike(plank, 0, 60, -900, 0, 60, 900)).toBe(-1);
    expect(strike(plank, 0, 0, -900, 0, 0, 900)).toBeCloseTo(0.497, 2);
  });
});

describe('fighting hulls', () => {
  it('have guns where shots come from and an outline to be hit', () => {
    for (const f of [0, 1, 2, 3, 4, PIRATES]) {
      expect(buildHull('interceptor', f).guns.length).toBe(2);
      expect(buildHull('gunship', f).guns.length).toBe(4);
      const h = buildHull('capital', f, 1);
      expect(h.guns.length).toBeGreaterThan(8);
      expect(h.lances.length).toBe(2);
      for (const v of h.half) expect(v).toBeGreaterThan(20);
      expect(h.half[2]).toBeLessThan(h.radius * 1.2);
    }
  });
});
