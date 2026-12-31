import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';
import type { World } from '../world';
import { type Beast, LONG, WIDE, highAt, wideAt } from './animal-body';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Things like rays that live off its crumbs, each as big as a freighter. They are here so that one can see how big it is. */
export class Shoal {
  readonly mesh: THREE.InstancedMesh; private mat: THREE.MeshStandardMaterial; private geo: THREE.BufferGeometry; private u = { uTime: { value: 0 } };
  private all: { u: number; a: number; out: number; v: number; ph: number; s: number }[] = []; private m = new THREE.Matrix4(); private p = V(); private q = V(); private x = V(); private y = V(); private z = V();
  constructor(_w: World, lit: LitUniforms, private beast: Beast, n: number) {
    const r = new Rng(0x5a01), P: number[] = [], S: number[] = [], I: number[] = [], W = 12, H = 6;
    for (let j = 0; j <= H; j++) for (let i = -W; i <= W; i++) { const f = i / W, k = j / H, ch = (1 - Math.abs(f)) ** 0.7; P.push(f * 34, Math.sin(k * Math.PI) * 5 * ch, -10 + 14 * Math.abs(f) ** 1.4 + k * 30 * ch); S.push(Math.abs(f), k); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W * 2; i++) { const o = j * (W * 2 + 1) + i, k = o + W * 2 + 1; I.push(o, k, o + 1, o + 1, k, k + 1); }
    const at = P.length / 3; for (let j = 0; j <= 10; j++) { const k = j / 10; P.push(-1.4 * (1 - k), 0, 18 + k * 62, 1.4 * (1 - k), 0, 18 + k * 62); S.push(0, 1 + k, 0, 1 + k); if (j < 10) { const o = at + j * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2)); g.setIndex(I); g.computeVertexNormals();
    for (let i = 0; i < n; i++) { const g0 = r.int(0, 7); this.all.push({ u: 0.06 + g0 * 0.095 + r.range(0, 0.07), a: g0 * 1.9 + r.range(-0.4, 0.4), out: r.range(90, 620), v: r.range(0.7, 1.3), ph: r.range(0, TAU), s: r.range(0.7, 1.6) }); }
    g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(this.all.map((q) => q.ph)), 1));
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), lit, { key: 'long-shoal', uniforms: this.u, vertPars: 'attribute vec2 aS; attribute float aPh; uniform float uTime; varying vec2 vS;', vertBegin: 'vS = aS; transformed.y += sin(uTime * 1.6 + aPh - aS.x * 1.4) * 13.0 * aS.x * aS.x + sin(uTime * 1.3 + aPh + aS.y * 3.0) * 1.6 * max(aS.y - 1.0, 0.0) * 4.0;', fragPars: 'varying vec2 vS;', color: 'diffuseColor.rgb = mix(vec3(0.1, 0.13, 0.17), vec3(0.3, 0.33, 0.33), smoothstep(0.7, 1.0, vS.x));', emissive: 'totalEmissiveRadiance += vec3(0.25, 0.8, 1.0) * (smoothstep(0.82, 0.98, vS.x) * 1.4 + smoothstep(1.9, 2.0, vS.y) * 6.0 + 0.03);' });
    this.mesh = new THREE.InstancedMesh(g, this.mat, n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  update(t: number, _dt: number) {
    this.u.uTime.value = t % 3600; const { p, q, x, y, z, m } = this;
    this.all.forEach((f, i) => {
      const spot = (k: number, o: THREE.Vector3) => { const u = f.u + 0.03 * Math.sin(t * 0.04 * f.v + f.ph + k), a = f.a + 0.35 * Math.sin(t * 0.06 * f.v + f.ph * 2 + k * 1.5), r = 1 + (f.out + 90 * Math.sin(t * 0.13 + f.ph)) / (wideAt(u) * WIDE); return this.beast.place(o.set(Math.cos(a) * wideAt(u) * WIDE * r, Math.sin(a) * highAt(u) * WIDE * r + (Math.sin(a) > 0 ? f.out * 0.7 : 0), u * LONG), o); };
      spot(0, p); spot(0.05, q); this.beast.place(x.set(0, 0, (f.u - 0.02) * LONG), x); this.beast.place(y.set(0, 0, f.u * LONG), y); z.copy(x).sub(y).normalize().multiplyScalar(60).add(q).sub(p).normalize().negate();
      x.crossVectors(y.set(0, 1, 0), z).normalize(); y.crossVectors(z, x); m.makeBasis(x, y, z).scale(q.setScalar(f.s)).setPosition(p); this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.geo.dispose(); this.mat.dispose(); }
}
