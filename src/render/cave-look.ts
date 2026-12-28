import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { Theme } from '../universe/cave';
import type { Mood } from './cave-dress';
import { LAMPS, patchLit, type LitUniforms } from './lit';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import type { World } from './world';

/**
 * What a cave is made of. Most of its light never moves, so it is worked out once for every corner of the rock (aL: colour, and
 * the part that is daylight; aD: which way it comes from), shadows and all. Lamps that move, and the one on your head, are added.
 */
export interface CaveUniforms {
  [k: string]: THREE.IUniform;
  uDetail: { value: THREE.Texture }; uTime: { value: number }; /** Daylight, for holes in the roof. */ uSky: { value: THREE.Color }; /** Where the eye is, room axes. */ uEye: { value: THREE.Vector3 };
  uRock: { value: THREE.Color }; uAlt: { value: THREE.Color }; uFloor: { value: THREE.Color }; uVein: { value: THREE.Color }; uHue: { value: THREE.Color }; uHue2: { value: THREE.Color }; uHaze: { value: THREE.Color }; uWaterC: { value: THREE.Color };
  uThick: { value: number }; uWet: { value: number };
}
const C = (c: Rgb) => ({ value: new THREE.Color().setRGB(c[0], c[1], c[2]) });
export const caveUniforms = (world: World, m: Mood): CaveUniforms => ({ uDetail: { value: world.tex.detail }, uTime: { value: 0 }, uSky: { value: new THREE.Color(1, 1, 1) }, uEye: { value: new THREE.Vector3() }, uRock: C(m.rock), uAlt: C(m.alt), uFloor: C(m.floor), uVein: C(m.vein), uHue: C(m.hue), uHue2: C(m.hue2), uHaze: C(m.haze), uWaterC: C(m.water), uThick: { value: m.thick }, uWet: { value: m.wet } });

/** The same light and air as everything else in the room, but with lamps of its own: only the glow round the visitor, since the rest is baked in. */
export const rockLit = (lit: LitUniforms): LitUniforms => ({ ...lit, uLampN: { value: 1 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) } });

const PARS = /* glsl */ `
  uniform sampler2D uDetail; uniform float uTime, uWet; uniform vec3 uSky, uEye, uRock, uAlt, uFloor, uVein, uHue, uHue2;`;

