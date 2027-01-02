import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { patchLit, type LitUniforms } from '../../../render/lit';
import { DEPTH_GLSL, NOISE_GLSL } from '../../../render/shaders/common';
import type { World } from '../../../render/world';

/** What the orchard is made of: one shader for everything solid, one for water, one for fruit too far off to walk on, and the see-through things over them. */
export interface Shared { uT: THREE.IUniform<number>; /** Towards the sun, the axes everything here is in. */ uS: THREE.IUniform<THREE.Vector3>; /** What the sun is worth just now, 0 to 1, by colour. */ uSun: THREE.IUniform<THREE.Color>; uDetail: THREE.IUniform<THREE.Texture>; /** Colour of the far air, and how much of it there is to a metre. */ uHaze: THREE.IUniform<THREE.Vector4> }
export const shared = (w: World): Shared => ({ uT: { value: 0 }, uS: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(1, 1, 1) }, uDetail: { value: w.tex.detail }, uHaze: { value: new THREE.Vector4(0, 0, 0, 0) } });
/** One small world's own light: where its middle is from the camera, how big it is (0: nothing in the way of the sun; under 0: no sun at all), and its sky. */
export interface Own { [k: string]: THREE.IUniform; uWC: { value: THREE.Vector3 }; uWR: { value: number }; uAir: { value: THREE.Color }; /** 0 to 1: how far on in growing or ripening, whatever that is here. */ uRipe: { value: number }; uRipeC: { value: THREE.Color } }
export const own = (R: number, air: Rgb, k: number): Own => ({ uWC: { value: new THREE.Vector3() }, uWR: { value: R }, uAir: { value: new THREE.Color(...air).multiplyScalar(k) }, uRipe: { value: 0 }, uRipeC: { value: new THREE.Color(1, 0.4, 0.2) } });

/** Day and night on a ball a few steps round: the ground itself is in the way of the sun. */
const DAY = /* glsl */ `
  uniform vec3 uS, uAir, uSun; uniform float uWR; varying vec3 vQ;
  float gDay; vec3 gDayC, gSky;
  void dayAt(vec3 n) {
    if (uWR <= 0.0) { gDay = uWR < 0.0 ? 0.0 : 1.0; gDayC = vec3(gDay); gSky = vec3(0.0); return; }
    float r = max(length(vQ), 0.01), k = min(uWR / r, 1.0), mu = dot(vQ, uS) / r, m = mu + sqrt(max(0.0, 1.0 - k * k));
    gDay = smoothstep(-0.05, 0.13, m); gDayC = gDay * mix(vec3(1.0, 0.5, 0.25), vec3(1.0), smoothstep(0.0, 0.4, m));
    gSky = uAir * uSun * mix(vec3(1.0, 0.62, 0.6), vec3(1.0), smoothstep(-0.05, 0.35, mu)) * smoothstep(-0.32, 0.4, mu) * (0.6 + 0.4 * dot(n, mat3(viewMatrix) * (vQ / r)));
  }`;
