import * as THREE from 'three';
import { patchLit, type LitUniforms } from '../../../render/lit';
import type { World } from '../../../render/world';

/**
 * What the kitchen is made of and how it is lit. Everything here is drawn in the kitchen's own centimetres, and one lamp over the table does
 * nearly all the work, so it is worked out here for each speck of the picture: which way the lamp is, how far, and whether something is in the way.
 */
export const BULB = new THREE.Vector3(0, 151, 20), WINDOW = { x0: -55, x1: 75, y0: 108, y1: 200, z: -180 } as const;
/** How wide the map of what the lamp can see is: tangent of half of it. And centimetres from the lamp to the end of the map. */
const WIDE = 4.4, DEEP = 400;
/** What a thing is made of. The first five are hard, the rest are soft. */
export const K = { paint: 0, wood: 1, glaze: 2, metal: 3, tile: 4, glow: 5, wall: 6, cloth: 0, paper: 1, bread: 2, wax: 3, leaf: 4 } as const;

export interface LampUniforms { [k: string]: THREE.IUniform; uVR: { value: THREE.Matrix4 }; uBulb: { value: THREE.Vector3 }; uLampE: { value: THREE.Color }; uShS: THREE.IUniform; uShD: THREE.IUniform; uAmb: { value: THREE.Color }; uWin: { value: THREE.Color }; uHall: { value: THREE.Color }; uDetail: THREE.IUniform; uTime: { value: number } }
export const lampUniforms = (w: World): LampUniforms => ({ uVR: { value: new THREE.Matrix4() }, uBulb: { value: BULB.clone() }, uLampE: { value: new THREE.Color(9.4, 6.5, 3.5) }, uShS: { value: null }, uShD: { value: null }, uAmb: { value: new THREE.Color(0.5, 0.4, 0.32) }, uWin: { value: new THREE.Color(1.5, 2.5, 4.4) }, uHall: { value: new THREE.Color(0, 0, 0) }, uDetail: { value: w.tex.detail }, uTime: { value: 0 } });

