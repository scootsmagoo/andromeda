import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { patchLit, type LitUniforms } from './lit';

/**
 * Things that grew: leaves, stems, caps and glowing beads, in one mesh with one material. y is up and the ground is y 0. Every
 * vertex knows its colour, how much it glows and how far the wind may push it. `Ripples` go outwards through all of it from
 * wherever a foot came down.
 */
type P3 = readonly [number, number, number];
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Sprig {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private g: number[] = []; private i: number[] = [];
  /** Where the next things go. */ m = new THREE.Matrix4(); private nm = new THREE.Matrix3();
  get count() { return this.p.length / 3; }
  /** What there is so far, for whoever has to walk into it. */
  solid<T>(fn: (pos: number[], idx: number[]) => T): T { return fn(this.p, this.i); }
  at(x: number, y: number, z: number, fn: () => void, yaw = 0, s = 1, lean = 0) { const was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, yaw, 0, 'YXZ')), v(s, s, s))); fn(); this.m = was; return this; }
  private put(q: THREE.Vector3, n: THREE.Vector3, c: Rgb, glow: number, sway: number) {
    this.nm.getNormalMatrix(this.m); const a = q.clone().applyMatrix4(this.m), b = n.clone().applyMatrix3(this.nm).normalize();
    this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.c.push(...c); this.g.push(glow, sway); return this.p.length / 3 - 1;
  }
  /** A leaf or a blade of something, from `a` along `d`, falling over as it goes. Rounded normals, so that a tuft reads as one soft thing. */
  leaf(a: P3, d: P3, len: number, wide: number, droop: number, c0: Rgb, c1: Rgb, o: { glow?: number; sway?: number; n?: number; base?: number; round?: number } = {}) {
    const n = o.n ?? 4, dir = v(...d).normalize(), side = v(0, 1, 0).cross(dir); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
    const at = v(...a), q = at.clone(), t = dir.clone(), nor = v(); let prev = -1;
    for (let k = 0; k <= n; k++) {
      const f = k / n, w = wide * (o.base ? Math.max(o.base * (1 - f), Math.sin(Math.PI * Math.min(1, f * 0.9 + 0.1))) : Math.sin(Math.PI * (0.12 + 0.88 * f))) * 0.5, c: Rgb = [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
      nor.crossVectors(t, side).normalize(); if (nor.y < 0) nor.negate(); nor.lerp(v(q.x, 0.35, q.z).normalize(), o.round ?? 0.45);
      const s = (o.sway ?? 0.05) * f * f, l = this.put(v().copy(q).addScaledVector(side, -w), nor, c, (o.glow ?? 0) * f, s); this.put(v().copy(q).addScaledVector(side, w), nor, c, (o.glow ?? 0) * f, s);
      if (prev >= 0) this.i.push(prev, l, prev + 1, prev + 1, l, l + 1);
      prev = l; q.addScaledVector(t, len / n); t.y -= (droop / n) * (0.6 + f); t.normalize();
    }
  }
  /** A stem through points, with a thickness at each. */
  stem(pts: readonly P3[], r: readonly number[], c: (f: number) => Rgb, o: { glow?: (f: number, a: number) => number; sway?: number; n?: number; rough?: number; seed?: number } = {}) {
    const m = o.n ?? 7, curve = pts.map((q) => v(...q)); let prev = -1; const e = v(1, 0, 0.01), b = v(), t = v();
    curve.forEach((q, k) => {
      t.copy(curve[Math.min(k + 1, curve.length - 1)]!).sub(curve[Math.max(k - 1, 0)]!).normalize(); e.addScaledVector(t, -e.dot(t)).normalize(); b.crossVectors(t, e);
      const f = k / (curve.length - 1), first = this.count;
      for (let j = 0; j <= m; j++) { const a = (j / m) * TAU, nor = v().addScaledVector(e, Math.cos(a)).addScaledVector(b, Math.sin(a)), k1 = 1 + (o.rough ?? 0) * Math.sin(a * 3 + k * 1.3 + (o.seed ?? 0)) * Math.sin(a * 5 - k * 0.7); this.put(v().copy(q).addScaledVector(nor, r[k]! * k1), nor, c(f), o.glow?.(f, a) ?? 0, (o.sway ?? 0) * f * f); }
      if (prev >= 0) for (let j = 0; j < m; j++) this.i.push(prev + j, prev + j + 1, first + j, first + j, prev + j + 1, first + j + 1);
      prev = first;
    });
  }
  /** Round, or flattened, or a cap with an underside. */
  blob(x: number, y: number, z: number, r: number, c: Rgb, o: { glow?: number; sq?: P3; sway?: number; n?: number; top?: number } = {}) {
    const n = o.n ?? 8, m = Math.ceil(n * 0.7), sq = o.sq ?? [1, 1, 1], first = this.count;
    for (let j = 0; j <= m; j++) for (let k = 0; k <= n; k++) { const a = (k / n) * TAU, b = (j / m) * Math.PI * (o.top ?? 1), nor = v(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); this.put(v(x + nor.x * r * sq[0], y + nor.y * r * sq[1], z + nor.z * r * sq[2]), nor.set(nor.x / sq[0], nor.y / sq[1], nor.z / sq[2]).normalize(), c, o.glow ?? 0, o.sway ?? 0); }
    for (let j = 0; j < m; j++) for (let k = 0; k < n; k++) { const a = first + j * (n + 1) + k, b = a + n + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  /** Any grid of points, `w` + 1 across: normals are worked out from the lie of it. */
  sheet(w: number, h: number, f: (i: number, j: number) => { p: P3; c: Rgb; glow?: number; sway?: number }) {
    const first = this.count, pts = Array.from({ length: (w + 1) * (h + 1) }, (_, k) => f(k % (w + 1), Math.floor(k / (w + 1)))), P = (i: number, j: number) => v(...pts[Math.max(0, Math.min(h, j)) * (w + 1) + Math.max(0, Math.min(w, i))]!.p);
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const q = pts[j * (w + 1) + i]!, nor = P(i, j + 1).sub(P(i, j - 1)).cross(P(i + 1, j).sub(P(i - 1, j))); if (nor.lengthSq() < 1e-12) nor.set(0, 1, 0); this.put(v(...q.p), nor.normalize(), q.c, q.glow ?? 0, q.sway ?? 0); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = first + j * (w + 1) + i, b = a + w + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 2));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

export const RIPPLES = 8;
export interface SprigUniforms { [k: string]: THREE.IUniform; uTime: { value: number }; /** x, z, when it started, how strong. */ uRip: { value: THREE.Vector4[] }; uGlow: { value: number } }
export const sprigUniforms = (): SprigUniforms => ({ uTime: { value: 0 }, uRip: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) }, uGlow: { value: 1 } });
/** Metres a second that light goes through a grove. */
export const RIPPLE_PACE = 8.5;
export function sprigMat(lit: LitUniforms, u: SprigUniforms, wet = false, detail: THREE.Texture | null = null): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: wet ? 0.35 : 0.75 }), lit, {
    key: `sprig${wet ? '-wet' : ''}${detail ? '-bark' : ''}`, uniforms: detail ? { ...u, uDetail: { value: detail } } : u,
    vertPars: 'attribute vec2 aG; uniform float uTime; varying vec2 vG; varying vec3 vAt;',
    vertBegin: `vG = aG; vAt = transformed;
      { vec4 wq = vec4(transformed, 1.0); float ph = wq.x * 0.5 + wq.z * 0.4; transformed.x += aG.y * (sin(uTime * 1.3 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.7)); transformed.z += aG.y * 0.7 * sin(uTime * 1.1 + ph * 1.4 + 1.0); }`,
    fragPars: `varying vec2 vG; varying vec3 vAt; uniform float uTime, uGlow; uniform vec4 uRip[${RIPPLES}];${detail ? ' uniform sampler2D uDetail;' : ''}`,
    // Long grain up and down, and only on what does not glow.
    color: detail ? 'float bk = texture2D(uDetail, vec2(vAt.x + vAt.z * 0.7, vAt.y * 0.3) * 0.55).r * 0.6 + texture2D(uDetail, vec2(vAt.x - vAt.z * 0.8, vAt.y * 0.22) * 1.9).r * 0.4; diffuseColor.rgb *= mix(0.25 + 1.5 * bk * bk * 2.0, 1.0, step(0.1, vG.x));' : undefined,
    emissive: `{ float rip = 0.0; for (int i = 0; i < ${RIPPLES}; i++) { float age = uTime - uRip[i].z; if (age < 0.0 || age > 5.0) continue; float d = length(vAt.xz - uRip[i].xy), w = 0.7 + age * 0.35; rip += uRip[i].w * exp(-pow((d + vAt.y * 0.35 - age * ${RIPPLE_PACE.toFixed(1)}) / w, 2.0)) * exp(-age * 0.75); }
      totalEmissiveRadiance += vColor.rgb * vG.x * uGlow * (1.0 + 0.12 * sin(uTime * 0.9 + vAt.x * 0.7 + vAt.z * 0.9) + 5.0 * rip) + vColor.rgb * rip * 0.35; }`,
    thin: 'vec3(0.7)',
  });
}

