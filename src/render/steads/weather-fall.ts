import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { PlanetBody } from '../planet';
import { DEPTH_GLSL, LIT_PARS } from '../shaders/common';
import type { World } from '../world';

/** What comes down out of weather, and what it does when it lands: drops and flakes round the camera, splashes, lightning, shooting stars, whirlwinds. */
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), u = <T>(value: T) => ({ value });
interface Sort { /** For a strong machine. */ n: number; box: number; size: readonly [number, number]; rgb: readonly [number, number, number]; a: number; fall: number; swirl: number; streak: number; glow?: number; halo?: number; /** Glints, now and then. */ wink?: number; /** Sheets, and how much air those need. */ soft?: number; /** Stays this near the ground, metres. */ low?: number; /** Share of the wind it takes. */ sail?: number }
export const FALLS = {
  drizzle: { n: 2600, box: 20, size: [0.0016, 0.0026], rgb: [0.72, 0.78, 0.86], a: 0.5, fall: 4.2, swirl: 0.15, streak: 0.016, halo: 1, sail: 0.5 },
  rain: { n: 5200, box: 26, size: [0.0024, 0.0042], rgb: [0.74, 0.8, 0.88], a: 0.5, fall: 10.5, swirl: 0.05, streak: 0.026, halo: 0.5, sail: 0.4 },
  acid: { n: 3800, box: 24, size: [0.0024, 0.0042], rgb: [0.72, 0.85, 0.3], a: 0.6, fall: 9, swirl: 0.05, streak: 0.026, halo: 1.3, sail: 0.4 },
  snow: { n: 4600, box: 26, size: [0.007, 0.024], rgb: [0.92, 0.95, 1], a: 0.92, fall: 1.25, swirl: 0.6, streak: 0.008, halo: 0.6, sail: 0.8 },
  blizzard: { n: 6000, box: 22, size: [0.006, 0.018], rgb: [0.92, 0.95, 1], a: 0.9, fall: 2.2, swirl: 0.7, streak: 0.018, halo: 0.4, sail: 0.95 },
  hail: { n: 1100, box: 20, size: [0.007, 0.014], rgb: [0.92, 0.96, 1], a: 1, fall: 16, swirl: 0, streak: 0.006, halo: 0.6, sail: 0.25 },
  ash: { n: 2600, box: 28, size: [0.006, 0.028], rgb: [0.3, 0.28, 0.27], a: 0.92, fall: 0.7, swirl: 1, streak: 0, halo: 0.4, sail: 0.7 },
  ember: { n: 1900, box: 30, size: [0.005, 0.016], rgb: [1, 0.34, 0.07], a: 1, fall: -0.5, swirl: 1.5, streak: 0.022, glow: 11, sail: 0.8 },
  sand: { n: 260, box: 90, size: [3, 9], rgb: [0.8, 0.52, 0.3], a: 0.16, fall: 0.1, swirl: 2, streak: 0.5, halo: 0.6, soft: 3, sail: 1 },
  grit: { n: 2600, box: 20, size: [0.002, 0.005], rgb: [0.85, 0.6, 0.38], a: 0.75, fall: 0.5, swirl: 0.5, streak: 0.016, halo: 0.8, sail: 1 },
  spores: { n: 1500, box: 26, size: [0.007, 0.028], rgb: [0.55, 1, 0.42], a: 0.8, fall: -0.16, swirl: 0.9, streak: 0, glow: 3, halo: 1, sail: 0.5 },
  dust: { n: 1500, box: 18, size: [0.0016, 0.0045], rgb: [1, 0.97, 0.9], a: 0.9, fall: 0.12, swirl: 0.35, streak: 0, wink: 26, halo: 2, sail: 0.3 },
  sparks: { n: 4200, box: 18, size: [0.006, 0.016], rgb: [0.5, 0.7, 1], a: 1, fall: -0.05, swirl: 0.6, streak: 0, glow: 2.5, wink: 20, low: 2.2, sail: 0 },
} satisfies Record<string, Sort>;
export type FallId = keyof typeof FALLS;
const SHARE = { least: 0.16, low: 0.32, medium: 0.7, high: 1 } as const, GRID = 16, SPAN = 30;
let base: THREE.InstancedBufferAttribute | null = null;
const spread = () => { if (base) return base; const n = 6000, A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([(i * 0.8191725134) % 1, (i * 0.6710436067) % 1, (i * 0.5497004779) % 1, (i * 0.7548776662) % 1], i * 4); return (base = new THREE.InstancedBufferAttribute(A, 4)); };

