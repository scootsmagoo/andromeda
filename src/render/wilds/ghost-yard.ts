import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { Kit } from '../stationkit';
import type { World } from '../world';
import { shard, warship } from './ghost-form';
import { hullSkin, type Skin } from './ghost-skin';

/** What is left of both fleets, where they stopped. In the big ship's own axes, like everything here. */
export interface Hulk { p: THREE.Vector3; q: THREE.Quaternion; s: number; kind: number; /** The line down its middle, and how fat it is. */ a: THREE.Vector3; b: THREE.Vector3; r: number }
export interface Lantern { p: THREE.Vector3; ship: string; at: Hulk }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hulk = (p: THREE.Vector3, q: THREE.Quaternion, s: number, kind: number): Hulk => { const L = kind < 3 ? 260 : 300, half = kind % 3, a = V(0, 0, (half === 2 ? 0.05 : -0.92) * L * s), b = V(0, 0, (half === 1 ? -0.05 : 0.92) * L * s); return { p, q, s, kind, a: a.applyQuaternion(q).add(p), b: b.applyQuaternion(q).add(p), r: (kind < 3 ? 70 : 64) * s }; };
/** Kinds: his whole, his fore, his aft, theirs whole, theirs fore, theirs aft. */
export function layout(seed: number): { hulks: Hulk[]; lanterns: Lantern[] } {
  const r = new Rng(seed), hulks: Hulk[] = [], turn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.9, 0.9), r.range(0, 6.28), r.range(-1.4, 1.4)));
  const own = [[9400, 1100, -5400, 2, 1.5, 'Kindly Light'], [12200, -700, 300, 3, 1.35, 'Small Mercy'], [9100, 1700, 5900, 3, 0.42, 'Linnet']] as const, lanterns = own.map(([x, y, z, k, s, ship]) => { const h = hulk(V(x, y, z), turn(), s, k); hulks.push(h); return { p: V(0, (k < 3 ? 74 : 104) * s, (k === 2 ? 60 : 20) * s).applyQuaternion(h.q).add(h.p), ship, at: h }; });
  for (let i = 0; hulks.length < 50 && i < 900; i++) {
    const near = hulks.length < 17, w = r.range(0, 6.283), R = near ? r.range(3100, 7000) : r.range(6500, 25000), p = V(Math.cos(w) * R, r.range(-1, 1) * (near ? 2500 : 5200), near ? r.range(-8200, 8200) : Math.sin(w) * R * 1.1);
    if (Math.abs(p.x) < 2600 && Math.abs(p.y) < 2300 && Math.abs(p.z) < 8200) continue; if (hulks.some((h) => h.p.distanceTo(p) < 1500)) continue;
    const s = r.range(0.9, 1.7) * (r.chance(0.16) ? 1.7 : 1), theirs = r.chance(0.5) ? 3 : 0, q = turn(); if (r.chance(0.24)) { hulks.push(hulk(p, q, s, theirs)); continue; }
    // Two halves, not far from one another, and not quite in line any more.
    const d = V(0, 0, 1).applyQuaternion(q), gap = r.range(130, 620); hulks.push(hulk(p.clone().addScaledVector(d, -gap), q, s, theirs + 1)); const q2 = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.4, 0.4), r.range(-0.5, 0.5), r.range(-0.7, 0.7)))); if (r.chance(0.75)) hulks.push(hulk(p.clone().addScaledVector(d, gap).add(V(r.range(-160, 160), r.range(-160, 160), 0)), q2, s, theirs + 2));
  }
  return { hulks, lanterns };
}
const c0 = V(), c1 = V();
/** Metres to the nearest wreck. */
export function yardGap(hulks: readonly Hulk[], p: THREE.Vector3): number {
  let d = 1e9; for (const h of hulks) { const dx = p.x - h.p.x, dy = p.y - h.p.y, dz = p.z - h.p.z, far = dx * dx + dy * dy + dz * dz, reach = d + 300 * h.s; if (far > reach * reach) continue; c0.copy(h.b).sub(h.a); c1.copy(p).sub(h.a); const t = Math.min(1, Math.max(0, c1.dot(c0) / c0.lengthSq())); d = Math.min(d, c1.addScaledVector(c0, -t).length() - h.r); }
  return d;
}

export class Yard {
  readonly hulks: Hulk[]; readonly lanterns: Lantern[]; readonly meshes: THREE.Mesh[] = []; private trash: { dispose(): void }[] = [];
  constructor(private world: World, private u: Skin, seed: number) { const l = layout(seed); this.hulks = l.hulks; this.lanterns = l.lanterns; }
  *build(group: THREE.Object3D): Generator<void, void> {
    const mat = hullSkin(this.world.lit, this.u, true); this.trash.push(mat); const r = new Rng(0x5a7d);
    const make = (k: Kit, list: { p: THREE.Vector3; s: number; q: THREE.Quaternion; spin?: number[] }[]) => {
      const b = k.build(), g = new THREE.InstancedBufferGeometry(), n = list.length, at = new Float32Array(n * 4), tu = new Float32Array(n * 4), sp = new Float32Array(n * 4); g.setIndex(b.index); for (const q of ['position', 'normal', 'uv', 'aCol', 'aL']) g.setAttribute(q, b.getAttribute(q));
      list.forEach((h, i) => { at.set([h.p.x, h.p.y, h.p.z, h.s], i * 4); tu.set([h.q.x, h.q.y, h.q.z, h.q.w], i * 4); sp.set(h.spin ?? [0, 1, 0, 0], i * 4); });
      for (const [q, a] of [['aAt', at], ['aTurn', tu], ['aSpin', sp]] as const) g.setAttribute(q, new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.trash.push(g, b); this.meshes.push(m); group.add(m);
    };
    for (let k = 0; k < 6; k++) { const list = this.hulks.filter((h) => h.kind === k); if (list.length) make(warship(k > 2, k % 3 === 0 ? 0 : k % 3 === 1 ? -1 : 1, 40 + k), list); yield; }
    const bits: { p: THREE.Vector3; s: number; q: THREE.Quaternion; spin: number[] }[] = [], n = this.world.quality === 'low' ? 380 : 900;
    for (let i = 0; i < n; i++) { const h = r.pick(this.hulks), loose = r.chance(0.45), p = loose ? V(r.range(-1, 1) * 5200, r.range(-1, 1) * 2600, r.range(-1, 1) * 8000) : h.p.clone().add(V(r.gauss(), r.gauss(), r.gauss()).multiplyScalar(340 * h.s)); if (loose && Math.abs(p.x) < 700 && Math.abs(p.y) < 1200) p.x += Math.sign(p.x || 1) * 800; const w = V(r.gauss(), r.gauss(), r.gauss()).normalize(); bits.push({ p, s: 2.5 + 26 * r.next() ** 4, q: new THREE.Quaternion().setFromAxisAngle(w, r.range(0, 6)), spin: [w.x, w.y, w.z, r.range(-0.25, 0.25)] }); }
    make(shard(), bits);
  }
  dispose() { for (const t of this.trash) t.dispose(); for (const m of this.meshes) m.removeFromParent(); }
}
