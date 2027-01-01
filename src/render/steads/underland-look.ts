import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { Theme } from '../../universe/cave';
import type { Sort } from '../../universe/underland';
import type { Mood } from '../cave-dress';
import type { CaveUniforms } from '../cave-look';
import { LAMPS, type LitUniforms } from '../lit';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import type { World } from '../world';

/** What each country is made of, and the air in it. `high` is the haze overhead and `sky` what comes down from up there. */
export interface Air extends Mood { theme: Theme; high: Rgb; sky: Rgb; fog?: { y: number; c: Rgb; k: number }; worm?: Rgb; motes: number }
const A = (theme: Theme, rock: Rgb, alt: Rgb, floor: Rgb, vein: Rgb, hue: Rgb, hue2: Rgb, haze: Rgb, high: Rgb, sky: Rgb, thick: number, glow: Rgb, wet: number, motes: number, more: Partial<Air> = {}): Air => ({ theme, rock, alt, floor, vein, hue, hue2, haze, high, sky, thick, glow, wet, motes, water: [0.02, 0.09, 0.1], ...more });
export const AIR: Record<Sort, Air> = {
  glowwood: A('fungal', [0.1, 0.085, 0.12], [0.05, 0.05, 0.075], [0.075, 0.075, 0.07], [0.05, 0.14, 0.13], [0.1, 0.9, 0.85], [0.9, 0.3, 0.9], [0.05, 0.13, 0.17], [0.012, 0.022, 0.06], [0.42, 0.72, 1.15], 0.006, [0.11, 0.15, 0.2], 0.4, 2, { worm: [0.45, 0.85, 1] }),
  stillsea: A('flooded', [0.17, 0.18, 0.2], [0.1, 0.11, 0.13], [0.24, 0.23, 0.2], [0.3, 0.32, 0.32], [0.12, 0.7, 1], [0.2, 0.95, 0.85], [0.045, 0.12, 0.17], [0.014, 0.03, 0.05], [0.4, 0.66, 0.9], 0.0046, [0.11, 0.15, 0.19], 0.7, 0, { worm: [0.5, 1, 0.85], water: [0.012, 0.085, 0.11] }),
  chime: A('crystal', [0.15, 0.125, 0.18], [0.075, 0.065, 0.11], [0.14, 0.12, 0.15], [0.42, 0.36, 0.5], [0.45, 0.55, 1], [1, 0.45, 0.8], [0.13, 0.1, 0.2], [0.05, 0.05, 0.12], [0.85, 0.75, 1.3], 0.0042, [0.15, 0.14, 0.21], 0.4, 0, { worm: [0.9, 0.8, 1] }),
  hanging: A('bone', [0.44, 0.35, 0.26], [0.29, 0.23, 0.19], [0.44, 0.35, 0.25], [0.54, 0.44, 0.33], [1, 0.62, 0.25], [0.2, 0.8, 1], [0.045, 0.1, 0.13], [0.06, 0.05, 0.06], [0.72, 0.68, 0.8], 0.0052, [0.17, 0.155, 0.17], 0.15, 2, { worm: [1, 0.85, 0.55], fog: { y: -40, c: [0.05, 0.16, 0.2], k: 0.016 } }),
  age: A('fungal', [0.27, 0.21, 0.14], [0.17, 0.14, 0.1], [0.27, 0.23, 0.11], [0.16, 0.27, 0.06], [0.02, 0.025, 0.005], [0.02, 0.02, 0.005], [0.27, 0.34, 0.3], [0.56, 0.48, 0.28], [5.6, 4.7, 3.2], 0.0031, [0.16, 0.15, 0.11], 0.35, 0, { water: [0.03, 0.11, 0.08] }),
  chasm: A('fungal', [0.2, 0.185, 0.15], [0.12, 0.12, 0.1], [0.13, 0.125, 0.07], [0.06, 0.16, 0.035], [0.02, 0.03, 0.01], [0.02, 0.02, 0.01], [0.14, 0.22, 0.2], [0.24, 0.32, 0.34], [1.5, 1.9, 2], 0.005, [0.12, 0.16, 0.15], 0.55, 0, { water: [0.03, 0.12, 0.1] }),
  salt: A('bone', [0.72, 0.68, 0.63], [0.6, 0.53, 0.48], [0.68, 0.66, 0.63], [0.78, 0.6, 0.5], [1, 0.75, 0.45], [0.6, 0.8, 1], [0.17, 0.15, 0.14], [0.16, 0.17, 0.21], [0.62, 0.68, 0.85], 0.0036, [0.14, 0.145, 0.17], 0.25, 0),
  fog: A('flooded', [0.19, 0.19, 0.22], [0.11, 0.115, 0.14], [0.18, 0.19, 0.17], [0.28, 0.3, 0.32], [0.4, 0.65, 1], [1, 0.65, 0.3], [0.09, 0.12, 0.17], [0.03, 0.04, 0.075], [0.62, 0.78, 1.15], 0.0048, [0.13, 0.155, 0.2], 0.5, 0, { worm: [0.75, 0.9, 1], fog: { y: 0, c: [0.33, 0.43, 0.56], k: 0.085 } }),
  plumb: A('flooded', [0.2, 0.21, 0.19], [0.12, 0.13, 0.12], [0.2, 0.21, 0.15], [0.12, 0.24, 0.1], [0.1, 0.5, 0.45], [0.3, 0.7, 0.4], [0.08, 0.14, 0.14], [0.2, 0.27, 0.3], [0.6, 0.8, 0.9], 0.005, [0.12, 0.15, 0.16], 0.7, 1, { water: [0.015, 0.1, 0.1] }),
  cells: A('fungal', [0.34, 0.2, 0.08], [0.22, 0.12, 0.05], [0.32, 0.2, 0.09], [0.6, 0.38, 0.12], [1, 0.6, 0.15], [1, 0.4, 0.1], [0.2, 0.11, 0.04], [0.16, 0.08, 0.03], [0.8, 0.55, 0.3], 0.009, [0.17, 0.13, 0.08], 0.5, 1),
  sump: A('flooded', [0.17, 0.19, 0.2], [0.1, 0.12, 0.13], [0.26, 0.25, 0.21], [0.3, 0.33, 0.33], [0.12, 0.8, 1], [0.2, 0.95, 0.85], [0.04, 0.11, 0.14], [0.02, 0.05, 0.07], [0.45, 0.7, 0.9], 0.006, [0.11, 0.15, 0.18], 0.8, 0, { water: [0.012, 0.12, 0.15] }),
  bellows: A('bone', [0.27, 0.25, 0.24], [0.17, 0.16, 0.17], [0.3, 0.27, 0.22], [0.4, 0.37, 0.32], [0.5, 0.75, 1], [1, 0.7, 0.3], [0.1, 0.12, 0.15], [0.06, 0.07, 0.1], [0.6, 0.66, 0.8], 0.0055, [0.14, 0.14, 0.16], 0.15, 2),
  lowair: A('fungal', [0.26, 0.24, 0.15], [0.16, 0.15, 0.1], [0.25, 0.24, 0.12], [0.3, 0.33, 0.1], [0.8, 0.9, 0.15], [1, 0.7, 0.2], [0.14, 0.14, 0.06], [0.06, 0.06, 0.04], [0.6, 0.62, 0.4], 0.0055, [0.14, 0.14, 0.1], 0.3, 1, { fog: { y: 1.4, c: [0.5, 0.52, 0.12], k: 0.13 } }),
  den: A('fungal', [0.22, 0.19, 0.16], [0.13, 0.115, 0.1], [0.24, 0.21, 0.15], [0.2, 0.24, 0.12], [0.3, 1, 0.85], [1, 0.6, 0.3], [0.08, 0.1, 0.1], [0.04, 0.05, 0.06], [0.55, 0.62, 0.6], 0.0055, [0.13, 0.13, 0.12], 0.35, 1),
  loose: A('crystal', [0.17, 0.15, 0.23], [0.09, 0.08, 0.14], [0.17, 0.15, 0.2], [0.44, 0.38, 0.6], [0.55, 0.45, 1], [1, 0.5, 0.9], [0.09, 0.07, 0.18], [0.06, 0.05, 0.14], [0.8, 0.72, 1.3], 0.0045, [0.14, 0.13, 0.2], 0.35, 2),
};

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
export interface Extra { [k: string]: THREE.IUniform; /** Which way the daylight comes down, and how much of it. */ uBeam: { value: THREE.Vector4 }; uBeamC: { value: THREE.Color }; /** The crack it comes through: x, half as wide, height, from z. */ uCrack: { value: THREE.Vector4 }; uHigh: { value: THREE.Color }; uWorm: { value: THREE.Color }; /** How much of the roof is lit: 0 to 1, and round one place. */ uOn: { value: THREE.Vector4 } }
export const CRACK = [7, 4.2, 82, -206, -34] as const;
const BEAM = /* glsl */ `uniform vec4 uBeam, uCrack; uniform vec3 uBeamC;
  // The crack is not the same width all along, so the light comes down in pieces.
  float gap(float z) { return smoothstep(-0.25, 0.35, sin(z * 0.19) + 0.55 * sin(z * 0.083 + 1.7)) * smoothstep(${CRACK[3]}.0, ${CRACK[3] + 8}.0, z) * smoothstep(${CRACK[4]}.0, ${CRACK[4] - 8}.0, z); }
  float beamAt(vec3 p) { if (uBeam.w <= 0.0 || p.y > uCrack.z + 2.0) return 0.0; vec3 q = p + uBeam.xyz * ((uCrack.z - p.y) / uBeam.y); return smoothstep(uCrack.y + 1.1, uCrack.y - 1.1, abs(q.x - uCrack.x)) * gap(q.z) * uBeam.w; }`;

