import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CLASP, FOLDS, HEART, Net, River, fold, reaches } from '../src/render/wilds/eater-shape';
import { parties } from '../src/game/wilds/eater/parties';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), shut = Array(6).fill(0) as number[], wide = Array(6).fill(1) as number[];
describe('the Star-Eater', () => {
  it('is shut all round, and there is a way in when it is open', () => {
    const n = new Net(); n.lay(shut, 0); for (let i = 0; i < 40; i++) { const a = i * 0.7, far = [0, 20, 40, 60, 90].map((r) => n.gap(Math.cos(a) * r, 0, Math.sin(a) * r)); expect(Math.min(...far)).toBeLessThan(26); }
    n.lay(wide, 0); for (let y = 110; y > HEART.y + 4; y -= 4) expect(n.gap(0, y, 0)).toBeGreaterThan(8);
  });
  it('has its clasps on the skin', () => { const n = new Net(), p = V(); n.lay(shut, 0); for (let i = 0; i < FOLDS; i++) { fold(i, CLASP.u, CLASP.v, 0, 0, p); expect(n.gap(p.x, p.y, p.z)).toBeLessThan(0.6); } });
  it('has a river one can follow, clear of it until the mouth', () => {
    const r = new River(), w = reaches(r), n = new Net(), p = V(), o = { s: 0, d: 0, r: 0 }; n.lay(shut, 0); expect(w.in).toBeLessThan(w.hands[0]); expect(w.hands[0]).toBeLessThan(w.hands[1]); expect(w.hands[1]).toBeLessThan(w.hands[2]); expect(w.hands[2]).toBeLessThan(w.out);
    for (let s = w.in; s < w.out; s += 5) { const wide = r.on(s, p); expect(n.gap(p.x, p.y, p.z)).toBeGreaterThan(wide + 3); expect(Math.abs(r.near(p, o).s - s)).toBeLessThan(1); expect(o.d).toBeLessThan(0.3); }
  });
  it('shares the friends out: everybody comes once, never more than three together', () => {
    for (let n = 0; n <= 16; n++) { const g = parties(n, 6); expect(g.length).toBe(6); expect(g.reduce((a, b) => a + b, 0)).toBe(n); expect(Math.max(...g)).toBeLessThanOrEqual(3); if (n >= 6) expect(Math.min(...g)).toBeGreaterThanOrEqual(1); }
  });
});
