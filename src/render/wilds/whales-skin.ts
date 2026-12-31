import * as THREE from 'three';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL } from '../shaders/common';
import { HINGE } from './whales-form';

/** Places along a spine, and rows of the texture each whale has: where, which way is right, which way is up, and how it is feeling. */
export const NODES = 40, ROWS = 4;
const f1 = (n: number) => n.toFixed(1);

/** Bends the straight body to its spine. The skin, the eyes, the thin parts and the little fish all go through this. Everything comes from one texture, so the whole herd is one draw. */
export const BEND = /* glsl */ `
  uniform highp sampler2D uSpine;
  vec4 whale(int row, int k) { return texelFetch(uSpine, ivec2(k, row * ${ROWS} + 3), 0); }
  /** A point near the straight body, in whale units, to where it is, metres from the camera. */
  void toSpine(int row, vec3 p, vec3 n, out vec3 bP, out vec3 bN) {
    float k = clamp(p.z / 1000.0, 0.0, 1.0) * ${f1(NODES - 1)}, i = min(floor(k), ${f1(NODES - 2)}), g = k - i; int a = int(i), y = row * ${ROWS}; vec4 q = whale(row, 0);
    vec3 o0 = texelFetch(uSpine, ivec2(a, y), 0).xyz, o1 = texelFetch(uSpine, ivec2(a + 1, y), 0).xyz, r = normalize(mix(texelFetch(uSpine, ivec2(a, y + 1), 0).xyz, texelFetch(uSpine, ivec2(a + 1, y + 1), 0).xyz, g)), u = normalize(mix(texelFetch(uSpine, ivec2(a, y + 2), 0).xyz, texelFetch(uSpine, ivec2(a + 1, y + 2), 0).xyz, g)), b = cross(r, u);
    bP = mix(o0, o1, g) + (r * p.x * q.y + u * p.y * q.y + b * (p.z - clamp(p.z, 0.0, 1000.0))) * q.x; bN = normalize(r * n.x + u * n.y + b * n.z + vec3(1e-6));
  }
  float finUp(float f, float t) { f = max(f, 0.0); return sin(t - f * 1.5) * 165.0 * f * sqrt(f) + 62.0 * f * f; }`;
const VERT = /* glsl */ `
  attribute vec4 aBody; attribute vec2 aSt; attribute vec3 aRoot; attribute float aRow;
  varying vec3 vB, vBN; varying vec2 vSt; varying vec4 vBody, vLume, vSkin, vRip, vMove; vec3 bP, bN;
  ${BEND}
  void bend() {
    int row = int(aRow + 0.5); vec4 q0 = whale(row, 0), q1 = whale(row, 1), q3 = whale(row, 3), q4 = whale(row, 4); vLume = whale(row, 2); vSkin = vec4(q3.xy, q0.w, q4.z); vRip = whale(row, 7); vMove = vec4(q1.x, q1.y, q0.x, q4.x);
    vec3 p = position, n = normal; vSt = aSt; vBody = aBody; vB = p; vBN = n; float kd = floor(aBody.z + 0.5);
    #ifdef EYES
    p = aRoot + (p - aRoot) * q3.w; vB = whale(row, aBody.z > 0.0 ? 5 : 6).xyz; vLume.y = q4.y;
    #else
    if (kd == 3.0 || kd == 5.0) p = mix(aRoot, p, q3.z);
    if (kd == 4.0) p = mix(aRoot, p, smoothstep(0.02, 0.3, q1.x));
    if (kd == 5.0) p.xz += vec2(sin(q1.y * 0.9 + p.z * 0.05), cos(q1.y * 0.7 + p.z * 0.04)) * 3.0 * aSt.y * aSt.y;
    #endif
    // The jaw, and the throat behind it, which fills.
    float j = aBody.x * q1.x, c = cos(j), s = sin(j); vec2 h = p.yz - vec2(${f1(HINGE.y)}, ${f1(HINGE.z)}); p.yz = vec2(c * h.x + s * h.y, -s * h.x + c * h.y) + vec2(${f1(HINGE.y)}, ${f1(HINGE.z)}); n.yz = vec2(c * n.y + s * n.z, -s * n.y + c * n.z);
    float full = q1.w * smoothstep(20.0, 170.0, p.z) * smoothstep(480.0, 250.0, p.z) * step(p.y, 0.0); if (abs(p.x) < 150.0) { p.y *= 1.0 + 0.42 * full; p.x *= 1.0 + 0.13 * full * smoothstep(0.0, -60.0, p.y); }
    p.y += finUp(aBody.y, q1.z) * whale(row, 8).x; p.z += whale(row, 8).y * 260.0 * aBody.y; p.x *= 1.0 - 0.45 * whale(row, 8).y * aBody.y;
    float w = aBody.w; p.xy += vec2(sin(q1.y * 0.63 + p.z * 0.011 + p.x * 0.02), sin(q1.y * 0.47 + p.z * 0.013 + p.x * 0.03)) * 30.0 * w;
    toSpine(row, p, n, bP, bN);
  }`;

