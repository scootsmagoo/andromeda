import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { KNOTS, LONG, STEP, stream, type Arm } from '../../game/wilds/undertow/course';
import { Floating } from '../stationkit';
import type { World } from '../world';

/**
 * The river itself. Its bends lie in a little texture, by knot, and one flat grid is bent to them on the card: only the part of the arm that can be seen is
 * ever drawn, and it is never built again. Everything that goes along with the water finds its place in the same way.
 */
const LOGV_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGV = '\n#include <logdepthbuf_vertex>\n', LOGF_PARS = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', LOGF = '\n#include <logdepthbuf_fragment>\n';
/** Rows of the texture: place and width, up and roughness, deep colour and hall, glow; the same four for the second branch; the quick water of both. */
const ROWS = 9;
export const PATH = /* glsl */ `
uniform highp sampler2D uPath;
vec4 knot(int i, int row) { return texelFetch(uPath, ivec2(clamp(i, 0, ${KNOTS - 1}), row), 0); }
void path(float s, int row, out vec3 c, out vec3 t, out vec3 r, out vec3 u, out float R, out float rough) {
  float k = clamp(s / ${STEP.toFixed(1)}, 0.0, ${(KNOTS - 1.001).toFixed(3)}), f = fract(k); int i = int(floor(k)); float f2 = f * f, f3 = f2 * f;
  vec4 a = knot(i - 1, row), b = knot(i, row), d = knot(i + 1, row), e = knot(i + 2, row), p = knot(i, row + 1), q = knot(i + 1, row + 1);
  c = a.xyz * (-0.5 * f3 + f2 - 0.5 * f) + b.xyz * (1.5 * f3 - 2.5 * f2 + 1.0) + d.xyz * (-1.5 * f3 + 2.0 * f2 + 0.5 * f) + e.xyz * (0.5 * f3 - 0.5 * f2);
  t = normalize(a.xyz * (-1.5 * f2 + 2.0 * f - 0.5) + b.xyz * (4.5 * f2 - 5.0 * f) + d.xyz * (-4.5 * f2 + 4.0 * f + 0.5) + e.xyz * (1.5 * f2 - f));
  c += t * (s < 0.0 ? s : s > ${LONG.toFixed(1)} ? s - ${LONG.toFixed(1)} : 0.0);
  u = mix(p.xyz, q.xyz, f); u = normalize(u - t * dot(u, t)); r = cross(t, u); R = mix(b.w, d.w, f); rough = mix(p.w, q.w, f);
}
vec4 hue(float s, int row) { float k = clamp(s / ${STEP.toFixed(1)}, 0.0, ${(KNOTS - 1.001).toFixed(3)}); int i = int(floor(k)); return mix(knot(i, row), knot(i + 1, row), fract(k)); }
`;
/** Threads of light in the water. */
const WATER = /* glsl */ `
uniform highp sampler3D uVol; uniform float uT;
vec2 spin(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float thread(float n, float k) { float q = (n - 0.5) * k; return exp(-q * q); }
`;

