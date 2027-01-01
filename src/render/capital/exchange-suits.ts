import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';
import { LOG } from './exchange-tape';

/** People in suits by the thousand: one drawing, and the card does the walking. They go along a line from end to end and begin again; who is out depends on the hour. */
export interface Lane { /** Where it starts and which way it goes, in the parent's axes. */ at: readonly [number, number, number]; along: readonly [number, number, number]; length: number; /** Who is on it. */ seed?: number }
export interface Stander { at: readonly [number, number, number]; /** Facing, radians: 0 is +z. */ a: number; /** How much lamplight is on them. */ lit?: number }
const SUIT: readonly Rgb[] = [[0.03, 0.033, 0.045], [0.06, 0.062, 0.07], [0.035, 0.05, 0.09], [0.1, 0.1, 0.1], [0.05, 0.065, 0.05], [0.13, 0.09, 0.06], [0.1, 0.03, 0.035], [0.2, 0.17, 0.12]], SKIN: readonly Rgb[] = [[0.5, 0.3, 0.2], [0.33, 0.18, 0.1], [0.16, 0.08, 0.045], [0.62, 0.42, 0.3], [0.24, 0.12, 0.07]], TIE: readonly Rgb[] = [[0.5, 0.06, 0.05], [0.6, 0.4, 0.1], [0.1, 0.3, 0.45], [0.1, 0.35, 0.2], [0.6, 0.6, 0.58]];
/** About a hundred and thirty triangles: two legs, a coat, arms, a head with hair, and a case. Facing +z, feet at 0. aT: limb (0 body 1 2 legs 3 4 arms), colour (0 suit 1 skin 2 shirt and tie 3 dark 4 case). */
function body(): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], l: number, k: number) => { const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], v = [d[0]! - a[0]!, d[1]! - a[1]!, d[2]! - a[2]!], n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], m = Math.hypot(...n) || 1, at = P.length / 3; for (const q of [a, b, c, d]) { P.push(...q); N.push(n[0]! / m, n[1]! / m, n[2]! / m); T.push(l, k); } I.push(at, at + 1, at + 2, at, at + 2, at + 3); };
  /** A column of six sides through rings of (y, rx, rz, x, z). */
  const tube = (rings: number[][], l: number, k: number, n = 6, cap = true) => { const at = (r: number[], i: number) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [r[3]! + Math.cos(a) * r[1]!, r[0]!, r[4]! + Math.sin(a) * r[2]!]; }; for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) quad(at(rings[j - 1]!, i + 1), at(rings[j - 1]!, i), at(rings[j]!, i), at(rings[j]!, i + 1), l, k); if (cap) { const r = rings[rings.length - 1]!; for (let i = 0; i < n; i += 2) quad([r[3]!, r[0]! + 0.01, r[4]!], at(r, i + 2), at(r, i + 1), at(r, i), l, k); } };
  for (const s of [1, -1]) { const l = s > 0 ? 1 : 2; tube([[0.07, 0.055, 0.06, s * 0.09, 0], [0.5, 0.06, 0.07, s * 0.09, 0], [0.9, 0.085, 0.09, s * 0.085, 0]], l, 0, 5, false); tube([[0, 0.05, 0.13, s * 0.09, 0.05], [0.07, 0.045, 0.1, s * 0.09, 0.03]], l, 3, 5); tube([[0.82, 0.04, 0.045, s * 0.26, 0.03], [1.12, 0.05, 0.055, s * 0.25, 0], [1.42, 0.06, 0.065, s * 0.2, 0]], s > 0 ? 3 : 4, 0, 5); tube([[0.72, 0.035, 0.045, s * 0.26, 0.04], [0.83, 0.03, 0.035, s * 0.26, 0.03]], s > 0 ? 3 : 4, 1, 4); }
  tube([[0.78, 0.2, 0.14, 0, 0], [1.02, 0.17, 0.12, 0, 0], [1.3, 0.215, 0.135, 0, 0], [1.44, 0.18, 0.1, 0, 0], [1.5, 0.07, 0.065, 0, 0]], 0, 0, 8); quad([-0.05, 1.12, 0.132], [0.05, 1.12, 0.132], [0.07, 1.46, 0.105], [-0.07, 1.46, 0.105], 0, 2);
  tube([[1.46, 0.05, 0.05, 0, 0.005], [1.56, 0.06, 0.07, 0, 0.015], [1.66, 0.075, 0.09, 0, 0.01], [1.74, 0.07, 0.085, 0, 0]], 0, 1, 7); tube([[1.64, 0.08, 0.06, 0, -0.045], [1.72, 0.084, 0.095, 0, -0.005], [1.79, 0.05, 0.06, 0, -0.01]], 0, 3, 7);
  for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const) quad([0.27 + a[0] * 0.05, 0.42, 0.03 + a[1] * 0.2], [0.27 + b[0] * 0.05, 0.42, 0.03 + b[1] * 0.2], [0.27 + b[0] * 0.05, 0.7, 0.03 + b[1] * 0.2], [0.27 + a[0] * 0.05, 0.7, 0.03 + a[1] * 0.2], 3, 4); quad([0.22, 0.7, 0.23], [0.32, 0.7, 0.23], [0.32, 0.7, -0.17], [0.22, 0.7, -0.17], 3, 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}