const SHADE = 'gDay; reflectedLight.directDiffuse *= gDayC;', HAZE = '0.0; { float far = length(vViewPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze.rgb, 1.0 - exp(-far * uHaze.w)); }';
export function solid(lit: LitUniforms, s: Shared, o: Own, grain = 1): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), lit, {
    key: 'orchard', uniforms: { ...s, ...o, uGrain: { value: grain } },
    vertPars: 'attribute vec2 aK; varying vec2 vK; varying vec3 vP, vN0, vQ; uniform vec3 uWC; uniform float uT;',
    vertBegin: /* glsl */ `vK = aK; vP = position; vN0 = normal;
      if (aK.x > 1.5 && aK.x < 2.5) transformed += aK.y * 0.07 * vec3(sin(uT * 1.7 + position.x * 1.1 + position.y), 0.4 * sin(uT * 2.3 + position.z * 1.3), cos(uT * 1.4 + position.z * 1.1 + position.x * 0.4));
      vQ = (modelMatrix * vec4(transformed, 1.0)).xyz - uWC;`,
    fragPars: `${DAY}\nvarying vec2 vK; varying vec3 vP, vN0; uniform sampler2D uDetail; uniform float uGrain, uRipe, uT; uniform vec3 uRipeC; uniform vec4 uHaze; uniform mat4 modelViewMatrix; vec3 gBump, gShine; float gRough;
      vec4 tri(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }`,
    color: /* glsl */ `{
      float k = vK.x; gBump = vec3(0.0); gShine = vec3(0.0); gRough = 0.86;
      bool leaf = k > 1.5 && k < 2.5, rough = (k > 0.5 && k < 1.5) || (k > 3.5 && k < 5.5) || k > 6.5;
      if (rough) {
        vec3 w = abs(vN0); w = w * w * w + 0.001; w /= w.x + w.y + w.z; bool bark = k < 4.5 && k > 3.5;
        vec3 p = vP / uGrain * (bark ? vec3(1.0, 0.22, 1.0) : vec3(1.0)); vec4 a = tri(p / 5.3, w), b = tri(p / 1.27 + 0.31, w);
        gBump = vec3(0.0, a.gb - 0.5) * w.x + vec3(a.g - 0.5, 0.0, a.b - 0.5) * w.y + vec3(a.gb - 0.5, 0.0) * w.z + 0.7 * (vec3(0.0, b.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(b.gb - 0.5, 0.0) * w.z);
        float v = 0.45 + 0.75 * a.r + 0.4 * (b.r - 0.5) + 0.1;
        if (k > 6.5 && k < 7.5) { gBump *= 0.35; v = 0.9 + 0.12 * (a.r - 0.5); gRough = 0.55; gShine = vec3(0.5, 0.6, 0.9) * smoothstep(0.93, 0.97, fract(dot(floor(vP * 26.0), vec3(0.137, 0.317, 0.731)) * 7.7)) * 0.7 * step(0.6, b.r); }
        else if (k > 7.5) { float s = smoothstep(0.42, 0.62, a.r + 0.3 * (b.a - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.025), 0.8 * s); gRough = mix(0.8, 0.24, s); gBump *= 1.5; }
        else if (bark) { v *= 0.55 + 0.75 * smoothstep(0.12, 0.42, b.a); gBump *= 1.6; }
        else if (k > 4.5) { v *= 0.7 + 0.4 * smoothstep(0.05, 0.3, a.a); gBump *= 1.4; }
        diffuseColor.rgb *= clamp(v, 0.25, 1.6);
      }
      if (k > 2.5 && k < 3.5) { gShine = diffuseColor.rgb * vK.y; diffuseColor.rgb *= 0.2; }
      if (k > 5.5 && k < 6.5) gRough = 0.24 + 0.3 * vK.y;
      // Ripening comes over a thing from the sunny side.
      if (uRipe > 0.0 && !(k > 2.5 && k < 3.5)) { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), at = dot(normalize(vQ), normalize(vec3(0.6, 0.6, 0.5))) * 0.5 + 0.5; diffuseColor.rgb = mix(diffuseColor.rgb, uRipeC * (0.25 + 2.6 * l), smoothstep(1.0 - uRipe, 1.25 - uRipe, at) * (leaf ? 0.35 : 0.85)); }
    }`,
    normal: 'normal = normalize(normal - mat3(modelViewMatrix) * gBump * 1.15); dayAt(normal);',
    rough: 'roughnessFactor = gRough;',
    emissive: 'totalEmissiveRadiance += gShine + diffuseColor.rgb * gSky;',
    thin: 'gDayC * (vK.x > 1.5 && vK.x < 2.5 ? 1.0 : 0.0)', gloss: SHADE, wet: HAZE,
  });
}
/** A sea a few strokes across. `uWhale`: where she is from its middle, and how long. */
export function water(lit: LitUniforms, s: Shared, o: Own, deep: Rgb, shoal: Rgb, whale: THREE.IUniform<THREE.Vector4>, lift: THREE.IUniform<number>): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1 }), lit, {
    key: 'orchard-sea', uniforms: { ...s, ...o, uDeep: { value: new THREE.Color(...deep) }, uShoal: { value: new THREE.Color(...shoal) }, uWhale: whale, uLift: lift },
    vertPars: 'varying vec3 vP, vQ; uniform vec3 uWC; uniform float uT, uLift;',
    vertBegin: 'vP = position; transformed *= uLift; transformed += normal * 0.035 * (sin(uT * 1.3 + position.x * 1.9 + position.z) + sin(uT * 0.9 - position.y * 2.3 + position.z * 1.1)); vQ = (modelMatrix * vec4(transformed, 1.0)).xyz - uWC;',
    fragPars: `${DAY}\nvarying vec3 vP; uniform sampler2D uDetail; uniform float uT; uniform vec3 uDeep, uShoal; uniform vec4 uHaze, uWhale; uniform mat4 modelViewMatrix; vec3 gBump; float gFoam;
      vec4 tri(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }`,
    // The vertex colour says how shallow it is: red 0 deep to 1 at the shore.
    color: /* glsl */ `{
      vec3 w = abs(normalize(vP)); w = w * w * w; w /= max(w.x + w.y + w.z, 1e-3); float t = uT * 0.03; vec4 a = tri(vP / 6.1 + t, w), b = tri(vP / 2.3 - t * 1.7 + 0.4, w), c = tri(vP / 0.9 + t * 3.0, w);
      gBump = vec3(0.0, a.gb - 0.5) * w.x + vec3(a.g - 0.5, 0.0, a.b - 0.5) * w.y + vec3(a.gb - 0.5, 0.0) * w.z + 0.8 * (vec3(0.0, b.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(b.gb - 0.5, 0.0) * w.z);
      float sh = clamp(vColor.r, 0.0, 1.0), dim = uWhale.w > 0.0 ? smoothstep(1.0, 0.25, length(vP - uWhale.xyz) / uWhale.w) : 0.0;
      float lap = 0.5 + 0.5 * sin(sh * 26.0 - uT * 1.4 + a.r * 5.0); gFoam = smoothstep(0.62, 0.98, sh + 0.2 * (c.r - 0.5)) * (0.35 + 0.65 * lap) * smoothstep(0.42, 0.6, b.r + 0.25 * sh);
      vec3 q = mix(uDeep, uShoal, smoothstep(0.0, 0.85, sh)); q += uShoal * 0.35 * smoothstep(0.62, 0.8, c.a + 0.25 * sh) * sh; q *= (0.72 + 0.6 * a.r) * (1.0 - 0.5 * dim); diffuseColor.rgb = mix(q, vec3(0.85), gFoam);
    }`,
    normal: 'normal = normalize(normal - mat3(modelViewMatrix) * gBump * 0.8); dayAt(normal);',
    rough: 'roughnessFactor = mix(0.09, 0.8, gFoam);',
    emissive: '{ float f = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0); totalEmissiveRadiance += diffuseColor.rgb * gSky + gSky * (0.06 + 0.75 * f * f * f * f); }',
    gloss: SHADE, wet: HAZE,
  });
}
/** Blades of grass: a handful of points each, set by numbers that belong to the blade. `iA` foot and height, `iB` colour and lean. */
export function blades(lit: LitUniforms, s: Shared, o: Own): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), lit, {
    key: 'orchard-grass', uniforms: { ...s, ...o, uIn: { value: 1 }, uGrow: { value: 1 }, uFeet: { value: new THREE.Vector3() } },
    vertPars: 'attribute vec4 iA, iB; varying vec3 vQ, vG; varying float vH; uniform vec3 uWC, uFeet; uniform float uT, uIn, uGrow;',
    vertBegin: /* glsl */ `
      vec3 gu = normalize(iA.xyz) * uIn, ge = normalize(cross(gu, vec3(0.31, 0.2, 0.93))), gn = cross(gu, ge); float ga = iB.w * 6.2832, gh = abs(iA.w) * uGrow, gy = position.y, flower = step(iA.w, 0.0);
      vec3 gx = ge * cos(ga) + gn * sin(ga), gz = cross(gx, gu); float gust = sin(uT * 1.6 + dot(iA.xyz, vec3(0.7, 0.4, 0.9))) * 0.5 + 0.5, bend = (0.25 + 0.5 * fract(iB.w * 7.0) + 0.35 * gust) * gy * gy;
      vec3 away = iA.xyz - uFeet; float near = 1.0 - smoothstep(0.25, 0.85, length(away)); away -= gu * dot(away, gu);
      float wide = mix(0.034, 0.012, flower) * (1.0 - gy * gy * 0.9) + flower * smoothstep(0.86, 0.9, gy) * 0.055;
      transformed = iA.xyz + gx * position.x * wide * (0.7 + gh) + gz * bend * gh * mix(1.0, 0.35, flower) + gu * gy * gh * (1.0 - 0.3 * bend) * (1.0 - 0.55 * near) + away * near * gy * 0.9;
      vH = gy; vG = mix(iB.rgb, flower > 0.5 && gy < 0.85 ? vec3(0.1, 0.2, 0.04) : iB.rgb, flower); vQ = (modelMatrix * vec4(transformed, 1.0)).xyz - uWC;`,
    fragPars: `${DAY}\nvarying vec3 vG; varying float vH; uniform float uRipe, uIn; uniform vec3 uRipeC; uniform vec4 uHaze;`,
    color: 'diffuseColor.rgb = vG * (0.52 + 0.66 * vH); if (uRipe > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uRipeC * (0.3 + vH) * 0.6, 0.35 * uRipe);',
    // Lit as the ground it stands on is, or a field of it sparkles.
    normal: 'normal = normalize(mat3(viewMatrix) * vQ * uIn + normal * 0.3); dayAt(normal);',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * gSky;', thin: '0.8 * gDayC', gloss: `0.25 * ${SHADE}`, wet: HAZE,
  });
}
/** Worlds nobody can get to: a ball each, and everything about it in a few numbers. */
export function fruitMat(lit: LitUniforms, s: Shared): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8 }), lit, {
    key: 'orchard-fruit', uniforms: { ...s },
    vertPars: 'attribute vec3 iA, iB, iD; attribute vec4 iP; varying vec3 vP, vA, vB, vD; varying vec4 vPar;', vertBegin: 'vP = position; vA = iA; vB = iB; vD = iD; vPar = iP;',
    fragPars: `varying vec3 vP, vA, vB, vD; varying vec4 vPar; uniform vec4 uHaze; uniform vec3 uSun; float gWetK; ${NOISE_GLSL}`,
    // iP: how fine, how banded, where the sea stands, where the ice starts.
    color: /* glsl */ `{
      vec3 q = normalize(vP); vec3 w = q * vPar.x * vec3(1.0, vPar.y, 1.0) + vA * 31.0; float n = vfbm(w, 4), m = vnoise(q * vPar.x * 5.0 + 7.0), land = smoothstep(vPar.z - 0.02, vPar.z + 0.03, n);
      vec3 c = mix(vA * (0.75 + 0.5 * n), vB * (0.55 + 0.9 * m), land); c = mix(c, vec3(0.86, 0.9, 0.95), smoothstep(vPar.w, vPar.w + 0.05, abs(q.y) + 0.24 * (n - 0.5)));
      float cl = smoothstep(0.52, 0.72, vfbm(q * 3.1 * vec3(1.0, 1.7, 1.0) + vB * 17.0, 3)); diffuseColor.rgb = mix(c, vec3(0.9), cl * 0.75); gWetK = (1.0 - land) * (1.0 - cl);
    }`,
    rough: 'roughnessFactor = mix(0.85, 0.35, gWetK);',
    emissive: '{ float f = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), d = smoothstep(-0.25, 0.5, dot(normal, uSunV)); totalEmissiveRadiance += vD * uSun * d * (0.05 + 1.5 * f * f * f) + vD * 0.03 * f; }', wet: HAZE,
  });
}
/** Leaves by the thousand: `iG` is light from any blossom near by. */
export function tuftMat(lit: LitUniforms, s: Shared): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62, vertexColors: true }), lit, {
    key: 'orchard-tuft', uniforms: { ...s }, vertPars: 'attribute vec3 iG; varying vec3 vG; uniform float uT;', vertBegin: 'vG = iG; transformed += normal * 0.05 * sin(uT * 0.9 + instanceMatrix[3].x * 0.07 + position.y * 3.0);',
    fragPars: 'varying vec3 vG; uniform vec4 uHaze;', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vG;', thin: '0.85', gloss: '0.4', wet: HAZE,
  });
}

