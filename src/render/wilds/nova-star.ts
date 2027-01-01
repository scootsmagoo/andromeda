import * as THREE from 'three';
import { TAU, clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

/**
 * The old star, 20 km across. Three things: its ground, which boils; the fire that stands round it; and the arches that stand up out of it and snap.
 * Everything is in metres from its middle, in its own axes; the shaders count in kilometres.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const SPOTS = 9, LOOPS = 14;

/**
 * Cells, tiling: how far to the nearest middle, and how far from the seam between two. A slice through them that moves makes granules swell up, jostle and
 * go under, which is what they do. Made a sheet at a time.
 */
export class Cells {
  readonly tex: THREE.Data3DTexture; private data: Uint8Array<ArrayBuffer>; private k = 0; private pts: Float32Array; ready = false;
  constructor(private S = 64, private C = 8) {
    const r = new Rng(0x6e6f7661); this.pts = Float32Array.from({ length: C ** 3 * 3 }, () => r.range(0.08, 0.92)); this.data = new Uint8Array(S ** 3 * 2);
    const t = (this.tex = new THREE.Data3DTexture(this.data, S, S, S)); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1;
  }
  /** One sheet more. True when there are no more. */
  build(): boolean {
    if (this.ready) return true; const { S, C, pts, data } = this, z = ((this.k + 0.5) / S) * C, cz = Math.floor(z), near = new Float64Array(81); let o = this.k * S * S * 2;
    for (let j = 0; j < S; j++) { const y = ((j + 0.5) / S) * C, cy = Math.floor(y); let held = -1; for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S) * C, cx = Math.floor(x); if (cx !== held) { held = cx; for (let n = 0; n < 27; n++) { const a = cx + (n % 3) - 1, b = cy + (((n / 3) | 0) % 3) - 1, c = cz + ((n / 9) | 0) - 1, q = (((c + C) % C) * C * C + ((b + C) % C) * C + ((a + C) % C)) * 3; near[n * 3] = a + pts[q]!; near[n * 3 + 1] = b + pts[q + 1]!; near[n * 3 + 2] = c + pts[q + 2]!; } }
      let f1 = 9, f2 = 9; for (let n = 0; n < 81; n += 3) { const dx = near[n]! - x, dy = near[n + 1]! - y, dz = near[n + 2]! - z, d = dx * dx + dy * dy + dz * dz; if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
      f1 = Math.sqrt(f1); f2 = Math.sqrt(f2); data[o++] = clamp(f1, 0, 1) * 255; data[o++] = clamp((f2 - f1) * 1.6, 0, 1) * 255;
    } }
    if (++this.k < S) return false; this.tex.needsUpdate = true; return (this.ready = true);
  }
  dispose() { this.tex.dispose(); }
}

/** What the three of them, and whoever else wants its light, look at. */
export interface StarU { [k: string]: THREE.IUniform; uTime: { value: number }; /** 0 well, 1 about to go. */ uAge: { value: number }; /** 0 to 1 and gone again, with every beat. */ uBeat: { value: number }; /** How big it is just now, against how big it ought to be. */ uSize: { value: number }; /** Where on it something is about to happen, and how near that is. */ uSore: { value: THREE.Vector4 }; uSpot: { value: THREE.Vector4[] }; uRing: { value: THREE.Vector4 }; /** How much of its light there is at all. */ uLive: { value: number } }

const HEAT = /* glsl */ `
vec3 heat(float t) { return vec3(1.0, 0.035, 0.004) * smoothstep(0.0, 0.45, t) * 0.75 + vec3(1.0, 0.24, 0.018) * smoothstep(0.24, 0.8, t) * 1.5 + vec3(1.0, 0.62, 0.2) * smoothstep(0.66, 1.2, t) * 2.3 + vec3(1.0, 0.92, 0.8) * smoothstep(1.1, 2.0, t) * 5.0; }`;

