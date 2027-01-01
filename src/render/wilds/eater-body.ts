import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { FOLDS, FOLD_GLSL, HALF, HEART, HEART_R, SUN } from './eater-shape';

/** The Star-Eater as it is seen. Everything is in its own axes, kilometres, in groups that are a thousand times life size. */
type V3 = THREE.Vector3;
export const ADD = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const PV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LV = '\n#include <logdepthbuf_vertex>\n', PF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', LF = '\n#include <logdepthbuf_fragment>\n';
export type Shared = ReturnType<typeof shared>;
export const shared = (w: World) => ({
  ...w.pipe.depthUniforms, uNil: { value: 0 }, uT: { value: 0 }, uOpen: { value: new Array<number>(FOLDS).fill(0) }, uSunD: { value: SUN.clone() },
  /** How much of the fire there is to see it by. */ uFire: { value: 0 }, /** The heart: 0 dark, 1 alight. */ uHeart: { value: 0 }, /** Where the counting has got to, up the folds, and how bright it is. */ uCount: { value: new THREE.Vector2(0, 0) },
  /** How far the stars have got on their way home, seconds. */ uOut: { value: -1 }, /** How full of stars it is. */ uFull: { value: 1 }, uEye: { value: new THREE.Vector3() },
});
/** Strokes in fives, one put through each four: what it is covered in, at every size. And what light there is on it. */
const SKIN = /* glsl */ `
uniform vec3 uSunD, uEye; uniform float uFire, uHeart; uniform vec2 uCount;
float tally(vec2 p, float aa, float some) {
  vec2 c = floor(p), f = fract(p); float h = hash12(c + 7.3); if (h > some || aa > 0.22) return 0.0; float n = 1.0 + floor(hash12(c + 31.7) * 4.99 + 0.6), w = 0.02 + aa, k = 0.0;
  for (int i = 0; i < 4; i++) { if (float(i) >= n) break; float x = 0.2 + 0.17 * float(i) + 0.03 * (hash12(c + float(i) * 3.1) - 0.5) + (f.y - 0.5) * 0.05; k = max(k, smoothstep(w, w * 0.3, abs(f.x - x)) * smoothstep(0.1, 0.1 + aa + 0.04, f.y) * smoothstep(0.9, 0.86 - aa, f.y)); }
  if (n > 4.5) { float d = abs((f.y - 0.5) - (f.x - 0.46) * 0.72) * 0.81; k = max(k, smoothstep(w, w * 0.3, d) * smoothstep(0.06, 0.1, f.x) * smoothstep(0.88, 0.84, f.x)); }
  return k * smoothstep(0.22, 0.07, aa);
}
// q: kilometres over the skin. n: out of it. p: where. v: to the eye. The inside is the side with the stars.
vec3 hideLook(vec2 q, float up, vec3 n, vec3 p, vec3 v, float inside) {
  float aa = max(length(dFdx(q)), length(dFdy(q))); vec3 f = inside > 0.5 ? -n : n;
  float d = 0.5; d += (vnoise(vec3(q * vec2(0.9, 0.16), 1.0)) - 0.5) * 0.9 * smoothstep(2.0, 0.3, aa); d += (vnoise(vec3(q * vec2(5.0, 2.2), 3.0)) - 0.5) * 0.7 * smoothstep(0.3, 0.05, aa); d += (vnoise(vec3(q * 31.0, 5.0)) - 0.5) * 0.6 * smoothstep(0.05, 0.008, aa);
  // Pleats, along it.
  float pl = sin(q.x * 2.1 + 1.6 * vnoise(vec3(q * 0.07, 2.0))); d *= 1.0 + 0.45 * pl * smoothstep(3.0, 0.5, aa); d = max(d, 0.0);
  float sun = max(dot(f, uSunD), 0.0), ring = max(dot(f, normalize(vec3(p.x, 24.0, p.z) + 1e-3)), 0.0), rim = pow(1.0 - abs(dot(n, v)), 3.5);
  vec3 base = mix(vec3(0.034, 0.02, 0.05), vec3(0.02, 0.018, 0.062), inside);
  vec3 c = base * d * (vec3(1.0, 0.95, 0.9) * sun * 0.7 + vec3(3.6, 1.15, 0.5) * uFire * (0.025 + 0.6 * ring * ring * exp(-pow((p.y - 6.0) / 38.0, 2.0))) * (1.0 - 0.8 * inside) + 0.03);
  c += vec3(0.55, 0.13, 0.12) * rim * (0.02 + 0.42 * uFire) * (1.0 - inside);
  float wave = exp(-pow((up - uCount.x) * 9.0, 2.0)) * uCount.y;
  float t = tally(q / 7.5, aa / 7.5, 0.55) * 0.55 + tally(q / 1.3 + 3.0, aa / 1.3, 0.6) * 0.6 + tally(q / 0.21 + 9.0, aa / 0.21, 0.7) * 0.7;
  float told = step(0.35, vnoise(vec3(q * 0.21, 9.0)));
  c += mix(vec3(0.42, 0.56, 1.0), vec3(1.0, 0.72, 0.36), uHeart) * t * ((0.03 + 0.1 * told) * uFire + 1.5 * wave) * (1.0 - 0.7 * inside);
  // From the heart, when it is alight.
  vec3 h = vec3(${HEART.x}.0, ${HEART.y}.0, ${HEART.z}.0) - p; float l = length(h); c += (inside > 0.5 ? vec3(1.5, 0.72, 0.26) : vec3(0.5, 0.15, 0.06)) * uHeart * (0.25 + 0.75 * max(dot(f, h / max(l, 0.1)), 0.0)) * exp(-l / 62.0) * (0.45 + 0.55 * d);
  return c;
}`;