const WALL_V = /* glsl */ `${LOGV_PARS}
${PATH}
uniform int uRow; uniform vec4 uSpan; uniform vec3 uEye; uniform float uT, uOther, uStep; uniform vec2 uCap;
varying float vS, vIn, vRough, vHall, vFar, vApart; varying vec2 vCa; varying vec3 vDeep, vGlow, vV, vW;
void main() {
  float s = clamp(uSpan.x + position.y * uStep, uSpan.y, uSpan.z), a = position.x * 6.2831853, R, rough, Ro, ro2; vec3 c, t, r, u, co, to2, r2, u2;
  path(s, uRow, c, t, r, u, R, rough); vCa = vec2(cos(a), sin(a)); vec4 h = hue(s, uRow + 2); vHall = h.w; vDeep = h.rgb; vGlow = hue(s, uRow + 3).rgb; vRough = rough;
  float shut = (position.y < 0.5 ? uCap.x : position.y > uSpan.w - 0.5 ? uCap.y : 1.0);
  // It breathes, and in white water it heaves.
  float wave = 0.028 * sin(a * 3.0 + s * 0.0031 - uT * 1.1) + 0.02 * sin(a * 2.0 - s * 0.0053 + uT * 0.8) + rough * (0.05 * sin(a * 5.0 + s * 0.011 - uT * 4.0) + 0.04 * sin(a * 4.0 - s * 0.017 + uT * 5.3));
  vec3 p = c + (r * vCa.x + u * vCa.y) * R * (1.0 + wave) * shut;
  vIn = 1e5; vApart = 0.0; if (uOther >= 0.0) { path(s, int(uOther), co, to2, r2, u2, Ro, ro2); vApart = length(c - co); vec3 d = p - co; d -= to2 * dot(d, to2); vIn = length(d) - Ro * (1.0 + wave); }
  vS = s; vec3 v = p - uEye; vV = vec3(dot(v, r), dot(v, u), dot(v, t)) / max(R, 1.0); vW = mat3(modelMatrix) * v; vFar = length(v);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); ${LOGV}
}`;
const WALL_F = /* glsl */ `${LOGF_PARS}
${WATER}
uniform samplerCube uSky; uniform float uBright, uDim, uOther;
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 stars(vec3 d, float k) { vec3 q = d * k, id = floor(q), f = fract(q) - 0.5; float h = h31(id); return h > 0.93 ? mix(vec3(1.0, 0.72, 0.45), vec3(0.6, 0.78, 1.0), fract(h * 311.0)) * smoothstep(0.0, 0.36, 0.36 - length(f)) * (0.4 + 9.0 * pow(fract(h * 733.0), 5.0)) : vec3(0.0); }
varying float vS, vIn, vRough, vHall, vFar, vApart; varying vec2 vCa; varying vec3 vDeep, vGlow, vV, vW;
void main() {
  if (uOther >= 0.0 && vIn < -6.0) discard;
  ${LOGF}
  vec2 ca = normalize(vCa); vec3 d = normalize(vV); float s = vS, sw = s * 0.00042, face = clamp(dot(d.xy, ca), 0.0, 1.0);
  vec4 n0 = texture(uVol, vec3(spin(ca, sw) * 0.42, s / 11000.0 - uT * 0.035)); float w = (n0.b - 0.5) * 3.0;
  vec4 n1 = texture(uVol, vec3(spin(ca, sw * 1.6 + w * 0.34) * 0.95, s / 9000.0 - uT * 0.10 + w * 0.03)), n2 = texture(uVol, vec3(spin(ca, -sw + w * 0.25) * 2.3, s / 5200.0 - uT * 0.23));
  float a = thread(n1.b, 27.0), b = thread(n2.a, 21.0), body = smoothstep(0.40, 0.74, n0.r * 0.6 + n1.g * 0.4);
  vec3 accent = mix(vGlow.gbr, vec3(1.0, 0.95, 0.85), 0.35);
  vec3 col = vDeep * (0.4 + 1.6 * body) + vGlow * (0.05 * body + a * (0.16 + 0.95 * body * body) + 0.26 * b * body) + mix(vGlow, vec3(1.0), 0.5) * a * b * body * 1.3;
  // Deeper water behind the surface, seen through it, sliding by more slowly.
  float t = 0.55 / max(face, 0.13); vec2 q = ca + d.xy * t; float s2 = s + d.z * t * 480.0, l2 = length(q); vec2 cb = q / max(l2, 0.01);
  vec4 m1 = texture(uVol, vec3(spin(cb, sw * 0.7 + 2.0) * 0.8, s2 / 5200.0 - uT * 0.05)); float c = thread(m1.b, 24.0), gap = (1.0 - a) * (1.0 - 0.75 * body);
  col += (accent * 0.20 + vGlow * 0.10) * c * gap * m1.r * 1.2;
  // And behind that, the sky it runs through.
  vec3 sky = textureCube(uSky, normalize(vW)).rgb; vec2 cell = vec2(atan(ca.y, ca.x) * 46.0, s / 21.0); vec2 id = floor(cell), f = fract(cell) - 0.5; float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.547), star = step(0.985, h) * (1.0 - smoothstep(0.0, 0.34, length(f))) * (0.4 + 5.0 * fract(h * 713.0));
  col += (sky * (0.10 + 0.5 * vHall) + star * mix(vec3(1.0, 0.8, 0.6), vec3(0.6, 0.8, 1.0), fract(h * 97.0)) * (1.0 - smoothstep(1200.0, 5200.0, vFar))) * gap * (0.25 + 0.75 * vHall);
  if (vHall > 0.01) { float neb = smoothstep(0.50, 0.80, n0.r * 0.62 + n1.r * 0.38); vec3 out3 = normalize(vW); col = mix(col, vDeep * 0.10 + sky * 0.22 + (stars(out3, 84.0) + stars(out3.zxy, 41.0) * 1.6) * (1.0 - 0.6 * neb) + star * 0.8 + vGlow * (0.42 * neb * neb * neb + 0.30 * a * neb * neb) + accent * (0.20 * c * neb + 0.16 * smoothstep(0.5, 0.8, n1.g) * neb), vHall * 0.94); }
  // White water.
  if (vRough > 0.02) { float f1 = texture(uVol, vec3(ca * 2.7 + w * 0.12, s / 760.0 - uT * 0.95)).r, f2 = texture(uVol, vec3(ca * 6.0, s / 330.0 - uT * 1.7)).g, foam = smoothstep(0.55, 0.92, f1 * 0.75 + f2 * 0.45 + a * 0.16); col += mix(vGlow, vec3(1.0), 0.42) * foam * foam * vRough * 0.95; }
  // Where the two ways part the water piles up.
  if (uOther >= 0.0) col += mix(vGlow, vec3(1.0), 0.7) * 1.9 * exp(-max(vIn, 0.0) / 26.0) * step(-6.0, vIn) * smoothstep(120.0, 600.0, vApart);
  float reach = mix(5600.0, 13000.0, vHall), k = 0.88 - 0.88 * exp(-vFar * vFar / (reach * reach)); col = mix(col, mix(vGlow * 0.52 + vec3(0.05), vDeep * 0.9 + vGlow * 0.05, vHall), k * (1.0 - 0.7 * vHall));
  gl_FragColor = vec4(min(col * uBright, vec3(12.0)) * uDim, 1.0);
}`;

