import * as THREE from 'three';
import { MAP_Z } from '../depth';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL } from '../shaders/common';
import { P } from './ghost-form';

/** The skin of the Long Patience: three sizes of armour, ten thousand windows, and the light that brings back what is gone. */
export type Skin = Record<string, THREE.IUniform>;
export const skinUniforms = (detail: THREE.Texture): Skin => ({
  uDetail: { value: detail }, uTime: { value: 0 },
  /** Where each part has got to, and how it is turned. */
  uPP: { value: Array.from({ length: P.count }, () => new THREE.Vector4()) }, uPQ: { value: Array.from({ length: P.count }, () => new THREE.Vector4(0, 0, 0, 1)) },
  /** How far aft the lamps have come on, metres from the bow; how well they burn. */ uLit: { value: 0 }, uLife: { value: 1 },
  /** The green light: where along her it is, how bright, how far it is remembered. */ uSweep: { value: new THREE.Vector3(-9e3, 0, 3700) },
  /** The heart and the fire: place in view space with reach, and strength. */ uCoreV: { value: new THREE.Vector4(0, 0, 0, 1) }, uCoreE: { value: new THREE.Color(0, 0, 0) }, uFireV: { value: new THREE.Vector4(0, 0, 0, 1) }, uFireE: { value: new THREE.Color(0, 0, 0) },
  /** The player's own lamp, inside. */ uHead: { value: 0 },
  uHaze: { value: new THREE.Color(0.016, 0.038, 0.034) }, uHazeK: { value: 1 / 9000 },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowPx: { value: new THREE.Vector2(1, 1) },
});
const PIECE = /* glsl */ `
  uniform vec4 uPP[${P.count}]; uniform vec4 uPQ[${P.count}];
  vec3 turnBy(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
const H21 = 'float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }';
const FRAG = /* glsl */ `
${MAP_Z}
  uniform sampler2D uDetail, uShadow; uniform vec3 uSweep, uCoreE, uFireE, uHaze; uniform float uTime, uLit, uLife, uHead, uHazeK, uShadowOn; uniform vec2 uShadowPx; uniform vec4 uCoreV, uFireV; uniform mat4 uShadowM;
  varying vec2 vM; varying vec4 vCol, vLt; varying vec3 vLP, vLN, vLS; varying float vIn;
  float gSun, gMetal, gRough, gFog; vec3 gEmit; vec2 gTilt;
  vec3 sunX(vec3 p) { return sunAt(p) * gSun; }
  vec3 skyX(vec3 p, vec3 n) { return skyAt(p, n) * (1.0 - vIn); }
  #define sunAt sunX
  #define skyAt skyX
  ${H21}
  /** Plates between frames: whole, or cut in two or three one way or the other. Not laid like bricks. x: joint, y: random per plate, zw: random tilt. */
  vec4 courses(vec2 p, vec2 size, float joint, float sd, float px) {
    vec2 c = floor(p / size), f = fract(p / size), s = size; float h = h21(c + sd * 91.0), g = fract(h * 13.7);
    if (h > 0.82) { float q = floor(f.x * 3.0); f.x = fract(f.x * 3.0); s.x /= 3.0; g = fract(g + q * 0.37); } else if (h > 0.6) { float k = 0.3 + 0.4 * g, q = step(k, f.x); s.x *= q > 0.5 ? 1.0 - k : k; f.x = q > 0.5 ? (f.x - k) / (1.0 - k) : f.x / k; g = fract(g + q * 0.41); } else if (h > 0.34) { float q = step(0.5, f.y); f.y = fract(f.y * 2.0); s.y *= 0.5; g = fract(g + q * 0.53); }
    vec2 d2 = min(f, 1.0 - f) * s; float d = min(d2.x, d2.y), k = (1.0 - smoothstep(joint, joint + px * 1.3, d)) * clamp(joint * 2.5 / px, 0.0, 1.0);
    return vec4(k, g, fract(g * 71.0) - 0.5, fract(g * 193.0) - 0.5);
  }
  /** Rows of windows. Each step out makes four into one, so there are always as many lights as the eye can hold. x: how lit, y: which. */
  vec2 panes(vec2 p, float lv, float sd, float px, float busy) {
    vec2 size = vec2(3.1, 4.2) * exp2(lv), q = p / size, id = floor(q), f = fract(q) - 0.5; float a = h21(id + sd * 113.0 + lv * 17.0), b = h21(id.yx * 1.7 + sd * 31.0 + lv * 5.0);
    vec2 w = vec2(0.26, 0.17), e = max(px / size, 1e-4), m = clamp((w - abs(f)) / e + 0.5, 0.0, 1.0);
    float hall = texture2D(uDetail, id * size / vec2(510.0, 190.0) + sd).r, on = step(a, clamp((hall - 0.42) * 2.4 + busy, 0.02, 0.85));
    return vec2(on * m.x * m.y * (0.35 + 1.5 * b * b), b);
  }
  vec3 windows(vec2 p, float sd, float px, float busy) {
    float lv = max(0.0, log2(px / 1.5)), l0 = floor(lv); vec2 a = panes(p, l0, sd, px, busy), b = panes(p, l0 + 1.0, sd, px, busy); float t = smoothstep(0.25, 1.0, lv - l0);
    return mix(vec3(0.34, 1.0, 0.62), vec3(1.0, 0.72, 0.4), step(0.72, mix(a.y, b.y, step(0.5, t)))) * mix(a.x, b.x, t) * (1.0 + 0.55 * lv);
  }
  float shade(vec3 q) { float v = 0.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) v += step(q.z - 0.0022, mapZ(texture2D(uShadow, q.xy + vec2(float(i), float(j)) * uShadowPx * 0.8).r)); return v / 9.0; }
  vec3 bulb(vec4 at, vec3 e, vec3 vp, vec3 n) { vec3 l = at.xyz - vp; float r2 = max(dot(l, l), 1.0); l *= inversesqrt(r2); return e * (0.15 + 0.85 * max(dot(n, l), 0.0)) * at.w * at.w / (at.w * at.w * 0.1 + r2); }