export const LUME = /* glsl */ `
  vec3 coldOf(float hue) { return hue < 0.5 ? mix(vec3(0.05, 0.72, 0.82), vec3(0.16, 0.5, 1.0), hue * 2.0) : mix(vec3(0.16, 0.5, 1.0), vec3(0.55, 0.34, 1.0), hue * 2.0 - 1.0); }
  vec3 warmOf(float hue) { return mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.42, 0.36), hue); }
  float cell(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  /** Freckles that shine. Those too small to see run together into a glow, and do not twinkle about. */
  float stars(vec2 p, float size, float many, float px) {
    vec2 q = p / size, id = floor(q), f = fract(q) - 0.5; float h = cell(id), k = cell(id + 71.3), on = step(1.0 - many, h), r = 0.07 + 0.17 * k * k * k, w = px / size, soft = max(r, w * 0.8);
    vec2 o = (vec2(cell(id + 11.7), cell(id + 37.1)) - 0.5) * (1.0 - 2.0 * r); float d = length(f - o); return on * (exp(-d * d / (soft * soft) * 5.0) + 0.16 * smoothstep(soft * 2.4, 0.0, d)) * (r * r) / (soft * soft) * (0.4 + 2.2 * k * k * k) * smoothstep(0.5, 0.36, max(abs(f.x), abs(f.y)));
  }`;