/** Roofs round the player, on a grid: what is under one stays dry. Looked at a few spots a frame. */
export class Roofs {
  private data = new Float32Array(GRID * GRID).fill(0); private next = new Float32Array(GRID * GRID); readonly tex = new THREE.DataTexture(this.data, GRID, GRID, THREE.RedFormat, THREE.FloatType); private i = 0; private any = false; private p = V();
  /** Planet axes: where the grid is pinned, and two directions along the ground. */ readonly at = V(); readonly e = V(); readonly s = V(); private at1 = V(); private e1 = V(); private s1 = V();
  constructor() { this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.needsUpdate = true; }
  look(feet: V3 | null, ceiling: (p: V3) => number, R: number, some = 20) {
    if (!feet) { if (this.any || this.i) { this.data.fill(0); this.i = 0; this.any = false; this.tex.needsUpdate = true; } return; }
    if (this.i === 0) { this.at1.copy(feet); this.e1.set(feet.z, 0, -feet.x).normalize(); if (this.e1.lengthSq() < 0.5) this.e1.set(1, 0, 0); this.s1.copy(this.e1).cross(this.p.copy(feet).normalize()).normalize(); }
    for (let k = 0; k < some && this.i < GRID * GRID; k++, this.i++) { const x = ((this.i % GRID) + 0.5) / GRID - 0.5, z = (Math.floor(this.i / GRID) + 0.5) / GRID - 0.5, c = ceiling(this.p.copy(this.at1).addScaledVector(this.e1, x * SPAN).addScaledVector(this.s1, z * SPAN)); this.next[this.i] = Number.isFinite(c) ? c + R : 0; }
    if (this.i >= GRID * GRID) { this.i = 0; this.data.set(this.next); this.any = true; this.at.copy(this.at1); this.e.copy(this.e1); this.s.copy(this.s1); this.tex.needsUpdate = true; }
  }
  dispose() { this.tex.dispose(); }
}