`;
const COLOR = /* glsl */ `
{
  float kind = floor(vCol.a * 255.0 + 0.5), sd = vLt.a; vec3 base = vCol.rgb * vCol.rgb, lamp = vLt.rgb * vLt.rgb * 40.0; vec2 p = vM, fw = fwidth(p); float px = max(max(fw.x, fw.y), 1e-3), dist = length(vViewPosition);
  gSun = 1.0 - vIn; gMetal = 0.35; gRough = 0.62; gEmit = vec3(0.0); gTilt = vec2(0.0); gFog = 1.0 - exp(-dist * uHazeK);
  // Lamps come on from the bow, a deck and a district at a time.
  float seen = vIn > 0.5 ? 1.0 : smoothstep(0.0, 60.0, uLit - (vLP.z + 4500.0) - 700.0 * h21(floor(vec2(vLP.z / 90.0, vLP.y / 33.0)))), life = uLife * seen; if (life > 0.001 && uLife < 0.95) life *= step(h21(floor(vec2(vLP.z / 60.0, uTime * 9.0))), uLife * 1.1);
  vec4 d1 = texture2D(uDetail, p / 610.0 + sd), d2 = texture2D(uDetail, p / 74.0 + sd), d3 = texture2D(uDetail, p / 9.0); float near = 1.0 - smoothstep(0.1, 0.9, px), midd = 1.0 - smoothstep(1.5, 11.0, px);
  if (kind == 4.0) { base = vec3(0.02); gEmit = lamp * (vIn > 0.5 ? max(uLife, 0.0) : life); }
  else if (kind == 6.0) { float s = step(0.5, fract((p.x + p.y) / 14.0)); base = mix(vec3(0.01), vec3(0.5, 0.2, 0.02), s); gEmit = vec3(1.0, 0.36, 0.05) * s * 2.6 * max(uLife, 0.35); }
  else {
    float grime = d1.r * 0.45 + d2.r * 0.35 + texture2D(uDetail, vec2(p.x / 31.0, p.y / 420.0) + sd).r * 0.3; vec2 A = vec2(58.0, 34.0), B = vec2(15.0, 8.6), C = vec2(3.3, 2.1);
    if (kind == 3.0) { A = vec2(26.0, 17.0); B = vec2(7.0, 4.4); C = vec2(1.7, 1.1); }
    vec4 a = courses(p, A, 0.8, sd, px), b = courses(p + 3.7, B, 0.17, sd + 0.3, px), c = courses(p + 1.3, C, 0.035, sd + 0.6, px);
    base *= (1.0 + (a.y - 0.5) * 0.36 + (b.y - 0.5) * 0.26 * midd + (c.y - 0.5) * 0.18 * near) * (0.4 + 1.15 * grime) * (1.0 - 0.7 * a.x) * (1.0 - 0.45 * b.x) * (1.0 - 0.35 * c.x);
    // Rust runs down from the joints, and two hundred years of being hit.
    float run = smoothstep(0.56, 0.8, texture2D(uDetail, vec2(p.x / 17.0, p.y / 260.0) + sd * 3.0).r) * midd; base = mix(base, vec3(0.13, 0.055, 0.025) * (0.5 + grime), run * 0.55);
    float hit = smoothstep(0.3, 0.12, d2.a) * step(0.52, d1.r); base *= 1.0 - 0.6 * hit * midd;
    gTilt = a.zw * 0.07 + b.zw * 0.06 * midd + c.zw * 0.06 * near + (d2.gb - 0.5) * 0.35 * midd + (d3.gb - 0.5) * 0.28 * near; gRough = 0.4 + 0.3 * grime + 0.15 * b.y;
    if (kind == 0.0) {
      // One plate in four has a row or two of ports in it.
      float rows = step(0.72, fract(sd * 7.31)) * step(abs(fract(p.y / 25.2) - 0.5), 0.17); if (rows > 0.0 || px > 6.0) gEmit = windows(p, sd, px, -0.05) * mix(rows, 0.3, smoothstep(6.0, 11.0, px)) * 3.4 * life;
    } else if (kind == 1.0) { float deck = fract(vLP.y / 34.0); base *= 0.25 + 1.5 * step(0.86, deck) * (1.0 - smoothstep(6.0, 20.0, px)); gEmit = windows(p, sd, px, -0.32) * 1.6 * life; }
    else if (kind == 2.0) gEmit = windows(p, sd, px, 0.1) * 4.6 * life;
    else if (kind == 7.0) gEmit = windows(p, sd, px, 0.26) * 5.0 * life;
    else if (kind == 5.0) { float s = step(0.5, fract(p.y / 3.1)), on = step(0.72, b.y); base *= 1.0 - 0.45 * s * on * clamp(1.0 - px / 1.5, 0.0, 1.0); gMetal = 0.6; }
    else if (kind == 3.0) { float w = step(0.86, h21(vec2(floor(p.y / 4.4), sd * 40.0))) * step(abs(fract(p.y / 4.4) - 0.5), 0.06); gEmit = vec3(0.3, 1.0, 0.58) * w * 1.6 * pow(0.5 + 0.5 * sin(p.x * 0.06 - uTime * 3.0 + sd * 40.0), 4.0) * uLife * clamp(1.0 - px / 2.0, 0.1, 1.0); }
    gEmit += base * lamp * max(uLife, 0.0);
    if (uShadowOn > 0.5 && vIn < 0.5) { vec4 q = uShadowM * vec4(vLS + normalize(vLN) * 14.0, 1.0); if (all(greaterThan(q.xyz, vec3(0.0))) && all(lessThan(q.xyz, vec3(1.0)))) gSun = shade(q.xyz); }
  }
  diffuseColor.rgb = base * (1.0 - gFog);
}`;
const NORMAL = /* glsl */ `
{
  metalnessFactor = gMetal;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 ux = dFdx(vM), uy = dFdy(vM); float dt = ux.x * uy.y - ux.y * uy.x;
  if (abs(dt) > 1e-12) normal = normalize(normal - (normalize(dx * uy.y - dy * ux.y) * gTilt.x + normalize(dy * ux.x - dx * uy.x) * gTilt.y) * sign(dt));
}`;
const EMIT = /* glsl */ `
{
  vec3 vp = -vViewPosition, E = bulb(uCoreV, uCoreE, vp, normal) + bulb(uFireV, uFireE, vp, normal); float d2 = dot(vp, vp);
  E += vec3(1.0, 0.94, 0.84) * uHead * (0.1 + 0.9 * max(dot(normal, -normalize(vp)), 0.0)) / (1.0 + d2 / 6400.0) * (0.35 + 0.65 * smoothstep(0.72, 0.94, -normalize(vp).z));
  // A little light from nowhere, inside, so that the size of the place can be seen.
  E += vec3(0.32, 0.72, 0.56) * vIn * uLife * (0.6 + 0.4 * normal.y);
  #ifndef SMALL
  float s = uSweep.x - vLP.z, edge = exp(-s * s / 9000.0), wash = exp(-s * s / 150000.0); E += vec3(0.2, 1.0, 0.5) * (wash * 2.6 + edge * 5.0) * uSweep.y * (1.0 - vIn) * (0.35 + 0.65 * abs(dot(normal, normalize(vp))));
  // Floodlights along her sides, shining up and down the plates from the gun deck, and what comes off the galleries. Not all of them still work.
  if (vIn < 0.5 && uLife > 0.0) {
    float c = floor(vLP.z / 330.0), z = (fract(vLP.z / 330.0) - 0.5) * 330.0 + (h21(vec2(c, 3.0)) - 0.5) * 120.0, h = abs(vLP.y - 5.0), wide = 26.0 + h * 0.42, up = step(0.3, h21(vec2(c, vLP.y > 5.0 ? 1.0 : 2.0))), lit = step(0.0, uLit - vLP.z - 4500.0) * uLife * step(150.0, abs(vLP.x));
    float pool = exp(-z * z / (2.0 * wide * wide)) * smoothstep(14.0, 46.0, h) * exp(-h / 120.0) * 26.0 / wide; vec3 col = h21(vec2(c, 9.0)) > 0.75 ? vec3(1.0, 0.62, 0.3) : vec3(0.5, 1.0, 0.78);
    E += (col * pool * up * 16.0 + vec3(0.25, 1.0, 0.6) * exp(-h * h / 5200.0) * 0.9) * lit;
  }
  #endif
  totalEmissiveRadiance += diffuseColor.rgb * E * 0.3183 + gEmit * (1.0 - gFog) + uHaze * gFog;
}`;

/** `small`: scattered by instance. Each has a place and size, a turn, and a slow tumble. */
export function hullSkin(lit: LitUniforms, u: Skin, small = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, side: small ? THREE.DoubleSide : THREE.FrontSide }); if (small) m.defines = { ...m.defines, SMALL: 1 };
  return patchLit(m, lit, {
    key: small ? 'ghost-small' : 'ghost', uniforms: u,
    vertPars: `attribute vec4 aCol, aL, aN4; ${small ? 'attribute vec4 aAt, aTurn, aSpin; uniform float uTime;' : ''} varying vec2 vM; varying vec4 vCol, vLt; varying vec3 vLP, vLN, vLS; varying float vIn;\n${PIECE}`,
    vertNormal: small ? 'float sw = uTime * aSpin.w * 0.5; vec4 sq = vec4(aSpin.xyz * sin(sw), cos(sw)); objectNormal = turnBy(sq, turnBy(aTurn, objectNormal));'
      : 'float pn = floor(aN4.w * 127.0 + 0.5); vIn = step(63.5, pn); int pc = int(pn - 64.0 * vIn); objectNormal = turnBy(uPQ[pc], objectNormal);',
    vertBegin: small ? 'transformed = turnBy(sq, turnBy(aTurn, position * aAt.w)) + aAt.xyz; vM = uv * (aAt.w > 5.0 ? aAt.w : 1.0); vCol = aCol; vLt = aL; vLP = vLS = transformed; vLN = objectNormal; vIn = 0.0;'
      : 'transformed = turnBy(uPQ[pc], position) + uPP[pc].xyz; vM = uv; vCol = aCol; vLt = aL; vLS = transformed; vLP = pn > 63.5 || pn < 1.5 ? position : transformed; vLN = objectNormal;',
    fragPars: FRAG, color: COLOR, rough: 'roughnessFactor = gRough;', normal: NORMAL, emissive: EMIT,
  });
}
/** Depth only, for the shadow she throws on herself. */
export const shadeSkin = (u: Skin) => new THREE.ShaderMaterial({
  uniforms: { uPP: u.uPP!, uPQ: u.uPQ! }, side: THREE.DoubleSide,
  vertexShader: `attribute vec4 aN4; ${PIECE} void main() { float pn = floor(aN4.w * 127.0 + 0.5); int pc = int(pn - 64.0 * step(63.5, pn)); gl_Position = projectionMatrix * modelViewMatrix * vec4(turnBy(uPQ[pc], position) + uPP[pc].xyz, 1.0); }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
});