/** Light for one speck: `gP` where it is, centimetres; `gW` which way it faces; and `gL` the way to the lamp, as the camera sees it. */
const PARS = /* glsl */ `
uniform mat4 uVR; uniform vec3 uBulb, uLampE, uAmb, uWin, uHall; uniform sampler2D uShS, uShD, uDetail; uniform float uTime;
varying vec3 vT; varying vec2 vK;
vec3 gL = vec3(0.0, 1.0, 0.0), gP, gGlow = vec3(0.0), gThin = vec3(0.0); float gH = 0.0, gR = 0.8, gM = 0.0, gWet = 0.0, gIn = 1.0, gBump = 1.0;
vec3 turnV(vec3 d) { vec3 q = mat3(uVR) * d; return q / max(length(q), 1e-6); }
float ignK(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float lampMap(sampler2D t, vec2 uv, float d, float r, float a) {
  float s = 0.0;
  for (int i = 0; i < 7; i++) { float k = (float(i) + 0.5) / 7.0, w = a + float(i) * 2.39996; s += step(d, texture2D(t, uv + vec2(cos(w), sin(w)) * sqrt(k) * r).r); }
  return s / 7.0;
}
/** How much of the lamp gets here: distance, the edge of the shade, and what is in between. */
vec3 lampK(vec3 p, vec3 n) {
  vec3 d = uBulb - p; float l = max(length(d), 4.0), c = d.y / l, k = 5929.0 / (l * l), cone = smoothstep(0.10, 0.34, c);
  vec3 through = uLampE * vec3(0.055, 0.04, 0.026) * min(k, 3.0) * (0.35 + 0.65 * smoothstep(-0.5, 0.3, c));
  if (cone < 0.001) return through;
  vec2 q = -d.xz / max(d.y, 1.0); float s = 1.0;
  if (max(abs(q.x), abs(q.y)) < ${(WIDE * 0.99).toFixed(2)}) {
    vec2 uv = q / ${(WIDE * 2).toFixed(2)} + 0.5; float a = ignK(gl_FragCoord.xy) * 6.283, z = (d.y - 0.3 - 0.008 * d.y * (1.0 - abs(n.y))) / ${DEEP.toFixed(1)};
    s = min(lampMap(uShS, uv, z, 0.0016, a), lampMap(uShD, uv, z, 0.0026, a));
  }
  return uLampE * k * cone * s + through;
}
/** The rest of the room, as it lights a wall that faces \`n\`: the ceiling, the lit table, the window, and the hall when the door is open. */
vec3 roomK(vec3 p, vec3 n) {
  float under = smoothstep(4.0, -10.0, p.y - 75.0) * smoothstep(122.0, 96.0, abs(p.x)) * smoothstep(70.0, 45.0, abs(p.z - 20.0)), dim = 1.0 - 0.72 * under;
  vec3 c = uAmb * (0.62 + 0.3 * n.y) * dim * (0.75 + 0.5 * smoothstep(0.0, 160.0, p.y));
  c += uLampE * vec3(0.05, 0.036, 0.024) * max(-n.y, 0.0) * smoothstep(70.0, 100.0, p.y) + uLampE * vec3(0.03, 0.022, 0.015) * max(0.3 - n.y * 0.7, 0.0) * exp(-max(p.y, 0.0) / 60.0);
  vec3 w = vec3(clamp(p.x, ${WINDOW.x0.toFixed(1)}, ${WINDOW.x1.toFixed(1)}), clamp(p.y, ${WINDOW.y0.toFixed(1)}, ${WINDOW.y1.toFixed(1)}), ${WINDOW.z.toFixed(1)}) - p; float l = max(length(w), 6.0); w /= l;
  c += uWin * max(dot(n, w) * 0.8 + 0.2, 0.0) * max(-w.z, 0.0) * 2600.0 / (l * l + 2600.0) * dim * (1.0 - 0.6 * smoothstep(92.0, 80.0, p.y) * smoothstep(-100.0, -130.0, p.z));
  vec3 h = vec3(-206.0, clamp(p.y, 0.0, 200.0), clamp(p.z, 45.0, 118.0)) - p; l = max(length(h), 6.0); h /= l;
  return c + uHall * max(dot(n, h) * 0.85 + 0.15, 0.0) * max(-h.x, 0.0) * 5000.0 / (l * l + 5000.0) * dim;
}`;
/** Inside, the star out there does not come into it: the lamp is the sun. */
const INDOORS = /* glsl */ `
#define uSunV gL
vec3 sunK(vec3 v) { return lampK(gP, turnV(gN)); }
vec3 skyK(vec3 v, vec3 n) { return roomK(gP, turnV(n)); }
#define sunAt sunK
#define skyAt skyK`;
/** Seen from the ship the star has its say as well: on the outside of the walls, and on whatever it can reach through the window and the side that is missing. */
const OUTDOORS = /* glsl */ `
uniform vec3 uStarK;
vec3 sunK(vec3 v) {
  vec3 s = uStarK, p = gP + turnV(gN) * 2.0; vec3 a = abs(p - vec3(0.0, 125.0, 0.0)); float in0 = step(a.x, 210.0) * step(a.y, 125.0) * step(a.z, 180.0);
  if (in0 > 0.5) {
    vec3 t = (sign(s) * vec3(210.0, 125.0, 180.0) + vec3(0.0, 125.0, 0.0) - p) / s; float m = min(t.x, min(t.y, t.z)); vec3 h = p + s * m;
    in0 = t.z <= m + 0.01 ? (s.z > 0.0 ? 0.0 : 1.0 - step(${WINDOW.x0.toFixed(1)}, h.x) * step(h.x, ${WINDOW.x1.toFixed(1)}) * step(${WINDOW.y0.toFixed(1)}, h.y) * step(h.y, ${WINDOW.y1.toFixed(1)})) : 1.0;
  }
  return sunAt(v) * (1.0 - in0);
}
vec3 skyK(vec3 v, vec3 n) { vec3 w = turnV(n), a = abs(gP + w * 2.0 - vec3(0.0, 125.0, 0.0)), g = turnV(gN); float i = step(a.x, 212.0) * step(a.y, 127.0) * step(a.z, 192.0); vec3 l = normalize(uBulb - gP); return skyAt(v, n) * (1.0 - 0.8 * i) + (roomK(gP, w) + lampK(gP, w) * max(dot(w, l), 0.0)) * i; }
#define sunAt sunK
#define skyAt skyK`;

