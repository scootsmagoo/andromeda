import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BORE, BREAK, BRIDGES, DOOR, HEART, Moving, PYLONS, TOWERS, TRENCH, TURRETS, WAY, ajar, aside, girth, halves, outline, solid, stops, wayAt } from '../src/render/wilds/ghost-plan';

const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const open = () => { const m = new Moving(); m.shield.off = m.cap.off = m.block.off = true; m.core = false; for (const l of m.leaves) l.y = 9999; return m; };
/** The widest gap in a cross-section round a point: how much room there is to get by. */
const room = (m: Moving, x: number, y: number, z: number, r: number) => { let best = -Infinity; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) best = Math.max(best, solid(P(x + (i / 8) * r, y + (j / 8) * r, z), m)); return best; };

describe('the Long Patience', () => {
  it('is solid inside and empty outside', () => {
    const m = new Moving();
    expect(outline(0, 0, 0)).toBeLessThan(-300); expect(outline(900, 0, 0)).toBeCloseTo(470, 0);
    expect(solid(P(300, 100, 0), m)).toBeLessThan(-20); expect(solid(P(0, 1500, 0), m)).toBeGreaterThan(300); expect(solid(P(20e3, 0, 0), m)).toBeGreaterThan(5e3);
  });
  it('lets a ship all the way in, and out through the gun', () => {
    const m = open();
    for (let z = WAY[0]![2] + 20; z < 1740; z += 9) { const [x, y] = wayAt(z); expect(room(m, x, y, z, 80), `the way in at ${z}`).toBeGreaterThan(33); }
    for (let z = 1740; z < 2900; z += 20) expect(room(m, 0, -200, z, 80)).toBeGreaterThan(50);
    for (let i = 0; i <= 10; i++) { const a = DOOR[0], b = DOOR[1], t = i / 10; expect(solid(P(0, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t), m)).toBeGreaterThan(60); }
    for (let z = HEART.z; z > -4900; z -= 13) expect(room(m, 0, BORE.y, z, 80), `the barrel at ${z}`).toBeGreaterThan(33);
  });
  it('is shut until it is opened', () => {
    const m = new Moving(); m.time(0);
    expect(solid(P(m.shield.x, m.shield.y, m.shield.z), m)).toBeLessThan(0); expect(solid(P(0, BORE.y, -4420), m)).toBeLessThan(0); expect(solid(P(0, BORE.y, 3015), m)).toBeLessThan(0);
  });
  it('opens every bulkhead often enough to get through', () => { for (let i = 0; i < 4; i++) { let n = 0; for (let t = 0; t < 52; t += 0.1) if (ajar(i, t) > 0.95) n++; expect(n / 520).toBeGreaterThan(0.45); } });
  it('has a trench to fly down', () => { const m = open(); for (let z = TRENCH.z0 + 60; z < TRENCH.z1 - 60; z += 11) expect(room(m, 0, TRENCH.floor + 70, z, 66), `trench at ${z}`).toBeGreaterThan(20); for (const p of PYLONS) expect(p.z).toBeGreaterThan(TRENCH.z0); });
  it('stands its guns clear of its towers', () => { for (const t of TURRETS) for (const b of TOWERS) { const p = P(t.x + t.n[0] * 60, t.y + t.n[1] * 60, t.z); expect(Math.hypot(Math.max(Math.abs(p.x - b.x) - b.hx, 0), Math.max(Math.abs(p.y - b.y) - b.hy, 0), Math.max(Math.abs(p.z - b.z) - b.hz, 0))).toBeGreaterThan(20); } });
  it('stops shots, and not those that miss', () => { const m = new Moving(); const d = stops(P(3000, 0, 1000), P(-1, 0, 0), 9000, m); expect(d).toBeGreaterThan(2500); expect(d).toBeLessThan(2620); expect(stops(P(3000, 5000, 0), P(-1, 0, 0), 9000, m)).toBe(Infinity); });
  it('comes apart in the middle, with the barrel still open to fly through', () => {
    const m = open(); m.broken = 1; const f = { p: P(0, 0, 0), q: new THREE.Quaternion() }, a = { p: P(0, 0, 0), q: new THREE.Quaternion() }; halves(1, f, a);
    for (let z = BREAK - 50; z > -4400; z -= 40) { let best = -Infinity; for (const [x, y] of [[0, 0], [45, 0], [-45, 0], [0, 45], [0, -45]] as const) best = Math.max(best, solid(P(x, BORE.y + y, z).applyQuaternion(f.q).add(f.p), m)); expect(best).toBeGreaterThan(30); }
    // There is a gap to look at, and nothing left in the middle of it.
    const mid = P(0, -380, BREAK).applyQuaternion(f.q).add(f.p).add(P(0, -380, BREAK).applyQuaternion(a.q).add(a.p)).multiplyScalar(0.5); expect(solid(mid, m)).toBeGreaterThan(100);
  });
  it('has room for the barrel all along', () => { for (let z = -4500; z < 3100; z += 50) { const [k, y0] = girth(z); expect(330 * k + y0).toBeGreaterThan(BORE.y + BORE.r); } });
});

describe('easing the ship round what is in the way', () => {
  it('goes over a bridge from above, under it from below, and leaves everyone else alone', () => {
    const b = BRIDGES[0]!, out: [number, number] = [0, 0];
    expect(aside(0, b.y + 5, b.z - 90, 1, 20, out)).toBeGreaterThan(0.3); expect(out).toEqual([0, 1]);
    expect(aside(0, b.y - 5, b.z - 90, 1, 20, out)).toBeGreaterThan(0.3); expect(out).toEqual([0, -1]);
    expect(aside(0, b.y + 5, b.z - 90, -1, 20, out)).toBe(0); expect(aside(0, b.y + 60, b.z - 90, 1, 20, out)).toBe(0); expect(aside(0, b.y, b.z - 90, 0, 20, out)).toBe(0);
  });
});
