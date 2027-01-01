import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import type { Coat } from '../../life-core';
import { patchLit, type LitUniforms } from '../../lit';

// What every body plan wears: one program for all of them. Bones come out of a small texture, three rows of four for each, a line for each animal.

export const BONES = /* glsl */ `
  attribute vec4 aBone, aTint, aSurf, aEye, aPose; uniform highp sampler2D uBones; uniform float uTime;
  varying vec3 vOP, vON; varying vec4 vTi, vSu, vEy, vPo;
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vTi = aTint; vSu = aSurf; vEy = aEye; vPo = aPose;
    int y = int(aPose.x + 0.5), a = int(aBone.x + 0.5) * 3, b = int(aBone.y + 0.5) * 3; float w = aBone.z;
    vec4 r0 = texelFetch(uBones, ivec2(a, y), 0), r1 = texelFetch(uBones, ivec2(a + 1, y), 0), r2 = texelFetch(uBones, ivec2(a + 2, y), 0);
    if (w > 0.003) { r0 = mix(r0, texelFetch(uBones, ivec2(b, y), 0), w); r1 = mix(r1, texelFetch(uBones, ivec2(b + 1, y), 0), w); r2 = mix(r2, texelFetch(uBones, ivec2(b + 2, y), 0), w); }
    vec4 q = vec4(p, 1.0); p = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
    vec3 m = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)); float l = length(m); n = l > 1e-5 ? m / l : vec3(0.0, 1.0, 0.0);
  }`;
const PARS = /* glsl */ `
  uniform sampler2D uDetail; uniform vec3 uCB, uCC, uFlush, uGlowC; uniform vec4 uPat, uKind; uniform float uTime, uSize, uPupil;
  varying vec3 vOP, vON; varying vec4 vTi, vSu, vEy, vPo;
  vec4 skD(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  float skH, skRough, skGlow, skRim, skThin;
  vec3 bumpBy(vec3 n, float h) {
    vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1);
    vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2), q = abs(d) * n - g; float l = length(q); return l > 1e-12 ? q / l : n;
  }`;
const COLOR = /* glsl */ `
  {
    // vSu: markings, gloss, glow, shade in the folds. vEy: across the eye, up it, whether it is one; grain. vPo: line, glow, flush, own number.
    vec3 sN = vON / max(1e-4, length(vON)), sw = pow(abs(sN) + 1e-3, vec3(4.0)); sw /= sw.x + sw.y + sw.z;
    float me = vPo.w, S = uPat.w + me * 3.0, up = sN.y; vec3 P = vOP + vec3(0.0, S, S * 1.7); float k = uPat.y;
    vec4 a0 = skD(P * 0.42 * k + 0.7, sw), a1 = skD(P * 1.7 * k, sw), a2 = skD(P * 8.0 * k + 0.31, sw);
    float f = uPat.x, mark = 0.0;
    if (f < 0.5) mark = smoothstep(0.42, 0.66, a0.r * 0.7 + a1.r * 0.3) * 0.6;
    else if (f < 1.5) mark = smoothstep(-0.1, 0.22, sin((vOP.z + 0.3 * vOP.y + (a0.r - 0.5) * 0.3) * 13.0 * k) + (a1.r - 0.5) * 0.7);
    else if (f < 2.5) mark = smoothstep(0.4, 0.3, skD(P * 0.36 * k, sw).a + (a1.r - 0.5) * 0.2);
    else if (f < 3.5) mark = smoothstep(0.56, 0.47, skD(P * 0.21 * k, sw).a + (a1.r - 0.5) * 0.16);
    else { float a = skD(P * 0.3 * k, sw).a; mark = smoothstep(0.5, 0.42, a) * (1.0 - 0.75 * smoothstep(0.3, 0.2, a)); }
    float coat = clamp(vSu.x, 0.0, 1.0), stone = clamp(vEy.w, 0.0, 1.0); mark *= uPat.z;
    vec3 c = vTi.rgb * (0.86 + 0.28 * fract(me * 7.7));
    // How it feels shows in the markings first, and then everywhere.
    c = mix(c, mix(uCB, uFlush, vPo.z), mark * coat); c = mix(c, uFlush, vPo.z * coat * 0.35);
    c = mix(c, uCC, (1.0 - smoothstep(-0.75, 0.0, up + (a1.r - 0.5) * 0.35)) * 0.8 * coat);
    c *= 1.0 - 0.3 * smoothstep(0.45, 1.0, up + (a0.r - 0.5) * 0.5) * coat;
    float px = fwidth(vOP.x) + fwidth(vOP.y) + fwidth(vOP.z), near = 1.0 - smoothstep(0.004 / k, 0.02 / k, px);
    vec3 fp = vec3(P.x, P.y + P.z * 0.35, P.z * 0.13) * 11.0 * k; float fur = skD(fp, sw).r, fur2 = skD(fp * 2.7 + 0.2, sw).r, scale = smoothstep(0.62, 0.3, skD(P * 1.6 * k, sw).a);
    float tone = mix(mix(0.62 + 0.42 * a1.r + 0.34 * a2.r, 0.42 + 0.62 * fur + 0.5 * fur2 + 0.16 * a1.r, uKind.x), (0.74 + 0.34 * scale) * (0.72 + 0.5 * a1.r), uKind.y * 0.8);
    c *= mix(0.72 + 0.34 * a1.r + 0.22 * a2.r, tone, coat);
    c *= mix(vec3(1.0), vec3(0.5 + 0.55 * a0.r + 0.5 * a2.r) * mix(vec3(1.0), vec3(1.08, 1.0, 0.86), a1.g), stone);
    skH = near * mix((a2.r * 0.007 + a1.r * 0.012) * (1.0 - clamp(vSu.y, 0.0, 1.0) * 0.7), (fur * 0.6 + fur2 * 0.4) * 0.013 * uKind.x + scale * 0.006 * uKind.y + (a2.r * 0.007 + a1.r * 0.018) * (1.0 - uKind.x), coat) / k + near * stone * (a1.r * 0.05 + a2.r * 0.02) / k;
    skRough = mix(mix(0.9, 0.12, clamp(vSu.y, 0.0, 1.0)), mix(0.72, 0.5, uKind.y), coat); skRim = coat * uKind.x; skThin = vTi.a; c *= mix(0.42, 1.0, clamp(vSu.w, 0.0, 1.0));
    skGlow = vSu.z;
    if (vEy.z > 0.5) {
      vec2 e = vEy.xy; float r = length(e), t = uTime * 0.37 + me * 40.0, lid = smoothstep(0.972, 0.985, sin(t) * 0.5 + 0.5 + 0.03 * sin(t * 5.3)), ang = r > 1e-3 ? atan(e.y, e.x) : 0.0;
      vec3 iris = mix(vTi.rgb * 1.2, vTi.rgb * 0.25, smoothstep(0.4, 0.74, r)) * (0.65 + 0.35 * sin(ang * 31.0 + sin(ang * 5.0) * 3.0));
      float pu = uPupil < 0.5 ? r / 0.42 : uPupil < 1.5 ? max(abs(e.x) / 0.56, abs(e.y) / 0.2) : max(abs(e.x) / 0.15, abs(e.y) / 0.62);
      vec3 q = mix(iris, vec3(0.012, 0.009, 0.007), smoothstep(0.74, 0.84, r)); q = mix(q, vec3(0.002), smoothstep(1.08, 0.94, pu));
      float cover = max(max(smoothstep(0.44, 0.5, e.y), smoothstep(-0.64, -0.7, e.y)), lid); cover = max(cover, step(1.15, r));
      c = mix(q, uCB * 0.5 + 0.01, cover); skRough = mix(0.06, 0.7, cover); skH = 0.0; skGlow *= 1.0 - cover; skRim = 0.0;
    }
    diffuseColor.rgb = max(c, vec3(0.0025));
  }`;
