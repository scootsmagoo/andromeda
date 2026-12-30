import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { HallDeck } from './inside-two-deck';

/** What hangs, burns, runs and shines in the air of a room. All of it is moved by the card; none of it lights anything but the eye. */

const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOG_F = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', FAR = new THREE.Sphere(new THREE.Vector3(), 200);
type Uni = Record<string, THREE.IUniform>;
export function airMat(d: HallDeck, vert: string, frag: string, o: { u?: Uni; add?: boolean; solid?: boolean } = {}): THREE.ShaderMaterial {
  return d.own(new THREE.ShaderMaterial({
    uniforms: { uTime: d.u.uTime!, uDetail: d.u.uDetail!, ...o.u }, transparent: !o.solid, depthWrite: !!o.solid, side: THREE.DoubleSide, ...(o.solid ? {} : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: o.add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }),
    vertexShader: `${LOG_V}uniform float uTime; uniform sampler2D uDetail;\n${vert}`, fragmentShader: `${LOG_F}uniform float uTime; uniform sampler2D uDetail;\n${frag}`,
  }));
}
export function hang(d: HallDeck, g: THREE.BufferGeometry, m: THREE.Material, order = 3): THREE.Mesh { g.boundingSphere ??= FAR.clone(); const q = new THREE.Mesh(d.own(g), m); q.frustumCulled = false; q.renderOrder = order; d.group.add(q); return q; }
const quads = (n: number, base: readonly number[]) => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(base as number[], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = n; return q; };
const SQUARE = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], TONGUE = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0];
const put = (g: THREE.InstancedBufferGeometry, k: string, a: number[], n: number) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), n));
let salt = 1; const rnd = () => { salt = (salt * 16807) % 2147483647; return salt / 2147483647; };

