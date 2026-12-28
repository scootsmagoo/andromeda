import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RAG, Rag, Ragdoll } from '../src/game/ragdoll';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), flat = { floor: () => 0 };
const go = (r: Ragdoll, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += 1 / 60) { r.update(1 / 60, flat); each?.(); } };
const at = (r: Ragdoll, i: number) => r.at(i, V());

describe('somebody falling over', () => {
  it('stays in one piece, above the floor, and comes to rest', () => {
    for (const dv of [V(8, 2, 0), V(0, 0, -14), V(-3, 9, 5), V(25, 12, -25)]) {
      const r = new Ragdoll(null, V(), V(0, 0, -1)), neck = at(r, Rag.neck).distanceTo(at(r, Rag.pelvis)), shin = at(r, Rag.knR).distanceTo(at(r, Rag.ftR));
      r.push(at(r, Rag.neck), dv, 0.4);
      let stretch = 0, low = 9;
      go(r, 12, () => { stretch = Math.max(stretch, Math.abs(at(r, Rag.neck).distanceTo(at(r, Rag.pelvis)) / neck - 1), Math.abs(at(r, Rag.knR).distanceTo(at(r, Rag.ftR)) / shin - 1)); for (let i = 0; i < RAG; i++) low = Math.min(low, at(r, i).y); });
      expect(stretch, `${dv.toArray()}`).toBeLessThan(0.35); expect(low).toBeGreaterThan(-0.02);
      expect(r.asleep).toBe(true); expect(at(r, Rag.head).y).toBeLessThan(0.6);
      for (const x of r.p) expect(Number.isFinite(x)).toBe(true);
    }
  });
  it('goes the way it was hit, and further for being hit harder', () => {
    const far = (v: number) => { const r = new Ragdoll(null, V(), V(0, 0, -1)); r.push(at(r, Rag.neck), V(v, 1, 0), 0.6); go(r, 6); return at(r, Rag.pelvis).x; };
    expect(far(3)).toBeGreaterThan(0.1); expect(far(12)).toBeGreaterThan(far(3) + 0.8);
  });
  it('can be shot at where it lies', () => {
    const r = new Ragdoll(null, V(), V(0, 0, -1)); r.push(at(r, Rag.neck), V(5, 0, 0), 0.5); go(r, 6);
    const p = at(r, Rag.pelvis);
    expect(r.ray(V(p.x, 5, p.z), V(0, -1, 0), 10)).toBeGreaterThan(4); expect(r.ray(V(p.x + 6, 5, p.z), V(0, -1, 0), 10)).toBeNull();
  });
  it('is drawn towards a point, and away from a bang', () => {
    const r = new Ragdoll(null, V(), V(0, 0, -1)); go(r, 1, () => r.draw(V(5, 1, 0), 30, 1 / 60)); expect(at(r, Rag.pelvis).x).toBeGreaterThan(2);
    const b = new Ragdoll(null, V(), V(0, 0, -1)); b.blast(V(-1, 0.4, 0), 6, 12); go(b, 3); expect(at(b, Rag.pelvis).x).toBeGreaterThan(1);
  });
});