export function rockMaterial(lit: LitUniforms, u: CaveUniforms, theme: Theme): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }), is = (...t: Theme[]) => t.includes(theme);
  return patchLit(m, lit, {
    key: `cave-${theme}`, uniforms: u,
    vertPars: 'attribute vec4 aL, aM; attribute vec3 aD; varying vec4 vL, vM; varying vec3 vP, vLN, vDi;',
    vertBegin: 'vL = aL; vM = aM; vDi = aD; vP = position; vLN = normal;',
    fragPars: `${PARS} uniform mat4 modelViewMatrix; varying vec4 vL, vM; varying vec3 vP, vLN, vDi;
      vec3 gN; vec3 gE; float gW, gR;
      vec4 tri(vec3 p, float s, vec3 w) { p /= s; return texture2D(uDetail, p.zy) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
      vec3 triN(vec3 p, float s, vec3 w, out vec2 hw) {
        p /= s; vec4 a = texture2D(uDetail, p.zy), b = texture2D(uDetail, p.xz), c = texture2D(uDetail, p.xy); hw = vec2(a.r * w.x + b.r * w.y + c.r * w.z, a.a * w.x + b.a * w.y + c.a * w.z);
        return vec3(0.0, a.b - 0.5, a.g - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z;
      }`,
    color: /* glsl */ `
      {
        vec3 ln = normalize(vLN), w = pow(abs(ln), vec3(4.0)); w /= w.x + w.y + w.z;
        vec2 h0, h1, h2, h3, h4; vec3 q = vP + vec3(0.0, vP.x * 0.13, 0.0);
        vec3 n0 = triN(q, 0.9, w, h0), n4 = triN(q, 0.31, w, h4), n1 = triN(q, 3.1, w, h1), n2 = triN(q, 9.7, w, h2); h3 = tri(q, 41.0, w).ra;
        float vd = length(vViewPosition), near = 1.0 - smoothstep(5.0, 22.0, vd), level = smoothstep(0.5, 0.86, ln.y), ao = vM.x;
        float close = 1.0 - smoothstep(2.0, 9.0, vd); gN = normalize(ln - (n4 * 0.9 * close + n0 * 1.25 * near + n1 * 2.6 + n2 * 1.6) * mix(1.0, 0.55, level) * ${is('ice') ? '0.55' : is('lava') ? '0.9' : '1.15'});
        float v = h2.x * 0.5 + h3.x * 0.5 + (h1.x - 0.5) * 0.25;
        vec3 c = mix(uRock, uAlt, smoothstep(0.42, 0.62, v));
        ${is('bone', 'flooded') ? 'float bed = sin(vP.y * 5.2 + h3.x * 9.0 + h2.x * 3.0), bed2 = sin(vP.y * 17.0 + h2.x * 7.0); c *= 1.0 + (0.24 * bed + 0.1 * bed2) * (1.0 - level); c = mix(c, uVein, smoothstep(0.7, 0.95, bed) * 0.35 * (1.0 - level));' : ''}
        ${is('crystal') ? 'float vn = smoothstep(0.022, 0.004, abs(h2.x - 0.5 + (h1.x - 0.5) * 0.22 + (h0.x - 0.5) * 0.04)) * smoothstep(0.42, 0.6, h3.x); c = mix(c, uVein, vn * 0.75); gE += uHue * vn * 0.05;' : ''}
        // Whatever has come down lies in the low places, and grime in the deep ones.
        c = mix(c, uFloor * (0.75 + 0.5 * h1.x), level * smoothstep(0.35, 0.6, h1.x * 0.5 + h2.x * 0.5 + level * 0.18));
        c *= mix(1.0, mix(0.78, 1.18, smoothstep(0.34, 0.6, h0.x)), near); c *= mix(1.0, mix(0.86, 1.12, smoothstep(0.35, 0.6, h4.x)), close); c *= mix(0.42, 1.18, smoothstep(0.28, 0.62, h1.x));
        // Cracks: where the big shapes change their minds, and finer ones across those.
        float cr = smoothstep(0.02, 0.0, abs(h1.x - 0.47 + (h0.x - 0.5) * 0.07)) * (1.0 - level * 0.75), cr2 = smoothstep(0.03, 0.0, abs(h0.x - 0.53)) * near * smoothstep(0.45, 0.6, h2.x) * (1.0 - level * 0.6); c *= 1.0 - max(cr * 0.8, cr2 * 0.55)${is('ice') ? ' * 0.2' : ''};
        float peb = level * (1.0 - smoothstep(0.17, 0.25, h0.y)) * near; c = mix(c, uRock * 0.7, peb * 0.6);
        gW = clamp(vM.y * uWet * smoothstep(0.62, 0.36, h2.x * 0.7 + h1.x * 0.3 - 0.1 * level) * 1.3, 0.0, 1.0); gE = vec3(0.0);
        ${is('fungal') ? `float moss = clamp(vM.z * smoothstep(0.4, 0.6, h1.x + h2.x * 0.4 - 0.12), 0.0, 1.0); c = mix(c, mix(uVein, uVein * vec3(0.5, 0.8, 0.6), h0.x) * (0.5 + h0.x), moss); gN = normalize(gN + n0 * moss * 1.2); gW *= 1.0 - moss * 0.8;
          float sp = 1.0 - smoothstep(0.05, 0.14, h0.y), on = smoothstep(0.52, 0.66, h3.x * 0.4 + h2.x * 0.6 + vM.z * 0.12); gE += mix(uHue, uHue2, step(0.55, h3.x)) * sp * on * near * 1.3; gE += uHue * moss * 0.012;` : ''}
        ${is('ice') ? `vec3 V = normalize(vP - uEye), deep = vP + V * 0.35; float in1 = tri(deep, 2.3, w).r, in2 = tri(vP + V * 0.9, 5.9, w).r; float crack = smoothstep(0.045, 0.0, abs(in1 - 0.5)) + 0.7 * smoothstep(0.03, 0.0, abs(in2 - 0.52));
          float clear = (1.0 - level * 0.8) * smoothstep(0.7, 0.4, h2.x); c = mix(c, uAlt * (0.4 + in2), clear * 0.75); c = mix(c, vec3(0.75, 0.88, 0.95), crack * clear * 0.4); gW = max(gW, clear * 0.8); float snow = level * smoothstep(0.45, 0.62, h2.x + ln.y * 0.1); c = mix(c, vec3(0.72, 0.8, 0.86), snow * 0.7); gW *= 1.0 - snow;` : ''}
        ${is('lava') ? `float hot = vM.z, pat = abs(h1.x - 0.5 + (h0.x - 0.5) * 0.22), run = smoothstep(0.075 * hot, 0.0, pat) * smoothstep(0.2, 0.75, hot + (h3.x - 0.5) * 0.9 + (h2.x - 0.5) * 0.5), beat = 0.72 + 0.28 * sin(uTime * 0.7 + h3.x * 30.0);
          gE += mix(uHue * 0.5, uHue2 * 1.6, run * run) * run * 3.6 * beat * hot * smoothstep(0.38, 0.62, h3.x * 0.6 + hot * 0.45); gE += uHue * smoothstep(0.3, 1.0, hot) * 0.05 * smoothstep(0.17, 0.0, pat); c = mix(c, vec3(0.012), run);` : ''}
        ${is('crystal') ? 'float gl = step(0.955, h0.y) * near; gE += mix(uHue, vec3(1.0), 0.4) * gl * (vL.r + vL.g + vL.b) * 0.18;' : ''}
        c *= mix(1.0, 0.55, gW);
        diffuseColor.rgb = max(c, vec3(0.0)) * mix(0.3, 1.0, ao);
        gR = mix(${is('ice') ? '0.62' : '0.93'}, ${is('ice') ? '0.12' : '0.2'}, gW);
      }`,
    normal: 'normal = normalize(mat3(modelViewMatrix) * gN);',
    rough: 'roughnessFactor = gR;',
    gloss: '1.0',
    emissive: /* glsl */ `
      {
        vec3 E = vL.rgb + uSky * vL.w, ln = normalize(vLN), V = normalize(uEye - vP); float way = length(vDi), lift = clamp((0.22 + dot(gN, vDi)) / (0.22 + max(dot(ln, vDi), -0.05)), 0.08, 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * E * lift * 0.3183;
        // Light on wet stone.
        vec3 H = normalize(vDi / max(way, 0.01) + V); float sh = pow(max(dot(gN, H), 0.0), mix(24.0, 130.0, gW)) * gW * way;
        totalEmissiveRadiance += E * sh * ${is('ice') ? '0.5' : '0.34'};
        ${is('ice') ? 'totalEmissiveRadiance += (uHue * 0.35 + E * uHue * 0.028) * gW * 0.09 * (0.5 + 1.5 * pow(1.0 - max(dot(gN, V), 0.0), 2.0));' : ''}
        totalEmissiveRadiance += gE;
      }`,
  });
}