const EMIT = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q); float mu = dot(up, uSunV), day = mix(1.0, 0.16, smoothstep(-0.05, 0.25, mu));
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(mu, 0.0) * 0.06 * (0.5 - 0.5 * dot(normal, up));
    totalEmissiveRadiance += mix(uGlowC, vTi.rgb, 0.55) * skGlow * vPo.y * day * 1.5;
    float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
    totalEmissiveRadiance += skRim * rim * diffuseColor.rgb * (sunAt(-vViewPosition) * max(0.0, 0.35 + 0.65 * dot(normal, uSunV)) * 0.16 + skyAt(-vViewPosition, normal) * 0.4);
  }`;

/** What it wears: saved with it if it comes along, so numbers only. */
export interface Hide { coat: Coat; /** What it blushes. */ flush: Rgb; /** 0 blotched, 1 striped, 2 spotted, 3 netted, 4 ringed; how fine, how strong. */ pattern: number; fine: number; strong: number; kind: 'fur' | 'scale' | 'hide'; /** 0 round, 1 a slot, 2 a slit. */ pupil: number; seed: number }

export const boneTexture = (bones: number, lines: number) => { const t = new THREE.DataTexture(new Float32Array(bones * 3 * lines * 4), bones * 3, lines, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
export function planSkin(h: Hide, size: number, lit: LitUniforms, detail: THREE.Texture, time: THREE.IUniform, bones: THREE.Texture): { mat: THREE.MeshStandardMaterial; uniforms: Record<string, THREE.IUniform> } {
  const c = (v: Rgb) => ({ value: new THREE.Color(...v) }), uniforms = { uTime: time, uBones: { value: bones } };
  return { uniforms, mat: patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), lit, {
    key: 'life-plan', uniforms: { ...uniforms, uDetail: { value: detail }, uCB: c(h.coat.b), uCC: c(h.coat.belly), uFlush: c(h.flush), uGlowC: c(h.coat.glow), uSize: { value: size }, uPupil: { value: h.pupil }, uPat: { value: new THREE.Vector4(h.pattern, h.fine, h.strong, h.seed % 1) }, uKind: { value: new THREE.Vector4(h.kind === 'fur' ? 1 : 0, h.kind === 'scale' ? 1 : 0, 0, 0) } },
    vertPars: BONES, vertNormal: 'vec3 rp = position; rig(rp, objectNormal);', vertBegin: 'transformed = rp;',
    fragPars: PARS, color: COLOR, normal: 'normal = bumpBy(normal, skH * uSize);', rough: 'roughnessFactor = skRough;', emissive: EMIT, thin: 'vec3(skThin)',
  }) };
}
