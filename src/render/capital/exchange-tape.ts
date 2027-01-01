import * as THREE from 'three';

/** The tape: one long strip of writing that runs round the buildings of the Exchange. One picture for all of them, drawn again every few seconds and moved by the card. */
export interface Word { text: string; css: string }
const W = 4096, H = 64;
export const LOG = { v: '#include <common>\n#include <logdepthbuf_pars_vertex>\n', f: '#include <common>\n#include <logdepthbuf_pars_fragment>\n', v1: '#include <logdepthbuf_vertex>', f1: '#include <logdepthbuf_fragment>' } as const;
export class Tape {
  readonly u = { uTape: { value: null as THREE.Texture | null }, uOff: { value: 0 }, uDim: { value: 1 }, uRush: { value: 0 }, uTime: { value: 0 } };
  readonly mat: THREE.ShaderMaterial; private g: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private last = '';
  constructor() {
    const c = document.createElement('canvas'); c.width = W; c.height = H; this.g = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.wrapS = THREE.RepeatWrapping; this.tex.anisotropy = 8; this.u.uTape.value = this.tex;
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `${LOG.v}varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n${LOG.v1}\n}`,
      // Lamps in a grid, which run together into plain light when they are too small to be told apart.
      fragmentShader: `${LOG.f}uniform sampler2D uTape; uniform float uOff, uDim, uRush, uTime; varying vec2 vU; void main() {\n${LOG.f1}\n vec2 q = vec2((vU.x + uOff) / ${(W / H).toFixed(1)}, vU.y); vec2 g = vec2(vU.x + uOff, vU.y) * 26.0, w = fwidth(vec2(vU.x, vU.y) * 26.0); float fine = 1.0 - smoothstep(0.18, 0.55, max(w.x, w.y)); vec2 c = (floor(g) + 0.5) / 26.0; vec3 t = texture2D(uTape, mix(q, vec2(c.x / ${(W / H).toFixed(1)}, c.y), fine)).rgb; float d = length(fract(g) - 0.5); t *= mix(1.0, 1.75 * (1.0 - smoothstep(0.24, 0.46, d)), fine); t *= 1.0 + uRush * (0.5 + 0.5 * sin(uTime * 9.0)); gl_FragColor = vec4(t * uDim * 2.1 + vec3(0.006, 0.005, 0.005), 1.0); }` });
  }
  show(words: readonly Word[]) {
    const key = words.map((w) => w.text).join('|'); if (key === this.last) return; this.last = key; const g = this.g; g.fillStyle = '#060506'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.font = '700 50px "Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif';
    const all = words.map((w) => g.measureText(w.text).width), sum = all.reduce((a, b) => a + b, 0), gap = (W - sum) / words.length, k = gap < 14 ? W / (sum + 14 * words.length) : 1; let x = 0; g.save(); g.scale(k, 1); words.forEach((w, i) => { g.fillStyle = w.css; g.fillText(w.text, x, H * 0.54); x += all[i]! + (k < 1 ? 14 : gap); }); g.restore(); this.tex.needsUpdate = true;
  }
  /** `pace` metres a second for a band five metres high. */
  tick(dt: number, dim: number, pace = 0.55) { this.u.uOff.value = (this.u.uOff.value + dt * pace) % (W / H); this.u.uDim.value = dim; this.u.uTime.value = (this.u.uTime.value + dt) % 600; this.u.uRush.value = Math.max(0, this.u.uRush.value - dt / 7); }
  dispose() { this.tex.dispose(); this.mat.dispose(); }
}
type P = readonly [number, number, number];
/** Bands round things: each a ring of foot points and the ring above it, read from outside. */
export class Bands {
  private p: number[] = []; private t: number[] = []; private i: number[] = [];
  get empty() { return !this.i.length; }
  ring(foot: readonly P[], head: readonly P[], up: P = [0, 1, 0]) {
    const n = foot.length, mid = [0, 1, 2].map((k) => foot.reduce((s, q) => s + q[k]!, 0) / n), a = foot[0]!, b = foot[1]!, o = [(a[0] + b[0]) / 2 - mid[0]!, (a[1] + b[1]) / 2 - mid[1]!, (a[2] + b[2]) / 2 - mid[2]!];
    // To somebody looking at a wall, rightwards is up crossed with the way it faces.
    const r = [up[1] * o[2]! - up[2] * o[1]!, up[2] * o[0]! - up[0] * o[2]!, up[0] * o[1]! - up[1] * o[0]!], right = r[0]! * (b[0] - a[0]) + r[1]! * (b[1] - a[1]) + r[2]! * (b[2] - a[2]) > 0, at = (i: number) => (right ? i % n : (n - (i % n)) % n); let u = 0;
    for (let i = 0; i < n; i++) { const A = foot[at(i)]!, B = foot[at(i + 1)]!, C = head[at(i + 1)]!, D = head[at(i)]!, h = Math.hypot(D[0] - A[0], D[1] - A[1], D[2] - A[2]) || 1, l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) / h, v = this.p.length / 3; this.p.push(...A, ...B, ...C, ...D); this.t.push(u, 0, u + l, 0, u + l, 1, u, 1); this.i.push(v, v + 1, v + 2, v, v + 2, v + 3); u += l; }
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/** The corners of a prism of `n` sides whose sides are `hx`, `hz` from the middle. */
export function corners(n: number, hx: number, hz: number): [number, number][] { if (n === 4) return [[hx, -hz], [hx, hz], [-hx, hz], [-hx, -hz]]; const c = 1 / Math.cos(Math.PI / n); return Array.from({ length: n }, (_, i) => { const a = ((i - 0.5) / n) * Math.PI * 2; return [Math.cos(a) * hx * c, Math.sin(a) * hz * c]; }); }
/** A picture on a wall out of doors, as bright as the tape is. */
export function poster(w: number, h: number, px: number, paint: (g: CanvasRenderingContext2D, W: number, H: number) => void, dim: { value: number }, k = 1.6) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round((px * h) / w); const g = c.getContext('2d')!; g.textBaseline = 'middle'; paint(g, c.width, c.height); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const geo = new THREE.PlaneGeometry(w, h);
  const mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: tex }, uDim: dim }, vertexShader: `${LOG.v}varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n${LOG.v1}\n}`, fragmentShader: `${LOG.f}uniform sampler2D uT; uniform float uDim; varying vec2 vU; void main() {\n${LOG.f1}\n gl_FragColor = vec4(texture2D(uT, vU).rgb * uDim * ${k.toFixed(2)}, 1.0); }` });
  const mesh = new THREE.Mesh(geo, mat); return { mesh, draw: (fn: typeof paint) => { g.setTransform(1, 0, 0, 1, 0, 0); g.textBaseline = 'middle'; fn(g, c.width, c.height); tex.needsUpdate = true; }, dispose: () => { geo.dispose(); mat.dispose(); tex.dispose(); } };
}
/** Panes: what is behind them, a skin of sky at a slant, and bars. */
export function panes(w: number, h: number, bar: number, dim: { value: number }) {
  const geo = new THREE.PlaneGeometry(w, h), mat = new THREE.ShaderMaterial({ uniforms: { uDim: dim }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${LOG.v}varying vec2 vU; varying vec3 vP; void main() { vU = uv * vec2(${w.toFixed(1)}, ${h.toFixed(1)}); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p;\n${LOG.v1}\n}`,
    fragmentShader: `${LOG.f}uniform float uDim; varying vec2 vU; varying vec3 vP; void main() {\n${LOG.f1}\n vec3 n = normalize(cross(dFdx(vP), dFdy(vP)) + vec3(0.0, 0.0, 1e-9)); float f = pow(1.0 - min(1.0, abs(dot(n, normalize(vP)))), 4.0); vec2 b = abs(fract(vU / ${bar.toFixed(2)}) - 0.5) * ${bar.toFixed(2)}, e = fwidth(vU); float m = max(smoothstep(0.05 + e.x, 0.05, ${(bar / 2).toFixed(2)} - b.x), smoothstep(0.05 + e.y, 0.05, ${(bar / 2).toFixed(2)} - b.y)); vec3 c = vec3(0.10, 0.16, 0.2) * (0.06 + 0.7 * f); float a = 0.1 + 0.5 * f; c = mix(c, vec3(0.05, 0.045, 0.04), m * 0.9); gl_FragColor = vec4(c, max(a, m * 0.9)); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 4; return { mesh, dispose: () => { geo.dispose(); mat.dispose(); } };
}
