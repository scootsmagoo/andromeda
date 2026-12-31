import * as THREE from 'three';
import { MAP_Z } from './depth';
import { MAX_PIECES } from './breakerform';
import { patchLit, type LitUniforms } from './lit';

/** The skin of a Quiet Engine: one material for pieces that move by themselves, lit by the star, the planet, the ember and the shot. */
export interface SkinUniforms { [k: string]: THREE.IUniform }
export const skinUniforms = (detail: THREE.Texture, ember: THREE.Color, accent: THREE.Color): SkinUniforms => ({
  uDetail: { value: detail }, uEmber: { value: ember }, uAccent: { value: accent }, uTime: { value: 0 }, uCharge: { value: 0 }, uLife: { value: 1 },
  /** Per piece: shift and glow, then turn. */
  uPP: { value: Array.from({ length: MAX_PIECES }, () => new THREE.Vector4()) }, uPQ: { value: Array.from({ length: MAX_PIECES }, () => new THREE.Vector4(0, 0, 0, 1)) },
  uShineE: { value: new THREE.Color(0, 0, 0) }, uShineV: { value: new THREE.Vector3(1, 0, 0) },
  /** Ember and gathering shot: place in view space with reach, and strength. */
  uCoreV: { value: new THREE.Vector4(0, 0, 0, 1) }, uCoreE: { value: 0 }, uOpen: { value: 0 }, uShotV: { value: new THREE.Vector4(0, 0, 0, 1) }, uShotE: { value: 0 },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowPx: { value: 1 },
});

export const PIECE_GLSL = /* glsl */ `
  uniform vec4 uPP[${MAX_PIECES}]; uniform vec4 uPQ[${MAX_PIECES}];
  vec3 turnBy(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

const FRAG = /* glsl */ `
${MAP_Z}  uniform sampler2D uDetail, uShadow; uniform vec3 uEmber, uAccent, uShineE, uShineV; uniform float uTime, uCharge, uLife, uOpen, uCoreE, uShotE, uShadowOn, uShadowPx; uniform vec4 uCoreV, uShotV; uniform mat4 uShadowM;
  varying vec2 vM; varying vec4 vCol, vLt; varying vec3 vLP, vLN; varying float vGlow, vSeed2;
  float gSun, gMetal, gRough, gAo; vec3 gEmit; vec2 gTilt;
  vec3 sunX(vec3 p) { return sunAt(p) * gSun; }
  #define sunAt sunX
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  /** Plates in courses. x: joint, y: random per plate, zw: random tilt. */
  vec4 courses(vec2 p, vec2 size, float joint, float sd, float px) {
    float row = floor(p.y / size.y), x = p.x / size.x + h21(vec2(row, sd * 91.0)) * 7.0, c = floor(x), h = h21(vec2(c, row + sd * 57.0));
    vec2 f = vec2(fract(x), fract(p.y / size.y)), s = size;
    if (h > 0.6) { float q = floor(f.x * 2.0); f.x = fract(f.x * 2.0); s.x *= 0.5; h = h21(vec2(c * 3.1 + q, row + sd * 57.0)); }
    else if (h < 0.25) { float q = floor(f.y * 3.0); f.y = fract(f.y * 3.0); s.y /= 3.0; h = h21(vec2(c, row * 3.0 + q + 77.0 + sd * 57.0)); }
    vec2 d2 = min(f, 1.0 - f) * s; float d = min(d2.x, d2.y), k = (1.0 - smoothstep(joint, joint + px * 1.3, d)) * clamp(joint * 2.5 / px, 0.0, 1.0);
    return vec4(k, h, h21(vec2(h * 71.0, c)) - 0.5, h21(vec2(row, h * 93.0)) - 0.5);
  }
  /** Small steady lamps, thinned out by distance so there is always a scatter of them and never a haze. */
  vec3 lamps(vec2 p, float lv, float sd, float px) {
    vec2 size = vec2(31.0, 23.0) * exp2(lv), q = p / size, id = floor(q), f = (fract(q) - 0.5) * size; float a = h21(id + sd * 113.0 + lv * 17.0), b = h21(id.yx * 1.7 + sd * 31.0 + lv * 5.0);
    f -= (vec2(b, a * 13.0 - floor(a * 13.0)) - 0.5) * size * 0.6;
    float busy = smoothstep(0.5, 0.66, texture2D(uDetail, id * size / 2600.0 + sd).r), r = max(1.1 * exp2(lv * 0.55), px * 0.6);
    float m = smoothstep(r + px * 0.5, r - px * 0.5, length(f)) * min(1.0, 1.4 * exp2(lv * 0.55) / r);
    return mix(uEmber, vec3(0.75, 0.9, 1.0), step(0.55, b)) * m * step(a, 0.06 + 0.42 * busy) * (0.4 + 1.6 * b);
  }
  float shade(vec3 q, float slope) {
    vec2 s = vec2(uShadowPx); float v = 0.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) v += step(q.z - 0.0012, mapZ(texture2D(uShadow, q.xy + vec2(float(i), float(j)) * s * 0.85).r));
    return v / 9.0;
  }
  vec3 lampAt(vec4 at, vec3 vp, vec3 n, float wrap) { vec3 l = at.xyz - vp; float r2 = dot(l, l); l *= inversesqrt(r2); return uEmber * max((dot(n, l) + wrap) / (1.0 + wrap), 0.0) * at.w * at.w / (at.w * at.w * 0.12 + r2); }