export function skinMat(lit: LitUniforms, u: Record<string, THREE.IUniform>) {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), lit, {
    key: 'lantern-whale', uniforms: u, vertPars: VERT, vertNormal: 'bend(); objectNormal = bN;', vertBegin: 'transformed = bP;',
    fragPars: /* glsl */ `varying vec3 vB, vBN; varying vec2 vSt; varying vec4 vBody, vLume, vSkin, vRip, vMove; uniform sampler2D uDetail; vec3 aGlow = vec3(0.0); float aH = 0.0, aR = 0.6; ${LUME}
      float ignW(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      float slash(vec2 p, vec2 a, vec2 b, float w) { vec2 d = b - a, q = p - a; float t = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return smoothstep(w, w * 0.2, length(q - d * t + vec2(0.0, sin(t * 7.0) * w * 0.8)) / (0.2 + 0.8 * sin(3.1416 * t))); }`,
    color: /* glsl */ `{
      if (vSkin.z < 0.999 && ignW(gl_FragCoord.xy) > vSkin.z) discard;
      float kd = floor(vBody.z + 0.5), z = vB.z, px = length(fwidth(vB)), t = vMove.y, hue = vSkin.y, glow = vLume.x, gold = vLume.w, drain = vSkin.w;
      vec3 bn = normalize(vBN), cold = coldOf(hue), warm = warmOf(hue); cold = mix(cold, vec3(1.0, 0.68, 0.25), gold * 0.55);
      float w = z + abs(vB.x) * 0.5 - vLume.z, pulse = vLume.y * smoothstep(-190.0, 0.0, w) * smoothstep(60.0, 0.0, w);
      // Touched: a ring of light goes out from the place.
      float ring = length(vB - vRip.xyz) - vRip.w * 420.0; pulse += 0.9 * smoothstep(1.0, 0.0, vRip.w) * smoothstep(-70.0, 0.0, ring) * smoothstep(16.0, 0.0, ring);
      float idle = 0.5 + 0.5 * sin(z * 0.009 - t * 1.1), on = glow * (0.4 + 0.6 * idle * idle) + pulse * 3.4;
      float top = abs(bn.y); vec2 q = mix(vec2(z, vB.y), vec2(z, vB.x), step(0.7, top)); vec4 d0 = texture2D(uDetail, q / 610.0), d1 = texture2D(uDetail, q / 118.0 + 0.3), d2 = texture2D(uDetail, q / 19.0), d3 = texture2D(uDetail, q / 3.7); float f2 = 1.0 - smoothstep(0.4, 1.6, px), f3 = 1.0 - smoothstep(0.08, 0.34, px); vec3 base;
      if (kd < 0.5) {
        float a = vSt.y, s = sin(a), flank = s + 0.34 * sin(z * 0.0105 + 0.9) * smoothstep(120.0, 420.0, z) + (d0.r - 0.5) * 0.5 + (d1.r - 0.5) * 0.22, belly = smoothstep(0.02, -0.2, flank), edge = smoothstep(0.13, 0.0, abs(flank + 0.08));
        vec3 dark = mix(vec3(0.012, 0.022, 0.062), hue < 0.5 ? vec3(0.012, 0.05, 0.075) : vec3(0.034, 0.02, 0.075), 0.65), mid = mix(vec3(0.03, 0.085, 0.16), vec3(0.075, 0.05, 0.17), hue);
        base = mix(dark, mid, clamp(d0.r * 0.9 + d1.r * 0.6 - 0.35, 0.0, 1.0)); base = mix(base, mix(vec3(0.62, 0.62, 0.62), vec3(0.62, 0.55, 0.62), hue) * (0.72 + 0.4 * d1.r), belly); base = mix(base, mid * 1.7, edge * 0.5);
        // Pale rosettes on the back.
        vec2 g = vec2(z / 34.0, a * 5.0 + sin(z * 0.02) * 0.3), c = fract(g) - 0.5; float h = cell(floor(g)), rr = length(c + (vec2(h, fract(h * 7.0)) - 0.5) * 0.36), ros = smoothstep(0.1, 0.02, abs(rr - 0.16 - 0.1 * h)) * step(0.45, h) * smoothstep(-0.05, 0.3, flank); base = mix(base, mid * 2.6, ros * 0.55);
        // Pleats: grooves in a pale skin, with a lamp behind it.
        float pl = 0.5 + 0.5 * cos((a + 1.5708) * 23.0), fold = smoothstep(0.012, 0.06, z * 0.001) * smoothstep(0.52, 0.4, z * 0.001) * smoothstep(-0.12, -0.42, s); base *= 1.0 - 0.5 * fold * pl * pl;
        vec2 m = vec2(z, a * 118.0); float sc = max(max(slash(m, vec2(205.0, 240.0), vec2(415.0, 120.0), 4.6), slash(m, vec2(228.0, 214.0), vec2(432.0, 98.0), 3.6)), max(slash(m, vec2(250.0, 262.0), vec2(446.0, 150.0), 4.2), max(slash(m, vec2(520.0, 60.0), vec2(700.0, 150.0), 5.0), slash(m, vec2(60.0, 250.0), vec2(150.0, 200.0), 3.6)))); sc = max(sc, max(slash(m, vec2(300.0, 40.0), vec2(470.0, 30.0), 3.8), max(slash(m, vec2(560.0, 260.0), vec2(690.0, 200.0), 4.0), slash(m, vec2(36.0, 95.0), vec2(116.0, 62.0), 3.0)))) * vSkin.x;
        base = mix(base, vec3(0.5, 0.42, 0.44) * (0.7 + 0.5 * d2.r), sc * 0.8); float fine = 1.0 - 0.72 * belly; base *= 1.0 + fine * 0.44 * (mix(0.5, d2.r, f2) - 0.5); base *= 1.0 + fine * 0.32 * (mix(0.5, d3.r, f3) - 0.5);
        aH = d1.r * 3.4 + (d2.r * 0.75 * f2 + d3.r * 0.13 * f3) * fine - sc * 2.2; aR = mix(0.36, 0.62, d2.r) - 0.1 * belly;
        // Its own sky: a band of freckles along the flank and over the back, and a few big ones that look like constellations.
        vec2 sp = vec2(z, a * 104.0); float bs = (s - 0.42) / 0.4, band = smoothstep(0.32, 0.6, d0.g * 0.5 + d1.r * 0.18 + 0.32 * exp(-bs * bs)), sky = (stars(sp, 27.0, 0.16, px) * 2.2 + stars(sp + 9.0, 11.5, 0.1 + 0.42 * band, px) * 1.5 + stars(sp, 4.6, 0.12 + 0.5 * band, px) * 0.9 * (1.0 - smoothstep(1.4, 3.4, px))) * (1.0 - 0.9 * belly) * (1.0 - 0.6 * drain * smoothstep(0.4, 0.6, d0.r)), tw = 0.75 + 0.25 * sin(t * 1.7 + d1.g * 40.0);
        aGlow = mix(vec3(0.75, 0.9, 1.0), cold, 0.45 + 0.4 * d1.g) * sky * tw * (0.7 + on * 2.0);
        aGlow += cold * band * (1.0 - belly) * (0.03 + 0.17 * on);
        // The lantern. Something moves about in there, slowly.
        float in0 = texture2D(uDetail, vec2(z / 520.0 - t * 0.012, a * 0.23 + t * 0.007)).r, in1 = texture2D(uDetail, vec2(z / 210.0 + t * 0.017, a * 0.5)).g, lamp = belly * smoothstep(0.0, 0.05, z * 0.001) * smoothstep(0.62, 0.3, z * 0.001) * (0.22 + 1.5 * smoothstep(0.35, 0.75, in0 * 0.62 + in1 * 0.42)) * (1.0 - 0.72 * fold * pl);
        aGlow += mix(warm, vec3(1.0, 0.8, 0.5), smoothstep(0.5, 0.8, in0)) * lamp * (0.6 + 2.3 * on) * (1.0 - 0.7 * drain); aGlow += mix(cold, warm, 0.25) * belly * smoothstep(0.35, 0.7, z * 0.001) * 0.05 * on;
        // Lamps in a line, from the corner of its mouth to its tail.
        float la = a > 1.5708 && a < 4.0 ? 3.14159 - a : a > 4.0 ? a - 6.28318 : a, line = (la + 0.06 - 0.09 * sin(z * 0.012)) * 104.0, gap0 = 17.0, bx = (fract(z / gap0) - 0.5) * gap0, br = mix(3.3, 1.3, clamp(z * 0.001, 0.0, 1.0)) * smoothstep(200.0, 250.0, z), bead = smoothstep(max(br, px), max(br, px) * 0.35, length(vec2(bx, line))) * min(1.0, br * br / (px * px + 0.01)); aGlow += cold * bead * (1.4 + 5.0 * on) * (1.0 - 0.6 * drain); base *= 1.0 - 0.6 * smoothstep(br * 1.7, br, length(vec2(bx, line)));
        aGlow += vec3(1.0, 0.6, 0.18) * sc * gold * (0.7 + 1.3 * idle);
        aGlow += cold * pulse * 0.12;
      } else if (kd < 1.5) {
        base = mix(mix(vec3(0.016, 0.04, 0.08), vec3(0.045, 0.03, 0.09), hue), vec3(0.2, 0.25, 0.3), 0.35 * d2.r * f2) * (0.7 + 0.6 * d1.r); vec2 sp = vec2(z + vB.x * 0.7, vB.y + vB.x * 0.4); aGlow = mix(vec3(0.75, 0.9, 1.0), cold, 0.5) * (stars(sp, 12.0, 0.35, px) * 1.4 + stars(sp, 5.0, 0.4, px) * 0.7) * (0.35 + on) + cold * (0.02 + 0.12 * vSt.x * on); aR = 0.45; aH = d2.r * 0.8 * f2;
      } else if (kd < 2.5) {
        float deep = smoothstep(60.0, 270.0, vSt.x), low = step(1.0, vSt.y), ridge = 0.5 + 0.5 * cos(vSt.x * 0.5 + 0.5 * d1.r); base = mix(vec3(0.3, 0.1, 0.15), vec3(0.5, 0.24, 0.27), d2.r) * (0.75 + 0.25 * ridge); aR = 0.3; aH = ridge * 1.6 + d2.r * 0.8 * f2;
        aGlow = mix(vec3(0.05, 0.012, 0.03), warm * vec3(1.5, 1.2, 0.9), deep * deep) * (0.25 + 1.2 * min(vMove.x * 1.6, 1.0)) * (0.5 + 0.7 * d1.r) * (0.4 + 0.6 * glow);
      } else if (kd < 3.5) {
        base = mix(vec3(0.2, 0.19, 0.18), vec3(0.62, 0.58, 0.5), d3.r * 0.6 + 0.4 * vSt.y) * (0.68 + 0.32 * sin(vSt.x * 56.0)); if (vSt.y < -0.5) { base = vec3(0.02); aGlow = mix(warm, cold, step(0.5, fract(vSt.x))) * (0.5 + 0.9 * on); } aR = 0.9;
      } else if (kd < 4.5) { base = mix(vec3(0.62, 0.46, 0.32), vec3(0.8, 0.72, 0.6), vSt.y); aGlow = mix(warm, cold, 0.3) * vSt.y * vSt.y * 0.9 * min(vMove.x * 2.0, 1.0); aR = 0.5; }
      else if (kd < 5.5) { float id = fract(floor(vSt.x) * 0.37), fan = step(99.0, vSt.x), x = fract(vSt.x); if (fan > 0.5) { vec2 g = abs(fract(vec2((x - 0.5) * (4.0 + 5.0 * vSt.y), vSt.y * 6.0 + sin(x * 9.0) * 0.4)) - 0.5); if (max(g.x, g.y) < 0.33 && px < 1.2) discard; } vec3 c0 = id < 0.3 ? vec3(0.9, 0.3, 0.36) : id < 0.5 ? vec3(0.95, 0.55, 0.26) : id < 0.8 ? cold : mix(cold, vec3(0.8, 0.4, 1.0), 0.6); base = mix(vec3(0.05, 0.05, 0.08), c0 * 0.4, vSt.y); aGlow = c0 * (vSt.y * vSt.y * vSt.y * (0.6 + 2.6 * on) * (1.0 - 0.7 * fan) + 0.02); aR = 0.7; }
      else { base = vec3(0.04, 0.07, 0.12); float bulb = smoothstep(0.965, 0.978, vSt.x); aGlow = cold * (0.05 + 0.2 * smoothstep(0.3, 0.1, abs(fract(vSt.x * 12.0) - 0.5)) * on) + mix(warm, vec3(1.0, 0.86, 0.62), 0.4) * bulb * (6.0 + 9.0 * on) * (0.35 + 0.65 * max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0)); }
      // What it swims in gives a little light from all round.
      aGlow += base * mix(cold, vec3(0.5), 0.4) * 0.16; diffuseColor.rgb = base; }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(aH), dFdy(aH)); vec3 nn = abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2) * vMove.z; float ln = length(nn); if (ln > 1e-12) normal = nn / ln; }`,
    rough: 'roughnessFactor = aR;',
    emissive: 'totalEmissiveRadiance += aGlow; { float e = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0); totalEmissiveRadiance += coldOf(vSkin.y) * e * e * e * (0.14 + 0.34 * vLume.x); }',
  });
}

