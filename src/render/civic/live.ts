import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { Block } from '../../universe/cityvol';
import type { PlanetBody } from '../planet';
import { LIT_PARS } from '../shaders/common';
import { streetMaterial } from '../streetkit';
import type { City } from '../city';

/** What the public buildings have that moves, shines through or shows from further off than street furniture is drawn. All of it is moved by the card. */

const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOG_F = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
type Uni = Record<string, THREE.IUniform>;
/** What all of one building's things share: the clock, how dark it is, the grain. */
export class Works {
  readonly u: { uTime: THREE.IUniform<number>; uNight: THREE.IUniform<number>; uDetail: THREE.IUniform } & Uni;
  private bin: { dispose(): void }[] = [];
  private blank: THREE.DataTexture | null = null;
  private solid: THREE.MeshStandardMaterial | null = null;
  constructor(readonly body: PlanetBody, readonly city: City, detail: THREE.Texture) { this.u = { uTime: { value: 0 }, uNight: { value: 0 }, uDetail: { value: detail }, ...body.lit }; }
  own<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  /** The street's own material, for things made of soup that are to be seen from far off. */
  street() {
    if (this.solid) return this.solid;
    this.blank = this.own(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)); this.blank.needsUpdate = true;
    return (this.solid = this.own(streetMaterial(this.body.lit, this.city.kit, this.blank, 2600, 3000)));
  }
  shader(vert: string, frag: string, o: { u?: Uni; add?: boolean; side?: THREE.Side } = {}) {
    return this.own(new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...o.u }, transparent: true, depthWrite: false, side: o.side ?? THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: o.add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${LOG_V}uniform float uTime, uNight; uniform sampler2D uDetail;\n${vert}`, fragmentShader: `${LOG_F}uniform float uTime, uNight; uniform sampler2D uDetail;\n${LIT_PARS}\n${frag}`,
    }));
  }
  dispose() { for (const b of this.bin) b.dispose(); this.bin.length = 0; }
}
/** Block to planet: x and z along the lot's sides from its middle, y up from the block's ground. The grid is left-handed and so is this. */
export function seatOf(o: Block, R: number, x: number, z: number): THREE.Matrix4 {
  const v = (a: ArrayLike<number>) => new THREE.Vector3(a[0], a[1], a[2]), eu = v(o.eu), ev = v(o.ev), up = v(o.dir);
  return new THREE.Matrix4().makeBasis(eu, up, ev).setPosition(up.clone().multiplyScalar(R + o.ground).addScaledVector(eu, x).addScaledVector(ev, z));
}
const BOX = new THREE.Sphere(new THREE.Vector3(), 260);
export function put(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, order = 0): THREE.Mesh {
  geo.boundingSphere ??= BOX.clone(); const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.renderOrder = order; g.add(m); return m;
}

// ---- Glass

/** Points and strips of a glass skin: its place, which way it faces, how high up it is from 0 to 1, and metres for its bars. */
export class Glazing {
  private p: number[] = []; private n: number[] = []; private k: number[] = []; private i: number[] = [];
  get empty() { return !this.i.length; }
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], ka: number, kc: number, u0 = 0, u1 = 1) {
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = d[0]! - a[0]!, vy = d[1]! - a[1]!, vz = d[2]! - a[2]!, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz), at = this.p.length / 3;
    if (l < 1e-4) return;
    for (const [q, h, u] of [[a, ka, u0], [b, ka, u1], [c, kc, u1], [d, kc, u0]] as const) { this.p.push(q[0]!, q[1]!, q[2]!); this.n.push(nx / l, ny / l, nz / l); this.k.push(h, u); }
    this.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2)); g.setIndex(this.i); return g; }
}
/** Panes that show what is behind them, throw back the sky at a slant and hold a glow after dark. `bar` is metres between bars, drawn only where the real ones are too far off to be. */
export function glass(w: Works, tint: Rgb, glow: Rgb, bar = 1.05, body = 0.16) {
  return w.shader(`attribute vec2 aK; varying vec3 vP, vN; varying vec2 vK;
    void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vN = normalMatrix * normal; vK = aK; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vP, vN; varying vec2 vK; uniform vec3 uTint, uGlow; uniform float uBar, uBody;
    void main() {
      #include <logdepthbuf_fragment>
      vec3 V = normalize(vP), N = normalize(vN); if (dot(N, V) > 0.0) N = -N; float d = length(vP), F = 0.05 + 0.95 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0);
      vec3 R = reflect(V, N), up = normalize(vP - uPC), E = sunAt(vP), sky = skyAt(vP, R) * 0.32, glint = E * 0.5 * pow(max(dot(R, uSunV), 0.0), 260.0);
      float far = smoothstep(150.0, 330.0, d), w = max(fwidth(vK.y / uBar), 0.001), line = clamp((0.045 - abs(fract(vK.y / uBar) - 0.5)) / w + 0.5, 0.0, 1.0) * far * (1.0 - smoothstep(0.35, 1.0, w));
      float a = clamp(uBody + 0.75 * F + 0.2 * far, 0.0, 0.92); vec3 c = uTint * (E * max(dot(up, uSunV), 0.0) * 0.07 + skyAt(vP, up) * 0.09) * uBody + sky * (F + 0.12 * far) + glint;
      c = mix(c, uTint * (E * max(dot(N, uSunV), 0.0) * 0.12 + 0.02), line * 0.8); a = mix(a, 0.95, line * 0.8);
      float haze = 0.75 + 0.5 * texture2D(uDetail, vP.xy * 0.0 + vec2(vK.y * 0.021, vK.x * 0.3)).r;
      c += uGlow * uNight * (1.15 - 0.9 * vK.x) * haze * (0.55 + 0.7 * far) * (0.5 + 0.8 * F);
      gl_FragColor = vec4(c, a);
    }`, { u: { uTint: { value: new THREE.Color(...tint) }, uGlow: { value: new THREE.Color(...glow) }, uBar: { value: bar }, uBody: { value: body } } });
}

// ---- Light in the air

/** Searchlights: each stands somewhere and swings about its own way. `tilt` from upright, `sway` how far, radians. */
export interface Lamp { x: number; y: number; z: number; c: Rgb; len: number; wide: number; tilt: number; sway: number; speed: number; turn: number; k?: number }
export function beams(g: THREE.Object3D, w: Works, list: readonly Lamp[], day = 0.0) {
  const q = new THREE.InstancedBufferGeometry(), f = (n: number, get: (l: Lamp) => number[]) => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(get)), n);
  q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = list.length;
  q.setAttribute('aA', f(4, (l) => [l.x, l.y, l.z, l.len])); q.setAttribute('aB', f(4, (l) => [l.tilt, l.sway, l.speed, l.turn])); q.setAttribute('aC', f(4, (l) => [l.c[0], l.c[1], l.c[2], l.wide])); q.setAttribute('aD', f(1, (l) => [l.k ?? 1])); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 900);
  const m = w.shader(`attribute vec4 aA, aB, aC; attribute float aD; varying vec2 vQ; varying vec3 vC;
    void main() {
      float t = uTime * aB.z + aB.w * 7.0, tilt = aB.x + aB.y * sin(t), az = aB.w + 0.8 * sin(t * 0.63 + aB.w * 3.0); vec3 d = vec3(sin(tilt) * cos(az), cos(tilt), sin(tilt) * sin(az));
      vec3 a = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, b = (modelViewMatrix * vec4(aA.xyz + d * aA.w, 1.0)).xyz; if (b.z > -1.0 && a.z < -1.0) b = mix(a, b, (a.z + 1.0) / (a.z - b.z)); if (a.z > -1.0 && b.z < -1.0) a = mix(b, a, (b.z + 1.0) / (b.z - a.z));
      float s = position.y; vec3 p = mix(a, b, s), side = normalize(cross(b - a, p)); vQ = vec2(position.x, s); vC = aC.rgb * aD; vec4 v = vec4(p + side * position.x * mix(0.5, aC.w, s), 1.0); gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying vec3 vC; uniform float uDay;
    void main() {
      #include <logdepthbuf_fragment>
      float k = exp(-vQ.x * vQ.x * 5.0) * pow(1.0 - vQ.y, 1.5) * (0.05 + 0.25 * exp(-vQ.y * 9.0)) * smoothstep(0.0, 0.01, vQ.y); gl_FragColor = vec4(vC * k * mix(uDay, 1.0, uNight), 0.0);
    }`, { add: true, u: { uDay: { value: day } } });
  return put(g, q, m, 3);
}
/** Lights that go somewhere: `path` is GLSL that turns a seed (vec4 aA, aB) and a time into `p`, `size` in metres and colour `c`. */
export function motes(g: THREE.Object3D, w: Works, a: readonly (readonly number[])[], b: readonly (readonly number[])[], path: string, o: { u?: Uni; day?: number; reach?: number; soft?: number } = {}) {
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = a.length;
  q.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a.flat()), 4)); q.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(b.flat()), 4)); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), o.reach ?? 260);
  const m = w.shader(`attribute vec4 aA, aB; varying vec2 vQ; varying vec3 vC; ${Object.keys(o.u ?? {}).map((k) => `uniform float ${k};`).join(' ')}
    float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      vec3 p = vec3(0.0), c = vec3(1.0); float size = 1.0, t = uTime; ${path}
      vec4 v = modelViewMatrix * vec4(p, 1.0); float least = -v.z * 0.0016, fade_ = min(1.0, size / max(least, 0.001)); vC = c * fade_ * fade_; v.xy += position.xy * max(size, least); vQ = position.xy; gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying vec3 vC; uniform float uDay;
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(vQ); if (r > 1.0) discard; float k = smoothstep(0.3, 0.12, r) * 1.4 + 0.45 * pow(1.0 - r, 2.5); gl_FragColor = vec4(vC * k * mix(uDay, 1.0, uNight), 0.0);
    }`, { add: true, u: { uDay: { value: o.day ?? 0.35 }, ...o.u } });
  return put(g, q, m, 3);
}

// ---- Steam and fire

/** Somewhere steam comes from: how wide a patch, how high it goes, how thick. */
export interface Vent { x: number; y: number; z: number; r: number; up: number; k: number }
export function steam(g: THREE.Object3D, w: Works, vents: readonly Vent[], each = 14, glow: Rgb = [1, 0.8, 0.6]) {
  const n = vents.length * each, a = new Float32Array(n * 4), b = new Float32Array(n * 4), q = new THREE.InstancedBufferGeometry();
  vents.forEach((v, i) => { for (let j = 0; j < each; j++) { const at = (i * each + j) * 4; a.set([v.x, v.y, v.z, v.r], at); b.set([j / each, (j * 0.618 + i * 0.37) % 1, v.up, v.k], at); } });
  q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = n; q.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); q.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); q.boundingSphere = BOX.clone();
  const m = w.shader(`attribute vec4 aA, aB; varying vec2 vQ; varying vec4 vK; varying vec3 vP; varying float vH; float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      float t = uTime * (0.05 + 0.03 * aB.y) * sqrt(12.0 / max(aB.z, 3.0)) + aB.x, f = fract(t), n = floor(t) + aB.y * 91.0, ang = 6.2832 * h(n), rr = aA.w * sqrt(h(n + 1.0)), hi = aB.z * pow(f, 0.8);
      vec3 p = aA.xyz + vec3(cos(ang) * rr + hi * 0.22 + sin(uTime * 0.3 + n) * 0.08 * hi, hi, sin(ang) * rr + hi * 0.1); float size = (0.35 * aA.w + 0.5) + hi * 0.3;
      float ro = n + uTime * 0.08 * (aB.y - 0.5), c = cos(ro), s = sin(ro); vec4 v = modelViewMatrix * vec4(p, 1.0); vQ = position.xy; vec2 off = mat2(c, s, -s, c) * position.xy * size; v.xy += off; vP = v.xyz; vH = (hi + dot(vec3(off, 0.0), normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) / (0.5 + 0.5 * size);
      vK = vec4(f, aB.y, aB.w * smoothstep(0.0, 0.12, f) * pow(1.0 - f, 1.3) * smoothstep(1.0, 6.0, -v.z), hi); gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying vec4 vK; varying vec3 vP; varying float vH; uniform vec3 uGlow;
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(vQ); if (r > 1.0 || vK.z < 0.003) discard; float n = texture2D(uDetail, vQ * 0.23 + vK.y * 3.1).r, m = texture2D(uDetail, vQ * 0.6 + vK.y * 7.7 + uTime * 0.01).r, a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.5 + (m - 0.5) * 0.5) * vK.z * smoothstep(0.0, 1.0, vH);
      vec3 up = normalize(vP - uPC), E = sunAt(vP), L = E * (0.1 + 0.32 * pow(max(dot(normalize(vP), uSunV), 0.0), 4.0)) * (0.7 + 0.6 * n) * smoothstep(-0.05, 0.1, dot(up, uSunV)) + skyAt(vP, up) * 0.3 + (uGlow * 0.5 + 0.3) * uNight * 0.13 * exp(-vK.w * 0.09); gl_FragColor = vec4(L * a, a);
    }`, { u: { uGlow: { value: new THREE.Color(...glow) } } });
  return put(g, q, m, 4);
}
/** Tongues of fire standing in bowls: place, breadth and height of each. */
export function flames(g: THREE.Object3D, w: Works, list: readonly { x: number; y: number; z: number; r: number; h: number }[], c: Rgb = [1, 0.42, 0.1]) {
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = list.length * 3; q.boundingSphere = BOX.clone();
  q.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [0, 1, 2].flatMap(() => [l.x, l.y, l.z, l.r]))), 4)); q.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l, i) => [0, 1, 2].flatMap((j) => [l.h * (1 - 0.18 * j), i * 0.37 + j * 0.29, j - 1]))), 3));
  const m = w.shader(`attribute vec4 aA; attribute vec3 aB; varying vec2 vQ; varying float vS;
    void main() { vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); vec3 up = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), s = normalize(cross(up, v.xyz)); v.xyz += s * (position.x * aA.w + aB.z * aA.w * 0.3) * 1.25 + up * position.y * aB.x; vQ = position.xy; vS = aB.y; gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vQ; varying float vS; uniform vec3 uC;
    void main() {
      #include <logdepthbuf_fragment>
      vec2 q = vQ; float n = texture2D(uDetail, vec2(q.x * 0.22 + vS, q.y * 0.34 - uTime * 0.62 + vS * 3.0)).r, m = texture2D(uDetail, vec2(q.x * 0.6 - vS, q.y * 0.8 - uTime * 1.15)).r; q.x += (n - 0.5) * 1.3 * q.y;
      float w = (1.0 - q.y) * (0.55 + 0.9 * sqrt(q.y + 0.02)), a = smoothstep(w, w * 0.35, abs(q.x) + (m - 0.5) * 0.5 * q.y) * smoothstep(1.0, 0.65, q.y + (n - 0.5) * 0.5) * smoothstep(0.0, 0.06, q.y), hot = clamp(1.4 - q.y * 1.5 - abs(q.x) * 0.8 + (m - 0.5), 0.0, 1.0);
      gl_FragColor = vec4(mix(uC, vec3(1.0, 0.8, 0.42), hot * 0.75) * a * mix(3.4, 2.4, uNight), a * 0.35);
    }`, { u: { uC: { value: new THREE.Color(...c) } } });
  return put(g, q, m, 4);
}

// ---- Lit water

/** Light moving in pools after dark: round ones, just over their water. */
export function shine(g: THREE.Object3D, w: Works, pools: readonly { x: number; y: number; z: number; r: number }[], c: Rgb, day = 0) {
  const p: number[] = [], k: number[] = [], ix: number[] = []; for (const b of pools) { const at = p.length / 3, n = 40; p.push(b.x, b.y, b.z); k.push(b.x, b.z, 0); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, x = b.x + Math.cos(a) * b.r, z = b.z + Math.sin(a) * b.r; p.push(x, b.y, z); k.push(x, z, 1); ix.push(at, at + 1 + i, at + 1 + ((i + 1) % n)); } }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('aK', new THREE.Float32BufferAttribute(k, 3)); q.setIndex(ix);
  return put(g, q, w.shader(`attribute vec3 aK; varying vec3 vK; varying float vD; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vK = aK; vD = -v.z; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vK; varying float vD; uniform vec3 uC; uniform float uDay;
    float net(vec2 p, float t) { float m = 1.0; for (int i = 0; i < 3; i++) { p = mat2(0.8, 0.6, -0.6, 0.8) * p * 1.31 + vec2(sin(p.y * 1.1 + t), cos(p.x * 1.2 - t * 0.8)) * 0.42; m = min(m, abs(sin(p.x) * cos(p.y))); } return m; }
    void main() {
      #include <logdepthbuf_fragment>
      float near = smoothstep(130.0, 25.0, vD), n = pow(1.0 - net(vK.xy * 0.95, uTime * 0.7), 9.0) * near, m = texture2D(uDetail, vK.xy / 23.0 + uTime * 0.004).r, rim = pow(vK.z, 7.0); gl_FragColor = vec4(uC * (0.09 + 0.2 * m + 0.55 * n + 0.55 * rim) * mix(uDay, 1.0, uNight), 0.0);
    }`, { add: true, u: { uC: { value: new THREE.Color(...c) }, uDay: { value: day } } }), 2);
}