// ---------------------------------------------------------------------------------------------
// Over the picture. There is no depth to test against there, so each looks it up.

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** Air round the worlds: a shell each, walked through a few steps at a time. */
export class Airs {
  readonly mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute;
  constructor(w: World, s: Shared, readonly n: number) {
    const o = new THREE.IcosahedronGeometry(1.06, 6), g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', o.attributes.position!); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, side: THREE.BackSide, uniforms: { ...w.pipe.depthUniforms, ...s },
      vertexShader: 'attribute vec4 iA, iB; varying vec3 vV, vC; varying vec4 vI; varying float vR; void main() { vC = (modelViewMatrix * vec4(iA.xyz, 1.0)).xyz; vR = iA.w; vI = iB; float deep = fract(iB.w), k = 1.0 + deep * 3.0; vV = (modelViewMatrix * vec4(iA.xyz + position * iA.w * k, 1.0)).xyz; gl_Position = iB.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(vV, 1.0); gl_Position.z = 0.0; }',
      // iB.w: thickness in tenths before the point, depth of the air as a part of the radius after it.
      fragmentShader: /* glsl */ `varying vec3 vV, vC; varying vec4 vI; varying float vR; uniform vec3 uS, uSun; uniform vec2 uRes; ${DEPTH_GLSL} ${NOISE_GLSL}
        void main() {
          vec3 d = normalize(vV); float deep = fract(vI.w), thick = floor(vI.w) * 0.1, H = deep * vR * 0.5, Ro = vR * (1.0 + deep * 3.0), b = dot(vC, d), q = b * b - dot(vC, vC) + Ro * Ro; if (q <= 0.0) discard;
          q = sqrt(q); float t0 = max(b - q, 0.0), t1 = min(b + q, viewDepth(gl_FragCoord.xy / uRes) / max(-d.z, 0.05)); if (t1 <= t0) discard;
          vec3 S = normalize(mat3(viewMatrix) * uS), L = vec3(0.0); float dt = (t1 - t0) / 7.0, t = t0 + dt * ign(gl_FragCoord.xy), beta = thick * 0.062 * sqrt(1.0 / H), here = smoothstep(vR * 1.5, vR * 1.05, length(vC)), tau = 0.0, fwd = max(dot(d, S), 0.0); fwd *= fwd; fwd *= fwd;
          for (int i = 0; i < 7; i++) {
            vec3 p = d * t - vC; float r = max(length(p), 0.01), mu = dot(p, S) / r, k = min(vR / r, 1.0), od = exp(-max(r - vR, 0.0) / H) * dt * beta, day = smoothstep(-0.3, 0.32, mu + 0.6 * sqrt(max(0.0, 1.0 - k * k)));
            L += exp(-tau) * od * day * mix(vec3(1.0, 0.42, 0.22) * (0.8 + 1.8 * fwd), vI.rgb, smoothstep(-0.12, 0.42, mu)) * (1.0 + 1.6 * fwd); tau += od; t += dt;
          }
          gl_FragColor = vec4(L * uSun * mix(2.3, 0.6, here), (1.0 - exp(-tau)) * mix(0.55, 0.3, here));
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; o.dispose();
  }
  set(i: number, c: THREE.Vector3, R: number, col: Rgb, thick: number, deep: number) { this.a.setXYZW(i, c.x, c.y, c.z, R); this.b.setXYZW(i, col[0], col[1], col[2], thick > 0.05 ? Math.round(thick * 10) + deep : 0); this.a.needsUpdate = this.b.needsUpdate = true; }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** Clouds you can put your knee through. Each is some puffs; a puff goes round its world at its own height. */
export class Puffs {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private at: Float32Array[]; n = 0; private L: THREE.InstancedBufferAttribute[];
  constructor(w: World, s: Shared, private max: number) {
    const q = new THREE.PlaneGeometry(2, 2); this.g.index = q.index; this.g.setAttribute('position', q.attributes.position!); this.at = [0, 1, 2, 3].map(() => new Float32Array(max * 4)); this.L = this.at.map((a, i) => { const b = new THREE.InstancedBufferAttribute(a, 4); this.g.setAttribute(`i${'ABCD'[i]}`, b); return b; }); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...OVER, uniforms: { ...w.pipe.depthUniforms, ...s, uFlash: { value: 0 } },
      // iA middle of the world and its radius; iB where it is from there and its size; iC the way it drifts, and how fast; iD colour and how solid.
      vertexShader: /* glsl */ `attribute vec4 iA, iB, iC, iD; varying vec2 vX; varying vec3 vV, vC; varying vec4 vI; varying float vR, vW, vS; uniform float uT;
        void main() { float a = iC.w * uT, c = cos(a), s = sin(a); vec3 k = iC.xyz, p = iB.xyz * c + cross(k, iB.xyz) * s + k * dot(k, iB.xyz) * (1.0 - c); vX = position.xy; vR = iB.w * (1.0 + 0.06 * sin(uT * 0.4 + iB.x * 3.0)); vS = fract(iB.x * 3.7 + iB.y * 1.9); vW = iA.w; vI = iD;
          vC = (modelViewMatrix * vec4(iA.xyz, 1.0)).xyz; vec3 v = (modelViewMatrix * vec4(iA.xyz + p, 1.0)).xyz; vV = v; v.xy += position.xy * vR * 1.25; gl_Position = v.z > -0.3 || iD.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vX; varying vec3 vV, vC; varying vec4 vI; varying float vR, vW, vS; uniform vec3 uS, uSun; uniform vec2 uRes; uniform float uT, uFlash; uniform sampler2D uDetail; ${DEPTH_GLSL}
        void main() {
          float r2 = dot(vX, vX); if (r2 > 1.0) discard; vec4 a = texture2D(uDetail, vX * 0.17 + vec2(vS, vS * 3.1) + uT * 0.002), b = texture2D(uDetail, vX * 0.42 + vec2(vS * 5.0, vS) - uT * 0.004);
          float e = sqrt(r2) + (a.r - 0.5) * 0.95 + (b.r - 0.5) * 0.42, al = smoothstep(0.86, 0.3, e) * smoothstep(1.0, 0.82, r2); if (al < 0.01) discard;
          vec3 n = normalize(vec3(vX + (a.gb - 0.5) * 1.3 + (b.gb - 0.5) * 0.7, sqrt(max(0.05, 1.0 - r2)))), S = normalize(mat3(viewMatrix) * uS), q = vV - vC; float l = max(length(q), 0.01), mu = dot(q, S) / l, k = min(vW / l, 1.0), day = smoothstep(-0.08, 0.2, mu + sqrt(max(0.0, 1.0 - k * k)));
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vV.z; al *= smoothstep(-0.35 * vR, 0.55 * vR, gap) * smoothstep(0.7, 2.6, -vV.z) * vI.w;
          vec3 c = vI.rgb * (uSun * day * mix(vec3(1.0, 0.55, 0.32), vec3(1.0), smoothstep(0.0, 0.4, mu + 0.1)) * (0.5 + 1.0 * max(0.0, 0.35 + 0.65 * dot(n, S))) + (vec3(0.2, 0.24, 0.38) * (0.3 + 0.9 * smoothstep(-0.3, 0.4, mu)) + vec3(0.12, 0.14, 0.2) * uFlash) * (0.7 + 0.3 * dot(n, q / l)));
          gl_FragColor = vec4(c * al, al);
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** One puff. Returns which it is. */
  add(c: THREE.Vector3, R: number, p: THREE.Vector3, size: number, axis: THREE.Vector3, rate: number, col: Rgb, solidity: number) { const i = this.n++; if (i >= this.max) { this.n--; return -1; } this.move(i, c, R); this.L[1]!.setXYZW(i, p.x, p.y, p.z, size); this.L[2]!.setXYZW(i, axis.x, axis.y, axis.z, rate); this.L[3]!.setXYZW(i, col[0], col[1], col[2], solidity); this.g.instanceCount = this.n; return i; }
  move(i: number, c: THREE.Vector3, R: number, p?: THREE.Vector3, size?: number) { this.L[0]!.setXYZW(i, c.x, c.y, c.z, R); this.L[0]!.needsUpdate = true; if (p) { this.L[1]!.setXYZW(i, p.x, p.y, p.z, size ?? this.L[1]!.getW(i)); this.L[1]!.needsUpdate = true; } }
  solid(i: number, k: number, col?: Rgb) { const a = this.L[3]!; if (col) a.setXYZW(i, col[0], col[1], col[2], k); else a.setW(i, k); a.needsUpdate = true; }
  get flash() { return (this.mesh.material as THREE.ShaderMaterial).uniforms.uFlash!; }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** Lights: soft round ones, stars in flower, sparks, and the thin bright edge of a far-off world's air. `rays` 0 a glow, 1 a star with points, 2 a rim. */
export class Glows {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private A: THREE.InstancedBufferAttribute; private B: THREE.InstancedBufferAttribute; n = 0;
  constructor(w: World, s: Shared, readonly max: number) {
    const q = new THREE.PlaneGeometry(2, 2); this.g.index = q.index; this.g.setAttribute('position', q.attributes.position!); this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.g.setAttribute('iA', this.A); this.g.setAttribute('iB', this.B); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...w.pipe.depthUniforms, ...s },
      vertexShader: /* glsl */ `attribute vec4 iA, iB; varying vec2 vX; varying vec3 vC, vV; varying float vK, vZ, vS; uniform float uT;
        void main() { vX = position.xy; vK = iB.w; vec3 v = (modelViewMatrix * vec4(iA.xyz, 1.0)).xyz; vZ = -v.z; vS = iA.w; vV = v; vC = iB.rgb * (vK > 1.5 ? 1.0 : 0.85 + 0.15 * sin(uT * 1.1 + iA.x * 0.37 + iA.z)); float s = iA.w; if (vK < 1.5) s = max(s, vZ * 0.004); v.xy += position.xy * s; gl_Position = iA.w <= 0.0 || v.z > -0.2 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vX; varying vec3 vC, vV; varying float vK, vZ, vS; uniform vec3 uS, uSun; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() { float r = length(vX); if (r > 1.0) discard; float gap = viewDepth(gl_FragCoord.xy / uRes) - vZ, see = smoothstep(-0.35 * vS, 0.1 * vS, gap); vec3 c;
          if (vK > 1.5) { float e = r * 1.28; vec3 S = normalize(mat3(viewMatrix) * uS); float day = smoothstep(-0.35, 0.5, dot(normalize(vec3(vX, 0.35)), S)); c = vC * uSun * day * exp(-max(e - 1.0, 0.0) * 11.0) * smoothstep(0.9, 1.0, e) * smoothstep(1.0, 0.8, r); }
          else { float a = atan(vX.y, vX.x + 1e-5), p = vK > 0.5 ? 0.5 + 0.5 * cos(a * 5.0) : 0.0, f = 1.0 - r; c = vC * (f * f * f * f * 1.1 + exp(-r * r * 160.0) * 5.0 + p * p * p * f * f * f * 0.5); }
          gl_FragColor = vec4(c * see, 0.0); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  add(p: THREE.Vector3, size: number, c: Rgb, k: number, rays = 0) { const i = this.n >= this.max ? this.max - 1 : this.n++; this.set(i, p, size, c, k, rays); this.g.instanceCount = this.n; return i; }
  set(i: number, p: THREE.Vector3, size: number, c: Rgb, k: number, rays = 0) { this.A.setXYZW(i, p.x, p.y, p.z, size); this.B.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, rays); this.A.needsUpdate = this.B.needsUpdate = true; }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** Rain that falls to the middle of whatever it is over. `iA` where from the middle it lands and how long after the others; one for a world, one for a cloud on a string. */
export class Rain {
  readonly mesh: THREE.Mesh; readonly u: { uC: THREE.IUniform<THREE.Vector3>; uLow: THREE.IUniform<number>; uHigh: THREE.IUniform<number>; uAmt: THREE.IUniform<number>; uUp: THREE.IUniform<THREE.Vector3>; uWide: THREE.IUniform<number> };
  constructor(w: World, s: Shared, n: number, rnd: () => number) {
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), A = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position!); for (let i = 0; i < n; i++) { const y = 2 * rnd() - 1, a = rnd() * 6.2832, c = Math.sqrt(1 - y * y); A.set([Math.cos(a) * c, y, Math.sin(a) * c, rnd()], i * 4); } g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    this.u = { uC: { value: new THREE.Vector3() }, uLow: { value: 0 }, uHigh: { value: 5 }, uAmt: { value: 1 }, uUp: { value: new THREE.Vector3() }, uWide: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...w.pipe.depthUniforms, ...s, ...this.u },
      vertexShader: /* glsl */ `attribute vec4 iA; varying float vA, vZ; uniform vec3 uC, uUp; uniform float uT, uLow, uHigh, uWide;
        void main() { float f = fract(uT * 1.7 + iA.w * 7.0), h = mix(uHigh, uLow, f); vec3 u = uWide > 0.0 ? uUp : iA.xyz, side = iA.xyz - u * dot(iA.xyz, u), p = uWide > 0.0 ? uC + side * uWide + u * h : uC + u * h; vec3 a = (modelViewMatrix * vec4(p, 1.0)).xyz, d = (modelViewMatrix * vec4(p + u * 0.55, 1.0)).xyz - a, x = cross(d, a); float l = length(x); x = l > 1e-4 ? x / l : vec3(1.0, 0.0, 0.0);
          vec3 v = a + d * (position.y + 0.5) + x * position.x * max(0.012, -a.z * 0.0012); vA = (0.5 - abs(position.y)) * smoothstep(0.0, 0.1, f) * smoothstep(45.0, 12.0, -a.z); vZ = -v.z; gl_Position = v.z > -0.3 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v, 1.0); }`,
      fragmentShader: `varying float vA, vZ; uniform float uAmt; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; gl_FragColor = vec4(vec3(0.4, 0.5, 0.66) * vA * uAmt, 1.0); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