const VERT = /* glsl */ `
attribute vec4 aBase; uniform float uBox, uTime, uSwirl, uStreak, uSoft, uLow, uEye, uClear; uniform vec3 uOff, uVel, uUpP; uniform mat3 uRot; uniform vec2 uSize, uRes; uniform highp sampler2D uRoof; uniform vec3 uRoofO, uRoofE, uRoofS; uniform float uCamR;
varying vec2 vQ; varying vec3 vP; varying float vK, vR;
void main() {
  float r = aBase.w, t = uTime * (0.5 + r); vec3 s = vec3(sin(t * 1.3 + r * 40.0), sin(t * 0.9 + r * 71.0), cos(t * 1.1 + r * 23.0)) * uSwirl;
  vec3 p = mod(aBase.xyz * uBox + uOff + s, uBox) - uBox * 0.5; vec4 v = viewMatrix * vec4(uRot * p, 1.0);
  float d = length(v.xyz), h = dot(p, uUpP), l0; vec3 vel = mat3(viewMatrix) * (uRot * uVel) * uStreak * (0.7 + 0.6 * r); float vl = length(vel); vel *= min(1.0, 1.2 / max(vl, 1e-4)); vec2 dir = vel.xy; l0 = length(dir); dir = l0 > 1e-5 ? dir / l0 : vec2(1.0, 0.0);
  float size = mix(uSize.x, uSize.y, r * r), least = -v.z / (projectionMatrix[1][1] * uRes.y) * 1.15, w = max(size, least);
  vK = min(1.0, (size * size) / (w * w) * (uStreak > 0.0 ? max(1.0, 0.5 * w / size) : 1.0)) * smoothstep(0.5, 0.36, d / uBox) * smoothstep(0.35 + uStreak * 20.0, 1.3 + uSoft * 4.0 + uStreak * 60.0 * step(uSoft, 0.0), d);
  vK *= smoothstep(uClear, uClear * 1.15 + 0.01, d);
  if (uLow > 0.0) vK *= smoothstep(uLow, 0.0, h + uEye) * step(-0.1, h + uEye);
  vec3 g = p - uRoofO; vec2 q = vec2(dot(g, uRoofE), dot(g, uRoofS)) / ${SPAN.toFixed(1)} + 0.5;
  if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 && texture2D(uRoof, q).r - uCamR > h) vK = 0.0;
  vR = r; vQ = position.xy; vP = v.xyz; v.xy += dir * position.x * (w + l0) + vec2(-dir.y, dir.x) * position.y * w; gl_Position = vK > 0.0 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vQ; varying vec3 vP; varying float vK, vR; uniform vec3 uCol; uniform float uAlpha, uGlow, uHalo, uTime, uSoft, uWink; uniform vec2 uRes;
${LIT_PARS}
${DEPTH_GLSL}
void main() {
  float r = length(vQ); if (r > 1.0) discard; float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
  float a = (1.0 - r * r) * vK; a *= uSoft > 0.0 ? a * smoothstep(0.0, uSoft, gap) * uAlpha : uAlpha * (2.0 - a * uAlpha);
  float f = max(dot(normalize(vP), uSunV), 0.0); vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)), c = uCol * (E * (0.13 + uHalo * f * f * f * f * 0.3) + S * 0.45);
  float w = uWink > 0.0 ? pow(max(0.0, sin(uTime * (0.8 + vR * 2.2) + vR * 170.0)), uGlow > 0.0 ? 7.0 : 24.0) : 1.0; if (uWink > 0.0 && uGlow <= 0.0) c += uCol * E * w * uWink * 0.04;
  c += uCol * uGlow * (uWink > 0.0 ? w * uWink : 0.55 + 0.45 * sin(uTime * (3.0 + vR * 9.0) + vR * 50.0)); gl_FragColor = vec4(c * a, a);
}`;