const HARD = /* glsl */ `{
  gP = (uVR * vec4(-vViewPosition, 1.0)).xyz; vec3 T = vT, fc = cross(dFdx(T), dFdy(T)), an = abs(fc), base = diffuseColor.rgb; float kd = floor(vK.x + 0.5), pr = vK.y, near = smoothstep(60.0, 4.0, length(vViewPosition) * uNear);
  vec2 q = an.y > max(an.x, an.z) ? T.xz : an.x > an.z ? T.zy : T.xy; vec3 d0 = texture2D(uDetail, q / 43.0 + pr).rgb, d1 = texture2D(uDetail, q / 7.3 + 0.3).rgb; vec4 d2 = texture2D(uDetail, q / 1.3);
  if (kd < 0.5) { base *= 0.86 + 0.28 * d0.r; base = mix(base, base * vec3(0.7, 0.62, 0.5), smoothstep(0.62, 0.8, d0.r * 0.6 + d1.r * 0.4) * 0.5); gR = mix(0.62, 0.34, smoothstep(0.35, 0.6, d1.r)) ; gR = mix(gR, 0.9, step(0.8, pr)); gH = d1.r * 0.05 + d2.r * 0.012; }
  else if (kd < 1.5) {
    // Growth rings, sawn along: broad bands, then fibres, then pores.
    float v = T.y + T.z; vec3 g = texture2D(uDetail, vec2(T.x / 110.0 + pr * 7.3, v / 13.0 + pr * 3.1)).rgb, f = texture2D(uDetail, vec2(T.x / 26.0 + pr, v / 1.9)).rgb, h = texture2D(uDetail, vec2(T.x / 5.0, v / 0.31 + pr)).rgb;
    float ring = 0.5 + 0.5 * sin((g.r * 9.0 + v * 0.55 + pr * 9.0) * 4.0); base *= mix(0.62, 1.14, ring * 0.55 + g.g * 0.45) * (0.8 + 0.4 * f.r) * (0.86 + 0.28 * h.r) * (0.9 + 0.2 * fract(pr * 17.0)); base = mix(base, base * vec3(0.42, 0.3, 0.2), smoothstep(0.63, 0.72, d1.r * 0.5 + d0.r * 0.5) * 0.4);
    gR = 0.36 + 0.3 * f.r + 0.12 * d1.g; gH = f.r * 0.045 + h.r * 0.03 + d1.r * 0.02;
  } else if (kd < 2.5) { float sp = smoothstep(0.16, 0.08, d2.a) * step(0.62, d1.r); base = mix(base, base * vec3(0.42, 0.3, 0.2), sp * 0.6 * step(pr, 0.5)); base *= 0.93 + 0.14 * d0.r; gR = 0.13 + 0.1 * d1.r; gH = d0.r * 0.12 + d1.r * 0.018; }
  else if (kd < 3.5) { float br = texture2D(uDetail, vec2(q.x / 21.0, q.y / 0.5)).r; base *= 0.8 + 0.3 * br; base = mix(base, vec3(0.05, 0.035, 0.02), smoothstep(0.6, 0.78, d0.r * 0.5 + d1.r * 0.5) * (0.25 + pr)); gM = 0.92; gR = 0.2 + 0.2 * br + 0.2 * d1.r * d0.r + pr * 0.3; gH = br * 0.008 + d1.r * 0.015; }
  else if (kd < 4.5) {
    // 0 tiles on a wall, 1 squares on a floor, 2 bricks in courses.
    vec2 s = pr < 0.5 ? vec2(15.0) : pr < 1.5 ? vec2(30.0) : vec2(22.0, 7.5), c = q / s; float row = floor(c.y); if (pr > 1.5) c.x += 0.5 * mod(row, 2.0); vec2 id = floor(c), f = fract(c), e = min(f, 1.0 - f) * s; float w = pr < 1.5 ? 0.28 : 0.55, m = min(e.x, e.y), gr = smoothstep(w, w * 0.45, m + (d2.r - 0.5) * 0.12), rn = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
    if (pr > 0.5 && pr < 1.5) base = mix(base, vec3(0.05, 0.062, 0.066), mod(id.x + id.y, 2.0)) ; base *= 0.86 + 0.26 * rn; float dirt = smoothstep(0.45, 0.75, d0.r * 0.6 + d1.r * 0.4); base *= 1.0 - (pr > 0.5 ? 0.45 : 0.12) * dirt;
    base = mix(base, (pr > 1.5 ? vec3(0.32, 0.29, 0.25) : pr > 0.5 ? vec3(0.055, 0.045, 0.036) : vec3(0.36, 0.33, 0.27)) * (0.6 + 0.5 * d1.r), gr); gR = pr < 0.5 ? mix(0.12 + 0.08 * d1.r, 0.9, gr) : pr < 1.5 ? mix(0.3 + 0.35 * d1.r, 0.9, gr) : 0.95; gH = -gr * 0.12 + (pr > 1.5 ? d2.r * 0.12 + d1.r * 0.2 : d0.r * 0.1 + d1.r * 0.01);
  } else if (kd < 5.5) { gGlow = base * pr; gR = 1.0; }
  else { base *= 0.88 + 0.22 * d0.r; base *= 1.0 - 0.18 * smoothstep(0.5, 0.75, d1.r); base = mix(base, vec3(0.42, 0.4, 0.36), pr * smoothstep(0.55, 0.6, d0.r * 0.5 + d1.r * 0.5)); gR = 0.92; gH = d1.r * 0.05 + d2.r * 0.04; }
  diffuseColor.rgb = base; }`;
