import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { H, ROSE } from '../../game/strange/house/plan';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { ROSE_GLSL } from './house-kit';

/** Six skies, and what hangs in the air between them. */
const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export interface Hour { /** Overhead, and round the edge. */ top: Rgb; low: Rgb; cloud: Rgb; /** How much cloud, 0 to 1; how many stars. */ much: number; stars: number; /** The sun, or what does instead of one. */ sun: Rgb; /** What comes in at the window, and what is about on that floor whatever the window does. */ in: Rgb; fill: Rgb }
export const HOURS: readonly Hour[] = [
  { top: [0.28, 0.62, 0.72], low: [0.95, 1.05, 0.8], cloud: [1.3, 1.25, 1.05], much: 0.55, stars: 0, sun: [11, 9.6, 6.2], in: [1.0, 1.2, 0.95], fill: [0.26, 0.325, 0.24] },
  { top: [0.42, 0.3, 0.6], low: [1.5, 0.62, 0.55], cloud: [1.5, 0.75, 0.7], much: 0.5, stars: 0.15, sun: [11, 5.2, 4.4], in: [1.25, 0.72, 0.8], fill: [0.351, 0.215, 0.227] },
  { top: [0.16, 0.45, 1.05], low: [0.7, 0.95, 1.15], cloud: [1.6, 1.6, 1.5], much: 0.35, stars: 0, sun: [13, 11.4, 7], in: [1.3, 1.25, 0.95], fill: [0.377, 0.332, 0.215] },
  { top: [0.008, 0.016, 0.06], low: [0.035, 0.07, 0.2], cloud: [0.06, 0.09, 0.2], much: 0.3, stars: 1, sun: [1.7, 2.6, 5.0], in: [0.24, 0.38, 0.95], fill: [0.091, 0.13, 0.286] },
  { top: [0.34, 0.16, 0.34], low: [1.9, 0.62, 0.12], cloud: [1.9, 0.6, 0.2], much: 0.6, stars: 0.05, sun: [12, 5, 1.5], in: [1.4, 0.72, 0.28], fill: [0.364, 0.202, 0.104] },
  { top: [0.13, 0.12, 0.2], low: [0.42, 0.38, 0.6], cloud: [0.36, 0.33, 0.5], much: 1, stars: 0, sun: [3.0, 2.7, 4.6], in: [0.55, 0.5, 0.85], fill: [0.221, 0.189, 0.325] },
];
const arr = (n: 'top' | 'low' | 'cloud') => HOURS.map((h) => new THREE.Color(...h[n]));
/** What there is outside the windows: look out of any of them and it is the hour of whoever lives across from it. For `Heaven`. `uOut[i]` is the way out of window i. */
export const SKY = {
  uniforms: (out: THREE.Vector3[], sun: THREE.Vector3[]) => ({ uOut: { value: out }, uSun: { value: sun }, uTop: { value: arr('top') }, uLow: { value: arr('low') }, uCl: { value: arr('cloud') }, uSunC: { value: HOURS.map((h) => new THREE.Color(...h.sun)) }, uAir: { value: HOURS.map((h) => new THREE.Vector2(h.much, h.stars)) } }),
  pars: /* glsl */ `uniform vec3 uOut[6], uSun[6], uTop[6], uLow[6], uCl[6], uSunC[6]; uniform vec2 uAir[6];
    float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float lump(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0); return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }`,
  frag: /* glsl */ `int k = 0; float m = -1.0; for (int i = 0; i < 6; i++) { float a = dot(d, uOut[i]); if (a > m) { m = a; k = i; } }
    vec3 c = vec3(0.0); for (int i = 0; i < 6; i++) { if (i != k) continue; float e = smoothstep(0.55, 0.98, m); c = mix(uLow[i], uTop[i], e); vec3 q = d * 5.0 + uOut[i] * 7.0 + vec3(uT * 0.012, 0.0, uT * 0.007); float n = lump(q) * 0.5 + lump(q * 2.1) * 0.3 + lump(q * 4.3) * 0.2, o = smoothstep(0.62 - uAir[i].x * 0.36, 0.82 - uAir[i].x * 0.2, n); vec3 s = d * 130.0; float st = step(0.985, h3(floor(s))) * smoothstep(0.5, 0.1, length(fract(s) - 0.5)); c += vec3(st * 2.2) * uAir[i].y; c = mix(c, uCl[i] * (0.55 + 0.75 * smoothstep(0.35, 0.8, n)), o * 0.85); float g = dot(d, uSun[i]); c += uSunC[i] * (0.012 * smoothstep(0.93, 1.0, g) + 0.05 * smoothstep(0.985, 1.0, g) + smoothstep(0.9988, 0.9992, g) * 1.3); }
    return c;`,
};