/** Everything that was put in the cave and is not the cave. Instanced: aT tint, aG what its shine is multiplied by, aW the light where it stands. */
export function thingMaterial(lit: LitUniforms, u: CaveUniforms): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 }), lit, {
    key: 'cave-thing', uniforms: u,
    vertPars: 'uniform float uTime; attribute vec4 aC, aE, aT, aG, aW; varying vec4 vC, vE, vW; varying vec3 vWP; varying vec3 vLQ;',
    vertBegin: `vC = vec4(aC.rgb * aT.rgb, aC.a); float kin = smoothstep(0.4, 0.25, aC.a); if (aT.w > 1.5) vC.rgb = aC.rgb * mix(vec3(1.0), aT.rgb, kin); vE = vec4(aE.rgb * (aT.w > 1.5 ? aT.rgb : aG.rgb), aE.a); vW = aW; vLQ = position;
      #ifdef USE_INSTANCING
        vec4 iw = instanceMatrix * vec4(transformed, 1.0); vWP = iw.xyz; float ph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;
      #else
        vWP = transformed; float ph = 0.0;
      #endif
      vE.rgb *= 0.86 + 0.14 * sin(uTime * (0.5 + 0.2 * sin(ph)) + ph * 9.0);`,
    fragPars: `${PARS} varying vec4 vC, vE, vW; varying vec3 vWP, vLQ; float gT;`,
    color: `vec4 dt = texture2D(uDetail, vLQ.xz * 0.9 + vLQ.y * 0.4), dt2 = texture2D(uDetail, vLQ.zy * 2.3 + vLQ.x); diffuseColor.rgb = vC.rgb * (0.72 + 0.56 * dt.r) * mix(0.8, 1.2, dt2.r); gT = vE.a;`,
    normal: 'normal = normalize(normal + vec3((dt.gb - 0.5) * 0.35 + (dt2.gb - 0.5) * 0.3, 0.0) * smoothstep(0.1, 0.5, vC.a));',
    rough: 'roughnessFactor = clamp(vC.a + (dt.r - 0.5) * 0.2 * vC.a, 0.05, 1.0);',
    gloss: '1.0',
    emissive: /* glsl */ `
      {
        vec3 E = vW.rgb + uSky * vW.w, V = normalize(vViewPosition); float up = dot(normal, uUpV), rim = pow(1.0 - max(dot(normal, V), 0.0), 2.5);
        totalEmissiveRadiance += diffuseColor.rgb * E * (0.62 + 0.38 * up) * 0.3183 + E * gT * rim * 0.05;
        totalEmissiveRadiance += vE.rgb * mix(1.0, 0.55 + 1.6 * rim, gT);
        // Something moves about inside the clear ones.
        totalEmissiveRadiance += vE.rgb * gT * 1.4 * smoothstep(0.62, 0.8, texture2D(uDetail, vLQ.xy * 0.7 + V.xy * 0.13 + uTime * 0.004).r);
      }`,
  });
}