const SOFT = /* glsl */ `{
  gP = (uVR * vec4(-vViewPosition, 1.0)).xyz; vec3 T = vT, fc = cross(dFdx(T), dFdy(T)), an = abs(fc), base = diffuseColor.rgb; float kd = floor(vK.x + 0.5), pr = vK.y, near = smoothstep(60.0, 4.0, length(vViewPosition) * uNear);
  vec2 q = an.y > max(an.x, an.z) ? T.xz : an.x > an.z ? T.zy : T.xy; vec3 d0 = texture2D(uDetail, q / 31.0).rgb, d1 = texture2D(uDetail, q / 5.7 + 0.3).rgb; vec4 d2 = texture2D(uDetail, q / 1.1);
  if (kd < 0.5) { vec2 w = q * 6.2832 / 0.22; float far = smoothstep(0.9, 0.25, length(fwidth(q)) / 0.22), th = (sin(w.x) * sin(w.y) * 0.5 + 0.5 * sin(w.x + w.y * 0.5)) * far; float ck = pr > 0.25 && pr < 0.75 ? step(0.5, fract(q.x / 5.0)) + step(0.5, fract(q.y / 5.0)) : 0.0; base = mix(base, vec3(0.62, 0.55, 0.44), ck * 0.42); base *= 0.8 + 0.2 * th + 0.3 * d0.r; gR = 0.96; gH = th * 0.012 + d1.r * 0.05; gThin = base * 0.35 * step(0.75, pr); }
  else if (kd < 1.5) { base *= 0.93 + 0.12 * d1.r; base = mix(base, base * vec3(0.86, 0.74, 0.52), smoothstep(0.5, 0.85, d0.r) * 0.6); gR = 0.93; gH = d1.r * 0.02 + d2.r * 0.006; }
  else if (kd < 2.5) { float hole = smoothstep(0.34, 0.1, texture2D(uDetail, q / 6.0 + 0.1).a), sm = smoothstep(0.3, 0.12, d2.a); base *= (0.72 + 0.5 * d1.r) * (1.0 - 0.6 * hole) * (1.0 - 0.3 * sm); gR = 0.97; gH = -hole * 0.3 - sm * 0.04 + d1.r * 0.12; gThin = base * 0.16; }
  else if (kd < 3.5) { base *= 0.8 + 0.35 * d0.r; gR = 0.12 + 0.12 * d1.r + 0.5 * step(0.5, pr); gThin = base * (pr < 0.5 ? 0.9 : 0.4); gH = d0.r * 0.15; if (pr < 0.25 && base.r > base.b * 4.0) { float nv = clamp(dot(normalize(vViewPosition), normalize(fc)), 0.0, 1.0); base = mix(vec3(0.5, 0.2, 0.012), vec3(0.2, 0.05, 0.003), nv) * (0.75 + 0.5 * d0.r); gThin = base * 0.55; gR = 0.05; gH = d0.r * 0.05; } }
  else { base *= 0.7 + 0.6 * d0.r; gR = 0.5; gThin = base * 0.5; gH = d1.r * 0.1; }
  diffuseColor.rgb = base; }`;
