import * as THREE from 'three';
import { Noise } from '../../core/noise';
import { Rng } from '../../core/rng';
import { spend } from '../../core/spare';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { RIVER, RS, river } from '../../game/wilds/maw/well';

/**
 * The moon that is being taken apart, and the river that it comes away as. Every stone knows where on the river it is and the card does the moving; the largest are
 * worked out again here, because those can be flown into. Everything is in the Maw's own axes, metres from its middle.
 */
const F = (n: number) => n.toFixed(4);
const LOGV_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>', LOGV = '\n#include <logdepthbuf_vertex>\n', LOGF_PARS = '#include <common>\n#include <logdepthbuf_pars_fragment>', LOGF = '\n#include <logdepthbuf_fragment>\n';
/** Metres of river, and how fast it runs, in rivers a second. */
export const LONG = (() => { let l = 0; const a = river(0, new THREE.Vector3()), b = new THREE.Vector3(); for (let i = 1; i <= 200; i++) { river(i / 200, b); l += a.distanceTo(b); a.copy(b); } return l * RS; })();
export const RUN = 240 / LONG;
const RIVER_GLSL = /* glsl */ `
vec3 river(float s) {
  float k = s * s * (3.0 - 2.0 * s) * 0.35 + s * 0.65, r = mix(${F(RIVER.from)}, ${F(RIVER.to)}, k), a = ${F(RIVER.start)} + ${F(RIVER.turn)} * s, u = max(1.0 - s, 0.0);
  return vec3(cos(a) * r, ${F(RIVER.high)} * pow(u, 1.6) + 0.22 * sin(s * 9.0) * u, -sin(a) * r) * ${F(RS)};
}
mat3 along(float s) { vec3 t = normalize(river(s + 0.004) - river(s - 0.004)), x = normalize(cross(vec3(0.0, 1.0, 0.0), t)); return mat3(x, cross(t, x), t); }
`;
const STONE_FRAG = /* glsl */ `
${LOGF_PARS}
varying vec3 vO, vN, vP; varying vec2 vHot; uniform vec3 uSunL, uSunE, uFire; uniform highp sampler3D uVol; uniform vec3 uEye;
void main() {
  vec3 q = vO * 0.31, n = normalize(vN); float far = length(vP - uEye);
  vec4 a = texture(uVol, q), b = texture(uVol, q * 3.7 + 0.3), c = texture(uVol, q * 13.0 + 0.7);
  // Roughness out of the same grain, by how it changes to each side.
  vec3 e = vec3(0.02, 0.0, 0.0), g = vec3(texture(uVol, q * 3.7 + 0.3 + e.xyy).r, texture(uVol, q * 3.7 + 0.3 + e.yxy).r, texture(uVol, q * 3.7 + 0.3 + e.yyx).r) - b.r; n = normalize(n - (g - n * dot(g, n)) * 3.2);
  float h = a.r * 0.5 + b.r * 0.35 + c.r * 0.25; vec3 rock = mix(vec3(0.075, 0.066, 0.06), vec3(0.24, 0.2, 0.17), smoothstep(0.3, 0.8, h));
  vec3 to = -normalize(vP); float near = clamp(3.0e8 / dot(vP, vP), 0.0, 1.4);
  vec3 light = uSunE * max(dot(n, uSunL), 0.0) * 0.32 + uFire * (max(dot(n, to) * 0.8 + 0.2, 0.0)) * near + vec3(0.012, 0.014, 0.02);
  // Cracks, wider and brighter the nearer the fire it is.
  float line = abs(a.b - 0.5) * 2.0 + abs(b.b - 0.5) * 0.7, hot = vHot.x, crack = 1.0 - smoothstep(0.02 + 0.16 * hot, 0.1 + 0.36 * hot, line);
  crack *= smoothstep(0.02, 0.5, hot); float skin = smoothstep(0.55, 1.1, hot) * (0.35 + 0.65 * b.g);
  vec3 col = rock * light + (vec3(1.0, 0.16, 0.02) * crack * 1.6 + vec3(1.0, 0.5, 0.14) * crack * crack * crack * 3.0 * (0.4 + hot)) * (0.5 + 0.9 * c.g) + vec3(1.0, 0.2, 0.03) * skin * 1.1;
  gl_FragColor = vec4(col, 1.0); ${LOGF}
}`;
/** A lump: a ball with bites out of it. `tail` draws one side out to a point. */
function lump(seed: number, detail: number, rough: number, tail?: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position') as THREE.BufferAttribute, N = new Noise(seed), v = new THREE.Vector3(), r = new Rng(seed), cuts = Array.from({ length: tail ? 5 : 7 }, () => ({ n: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), d: r.range(0.62, 0.95) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const u = v.clone(); let k = 1 + rough * (N.get(u.x * 1.7, u.y * 1.7, u.z * 1.7) * 0.9 + N.get(u.x * 4.1, u.y * 4.1, u.z * 4.1) * 0.35 + (detail > 20 ? N.get(u.x * 11, u.y * 11, u.z * 11) * 0.16 + N.get(u.x * 27, u.y * 27, u.z * 27) * 0.06 : 0));
    for (const c of cuts) { const d = u.dot(c.n) * k; if (d > c.d) k *= (c.d + (d - c.d) * 0.18) / d; }
    v.multiplyScalar(k);
    if (tail) { const d = Math.max(0, u.dot(tail)), t = d ** 5; v.addScaledVector(tail, t * 1.7); const ax = v.dot(tail); v.addScaledVector(tail, -ax).multiplyScalar(1 - t * 0.55).addScaledVector(tail, ax); if (d > 0.5) { const j = N.get(u.x * 7, u.y * 7, u.z * 7) * (d - 0.5) * 0.5; v.addScaledVector(u, j); } }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return smooth(g);
}
/** Three's ball has its corners apart. Together again, for soft shading and a third of the size. */
function smooth(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), seen = new Map<string, number>(), P: number[] = [], N: number[] = [], I: number[] = [];
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; let j = seen.get(k); if (j === undefined) { j = P.length / 3; seen.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(0, 0, 0); } N[j * 3]! += n.getX(i); N[j * 3 + 1]! += n.getY(i); N[j * 3 + 2]! += n.getZ(i); I.push(j); }
  g.dispose(); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setIndex(I); return o;
}

