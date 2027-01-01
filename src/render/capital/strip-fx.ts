import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { FIRE, slope } from '../../universe/capital/strip/forms';
import { Works, motes, put } from '../civic/live';
import { K, type Kit } from '../stationkit';
import { font } from '../steads/nightlife-room';

/** What moves on The Level Strip: water that dances, fire that comes down a hill, hoops of light over a street. All of it is moved by the card, or by a handful of numbers a frame. */

/** One spout: from where, how far it goes over sideways (nothing for straight up), how wide, and its part in the dance. */
export interface Jet { x: number; y: number; z: number; dx?: number; dz?: number; w: number; part: number; n: number; of: number }
/** How high each goes at a moment, in metres: eight figures of a dance, twelve seconds each. `part` 0 the long rows, 1 the rings, 2 the great ones, 3 the arches over the walk. */
export function figure(j: Jet, t: number): number {
  const k = Math.floor(t / 12) % 8, u = (t / 12) % 1, ease = Math.min(1, u * 7) * Math.min(1, (1 - u) * 7), a = (j.n / j.of) * Math.PI * 2, s = Math.sin, up = (v: number) => Math.max(0, v);
  if (j.part === 3) return (k === 1 || k === 4 || k === 6 || k === 7 ? 1 : 0.0) * ease * (0.8 + 0.2 * s(t * 2 + j.n * 0.7)) * 7.5;
  if (j.part === 2) return ease * [0.15, 0, 0.5 + 0.5 * s(t * 1.6 + a), 0.25, 0.1, up(s(t * 2.1 + a * 2)), 0.35, 1][k]! * (k === 7 ? 58 * (0.55 + 0.45 * up(s(u * 12.57))) : 34);
  const row = [3 + 3 * s(t * 2.4 + a * 2), 9 * up(s(t * 1.9 - a * 3)), 5 + 4 * s(t * 1.2 + j.n * 3.14), 13 * up(s(t * 1.5 + a)) ** 3, 4, 11 * (Math.floor(t * 2.2) % 2 === j.n % 2 ? 1 : 0.15), 8 * (0.5 + 0.5 * s(a * 4 + t * 3)), 14][k]!;
  return ease * (j.part === 1 ? row * 1.35 : row);
}
const LIGHT: readonly Rgb[] = [[1, 0.72, 0.36], [1, 0.3, 0.42], [0.35, 0.8, 1], [1, 0.8, 0.5], [0.7, 0.4, 1], [1, 0.55, 0.15], [0.3, 1, 0.75], [1, 0.86, 0.62]];
export class Fountain {
  readonly tall: Float32Array; private at: THREE.InstancedBufferAttribute; readonly mesh: THREE.Mesh; private uC = { value: new THREE.Color() }; /** 0 when somebody has had the power off. */ power = 1; /** All of it through this one, for a while. */ burst = -1;
  constructor(g: THREE.Object3D, w: Works, readonly jets: readonly Jet[]) {
    const n = jets.length, q = new THREE.InstancedBufferGeometry(), N = 14, p: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) { p.push(-1, i / N, 0, 1, i / N, 0); if (i < N) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.instanceCount = n; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 260); this.tall = new Float32Array(n);
    q.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(jets.flatMap((j) => [j.x, j.y, j.z, j.w])), 4)); q.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(jets.flatMap((j) => [j.dx ?? 0, j.dz ?? 0, (j.n * 0.377) % 1])), 3)); this.at = new THREE.InstancedBufferAttribute(this.tall, 1); this.at.setUsage(THREE.DynamicDrawUsage); q.setAttribute('aH', this.at);
    this.mesh = put(g, q, w.shader(`attribute vec4 aA; attribute vec3 aB; attribute float aH; varying vec3 vQ; varying vec3 vP; varying float vH;
      void main() {
        float s = position.y, over = step(0.1, abs(aB.x) + abs(aB.y)); vec3 o = aA.xyz + vec3(aB.x * s, aH * mix(s, 4.0 * s * (1.0 - s), over), aB.y * s), d = vec3(aB.x, aH * mix(1.0, 4.0 - 8.0 * s, over) + 0.01, aB.y);
        vec3 c = (modelViewMatrix * vec4(o, 1.0)).xyz, f = mat3(modelViewMatrix) * d, e = normalize(cross(f, c) + vec3(1e-5, 0.0, 0.0)); float wide = mix(aA.w * (0.35 + 1.5 * s * s + 0.018 * aH), aA.w * (0.5 + 0.5 * s), over);
        vQ = vec3(position.x, s, aB.z); vH = aH; c += e * position.x * wide; vP = c; gl_Position = projectionMatrix * vec4(c, 1.0);
        #include <logdepthbuf_vertex>
      }`, `varying vec3 vQ; varying vec3 vP; varying float vH; uniform vec3 uC;
      void main() {
        #include <logdepthbuf_fragment>
        if (vH < 0.12) discard; float y = vQ.y * vH, t = uTime, n = texture2D(uDetail, vec2(vQ.x * 0.16 + vQ.z, y * 0.035 - t * 0.55)).r, m = texture2D(uDetail, vec2(vQ.x * 0.45 - vQ.z * 3.0, y * 0.11 - t * 1.3 + vQ.z)).r, x = abs(vQ.x);
        float core = smoothstep(0.34, 0.05, x) * (1.0 - 0.55 * vQ.y), veil = smoothstep(1.0, 0.25, x + (n - 0.5) * 0.9) * (0.16 + 0.42 * vQ.y) * smoothstep(0.38, 0.66, m * 0.6 + n * 0.5), a = clamp(core * (0.55 + 0.6 * m) + veil, 0.0, 1.0) * smoothstep(1.0, 0.86, vQ.y + (n - 0.5) * 0.2) * min(1.0, vH * 0.8) * 0.85;
        vec3 up = normalize(vP - uPC), E = sunAt(vP) * smoothstep(-0.05, 0.1, dot(up, uSunV)), L = E * (0.16 + 0.3 * pow(max(dot(normalize(vP), uSunV), 0.0), 6.0)) + skyAt(vP, up) * 0.34 + uC * uNight * (0.16 + 1.5 * exp(-y * 0.11) + 0.5 * vQ.y * vQ.y) * (0.6 + 0.8 * m); gl_FragColor = vec4(L * a, a * 0.8);
      }`, { u: { uC: this.uC } }), 4);
  }
  update(dt: number, t: number) {
    const k = Math.floor(t / 12) % 8, c = LIGHT[k]!, d = LIGHT[(k + 1) % 8]!, u = Math.max(0, ((t / 12) % 1) * 8 - 7); this.uC.value.setRGB(c[0] + (d[0] - c[0]) * u, c[1] + (d[1] - c[1]) * u, c[2] + (d[2] - c[2]) * u);
    for (let i = 0; i < this.jets.length; i++) { const j = this.jets[i]!, w = this.burst >= 0 ? (i === this.burst ? 74 : 0) : figure(j, t) * this.power, h = this.tall[i]!, v = w > h ? 26 : 19; this.tall[i] = h + Math.max(-v * dt, Math.min(v * dt, w - h)); } this.at.needsUpdate = true;
  }
}
/** Light on still water after dark, over a rectangle of it, in two colours that take turns. */
export function sheen(g: THREE.Object3D, w: Works, rects: readonly (readonly [number, number, number, number, number])[], a: Rgb, b: Rgb, k = 1) {
  const p: number[] = [], e: number[] = [], ix: number[] = []; for (const [x, y, z, hx, hz] of rects) { const at = p.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { p.push(x + i * hx, y, z + j * hz); e.push(i * hx, j * hz, hx, hz); } ix.push(at, at + 2, at + 1, at, at + 3, at + 2); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('aE', new THREE.Float32BufferAttribute(e, 4)); q.setIndex(ix);
  return put(g, q, w.shader(`attribute vec4 aE; varying vec4 vE; varying vec2 vO; varying float vD; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vE = aE; vO = position.xz; vD = -v.z; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec4 vE; varying vec2 vO; varying float vD; uniform vec3 uA, uB; uniform float uK;
    float net(vec2 p, float t) { float m = 1.0; for (int i = 0; i < 3; i++) { p = mat2(0.8, 0.6, -0.6, 0.8) * p * 1.31 + vec2(sin(p.y * 1.1 + t), cos(p.x * 1.2 - t * 0.8)) * 0.42; m = min(m, abs(sin(p.x) * cos(p.y))); } return m; }
    void main() {
      #include <logdepthbuf_fragment>
      float near = smoothstep(150.0, 25.0, vD), n = pow(clamp(1.0 - net(vO * 0.8, uTime * 0.7), 0.0, 1.0), 9.0) * near, m = texture2D(uDetail, vO / 27.0 + uTime * 0.004).r, r = texture2D(uDetail, vO / 61.0 - uTime * 0.003).g; vec2 q = vE.zw - abs(vE.xy); float rim = exp(-min(q.x, q.y) * 0.8);
      gl_FragColor = vec4(mix(uA, uB, smoothstep(0.35, 0.65, r)) * (0.05 + 0.24 * m * m + 0.5 * n + 0.45 * rim) * uK * uNight, 0.0);
    }`, { add: true, u: { uA: { value: new THREE.Color(...a) }, uB: { value: new THREE.Color(...b) }, uK: { value: k } } }), 2);
}

// ---- The mountain

/** Rock with a skin of its own over the plain cone the city draws: ribs, gullies and ledges. */
const rough = (a: number, y: number) => 1 + 0.07 * Math.sin(a * 5 + y * 0.05) + 0.05 * Math.sin(a * 11 - y * 0.09 + 1.3) + 0.03 * Math.sin(a * 23 + y * 0.21) + 0.018 * Math.sin(y * 0.55 + a * 3);
export function *crag(k: Kit, seed: number): Generator<void, void> {
  const r = new Rng(seed), rows = 44, cols = 72, at: number[] = []; const P = (i: number, j: number): [number, number, number] => { const y = (i / rows) * (FIRE.H + 1.5), a = (j / cols) * Math.PI * 2, d = slope(y) * rough(a, y) + 0.8; return [FIRE.x + Math.cos(a) * d, y + (i === rows ? 1.6 * Math.sin(a * 7) + 1 : 0), FIRE.z + Math.sin(a) * d]; };
  for (let i = 0; i <= rows; i++) { for (let j = 0; j <= cols; j++) { const p = P(i, j), q = P(i, j + 1), s = P(Math.min(rows, i + 1), j), ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1] + (i === rows ? 1 : 0), vz = s[2] - p[2]; const g = 0.6 + 0.7 * (rough((j / cols) * Math.PI * 2, p[1]) - 0.84) * 3 + r.range(-0.1, 0.1), t = i / rows; k.mat([0.085 * g + 0.05 * t, 0.066 * g + 0.018 * t, 0.06 * g], K.leaf); at.push(k.vert(...p, vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux, j, p[1] * 0.3)); } if (i % 8 === 7) yield; }
  const c = cols + 1; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = at[i * c + j]!, b = at[i * c + j + 1]!, d = at[(i + 1) * c + j]!, e = at[(i + 1) * c + j + 1]!; k.face(a, d, b); k.face(b, d, e); }
}
/** Three ways down for it, each a ribbon lying on the rock, and `uE`, how angry it is. */
export function lava(g: THREE.Object3D, w: Works, uE: THREE.IUniform<number>) {
  const p: number[] = [], e: number[] = [], ix: number[] = []; for (const [a0, tw, wd] of [[1.35, 0.5, 4.2], [1.95, -0.55, 3.2], [0.8, -0.35, 2.6], [-0.5, 0.6, 3], [3.5, 0.4, 3]] as const) { const N = 46, m = 4, at = p.length / 3; for (let i = 0; i <= N; i++) { const f = i / N, y = (FIRE.H + 0.5) * (1 - f) + 0.3, a = a0 + tw * f + 0.09 * Math.sin(f * 11 + a0 * 7), h = (wd * (0.55 + 0.75 * f)) / slope(y); for (let j = 0; j <= m; j++) { const b = a + (j / m - 0.5) * 2 * h, d = slope(y) * rough(b, y) + 1.15 + 0.6 * Math.sin((j / m) * Math.PI); p.push(FIRE.x + Math.cos(b) * d, y, FIRE.z + Math.sin(b) * d); e.push(j / m - 0.5, f, a0); } if (i < N) for (let j = 0; j < m; j++) { const q = at + i * (m + 1) + j; ix.push(q, q + 1, q + m + 2, q, q + m + 2, q + m + 1); } } }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('aE', new THREE.Float32BufferAttribute(e, 3)); q.setIndex(ix);
  return put(g, q, w.shader(`attribute vec3 aE; varying vec3 vE; void main() { vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vE; uniform float uE;
    void main() {
      #include <logdepthbuf_fragment>
      float t = uTime * (0.016 + 0.01 * uE), n = texture2D(uDetail, vec2(vE.x * 0.7 + vE.z, vE.y * 1.9 - t * 3.0)).r, m = texture2D(uDetail, vec2(vE.x * 1.9 - vE.z, vE.y * 6.0 - t * 7.0)).r, x = abs(vE.x) * 2.0, crust = smoothstep(0.42 - 0.2 * uE, 0.72, n * 0.65 + m * 0.35 + 0.22 * x), a = smoothstep(1.0, 0.7, x + (m - 0.5) * 0.6) * smoothstep(0.0, 0.03, vE.y);
      vec3 c = mix(vec3(3.4, 1.05, 0.16), vec3(0.55, 0.05, 0.01), crust) * (0.5 + 0.9 * uE + 0.35 * m) * mix(1.5, 1.0, uNight); gl_FragColor = vec4(c * a, a);
    }`, { u: { uE } }), 2);
}
/** What it throws: `uE` how much of it and `uTop` how high. */
export function throwing(g: THREE.Object3D, w: Works, uE: THREE.IUniform<number>, uTop: THREE.IUniform<number>, n: number) {
  const r = new Rng(77), a = Array.from({ length: n }, () => [r.next(), r.next(), r.next(), r.next()]), b = Array.from({ length: n }, () => [r.next(), r.next(), r.next(), r.next()]);
  return motes(g, w, a, b, `float life = 2.2 + 2.6 * aA.x, k = fract(t / life + aA.y), n0 = floor(t / life + aA.y), on = step(h(n0 + aA.z * 53.0), uE), vel = (0.35 + 0.75 * aB.x) * uTop, ang = 6.2832 * h(n0 * 1.7 + aA.w * 31.0), out_ = (2.0 + 0.30 * uTop) * pow(aB.y, 1.4);
    float s = k * 1.35; p = vec3(${FIRE.x.toFixed(1)} + cos(ang) * (out_ * s + 3.0 * aB.z), ${(FIRE.H + 1).toFixed(1)} + vel * 4.0 * k * (1.0 - k) - 46.0 * max(0.0, k - 0.86), ${FIRE.z.toFixed(1)} + sin(ang) * (out_ * s + 3.0 * aB.w)); size = (0.35 + 0.9 * aB.z) * on * (1.0 - 0.6 * k); c = mix(vec3(5.0, 2.4, 0.7), vec3(2.2, 0.28, 0.03), smoothstep(0.1, 0.9, k)) * on;`, { u: { uE, uTop }, day: 0.8, reach: 400 });
}

