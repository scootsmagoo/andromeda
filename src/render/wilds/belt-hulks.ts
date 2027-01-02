import * as THREE from 'three';
import { TAU, clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { K, Kit, hullMaterial, hullUniforms, livery } from '../stationkit';
import type { BeltField, Rock } from './belt-field';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Hulk { on: Rock; p: THREE.Vector3; q: THREE.Quaternion; s: number; kind: number }
/** What is left of ships, run into rocks and still there. Each one sticks out of a hill and turns with it. */
export class Hulks {
  readonly all: Hulk[] = []; private meshes: THREE.InstancedMesh[] = []; private mat; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = V(); private one = V();
  constructor(private f: BeltField, seed: number, share: number) {
    const r = new Rng(seed ^ 0x4a11), u = hullUniforms(f.w.tex.detail, livery(null), null); u.uTime = f.u.uClock; this.mat = hullMaterial(f.w.lit, u, 'station');
    for (const on of f.hills) { if (on.rich || on.r < 90 || !r.chance(share)) continue; const z = r.range(-1, 1), a = r.range(0, TAU), k = Math.sqrt(1 - z * z), out = V(Math.cos(a) * k, z, Math.sin(a) * k), s = clamp(on.r / 110, 0.9, 3.2) * r.range(0.8, 1.15); this.all.push({ on, p: out.clone().multiplyScalar(on.r * 0.86), q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out.clone().addScaledVector(V(r.gauss(), r.gauss(), r.gauss()), 0.22).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), r.range(0, TAU))), s, kind: this.all.length % 2 }); }
    const rust = [[0.34, 0.17, 0.09], [0.27, 0.21, 0.17], [0.2, 0.2, 0.2], [0.42, 0.25, 0.1], [0.16, 0.24, 0.25]] as [number, number, number][], dark: [number, number, number] = [0.09, 0.08, 0.08];
    // The front two thirds of a freighter, with half its boxes; and the back of something faster, engines out.
    { const k = new Kit(); k.fine = 5; k.mat([0.22, 0.17, 0.13], K.metal).truss([0, 0, -40], [0, 0, 165], 15, 2.4); for (let i = 0; i < 7; i++) for (const [x, y] of [[-15, 9], [15, 9], [-15, -11], [15, -11]] as const) if (r.chance(0.62)) k.at(x, y, i * 21, () => k.mat(r.pick(rust), K.hull).box(0, 0, 0, 19, 16, 19, 0.8), r.range(-0.05, 0.05), r.chance(0.2) ? r.range(-0.5, 0.5) : 0, r.range(-0.08, 0.08)); k.at(0, 4, 172, () => { k.mat([0.36, 0.3, 0.24], K.windows, 0.4).box(0, 0, 0, 34, 24, 26, 4); k.mat([0.3, 0.14, 0.07], K.hull).box(0, 14, -3, 24, 7, 16, 2); k.mat(dark, K.metal).rod([8, 18, 0], [11, 44, -6], 0.7, 5); }, 0.14, 0.1); for (let i = 0; i < 14; i++) { const a = r.range(0, TAU), z = r.range(-20, 150); k.mat(dark, K.metal).bar([Math.cos(a) * 7, Math.sin(a) * 7, z], [Math.cos(a) * r.range(20, 34), Math.sin(a) * r.range(20, 34), z + r.range(-16, 16)], 1.6, 1.2); } this.add(k); }
    { const k = new Kit(); k.fine = 5; k.mat(rust[1]!, K.hull).at(0, 0, 0, () => k.lathe([[17, -40], [22, 0], [24, 60], [19, 100], [16, 104]], 12, { flat: true })); k.mat(rust[0]!, K.hull); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; if (i % 3 === 1) continue; k.at(Math.cos(a) * 24.5, Math.sin(a) * 24.5, 30 + (i % 4) * 12, () => k.box(0, 0, 0, 13, 13, 40, 1), 0, 0, a); } for (const [x, y] of [[-10, -8], [10, -8], [0, 11]] as const) k.mat(dark, K.metal).at(x, y, 104, () => k.lathe([[5, 0], [6, 6], [10, 22], [9.2, 22], [5, 5]], 14)); for (const s of [-1, 1]) { k.mat(rust[4]!, K.hull).at(s * 38, 3, 62, () => k.box(0, 0, 0, 40, 3, 34, 1), 0, s * 0.3, s * 0.28); k.mat(dark, K.metal).bar([s * 52, 6, 60], [s * r.range(66, 78), 14, 74], 3, 1); } k.mat(rust[3]!, K.hull).at(0, 38, 76, () => k.box(0, 0, 0, 3, 34, 24, 1), 0.3); for (let i = 0; i < 10; i++) { const a = r.range(0, TAU); k.mat(dark, K.metal).bar([Math.cos(a) * 18, Math.sin(a) * 18, -36], [Math.cos(a) * r.range(18, 30), Math.sin(a) * r.range(18, 30), -r.range(50, 76)], 1.8, 1.2); } this.add(k); }
  }
  private add(k: Kit) { const n = this.all.filter((h) => h.kind === this.meshes.length).length, o = new THREE.InstancedMesh(k.build(), this.mat, Math.max(1, Math.min(n, 60))); o.frustumCulled = false; this.f.scene.add(o); this.meshes.push(o); }
  private turn(o: Rock) { return this.q.setFromAxisAngle(this.v.set(o.ax, o.ay, o.az), o.ph * TAU + this.f.clock * o.w); }
  update(eye: THREE.Vector3) {
    const n = [0, 0]; for (const h of this.all) { const o = h.on, d2 = (o.x - eye.x) ** 2 + (o.y - eye.y) ** 2 + (o.z - eye.z) ** 2; if (o.dead || d2 > 16e3 ** 2 || n[h.kind]! >= 60) continue; const q = this.turn(o), v = this.v.copy(h.p).applyQuaternion(q); v.x += o.x; v.y += o.y; v.z += o.z; this.meshes[h.kind]!.setMatrixAt(n[h.kind]!++, this.m.compose(v, q.multiply(h.q), this.one.setScalar(h.s))); }
    this.meshes.forEach((m, i) => { m.count = n[i]!; m.visible = n[i]! > 0; m.instanceMatrix.needsUpdate = true; });
  }
  private a = V();
  /** Metres to the nearest hull, near enough: each is a fat line. */
  gap(x: number, y: number, z: number) { let g = 1e5; for (const h of this.all) { const o = h.on, dx = x - o.x, dy = y - o.y, dz = z - o.z, far = o.r + 420; if (dx > far || dx < -far || dy > far || dy < -far || dz > far || dz < -far || o.dead) continue; const q = this.turn(o), p = this.v.set(dx, dy, dz).applyQuaternion(q.conjugate()).sub(h.p), ax = this.a.set(0, 0, 1).applyQuaternion(h.q), t = clamp(p.dot(ax), -40 * h.s, (h.kind ? 120 : 185) * h.s); g = Math.min(g, p.addScaledVector(ax, -t).length() - 24 * h.s); } return g; }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.mat.dispose(); }
}