const GROUND_V = /* glsl */ `
uniform float uTime, uAge, uBeat, uSize; uniform highp sampler3D uVol; varying vec3 vN, vP; varying float vUp;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vec3 n = normalize(position); float a = textureLod(uVol, n * 0.31 + vec3(0.0, uTime * 0.004, 0.0), 0.0).b - 0.5, b = textureLod(uVol, n * 0.83 - vec3(uTime * 0.007), 0.0).a - 0.5;
  // Old, swollen, and not as round as it was.
  vUp = a * (0.05 + 0.13 * uAge) + b * (0.012 + 0.05 * uAge) + uBeat * (0.006 + 0.02 * uAge);
  vec3 p = n * ${(10e3).toFixed(1)} * (1.0 + vUp) * uSize; vN = n; vec4 v = modelViewMatrix * vec4(p, 1.0); vP = (transpose(mat3(modelViewMatrix)) * v.xyz); gl_Position = projectionMatrix * v;
  #include <logdepthbuf_vertex>
}`;
const GROUND_F = /* glsl */ `
precision highp sampler3D;
uniform float uTime, uAge, uBeat, uSize, uLive; uniform sampler3D uVol, uCell; uniform vec4 uSpot[${SPOTS}], uSore; varying vec3 vN, vP; varying float vUp;
#include <common>
#include <logdepthbuf_pars_fragment>
${HEAT}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), p = n * 10.0, look = normalize(vP); float far = length(vP) * 0.001, mu = clamp(-dot(n, look), 0.0, 1.0), T = uTime;
  // Everything is dragged about by something slower underneath, and that by something slower still.
  vec3 w1 = texture(uVol, p * 0.021 + vec3(T * 0.0011)).rgb - 0.5, w2 = texture(uVol, p * 0.083 + w1 * 0.5 - vec3(0.0, T * 0.004, 0.0)).bar - 0.5, w3 = texture(uVol, p * 0.31 + w2 * 0.7 + vec3(T * 0.011, 0.0, 0.0)).bar - 0.5, q = p + w1 * 1.5 + w2 * 1.15 + w3 * 0.3;
  // Four sizes of cell. Each pattern is a slice through a solid one, going up and down through it.
  vec2 A = texture(uCell, (q + w2 * 1.3 + w3 * 0.5) * 0.0205 + n * 0.06 * sin(T * 0.021) + vec3(T * 0.0007)).rg;
  vec2 B = texture(uCell, q * 0.19 + n * 0.055 * sin(T * 0.05 + w1.x * 9.0) + vec3(T * 0.0036, 0.0, 0.0)).rg;
  vec3 qb = q + w2 * 0.12; float near = 1.0 - smoothstep(3.0, 26.0, far), close = 1.0 - smoothstep(0.7, 5.5, far);
  vec2 C = near > 0.0 ? texture(uCell, qb * 0.62 + n * 0.05 * sin(T * 0.13 + w2.y * 9.0) + vec3(0.0, T * 0.009, 0.0)).rg : vec2(0.45, 0.3);
  vec2 D = close > 0.0 ? texture(uCell, qb * 2.9 + w2 * 0.8 + vec3(T * 0.03)).rg : vec2(0.45, 0.3);
  float fine = textureLod(uVol, qb * 1.3 + vec3(0.0, 0.0, T * 0.02), 0.0).g;
  // Bright in the middle where it comes up, dark at the seams where it goes down.
  float cb = smoothstep(-0.05, 0.3, B.y + w3.x * 0.16) * (1.12 - 0.8 * B.x), cc = smoothstep(0.0, 0.42, C.y) * (1.1 - 0.7 * C.x), cd = smoothstep(0.02, 0.5, D.y) * (1.1 - 0.7 * D.x);
  float up = 1.0 - smoothstep(0.08, 0.75, A.x + w2.y * 0.5), fire = w1.y * 0.9 + w2.x * 1.5 + w3.y * 0.9, t = 0.26 + 0.62 * up * up + fire * 0.72 + (cb - 0.45) * (0.34 + 0.3 * up) + (cc - 0.42) * 0.36 * (0.35 + 0.65 * near) + (cd - 0.42) * 0.3 * close + vUp * 2.2;
  // As it gets worse the skin goes dark and the seams between the great cells open: it comes up through the cracks.
  float bad = smoothstep(0.1, 0.95, uAge), rag = (fine - 0.45) * 0.12 + w3.z * 0.3 + w2.y * 0.12, wideA = mix(0.05, 0.17, bad) * (0.35 + 1.3 * smoothstep(-0.25, 0.25, w1.z + w2.z * 0.6)), seam = max(A.y + rag * 0.55 + 0.02, 0.0), crack = exp(-seam * seam / (wideA * wideA)) * bad, vein = exp(-max(B.y + rag * 0.5, 0.0) * 15.0) * smoothstep(0.3, 1.0, uAge) * smoothstep(0.6, 0.1, seam);
  t = mix(t, t * 0.52 + 0.02, bad * smoothstep(0.02, 0.3, seam)) + crack * (1.15 + 0.6 * bad + 0.8 * uBeat) * (0.75 + 0.5 * cc) + vein * (0.7 + 0.5 * uBeat);
  // Dark spots, with combed edges.
  float dark = 0.0, comb = 0.0;
  for (int i = 0; i < ${SPOTS}; i++) {
    vec4 s = uSpot[i]; if (s.w < 0.004) continue; float c = dot(n, s.xyz); if (c < 1.0 - s.w * s.w * 1.4) continue;
    vec3 e = n - s.xyz * c; float d = sqrt(max(2.0 - 2.0 * c, 0.0)) / s.w + (w2.z * 0.55 + w1.z * 0.5); vec3 o = e / max(length(e), 1e-4);
    float hair = textureLod(uVol, o * (1.7 / max(s.w, 0.05)) * 0.3 + s.xyz * d * 0.12 + vec3(T * 0.003), 0.0).g, pen = 1.0 - smoothstep(0.72 + hair * 0.4, 0.98 + hair * 0.42, d), umb = 1.0 - smoothstep(0.3 + hair * 0.26, 0.5 + hair * 0.26, d);
    dark = max(dark, max(umb, pen * 0.62)); comb = max(comb, pen * (1.0 - umb) * hair);
  }
  t = mix(t, 0.03 + 0.1 * cc + comb * 0.72, min(dark * 1.06, 1.0)); t += smoothstep(0.02, 0.35, dark) * (1.0 - smoothstep(0.35, 0.6, dark)) * 0.24;
  // Where something is about to come out of it: white, and turning.
  if (uSore.w > 0.0) { float c = dot(n, uSore.xyz), d = sqrt(max(2.0 - 2.0 * c, 0.0)); float s = exp(-d * d * 42.0) * uSore.w; vec3 o = cross(uSore.xyz, n); float sw = textureLod(uVol, n * 2.2 + o * (1.6 * exp(-d * 6.0)) * sin(T * 0.7) + vec3(T * 0.1), 0.0).r; t += s * (0.6 + 2.0 * sw); }
  // The edge of a ball of gas is the cooler gas on top. But an old one has a bright skin of flame at the very rim.
  t *= 0.5 + 0.5 * pow(mu, 0.55); t += 0.05 * uBeat * (0.4 + uAge);
  vec3 col = heat(max(t, 0.0) * 1.14) * (0.62 + 0.3 * uAge) * mix(0.5, 1.0, pow(mu, 0.4)) + vec3(1.0, 0.13, 0.05) * pow(1.0 - mu, 5.0) * 0.9;
  // Up against it there is haze between here and there.
  col += vec3(1.0, 0.16, 0.03) * 0.1 * (1.0 - exp(-far * 0.14)) * (1.0 - mu * 0.6);
  // Small and falling in, it is all one white.
  col = mix(col, vec3(7.0, 6.4, 6.0), smoothstep(0.7, 0.12, uSize));
  gl_FragColor = vec4(min(max(col * uLive, vec3(0.0)), vec3(30.0)), 1.0);
}`;