const VEIL_V = /* glsl */ `${LOGV_PARS}
${PATH}
attribute vec4 aA; attribute vec4 aB; uniform vec4 uSpan; uniform vec3 uEye; uniform float uT, uStep, uFrom; uniform int uRow; uniform float uAlt;
varying vec2 vQ; varying vec3 vC; varying float vK, vS;
void main() {
  float s = clamp(uSpan.x + position.y * uStep, uSpan.y, uSpan.z), R, rough; vec3 c, t, r, u, p, side; path(s, uRow, c, t, r, u, R, rough); vec4 gl = hue(s, uRow + 3); float hall = hue(s, uRow + 2).w; vS = s;
  #ifdef LINE
    vec4 l = hue(s, 8); vec2 q = uAlt > 0.5 ? l.zw : l.xy; float turn = aA.x + s * 0.0006; p = c + r * q.x + u * q.y; vec3 to = normalize(p - uEye); side = normalize(cross(t, to) + r * 0.001); p += (r * cos(turn + uT * 0.6) + u * sin(turn + uT * 0.6)) * aA.y; p += side * position.x * aA.z; vC = mix(gl.rgb, vec3(1.0, 0.96, 0.82), 0.72) * aA.w;
  #else
    float a = aA.x + aA.y * s + 0.55 * sin(s * 0.0006 + aB.x + uT * 0.21), k = aA.z + 0.13 * sin(s * 0.0009 + aB.y - uT * 0.3); vec3 o = r * cos(a) + u * sin(a), e = u * cos(a) - r * sin(a); float RR = min(R, 900.0 + 0.35 * R);
    p = c + o * RR * k; side = normalize(e + o * 0.8 * sin(s * 0.0013 + aB.x)); p += side * position.x * aA.w * (0.6 + 0.4 * sin(s * 0.0021 + aB.y)) * (RR / 520.0); vC = mix(gl.rgb, mix(gl.gbr, vec3(1.0), 0.4), aB.z) * (1.15 + 0.8 * rough) * (1.0 - 0.45 * hall);
  #endif
  float far = length(p - uEye); vK = smoothstep(${'NEARK'}) * (1.0 - smoothstep(5200.0, 9500.0, far)) * smoothstep(uSpan.y - 1.0, uSpan.y + 900.0, s) * (1.0 - smoothstep(uSpan.z - 900.0, uSpan.z + 1.0, s)); vQ = vec2(position.x, aB.w);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); ${LOGV}
}`;
const VEIL_F = /* glsl */ `${LOGF_PARS}
${WATER}
varying vec2 vQ; varying vec3 vC; varying float vK, vS; uniform float uBright, uDim, uLit;
void main() { ${LOGF}
  float e = 1.0 - vQ.x * vQ.x;
  #ifdef LINE
    float beat = fract(vS / 420.0 - uT * 2.6), run = 0.38 + 0.62 * smoothstep(0.0, 0.12, beat) * (1.0 - smoothstep(0.12, 0.75, beat)); float k = (pow(max(e, 0.0), 5.0) * 1.5 + e * e * 0.25) * run * (0.55 + 0.9 * uLit);
  #else
    vec4 n = texture(uVol, vec3(vQ.x * 0.22 + vQ.y, vS / 1900.0 - uT * 0.24, vQ.y * 3.1)); float k = e * e * (0.10 + 0.75 * thread(n.b, 9.0) + 0.5 * thread(n.a, 14.0)) * smoothstep(0.28, 0.6, n.r);
  #endif
  gl_FragColor = vec4(min(vC * k * vK * uBright * uDim, vec3(8.0)), 1.0);
}`;