export interface Rock { s: number; x: number; y: number; r: number; spin: number; /** Now, the Maw's own axes. */ at: THREE.Vector3 }
export class Rubble {
  readonly rocks: Rock[] = []; readonly moon = { at: new THREE.Vector3(), r: 4300, tail: new THREE.Vector3() };
  private u: Record<string, THREE.IUniform>; private made: { dispose(): void }[] = []; private work: (() => void)[] = []; ready = false; private t = 0;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private x = new THREE.Vector3(); private y = new THREE.Vector3(); private T = new THREE.Vector3();
  /** Those within reach of the ship, found once a frame. */ readonly close: Rock[] = [];
  constructor(private world: World, scene: THREE.Group, fx: THREE.Group, seed: number) {
    const lean = world.tier === 'least' ? 0.3 : world.tier === 'low' ? 0.5 : 1, rng = new Rng(seed), big = Math.round(230 * (lean < 1 ? 0.7 : 1)), small = Math.round(2300 * lean);
    this.u = { uSunL: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: new THREE.Color() }, uFire: { value: new THREE.Color(5.2, 2.3, 0.85) }, uVol: { value: world.tex.volume }, uEye: { value: new THREE.Vector3() }, uFlow: { value: 0 }, uC: { value: 0.5 }, uW: { value: 1 }, uTime: { value: 0 } };
    const M = this.moon; river(0, this.a); river(0.02, this.b); M.tail.copy(this.b).sub(this.a).normalize(); M.at.copy(this.a).multiplyScalar(RS).addScaledVector(M.tail, -M.r * 1.9);
    const mat = (vert: string, own: Record<string, THREE.IUniform> = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { ...this.u, ...own }, vertexShader: vert, fragmentShader: STONE_FRAG }); this.made.push(m); return m; };
    // Mirrored by nothing and turned by nothing but its own spin: normals can go through the same sum.
    const stones = mat(`${LOGV_PARS}
      attribute vec4 aA, aB; uniform float uFlow, uC, uW, uTime; varying vec3 vO, vN, vP; varying vec2 vHot;
      ${RIVER_GLSL}
      vec3 turn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
      void main() {
        float s = uC + uW * (fract((aA.x + uFlow - uC) / uW) - 0.5), ends = smoothstep(0.0, 0.012, s) * (1.0 - smoothstep(0.93, 0.995, s)), w = abs(s - uC) / uW * 2.0; ends *= uW < 0.9 ? 1.0 - smoothstep(0.75, 1.0, w) : 1.0;
        vec3 ax = normalize(aB.xyz), p = turn(position, ax, aB.w * uTime + aA.x * 90.0), wide = along(s) * vec3(aA.yz, 0.0) * (1.0 - 0.45 * smoothstep(0.6, 1.0, s) + 0.5 * smoothstep(0.1, 0.0, s));
        vO = position * (1.0 + fract(aA.x * 77.0)) + aA.x * 61.0; vN = turn(normal, ax, aB.w * uTime + aA.x * 90.0); vP = river(s) + wide + p * aA.w * ends; vHot = vec2(smoothstep(0.12, 1.0, s), s);
        vec4 mv = modelViewMatrix * vec4(vP, 1.0); gl_Position = ends < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; ${LOGV}
      }`), drift = stones.clone(); this.made.push(drift);
    const near = { uC: { value: 0.5 }, uW: { value: 9000 / LONG } }; drift.uniforms = { ...this.u, ...near }; this.near = near;
    const throng = (g: THREE.BufferGeometry, n: number, m: THREE.Material, make: (i: number, a: Float32Array, b: Float32Array) => void) => {
      const G = new THREE.InstancedBufferGeometry(); G.setIndex(g.index); for (const k of ['position', 'normal']) G.setAttribute(k, g.getAttribute(k)); const a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) make(i, a, b);
      G.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); G.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); G.instanceCount = n; const o = new THREE.Mesh(G, m); o.frustumCulled = false; scene.add(o); this.made.push(G);
    };
    const across = (k: number): [number, number] => { const a = rng.range(0, 6.2832), r = Math.sqrt(rng.next()) * RIVER.wide * RS * k; return [Math.cos(a) * r, Math.sin(a) * r * 0.6]; };
    for (let v = 0; v < 3; v++) this.work.push(() => throng(lump(seed + v, 3, 0.42), Math.ceil(big / 3), stones, (i, a, b) => {
      const s = rng.next(), [x, y] = across(1.15), r = 45 + 330 * rng.next() ** 3.2 + (s < 0.1 ? 180 : 0), spin = rng.range(-0.16, 0.16) * (120 / (r + 60)); a.set([s, x, y, r], i * 4); b.set([rng.range(-1, 1), rng.range(-1, 1), rng.range(0.1, 1), spin], i * 4); this.rocks.push({ s, x, y, r, spin, at: new THREE.Vector3() });
    }));
    for (let v = 0; v < 2; v++) this.work.push(() => throng(lump(seed + 9 + v, 1, 0.5), Math.ceil(small / 2), drift, (i, a, b) => { const [x, y] = across(1.1), r = 1.5 + 22 * rng.next() ** 5; a.set([rng.next(), x, y, r], i * 4); b.set([rng.range(-1, 1), rng.range(-1, 1), rng.range(0.1, 1), rng.range(-1.1, 1.1)], i * 4); }));
    this.work.push(() => {
      const g = lump(seed + 40, lean < 1 ? 28 : 44, 0.2, M.tail), m = mat(`${LOGV_PARS}
        varying vec3 vO, vN, vP; varying vec2 vHot; uniform vec3 uTail;
        void main() { vO = position * 2.2; vN = normal; vP = position * ${F(M.r)} + vec3(${F(M.at.x)}, ${F(M.at.y)}, ${F(M.at.z)}); float t = dot(position, uTail); vHot = vec2(smoothstep(0.55, 2.3, t) * 0.95 + 0.05, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); ${LOGV} }`, { uTail: { value: M.tail } });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o); this.made.push(g);
    });
    this.work.push(() => this.dust(fx)); this.work.push(() => { this.ready = true; });
  }
  private near!: Record<'uC' | 'uW', { value: number }>;
  /** What is ground too small to see as stones: a glow the shape of the river, soft at the sides. */
  private dust(fx: THREE.Group) {
    const N = 170, M = 12, g = new THREE.BufferGeometry(), a: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { a.push(i / N, j / M, 0); if (i < N && j < M) { const k = i * (M + 1) + j; I.push(k, k + 1, k + M + 2, k, k + M + 2, k + M + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...this.world.pipe.depthUniforms }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec3 vP, vN; varying vec2 vS; varying float vW, vK; uniform vec3 uEye; ${RIVER_GLSL}
        void main() {
          float s = position.x * 1.03 - 0.015, a = position.y * 6.28318; mat3 A = along(s); float w = ${F(RIVER.wide * RS)} * (1.25 - 0.4 * s + 0.5 * smoothstep(0.1, 0.0, s)); vec3 o = vec3(cos(a) * w, sin(a) * w * 0.62, 0.0);
          vP = river(s) + A * o; vN = normalize(A * vec3(cos(a) * 0.62, sin(a), 0.0)); vS = vec2(s, position.y); vec4 mv = modelViewMatrix * vec4(vP, 1.0); vW = -mv.z;
          // Behind the hole it would be somewhere else, or nowhere: see the lens.
          vec3 d = normalize(vP - uEye); float t = -dot(uEye, d), b = length(uEye + d * t); vK = length(vP - uEye) > t && t > 0.0 ? smoothstep(${F(3 * RS)}, ${F(6.5 * RS)}, b) : 1.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN; varying vec2 vS; varying float vW, vK; uniform vec3 uEye; uniform float uFlow; uniform vec2 uRes; uniform highp sampler3D uVol; ${DEPTH_GLSL}
        void main() {
          vec3 v = vP - uEye; float d = length(v); v /= max(d, 1.0); float f = abs(dot(normalize(vN), v)), room = viewDepth(gl_FragCoord.xy / uRes) - vW; if (room < 0.0) discard;
          float run = vS.x - uFlow; vec3 q = vec3(run * 60.0, vS.y * 2.0, vS.x * 3.0); float n = texture(uVol, q).b * 0.6 + texture(uVol, q * vec3(4.0, 3.0, 4.0) + 0.2).r * 0.5;
          float a = f * f * smoothstep(0.28, 0.75, n) * smoothstep(0.0, 0.04, vS.x) * (1.0 - smoothstep(0.94, 1.0, vS.x)) * smoothstep(0.0, 1500.0, room) * smoothstep(200.0, 2600.0, d) * vK;
          vec3 c = mix(vec3(0.16, 0.1, 0.07), vec3(1.0, 0.3, 0.06), smoothstep(0.05, 0.9, vS.x)); gl_FragColor = vec4(c * a * (1.0 + 1.9 * vS.x), 1.0);
        }`,
    });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; fx.add(o); this.made.push(g, m);
  }
  build() { if (!this.ready) spend(5, () => { this.work.shift()?.(); return !this.work.length; }); }
  /** Where a stone is, the Maw's own axes. */
  private place(o: Rock) {
    const s0 = o.s + this.t * RUN, s = s0 - Math.floor(s0), a = river(s, this.a), T = river(s + 0.004, this.T); river(s - 0.004, this.b); T.sub(this.b).normalize(); this.x.set(0, 1, 0).cross(T).normalize(); this.y.copy(T).cross(this.x);
    const e = 1 - 0.45 * ss(0.6, 1, s) + 0.5 * (1 - ss(0, 0.1, s)); return o.at.copy(a).multiplyScalar(RS).addScaledVector(this.x, o.x * e).addScaledVector(this.y, o.y * e);
  }
  /** `eye` and `ship` in the Maw's own axes, `s` how far along the river the ship is. */
  update(time: number, sun: THREE.Vector3, eye: THREE.Vector3, ship: THREE.Vector3, s: number) {
    this.t = time; const u = this.u; u.uTime!.value = time; u.uFlow!.value = time * RUN; u.uSunL!.value.copy(sun); u.uEye!.value.copy(eye); (u.uSunE!.value as THREE.Color).copy(this.world.lit.uSunE.value);
    this.near.uC.value = Math.max(-0.5, Math.min(1.5, s)); this.close.length = 0; if (s < -0.1 || s > 1.1) return;
    for (const o of this.rocks) { let d = o.s + time * RUN; d -= Math.floor(d); if (Math.abs(d - s) > 0.05) continue; this.place(o); if (o.at.distanceToSquared(ship) < 3500 ** 2) this.close.push(o); }
  }
  /** Metres to the nearest stone, or the moon. The Maw's own axes. */
  gap(p: THREE.Vector3) {
    const M = this.moon, d = p.distanceTo(M.at); let g = Infinity;
    if (d < M.r * 4) { this.a.copy(p).sub(M.at).divideScalar(Math.max(d, 1)); g = d - M.r * (0.98 + 1.55 * Math.max(0, this.a.dot(M.tail)) ** 9); }
    for (const o of this.close) g = Math.min(g, o.at.distanceTo(p) - o.r * 0.86); return g;
  }
  dispose() { for (const m of this.made) m.dispose(); }
}
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