/** A dark, wet eye with a ring of gold in it and somebody behind it. */
export function eyeMat(lit: LitUniforms, u: Record<string, THREE.IUniform>) {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.1 }), lit, {
    key: 'lantern-eye', uniforms: u, vertPars: `#define EYES\n${VERT}`, vertNormal: 'bend(); objectNormal = bN;', vertBegin: 'transformed = bP;',
    fragPars: `varying vec3 vB, vBN; varying vec2 vSt; varying vec4 vBody, vLume, vSkin, vRip, vMove; uniform sampler2D uDetail; vec3 eG = vec3(0.0); float eR = 0.1; ${LUME} float ignW(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`,
    color: /* glsl */ `{
      if (vSkin.z < 0.999 && ignW(gl_FragCoord.xy) > vSkin.z) discard;
      vec3 n = normalize(vBN), g = normalize(vB + vec3(1e-5)), side = normalize(cross(vec3(0.0, 1.0, 0.0), g) + vec3(0.0, 0.0, 1e-4)), up = cross(g, side); float along = dot(n, g); vec2 e = vec2(dot(n, side), dot(n, up)); float r = along < 0.0 ? 2.0 : length(e), a = atan(e.y, e.x + 1e-5);
      vec3 cold = coldOf(vSkin.y), white = mix(vec3(0.16, 0.2, 0.26), vec3(0.03, 0.05, 0.1), smoothstep(0.55, 0.95, r)); white *= 0.75 + 0.5 * texture2D(uDetail, n.yz * 1.3).r;
      float fib = texture2D(uDetail, vec2(a * 0.955, r * 0.3)).r, fib2 = texture2D(uDetail, vec2(a * 2.865, r * 0.7 + 0.4)).r, big = mix(0.3, 0.44, vLume.y); vec3 iris = mix(vec3(1.0, 0.62, 0.2), cold * 0.7, smoothstep(big, 0.62, r)) * (0.3 + 1.2 * fib) * (0.6 + 0.8 * fib2); iris *= 1.0 - 0.85 * smoothstep(0.55, 0.66, r);
      vec3 c = mix(white, iris * 0.6, smoothstep(0.69, 0.655, r)); float pupil = smoothstep(big + 0.02, big - 0.02, length(e * vec2(0.92, 1.08))); c = mix(c, vec3(0.002, 0.003, 0.006), pupil); eG = iris * smoothstep(0.68, 0.6, r) * (1.0 - pupil) * (0.2 + 0.35 * vLume.x);
      // Far down in the dark of it, a few lights, like a town seen from the sea at night.
      eG += mix(cold, vec3(1.0), 0.5) * stars(e * 30.0, 2.6, 0.22, 0.4) * pupil * 0.35;
      float shut = vMove.w, lid = mix(0.66 + 0.12 * vLume.y, -0.42, shut), low = mix(-0.7, -0.44, shut), bow = 0.26 * n.z * n.z, cover = max(smoothstep(lid - bow - 0.02, lid - bow + 0.02, n.y), smoothstep(low + bow + 0.02, low + bow - 0.02, n.y)); vec3 skin = mix(vec3(0.02, 0.045, 0.085), vec3(0.05, 0.035, 0.09), vSkin.y) * (0.6 + 0.9 * texture2D(uDetail, vec2(n.z * 0.7, n.y * 4.0)).r); c = mix(c, skin, cover); eG *= 1.0 - cover;
      float rim = smoothstep(0.08, 0.0, abs(n.y - lid + bow)) * (1.0 - cover); c *= 1.0 - 0.7 * rim; eR = mix(0.06, 0.6, cover);
      // The light in it that makes it alive: always somewhere up and to one side.
      vec3 hl = normalize(vec3(sign(vBN.x) * 0.0 + vBody.z * 0.86, 0.42, -0.3)); float spark = smoothstep(0.988, 0.994, dot(n, hl)) + 0.45 * smoothstep(0.9965, 0.998, dot(n, normalize(vec3(vBody.z * 0.9, -0.05, 0.33)))); eG += vec3(0.9, 0.97, 1.0) * spark * (1.0 - cover) * 2.2; eG += skin * cover * 0.08; diffuseColor.rgb = c; }`,
    rough: 'roughnessFactor = eR;', emissive: 'totalEmissiveRadiance += eG;',
  });
}