const MOTE_V = /* glsl */ `${LOGV_PARS}
${PATH}
attribute vec4 aA; uniform vec3 uEye; uniform float uShift, uFrom, uDir, uLen; uniform int uRow; varying vec2 vQ; varying vec3 vC;
void main() {
  float s = uFrom + uDir * (mod(aA.x * 4200.0 - uShift, 4200.0) - 500.0), R, rough; vec3 c, t, r, u; path(s, uRow, c, t, r, u, R, rough); float a = aA.y * 6.2831853, k = sqrt(aA.z) * min(R, 1500.0) * 0.96;
  vec3 p = c + (r * cos(a) + u * sin(a)) * k, to = p - uEye; float far = length(to); vec3 side = cross(t, to / max(far, 1.0)); side /= max(length(side), 0.05); float w = (0.5 + 1.1 * aA.w) * (1.0 + far * 0.0011);
  p += side * position.x * w + t * position.y * (uLen * (0.5 + aA.w) + w); vQ = position.xy; vC = mix(hue(s, uRow + 3).rgb, vec3(1.0), 0.55) * (1.0 - smoothstep(2200.0, 3700.0, far)) * smoothstep(25.0, 130.0, far) * (0.25 + 1.3 * aA.w * aA.w) * (s < 40.0 || s > ${(LONG - 40).toFixed(1)} ? 0.0 : 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); ${LOGV}
}`;
const MOTE_F = /* glsl */ `${LOGF_PARS}
varying vec2 vQ; varying vec3 vC; uniform float uDim; void main() { ${LOGF} float e = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vC * e * uDim, 1.0); }`;