const AIR_F = /* glsl */ `
precision highp sampler3D;
uniform float uTime, uAge, uBeat, uSize, uLive; uniform sampler3D uVol; uniform vec3 uC; uniform vec4 uRing; uniform vec2 uRes; uniform mat3 uBack; varying vec3 vD;
${DEPTH_GLSL}
void main() {
  // vD points along the ray, in the star's own axes, from the eye.
  vec3 rd = normalize(vD); float along = dot(uC, rd), CC = dot(uC, uC), R = 10.0 * uSize, b = sqrt(max(CC - along * along, 0.0)), T = uTime;
  vec3 view = uBack * rd; float D = viewDepth(gl_FragCoord.xy / uRes) / max(-view.z, 1e-3) * 0.001; float eye = sqrt(CC); if (along < 0.0) b = eye;
  vec3 at = rd * max(along, 0.0) - uC, e = at / max(length(at), 1e-3), axis = uC / max(eye, 1e-3); e = normalize(e - axis * dot(e, axis) * smoothstep(1.0, 2.2, eye / R) + vec3(1e-5)); float h = max(b / R - 1.0, 0.0), on = smoothstep(1.004, 0.995, b / R) * step(0.0, along);
  float see = smoothstep(-0.35, 0.35, (D - along) / max(R, 1.0));
  // What hangs round it: thin, combed outward, and never still.
  vec3 m = e * 0.5 + vec3(0.0, T * 0.0016, 0.0); float n1 = textureLod(uVol, m, 0.0).b, n2 = textureLod(uVol, e * 1.3 + vec3(T * 0.002) + n1 * 0.25, 0.0).a, n3 = textureLod(uVol, e * 3.4 - vec3(0.0, T * 0.004, 0.0) + n1 * 0.3, 0.0).b;
  float plume = smoothstep(0.42, 0.72, n1 * 0.6 + n2 * 0.45), ray = plume * (0.3 + 1.2 * smoothstep(0.36, 0.7, n3)) + 0.25 * smoothstep(0.5, 0.75, n3), fall = 1.0 / (1.0 + h * h * 2.2);
  float I = exp(-h * 3.4) * 0.5 + exp(-h * mix(1.6, 1.0, uAge)) * ray * (0.2 + 0.22 * uAge) + fall * 0.045;
  I *= 1.0 + uBeat * (0.25 + 0.9 * uAge); I *= smoothstep(5.2, 1.6, h);
  // The heart of it can be seen going out from it, ring after ring.
  for (int i = 0; i < 4; i++) { float r = uRing[i]; if (r > 0.0) { float w = (b - r) / (0.35 + r * 0.035); I += exp(-w * w) * 0.42 * smoothstep(62.0, 12.0, r) * (0.4 + n2) * (0.5 + 0.8 * uAge); } }
  // Flames along the very edge, in tongues.
  float tongue = textureLod(uVol, e * 3.1 + vec3(0.0, T * 0.018, 0.0) - e * h * 1.2, 0.0).r, lick = textureLod(uVol, e * 11.0 + vec3(T * 0.05) - e * h * 6.0, 0.0).g, tall = 0.006 + 0.075 * smoothstep(0.45, 0.8, tongue) * (1.0 + 1.6 * uAge), fl = exp(-h / tall) * (0.25 + 1.6 * smoothstep(0.35, 0.8, lick)) * smoothstep(1.0, 1.0015, b / R);
  vec3 col = mix(vec3(1.0, 0.2, 0.05), vec3(1.0, 0.52, 0.24), exp(-h * 2.0)) * I * (1.0 - on * 0.82) + vec3(1.0, 0.2, 0.07) * fl * 1.9 + vec3(1.0, 0.17, 0.04) * on * pow(clamp(b / R, 0.0, 1.0), 9.0) * 0.34;
  col *= uLive * see * (0.7 + 0.3 * uAge); col *= mix(1.0, smoothstep(0.95, 2.0, eye / R), 0.84);
  gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(20.0)), 0.0);
}`;