/** What is only there in the green light, and what never was: added over the picture, cut off by whatever is in front of it. */
export function phantomSkin(depth: Record<string, THREE.IUniform>, u: Skin, own: { uAlpha: THREE.IUniform }, mode: 'ship' | 'fleet'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...depth, ...own, uTime: u.uTime!, uSweep: u.uSweep!, uPP: u.uPP!, uPQ: u.uPQ!, uDetail: u.uDetail! }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.FrontSide,
    vertexShader: `attribute vec4 aN4, aCol, aL; ${mode === 'fleet' ? 'attribute vec4 aAt, aTurn; attribute vec4 aLook;' : ''} varying vec3 vP, vN, vL; varying vec2 vM; varying vec3 vK; varying vec3 vW;\n${PIECE}
      void main() { ${mode === 'fleet' ? 'vec3 q = turnBy(aTurn, position * aAt.w) + aAt.xyz, n = turnBy(aTurn, aN4.xyz); vW = aLook.xyz; vL = position;' : 'int pc = int(floor(aN4.w * 127.0 + 0.5)); vec3 q = turnBy(uPQ[pc], position) + uPP[pc].xyz, n = turnBy(uPQ[pc], aN4.xyz); vW = vec3(1.0); vL = q;'}
        vec4 v = modelViewMatrix * vec4(q, 1.0); vP = v.xyz; vN = mat3(modelViewMatrix) * n; vM = uv; vK = vec3(aCol.a * 255.0, aL.a, dot(aL.rgb, vec3(1.0))); gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vN, vL, vK, vW; varying vec2 vM; uniform float uTime, uAlpha; uniform vec2 uRes; uniform vec3 uSweep; uniform sampler2D uDetail;
      ${DEPTH_GLSL}
      ${H21}
      void main() {
        float far = length(vP); if (viewDepth(gl_FragCoord.xy / uRes) < -vP.z - 0.5 - far * 0.0012) discard; vec3 v = vP / max(far, 1e-3), n = normalize(vN); float rim = 1.0 - abs(dot(n, v)), px = max(fwidth(vM.x) + fwidth(vM.y), 1e-3);
        vec2 g = abs(fract(vM / vec2(34.0, 21.0)) - 0.5) * vec2(34.0, 21.0); float line = smoothstep(0.7 + px, 0.7, min(17.0 - g.x, 10.5 - g.y)) * clamp(1.4 / px, 0.0, 1.0);
        vec2 q = floor(vM / vec2(3.1, 4.2)); float pane = step(h21(q + vK.y * 91.0), 0.3) * step(1.5, vK.x) * step(vK.x, 2.5) * clamp(2.0 / px, 0.0, 1.0);
        float mist = texture2D(uDetail, vL.zy / 260.0 + vec2(uTime * 0.02, -uTime * 0.013)).r, scan = 0.75 + 0.25 * sin(vP.y * 0.0 + vL.y * 0.9 + uTime * 5.0) * clamp(1.0 - px / 1.5, 0.0, 1.0), a, hot = 0.0;
        ${mode === 'fleet' ? 'a = vW.x; hot = vW.y;' : 'float s = uSweep.x - vL.z; a = (s > 0.0 ? exp(-s / uSweep.z) : exp(s / 140.0)) * uSweep.y; hot = exp(-s * s / 26000.0) * uSweep.y; a = max(a, 0.05 * uSweep.y);'}
        // It frays before it goes.
        float fray = smoothstep(0.0, 0.25, a * 1.5 - mist * 0.62); float k = (0.05 + 0.85 * rim * rim * rim + 0.3 * line + 1.1 * pane + 1.2 * step(3.5, vK.x) * step(vK.x, 4.5)) * (0.45 + 0.9 * mist) * scan * fray * a + (0.35 * rim + 0.2) * hot;
        gl_FragColor = vec4((vec3(0.13, 1.0, 0.48) + vec3(0.6, 0.35, 0.45) * hot) * k * 0.85 * uAlpha * smoothstep(3.0, 40.0, far), 0.0);
      }`,
  });
}