const PRINT = /* glsl */ `{
  gP = (uVR * vec4(-vViewPosition, 1.0)).xyz; vec4 ink = texture2D(uInk, vT.xy); if (ink.a < 0.4) discard; vec2 q = vT.xy * 40.0; vec3 d0 = texture2D(uDetail, q / 7.0).rgb, d1 = texture2D(uDetail, q).rgb; float near = 1.0;
  diffuseColor.rgb *= ink.rgb * (0.9 + 0.2 * d1.r); gR = 0.9 - 0.5 * vK.x; gH = d1.r * 0.012 + d0.r * 0.02; }`;
const BUMP = /* glsl */ `metalnessFactor = gM; { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(gH), dFdy(gH)) * uSize * smoothstep(90.0, 8.0, length(vViewPosition) * uNear); vec3 b = abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2); if (dot(b, b) > 1e-24) normal = normalize(b); } gN = normal; gL = normalize((vec4(uBulb - gP, 0.0) * uVR).xyz);`;
/** Light through thin things, and in smooth ones a picture of the window. */
const SHINE = /* glsl */ `totalEmissiveRadiance += gGlow; {
  vec3 V = normalize(vViewPosition), R = turnV(reflect(-V, normal)), n = turnV(normal); float nv = clamp(dot(V, normal), 0.0, 1.0), sm = smoothstep(0.55, 0.1, gR);
  if (sm > 0.01 && R.z < -0.02) { float t = (${WINDOW.z.toFixed(1)} - gP.z) / R.z; vec2 h = gP.xy + R.xy * t; vec2 e = smoothstep(vec2(-2.0 - gR * 60.0), vec2(2.0 + gR * 60.0), vec2(${((WINDOW.x1 - WINDOW.x0) / 2).toFixed(1)}, ${((WINDOW.y1 - WINDOW.y0) / 2).toFixed(1)}) - abs(h - vec2(${((WINDOW.x0 + WINDOW.x1) / 2).toFixed(1)}, ${((WINDOW.y0 + WINDOW.y1) / 2).toFixed(1)}))); float bar = smoothstep(0.5, 2.0 + gR * 20.0, abs(h.x - 10.0)); vec3 f0 = mix(vec3(0.045), diffuseColor.rgb, gM); totalEmissiveRadiance += uWin * 0.34 * e.x * e.y * bar * sm * (f0 + (1.0 - f0) * pow(1.0 - nv, 5.0)); }
  vec3 l = normalize(uBulb - gP); totalEmissiveRadiance += gThin * lampK(gP, -n) * (0.06 + 0.2 * max(dot(-n, l), 0.0)); }`;

export type Sort = 'hard' | 'soft' | 'print';
/** Everything one kitchen's surfaces share. `size` is metres to one of its centimetres: 0.7 indoors, far more from the ship. */
export class Look {
  readonly u: LampUniforms; readonly mats: Record<Sort, THREE.MeshStandardMaterial>; private own: THREE.Material[] = []; private near: THREE.IUniform<number>; private size: THREE.IUniform<number>; readonly star = { value: new THREE.Vector3(0, 1, 0) };
  constructor(world: World, readonly lit: LitUniforms, readonly out: boolean, size: number, ink: THREE.Texture | null) {
    this.u = lampUniforms(world); this.near = { value: 1 / size }; this.size = { value: size };
    this.mats = { hard: this.make('hard', HARD), soft: this.make('soft', SOFT, { side: THREE.DoubleSide }), print: this.make('print', PRINT, { side: THREE.DoubleSide }, { uInk: { value: ink } }, 'uniform sampler2D uInk;') };
  }
  /** Any other surface that wants this lamp on it. `color` must set `gP`. */
  make(key: string, color: string, o: THREE.MeshStandardMaterialParameters = {}, uniforms: Record<string, THREE.IUniform> = {}, pars = '', begin = '', vert = ''): THREE.MeshStandardMaterial {
    const m = patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o }), this.lit, {
      key: `kitchen-${key}-${this.out ? 'out' : 'in'}`, uniforms: { ...this.u, uNear: this.near, uSize: this.size, uStarK: this.star, ...uniforms },
      vertPars: `attribute vec3 aT; attribute vec2 aK; varying vec3 vT; varying vec2 vK; uniform float uTime;\n${vert}`,
      vertBegin: `vT = aT; vK = aK; ${begin || (key === 'soft' ? 'if (aK.x < 0.5 && aK.y > 0.75) { float sw = max(0.0, 200.0 - position.y) / 90.0; transformed.z += (sin(uTime * 0.9 + position.x * 0.11) + 0.6 * sin(uTime * 1.7 + position.x * 0.23 + position.y * 0.05)) * 2.6 * sw + 5.0 * sw * (0.6 + 0.4 * sin(uTime * 0.37)); transformed.x += sin(uTime * 0.6 + position.y * 0.05) * 1.2 * sw; }' : '')}`,
      fragPars: `uniform float uNear, uSize;\n${PARS}\nvec3 gN = vec3(0.0, 1.0, 0.0);\n${this.out ? OUTDOORS : INDOORS}\n${pars}`, color, normal: BUMP, rough: 'roughnessFactor = clamp(gR, 0.06, 1.0);', emissive: SHINE,
    });
    this.own.push(m); return m;
  }
  /** Another sheet of paper, with something else on it. */
  sheet(ink: THREE.Texture) { return this.make('print', PRINT, { side: THREE.DoubleSide }, { uInk: { value: ink } }, 'uniform sampler2D uInk;'); }
  /** Hands each mesh what it needs to know where it is in the kitchen, at the moment it is drawn. `root` is whatever has the kitchen's centimetres for axes. */
  hang(m: THREE.Object3D, root: THREE.Object3D) { const u = this.u.uVR.value; m.onBeforeRender = (_r, _s, cam) => { u.copy(root.matrixWorld).invert().multiply(cam.matrixWorld); }; return m; }
  dispose() { for (const m of this.own) m.dispose(); }
}