// ---- What grows wild and is worth stopping for

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dim = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
export type PlantKind = 'berry' | 'reed' | 'vine';
/** The plant, and separately whatever is taken when it is picked. */
export function drawPlant(kind: PlantKind, seed: number, leafy: Rgb): { rest: THREE.BufferGeometry; crop: THREE.BufferGeometry } {
  const r = new Rng(seed), k = new Sprig(), q = new Sprig(), g0 = dim(leafy, 0.35), g1 = dim(leafy, 1.15);
  if (kind === 'berry') {
    for (let s = 0; s < 11; s++) {
      const a = s * 2.4 + r.range(-0.3, 0.3), out = r.range(0.25, 0.75), h = r.range(0.55, 1.15), ex = Math.cos(a) * out, ez = Math.sin(a) * out;
      k.stem([[ex * 0.12, 0, ez * 0.12], [ex * 0.45, h * 0.55, ez * 0.45], [ex * 0.85, h * 0.92, ez * 0.85], [ex * 1.15, h * 0.86, ez * 1.15]], [0.02, 0.016, 0.011, 0.005], () => [0.13, 0.07, 0.05], { n: 5, sway: 0.03 });
      for (let l = 0; l < 13; l++) { const f = r.range(0.25, 1.05), b = r.range(0, TAU); k.leaf([ex * f * 1.05, h * Math.min(0.95, f * 1.05), ez * f * 1.05], [Math.cos(b) + Math.cos(a) * 0.5, r.range(0, 0.7), Math.sin(b) + Math.sin(a) * 0.5], r.range(0.16, 0.27), 0.11, 0.9, mix(g0, g1, 0.35), mix(g1, [0.5, 0.18, 0.12], r.next() * 0.25), { sway: 0.04, n: 3 }); }
      for (let b = 0; b < 4; b++) { const x = ex * (0.75 + b * 0.14) + r.range(-0.05, 0.05), z = ez * (0.75 + b * 0.14) + r.range(-0.05, 0.05), y = h * 0.8 - r.range(0.02, 0.14); q.stem([[x, y + 0.09, z], [x, y, z]], [0.004, 0.004], () => [0.2, 0.1, 0.05], { n: 3 }); q.blob(x, y, z, r.range(0.034, 0.05), [0.85, 0.15, 0.26], { glow: 2.6, n: 7 }); }
    }
  } else if (kind === 'reed') {
    const pale: Rgb = mix(leafy, [0.55, 0.45, 0.2], 0.55);
    for (let s = 0; s < 34; s++) { const a = r.range(0, TAU), d = Math.sqrt(r.next()) * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d; k.leaf([x, 0, z], [x * 0.4, 1, z * 0.4], r.range(0.12, 0.3), 0.035, 0.1, dim(pale, 0.5), pale, { n: 1, sway: 0, base: 1 }); q.leaf([x, 0.1, z], [x * 0.7 + r.range(-0.1, 0.1), 1, z * 0.7 + r.range(-0.1, 0.1)], r.range(1.1, 2.1), 0.045, 0.35, dim(pale, 0.55), pale, { n: 5, sway: 0.16, base: 1, round: 0.3 }); }
    for (let s = 0; s < 9; s++) { const a = r.range(0, TAU), d = r.range(0.05, 0.32), x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.range(1.6, 2.3); q.stem([[x, 0, z], [x * 1.2, h * 0.6, z * 1.2], [x * 1.5, h, z * 1.5]], [0.012, 0.01, 0.007], () => dim(pale, 0.8), { n: 4, sway: 0.16 }); q.blob(x * 1.5, h, z * 1.5, 0.05, [0.52, 0.36, 0.2], { sq: [0.75, 3.4, 0.75], sway: 0.16, n: 7 }); }
  } else {
    for (let s = 0; s < 6; s++) {
      const a = s * 1.05 + r.range(-0.2, 0.2), L = r.range(0.9, 1.9), pts: P3[] = Array.from({ length: 7 }, (_, i) => { const f = i / 6, b = a + Math.sin(f * 5 + s) * 0.3; return [Math.cos(b) * L * f, 0.06 + 0.1 * Math.abs(Math.sin(f * 7 + s)), Math.sin(b) * L * f]; });
      k.stem(pts, pts.map((_, i) => 0.026 - i * 0.003), () => dim(leafy, 0.6), { n: 5 });
      pts.slice(1).forEach((p, i) => { for (const w of [-1, 1]) { const b = a + w * 1.3 + r.range(-0.3, 0.3); k.stem([[p[0], p[1], p[2]], [p[0] + Math.cos(b) * 0.12, p[1] + 0.2, p[2] + Math.sin(b) * 0.12]], [0.007, 0.006], () => g1, { n: 3 }); for (let j = 0; j < 5; j++) { const c = b + (j - 2) * 1.1; k.leaf([p[0] + Math.cos(b) * 0.12, p[1] + 0.2, p[2] + Math.sin(b) * 0.12], [Math.cos(c), 0.22, Math.sin(c)], 0.2 - i * 0.012, 0.15, 0.8, mix(g0, g1, 0.5), g1, { n: 3, sway: 0.012 }); } } });
    }
    q.blob(0, 0.05, 0, 0.01, leafy, { n: 3 });
  }
  return { rest: k.build(), crop: q.build() };
}