/** Daylight that moves, and plants that do, for the stuff of ordinary caves. `things`: what was put there, and not the rock. */
export function openUp<T extends THREE.MeshStandardMaterial>(m: T, x: Extra, things: boolean, beam: boolean): T {
  const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, x);
    if (things) s.vertexShader = s.vertexShader.replace('vLQ = position;', 'vLQ = position; { float sw = max(0.0, 1.0 - aT.w) * smoothstep(0.0, 1.0, abs(position.y)); vec2 at = vec2(instanceMatrix[3].x, instanceMatrix[3].z); transformed.xz += sw * 0.16 * vec2(sin(uTime * 0.9 + at.x * 0.16 + at.y * 0.05), cos(uTime * 0.7 + at.y * 0.17)); }');
    if (beam) s.fragmentShader = s.fragmentShader.replace('varying vec4 vC, vE, vW;', `${BEAM}\n varying vec4 vC, vE, vW;`).replace('varying vec4 vL, vM;', `${BEAM}\n varying vec4 vL, vM;`).replace('vec3 E = vL.rgb + uSky * vL.w', 'vec3 E = vL.rgb + uSky * vL.w + uBeamC * beamAt(vP) * (0.25 + 0.75 * max(dot(normalize(vLN), uBeam.xyz), 0.0))').replace('vec3 E = vW.rgb + uSky * vW.w', 'vec3 E = vW.rgb + uSky * vW.w + uBeamC * 0.9 * beamAt(vWP)');
  };
  m.customProgramCacheKey = () => `${key}-under${things ? 't' : ''}${beam ? 'b' : ''}`; return m;
}

