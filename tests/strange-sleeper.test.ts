import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Gaze, Unseen, pierces, shove, under, type Slab } from '../src/game/strange/sleeper/gaze';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const look = (from: THREE.Vector3, at: THREE.Vector3) => { const m = new THREE.Matrix4().lookAt(from, at, v(0, 1, 0)); return new THREE.Quaternion().setFromRotationMatrix(m); };
const gaze = (from: THREE.Vector3, at: THREE.Vector3) => { const g = new Gaze(); g.set(from, look(from, at), 60, 16 / 9); return g; };

describe('what the Sleeper’s dream takes for being looked at', () => {
  it('sees what is in front and not what is behind', () => {
    const g = gaze(v(0, 1.7, 0), v(0, 1.7, -10));
    expect(g.sees(v(0, 1.5, -20), 1)).toBe(true); expect(g.sees(v(0, 1.5, 20), 1)).toBe(false); expect(g.sees(v(30, 1.5, -5), 1)).toBe(false);
  });
  it('counts something that only sticks into the edge of the picture', () => {
    const g = gaze(v(), v(0, 0, -10)), edge = Math.tan(Math.PI / 6) * (16 / 9) * 10;
    expect(g.framed(v(edge + 1.5, 0, -10), 1.5)).toBe(true); expect(g.framed(v(edge + 4, 0, -10), 1)).toBe(false);
  });
  it('does not see through a wall, and does see past the end of it', () => {
    const g = gaze(v(0, 1.7, 0), v(0, 1.7, -10)), wall: Slab = { x: 0, z: -5, hx: 2, hz: 0.1, b: 0, t: 4 }; g.hides = (a, b) => pierces(wall, a, b);
    expect(g.sees(v(0, 1, -10), 0.8)).toBe(false); expect(g.sees(v(5.5, 1, -10), 0.8)).toBe(true); wall.off = true;
  });
  it('sees in a glass what is behind the head, unless the glass is out of the picture', () => {
    const g = gaze(v(0, 1.7, 0), v(0, 1.7, -10)); g.glasses = [{ at: v(0, 2, -8), n: v(0, 0, 1), hw: 3, hh: 2 }];
    expect(g.sees(v(0, 1.5, 6), 0.5)).toBe(true); expect(g.sees(v(25, 1.5, 6), 0.5)).toBe(false);
    g.set(v(0, 1.7, 0), look(v(0, 1.7, 0), v(10, 1.7, 0)), 60, 16 / 9); expect(g.sees(v(0, 1.5, 6), 0.5)).toBe(false);
  });
  it('knows a face from the back of a head, straight and in a glass', () => {
    const g = gaze(v(0, 1.7, 0), v(0, 1.7, -10)); expect(g.fronted(v(0, 1.7, -5), v(0, 0, 1), 0.3)).toBe(true); expect(g.fronted(v(0, 1.7, -5), v(0, 0, -1), 0.3)).toBe(false);
    g.glasses = [{ at: v(0, 2, -8), n: v(0, 0, 1), hw: 4, hh: 2 }]; expect(g.fronted(v(0, 1.7, -5), v(0, 0, -1), 0.3)).toBe(true);
  });
  it('changes a thing once for each time it was looked at', () => {
    const g = gaze(v(0, 1.7, 0), v(0, 1.7, -10)), u = new Unseen(v(0, 1, 10), 1); u.step(1, g); expect(u.turn()).toBe(false);
    g.set(v(0, 1.7, 0), look(v(0, 1.7, 0), v(0, 1.7, 10)), 60, 1.8); u.step(0.1, g); g.set(v(0, 1.7, 0), look(v(0, 1.7, 0), v(0, 1.7, -10)), 60, 1.8); u.step(0.1, g); expect(u.turn()).toBe(false); u.step(0.3, g); expect(u.turn()).toBe(true); u.step(1, g); expect(u.turn()).toBe(false);
  });
});
describe('boxes in the dream', () => {
  it('pushes people out by the nearest side, turned or not', () => { for (const a of [0, 0.7]) { const s: Slab = { x: 3, z: 1, hx: 1, hz: 2, b: 0, t: 3, a }, p = v(3.6, 0, 1.2); shove(s, p, 0.4); const q = p.clone(); shove(s, q, 0.399); expect(q.distanceTo(p)).toBeLessThan(1e-6); expect(p.distanceTo(v(3.6, 0, 1.2))).toBeGreaterThan(0.1); } });
  it('stands them on what they can step up to', () => { const s: Slab[] = [{ x: 0, z: 0, hx: 1, hz: 1, b: 0, t: 0.5 }, { x: 0, z: 0, hx: 1, hz: 1, b: 0, t: 3 }]; expect(under(s, v(0, 0, 0), 0)).toBe(0.5); expect(under(s, v(0, 2.6, 0), 0)).toBe(3); expect(under(s, v(5, 0, 0), -2)).toBe(-2); });
});