const GLINT_V = /* glsl */ `${LOGV_PARS}
attribute vec4 aA; uniform vec3 uEye; uniform float uT; varying vec2 vQ; varying float vK;
void main() { vec4 m = modelViewMatrix * vec4(aA.xyz, 1.0); float far = length(m.xyz), size = 42.0 + far * 0.022; vQ = position.xy; vK = aA.w * (1.0 - smoothstep(4200.0, 6800.0, far)); if (vK <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float a = uT * 1.3 + aA.x; vec2 q = position.xy * size; m.xy += vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y); gl_Position = projectionMatrix * m; ${LOGV} }`;
const GLINT_F = /* glsl */ `${LOGF_PARS}
varying vec2 vQ; varying float vK; uniform float uT, uDim;
void main() { ${LOGF} vec2 q = abs(vQ); float r = length(vQ); if (r > 1.0) discard; float star = 0.018 / (q.x * q.y * 9.0 + 0.012 + r * r * 0.35) - 0.045, core = exp(-r * r * 38.0), dia = (1.0 - smoothstep(0.25, 0.30, q.x + q.y));
  vec3 c = vec3(1.0, 0.70, 0.20) * (max(star, 0.0) * (1.0 - r) * 7.0 + 0.5 * (1.0 - r) * (1.0 - r)) + vec3(1.0, 0.92, 0.66) * (core * 4.0 + dia * 1.2); gl_FragColor = vec4(c * vK * uDim, 1.0); }`;

export interface TubeLook { /** Metres along the arm the view is at, and which way it is going. */ s: number; dir: 1 | -1; alt: boolean; time: number; /** How fast the ship goes and the water with it. */ speed: number; /** 0 to 1, in the quick water. */ lit: number; dim: number }