/** Fins, flukes and the sail on its back: skin so thin that stars show through, with light running about in it. Laid over the picture, so it finds out for itself what is in front. */
export function veilMat(lit: LitUniforms, u: Record<string, THREE.IUniform>, depth: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, ...depth, uSunV: lit.uSunV, uSunE: lit.uSunE, uStarAmb: lit.uStarAmb }, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${VERT}\nvarying vec3 vN, vP; void main() { bend(); vec4 v = modelViewMatrix * vec4(bP, 1.0); vN = mat3(modelViewMatrix) * bN; vP = v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vB, vBN, vN, vP; varying vec2 vSt; varying vec4 vBody, vLume, vSkin, vRip, vMove; uniform sampler2D uDetail; uniform vec2 uRes; uniform vec3 uSunV, uSunE, uStarAmb; ${DEPTH_GLSL} ${LUME}
      void main() {
        float room = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (room < -0.4) discard;
        float kd = floor(vBody.z + 0.5), f = vSt.x, k = vSt.y, t = vMove.y, hue = vSkin.y, px = length(fwidth(vB)), n0 = kd < 0.5 ? 9.0 : kd < 1.5 ? 5.0 : 22.0, along = kd > 1.5 ? k : f, w = vB.z + abs(vB.x) * 0.5 - vLume.z; vec3 cold = mix(coldOf(hue), vec3(1.0, 0.68, 0.25), vLume.w * 0.5), warm = warmOf(hue);
        float pulse = vLume.y * smoothstep(-190.0, 0.0, w) * smoothstep(60.0, 0.0, w), ring = length(vB - vRip.xyz) - vRip.w * 420.0; pulse += 0.9 * smoothstep(1.0, 0.0, vRip.w) * smoothstep(-70.0, 0.0, ring) * smoothstep(16.0, 0.0, ring); float on = vLume.x + pulse * 3.0;
        float cr = f * n0, rx = abs(fract(cr + 0.5) - 0.5), rw = fwidth(cr) * 0.8, rib = smoothstep(0.055 + rw, 0.02, rx) * (1.0 - 0.5 * k), fine = smoothstep(0.2, 0.0, abs(fract(cr * 5.0) - 0.5)) * (1.0 - smoothstep(0.3, 1.0, fwidth(cr * 5.0)));
        // Light runs out along it, as it does on the floor of a pool.
        vec2 q = vec2(f * 1.3 - t * 0.022, k * 0.5 + 0.06 * sin(t * 0.3 + f * 5.0)); float a = texture2D(uDetail, q * 0.9 + 0.1 * hue).r, b = texture2D(uDetail, q * 1.7 + vec2(t * 0.013, 0.37)).r, web = smoothstep(0.11, 0.0, abs(a - b)), run = 0.5 + 0.5 * sin(f * 9.0 - t * 1.6 + k * 2.0);
        float edge = smoothstep(0.86, 1.0, k), sky = stars(vec2(vB.x, vB.z), 9.0, 0.25, px) + 0.6 * stars(vec2(vB.z, vB.x), 4.0, 0.3, px);
        vec3 n = normalize(vN + vec3(1e-6)), v = normalize(-vP); if (dot(n, v) < 0.0) n = -n; float sd = dot(n, uSunV), lit0 = max(sd, 0.0), through = max(-sd, 0.0), facing = dot(n, v);
        vec3 tint = mix(mix(vec3(0.05, 0.2, 0.34), vec3(0.22, 0.1, 0.4), hue), warm * 0.55, 0.4 * k * k), film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + facing * 1.4 + f * 0.8 + k * 0.5));
        float body = clamp(0.56 - 0.4 * k + 0.5 * rib + 0.1 * fine + 0.12 * pulse, 0.0, 0.96); body = mix(body, 1.0, pow(max(1.0 - facing, 0.0), 4.0) * 0.5);
        vec3 c = tint * (uSunE * 0.3183 * (lit0 * 0.9 + 0.12) + uStarAmb * 1.5 + cold * 0.1) * (0.55 + 0.45 * fine + 0.4 * a), T = mix(tint * 1.6, vec3(0.75, 0.42, 0.3), 0.35) * uSunE * 0.3183 * (through * (1.0 - 0.75 * rib) * 1.25); c = (c + T) * body;
        c += mix(tint, film, 0.6) * uSunE * 0.3183 * pow(clamp(dot(reflect(-uSunV, n), v), 0.0, 1.0), 9.0) * 0.5 * (sd > 0.0 ? 1.0 : 0.0);
        c += (cold * (web * (0.2 + 0.9 * on) * (0.35 + 0.65 * run) + rib * 0.1 * on + sky * (0.25 + 0.9 * on) * 0.8 + 0.015 + 0.12 * pulse) + mix(cold, warm, 0.6) * edge * (0.25 + 1.1 * on)) * (1.0 - 0.6 * vSkin.w);
        float fade = vSkin.z; gl_FragColor = vec4(c, body) * fade;
      }`,
  });
}