/** A shaft of light from each round window, with the shape of the window all the way down it. Unit axes: y up the shaft's floor, sheared to where the sun is. */
export function shafts(world: World, k: number, m: THREE.Matrix4, sun: THREE.Vector3, eye: THREE.IUniform, gain: THREE.IUniform): THREE.Mesh {
  const sx = sun.x / sun.y, sz = sun.z / sun.y, g = new THREE.CylinderGeometry(ROSE, ROSE, H * 2, 32, 1, false), p = g.attributes.position!; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + (y - H) * sx); p.setZ(i, p.getZ(i) + (y - H) * sz); }
  const c = HOURS[k]!.sun, inv = m.clone().invert(), o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...world.pipe.depthUniforms, uShear: { value: new THREE.Vector2(sx, sz) }, uCol: { value: new THREE.Color(...c).multiplyScalar(k === 3 ? 0.0042 : 0.0026) }, uEye: eye, uInv: { value: inv }, uGain: gain }, ...ADD, side: m.determinant() < 0 ? THREE.FrontSide : THREE.BackSide,
    vertexShader: /* glsl */ `varying vec3 vL; varying float vW; void main() { vL = position; vec4 q = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vW = q.w; gl_Position = q; }`,
    fragmentShader: /* glsl */ `varying vec3 vL; varying float vW; uniform vec2 uShear, uRes; uniform vec3 uCol, uEye; uniform mat4 uInv; uniform float uGain; ${DEPTH_GLSL} ${ROSE_GLSL}
      void main() {
        vec3 e = (uInv * vec4(uEye, 1.0)).xyz, v = vL - e; float far = length(v); if (far < 0.01) discard;
        // How much of the way to the back of it there is before something solid.
        float stop = min(1.0, viewDepth(gl_FragCoord.xy / uRes) / max(vW, 0.01)); vec2 a = e.xz - uShear * (e.y - 22.0), b = v.xz - uShear * v.y; float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 27.04, D = B * B - A * C, t0 = 0.0; if (C > 0.0) { if (D <= 0.0 || A < 1e-6) discard; t0 = (-B - sqrt(D)) / A; } if (t0 >= stop) discard; t0 = max(t0, 0.0);
        if (abs(v.y) > 1e-4) { float y0 = (22.0 - e.y) / v.y, y1 = (-22.0 - e.y) / v.y; t0 = max(t0, min(y0, y1)); stop = min(stop, max(y0, y1)); } if (t0 >= stop) discard;
        float s = 0.0, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); for (int i = 0; i < 14; i++) { float t = mix(t0, stop, (float(i) + j) / 14.0); vec2 q = a + b * t; s += roseAt(q) * (0.45 + 0.55 * clamp((e.y + v.y * t + 22.0) / 44.0, 0.0, 1.0)); }
        gl_FragColor = vec4(uCol * (uGain * s / 14.0 * min((stop - t0) * far, 24.0)), 1.0); }`,
  })); o.matrixAutoUpdate = false; o.matrix.copy(m); o.frustumCulled = false; return o;
}