/** The six folds of it. */
function folds(u: Shared, nu: number, nv: number): THREE.Mesh {
  const P: number[] = [], I: number[] = []; for (let i = 0; i < FOLDS; i++) { const o = P.length / 3; for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) P.push(a / nu, (b / nv) * 2 - 1, i); for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const q = o + a * (nv + 1) + b, r = q + nv + 1; I.push(q, r, q + 1, q + 1, r, r + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `${PV}${FOLD_GLSL}\nvarying vec3 vP, vN, vQ; void main() { vQ = position; vP = foldAt(position.z, position.x, position.y); vN = foldN(position.z, clamp(position.x, 0.004, 0.996), position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);${LV}}`,
    fragmentShader: `${PF}varying vec3 vP, vN, vQ; uniform float uT;\n${NOISE_GLSL}\n${SKIN}\nvoid main() {${LF}
      float w = ${HALF} * (8.0 + 40.0 * sin(3.1416 * clamp(vQ.x, 0.0, 1.0))), e = (1.0 - abs(vQ.y)) * w, torn = vnoise(vec3(vQ.x * 46.0, vQ.y * 2.0, vQ.z)) * 1.1 + vnoise(vec3(vQ.x * 260.0, 1.0, vQ.z)) * 0.3; if (e < torn - 0.35 && vQ.x > 0.05) discard;
      vec3 n = normalize(vN), v = normalize(uEye - vP); float inside = step(dot(n, v), 0.0); vec2 q = vec2(vQ.y * w, vQ.x * 150.0 + vQ.z * 400.0); vec3 c = hideLook(q, vQ.x, n, vP, v, inside);
      // The hem of it is hot where the fire has been drawn past, and the threads the stars hang on run up the inside.
      float hem = exp(-max(e - torn, 0.0) * 1.9); c += vec3(0.9, 0.1, 0.2) * hem * hem * (0.3 * uFire + 0.8 * uHeart) + vec3(1.5, 1.05, 0.72) * exp(-max(e - torn, 0.0) * 9.0) * (0.75 * uFire + 0.9 * uHeart) * (0.35 + 0.9 * vnoise(vec3(vQ.x * 70.0, vQ.z * 9.0, uT * 0.4)));
      if (inside > 0.5) { float x = vQ.y * 6.5, k = abs(fract(x) - 0.5), a = fwidth(x); c += vec3(0.5, 0.62, 1.0) * smoothstep(0.03 + a, 0.0, 0.5 - k) * 0.14 * min(1.0, 0.03 / max(a, 1e-4) + 0.25); }
      gl_FragColor = vec4(c, 1.0); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}

/** Rods, claws, strings and feelers: any number of bent, tapering limbs in one draw. */
export class Limbs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private A; private B; private C; n = 0;
  constructor(u: Shared, readonly cap: number) {
    const g = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = [], L = 18, S = 7; for (let i = 0; i <= L; i++) for (let j = 0; j <= S; j++) P.push(i / L, (j / S) * Math.PI * 2, 0); for (let i = 0; i < L; i++) for (let j = 0; j < S; j++) { const q = i * (S + 1) + j, r = q + S + 1; I.push(q, r, q + 1, q + 1, r, r + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const at = (k: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = at('aA'); this.B = at('aB'); this.C = at('aC'); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `${PV}attribute vec4 aA, aB, aC; varying vec3 vP, vN; varying vec2 vQ; void main() {
      float t = position.x, k = 1.0 - t; vec3 p = aA.xyz * k * k + aB.xyz * 2.0 * k * t + aC.xyz * t * t, d = (aB.xyz - aA.xyz) * k + (aC.xyz - aB.xyz) * t; float l = length(d); d = l > 1e-6 ? d / l : vec3(0.0, 1.0, 0.0);
      vec3 x = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), y = cross(d, x); float r = mix(aA.w, aC.w, t); vN = x * cos(position.y) + y * sin(position.y); vP = p + vN * r; vQ = vec2(position.y * r, t * aB.w + float(gl_InstanceID) * 3.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);${LV}}`,
    fragmentShader: `${PF}varying vec3 vP, vN; varying vec2 vQ;\n${NOISE_GLSL}\n${SKIN}\nvoid main() {${LF} vec3 n = normalize(vN); gl_FragColor = vec4(hideLook(vQ * 2.4, fract(vQ.y * 0.05), n, vP, normalize(uEye - vP), 0.0) * 1.6, 1.0); }` })); this.mesh.frustumCulled = false;
  }
  begin() { this.n = 0; }
  /** From `a`, bending by `b`, to `c`; `r0` and `r1` thick at the ends. */
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, r0: number, r1: number) { if (this.n >= this.cap) return; const i = this.n++; this.A.setXYZW(i, ax, ay, az, r0); this.B.setXYZW(i, bx, by, bz, Math.hypot(cx - ax, cy - ay, cz - az)); this.C.setXYZW(i, cx, cy, cz, r1); }
  flush() { this.mesh.geometry.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** What a star looks like from any distance: a round of fire if there are dots enough, or else a point with a glow. `vS`: size in dots of the round. */
const STAR = /* glsl */ `
vec3 starLook(vec2 q, vec3 c, float wide, float seed) {
  float r = length(q) * 7.0, s = 0.0; vec3 o = vec3(0.0); if (r < 1.0 && wide > 2.0) { float z = sqrt(max(1.0 - r * r, 0.0)); vec3 p = vec3(q * 7.0, z) * 2.3 + seed * 17.0; float n = vnoise(p * 2.0 + uT * 0.12) * 0.6 + vnoise(p * 6.0 - uT * 0.2) * 0.4; o = mix(c * c * 0.7, mix(c, vec3(1.0), 0.45), smoothstep(0.25, 0.75, n)) * (0.5 + 0.7 * z) * 1.5; }
  float g = exp(-max(r - 1.0, 0.0) * 1.5) * 0.55 * step(1.0, r) + 0.05 * max(1.0 - length(q), 0.0) + (wide > 2.0 ? 0.0 : exp(-r * r * 1.3) * 1.4); return (o + c * g) * smoothstep(1.0, 0.7, length(q));
}`;
/** Everything it has taken, hung on threads up the insides of the folds. A draw for the lot. On the way out each goes its own way. */
function hoard(u: Shared, n: number): THREE.Mesh {
  const r = new Rng(4111), A = new Float32Array(n * 4), C = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const w = r.next(); A.set([0.1 + 0.88 * r.next() ** 0.9, ((Math.floor(r.next() * 13) - 6) / 6.5) * 0.985, i % FOLDS, 0.16 + 0.42 * r.next() ** 5], i * 4); const c = w < 0.3 ? [1, 0.5, 0.24] : w < 0.62 ? [1, 0.84, 0.58] : w < 0.85 ? [0.86, 0.92, 1] : [0.5, 0.7, 1]; C.set([...c, r.next()], i * 4); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ ...ADD, uniforms: u, vertexShader: `attribute vec4 aA, aC; uniform vec2 uRes; uniform float uOut, uFull; varying vec2 vQ; varying vec4 vC; varying vec2 vS;\n${FOLD_GLSL}\nvoid main() { vQ = position.xy; vC = aC; float go = uOut < 0.0 ? 0.0 : clamp((uOut - aC.w * 7.0) / 4.5, 0.0, 1.0);
      if (aC.w > uFull || go >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 p = foldAt(aA.z, aA.x, aA.y) - foldN(aA.z, aA.x, aA.y) * (0.9 + aA.w); vec3 dir = normalize(vec3(p.x * 0.4, 60.0 + p.y * 0.3, p.z * 0.4) + (fract(vec3(aC.w * 91.7, aC.w * 37.3, aC.w * 57.1)) - 0.5) * 190.0); p = mix(p, vec3(0.0, p.y + 25.0, 0.0), 0.45 * go * (1.0 - go)) + dir * 900.0 * go * go * go;
      vec4 v = modelViewMatrix * vec4(p, 1.0); float s = aA.w * 1000.0, d = max(length(v.xyz), 1.0), px = 2.0 * d / (projectionMatrix[1][1] * uRes.y); vS = vec2(s / px, -v.z); float w = max(s, 0.5 * px) * 7.0; vC.rgb *= (0.75 + 0.25 * sin(uT * (1.0 + aC.w * 3.0) + aC.w * 90.0)) * (1.0 + 2.5 * go) * clamp(s / px * 2.0, 0.22, 1.0) * smoothstep(1.2, 4.0, d / s);
      v.xy += position.xy * w; gl_Position = projectionMatrix * v; if (v.z > -1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vC; varying vec2 vS; uniform vec2 uRes; uniform float uT;\n${NOISE_GLSL}\n${DEPTH_GLSL}\n${STAR}\nvoid main() { if (length(vQ) > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vS.y) discard; gl_FragColor = vec4(starLook(vQ, vC.rgb, vS.x, vC.w), 0.0); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}
/** The same, put where they are wanted every frame: beads on rods, knots of fire, lamps. Own axes, kilometres. */
export class Orbs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private A; private C; n = 0;
  constructor(u: Shared, readonly cap: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = (k: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = at('aA'); this.C = at('aC'); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: u, vertexShader: `attribute vec4 aA, aC; uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying vec2 vS; void main() { vQ = position.xy; vC = aC; vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float s = aA.w * 1000.0, d = max(length(v.xyz), 1.0), px = 2.0 * d / (projectionMatrix[1][1] * uRes.y); vS = vec2(s / px, -v.z - s); v.xy += position.xy * max(s, 0.6 * px) * 7.0; vC.rgb *= clamp(s / px * 2.0, 0.25, 1.0); gl_Position = projectionMatrix * v; if (v.z > -1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying vec2 vQ; varying vec4 vC; varying vec2 vS; uniform vec2 uRes; uniform float uT;\n${NOISE_GLSL}\n${DEPTH_GLSL}\n${STAR}\nvoid main() { if (length(vQ) > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vS.y) discard; gl_FragColor = vec4(starLook(vQ, vC.rgb, vS.x, vC.w), 0.0); }` })); this.mesh.frustumCulled = false;
  }
  begin() { this.n = 0; }
  add(p: V3, r: number, cr: number, cg: number, cb: number, seed = 0) { if (this.n >= this.cap) return; const i = this.n++; this.A.setXYZW(i, p.x, p.y, p.z, r); this.C.setXYZW(i, cr, cg, cb, seed); }
  flush() { this.mesh.geometry.instanceCount = this.n; this.A.needsUpdate = this.C.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
/** The one thing in there with no light. Close to, it is wrapped in leaves of its own, and scratched all over with the same count. */
function heart(u: Shared): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: `${PV}varying vec3 vP, vN; uniform float uT; void main() { float a = atan(position.z, position.x), y = position.y; vN = position; float k = 1.0 + 0.035 * sin(a * 6.0 + y * 3.0) * (1.0 - y * y) + 0.008 * sin(uT * 0.8); vP = position * ${HEART_R} * k + vec3(${HEART.x}.0, ${HEART.y}.0, ${HEART.z}.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);${LV}}`,
    fragmentShader: `${PF}varying vec3 vP, vN; uniform float uT;\n${NOISE_GLSL}\n${SKIN}\nvoid main() {${LF} vec3 n = normalize(vN), v = normalize(uEye - vP); float a = atan(n.z, n.x), f = abs(fract((a * 6.0 + n.y * 3.0) / 6.2832) - 0.5); vec3 c = hideLook(vec2(a * 2.0, n.y * 2.1) * 1.4, 0.5 + 0.5 * n.y, n, vP, v, 0.0) * 2.0 * (0.5 + smoothstep(0.0, 0.1, f)) + vec3(0.05, 0.055, 0.1) * pow(1.0 - abs(dot(n, v)), 2.0);
      float g = vnoise(n * 7.0 + uT * 0.1) * 0.6 + vnoise(n * 19.0) * 0.4; c = mix(c, mix(vec3(1.5, 0.55, 0.14), vec3(2.6, 2.1, 1.35), smoothstep(0.3, 0.7, g)), smoothstep(0.0, 1.0, uHeart * 1.6 - (1.0 - smoothstep(0.0, 0.16, f)) * 0.0 - 0.6 * smoothstep(0.02, 0.3, f) * (1.0 - uHeart))); gl_FragColor = vec4(c, 1.0); }` });
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 24), m); o.frustumCulled = false; return o;
}