/** One sort of falling thing. */
class Drops {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private drift = V(); private cam = V(); private vel = V(); amount = 0; private S: Sort; private max: number;
  constructor(private w: World, readonly id: FallId, roofs: Roofs) {
    const g = new THREE.InstancedBufferGeometry(); this.S = FALLS[id]; this.max = Math.round(this.S.n * SHARE[w.tier]); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aBase', spread()); g.instanceCount = 0; const S = this.S;
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...w.lit, ...w.pipe.depthUniforms, uBox: u(S.box), uOff: u(V()), uRot: u(new THREE.Matrix3()), uVel: u(V()), uUpP: u(V()), uTime: u(0), uSize: u(new THREE.Vector2(...S.size)), uCol: u(new THREE.Color(...S.rgb)), uAlpha: u(S.a), uSwirl: u(S.swirl), uStreak: u(S.streak), uGlow: u(S.glow ?? 0), uHalo: u(S.halo ?? 0), uSoft: u(S.soft ?? 0), uWink: u(S.wink ?? 0), uLow: u(S.low ?? 0), uEye: u(1.7), uClear: u(0), uRoof: u(roofs.tex), uRoofO: u(V()), uRoofE: u(roofs.e), uRoofS: u(roofs.s), uCamR: u(0) } });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5;
    this.mesh.onBeforeRender = () => { const U = m.uniforms, L = S.box, q = (v: number) => ((v % L) + L) % L; w.nearest.toLocal(w.camPos, this.cam); (U.uOff!.value as V3).set(q(this.drift.x - this.cam.x), q(this.drift.y - this.cam.y), q(this.drift.z - this.cam.z)); (U.uRoofO!.value as V3).copy(roofs.at).sub(this.cam); U.uCamR!.value = 0; const r = this.cam.length(); U.uCamR!.value = r; (U.uUpP!.value as V3).copy(this.cam).divideScalar(r); m.uniformsNeedUpdate = true; };
    w.fx.add(this.mesh);
  }
  tint(r: number, g: number, b: number) { (this.mesh.material.uniforms.uCol!.value as THREE.Color).setRGB(r, g, b); }
  step(dt: number, time: number, body: PlanetBody, want: number, wind: V3, up: V3, eye: number, go: V3, clear: number) {
    this.amount += (want - this.amount) * damp(want > this.amount ? 0.7 : 1.1, dt); if (want <= 0 && this.amount < 0.01) this.amount = 0; const k = this.amount, S = this.S, U = this.mesh.material.uniforms; this.mesh.visible = k > 0.01; if (!this.mesh.visible) return;
    const v = this.vel.copy(wind).multiplyScalar(S.sail ?? 1).addScaledVector(up, -S.fall); this.drift.addScaledVector(v, Math.min(dt, 0.1)); for (const a of ['x', 'y', 'z'] as const) this.drift[a] %= S.box;
    this.mesh.geometry.instanceCount = Math.max(1, Math.round(this.max * Math.min(1, k))); (U.uVel!.value as V3).copy(v).sub(go); U.uClear!.value = clear; (U.uRot!.value as THREE.Matrix3).setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(body.quat)); U.uTime!.value = time % 3600; U.uEye!.value = eye;
  }
  dispose() { this.w.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const LINE_V = /* glsl */ `
attribute vec3 aTo; attribute vec2 aK; uniform float uWide; uniform vec2 uRes; varying float vA, vS; varying vec3 vP;
void main() { vec4 p = modelViewMatrix * vec4(position, 1.0), q = modelViewMatrix * vec4(aTo, 1.0); vec3 d = q.xyz - p.xyz; vec2 n = d.xy - p.xy * (d.z / min(p.z, -0.01)); float l = length(n); n = l > 1e-6 ? vec2(-n.y, n.x) / l : vec2(1.0, 0.0);
  float w = max(uWide * abs(aK.y), -p.z / (projectionMatrix[1][1] * uRes.y) * 3.2); vA = aK.x; vS = sign(aK.y); vP = p.xyz; p.xy += n * w * vS; gl_Position = projectionMatrix * p; }`;
const LINE_F = /* glsl */ `
varying float vA, vS; varying vec3 vP; uniform vec3 uCol; uniform float uK; uniform vec2 uRes;
${DEPTH_GLSL}
void main() { if (vP.z > -0.5 || viewDepth(gl_FragCoord.xy / uRes) + vP.z < 0.0) discard; float e = 1.0 - abs(vS), c = e * e; gl_FragColor = vec4(uCol * (c * c * 1.0 + c * 0.16) * vA * uK, 0.0); }`;
/** Bright lines in the air, always as wide as one can see: forks of lightning, shooting stars. Ground metres from `at`, planet axes. */
export class Lines {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private P: Float32Array; private Q: Float32Array; private K: Float32Array; n = 0; at = V();
  constructor(private w: World, private body: PlanetBody, private max: number, rgb: readonly [number, number, number], wide: number) {
    this.P = new Float32Array(max * 12); this.Q = new Float32Array(max * 12); this.K = new Float32Array(max * 8); const g = new THREE.BufferGeometry(), I: number[] = []; for (let i = 0; i < max; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('aTo', new THREE.BufferAttribute(this.Q, 3)); g.setAttribute('aK', new THREE.BufferAttribute(this.K, 2)); g.setIndex(I); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: LINE_V, fragmentShader: LINE_F, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...w.pipe.depthUniforms, uCol: u(new THREE.Color(...rgb)), uK: u(0), uWide: u(wide) } })); this.mesh.frustumCulled = false; this.mesh.visible = false; w.fx.add(this.mesh);
  }
  set k(v: number) { this.mesh.material.uniforms.uK!.value = v; this.mesh.visible = v > 0.002 && this.n > 0; }
  set wide(v: number) { this.mesh.material.uniforms.uWide!.value = v; }
  clear() { this.n = 0; }
  seg(a: V3, b: V3, ka: number, kb: number, wa = 1, wb = wa) { if (this.n >= this.max) return; const o = this.n++ * 4; for (let j = 0; j < 4; j++) { const p = j < 2 ? a : b, q = (o + j) * 3, s = j & 1 ? 1 : -1; this.P[q] = p.x; this.P[q + 1] = p.y; this.P[q + 2] = p.z; this.Q[q] = p.x + b.x - a.x; this.Q[q + 1] = p.y + b.y - a.y; this.Q[q + 2] = p.z + b.z - a.z; this.K[(o + j) * 2] = j < 2 ? ka : kb; this.K[(o + j) * 2 + 1] = s * (j < 2 ? wa : wb); } }
  flush() { const g = this.mesh.geometry; g.setDrawRange(0, this.n * 6); for (const k of ['position', 'aTo', 'aK']) g.getAttribute(k)!.needsUpdate = true; }
  /** Rides with the ground. */ place() { this.mesh.position.copy(this.at).applyQuaternion(this.body.quat).add(this.body.pos).sub(this.w.camPos); this.mesh.quaternion.copy(this.body.quat); }
  /** A fork from a cloud to a spot on the ground. */
  fork(seed: number, top: V3, foot: V3) {
    const r = new Rng(seed), p = V(), was = V(), d = V().copy(foot).sub(top), len = d.length(), e = V().set(d.y, d.z, -d.x).cross(d).normalize(), f = V().copy(d).cross(e).normalize(); this.clear(); this.at.copy(foot); const at = (k: number, x: number, y: number) => p.copy(top).sub(foot).addScaledVector(d, k).addScaledVector(e, x).addScaledVector(f, y);
    // Shorter and shorter joints toward the ground, which is where somebody may be standing to look at them.
    let x = 0, y = 0, k0 = 0; was.copy(top).sub(foot); const N = 44; for (let i = 1; i <= N; i++) { const k = 1 - (1 - i / N) ** 2.6, s = (k - k0) * len, back = 1 - 0.1 - 0.75 * clamp((i - N + 7) / 7, 0, 1); k0 = k; x = (x + r.range(-1, 1) * s * 0.75) * back; y = (y + r.range(-1, 1) * s * 0.75) * back; at(k, i === N ? 0 : x, i === N ? 0 : y); this.seg(was, p, 1, 1); if (i > 3 && i < N - 5 && r.chance(0.2)) { const q = V().copy(p), w = V().copy(p), sx = r.range(-1, 1), sy = r.range(-1, 1), g = Math.max(s, 9) * 0.8; for (let j = 1, n = 4 + Math.floor(r.range(0, 5)); j <= n; j++) { q.copy(w).addScaledVector(d, (g * 0.8) / len).addScaledVector(e, (sx + r.range(-0.8, 0.8)) * g).addScaledVector(f, (sy + r.range(-0.8, 0.8)) * g); this.seg(w, q, 0.5 * (1 - (j - 1) / n), 0.5 * (1 - j / n), 0.6); w.copy(q); } } was.copy(p); }
    this.flush();
  }
  dispose() { this.w.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Little crowns where drops land, and stones of hail that jump. */
class Splashes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private A: THREE.InstancedBufferAttribute; private life: Float32Array; private n: number; private at = V(); private i = 0; private p = V(); private d = V();
  constructor(private w: World, private body: PlanetBody) {
    const n = (this.n = Math.round(170 * SHARE[w.tier])), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aAt', this.A); g.instanceCount = n; this.life = new Float32Array(n).fill(1);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...w.lit, ...w.pipe.depthUniforms, uCol: u(new THREE.Color(0.8, 0.86, 0.95)), uK: u(0), uHiss: u(0) },
      vertexShader: 'attribute vec4 aAt; varying vec2 vQ; varying vec3 vP; varying float vT; uniform vec3 uUpV; uniform float uHiss; void main() { vec4 v = modelViewMatrix * vec4(aAt.xyz, 1.0); float s = (0.022 + 0.05 * aAt.w) * (1.0 + uHiss * 2.0); vec2 up = normalize(uUpV.xy + vec2(0.0, 1e-4)); v.xy += vec2(up.y, -up.x) * position.x * s + up * position.y * s * (1.1 + uHiss * aAt.w * 2.0); vQ = position.xy; vT = aAt.w; vP = v.xyz; gl_Position = vT < 1.0 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0); }',
      fragmentShader: `varying vec2 vQ; varying vec3 vP; varying float vT; uniform vec3 uCol; uniform float uK, uHiss; uniform vec2 uRes; ${LIT_PARS} ${DEPTH_GLSL}
        void main() { if (viewDepth(gl_FragCoord.xy / uRes) + vP.z < -0.05) discard; float x = vQ.x, y = vQ.y, rim = exp(-pow((length(vec2(x, (y - 0.1) * 1.6)) - 0.75) * 5.0, 2.0)) * step(0.05, y), a = mix(rim, exp(-dot(vec2(x, y - 0.4), vec2(x, y - 0.4)) * 5.0) * 0.5, uHiss) * (1.0 - vT) * 0.6 * uK; a *= smoothstep(14.0, 7.0, -vP.z); gl_FragColor = vec4(uCol * (sunAt(vP) * 0.16 + skyAt(vP, vec3(0.0, 1.0, 0.0)) * 0.45) * a, a); }` })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; w.fx.add(this.mesh);
  }
  step(dt: number, k: number, hiss: number, rgb: readonly [number, number, number], near: V3, e: V3, s: V3, dry: (p: V3) => number) {
    this.mesh.visible = k > 0.05 && near.length() - this.body.def.radius - this.body.heightAt(this.d.copy(near).normalize()) < 14; if (!this.mesh.visible) return; const U = this.mesh.material.uniforms, D = this.A.array as Float32Array; U.uK!.value = Math.min(1, k * 1.3); U.uHiss!.value = hiss; (U.uCol!.value as THREE.Color).setRGB(...rgb);
    if (this.at.distanceToSquared(near) > 900) { this.at.copy(near); this.life.fill(1); }
    for (let i = 0; i < this.n; i++) { this.life[i]! += dt * (hiss ? 1.6 : 4.2); D[i * 4 + 3] = Math.min(1, this.life[i]!); } const R = this.body.def.radius;
    for (let j = 0, t = 0; j < this.n && t < 5; j++) { const i = (this.i = (this.i + 1) % this.n); if (this.life[i]! < 1) continue; t++; const a = Math.random() * 6.28, q = 1 + 10 * Math.sqrt(Math.random()), p = this.p.copy(near).addScaledVector(e, Math.cos(a) * q).addScaledVector(s, Math.sin(a) * q), h = dry(p); if (h === -Infinity) { this.life[i] = 0.5; D[i * 4 + 3] = 1; continue; } p.setLength(R + h + 0.01).sub(this.at); D.set([p.x, p.y, p.z, 0], i * 4); this.life[i] = 0; }
    this.A.needsUpdate = true; this.mesh.position.copy(this.at).applyQuaternion(this.body.quat).add(this.body.pos).sub(this.w.camPos); this.mesh.quaternion.copy(this.body.quat);
  }
  dispose() { this.w.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** A whirl of dust as tall as a church, walking. */
export class Whirl {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; /** Its foot, planet axes. */ readonly pos = V(); k = 0;
  private static geo: THREE.BufferGeometry | null = null;
  constructor(private w: World, private body: PlanetBody, readonly tall: number, rgb: readonly [number, number, number]) {
    const pts = Array.from({ length: 15 }, (_, i) => { const y = i / 14; return new THREE.Vector2(0.018 + 0.05 * y + 0.13 * y * y * y + 0.05 * Math.exp(-y * 26), y); }); const g = (Whirl.geo ??= new THREE.LatheGeometry(pts, 22));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...w.lit, ...w.pipe.depthUniforms, uCol: u(new THREE.Color(...rgb)), uTime: u(0), uK: u(0), uVol: u(w.tex.volume), uTall: u(tall) },
      vertexShader: 'varying vec3 vO, vP, vN; uniform float uTime, uTall; void main() { vO = vec3(position.xz * 3.0, position.y); vec3 p = position; p.x += sin(p.y * 4.0 + uTime * 0.7) * 0.07 * p.y; p.z += cos(p.y * 3.1 + uTime * 0.53) * 0.07 * p.y; vec4 v = modelViewMatrix * vec4(p * uTall, 1.0); vP = v.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec3 vO, vP, vN; uniform vec3 uCol; uniform float uTime, uK; uniform vec2 uRes; uniform highp sampler3D uVol; ${LIT_PARS} ${DEPTH_GLSL}
        void main() { float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard; float s = uTime * (2.6 - 1.4 * vO.z), c = cos(s), q = sin(s); vec2 o = mat2(c, -q, q, c) * vO.xy; float n = textureLod(uVol, vec3(o * 0.5, vO.z * 1.3 - uTime * 0.12), 0.0).b * 0.6 + textureLod(uVol, vec3(o * 1.6, vO.z * 4.0 - uTime * 0.3), 0.0).g * 0.4, f = abs(dot(normalize(vP), normalize(vN)));
          float a = smoothstep(0.3, 0.62, n + 0.16 * exp(-vO.z * 9.0)) * smoothstep(0.0, 0.5, f) * smoothstep(1.0, 0.55, vO.z) * uK * smoothstep(0.0, 2.5, gap) * 0.85 * smoothstep(0.6, 3.0, -vP.z); vec3 C = uCol * (sunAt(vP) * (0.13 + 0.2 * pow(max(dot(normalize(vP), uSunV), 0.0), 4.0)) + skyAt(vP, vec3(0.0, 1.0, 0.0)) * 0.42); gl_FragColor = vec4(C * a, a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; w.fx.add(this.mesh);
  }
  private q = new THREE.Quaternion();
  place(time: number) { const m = this.mesh; m.visible = this.k > 0.01; if (!m.visible) return; m.material.uniforms.uTime!.value = time % 3600; m.material.uniforms.uK!.value = this.k; m.position.copy(this.pos).applyQuaternion(this.body.quat).add(this.body.pos).sub(this.w.camPos); m.quaternion.copy(this.body.quat).multiply(this.q.setFromUnitVectors(Y, V().copy(this.pos).normalize())); }
  dispose() { this.w.fx.remove(this.mesh); this.mesh.material.dispose(); }
}
const Y = new THREE.Vector3(0, 1, 0);

/** Everything that falls, by name. Made when first wanted: a fine day has none of it. */
export class WeatherFall {
  readonly roofs = new Roofs(); private drops = new Map<FallId, Drops>(); private splash: Splashes | null = null;
  constructor(private w: World, private body: PlanetBody) {}
  /** `want` is how much of each, 0 to 1. */
  step(dt: number, time: number, want: Partial<Record<FallId, number>>, wind: V3, up: V3, eye: number, sand: readonly [number, number, number], go: V3, clear: number) {
    for (const k in want) { const id = k as FallId, v = want[id]!; let d = this.drops.get(id); if (!d) { if (v <= 0) continue; this.drops.set(id, (d = new Drops(this.w, id, this.roofs))); if (id === 'sand' || id === 'grit') d.tint(sand[0] * 0.8 + 0.16, sand[1] * 0.8 + 0.1, sand[2] * 0.8 + 0.06); } d.step(dt, time, this.body, v, wind, up, eye, go, clear); }
  }
  crowns(dt: number, k: number, hiss: number, rgb: readonly [number, number, number], near: V3, e: V3, s: V3, dry: (p: V3) => number) { if (!this.splash && k <= 0.05) return; (this.splash ??= new Splashes(this.w, this.body)).step(dt, k, hiss, rgb, near, e, s, dry); }
  get busy() { for (const d of this.drops.values()) if (d.amount > 0) return true; return false; }
  dispose() { for (const d of this.drops.values()) d.dispose(); this.splash?.dispose(); this.roofs.dispose(); }
}