/** Soft things that drift: smoke, spray, sparks. Each is a place, a size and a colour. */
export class Puffs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; n = 0; private a: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute;
  constructor(world: World, readonly cap: number) {
    const g = quad(); g.setAttribute('aA', (this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage))); g.setAttribute('aC', (this.c = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage))); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms }, ...ADD, vertexShader: `attribute vec4 aA, aC; varying vec2 vQ; varying vec4 vC; varying float vW; void main() { vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); vQ = position.xy; vC = aC; vW = -v.z; v.xy += position.xy * aA.w; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vQ; varying vec4 vC; varying float vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float s = vC.w > 0.5 ? exp(-r * 7.0) + exp(-r * 80.0) * 3.0 : (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vC.rgb * s * clamp((viewDepth(gl_FragCoord.xy / uRes) - vW) * 2.0 + 0.2, 0.0, 1.0) * clamp(vW - 0.4, 0.0, 1.0), 1.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  clear() { this.n = 0; }
  /** `spark` for a point of light and not a cloud. */
  add(x: number, y: number, z: number, r: number, c: Rgb, k = 1, spark = false) { if (this.n >= this.cap) return; const i = this.n++ * 4; this.a.array.set([x, y, z, r], i); this.c.array.set([c[0] * k, c[1] * k, c[2] * k, spark ? 1 : 0], i); }
  done() { this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.c.needsUpdate = true; this.mesh.visible = this.n > 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Water, going whichever way it has been told: a rope of it one metre long down -y, to be stretched. And rain, by the thread. */
export function rope(world: World, t: THREE.IUniform): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(new THREE.CylinderGeometry(0.2, 0.34, 1, 14, 24, true).translate(0, -0.5, 0), new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, uT: t, uLong: { value: 20 } }, ...ADD, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; varying float vW, vF; uniform float uT, uLong; void main() { vec3 p = position; float d = -p.y * uLong; p.xz *= 1.0 + 0.16 * sin(d * 1.7 - uT * 14.0) + 0.1 * sin(d * 4.1 - uT * 23.0 + p.x * 9.0); vU = vec2(uv.x, d); vec4 q = projectionMatrix * modelViewMatrix * vec4(p, 1.0); vW = q.w; vF = abs(normalize(normalMatrix * normal).z); gl_Position = q; }`,
    fragmentShader: `varying vec2 vU; varying float vW, vF; uniform float uT; uniform vec2 uRes; ${DEPTH_GLSL} float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0)), f.x), f.y); } void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW - 0.05) discard; float s = n(vec2(vU.x * 14.0, vU.y * 0.7 - uT * 9.0)) * 0.6 + n(vec2(vU.x * 31.0, vU.y * 1.9 - uT * 14.0)) * 0.4; gl_FragColor = vec4(vec3(0.5, 0.66, 0.72) * (smoothstep(0.35, 0.8, s) * 0.55 + 0.09 + 0.25 * (1.0 - vF)), 1.0); }` }));
  m.frustumCulled = false; return m;
}
/** `m` puts it the right way up for the floor it falls on. */
export function rain(world: World, m: THREE.Matrix4, t: THREE.IUniform, n = 260): THREE.Mesh {
  const g = quad(), r = new Rng(77), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const q = r.range(0, 6.283), d = ROSE * 0.97 * Math.sqrt(r.next()); a.set([Math.cos(q) * d, Math.sin(q) * d, r.next(), r.range(0.8, 1.2)], i * 4); } g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, uT: t }, ...ADD, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aA; varying float vA, vW; uniform float uT; void main() { float f = fract(aA.z + uT * 0.34 * aA.w), y = 22.0 - 44.0 * f; vec4 v = modelViewMatrix * vec4(aA.x, y + position.y * 0.55, aA.y, 1.0); vec3 up = normalize(mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0)), s = cross(up, v.xyz); float l = length(s); v.xyz += (l > 1e-4 ? s / l : vec3(1.0, 0.0, 0.0)) * position.x * 0.012; vA = 1.0 - abs(position.y); vec4 q = projectionMatrix * v; vW = q.w; gl_Position = q; }`,
    fragmentShader: `varying float vA, vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; gl_FragColor = vec4(vec3(0.3, 0.3, 0.42) * vA, 1.0); }` })); o.matrixAutoUpdate = false; o.matrix.copy(m); o.frustumCulled = false; return o;
}
/** The glass in the floor: a sheen and a little of the lead, nothing you could fall through. */
export function glass(world: World, m: THREE.Matrix4, k: number): THREE.Mesh {
  const h = HOURS[k]!, o = new THREE.Mesh(new THREE.CircleGeometry(ROSE, 40).rotateX(-Math.PI / 2).translate(0, -H - 0.02, 0), new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, uCol: { value: new THREE.Color(...h.low) } }, ...ADD, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vV, vN; varying vec2 vQ; varying float vW; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; vN = mat3(modelViewMatrix) * normal; vQ = position.xz; vec4 q = projectionMatrix * v; vW = q.w; gl_Position = q; }`,
    fragmentShader: `varying vec3 vV, vN; varying vec2 vQ; varying float vW; uniform vec3 uCol; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW - 0.01) discard; float f = 1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0); f = f * f * f; gl_FragColor = vec4(uCol * (0.02 + 0.45 * f), 1.0); }` })); o.matrixAutoUpdate = false; o.matrix.copy(m); return o;
}