const PARS = `attribute vec2 aT; attribute vec4 iA, iB, iC; attribute vec3 iS, iK, iE; uniform float uTime, uOut, uPace, uLoud; uniform vec3 uMe; varying vec3 vCol; varying float vIn;
vec3 suitTurn(vec3 p, vec2 d) { return vec3(p.x * d.y + p.z * d.x, p.y, -p.x * d.x + p.z * d.y); }
vec3 suitLimb(vec3 p, float limb, float still, float ph, float w, float n) {
  if (limb < 0.5) return p; bool arm = limb > 2.5; float s = (limb == 1.0 || limb == 4.0) ? 1.0 : -1.0, y = arm ? 1.42 : 0.9, a = sin(ph) * s * (arm ? 0.38 : 0.52) * (1.0 - still);
  if (arm && still > 0.5) { float q = fract(w * 7.31), up = uLoud * (0.4 + 0.6 * q); a = -(up * (2.5 + 0.35 * sin(uTime * (5.0 + 4.0 * q) + w * 40.0)) * step(0.35, fract(w * 13.7 + limb * 0.37 + floor(uTime * 0.23 + w * 9.0) * 0.31)) + 0.12); }
  float c = cos(a), q2 = sin(a); p.y -= y * n; p = vec3(p.x, p.y * c - p.z * q2, p.y * q2 + p.z * c); p.y += y * n; return p; }`;