export class Body {
  readonly u: Shared; readonly solid: Floating; readonly fx: Floating; readonly limbs: Limbs; readonly orbs: Orbs; readonly heart: THREE.Mesh; private made: THREE.Mesh[] = []; private inv = new THREE.Quaternion();
  constructor(private world: World, private at: V3, quat: THREE.Quaternion) {
    const u = (this.u = shared(world)), T = world.tier, fine = { least: [44, 14], low: [64, 20], medium: [96, 30], high: [130, 40] }[T] as [number, number];
    this.solid = new Floating(world, at); this.fx = new Floating(world, at); for (const g of [this.solid, this.fx]) { g.quaternion.copy(quat); g.scale.setScalar(1000); } this.inv.copy(quat).invert();
    const f = folds(u, ...fine), h = hoard(u, { least: 1500, low: 2600, medium: 5200, high: 8000 }[T]); this.heart = heart(u); this.limbs = new Limbs(u, 220); this.orbs = new Orbs(u, 560); this.solid.add(f, this.heart, this.limbs.mesh); this.fx.add(h, this.orbs.mesh); this.made.push(f, h, this.heart); world.scene.add(this.solid); world.fx.add(this.fx);
  }
  update(time: number) { const u = this.u; u.uT.value = time % 3600; u.uEye.value.copy(this.world.camPos).sub(this.at).applyQuaternion(this.inv).multiplyScalar(0.001); }
  dispose() { this.solid.removeFromParent(); this.fx.removeFromParent(); for (const m of this.made) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.limbs.dispose(); this.orbs.dispose(); }
}