export class Tube {
  readonly group: Floating; readonly origin = new THREE.Vector3(); readonly quat: THREE.Quaternion;
  arm!: Arm; private tex: THREE.DataTexture; private data = new Float32Array(KNOTS * ROWS * 4); private bin: { dispose(): void }[] = []; private u: Record<string, THREE.IUniform>;
  private walls: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = []; private veils: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[] = []; private lines: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[] = []; private motes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private glints: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private glintA: THREE.InstancedBufferAttribute;
  private readonly rows: number; private readonly gap = 60; private shift = 0;
  constructor(private world: World) {
    const lean = world.least || world.quality === 'low', across = lean ? 44 : 72; this.rows = lean ? 230 : 300; this.group = new Floating(world, this.origin); this.quat = this.group.quaternion;
    const keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; };
    this.tex = keep(new THREE.DataTexture(this.data, KNOTS, ROWS, THREE.RGBAFormat, THREE.FloatType)); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.u = { uPath: { value: this.tex }, uVol: { value: world.tex.volume }, uSky: { value: world.sky.cube.texture }, uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uBright: { value: 1 }, uDim: { value: 1 }, uLit: { value: 0 } };
    const grid = (nx: number, ny: number, wrap: boolean) => { const p: number[] = [], i: number[] = []; for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) p.push(wrap ? x / nx : (x / nx) * 2 - 1, y, 0); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const o = y * (nx + 1) + x; i.push(o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1); } return { p, i }; };
    const wall = keep(new THREE.BufferGeometry()), g0 = grid(across, this.rows, true); wall.setAttribute('position', new THREE.Float32BufferAttribute(g0.p, 3)); wall.setIndex(g0.i);
    const add = <G extends THREE.BufferGeometry>(g: G, m: THREE.ShaderMaterial, order: number) => { const o = new THREE.Mesh(g, keep(m)); o.frustumCulled = false; o.renderOrder = order; this.group.add(o); return o; };
    const own = () => ({ uSpan: { value: new THREE.Vector4() }, uStep: { value: this.gap }, uCap: { value: new THREE.Vector2(1, 1) } });
    for (const row of [0, 4]) this.walls.push(add(wall, new THREE.ShaderMaterial({ uniforms: { ...this.u, ...own(), uRow: { value: row }, uOther: { value: -1 } }, vertexShader: WALL_V, fragmentShader: WALL_F, side: THREE.DoubleSide }), 0));
    const glow = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide } as const, g = new Rng(0x7e11);
    const strip = (ny: number, a: number[], b: number[]) => { const q = keep(new THREE.InstancedBufferGeometry()), G = grid(2, ny, false); q.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); q.setIndex(G.i); q.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); q.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); q.instanceCount = a.length / 4; return q; };
    const va: number[] = [], vb: number[] = [], n = lean ? 7 : 13; for (let i = 0; i < n; i++) { va.push((i / n) * TAU + g.range(-0.3, 0.3), g.range(0.0002, 0.0005) * (i % 4 ? 1 : -1), g.range(0.56, 0.84), g.range(55, 135)); vb.push(g.range(0, TAU), g.range(0, TAU), i % 3 ? 0 : 0.85, g.next() * 7); }
    const veil = strip(150, va, vb), line = strip(150, [0, 0, 46, 1.5, 2.1, 30, 11, 1.2, 4.2, 30, 11, 1.2], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    for (const row of [0, 4]) for (const L of [false, true]) { const m = add(L ? line : veil, new THREE.ShaderMaterial({ ...glow, defines: L ? { LINE: '1' } : {}, uniforms: { ...this.u, ...own(), uStep: { value: 70 }, uRow: { value: row }, uAlt: { value: row ? 1 : 0 } }, vertexShader: VEIL_V.replace('NEARK', L ? '60.0, 420.0, far' : '500.0, 1900.0, far'), fragmentShader: VEIL_F }), L ? 4 : 3); (L ? this.lines : this.veils).push(m); }
    const quad = (attr: Float32Array) => { const q = keep(new THREE.InstancedBufferGeometry()); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('aA', new THREE.InstancedBufferAttribute(attr, 4)); return q; };
    const N = lean ? 260 : 620, ma = new Float32Array(N * 4); for (let i = 0; i < ma.length; i++) ma[i] = g.next();
    this.motes = add(quad(ma), new THREE.ShaderMaterial({ ...glow, uniforms: { ...this.u, uShift: { value: 0 }, uFrom: { value: 0 }, uDir: { value: 1 }, uLen: { value: 20 }, uRow: { value: 0 } }, vertexShader: MOTE_V, fragmentShader: MOTE_F }), 5);
    const gg = quad(new Float32Array(160 * 4)); this.glintA = gg.getAttribute('aA') as THREE.InstancedBufferAttribute; this.glintA.setUsage(THREE.DynamicDrawUsage); this.glints = add(gg, new THREE.ShaderMaterial({ ...glow, uniforms: this.u, vertexShader: GLINT_V, fragmentShader: GLINT_F }), 6);
    // The camera is put in its place after everything else has been brought up to date, so where the eye is gets asked at the last moment.
    const inv = new THREE.Quaternion(), eye = this.u.uEye!.value as THREE.Vector3; this.motes.onBeforeRender = this.walls[0]!.onBeforeRender = this.walls[1]!.onBeforeRender = () => { eye.copy(world.camPos).sub(this.origin).applyQuaternion(inv.copy(this.quat).invert()); };
    world.scene.add(this.group); this.group.visible = false;
  }
  /** Drawn without a dot to show for it, so that the card has it all ready. */
  rest() { this.group.visible = true; this.u.uDim!.value = 0; for (const w of [...this.walls, ...this.veils, ...this.lines]) { w.visible = true; (w.material.uniforms.uSpan!.value as THREE.Vector4).set(0, 0, 0, 1); } this.glints.geometry.instanceCount = 1; }
  /** Fills the texture with another arm. A millisecond or so. */
  load(A: Arm) {
    this.arm = A; const d = this.data, q = { x: 0, y: 0 };
    for (const [T, row] of [[A.main, 0], [A.alt, 4]] as const) for (let i = 0; i < KNOTS; i++) {
      const j = i * 3; let o = (row * KNOTS + i) * 4; d[o] = T.c[j]!; d[o + 1] = T.c[j + 1]!; d[o + 2] = T.c[j + 2]!; d[o + 3] = T.r[i]!; o += KNOTS * 4; d[o] = T.u[j]!; d[o + 1] = T.u[j + 1]!; d[o + 2] = T.u[j + 2]!; d[o + 3] = T.rough[i]!;
      o += KNOTS * 4; d[o] = T.deep[j]!; d[o + 1] = T.deep[j + 1]!; d[o + 2] = T.deep[j + 2]!; d[o + 3] = T.hall[i]!; o += KNOTS * 4; d[o] = T.glow[j]!; d[o + 1] = T.glow[j + 1]!; d[o + 2] = T.glow[j + 2]!; d[o + 3] = 0;
    }
    for (let i = 0; i < KNOTS; i++) { const o = (8 * KNOTS + i) * 4; stream(A, false, i * STEP, q); d[o] = q.x; d[o + 1] = q.y; stream(A, true, i * STEP, q); d[o + 2] = q.x; d[o + 3] = q.y; }
    this.tex.needsUpdate = true;
  }
  /** Where they all are, arm axes, and which are still there. */
  setGlints(at: Float32Array, n: number) { (this.glintA.array as Float32Array).set(at.subarray(0, Math.min(at.length, 640))); this.glintA.needsUpdate = true; this.glints.geometry.instanceCount = Math.min(n, 160); }
  update(dt: number, L: TubeLook) {
    const u = this.u, F = this.arm.fork; u.uT!.value = L.time % 1800; u.uDim!.value = L.dim; u.uLit!.value = L.lit; u.uSky!.value = this.world.sky.cube.texture;
    const span = (rows: number, gap: number, back: number) => Math.floor((L.dir > 0 ? L.s - back : L.s + back - rows * gap) / gap) * gap, W = this.rows * this.gap, s0 = span(this.rows, this.gap, 2700), near = s0 < F.b && s0 + W > F.a;
    this.walls.forEach((w, i) => {
      const m = w.material.uniforms, lo = i ? F.a : 0, hi = i ? F.b : LONG; w.visible = !i || near; (m.uSpan!.value as THREE.Vector4).set(s0, lo, hi, this.rows); m.uOther!.value = near ? (i ? 0 : 4) : -1;
      // Closed off where it is lost in the glow, open where it really ends.
      (m.uCap!.value as THREE.Vector2).set(s0 > lo ? 0 : 1, s0 + W < hi ? 0 : 1);
    });
    const v0 = span(150, 70, 900); for (const list of [this.veils, this.lines]) list.forEach((w, i) => { const lo = i ? F.a : 0, hi = i ? F.b : LONG; w.visible = v0 < hi && v0 + 150 * 70 > lo && (!i || near); (w.material.uniforms.uSpan!.value as THREE.Vector4).set(v0, lo, hi, 150); });
    this.shift = (this.shift + L.speed * 0.62 * dt) % 4200; const m = this.motes.material.uniforms; m.uShift!.value = this.shift; m.uFrom!.value = L.s; m.uDir!.value = L.dir; m.uLen!.value = clamp(L.speed * 0.011, 2, 60); m.uRow!.value = L.alt ? 4 : 0;
  }
  set visible(v: boolean) { this.group.visible = v; }
  get visible() { return this.group.visible; }
  dispose() { this.world.scene.remove(this.group); for (const b of this.bin) b.dispose(); }
}
export const rgb = (a: Float32Array, i: number, o: Rgb = [0, 0, 0]): Rgb => { o[0] = a[i * 3]!; o[1] = a[i * 3 + 1]!; o[2] = a[i * 3 + 2]!; return o; };