export class Suits {
  readonly mesh: THREE.Mesh; readonly u = { uTime: { value: 0 }, uOut: { value: 1 }, uPace: { value: 1 }, uLoud: { value: 0 }, uMe: { value: new THREE.Vector3(0, -1e4, 0) } }; private geo: THREE.InstancedBufferGeometry; private base: THREE.BufferGeometry; private mat: THREE.Material; private A: THREE.InstancedBufferAttribute; private B: THREE.InstancedBufferAttribute; private C: THREE.InstancedBufferAttribute;
  constructor(lit: LitUniforms, readonly max: number, seed: number, o: { dark?: boolean } = {}) {
    const g = (this.geo = new THREE.InstancedBufferGeometry()), b = (this.base = body()), r = new Rng(seed); g.setIndex(b.index); for (const k of ['position', 'normal', 'aT']) g.setAttribute(k, b.attributes[k]!); const f = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); g.setAttribute('iA', (this.A = f(4))); g.setAttribute('iB', (this.B = f(4))); g.setAttribute('iC', (this.C = f(4))); const S = f(3), K = f(3), E = f(3);
    for (let i = 0; i < max; i++) { const c = r.pick(SUIT), v = r.range(0.7, 1.25); S.setXYZ(i, c[0] * v, c[1] * v, c[2] * v); const s = r.pick(SKIN); K.setXYZ(i, ...s); const t = r.pick(TIE); E.setXYZ(i, ...t); } g.setAttribute('iS', S); g.setAttribute('iK', K); g.setAttribute('iE', E); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.85 }), lit, { key: `suits${o.dark ? 1 : 0}`, uniforms: this.u, vertPars: PARS,
      vertNormal: 'float still = step(iB.w, 0.01), w0 = iC.y; float gone = mod(iC.x + uTime * iB.w * uPace, max(iA.w, 0.1)); float ph0 = gone * 4.3; vec2 dir0 = normalize(iB.xz + vec2(1e-6, 0.0)); objectNormal = suitTurn(suitLimb(objectNormal, aT.x, still, ph0, w0, 0.0), dir0);',
      vertBegin: `{ vec3 p = suitLimb(transformed, aT.x, still, ph0, w0, 1.0); if (aT.y > 3.5 && (still > 0.5 || fract(w0 * 5.7) < 0.45)) p = vec3(0.27, 0.8, 0.0); p.y += (1.0 - still) * 0.025 * abs(cos(ph0)); p *= 0.93 + 0.14 * fract(w0 * 3.3); p = suitTurn(p, dir0);
        vec3 o = iA.xyz + iB.xyz * gone * (1.0 - still); vec2 side = vec2(dir0.y, -dir0.x); o.xz += side * iC.z; vec2 d = o.xz - uMe.xz; float l = length(d) + 1e-4; o.xz += side * sign(dot(d, side) + 1e-4) * (1.0 - smoothstep(0.35, 1.5, l)) * 0.9 * step(abs(o.y - uMe.y), 3.0);
        float e = min(gone, iA.w - gone), on = step(w0, uOut) * (still > 0.5 ? 1.0 : smoothstep(0.0, 0.7, e)); transformed = o + p * on; }
        vCol = aT.y < 0.5 ? iS : aT.y < 1.5 ? iK : aT.y < 2.5 ? iE : aT.y < 3.5 ? mix(vec3(0.012, 0.01, 0.009), vec3(0.22, 0.17, 0.1), step(0.75, fract(w0 * 9.1)) * step(1.5, position.y)) : vec3(0.08, 0.04, 0.02); vIn = iC.w;`,
      fragPars: 'varying vec3 vCol; varying float vIn;', color: 'diffuseColor.rgb = vCol;', emissive: 'totalEmissiveRadiance += vCol * vec3(1.0, 0.84, 0.62) * vIn;' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  /** Puts them on their lines, so many to a metre. A line always has the same people on it, whoever is looking and from where. */
  walk(lanes: readonly Lane[], thick: number) {
    let i = 0; const S = this.geo.getAttribute('iS') as THREE.InstancedBufferAttribute, K = this.geo.getAttribute('iK') as THREE.InstancedBufferAttribute, E = this.geo.getAttribute('iE') as THREE.InstancedBufferAttribute;
    for (const l of lanes) { const r = new Rng(l.seed ?? 1), m = Math.round(l.length * thick); for (let j = 0; j < m && i < this.max; j++, i++) { const back = r.chance(0.42), a = l.at, d = l.along, L = l.length, s = back ? -1 : 1; this.A.setXYZW(i, a[0] + (back ? d[0] * L : 0), a[1] + (back ? d[1] * L : 0), a[2] + (back ? d[2] * L : 0), L); this.B.setXYZW(i, d[0] * s, d[1] * s, d[2] * s, r.range(1.15, 1.9)); this.C.setXYZW(i, r.range(0, L), r.next(), r.range(-0.95, 0.95), 0); const c = r.pick(SUIT), v = r.range(0.7, 1.25); S.setXYZ(i, c[0] * v, c[1] * v, c[2] * v); K.setXYZ(i, ...r.pick(SKIN)); E.setXYZ(i, ...r.pick(TIE)); } }
    for (const a of [this.A, this.B, this.C, S, K, E]) a.needsUpdate = true; this.geo.instanceCount = i;
  }
  stand(list: readonly Stander[], seed: number) { const r = new Rng(seed); const n = Math.min(this.max, list.length); for (let i = 0; i < n; i++) { const q = list[i]!; this.A.setXYZW(i, ...q.at, 1); this.B.setXYZW(i, Math.sin(q.a), 0, Math.cos(q.a), 0); this.C.setXYZW(i, 0, r.next(), 0, q.lit ?? 0); } for (const a of [this.A, this.B, this.C]) a.needsUpdate = true; this.geo.instanceCount = n; }
  dispose() { this.geo.dispose(); this.base.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}

/** Slips of paper that go about the streets by themselves when everybody has gone home. In a box that goes along with whoever is looking. */
export class Papers {
  readonly mesh: THREE.Mesh; readonly u = { uTime: { value: 0 }, uMe: { value: new THREE.Vector3() }, uK: { value: 0 }, uDim: { value: 1 } }; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial;
  constructor(n = 260) {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.15, 0, -0.21, 0.15, 0, -0.21, 0.15, 0, 0.21, -0.15, 0, 0.21], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); const r = new Rng(77), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r.next(); this.geo.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); this.geo.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: `${LOG.v}attribute vec4 iR; uniform float uTime, uK; uniform vec3 uMe; varying float vL; void main() { float t = uTime * (0.7 + iR.w * 0.6), gust = 0.5 + 0.5 * sin(uTime * 0.21 + iR.z * 2.0); vec2 o = iR.xy * 70.0 + vec2(t * 2.3, t * 0.7 + 3.0 * sin(t * 0.3 + iR.z * 6.0)); o = mod(o - uMe.xz + 35.0, 70.0) - 35.0; float e = smoothstep(35.0, 28.0, max(abs(o.x), abs(o.y))) * step(iR.z, uK), h = 0.03 + gust * gust * iR.w * 1.3 * (0.6 + 0.4 * sin(t * 1.3)); float a = t * 2.6 + iR.z * 9.0, b = sin(t * 3.1) * gust * 1.4; vec3 p = position; p = vec3(p.x, p.y * cos(b) - p.z * sin(b), p.y * sin(b) + p.z * cos(b)); p = vec3(p.x * cos(a) + p.z * sin(a), p.y, -p.x * sin(a) + p.z * cos(a)); vL = 0.6 + 0.4 * cos(b); gl_Position = projectionMatrix * modelViewMatrix * vec4(p * e + vec3(uMe.x + o.x, uMe.y + h, uMe.z + o.y), 1.0);\n${LOG.v1}\n}`, fragmentShader: `${LOG.f}uniform float uDim; varying float vL; void main() {\n${LOG.f1}\n gl_FragColor = vec4(vec3(0.5, 0.46, 0.38) * vL * uDim, 1.0); }` });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
