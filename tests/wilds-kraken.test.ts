import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALONG, Arm, JOINTS } from '../src/game/wilds/kraken/arm';
import { OUTER, Plan, Solids, spoke } from '../src/game/wilds/kraken/plan';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sun = V(0.3, 0.8, 0.5).normalize();
const all = (g: Generator<void>) => { while (!g.next().done); };

describe('the arm', () => {
  const run = (set: (m: Arm) => void, secs = 6) => { const m = new Arm(4400, 66, 1); m.lay(); for (let t = 0; t < secs; t += 1 / 60) { set(m); m.step(1 / 60, t); } return m; };
  const straight = (m: Arm) => { for (let i = 1; i < JOINTS; i++) { const l = m.at(i, V()).distanceTo(m.at(i - 1, V())), want = (ALONG[i]! - ALONG[i - 1]!) * m.L; expect(l / want).toBeGreaterThan(0.97); expect(l / want).toBeLessThan(1.03); } };
  it('stays as long as it is, and gets where it is going', () => { const w = V(1500, 900, 1800), m = run((q) => { q.want.copy(w); q.pull = 20; }); straight(m); expect(m.tip.distanceTo(w)).toBeLessThan(260); });
  it('does not come apart when it is asked for too much', () => { let k = 0; const m = run((q) => { q.pull = 150; q.want.set(Math.sin(k++ * 0.4) * 9000, Math.cos(k * 0.7) * 9000, 100); }); straight(m); for (const x of m.p) expect(Number.isFinite(x)).toBe(true); });
  it('lies on what it is wound round', () => { const at = V(400, 300, 2200), m = run((q) => { q.pull = 60; q.coil = { at, axis: V(0, 0, 1), r: 160, joints: 14, pitch: 12 }; }, 8); for (let i = JOINTS - 8; i < JOINTS; i++) { const p = m.at(i, V()).sub(at); p.z = 0; expect(Math.abs(p.length() - 160)).toBeLessThan(70); } });
  it('survives a stopped clock and a long frame', () => { const m = new Arm(4400, 66, 1); m.want.set(0, 0, 0); m.lay(); m.step(0, 0); m.step(0.5, 1); for (const x of m.up) expect(Number.isFinite(x)).toBe(true); });
});

describe('the nest', () => {
  const P = new Plan(1234, sun), S = new Solids(); all(S.fill(P, 'tangle'));
  it('is the same nest every time', () => { const Q = new Plan(1234, sun); expect(Q.wrecks.length).toBe(P.wrecks.length); expect(Q.wrecks[700]!.pos.distanceTo(P.wrecks[700]!.pos)).toBe(0); expect(new Plan(99, sun).wrecks[700]!.pos.distanceTo(P.wrecks[700]!.pos)).toBeGreaterThan(1); });
  it('has a thousand wrecks in it, and six to hide in', () => { expect(P.wrecks.length).toBeGreaterThan(1000); expect(P.wrecks.filter((w) => w.kind === 'hulk').length).toBe(6); for (const w of P.wrecks) expect(w.pos.length()).toBeLessThan(OUTER * 1.3); });
  it('has six ways in that are open', () => { expect(P.mouths.length).toBe(6); for (const m of P.mouths) { let shut = 0; for (let r = 21e3; r > 8e3; r -= 250) if (S.gap(V().copy(m).multiplyScalar(r)) < 60) shut++; expect(shut).toBe(0); } });
  it('can be sheltered in', () => { const h = P.wrecks.find((w) => w.kind === 'hulk')!; expect(S.hulk(h.pos)).not.toBeNull(); expect(S.gap(h.pos)).toBeGreaterThan(20); expect(S.hulk(V(0, 0, 9000))).toBeNull(); });
  it('stops a shot where it says it is solid', () => { let hits = 0; for (const w of P.wrecks.slice(0, 200)) { const d = V().copy(w.pos).normalize(), from = V().copy(w.pos).addScaledVector(d, 1500), t = S.ray(from.clone(), d.clone().negate(), 1500); if (t <= 1500) { hits++; expect(S.gap(from.addScaledVector(d, -t))).toBeLessThan(60); } } expect(hits).toBeGreaterThan(150); });
  it('only lets a few strands near the middle', () => { for (let i = 0; i < 56; i++) if (!spoke(i)) for (let u = 0; u <= 1; u += 0.05) expect(P.strand(i, u, 'tangle', V()).length()).toBeGreaterThan(3000); });
});