/** The air of somewhere a quarter of a kilometre long: blue with distance, darker overhead, thick round lamps, and fog that lies in the low ground like water. */
export function farHaze(world: World, lit: LitUniforms, u: CaveUniforms, x: Extra, a: Air): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const F = a.fog, m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2) as THREE.BufferGeometry, new THREE.ShaderMaterial({
    ...OVER, uniforms: { ...world.pipe.depthUniforms, ...u, ...x, uLampN: lit.uLampN, uLamp: lit.uLamp, uLampC: lit.uLampC, uHead: { value: 0 }, uToRoom: { value: new THREE.Matrix3() }, uFog: { value: new THREE.Vector4(...(F ? F.c : [0, 0, 0]), F?.k ?? 0) }, uFogY: { value: F?.y ?? -999 }, uWake: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: 'varying vec3 vR; void main() { vR = vec3(position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vR; uniform vec3 uHaze, uHigh, uEye, uSky; uniform mat3 uToRoom; uniform sampler2D uDetail; uniform float uLampN, uThick, uHead, uTime, uFogY; uniform vec4 uLamp[${LAMPS}], uFog, uWake; uniform vec3 uLampC[${LAMPS}]; uniform vec2 uRes;
      ${DEPTH_GLSL}
      ${NOISE_GLSL}
      float top(vec2 p) { float n = texture2D(uDetail, p / 61.0 + uTime * vec2(0.0016, 0.0009)).r * 0.6 + texture2D(uDetail, p / 23.0 - uTime * vec2(0.002, 0.0031)).r * 0.4; vec2 w = p - uWake.xy; float l = length(w); return uFogY + (n - 0.5) * 3.4 - uWake.w * 1.5 * exp(-l * l / 7.0) + uWake.w * 0.5 * sin(l * 1.9 - uTime * 3.0) * exp(-l * 0.25); }
      void main() {
        float k = length(vR), T = min(viewDepth(gl_FragCoord.xy / uRes) * k, 900.0); vec3 d = vR / k, c = vec3(0.0), w = uToRoom * d;
        for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= uLampN) break; vec3 L = uLamp[i].xyz; float b = dot(L, d), h = sqrt(max(dot(L, L) - b * b, 0.0) + 0.5), R = uLamp[i].w; c += uLampC[i] * max(0.0, 1.0 - h / R) * (atan((T - b) / h) + atan(b / h)) / h; }
        vec3 p = uEye + w * min(T * 0.5, 40.0); float n = texture2D(uDetail, p.xz / 97.0 + p.y / 71.0 + uTime * 0.0012).r * 0.6 + texture2D(uDetail, p.xy / 53.0 + p.z / 67.0 - uTime * 0.0017).r * 0.4; n = mix(0.7, 1.3, smoothstep(0.32, 0.68, n));
        float a = 1.0 - exp(-T * uThick * n), mid = clamp((uEye.y + w.y * T * 0.5) / 60.0, 0.0, 1.0); vec3 o = c * uThick * 1.3 * n + mix(uHaze, uHigh, mid) * (0.35 + 0.65 * min(uSky.g, 1.6)) * a; o += vec3(1.0, 0.94, 0.85) * smoothstep(0.7, 0.98, -d.z) * (1.0 - exp(-T * 0.2)) * uHead * 0.0035;
        float al = a * 0.9;
        ${F ? /* glsl */ `{
          // In at the top of it and out at whatever is at the bottom, or the other way about.
          vec3 e = uEye + w * T; float y0 = top(uEye.xz), s = abs(w.y) > 1e-4 ? (uFogY - uEye.y) / w.y : 1e5; vec2 at = uEye.xz + w.xz * clamp(s, 0.0, min(T, 300.0)); float y1 = top(at), y2 = top(e.xz), A = uEye.y - (s > 0.0 && s < T ? y1 : y0), B = e.y - (s > 0.0 && s < T ? y1 : y2);
          float len = T * clamp(A < 0.0 && B < 0.0 ? 1.0 : A >= 0.0 && B >= 0.0 ? 0.0 : (A < 0.0 ? -A : -B) / max(abs(A - B), 1e-3), 0.0, 1.0), deep = clamp(-min(A, B) * 0.4, 0.0, 1.0), f = 1.0 - exp(-len * uFog.w * (0.35 + 0.65 * deep));
          float q = texture2D(uDetail, at / 37.0 + uTime * 0.0021).r * 0.5 + texture2D(uDetail, at / 13.0 - uTime * 0.003).r * 0.5; vec3 fc = uFog.rgb * (0.3 + 0.7 * min(uSky.g, 1.6)) * mix(0.55, 1.35, smoothstep(0.34, 0.66, q)) + c * 0.05; o = mix(o, fc, f); al = mix(al, 1.0, f);
        }` : ''}
        o += (hash12(gl_FragCoord.xy) - 0.5) * 0.0025; gl_FragColor = vec4(max(o, vec3(0.0)), al);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 2; return m;
}

/** Glow-worms: a night sky for somewhere that has never had one. */
export function wormSky(world: World, u: CaveUniforms, x: Extra, list: Float32Array): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry(), n = list.length / 4, p = new Float32Array(n * 3), b = new Float32Array(n); for (let i = 0; i < n; i++) { p.set(list.subarray(i * 4, i * 4 + 3), i * 3); b[i] = list[i * 4 + 3]!; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aB', new THREE.BufferAttribute(b, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, uniforms: { ...world.pipe.depthUniforms, ...u, ...x },
    vertexShader: /* glsl */ `attribute float aB; varying vec3 vC; uniform vec3 uEye, uWorm; uniform vec4 uOn; uniform float uTime, uThick; uniform vec2 uRes;
      ${DEPTH_GLSL}
      void main() {
        vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; float d = max(-v.z, 0.1), ph = fract(position.x * 7.31 + position.z * 3.77) * 6.283; vec2 uv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
        float lit = max(uOn.x, smoothstep(46.0, 30.0, length(position.xz - uOn.yz)) * uOn.w), px = (0.05 + 0.13 * aB) * projectionMatrix[1][1] * uRes.y * 0.5 / d, w = clamp(px * 2.0, 1.6, 9.0); gl_PointSize = w;
        float tw = 0.72 + 0.28 * sin(uTime * (0.35 + 0.5 * fract(ph)) + ph * 9.0); vC = mix(uWorm, vec3(0.9, 1.0, 1.0), aB * 0.5) * (0.28 + 3.2 * aB) * tw * lit * min(1.0, px * px * 5.0 / (w * w)) * exp(-d * uThick * 0.55) * step(d - 1.6, viewDepth(uv)) * 1.7;
      }`,
    fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - d) * (1.0 - d), 0.0); }',
  })); m.frustumCulled = false; m.renderOrder = 3; return m;
}

