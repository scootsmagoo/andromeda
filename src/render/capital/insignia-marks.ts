import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { KitUniforms } from '../citykit';
import { patchLit, type LitUniforms } from '../lit';
import { MARK } from './insignia-glsl';

/** What the mark is made of, everywhere it is not cloth. */
export const MADE = { bronze: 0, gilt: 1, tubes: 2, paint: 3, paving: 4, lid: 5, /** Taken off the wall: a paler diamond and four bolts. */ gone: 6, /** What somebody has drawn or painted instead. */ drawn: 7 } as const;
const FRAG = /* glsl */ `
uniform sampler2D uDetail; uniform vec3 uCLight; uniform float uClock; uniform vec2 uReach;
varying vec2 vP; varying vec4 vM; varying vec3 vInk; varying float vBig;
vec3 sAlb, sEmit; float sRo, sMe, sHigh;
${MARK}
void mark() {
  float dist = length(vViewPosition), speck = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))); if (speck < smoothstep(uReach.x, uReach.y, dist)) discard;
  int m = int(vM.x + 0.5); vec2 p = vP; float px = fwidth(p.x) + fwidth(p.y) + 1e-4, soft = clamp(px, 0.006, 0.5), sd = vM.y; vec2 g = p * vBig;
  vec3 up = normalize(-vViewPosition - uPC); float night = 1.0 - smoothstep(-0.05, 0.12, dot(up, uSunV));
  vec3 d = texture2D(uDetail, g * 0.41 + sd).rgb, e = texture2D(uDetail, g * 1.9 + sd * 3.0).rgb; float grain = 0.72 + 0.56 * d.r; vec3 lamp = mix(vec3(1.0, 0.66, 0.38), uCLight, 0.35) * night;
  sMe = 0.0; sRo = 0.8; sEmit = vec3(0.0); sHigh = 0.0; vec3 mk = markAt(p, soft); float chalk = 0.0;
  if (m <= 1) {
    float r = length(p), ray = 0.0;
    if (m == 1) { float a = atan(p.y, p.x + 1e-5); ray = smoothstep(0.1, 0.4, cos(a * 24.0)) * step(r, 0.98 - 0.16 * step(0.0, cos(a * 12.0))); mk = markAt(p / 0.72, soft / 0.72); }
    if (mk.x + ray < 0.5) discard;
    // Raised rim and chevrons, sunk field.
    float rim = smoothstep(0.0, 0.12, mk.z); sHigh = mk.x > 0.5 ? mk.y * 0.05 + rim * 0.02 : 0.0;
    vec3 BR = m == 1 ? vec3(0.95, 0.62, 0.17) : vec3(0.42, 0.25, 0.09), DK = m == 1 ? vec3(0.055, 0.03, 0.008) : vec3(0.045, 0.034, 0.024); sAlb = mix(DK, BR, mk.x > 0.5 ? max(mk.y, 1.0 - smoothstep(0.02, 0.05, mk.z)) : 1.0) * (0.8 + 0.4 * d.r);
    sAlb = mix(sAlb, vec3(0.1, 0.2, 0.15), (m == 0 ? 0.5 : 0.0) * smoothstep(0.5, 0.75, d.g) * (1.0 - mk.y * 0.6)); sMe = 0.85; sRo = (m == 1 ? 0.22 : 0.36) + 0.2 * d.b; sEmit = sAlb * lamp * (m == 1 ? 0.55 : 0.3);
  } else if (m == 2) {
    // Tubes of light, and the chevrons run down it one after another.
    float l = abs(p.x) + abs(p.y), w = 0.022, t = smoothstep(w + soft, w - soft * 0.5, abs(l - 0.93)), on = 0.0, glowy = exp(-abs(l - 0.93) * 16.0) * 0.16;
    for (int i = 0; i < 3; i++) { float k = float(i), y = 0.22 - k * 0.27, x = abs(p.x), W = i == 2 ? 0.26 : 0.38, q = p.y - y - 0.67 * (x - W * 0.5), pulse = 0.25 + 1.0 * pow(max(0.0, 0.5 + 0.5 * cos(uClock * 2.4 - k * 1.1)), 3.0); float c = smoothstep(W + soft, W - soft, x); on += smoothstep(w * 1.3 + soft, w * 1.3 - soft * 0.5, abs(q) * 0.83) * c * pulse; glowy += exp(-abs(q) * 14.0) * 0.18 * smoothstep(W + 0.1, W - 0.1, x) * pulse; }
    float back = mk.x * step(0.5, mk.x); if (back < 0.5) discard; float buzz = vM.z > 0.02 ? step(vM.z * 0.8, fract(sin(floor(uClock * 11.0) + sd * 50.0) * 43.7)) : 1.0;
    sAlb = vec3(0.012); sRo = 0.3; vec3 a = vInk, b = mix(vInk.brg, vec3(1.0, 0.7, 0.35), 0.4); sEmit = (b * t * 1.1 + a * on + mix(b, a, 0.5) * glowy) * mix(1.1, 4.2, night) * buzz;
  } else if (m == 3) {
    float worn = smoothstep(0.34, 0.5, texture2D(uDetail, g * 0.23 + sd * 5.0).r * 0.7 + e.r * 0.3 + 0.06), run = smoothstep(0.55, 0.9, texture2D(uDetail, vec2(g.x * 2.3 + sd, 0.2)).g) * step(p.y, -1.0 + abs(p.x)) * smoothstep(-1.0, -0.4, p.y) * 0.8;
    float k = max((mk.x - mk.y) * worn, run * step(0.985, 1.0 - abs(fract(g.x * 3.0) - 0.5) * 0.06)); if (k < 0.35 + 0.3 * (speck - 0.5) && vM.z < 0.02) discard; sAlb = vInk * grain * 0.9; if (k < 0.35) { chalk = -1.0; } sEmit = sAlb * lamp * 0.25;
  } else if (m == 4) {
    // Marble let into the street: black, bone and a line of brass, worn where people walk round it.
    float l = abs(p.x) + abs(p.y); if (l > 1.0) discard; float vein = smoothstep(0.47, 0.5, d.r) * smoothstep(0.56, 0.5, d.r); vec3 blk = vec3(0.022, 0.021, 0.024) + vein * 0.12, bone = vec3(0.5, 0.45, 0.35) * (0.85 + 0.3 * d.g), red = vec3(0.2, 0.018, 0.016) * (0.8 + 0.4 * d.r);
    vec2 j = abs(fract((p * mat2(0.7071, 0.7071, -0.7071, 0.7071)) * 3.5359 * 2.0) - 0.5); float joint = smoothstep(0.49 - px * 4.0, 0.5, max(j.x, j.y)) * (1.0 - smoothstep(0.02, 0.1, px)); vec3 q = markAt(p / 0.84, soft); sAlb = mix(red, mix(blk, bone, q.y), q.x); float br = smoothstep(0.012 + soft, 0.012, abs(l - 0.9)) + smoothstep(0.012 + soft, 0.012, abs(l - 0.98)); sAlb = mix(sAlb, vec3(0.5, 0.32, 0.1), min(br, 1.0)); sMe = 0.8 * min(br, 1.0);
    sAlb *= 1.0 - 0.45 * joint; sRo = 0.3 + 0.35 * e.g; sEmit = sAlb * lamp * 0.22;
  } else if (m == 5) {
    float r = length(p); if (r > 1.0) discard; vec3 q = markAt(p / 0.7, soft); float rib = step(0.5, fract(r * 9.0)) * step(0.72, r) + (1.0 - q.x) * step(r, 0.72) * step(0.5, fract((p.x + p.y) * 7.0)) * step(0.5, fract((p.x - p.y) * 7.0)); rib *= 1.0 - smoothstep(0.03, 0.12, px);
    sAlb = vec3(0.075, 0.07, 0.066) * (0.7 + 0.6 * max(rib, q.y * q.x)) * grain; sHigh = 0.02 * max(rib, q.y * q.x); sMe = 0.55; sRo = 0.5 - 0.2 * max(rib, q.y); sEmit = sAlb * lamp * 0.2;
  } else if (m == 6) {
    float l = abs(p.x) + abs(p.y), b = 1.0; for (int i = 0; i < 4; i++) { vec2 c = i == 0 ? vec2(0.8, 0.0) : i == 1 ? vec2(-0.8, 0.0) : i == 2 ? vec2(0.0, 0.8) : vec2(0.0, -0.8); b = min(b, length(p - c)); }
    if (l > 1.0 || dist > 150.0) discard; if (b < 0.045) { sAlb = vec3(0.02); } else { if (speck > 0.42 - 0.2 * e.r) discard; sAlb = vec3(0.5, 0.48, 0.44) * grain; if (b < 0.3 && p.y < 0.0 && abs(p.x) < 0.9) sAlb = mix(sAlb, vec3(0.22, 0.09, 0.03), 0.5); }
    sEmit = sAlb * lamp * 0.2;
  } else {
    float k = doodle(p * 1.02, floor(sd * 3.999), soft), disc = smoothstep(0.97 + soft, 0.97 - soft, length(p) + 0.05 * sin(atan(p.y, p.x + 1e-5) * 7.0 + sd * 9.0)); if (disc < 0.5) discard; float worn = smoothstep(0.2, 0.42, e.r * 0.5 + d.g * 0.5 + 0.1); sAlb = mix(vInk * 0.75, vec3(0.8, 0.76, 0.66), k) * mix(0.8, 1.1, worn) * grain; sEmit = sAlb * lamp * 0.35;
  }
  if (vM.z > 0.02 && m != 2 && m < 6) {
    // Chalk: a moustache for a chin that is three chins, eyes, and a ruler with a bend in it.
    vec2 q = p + 0.02 * vec2(sin(p.y * 31.0 + sd * 7.0), cos(p.x * 27.0)); float w = 0.032, c = 0.0; vec2 s = vec2(abs(q.x), q.y);
    c = max(c, lineAt(s, vec2(0.02, -0.02), vec2(0.2, 0.06), w * 1.7, soft)); c = max(c, lineAt(s, vec2(0.2, 0.06), vec2(0.34, 0.2), w, soft)); c = max(c, smoothstep(w, w - soft - 0.01, abs(length(s - vec2(0.2, 0.33)) - 0.1))); c = max(c, smoothstep(0.045, 0.03, length(s - vec2(0.18 + 0.04 * sign(q.x) * sign(s.x), 0.32))));
    c = max(c, lineAt(q, vec2(-0.5, -0.52), vec2(-0.05, -0.44), w * 1.3, soft)); c = max(c, lineAt(q, vec2(-0.05, -0.44), vec2(0.3, -0.64), w * 1.3, soft));
    c *= step(1.0 - vM.z, 0.98) * smoothstep(0.22, 0.45, e.g * 0.6 + d.b * 0.4 + 0.08); if (chalk < 0.0 && c < 0.4) discard; sAlb = mix(sAlb, mix(vec3(0.82, 0.8, 0.74), vec3(0.9, 0.55, 0.6), step(0.5, sd)), c * 0.9); sMe *= 1.0 - c; sRo = mix(sRo, 0.95, c); sHigh *= 1.0 - c;
  } else if (chalk < 0.0) discard;
}
vec3 bumped(vec3 n, float h, float k) { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), r1 = cross(b, n), r2 = cross(n, a); float det = dot(a, r1); vec3 q = abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * k; float l = dot(q, q); return l > 1e-20 ? q / sqrt(l) : n; }`;

