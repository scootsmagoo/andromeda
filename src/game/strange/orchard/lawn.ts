import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { LitUniforms } from '../../../render/lit';
import type { V3 } from './plan';
import { v } from './plan';
import { blades, type Own, type Shared } from './stuff';

/** Grass, only on the world underfoot and only as far as its horizon, which is never far. */
const MOST = 11000, FAR = 11.5;
type Sow = (u: V3, h: number, r: Rng) => [number, Rgb] | null;
export class Lawn {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private A = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private B = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private sown = new Map<string, Float32Array>(); private work: { key: string; it: Generator<void, Float32Array> } | null = null; private key = ''; private at = v(1e9); private mat: THREE.MeshStandardMaterial; private mine: { uIn: { value: number }; uGrow: { value: number }; uFeet: { value: V3 } } & Own;
  constructor(lit: LitUniforms, s: Shared, o: Own) {
    const P: number[] = [], N: number[] = [], I: number[] = [], L = [0, 0.35, 0.7, 1]; L.forEach((y, i) => { if (i < 3) { P.push(-1, y, 0, 1, y, 0); N.push(0, 0.6, 1, 0, 0.6, 1); } else { P.push(0, y, 0); N.push(0, 0.6, 1); } }); I.push(0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6);
    // A flower's head wants something across the top.
    this.g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); this.g.setIndex(I); this.g.setAttribute('iA', this.A); this.g.setAttribute('iB', this.B); this.g.instanceCount = 0;
    this.mine = { ...o, uIn: { value: 1 }, uGrow: { value: 1 }, uFeet: { value: v() } }; this.mat = blades(lit, s, this.mine); const was = this.mat.onBeforeCompile; this.mat.onBeforeCompile = (sh, r) => { was.call(this.mat, sh, r); Object.assign(sh.uniforms, this.mine); }; this.mesh = new THREE.Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  /** `inside`: 1 on a ball, -1 within one. */
  static *sow(R: number, ground: (u: V3) => number, n: number, f: Sow, seed: number, inside = 1): Generator<void, Float32Array> {
    const r = new Rng(seed), L: number[] = [], u = v(); for (let i = 0; i < n; i++) { const y = 2 * r.next() - 1, a = r.next() * 6.28318, s = Math.sqrt(1 - y * y); u.set(Math.cos(a) * s, y, Math.sin(a) * s); const h = ground(u), q = f(u, h, r); if (q && Math.abs(q[0]) > 0.02) { const k = R + inside * h - inside * 0.02; L.push(u.x * k, u.y * k, u.z * k, q[0], q[1][0], q[1][1], q[1][2], r.next()); } if (i % 400 === 399) yield; } return new Float32Array(L);
  }
  forget(key: string) { this.sown.delete(key); if (this.key === key) this.key = ''; }
  /** `make` starts the sowing of the world called `key`. `own` is its light; `feet` from its middle. */
  update(key: string, own: Own, feet: V3, inside: number, grow: number, make: () => Generator<void, Float32Array> | null) {
    this.mine.uWC.value = own.uWC.value; this.mine.uWR.value = own.uWR.value; this.mine.uAir.value.copy(own.uAir.value); this.mine.uRipe.value = own.uRipe.value; this.mine.uRipeC.value.copy(own.uRipeC.value); this.mine.uIn.value = inside; this.mine.uGrow.value = grow; this.mine.uFeet.value.copy(feet);
    if (!this.sown.has(key) && this.work?.key !== key) { const it = make(); if (it) this.work = { key, it }; else this.sown.set(key, new Float32Array(0)); }
    if (this.work) { const t = performance.now(); while (performance.now() - t < 1.6) { const n = this.work.it.next(); if (n.done) { this.sown.set(this.work.key, n.value); this.work = null; break; } } }
    const L = this.sown.get(key); if (!L) { this.g.instanceCount = 0; this.key = ''; return; } if (this.key === key && this.at.distanceToSquared(feet) < 1.7) return; this.key = key; this.at.copy(feet);
    let n = 0; const a = this.A.array as Float32Array, b = this.B.array as Float32Array; for (let i = 0; i < L.length && n < MOST; i += 8) { const x = L[i]! - feet.x, y = L[i + 1]! - feet.y, z = L[i + 2]! - feet.z; if (x * x + y * y + z * z > FAR * FAR) continue; const o = n * 4; a[o] = L[i]!; a[o + 1] = L[i + 1]!; a[o + 2] = L[i + 2]!; a[o + 3] = L[i + 3]!; b[o] = L[i + 4]!; b[o + 1] = L[i + 5]!; b[o + 2] = L[i + 6]!; b[o + 3] = L[i + 7]!; n++; }
    this.g.instanceCount = n; this.A.clearUpdateRanges(); this.B.clearUpdateRanges(); this.A.addUpdateRange(0, n * 4); this.B.addUpdateRange(0, n * 4); this.A.needsUpdate = this.B.needsUpdate = true;
  }
  dispose() { this.g.dispose(); this.mat.dispose(); }
}