/** What the lamp can see, twice over: once for all that stays put, and every frame for what does not. */
export class LampEye {
  private still = new THREE.Scene(); private moving = new THREE.Scene(); private cam = new THREE.Camera(); private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private mat: THREE.ShaderMaterial; private col = new THREE.Color(); private stale = true;
  constructor(private world: World, look: Look) {
    const o = { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true } as const, n = world.quality === 'low' ? 1536 : world.quality === 'medium' ? 2048 : 3072;
    this.a = new THREE.WebGLRenderTarget(n, n, o); this.b = new THREE.WebGLRenderTarget(1024, 1024, o); look.u.uShS.value = this.a.texture; look.u.uShD.value = this.b.texture;
    this.still.matrixWorldAutoUpdate = this.moving.matrixWorldAutoUpdate = true;
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uBulb: look.u.uBulb }, vertexShader: `uniform vec3 uBulb; varying float vD;\n#include <common>\n#include <skinning_pars_vertex>\nvoid main() {\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n vec3 d = (modelMatrix * vec4(transformed, 1.0)).xyz - uBulb; float w = -d.y; vD = w; gl_Position = vec4(d.xz / ${WIDE.toFixed(2)}, (w * 402.0 - 1600.0) / 398.0, w);\n#ifdef USE_REVERSED_DEPTH_BUFFER\n gl_Position.z = 0.5 * (w - gl_Position.z);\n#endif\n}`, fragmentShader: `varying float vD; void main() { gl_FragColor = vec4(vD / ${DEEP.toFixed(1)}, 0.0, 0.0, 1.0); }` });
  }
  /** Something that stands in the light. Its geometry is shared, in centimetres; the mesh that comes back is moved as the real one is. */
  add(g: THREE.BufferGeometry, moves: boolean, bones?: THREE.Skeleton): THREE.Mesh {
    const m = bones ? new THREE.SkinnedMesh(g, this.mat) : new THREE.Mesh(g, this.mat); if (bones) { const s = m as unknown as THREE.SkinnedMesh; s.bindMode = THREE.DetachedBindMode; s.bind(bones, new THREE.Matrix4()); } m.frustumCulled = false; (moves ? this.moving : this.still).add(m); if (!moves) this.stale = true; return m;
  }
  drop(m: THREE.Object3D) { if (m.parent === this.still) this.stale = true; m.removeFromParent(); }
  /** Something that stays put has moved after all. */
  touch() { this.stale = true; }
  render() {
    const r = this.world.renderer, was = r.getRenderTarget(), alpha = r.getClearAlpha(); r.getClearColor(this.col); r.setClearColor(0xffffff, 1);
    if (this.stale) { this.stale = false; r.setRenderTarget(this.a); r.clear(); r.render(this.still, this.cam); }
    r.setRenderTarget(this.b); r.clear(); r.render(this.moving, this.cam);
    r.setRenderTarget(was); r.setClearColor(this.col, alpha);
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.mat.dispose(); }
}