export interface Mark { m: THREE.Matrix4; /** Half across, metres. */ r: number; made: number; seed: number; /** How much has been drawn on it, 0 to 1; for tubes, how badly they flicker. */ chalk: number; ink: Rgb }
/** Every mark that is not cloth, in one draw. */
export class Marks {
  readonly mesh: THREE.InstancedMesh; private mat: THREE.MeshStandardMaterial;
  constructor(lit: LitUniforms, kit: KitUniforms, readonly most: number, near: number, far: number) {
    this.mat = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), lit, { key: 'prime-mark', uniforms: { ...kit, uReach: { value: new THREE.Vector2(near, far) } },
      vertPars: 'attribute vec4 aMark; attribute vec3 aInk; varying vec2 vP; varying vec4 vM; varying vec3 vInk; varying float vBig;', vertBegin: 'vP = position.xy; vM = aMark; vInk = aInk; vBig = aMark.w; transformed = vec3(position.xy * aMark.w, 0.0);',
      fragPars: FRAG, color: 'mark(); diffuseColor.rgb = sAlb;', rough: 'roughnessFactor = sRo;', normal: 'if (sHigh > 0.0) normal = bumped(normal, sHigh * vBig * 0.8, 1.0 - smoothstep(0.02, 0.09, fwidth(vP.x) + fwidth(vP.y)));', emissive: 'totalEmissiveRadiance += sEmit;' });
    const base = this.mat.onBeforeCompile; this.mat.onBeforeCompile = (s, r) => { base.call(this.mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMe;'); };
    const g = new THREE.PlaneGeometry(2, 2); g.setAttribute('aMark', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)); g.setAttribute('aInk', new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3)); this.mesh = new THREE.InstancedMesh(g, this.mat, most); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0;
  }
  lay(list: readonly Mark[]) { const M = this.mesh, a = M.geometry.attributes.aMark as THREE.BufferAttribute, c = M.geometry.attributes.aInk as THREE.BufferAttribute, n = Math.min(list.length, this.most); for (let i = 0; i < n; i++) { const q = list[i]!; M.setMatrixAt(i, q.m); a.setXYZW(i, q.made, q.seed, q.chalk, q.r); c.setXYZ(i, ...q.ink); } M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = a.needsUpdate = c.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mat.dispose(); }
}