/** Specks adrift in a box of air: dust in the light, pollen, sparks going up, snow coming down. `rise` metres a second; `size` metres. */
export function specks(d: HallDeck, box: { x: number; y: number; z: number; hx: number; hy: number; hz: number }, n: number, c: Rgb, o: { size?: number; rise?: number; drift?: number; k?: number; u?: { value: number } } = {}) {
  const g = quads(n, SQUARE), a: number[] = []; for (let i = 0; i < n; i++) a.push(rnd(), rnd(), rnd(), rnd()); put(g, 'aA', a, 4);
  return hang(d, g, airMat(d, `attribute vec4 aA; uniform vec3 uO, uH; uniform vec4 uK; varying vec2 vQ; varying float vF;
    void main() { float t = uTime, y = fract(aA.y + t * uK.y * (0.6 + 0.8 * aA.w) / (2.0 * uH.y)); vec3 p = uO + uH * (2.0 * vec3(aA.x, y, aA.z) - 1.0) + uK.z * vec3(sin(t * (0.2 + aA.w * 0.4) + aA.x * 40.0), 0.3 * sin(t * 0.31 + aA.z * 50.0), cos(t * (0.17 + aA.y * 0.4) + aA.z * 40.0));
      vec4 v = modelViewMatrix * vec4(p, 1.0); vQ = position.xy; vF = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.8, y) * (0.4 + 0.6 * sin(t * (0.6 + aA.x) + aA.y * 60.0) * 0.5 + 0.3) * smoothstep(0.5, 1.6, -v.z); v.xy += position.xy * uK.x * (0.6 + 0.8 * aA.w) * max(1.0, -v.z * 0.0016 / uK.x); gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying float vF; uniform vec3 uC; uniform float uOn;
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(vQ); if (r > 1.0) discard; gl_FragColor = vec4(uC * vF * uOn * pow(1.0 - r, 1.6), 0.0);
    }`, { add: true, u: { uO: { value: new THREE.Vector3(box.x, box.y, box.z) }, uH: { value: new THREE.Vector3(box.hx, box.hy, box.hz) }, uK: { value: new THREE.Vector4(o.size ?? 0.02, o.rise ?? 0.03, o.drift ?? 0.5, 0) }, uC: { value: new THREE.Color(c[0] * (o.k ?? 1), c[1] * (o.k ?? 1), c[2] * (o.k ?? 1)) }, uOn: o.u ?? { value: 1 } } }));
}
export interface Vent { x: number; y: number; z: number; r: number; up: number; k: number }
/** Steam off hot water. `lit` is what colour the room makes it. */
export function vapour(d: HallDeck, vents: readonly Vent[], lit: Rgb, each = 12, on: { value: number } = { value: 1 }) {
  const g = quads(vents.length * each, SQUARE), a: number[] = [], b: number[] = []; vents.forEach((v, i) => { for (let j = 0; j < each; j++) { a.push(v.x, v.y, v.z, v.r); b.push(j / each, (j * 0.618 + i * 0.37) % 1, v.up, v.k); } }); put(g, 'aA', a, 4); put(g, 'aB', b, 4);
  return hang(d, g, airMat(d, `attribute vec4 aA, aB; varying vec2 vQ; varying vec3 vK; float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() { float t = uTime * (0.05 + 0.03 * aB.y) + aB.x, f = fract(t), n = floor(t) + aB.y * 91.0, a = 6.2832 * h(n), rr = aA.w * sqrt(h(n + 1.0)), hi = aB.z * f; vec3 p = aA.xyz + vec3(cos(a) * rr + sin(uTime * 0.2 + n) * 0.15 * hi, hi, sin(a) * rr);
      float ro = n + uTime * 0.07 * (aB.y - 0.5), c = cos(ro), s = sin(ro); vec4 v = modelViewMatrix * vec4(p, 1.0); vQ = position.xy; v.xy += mat2(c, s, -s, c) * position.xy * (0.4 * aA.w + 0.35 + hi * 0.3); vK = vec3(aB.y, aB.w * smoothstep(0.0, 0.2, f) * pow(1.0 - f, 1.2) * smoothstep(0.8, 5.0, -v.z), hi); gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying vec3 vK; uniform vec3 uC; uniform float uOn;
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(vQ); if (r > 1.0) discard; float n = texture2D(uDetail, vQ * 0.2 + vK.x * 3.1).r, m = texture2D(uDetail, vQ * 0.55 + vK.x * 7.7 + uTime * 0.01).r, a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.4 + (m - 0.5) * 0.5) * vK.y * uOn; gl_FragColor = vec4(uC * (0.75 + 0.5 * n) * a, a);
    }`, { u: { uC: { value: new THREE.Color(...lit) }, uOn: on } }), 5);
}
/** Tongues of fire, standing in whatever they stand in. `on` is how high they burn. */
export function fire(d: HallDeck, list: readonly { x: number; y: number; z: number; r: number; h: number }[], c: Rgb = [1, 0.42, 0.1], on: { value: number } = { value: 1 }) {
  const g = quads(list.length * 3, TONGUE), a: number[] = [], b: number[] = []; for (const l of list) for (let i = 0; i < 3; i++) { a.push(l.x, l.y, l.z, l.r); b.push(l.h * (1 - i * 0.18), rnd(), i - 1); } put(g, 'aA', a, 4); put(g, 'aB', b, 3);
  return hang(d, g, airMat(d, `attribute vec4 aA; attribute vec3 aB; uniform float uOn; varying vec2 vQ; varying float vS;
    void main() { vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); vec3 up = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), s = normalize(cross(up, v.xyz)); v.xyz += s * (position.x * aA.w + aB.z * aA.w * 0.3) * 1.25 + up * position.y * aB.x * uOn; vQ = position.xy; vS = aB.y; gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying float vS; uniform vec3 uC; uniform float uOn;
    void main() {
      #include <logdepthbuf_fragment>
      vec2 q = vQ; float n = texture2D(uDetail, vec2(q.x * 0.22 + vS, q.y * 0.34 - uTime * 0.62 + vS * 3.0)).r, m = texture2D(uDetail, vec2(q.x * 0.6 - vS, q.y * 0.8 - uTime * 1.15)).r; q.x += (n - 0.5) * 1.3 * q.y;
      float w = (1.0 - q.y) * (0.55 + 0.9 * sqrt(q.y + 0.02)), a = smoothstep(w, w * 0.35, abs(q.x) + (m - 0.5) * 0.5 * q.y) * smoothstep(1.0, 0.65, q.y + (n - 0.5) * 0.5) * smoothstep(0.0, 0.06, q.y) * min(1.0, uOn * 3.0), hot = clamp(1.4 - q.y * 1.5 - abs(q.x) * 0.8 + (m - 0.5), 0.0, 1.0);
      gl_FragColor = vec4(mix(uC, vec3(1.0, 0.8, 0.42) * (0.5 + uC), hot * 0.45) * a * ${(2.6 / (1 + list.length * 0.45)).toFixed(2)}, a * 0.3);
    }`, { u: { uC: { value: new THREE.Color(...c) }, uOn: on } }), 4);
}
/** Light falling through dusty air: from a round or square hole at `y1` down to `y0`, spreading from `r1` to `r0`, leaning by `lx`, `lz`. */
export interface Beam { x: number; z: number; y0: number; y1: number; r0: number; r1: number; lx?: number; lz?: number; c: Rgb }
export function beams(d: HallDeck, list: readonly Beam[], on: { value: number } = { value: 1 }) {
  const p: number[] = [], k: number[] = [], c: number[] = [], ix: number[] = [], n = 20;
  for (const b of list) { const at = p.length / 3; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); p.push(b.x + x * b.r1, b.y1, b.z + z * b.r1, b.x + (b.lx ?? 0) + x * b.r0, b.y0, b.z + (b.lz ?? 0) + z * b.r0); k.push(x, 1, z, x, 0, z); c.push(...b.c, ...b.c); if (i < n) { const q = at + i * 2; ix.push(q, q + 1, q + 3, q, q + 3, q + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  return hang(d, g, airMat(d, `attribute vec3 aK, aC; varying vec3 vK, vC, vP, vN; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vK = aK; vC = aC; vP = v.xyz; vN = normalMatrix * vec3(aK.x, 0.0, aK.z); gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vK, vC, vP, vN; uniform float uOn;
    void main() {
      #include <logdepthbuf_fragment>
      float e = abs(dot(normalize(vN), normalize(vP))), n = texture2D(uDetail, vec2(vK.x * 0.3 + uTime * 0.006, vK.y * 0.4 + vK.z * 0.2 - uTime * 0.009)).r; gl_FragColor = vec4(vC * uOn * pow(e, 2.2) * (0.35 + 1.1 * n) * (0.25 + 0.75 * vK.y) * smoothstep(0.0, 0.25, vK.y) * smoothstep(0.5, 4.0, -vP.z), 0.0);
    }`, { add: true, u: { uOn: on } }), 4);
}
export interface Pool { x: number; z: number; y: number; r?: number; hx?: number; hz?: number; ri?: number }
/** Water one can look into: a lit bottom through moving ripples. `deep` is what it looks like down there, `lit` the light in it. */
export function water(d: HallDeck, pools: readonly Pool[], deep: Rgb, lit: Rgb, o: { on?: { value: number }; flow?: number; clear?: number } = {}) {
  const p: number[] = [], k: number[] = [], ix: number[] = [];
  for (const b of pools) { const at = p.length / 3;
    if (b.r) { const n = 48, ri = b.ri ?? 0; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); p.push(b.x + x * ri, b.y, b.z + z * ri, b.x + x * b.r, b.y, b.z + z * b.r); k.push(ri ? 1 : 0, 1); if (i < n) { const q = at + i * 2; ix.push(q, q + 3, q + 1, q, q + 2, q + 3); } } }
    else { const X = b.hx!, Z = b.hz!, e = Math.min(X, Z) * 0.5; for (const [x, z, r] of [[-X, -Z, 1], [X, -Z, 1], [X, Z, 1], [-X, Z, 1], [-X + e, -Z + e, 0], [X - e, -Z + e, 0], [X - e, Z - e, 0], [-X + e, Z - e, 0]] as const) { p.push(b.x + x, b.y, b.z + z); k.push(r); } ix.push(at + 4, at + 6, at + 5, at + 4, at + 7, at + 6); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push(at + i, at + 4 + j, at + j, at + i, at + 4 + i, at + 4 + j); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix);
  return hang(d, g, airMat(d, `attribute float aK; varying vec3 vL, vV; varying float vK; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vL = position; vK = aK; vV = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vL, vV; varying float vK; uniform vec3 uDeep, uLit; uniform float uOn, uFlow, uClear;
    float net(vec2 p, float t) { float m = 1.0; for (int i = 0; i < 3; i++) { p = mat2(0.8, 0.6, -0.6, 0.8) * p * 1.31 + vec2(sin(p.y * 1.1 + t), cos(p.x * 1.2 - t * 0.8)) * 0.42; m = min(m, abs(sin(p.x) * cos(p.y))); } return m; }
    void main() {
      #include <logdepthbuf_fragment>
      vec2 q = vL.xz + vec2(0.0, uTime * uFlow); vec3 V = normalize(vV); vec2 r1 = texture2D(uDetail, q / 3.1 + uTime * 0.021).gb - 0.5, r2 = texture2D(uDetail, q / 1.3 - uTime * 0.034).gb - 0.5, r = r1 * 0.6 + r2 * 0.35; float D = length(vV), near = smoothstep(50.0, 6.0, D);
      vec2 b = q - V.xz / max(V.y, 0.25) * 0.6 + r * 0.5; float c = pow(1.0 - net(b * 1.5, uTime * 0.8), 8.0) * near, F = 0.04 + 0.7 * pow(1.0 - clamp(V.y + r.x * 0.2, 0.0, 1.0), 4.0), edge = pow(vK, 5.0);
      vec3 col = uDeep * (0.6 + 0.5 * texture2D(uDetail, b / 5.0).r) + uLit * uOn * (0.16 + 0.5 * c + 0.35 * edge) + uLit * uOn * F * (0.25 + 1.6 * pow(max(0.0, r.x + r.y + 0.35), 3.0)); float a = clamp(uClear + F + edge * 0.1, 0.0, 1.0); gl_FragColor = vec4(col, a);
    }`, { u: { uDeep: { value: new THREE.Color(...deep) }, uLit: { value: new THREE.Color(...lit) }, uOn: o.on ?? { value: 1 }, uFlow: { value: o.flow ?? 0 }, uClear: { value: o.clear ?? 0.75 } } }), 2);
}
/** Water coming down in a sheet: from (x, y1) to (x, y0), `w` wide, facing `a`. */
export function falls(d: HallDeck, list: readonly { x: number; z: number; y0: number; y1: number; w: number; a: number; out?: number }[], c: Rgb) {
  const p: number[] = [], k: number[] = [], ix: number[] = []; for (const b of list) { const cs = Math.cos(b.a), sn = Math.sin(b.a), at = p.length / 3, n = 6, o = b.out ?? 0.5; for (let i = 0; i <= n; i++) { const t = i / n, y = b.y1 + (b.y0 - b.y1) * t, q = o * Math.sqrt(t); for (const s of [-1, 1]) { const lx = (s * b.w) / 2; p.push(b.x + lx * cs + q * sn, y, b.z - lx * sn + q * cs); k.push(lx, y, t); } if (i < n) { const e = at + i * 2; ix.push(e, e + 1, e + 3, e, e + 3, e + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(ix);
  return hang(d, g, airMat(d, `attribute vec3 aK; varying vec3 vK; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vK = aK; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vK; uniform vec3 uC;
    void main() {
      #include <logdepthbuf_fragment>
      float t = uTime * 1.1, n = texture2D(uDetail, vec2(vK.x * 0.55, vK.y * 0.07 + t * 0.12)).r, m = texture2D(uDetail, vec2(vK.x * 1.7, vK.y * 0.2 + t * 0.3)).r, a = clamp(0.18 + (n - 0.38) * 1.7 + (m - 0.5) * 0.6 + smoothstep(0.75, 1.0, vK.z) * 0.4, 0.04, 0.85); gl_FragColor = vec4(uC * (0.55 + 0.7 * m) * a, a * 0.85);
    }`, { u: { uC: { value: new THREE.Color(...c) } } }), 3);
}