const LOOP_V = /* glsl */ `
attribute vec4 aS; uniform vec4 uA[${LOOPS}], uB[${LOOPS}], uL[${LOOPS}]; uniform float uTime, uSize; uniform vec2 uRes; varying vec2 vQ; varying vec4 vK; varying float vZ, vSeed;
vec3 way(float s, vec4 A, vec4 B, vec4 L, out float lift) {
  vec3 m = normalize(A.xyz + B.xyz), d = B.xyz - A.xyz; float span = max(length(d), 1e-3); vec3 along = d / span, side = normalize(cross(m, along)); float x = s * 2.0 - 1.0, bow = sqrt(max(1.0 - x * x, 0.0));
  float o = L.x, wide = L.w * (0.22 + 0.95 * bow) * (0.75 + 0.5 * aS.w), tw = aS.x * 6.2832 + s * 3.4 * (aS.z - 0.3) + uTime * 0.05 * (aS.y - 0.4);
  lift = bow; float high = A.w * bow * (0.72 + 0.42 * aS.y) * (1.0 + o * (1.4 + 2.6 * aS.z));
  // Broken, each half is flung out and back from the break.
  vec3 p = (m * dot(m, A.xyz) + along * x * span * 0.5 * (1.0 - 0.18 * bow)) * ${(10e3).toFixed(1)} * uSize + m * high + side * cos(tw) * wide * (0.35 + 0.65 * aS.y) + m * sin(tw) * wide * 0.55 * bow;
  return p + along * sign(x) * o * o * bow * A.w * 0.9;
}
void main() {
  int i = int(aS.x < 0.0 ? 0.0 : floor(aS.x)); vec4 A = uA[i], B = uB[i], L = uL[i]; vQ = vec2(position.x, position.y); vSeed = fract(aS.x); vK = vec4(B.w, L.x, L.y, 0.0);
  if (B.w < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float lift, l2; vec3 p = way(position.y, A, B, L, lift), q = way(min(position.y + 0.02, 1.0) - (position.y > 0.97 ? 0.04 : 0.0), A, B, L, l2); vec3 v = (modelViewMatrix * vec4(p, 1.0)).xyz, w = (modelViewMatrix * vec4(q, 1.0)).xyz, d = (w - v) * (position.y > 0.97 ? -1.0 : 1.0), side = cross(d, v); float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  float px = 2.0 * max(-v.z, 1.0) / (projectionMatrix[1][1] * uRes.y), thick = L.w * (0.05 + 0.16 * aS.w) * (0.55 + 0.9 * lift), wide = max(thick, px * 1.3); vK.w = thick / wide * smoothstep(60.0, 500.0, -v.z);
  v += side * position.x * wide; vZ = -v.z; gl_Position = projectionMatrix * vec4(v, 1.0); if (v.z > -1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const LOOP_F = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uVol; uniform float uTime, uLive; uniform vec2 uRes; varying vec2 vQ; varying vec4 vK; varying float vZ, vSeed;
${DEPTH_GLSL}
void main() {
  float room = viewDepth(gl_FragCoord.xy / uRes) - vZ; if (room < 0.0) discard; float s = vQ.y, x = vQ.x;
  // It runs up from one foot and down to the other, in clots.
  float run = textureLod(uVol, vec3(s * 1.7 - uTime * 0.045, vSeed * 7.3, x * 0.06), 0.0).r * 0.6 + textureLod(uVol, vec3(s * 6.1 - uTime * 0.12, vSeed * 13.7 + x * 0.12, 0.5), 0.0).g * 0.55, clot = smoothstep(0.32, 0.78, run);
  float broke = vK.y > 0.0 ? smoothstep(0.02 + vK.y * 0.5, 0.1 + vK.y * 0.62, abs(s - 0.5) + (run - 0.5) * 0.3) : 1.0, body = exp(-x * x * 3.2) * (1.0 - x * x) * (0.1 + 1.5 * clot) * vK.w * vK.x * broke;
  float hot = vK.z * (0.55 + clot) + vK.y * 0.7; vec3 col = mix(vec3(1.0, 0.09, 0.025), vec3(1.0, 0.44, 0.14), smoothstep(0.4, 1.2, hot)) + vec3(1.0, 0.8, 0.5) * smoothstep(1.1, 2.0, hot) * 1.6;
  // Thick enough to stand dark against the bright ground behind it.
  gl_FragColor = vec4(col * body * (0.75 + 0.6 * hot) * uLive, min(body * 0.42, 0.7) * smoothstep(0.0, 60.0, room));
}`;