/** Rock that has not made its mind up. */
export function meltMaterial(lit: LitUniforms, u: CaveUniforms): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.7, color: 0x080606 }), lit, {
    key: 'cave-melt', uniforms: u, vertPars: 'varying vec3 vP;', vertBegin: 'vP = position;', fragPars: `${PARS} varying vec3 vP;`,
    emissive: /* glsl */ `
      vec2 p = vP.xz, d = vec2(uTime * 0.012, uTime * 0.007); vec4 a = texture2D(uDetail, p / 7.0 + d), b = texture2D(uDetail, p / 2.6 - d * 1.7 + (a.gb - 0.5) * 0.25), e = texture2D(uDetail, p / 13.0 + d * 0.4);
      float crust = smoothstep(0.38, 0.5, b.r * 0.45 + a.r * 0.35 + e.r * 0.2), edge = smoothstep(0.1, 0.0, abs(crust - 0.35));
      totalEmissiveRadiance += mix(uHue2 * vec3(1.0, 0.75, 0.5) * 3.2, uHue * 0.07, crust) + uHue * edge * 0.9;`,
  });
}

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** Still water, over the picture: what is under it goes green and then dark, and lamps lie on top of it. */
export function waterMaterial(world: World, lit: LitUniforms, u: CaveUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...OVER, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, ...u, uLampN: lit.uLampN, uLamp: lit.uLamp, uLampC: lit.uLampC, uUpV: lit.uUpV, uHead: { value: 0 }, uRing: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: 'attribute float aR; varying vec3 vP, vV; varying float vR; void main() { vP = position; vR = aR; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `
      varying vec3 vP, vV; varying float vR; uniform sampler2D uDetail; uniform vec3 uSky, uHue, uHaze, uWaterC, uUpV; uniform float uTime, uLampN, uHead; uniform vec4 uLamp[${LAMPS}], uRing; uniform vec3 uLampC[${LAMPS}]; uniform vec2 uRes;
      ${DEPTH_GLSL}
      void main() {
        float z = -vV.z, d = viewDepth(gl_FragCoord.xy / uRes); if (d < z - 0.01) discard;
        vec3 V = normalize(-vV); float mu = max(dot(V, uUpV), 0.02), room = (d - z) / z * length(vV), deep = room * mu;
        vec4 a = texture2D(uDetail, vP.xz / 3.7 + uTime * vec2(0.006, 0.004)), b = texture2D(uDetail, vP.xz / 1.3 - uTime * vec2(0.009, 0.012)); vec2 s = (a.gb - 0.5) * 0.16 + (b.gb - 0.5) * 0.09;
        // Whoever wades leaves rings.
        vec2 r = vP.xz - uRing.xz; float l = length(r); s += r / max(l, 0.1) * sin(l * 9.0 - uTime * 7.0) * exp(-l * 0.9) * uRing.w * 0.16;
        vec3 N = normalize(uUpV + (vec3(1.0, 0.0, 0.0) - uUpV * uUpV.x) * s.x + (vec3(0.0, 0.0, 1.0) - uUpV * uUpV.z) * s.y); float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N), c = vec3(0.0), body = vec3(0.0);
        for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= uLampN) break; vec3 L = uLamp[i].xyz - vV; float q = length(L), k = max(0.0, 1.0 - q / (uLamp[i].w * 1.6)); L /= max(q, 0.01); c += uLampC[i] * k * (pow(max(dot(R, L), 0.0), 300.0) * 2.4 + pow(max(dot(R, L), 0.0), 24.0) * 0.035); body += uLampC[i] * k * k / (1.0 + q * q * 0.12); }
        c += vec3(1.0, 0.95, 0.87) * uHead * pow(max(dot(N, V), 0.0), 420.0) * 1.2; c += (uHaze * 0.08 + body * 0.01) * f * 2.0;
        float k = 1.0 - exp(-room * 0.62), al = max(k * 0.93, f * 0.75) * smoothstep(0.0, 0.07, deep); vec3 in0 = uWaterC * (0.25 + body * 0.7 + uSky * 0.0) * (0.35 + 0.65 * exp(-deep * 0.8));
        float shore = smoothstep(0.1, 0.02, deep) * smoothstep(0.0, 0.02, deep); c += vec3(0.5, 0.6, 0.6) * shore * 0.02 * (0.3 + body);
        float rim = smoothstep(1.0, 0.86, vR); gl_FragColor = vec4(in0 * k + c, al) * rim;
      }`,
  });
}

/** Air you can see: haze over distance, thicker round every lamp, and the beam from your own. */
export function hazeMesh(world: World, lit: LitUniforms, u: CaveUniforms): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.PlaneGeometry(2, 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...OVER, uniforms: { ...world.pipe.depthUniforms, ...u, uLampN: lit.uLampN, uLamp: lit.uLamp, uLampC: lit.uLampC, uHead: { value: 0 }, uToRoom: { value: new THREE.Matrix3() } },
    vertexShader: 'varying vec3 vR; void main() { vR = vec3(position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vR; uniform vec3 uHaze, uEye; uniform mat3 uToRoom; uniform sampler2D uDetail; uniform float uLampN, uThick, uHead, uTime; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform vec2 uRes;
      ${DEPTH_GLSL}
      ${NOISE_GLSL}
      void main() {
        float k = length(vR), T = min(viewDepth(gl_FragCoord.xy / uRes) * k, 90.0); vec3 d = vR / k, c = vec3(0.0), w = uToRoom * d;
        for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= uLampN) break; vec3 L = uLamp[i].xyz; float b = dot(L, d), h = sqrt(max(dot(L, L) - b * b, 0.0) + 0.09), R = uLamp[i].w; c += uLampC[i] * max(0.0, 1.0 - h / R) * (atan((T - b) / h) + atan(b / h)) / h; }
        // It hangs in sheets, and the sheets drift.
        vec3 p = uEye + w * min(T * 0.6, 7.0); float n = texture2D(uDetail, p.xz / 19.0 + p.y / 23.0 + uTime * 0.0025).r * 0.6 + texture2D(uDetail, p.xy / 11.0 + p.z / 17.0 - uTime * 0.004).r * 0.4; n = mix(0.55, 1.5, smoothstep(0.3, 0.7, n));
        float beam = smoothstep(0.62, 0.98, -d.z) * (1.0 - exp(-T * 0.22)), a = 1.0 - exp(-T * uThick * 0.7 * n);
        vec3 o = c * uThick * 0.24 * n + uHaze * a * 0.16 + vec3(1.0, 0.94, 0.85) * beam * uHead * uThick * 0.3 * n;
        o += (hash12(gl_FragCoord.xy) - 0.5) * 0.0025;
        gl_FragColor = vec4(max(o, vec3(0.0)), a * 0.82);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 2;
  return m;
}

/** Daylight through a hole somewhere above. */
export function shaftMesh(world: World, u: CaveUniforms, list: readonly { top: THREE.Vector3; foot: THREE.Vector3; r: number }[]): THREE.Mesh {
  const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.getAttribute('position'));
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => [...s.top.toArray(), s.r])), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => [...s.foot.toArray(), s.r * 1.9])), 4)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, ...u },
    vertexShader: /* glsl */ `attribute vec4 aA, aB; varying vec2 vQ; varying vec3 vP; varying float vZ, vK, vF; uniform vec3 uEye;
      void main() { float f = position.y * 0.5 + 0.5; vec3 ax = normalize(aB.xyz - aA.xyz), p = mix(aA.xyz, aB.xyz, f), s = cross(ax, p - uEye); float l = length(s), r = mix(aA.w, aB.w, f) * 1.6; s = l > 0.001 ? s / l : vec3(1.0, 0.0, 0.0);
        vF = f; vK = 1.0 / max(l / max(length(p - uEye), 0.01), 0.3); vP = p + s * r * position.x; vQ = position.xy; vec4 v = modelViewMatrix * vec4(vP, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vP; varying float vZ, vK, vF; uniform vec2 uRes; uniform float uTime; uniform sampler2D uDetail; uniform vec3 uSky;
      ${DEPTH_GLSL}
      void main() { float x = vQ.x * 1.6, a = exp(-x * x * 2.2) * (1.0 - smoothstep(0.8, 1.0, abs(vQ.x))); float n = texture2D(uDetail, vec2(vQ.x * 0.35 + vP.x * 0.05, vP.y * 0.012 + uTime * 0.003)).r, m = texture2D(uDetail, vec2(vP.x + vP.z, vP.y) * 0.09 + uTime * 0.005).r;
        a *= mix(0.4, 1.5, smoothstep(0.3, 0.7, n)) * mix(0.6, 1.3, m) * smoothstep(0.0, 1.0, viewDepth(gl_FragCoord.xy / uRes) - vZ) * smoothstep(0.3, 2.5, vZ) * (1.0 - 0.65 * vF);
        gl_FragColor = vec4(uSky * vec3(0.8, 0.93, 1.0) * a * vK * 0.085, 0.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 3; q.dispose();
  return m;
}

/** What is in the air. It drifts towards the way out, for anybody who cares to notice. `kind`: 0 dust, 1 embers, 2 spores, 3 frost. */
export function moteMesh(world: World, lit: LitUniforms, u: CaveUniforms, kind: number): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = 1100, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1).map((x) => Math.abs(x)), 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, uniforms: { ...world.pipe.depthUniforms, ...u, uLampN: lit.uLampN, uLamp: lit.uLamp, uLampC: lit.uLampC, uHead: { value: 0 }, uGone: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `varying vec3 vC; uniform vec3 uEye, uGone, uHue, uHue2; uniform float uTime, uLampN, uHead; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform vec2 uRes;
      ${DEPTH_GLSL}
      void main() {
        const float S = 15.0; float a = position.x * 40.0, own = step(position.z, ${kind === 0 ? '0.0' : kind === 1 ? '0.3' : kind === 2 ? '0.35' : '0.0'});
        vec3 q = position.xyz * S + uGone * (0.7 + 0.6 * position.y) + vec3(sin(uTime * 0.21 + a) * 0.6, ${kind === 1 ? 'uTime * (0.25 + 0.5 * position.x) * own' : kind === 2 ? 'sin(uTime * 0.17 + a) * 0.5' : '-uTime * (0.02 + 0.04 * position.x)'}, cos(uTime * 0.19 + a * 1.3) * 0.6), p = uEye + mod(q - uEye, S) - S * 0.5;
        vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float d = -v.z; vec2 uv = gl_Position.xy / gl_Position.w * 0.5 + 0.5; vec3 c = vec3(0.004);
        for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= uLampN) break; float l = length(uLamp[i].xyz - v.xyz), k = max(0.0, 1.0 - l / uLamp[i].w); c += uLampC[i] * k * k / (1.0 + l * l * 0.3) * 0.16; }
        c += vec3(1.0, 0.94, 0.85) * uHead * smoothstep(0.7, 0.96, d / length(v.xyz)) * 0.55 / (0.5 + d * d * 0.2);
        c += own * mix(uHue, uHue2, step(0.5, fract(a * 3.7))) * (0.6 + 0.4 * sin(uTime * 2.0 + a * 7.0)) * ${kind === 1 ? '7.0' : '3.4'};
        float px = (0.007 + 0.012 * position.y * position.y) * (1.0 + own) * projectionMatrix[1][1] * uRes.y * 0.5 / max(d, 0.1), w = clamp(px, 1.3, 8.0); gl_PointSize = w;
        vC = c * min(px * px / (w * w), 1.0) * smoothstep(0.3, 1.0, d) * smoothstep(7.5, 4.5, d) * step(d, viewDepth(uv)) * 2.2; if (d < 0.2) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - d), 0.0); }',
  }));
  m.frustumCulled = false; m.renderOrder = 4;
  return m;
}

/** The way out, seen from in here: a bright place where the sky must be. */
export function doorMesh(u: CaveUniforms, world: World): THREE.Mesh {
  const g = new THREE.PlaneGeometry(5.4, 5.4), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...OVER, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, ...u }, vertexShader: 'varying vec2 vQ; varying float vZ; void main() { vQ = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `varying vec2 vQ; varying float vZ; uniform vec3 uSky; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float d = viewDepth(gl_FragCoord.xy / uRes) - vZ, r = length(vQ); if (d < -0.02) discard; float a = smoothstep(1.0, 0.25, r); gl_FragColor = vec4(uSky * vec3(0.9, 0.96, 1.0) * (0.75 * a + 0.12), a * 0.96); }`,
  }));
  m.renderOrder = 1; m.frustumCulled = false;
  return m;
}