`;
const COLOR = /* glsl */ `
{
  float kind = floor(vCol.a * 255.0 + 0.5), along = vLt.r, sd = fract(vLt.a + vSeed2); gAo = vLt.g;
  vec3 base = vCol.rgb * vCol.rgb; vec2 p = vM, fw = fwidth(p); float px = max(max(fw.x, fw.y), 1e-3);
  gSun = 1.0; gMetal = 0.25; gRough = 0.6; gEmit = vec3(0.0); gTilt = vec2(0.0);
  vec4 d0 = texture2D(uDetail, p / 5200.0 + sd), d1 = texture2D(uDetail, p / 610.0 + sd), d2 = texture2D(uDetail, p / 74.0), d3 = texture2D(uDetail, p / 9.0);
  float near = 1.0 - smoothstep(0.15, 1.2, px), midd = 1.0 - smoothstep(2.0, 14.0, px);
  if (kind > 3.5 && kind < 4.5) { base = vec3(0.02); 
    // A crystal with something moving in it: filaments up close, one bright point from far off.
    vec2 q = p + vec2(0.0, -uTime * 9.0); float n = texture2D(uDetail, q / 1400.0 + sd).r + 0.5 * texture2D(uDetail, q.yx / 370.0 - sd).g - 0.75;
    float vein = exp(-abs(n) * 26.0), haze = smoothstep(-0.3, 0.4, n), lit = mix(0.05 + 0.07 * haze + 0.85 * vein, 1.0, smoothstep(5.0, 40.0, px));
    gEmit = mix(uEmber, vec3(1.0), 0.35 * vGlow * vein) * vGlow * 16.0 * lit + uEmber * (0.05 + 0.3 * vein) * uLife; gRough = 0.1; }
  else {
    vec4 a = courses(p, vec2(310.0, 170.0), 3.2, sd, px), b = courses(p + 37.0, vec2(66.0, 41.0), 0.75, sd + 0.3, px), c = courses(p + 13.0, vec2(14.0, 8.5), 0.16, sd + 0.6, px), e = courses(p + 3.0, vec2(3.1, 1.9), 0.03, sd + 0.8, px);
    float grime = d0.r * 0.45 + d1.r * 0.35 + d2.r * 0.2, tone = 1.0 + (a.y - 0.5) * 0.34 + (b.y - 0.5) * 0.24 * midd + (c.y - 0.5) * 0.16 * near;
    base *= tone * (0.45 + 1.1 * grime);
    base *= (1.0 - 0.72 * a.x) * (1.0 - 0.6 * b.x) * (1.0 - 0.5 * c.x) * (1.0 - 0.4 * e.x);
    // Old impacts: bright rays, dark middles. There has been a great deal of time.
    float hit = smoothstep(0.27, 0.12, d1.a) * step(0.55, d0.r), dent = smoothstep(0.3, 0.16, d2.a) * midd * step(0.5, d1.r); base *= 1.0 - 0.45 * hit - 0.35 * dent;
    // Scorching toward the tip, where the shots go by.
    base *= mix(1.0, 0.5 + 0.5 * d0.r, smoothstep(0.7, 1.0, along) * step(kind, 0.5));
    gTilt = (a.zw * 0.06 + b.zw * 0.05 * midd + c.zw * 0.05 * near) + (d1.gb - 0.5) * 0.35 + (d2.gb - 0.5) * 0.4 * midd + (d3.gb - 0.5) * 0.3 * near;
    gRough = 0.38 + 0.32 * grime + 0.14 * b.y;
    float lv = max(0.0, log2(px / 2.2)), l0 = floor(lv), few = kind < 0.5 ? 0.55 : 1.0;
    vec3 lamp = mix(lamps(p, l0, sd, px), lamps(p, l0 + 1.0, sd, px), smoothstep(0.2, 1.0, lv - l0));
    gEmit = lamp * few * 5.0 * uLife;
    if (kind > 0.5 && kind < 1.5) {
      // Floors of the seams: conduits that brighten and run forward as it gathers itself.
      float q = p.y / 47.0, w = abs(fract(q) - 0.5) * 47.0, pick1 = h21(vec2(floor(q), sd * 40.0)), run = pow(0.5 + 0.5 * sin(along * 46.0 - uTime * (0.7 + 5.0 * uCharge) + pick1 * 6.28), 3.0);
      float wire = mix(smoothstep(2.6 + px, 2.6, w) * min(1.0, 5.0 / px), 0.11, smoothstep(8.0, 40.0, px)) * step(0.35, pick1);
      gEmit += uEmber * (wire * (0.8 + 9.0 * uCharge) * (0.25 + run) + 0.02 + 0.5 * uCharge * (0.35 + 0.65 * run)) * uLife * (0.4 + d0.r);
      gRough = 0.75;
    } else if (kind > 1.5 && kind < 2.5) { float f = abs(fract(p.x / 88.0) - 0.5) * 2.0; base *= 1.0 - 0.5 * smoothstep(0.7, 0.92, f) * clamp(1.0 - px / 40.0, 0.0, 1.0); }
    else if (kind > 4.5) {
      // Machinery: louvres and slots, and here and there something still warm.
      float s = step(0.5, fract(p.y / 7.0)), on = step(0.8, b.y); base *= 1.0 - 0.5 * s * on * clamp(1.0 - px / 3.0, 0.0, 1.0);
      gEmit += uEmber * step(0.93, b.y) * s * clamp(1.0 - px / 5.0, 0.12, 1.0) * (0.6 + 2.0 * uCharge) * uLife;
    }
    if (uShadowOn > 0.5) { vec4 q = uShadowM * vec4(vLP + normalize(vLN) * 45.0, 1.0); if (all(greaterThan(q.xyz, vec3(0.0))) && all(lessThan(q.xyz, vec3(1.0)))) gSun = shade(q.xyz, 0.0); }
    base *= mix(0.55, 1.0, gAo);
  }
  diffuseColor.rgb = base;
}`;
const NORMAL = /* glsl */ `
{
  metalnessFactor = gMetal;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 ux = dFdx(vM), uy = dFdy(vM); float dt = ux.x * uy.y - ux.y * uy.x;
  if (abs(dt) > 1e-12) normal = normalize(normal - (normalize(dx * uy.y - dy * ux.y) * gTilt.x + normalize(dy * ux.x - dx * uy.x) * gTilt.y) * sign(dt));
}`;
const EMIT = /* glsl */ `
{
  vec3 vp = -vViewPosition, E = uShineE * smoothstep(-0.45, 1.0, dot(normal, uShineV));
  // The shell keeps the ember's light in, but for the open end and the cracks.
  float R = uCoreV.w / 0.62, l = length(vLP), inside = uOpen > 1.5 ? 1.0 : mix(1.0, 0.035 + uOpen * smoothstep(0.25, 0.75, vLP.z / l), smoothstep(0.94, 1.0, l / R));
  E += vec3(0.2, 0.24, 0.32) + lampAt(uCoreV, vp, normal, 0.12) * uCoreE * inside + lampAt(uShotV, vp, normal, 0.0) * uShotE;
  totalEmissiveRadiance += diffuseColor.rgb * E * gAo * 0.3183 + gEmit;
  // Glancing sheen from both, so edges catch.
  vec3 v = normalize(vp), h = normalize(normalize(uCoreV.xyz - vp) - v), h2 = normalize(normalize(uShotV.xyz - vp) - v);
  totalEmissiveRadiance += uEmber * gAo * (pow(max(dot(normal, h), 0.0), 40.0) * uCoreE * 0.02 * inside + pow(max(dot(normal, h2), 0.0), 40.0) * uShotE * 0.02 * step(0.0, dot(normal, uShotV.xyz - vp)));
}`;

/** `small`: machinery scattered by instance. Each has a place, a turn and a size, and rides on a piece. */
export function skin(lit: LitUniforms, u: SkinUniforms, small = false): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }), lit, {
    key: small ? 'quiet-small' : 'quiet',
    uniforms: u,
    vertPars: `attribute vec4 aCol, aL, aN4; ${small ? 'attribute vec4 aAt, aTurn, aSize; attribute vec3 aTone;' : ''} varying vec2 vM; varying vec4 vCol, vLt; varying vec3 vLP, vLN; varying float vGlow, vSeed2;\n${PIECE_GLSL}`,
    vertNormal: small
      ? 'int pc = int(aAt.w + 0.5); objectNormal = turnBy(uPQ[pc], turnBy(aTurn, normalize(objectNormal / aSize.xyz)));'
      : 'int pc = int(aN4.w * 127.0 + 0.5); objectNormal = turnBy(uPQ[pc], objectNormal);',
    vertBegin: small
      ? `transformed = turnBy(uPQ[pc], turnBy(aTurn, position * aSize.xyz) + aAt.xyz) + uPP[pc].xyz; vec3 an = abs(normal); vec3 ps = position * aSize.xyz; vM = (an.y > 0.6 ? ps.xz : an.x > an.z ? ps.zy : ps.xy) + aSize.w * 900.0;
         vCol = vec4(aTone, aCol.a); vLt = aL; vLP = transformed; vLN = objectNormal; vGlow = 0.0; vSeed2 = aSize.w;`
      : 'transformed = turnBy(uPQ[pc], position) + uPP[pc].xyz; vM = uv; vCol = aCol; vLt = aL; vLP = transformed; vLN = objectNormal; vGlow = uPP[pc].w; vSeed2 = 0.0;',
    fragPars: FRAG, color: COLOR, rough: 'roughnessFactor = gRough;', normal: NORMAL, emissive: EMIT,
  });
}

/** Depth only, for the shadow the engine throws on itself. */
export const shadowMaterial = (u: SkinUniforms) => new THREE.ShaderMaterial({
  uniforms: { uPP: u.uPP!, uPQ: u.uPQ! }, side: THREE.DoubleSide,
  vertexShader: `attribute vec4 aN4; ${PIECE_GLSL} void main() { int pc = int(aN4.w * 127.0 + 0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(turnBy(uPQ[pc], position) + uPP[pc].xyz, 1.0); }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
});