/** A whole sea of it, with the roof in it. */
export function seaSheet(world: World, lit: LitUniforms, u: CaveUniforms, x: Extra, at: { x: number; z: number; rx: number; rz: number; y: number }, flow = 0): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.PlaneGeometry(at.rx * 2, at.rz * 2); g.rotateX(-Math.PI / 2); g.translate(at.x, at.y, at.z);
  const m = new THREE.Mesh(g as THREE.BufferGeometry, new THREE.ShaderMaterial({
    ...OVER, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, ...u, ...x, uLampN: lit.uLampN, uLamp: lit.uLamp, uLampC: lit.uLampC, uUpV: lit.uUpV, uHead: { value: 0 }, uRing: { value: new THREE.Vector4() }, uRoom3: { value: new THREE.Matrix3() }, uToRoom: { value: new THREE.Matrix3() } },
    vertexShader: 'varying vec3 vP, vV; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `
      varying vec3 vP, vV; uniform sampler2D uDetail; uniform vec3 uSky, uHaze, uHigh, uWaterC, uUpV, uEye, uWorm, uHue; uniform float uTime, uLampN, uThick; uniform vec4 uLamp[${LAMPS}], uRing, uOn; uniform vec3 uLampC[${LAMPS}]; uniform vec2 uRes; uniform mat3 uToRoom;
      ${DEPTH_GLSL}
      ${NOISE_GLSL}
      void main() {
        float z = -vV.z, dz = viewDepth(gl_FragCoord.xy / uRes); if (dz < z - 0.02) discard;
        vec3 V = normalize(uEye - vP); bool below = V.y < 0.0; float far = length(vV), mu = max(abs(V.y), 0.02), room = (dz - z) / z * far, deep = below ? 9.0 : room * mu;
        vec2 F = vec2(0.0, ${flow.toFixed(2)}) * uTime; vec4 a = texture2D(uDetail, (vP.xz + F) / 9.7 + uTime * vec2(0.004, 0.003)), b = texture2D(uDetail, (vP.xz + F * 1.3) / 3.1 - uTime * vec2(0.008, 0.011)); float calm = exp(-far * 0.011); vec2 s = ((a.gb - 0.5) * 0.1 + (b.gb - 0.5) * 0.07) * calm;
        vec2 r = vP.xz - uRing.xy; float l = length(r); s += r / max(l, 0.1) * sin(l * 3.1 - uTime * 6.0) * exp(-l * 0.22) * uRing.w * 0.14;
        vec3 N = normalize(vec3(s.x, 1.0, s.y)) * (below ? -1.0 : 1.0); float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N), c = vec3(0.0), body = vec3(0.0), RV = R * uToRoom, VV = normalize(-vV);
        for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= uLampN) break; vec3 L = uLamp[i].xyz - vV; float q = length(L), k = max(0.0, 1.0 - q / (uLamp[i].w * 1.8)); L /= max(q, 0.01); float t = max(dot(RV, L), 0.0); c += uLampC[i] * k * (pow(t, 700.0) * 5.0 + pow(t, 60.0) * 0.12) * (0.3 + f); body += uLampC[i] * k * k / (1.0 + q * q * 0.01); }
        // The roof again, upside down: its lights, and the dark between them.
        float up = max(R.y, 0.05), H = 46.0 / up; vec2 at = vP.xz + R.xz * min(H, 300.0); vec3 roof = mix(uHaze, uHigh, clamp(R.y * 1.6, 0.0, 1.0)) * (0.5 + 0.5 * uSky.g) * 0.85; vec2 cell = floor(at / 2.3), fr = fract(at / 2.3) - 0.5; float h = hash12(cell), st = smoothstep(0.3, 0.0, length(fr - (vec2(hash12(cell + 7.0), hash12(cell + 19.0)) - 0.5) * 0.6)) * step(0.74, h) * smoothstep(0.3, 0.62, texture2D(uDetail, at / 90.0).r + 0.1); roof += uWorm * st * (0.5 + 2.5 * pow(fract(h * 31.0), 4.0)) * uOn.x * exp(-H * 0.006) * 1.4;
        c += roof * f * (below ? 0.2 : 1.0) + roof * 0.02;
        float k = 1.0 - exp(-room * (below ? 0.0 : 0.2)), al = below ? 0.35 : max(k * 0.95, f) * smoothstep(0.0, 0.16, deep); vec3 in0 = uWaterC * (0.3 + uSky * 0.5 + body * 0.5) * (0.4 + 0.6 * exp(-deep * 0.16)) + uHue * 0.035 * exp(-abs(deep - 5.0) * 0.5) * (0.5 + 0.5 * b.r);
        float shore = smoothstep(0.5, 0.05, deep) * smoothstep(0.0, 0.05, deep) * smoothstep(0.4, 0.7, b.r * 0.6 + 0.35 * sin(deep * 9.0 - uTime * 1.1) + 0.2); c += vec3(0.5, 0.6, 0.62) * shore * 0.16 * (0.3 + body + uSky * 0.4);
        float hz = 1.0 - exp(-far * uThick); gl_FragColor = vec4(mix(in0 * k + c * al, uHaze * (0.35 + 0.65 * uSky.g) * al, hz * 0.8), al);
      }`,
  })); m.frustumCulled = false; m.renderOrder = 1; return m;
}

/** Daylight on its way down, where the crack is open: see `gap`. */
export function beams(world: World, u: CaveUniforms, x: Extra, crackX: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const q = new THREE.PlaneGeometry(2, 2, 1, 12), g = new THREE.InstancedBufferGeometry(), at: number[] = []; g.index = q.index; g.setAttribute('position', q.getAttribute('position')); for (let z = CRACK[3] + 6; z < CRACK[4] - 4; z += 3.2) { if (Math.sin(z * 0.19) + 0.55 * Math.sin(z * 0.083 + 1.7) > 0.12) at.push(crackX, CRACK[2], z); } g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.instanceCount = at.length / 3;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, ...u, ...x },
    vertexShader: /* glsl */ `attribute vec3 aA; varying vec2 vQ; varying vec3 vP; varying float vZ, vF; uniform vec3 uEye; uniform vec4 uBeam; void main() { float f = position.y * 0.5 + 0.5; vec3 ax = -uBeam.xyz, p = aA + ax * f * (${CRACK[2]}.0 / uBeam.y + 4.0), s = cross(ax, p - uEye); float l = length(s); s = l > 0.001 ? s / l : vec3(1.0, 0.0, 0.0); vF = f; vP = p + s * 4.6 * position.x; vQ = position.xy; vec4 v = modelViewMatrix * vec4(vP, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vP; varying float vZ, vF; uniform vec2 uRes; uniform float uTime; uniform sampler2D uDetail; uniform vec3 uBeamC; uniform vec4 uBeam;
      ${DEPTH_GLSL}
      void main() { float a = exp(-vQ.x * vQ.x * 3.2) * (1.0 - smoothstep(0.75, 1.0, abs(vQ.x))), m = texture2D(uDetail, vec2(vP.x + vP.z, vP.y) * 0.035 + uTime * 0.003).r; a *= mix(0.5, 1.4, m) * smoothstep(0.0, 4.0, viewDepth(gl_FragCoord.xy / uRes) - vZ) * smoothstep(1.0, 9.0, vZ) * (1.0 - 0.5 * vF); gl_FragColor = vec4(uBeamC * uBeam.w * a * 0.0085, 0.0); }`,
  })); m.frustumCulled = false; m.renderOrder = 3; q.dispose(); return m;
}

/** A soft ball of light, or a line of it: whatever the country's own story needs to shine. Room axes. `a` and `b` its ends. */
export function glowMesh(world: World, u: CaveUniforms, n: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> & { put(i: number, a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color | Rgb): void } {
  const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.getAttribute('position')); const A4 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), C = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aA', A4); g.setAttribute('aB', B); g.setAttribute('aC3', C); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, ...u },
    vertexShader: /* glsl */ `attribute vec4 aA; attribute vec3 aB, aC3; varying vec2 vQ; varying vec3 vC; varying float vZ, vL, vR; uniform vec3 uEye; void main() { vec3 mid = (aA.xyz + aB) * 0.5, ax = aB - aA.xyz; float L = length(ax); vec3 to = normalize(uEye - mid), y = L > 0.01 ? ax / L : normalize(cross(to, vec3(1.0, 0.01, 0.0))), s = normalize(cross(y, to) + 1e-5); vec3 p = mid + s * aA.w * position.x + y * (L * 0.5 + aA.w) * position.y; vQ = vec2(position.x, position.y * (L * 0.5 + aA.w) / max(aA.w, 1e-3)); vL = L * 0.5 / max(aA.w, 1e-3); vR = aA.w; vC = aC3; vec4 v = modelViewMatrix * vec4(p, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; if (aA.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vC; varying float vZ, vL, vR; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float d = length(vec2(vQ.x, max(0.0, abs(vQ.y) - vL))); if (d > 1.0) discard; float a = (1.0 - d) * (1.0 - d); gl_FragColor = vec4(vC * (a * a * 1.6 + a * 0.3) * smoothstep(-vR, vR, viewDepth(gl_FragCoord.xy / uRes) - vZ), 0.0); }`,
  })); m.frustumCulled = false; m.renderOrder = 4; q.dispose();
  return Object.assign(m, { put(i: number, a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color | Rgb) { A4.setXYZW(i, a.x, a.y, a.z, r); B.setXYZ(i, b.x, b.y, b.z); if (Array.isArray(c)) C.setXYZ(i, c[0], c[1], c[2]); else C.setXYZ(i, c.r, c.g, c.b); A4.needsUpdate = B.needsUpdate = C.needsUpdate = true; } });
}