// ---- The street

/** Hoops over the street, each told when to light by where it is, so that the light runs the length of it. Along x from `x0` to `x1`, `hw` half across, `h` high. */
export function hoops(g: THREE.Object3D, w: Works, x0: number, x1: number, step: number, hw: number, h: number, y: (x: number) => number) {
  const p: number[] = [], e: number[] = [], ix: number[] = [], N = 30, n = Math.round((x1 - x0) / step); const hoop = (x: number, k: number, wide: number, i0: number) => { const at = p.length / 3, b = y(x); for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI, c = Math.cos(a), s = Math.sin(a), z = -hw * Math.sign(c) * Math.pow(Math.abs(c), 0.72), v = b + h * Math.pow(Math.max(0, s), 0.8); for (const q of [-1, 1]) { p.push(x + q * wide, v, z); e.push(i / N, k, q * wide, i0); } if (i < N) { const j = at + i * 2; ix.push(j, j + 1, j + 3, j, j + 3, j + 2); } } };
  for (let i = 0; i <= n; i++) hoop(x0 + i * step, i, i % 5 ? 0.22 : 0.75, i % 5 ? 0 : 1);
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('aE', new THREE.Float32BufferAttribute(e, 4)); q.setIndex(ix); q.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 0, 0), (x1 - x0) / 2 + 40);
  const m = w.shader(`attribute vec4 aE; varying vec4 vE; varying float vD; void main() { vE = aE; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec4 vE; varying float vD; uniform float uOn;
    vec3 tone(float h) { h = fract(h) * 4.0; vec3 a = vec3(1.0, 0.2, 0.36), b = vec3(1.0, 0.62, 0.18), c = vec3(0.1, 0.85, 0.8), d = vec3(0.56, 0.24, 1.0); return h < 1.0 ? mix(a, b, smoothstep(0.3, 0.7, h)) : h < 2.0 ? mix(b, c, smoothstep(0.3, 0.7, h - 1.0)) : h < 3.0 ? mix(c, d, smoothstep(0.3, 0.7, h - 2.0)) : mix(d, a, smoothstep(0.3, 0.7, h - 3.0)); }
    void main() {
      #include <logdepthbuf_fragment>
      float t = uTime, k = mod(floor(t / 16.0), 4.0), s = vE.x, i = vE.y, v, far = smoothstep(60.0, 190.0, vD); if (k < 1.0) v = pow(0.5 + 0.5 * sin(i * 0.42 - t * 3.4), 4.0); else if (k < 2.0) v = pow(0.5 + 0.5 * sin(s * 12.566 - t * 4.0 + i * 0.5), 3.0); else if (k < 3.0) v = smoothstep(0.34, 0.0, abs(fract(i * 0.045 - t * 0.33) - 0.5)) ; else v = step(0.5, fract(s * 3.0 + i * 0.2 - t * 0.9));
      float bulb = mix(smoothstep(0.42, 0.18, abs(fract(s * 66.0) - 0.5)) * 1.9, 0.8, far), edge = vE.w > 0.5 ? 0.35 + 0.65 * smoothstep(0.38, 0.6, abs(vE.z)) : 1.0; vec3 c = tone(i * 0.018 + t * 0.03 + s * 0.12) * (0.12 + 1.5 * v) * bulb * edge; gl_FragColor = vec4(c * uOn * mix(0.55, 1.35, uNight), vE.w > 0.5 ? 0.8 : 0.6);
    }`, { u: { uOn: { value: 1 } } }); const mesh = put(g, q, m, 3); return { mesh, on: m.uniforms.uOn as THREE.IUniform<number> };
}
/** A word in glass tube, as big as it is asked to be: written once, lit by itself. `flip` hangs it from its feet. */
export function neon(w: Works, text: string, wide: number, high: number, c: Rgb, o: { k?: number; flip?: boolean; second?: string } = {}): THREE.Mesh {
  const e = document.createElement('canvas'); e.width = 1024; e.height = Math.max(64, Math.round((1024 * high) / wide)); const g = e.getContext('2d')!, line = (s: string, y: number, px: number) => { g.font = font(px, 700); const m = g.measureText(s).width; if (m > 960) g.font = font((px * 960) / m, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#fff'; g.strokeStyle = 'rgba(255,255,255,.55)'; g.fillStyle = '#fff'; g.shadowBlur = px * 0.35; g.lineWidth = px * 0.05; g.strokeText(s, 512, y); g.shadowBlur = px * 0.12; g.fillText(s, 512, y); };
  g.fillStyle = '#000'; g.fillRect(0, 0, e.width, e.height); if (o.second) { line(text, e.height * 0.36, e.height * 0.5); line(o.second, e.height * 0.8, e.height * 0.22); } else line(text, e.height * 0.52, e.height * 0.72);
  const t = w.own(new THREE.CanvasTexture(e)); t.anisotropy = 4; const q = w.own(new THREE.PlaneGeometry(wide, high));
  const m = new THREE.Mesh(q, w.shader('varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}', `varying vec2 vU; uniform sampler2D uT; uniform vec3 uC; uniform float uK; void main() {
    #include <logdepthbuf_fragment>
    float v = texture2D(uT, vU).r, hum = 0.94 + 0.06 * sin(uTime * 23.0) * step(0.6, sin(uTime * 0.7)); gl_FragColor = vec4((mix(uC, vec3(1.0), 0.72 * smoothstep(0.55, 1.0, v)) * v * 2.4) * uK * hum * mix(0.75, 1.0, uNight), clamp(v * 1.4, 0.0, 0.92)); }`, { u: { uT: { value: t }, uC: { value: new THREE.Color(...c) }, uK: { value: o.k ?? 1 } }, side: THREE.DoubleSide }));
  if (o.flip) m.rotation.z = Math.PI; m.renderOrder = 3; return m;
}

// ---- Things with a shape

/** A very long car with its lights on. Its front is +z. */
export function limousine(k: Kit, c: Rgb, long = 9.4) {
  const L = long / 2, W = 1.02, dark: Rgb = [0.02, 0.02, 0.025]; k.mat(c, K.hull).box(0, 0.34, 0, W * 2, 0.56, long, 0.1); k.box(0, 0.86, -0.3, W * 1.86, 0.1, long - 2.4, 0.04); k.mat(dark, K.glass).box(0, 0.94, -0.5, W * 1.72, 0.44, long - 3.5, 0.08); k.mat(c, K.hull).box(0, 1.36, -0.5, W * 1.66, 0.09, long - 3.9, 0.04); k.mat([0.6, 0.56, 0.5]); for (const s of [-1, 1]) { k.box(s * W, 0.56, 0, 0.03, 0.05, long - 0.6); k.glow([1, 0.72, 0.4], 1.6).box(s * (W + 0.01), 0.4, 0, 0.02, 0.03, long - 1.6); for (const z of [L - 1.4, -L + 1.5]) { k.mat(dark).at(s * (W - 0.06), 0.34, z, () => k.lathe([[0, 0.14], [0.26, 0.13], [0.34, 0.08], [0.34, -0.08], [0, -0.1]], 16), 0, 0, s * -Math.PI / 2); k.mat([0.6, 0.56, 0.5]).at(s * (W + 0.085), 0.34, z, () => k.lathe([[0, 0.02], [0.16, 0]], 10), 0, 0, s * -Math.PI / 2); } k.glow([1, 0.95, 0.85], 6).box(s * 0.72, 0.56, L + 0.01, 0.36, 0.13, 0.04, 0.02); k.glow([1, 0.05, 0.03], 4).box(s * 0.7, 0.62, -L - 0.01, 0.46, 0.1, 0.04, 0.02); } k.mat([0.6, 0.56, 0.5]).box(0, 0.46, L + 0.01, 0.9, 0.28, 0.05, 0.02);
}
/** Eight metres of black boat with its ends in the air, a seat for two and somewhere to stand at the back. Its front is +z and it floats at 0. */
export function gondola(k: Kit, seat: Rgb, trim: Rgb) {
  const N = 14, dark: Rgb = [0.025, 0.022, 0.025], ring = (f: number): [number, number, number][] => { const z = (f - 0.5) * 8.4, u = Math.abs(f - 0.5) * 2, w = 0.78 * Math.pow(Math.max(0.0004, 1 - u * u * u), 0.7) + 0.03, b = -0.12 + 1.05 * Math.pow(u, 4), t = 0.42 + 0.95 * Math.pow(u, 3.2); return [[-w, t, z], [-w * 0.72, b, z], [w * 0.72, b, z], [w, t, z]]; }; const R = Array.from({ length: N + 1 }, (_, i) => ring(i / N));
  for (let i = 0; i < N; i++) { const a = R[i]!, b = R[i + 1]!; k.mat(dark, K.hull); k.quad(a[0]!, a[1]!, b[1]!, b[0]!); k.quad(a[1]!, a[2]!, b[2]!, b[1]!); k.quad(a[3]!, b[3]!, b[2]!, a[2]!); k.mat([0.1, 0.05, 0.03], K.deck); const f = (p: [number, number, number]): [number, number, number] => [p[0] * 0.92, p[1] - 0.03, p[2]]; k.quad(f(a[0]!), f(b[0]!), f(b[1]!), f(a[1]!)); k.quad(f(a[3]!), f(a[2]!), f(b[2]!), f(b[3]!)); const g = (p: [number, number, number]): [number, number, number] => [p[0], Math.max(p[1], 0.04), p[2]]; k.quad(g(a[2]!), g(a[1]!), g(b[1]!), g(b[2]!)); k.mat(trim); for (const j of [0, 3]) k.bar(a[j]!, b[j]!, 0.06, 0.05); }
  k.mat(seat, K.leaf); k.box(0, 0.1, -0.6, 1.1, 0.3, 0.62, 0.08); k.box(0, 0.36, -0.94, 1.12, 0.5, 0.14, 0.06); k.mat(trim); k.bar([0, 1.25, 4.15], [0, 1.9, 4.28], 0.07, 0.16); for (let i = 0; i < 4; i++) k.box(0, 1.25 + i * 0.16, 4.36, 0.05, 0.07, 0.22); k.mat([0.2, 0.12, 0.06], K.deck).box(0, 0.42, -2.9, 0.8, 0.06, 1, 0.02); k.glow([1, 0.66, 0.3], 7).ball(0, 1.55, -3.7, 0.12, 8); k.mat(trim).rod([0, 0.9, -3.7], [0, 1.45, -3.7], 0.025, 5);
}
/** Six seats in a ring round a rail, feet hanging, and a bar that comes down. Seats face outwards. */
export function drop(k: Kit, c: Rgb) { for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => { k.mat(c, K.leaf).box(0, 0.5, 1.5, 0.9, 0.14, 0.6, 0.05); k.box(0, 0.6, 1.16, 0.9, 1.1, 0.16, 0.06); k.mat([0.1, 0.1, 0.1]); for (const s of [-1, 1]) k.bar([s * 0.42, 1.6, 1.2], [s * 0.42, 0.95, 1.85], 0.06); k.bar([-0.42, 0.95, 1.85], [0.42, 0.95, 1.85], 0.07); k.glow([1, 0.3, 0.4], 3).box(0, 1.76, 1.16, 0.8, 0.06, 0.1); }, (i / 4) * Math.PI * 2); k.mat([0.3, 0.28, 0.3], K.hull).box(0, 0.3, 0, 2.3, 1.9, 2.3, 0.1); k.mat([0.12, 0.1, 0.12]).box(0, 2.2, 0, 2.7, 0.2, 2.7, 0.04); k.glow([0.5, 1, 0.16], 3).box(0, 0.16, 0, 2.5, 0.08, 2.5, 0.02); }
export { Works };