/** One arch: where it stands, how high, how far it has grown (0 to 1), how far it has come apart, how hot, and how fat. */
export interface Loop { a: V3; b: V3; high: number; life: number; open: number; heat: number; fat: number; /** Of its own accord: seconds it has left before it snaps, and it comes back somewhere else. */ wild: boolean; t: number; last: number }

export class Star {
  readonly cells = new Cells(); readonly u: StarU; readonly loops: Loop[] = []; readonly spots: THREE.Vector4[]; private ground: THREE.Mesh; private air: THREE.Mesh; private arch: THREE.Mesh<THREE.InstancedBufferGeometry>; private c = { uC: { value: V() }, uBack: { value: new THREE.Matrix3() } }; private r: Rng;
  constructor(world: World, readonly scene: THREE.Object3D, readonly fx: THREE.Object3D, at: V3, quat: THREE.Quaternion, seed: number) {
    const low = world.tier === 'least' || world.tier === 'low', rr = (this.r = new Rng(seed ^ 0x57a2)); this.spots = Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 1, 0, 0));
    this.u = { uTime: { value: 0 }, uAge: { value: 0 }, uBeat: { value: 0 }, uSize: { value: 1 }, uSore: { value: new THREE.Vector4(1, 0, 0, 0) }, uSpot: { value: this.spots }, uRing: { value: new THREE.Vector4() }, uLive: { value: 1 }, uVol: { value: world.tex.volume }, uCell: { value: this.cells.tex } };
    this.ground = new THREE.Mesh(new THREE.SphereGeometry(1, low ? 128 : 192, low ? 72 : 110), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: GROUND_V, fragmentShader: GROUND_F })); this.ground.frustumCulled = false; scene.add(this.ground);
    this.air = new THREE.Mesh(new THREE.SphereGeometry(76e3, 24, 16), new THREE.ShaderMaterial({ uniforms: { ...this.u, ...world.pipe.depthUniforms, ...this.c }, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform vec3 uC; varying vec3 vD; void main() { vD = position + uC * 1000.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: AIR_F })); this.air.frustumCulled = false; fx.add(this.air); const inv = quat.clone().invert();
    this.air.onBeforeRender = (_r, _s, cam) => { this.c.uC.value.copy(at).sub(world.camPos).applyQuaternion(inv).multiplyScalar(0.001); this.c.uBack.value.setFromMatrix4(M.makeRotationFromQuaternion(quat).premultiply(cam.matrixWorldInverse)); };
    const K = low ? 14 : 26, N = low ? 30 : 44, P: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) P.push(-1, i / N, 0, 1, i / N, 0); for (let i = 0; i < N; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const S = new Float32Array(LOOPS * K * 4); for (let i = 0; i < LOOPS * K; i++) S.set([Math.floor(i / K) + 0.02 + 0.96 * rr.next(), rr.next(), rr.next(), rr.next() ** 2], i * 4); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = LOOPS * K;
    const four = () => ({ value: Array.from({ length: LOOPS }, () => new THREE.Vector4()) }); this.lu = { uA: four(), uB: four(), uL: four() };
    this.arch = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...this.u, ...world.pipe.depthUniforms, ...this.lu }, vertexShader: LOOP_V, fragmentShader: LOOP_F, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.arch.frustumCulled = false; this.arch.renderOrder = 1; fx.add(this.arch);
    for (let i = 0; i < LOOPS; i++) this.loops.push(this.born({ a: V(), b: V(), high: 0, life: 0, open: 0, heat: 0.5, fat: 100, wild: true, t: 0, last: 1 }, true));
    for (let i = 0; i < SPOTS; i++) { const z = rr.range(-0.62, 0.62), a = i * 2.4 + rr.range(-0.4, 0.4), s = Math.sqrt(1 - z * z); this.spots[i]!.set(Math.cos(a) * s, z, Math.sin(a) * s, 0); }
  }
  private lu: Record<'uA' | 'uB' | 'uL', { value: THREE.Vector4[] }>;
  /** A new one somewhere else, as big as its age allows. `early`: as if it had been there a while. */
  born(l: Loop, early = false): Loop {
    const r = this.r, z = r.range(-0.8, 0.8), a = r.range(0, TAU), s = Math.sqrt(1 - z * z), m = V(Math.cos(a) * s, z, Math.sin(a) * s), t = V(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).cross(m).normalize(), big = r.next() ** 1.7, half = 0.07 + 0.2 * big, age = this.u.uAge.value;
    l.a.copy(m).addScaledVector(t, half).normalize(); l.b.copy(m).addScaledVector(t, -half).normalize(); l.high = (900 + 5600 * big) * (0.75 + 0.7 * age); l.fat = 130 + 420 * big; l.heat = 0.35 + 0.5 * r.next() + 0.35 * age; l.last = r.range(14, 34) * (1 - 0.55 * age); l.t = early ? r.range(0, l.last) : -r.range(0, 5); l.open = 0; l.life = 0; l.wild = true; return l;
  }
  /** Dark spots, as many and as big as it has got to. */
  private blots(a: number) { this.spots.forEach((s, i) => { const on = clamp(a * (SPOTS + 1) - i + 2.4, 0, 1); s.w = on * (0.1 + 0.055 * ((i * 7) % 5)) * (0.7 + 0.75 * a); }); }
  update(dt: number, time: number) {
    const u = this.u; u.uTime.value = time % 7200; this.blots(u.uAge.value);
    this.loops.forEach((l, i) => {
      if (l.wild) { l.t += dt; const s = l.last - l.t; l.life = clamp(l.t / 4, 0, 1) * (s < 0 ? clamp(1 + s / 3.2, 0, 1) : 1); l.open = s < 0 ? clamp(-s / 3.2, 0, 1) : 0; if (s < -3.2) this.born(l); }
      const grown = 1 - (1 - Math.min(1, l.life)) ** 3; this.lu.uA.value[i]!.set(l.a.x, l.a.y, l.a.z, l.high * (l.open > 0 ? 1 : 0.35 + 0.65 * grown)); this.lu.uB.value[i]!.set(l.b.x, l.b.y, l.b.z, l.life); this.lu.uL.value[i]!.set(l.open, l.heat, 0, l.fat);
    });
  }
  set seen(on: boolean) { this.ground.visible = this.air.visible = this.arch.visible = on; }
  /** The arches alone. */ set arched(on: boolean) { this.arch.visible = on; }
  dispose() { this.cells.dispose(); for (const m of [this.ground, this.air, this.arch] as THREE.Mesh[]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
const M = new THREE.Matrix4();
