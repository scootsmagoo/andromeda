import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { Glints, K, Kit, hullMaterial, hullUniforms, livery } from '../stationkit';
import type { BeltField, Rock } from './belt-field';
import { lampLit } from './belt-hollow';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Shack { on: Rock; p: THREE.Vector3; q: THREE.Quaternion; s: number; at: THREE.Vector3; up: THREE.Vector3 }

/** Where prospectors live: a tin hut on legs with the lights on, bolted to a mountain, and a trail of lamps to find it by. */
export class Shacks {
  readonly all: Shack[] = []; private mesh: THREE.InstancedMesh; private mat; private lamps: Glints; private spots: { on: Rock; p: THREE.Vector3; blink: number; c: readonly [number, number, number] }[] = []; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = V(); private one = V(1, 1, 1);
  private bulb = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 1)) }; private bulbC = { value: Array.from({ length: 6 }, () => V()) };
  /** The lamp over the nearest door, and how far off that is. */ readonly close = { lamp: V(), d: 1e9 };
  constructor(private f: BeltField, seed: number) {
    const r = new Rng(seed ^ 0x5ac), u = hullUniforms(f.w.tex.detail, livery(null), null); u.uTime = f.u.uClock; this.mat = lampLit(hullMaterial(f.w.lit, u, 'station'), { uBulb: this.bulb, uBulbC: this.bulbC, uHead: f.u.uHead, uHeadD: f.u.uHeadD, uLampK: { value: new THREE.Color(1, 1, 1) } });
    for (const [i, on] of f.big.slice(0, 13).entries()) {
      const S = f.shapes[on.shape]!, n = i ? r.int(0, 2) : 1;
      const seat = (d: THREE.Vector3, sink: number) => { let t = 1.4; for (let k = 0; k < 70; k++) { const g = S.at(d.x * t, d.y * t, d.z * t); if (g < 0.001) break; t -= Math.max(g * 0.6, 0.0015); } const p = d.clone().multiplyScalar(t), e = 0.03, g = S.at(p.x, p.y, p.z), up = V(S.at(p.x + e, p.y, p.z) - g, S.at(p.x, p.y + e, p.z) - g, S.at(p.x, p.y, p.z + e) - g).normalize(); return { p: p.multiplyScalar(on.r).addScaledVector(up, -sink), up }; };
      const dir = () => { const z = r.range(-0.9, 0.9), a = r.range(0, TAU), k = Math.sqrt(1 - z * z); return V(Math.cos(a) * k, z, Math.sin(a) * k); };
      for (let j = 0; j < n; j++) { let d = dir(), b = seat(d, 4); for (let k = 0; k < 14 && b.up.dot(d) < 0.93; k++) { const e = dir(), o = seat(e, 4); if (o.up.dot(e) > b.up.dot(d)) { d = e; b = o; } } const s = i ? r.range(1.1, 1.7) : 2.1; this.all.push({ on, p: b.p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.up).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r.range(0, TAU))), s, at: V(), up: b.up.clone() });
        const side = d.clone().cross(Math.abs(d.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(); for (let k = 1; k <= 11; k++) { const e = d.clone().applyAxisAngle(side, k * 0.13), o = seat(e, -9); this.spots.push({ on, p: o.p, blink: 2 + ((11 - k) / 11) * 0.95, c: [1, 0.66, 0.3] }); } }
      for (let k = 0; k < 9; k++) this.spots.push({ on, p: seat(dir(), -6).p, blink: r.chance(0.4) ? 0.2 + r.next() * 0.7 : 0, c: r.chance(0.6) ? [1, 0.5, 0.2] : [0.4, 0.8, 1] });
    }
    const k = new Kit(), warm = [1, 0.66, 0.32] as const, tin = [0.36, 0.3, 0.24] as const, W: [number, number, number] = [...warm]; k.fine = 2.2;
    for (const [x, z] of [[-13, -8], [13, -8], [-13, 8], [13, 8]] as const) k.mat([0.18, 0.17, 0.16], K.metal).rod([x, -14, z], [x * 0.8, 8, z * 0.8], 0.8, 6);
    k.mat([...tin], K.windows, 0.3).box(0, 7, 0, 30, 11, 17, 1.4); k.mat([0.42, 0.17, 0.08], K.hull).box(0, 18, 0, 33, 1.6, 20, 0.5); k.glow(W, 5).box(-6, 10.5, 8.6, 5, 3.4, 0.4); k.glow(W, 5).box(4, 10.5, 8.6, 5, 3.4, 0.4); k.glow(W, 5).box(0, 10.5, -8.7, 9, 3.4, 0.4); k.glow(W, 5).box(15.1, 11, 0, 0.4, 3, 6);
    k.mat([0.3, 0.28, 0.25], K.hull).at(-22, 2, 2, () => k.lathe([[0, 22], [5, 20], [6.5, 15], [6.5, 3], [5, 0]], 12)); k.mat([0.2, 0.2, 0.2], K.metal).rod([10, 19, -4], [10, 44, -4], 0.5, 5); k.at(10, 40, -4, () => k.mat([0.5, 0.5, 0.48], K.metal).lathe([[0, 0], [4, 1], [6.4, 3.4], [6.2, 3.6], [3.8, 1.4], [0, 0.5]], 14), 0.4, 0.9); k.glow([1, 0.2, 0.1], 14).ball(10, 45, -4, 0.8, 6);
    k.mat([0.05, 0.07, 0.14], K.solar).at(-6, 26, 0, () => { k.box(-9, 0, 0, 12, 0.5, 9); k.box(9, 0, 0, 12, 0.5, 9); }, 0, 0.5); k.mat([0.2, 0.2, 0.2], K.metal).rod([-6, 19, 0], [-6, 26, 0], 0.5, 5);
    // A landing place too small for anybody, with somebody's boat on it.
    k.mat([0.2, 0.19, 0.18], K.deck).at(36, 4, 0, () => k.lathe([[0, 0], [15, 0], [15, 1.4], [0, 1.4]], 18)); k.mat([0.18, 0.17, 0.16], K.metal).truss([14, 8, 0], [24, 5, 0], 3, 0.5); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.glow([0.4, 0.9, 1], 9).box(36 + Math.cos(a) * 14, 5.4, Math.sin(a) * 14, 0.8, 0.6, 0.8); } k.mat([0.45, 0.32, 0.07], K.hull).box(36, 7, 0, 7, 5, 12, 1.5); k.mat([0.12, 0.12, 0.12], K.metal).rod([32, 7, 5], [32, 7, -6], 1.3, 8, 1.3, true); k.rod([40, 7, 5], [40, 7, -6], 1.3, 8, 1.3, true); k.glow(W, 6).box(36, 9.4, -6.1, 5, 1.6, 0.3);
    this.mesh = new THREE.InstancedMesh(k.build(), this.mat, this.all.length); this.mesh.frustumCulled = false; f.scene.add(this.mesh); this.lamps = new Glints(300, f.w.pipe.depthUniforms, f.u.uClock); f.fx.add(this.lamps.mesh);
  }
  update(eye: THREE.Vector3) {
    const L = this.lamps, { q, v } = this, C = this.f.clock; L.reset(); let n = 0;
    const turn = (o: Rock) => q.setFromAxisAngle(v.set(o.ax, o.ay, o.az), o.ph * TAU + C * o.w); let last: Rock | null = null; const N = this.close; N.d = 1e9;
    for (const s of this.all) { turn(s.on); s.at.copy(s.p).applyQuaternion(q).add(v.set(s.on.x, s.on.y, s.on.z)); s.up.set(0, 1, 0).applyQuaternion(s.q).applyQuaternion(q); if (s.at.distanceToSquared(eye) < 12e3 ** 2) { this.mesh.setMatrixAt(n++, this.m.compose(s.at, q.multiply(s.q), this.one.setScalar(s.s))); v.copy(s.at).addScaledVector(s.up, 26 * s.s); L.add(v.x, v.y, v.z, 26, 1.1, 0.66, 0.3); const d = s.at.distanceTo(eye); if (d < N.d) { N.d = d; N.lamp.copy(s.at).addScaledVector(s.up, 62 * s.s); } } }
    v.copy(N.lamp).sub(eye); { const l = v.length(); v.transformDirection(this.f.w.camera.matrixWorldInverse).multiplyScalar(l); } this.bulb.value[0]!.set(v.x, v.y, v.z, 70); this.bulbC.value[0]!.set(1.5, 0.95, 0.5);
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true;
    for (const s of this.spots) { if ((s.on.x - eye.x) ** 2 + (s.on.y - eye.y) ** 2 + (s.on.z - eye.z) ** 2 > 14e3 ** 2) continue; if (s.on !== last) turn(last = s.on); v.copy(s.p).applyQuaternion(q); L.add(v.x + s.on.x, v.y + s.on.y, v.z + s.on.z, 17, s.c[0] * 1.8, s.c[1] * 1.8, s.c[2] * 1.8, s.blink); } L.flush();
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mat.dispose(); this.lamps.dispose(); }
}
