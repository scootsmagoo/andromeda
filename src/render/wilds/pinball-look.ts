import * as THREE from 'three';
import { DECK, HOLE, SCOOP } from '../../game/wilds/pinball/plan';
import { DH, DW } from '../../game/wilds/pinball/dots';
import { HUE, LAMPS } from '../../game/wilds/pinball/lamps';
import type { Ball } from '../../game/wilds/pinball/sim';
import { FIELD } from './pinball-art';

/** The panel at the back: its face is at `z`, from x0 to x1; the picture from y0 to y1, and the display under it. */
export const PANEL = { z: -6470, x0: -3000, x1: 3550, y0: 2700, y1: 6368, d0: 840, d1: 2478 };
/** What the light on the table is worked out on: this many squares, over this much of it. */
const GW = 32, GH = 52, GX = -4000, GZ = -6500, GS = 250;
export const BALLS = 6;

/** Everything the table's own shaders share. Colours are light before the eye: 1 is about a white wall in the shade. */
export const PIN_GLSL = /* glsl */ `
uniform sampler2D uArt, uBack, uDots, uGlow; uniform vec3 uSunL, uSunE, uDotC, uWash; uniform float uTime, uPower, uOwner; uniform vec4 uBall[${BALLS}]; uniform vec3 uBallC[${BALLS}];
vec3 glowAt(vec2 p) { vec3 c = texture2D(uGlow, (p - vec2(${GX.toFixed(1)}, ${GZ.toFixed(1)})) / vec2(${(GW * GS).toFixed(1)}, ${(GH * GS).toFixed(1)})).rgb; return c * c * 4.0; }
vec3 dots(vec2 q, float px) {
  vec2 p = q * vec2(${DW}.0, ${DH}.0), c = floor(p) + 0.5; float v = texture2D(uDots, c / vec2(${DW}.0, ${DH}.0)).r, r = length(p - c), e = clamp(px, 0.02, 0.6);
  float d = 1.0 - smoothstep(0.42 - e, 0.42 + e, r); return uDotC * (0.012 + v * v * 2.9) * mix(d, 0.55, smoothstep(0.3, 0.9, px)) + uDotC * v * 0.08;
}
/** The picture and the display, as seen at a point of the panel. */
vec3 panel(vec2 p, float px) {
  vec2 a = vec2((p.x - ${PANEL.x0.toFixed(1)}) / ${(PANEL.x1 - PANEL.x0).toFixed(1)}, 0.0);
  if (a.x < 0.0 || a.x > 1.0) return vec3(0.0);
  if (p.y > ${PANEL.y0.toFixed(1)} && p.y < ${PANEL.y1.toFixed(1)}) {
    a.y = (p.y - ${PANEL.y0.toFixed(1)}) / ${(PANEL.y1 - PANEL.y0).toFixed(1)}; vec3 c = texture2D(uBack, a).rgb;
    // Bulbs behind it, each in its own box, that come and go.
    vec2 b = floor(a * vec2(6.0, 3.0)); float f = 0.78 + 0.22 * sin(uTime * 2.3 + b.x * 2.1 + b.y * 4.7), hot = exp(-dot(fract(a * vec2(6.0, 3.0)) - 0.5, fract(a * vec2(6.0, 3.0)) - 0.5) * 5.0);
    return c * c * (0.75 + 0.9 * hot) * f * uPower * 2.1;
  }
  if (p.y > ${PANEL.d0.toFixed(1)} && p.y < ${PANEL.d1.toFixed(1)}) return dots(vec2(a.x, (${PANEL.d1.toFixed(1)} - p.y) / ${(PANEL.d1 - PANEL.d0).toFixed(1)}), px * ${(DW / (PANEL.x1 - PANEL.x0)).toFixed(6)});
  return vec3(0.0);
}
/** What there is to see from a point of the table, looking some way: enough of it to shine in a silver ball. */
vec3 around(vec3 p, vec3 r) {
  vec3 c = vec3(0.004, 0.006, 0.014) + uSunE * pow(max(dot(r, uSunL), 0.0), 900.0) * 3.0;
  if (r.z < -0.001) { float t = (${PANEL.z.toFixed(1)} - p.z) / r.z; vec3 q = p + r * t; if (t > 0.0) c += panel(q.xy, 30.0); }
  if (r.y < -0.002) { float t = p.y / -r.y; vec2 q = p.xz + r.xz * t, a = (q - vec2(${FIELD.x.toFixed(1)}, ${FIELD.z.toFixed(1)})) / vec2(${FIELD.w.toFixed(1)}, ${FIELD.h.toFixed(1)}); if (a.x > 0.0 && a.x < 1.0 && a.y > 0.0 && a.y < 1.0) { vec3 k = textureLod(uArt, vec2(a.x, 1.0 - a.y), 2.0).rgb; c = k * k * (glowAt(q) * 1.1 + 0.05) + glowAt(q) * 0.05; } }
  else { // Side walls, by what they catch.
    float t = (r.x > 0.0 ? 3350.0 - p.x : p.x + 2800.0) / max(abs(r.x), 0.05); vec3 q = p + r * t; if (q.y < 420.0 && abs(q.z) < 6200.0) c += glowAt(q.xz) * 0.35 + vec3(1.0, 0.6, 0.25) * 0.5 * smoothstep(50.0, 0.0, abs(q.y - 330.0)); }
  return c;
}`;
const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform mat4 uTable; attribute vec4 aCol, aL; varying vec3 vP, vN, vE; varying vec2 vM; varying vec4 vCol; varying vec3 vLit; uniform vec3 uEye;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = (uTable * w).xyz; vN = mat3(uTable) * (mat3(modelMatrix) * normal); vE = vP - uEye; vM = uv; vCol = vec4(aCol.rgb * aCol.rgb, floor(aCol.a * 255.0 + 0.5)); vLit = aL.rgb * aL.rgb * 40.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`;
/** What pieces are made of. The numbers go where a `Kit` keeps its kinds. */
export const M = { paint: 0, chrome: 1, rubber: 2, lamp: 3, tube: 4, tower: 5, cap: 6, chase: 7, skirt: 8, side: 9 } as const;
const SOLID = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP, vN, vE, vLit; varying vec2 vM; varying vec4 vCol;
${PIN_GLSL}
float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  #include <logdepthbuf_fragment>
  float k = floor(vCol.a + 0.5); vec3 n = normalize(vN), v = normalize(vE), base = vCol.rgb; if (dot(n, v) > 0.0) n = -n;
  vec3 g = glowAt(vP.xz) * exp(-max(vP.y, 0.0) / 1500.0), r = reflect(v, n), c; float up = n.y, f = 0.04 + 0.5 * pow(1.0 - max(-dot(n, v), 0.0), 5.0), px = length(fwidth(vM));
  float lit = max(dot(n, uSunL), 0.0) * 0.3183 * (vP.y < 250.0 ? 0.35 : 1.0); vec3 E = uSunE * lit * 0.6 + vec3(0.035, 0.04, 0.06) + g * (0.62 - 0.22 * up);
  if (k == 1.0) c = around(vP, r) * (0.55 + 0.45 * base) + base * E * 0.3;
  else if (k == 2.0) c = base * E * 0.8 + g * 0.02;
  else if (k == 3.0) c = vLit;
  else if (k == 4.0) c = vLit * uWash * uPower * (0.75 + 0.25 * sin(uTime * 3.0 + vP.z * 0.0012)) + g * 0.35 * base;
  else if (k == 5.0) { // A works, with somebody's light on in it.
    vec2 s = vec2(38.0, 52.0), q = vM / s, id = floor(q), w = abs(fract(q) - 0.5); float far = smoothstep(0.35, 1.2, px / 30.0), on = step(0.62, hh(id + floor(vP.xz / 400.0))), pane = step(w.x, 0.3) * step(w.y, 0.26);
    c = base * E * (0.8 + 0.2 * hh(floor(vM / vec2(110.0, 160.0)))) + mix(vec3(1.0, 0.7, 0.36), vec3(0.6, 0.85, 1.0), step(0.8, hh(id.yx + 7.0))) * mix(on * pane, 0.06, far) * 0.9 * step(abs(n.y), 0.5);
  }
  else if (k == 6.0) c = base * (E + g * 1.5) + base * base * 0.05 + around(vP, r) * f * 0.7;
  else if (k == 7.0) c = vLit * (0.12 + step(fract(vM.x * 0.25 - uTime * 1.7), 0.3)) * uPower;
  else if (k == 8.0) { float a = fract(vM.x / 105.0), s = step(abs(a - 0.5), 0.24) * step(abs(fract(vM.y / 150.0) - 0.5), 0.3); c = base * E * (0.55 + 0.45 * smoothstep(0.5, 0.42, abs(a - 0.5))) + (g * 0.55 + vec3(0.05, 0.035, 0.02)) * s; }
  else if (k == 9.0) { // The outside of the cabinet: lacquer, a painted comet with its tail going all the way down the side, and rows of rooms.
    bool flat_ = abs(n.x) > 0.5; float s = flat_ ? vP.z : (vP.x - 275.0) * (n.z < 0.0 ? -1.0 : 1.0), t = vP.y + 1000.0, big = vP.z < -6450.0 ? 1.0 : 0.0; vec2 o = big > 0.5 ? vec2(s + (flat_ ? 7100.0 : 0.0), vP.y - 3400.0) : vec2(s - (flat_ ? 2600.0 : 0.0), t); float a = atan(o.y, o.x), l = length(o), w = fwidth(a * 6.3662) + 0.02;
    c = mix(vec3(0.30, 0.012, 0.022), vec3(0.13, 0.006, 0.03), smoothstep(-w, w, abs(fract(a * 3.1831) - 0.5) - 0.25)); float e = fwidth(l) + 2.0;
    float tail = o.y + o.x * 0.05 + sin(o.x * 0.0011) * 170.0; if (o.x < 0.0 || big > 0.5) { float h = 330.0 * (big > 0.5 ? 0.0 : 1.0) * smoothstep(-9000.0, 0.0, o.x); for (int i = 0; i < 3; i++) { float d = abs(tail) - h * (1.0 - float(i) * 0.3); c = mix(i == 0 ? vec3(0.62, 0.28, 0.02) : i == 1 ? vec3(0.02, 0.22, 0.32) : vec3(0.02, 0.03, 0.12), c, smoothstep(-e, e, d)); } }
    float R0 = big > 0.5 ? 620.0 : 430.0; vec3 disc = l < R0 * 0.8 ? mix(vec3(0.75, 0.72, 0.66), vec3(0.16, 0.2, 0.34), smoothstep(-R0 * 0.5, R0 * 0.7, o.x * 0.6 - o.y)) : vec3(0.62, 0.28, 0.02); if (flat_ || big > 0.5) c = mix(disc, c, smoothstep(R0 - e, R0 + e, l));
    c *= E * 0.85 + vec3(1.0, 0.62, 0.3) * 0.75 * exp(-abs(vP.y - 330.0) / 620.0) + vec3(0.16, 0.13, 0.15);
    vec2 q = vec2(s, vP.y) / vec2(46.0, 62.0), id = floor(q), m = abs(fract(q) - 0.5); float px2 = length(fwidth(q)), row = step(0.7, fract(id.y / 7.0 + 0.01)), on = step(0.55, hh(id)) * step(0.3, hh(floor(id / vec2(9.0, 7.0)) + 3.0)); c += mix(vec3(1.0, 0.66, 0.3), vec3(0.6, 0.85, 1.0), step(0.85, hh(id.yx))) * row * mix(on * step(m.x, 0.28) * step(m.y, 0.3), 0.07, smoothstep(0.4, 1.3, px2)) * 1.1; }
  else c = base * E + around(vP, r) * f * 0.6;
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
}`;
const FLOOR = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP, vN, vE, vLit; varying vec2 vM; varying vec4 vCol;
${PIN_GLSL}
void main() {
  if (distance(vP.xz, vec2(${SCOOP[0]}.0, ${SCOOP[1]}.0)) < ${HOLE}.0) discard;
  #include <logdepthbuf_fragment>
  vec2 a = (vP.xz - vec2(${FIELD.x.toFixed(1)}, ${FIELD.z.toFixed(1)})) / vec2(${FIELD.w.toFixed(1)}, ${FIELD.h.toFixed(1)}); vec3 base = texture2D(uArt, vec2(a.x, 1.0 - a.y)).rgb; base *= base; vec3 v = normalize(vE), g = glowAt(vP.xz);
  float dist = length(vE), fine = smoothstep(5000.0, 900.0, dist), shade = 1.0;
  // Close to, it is a city square: slabs, joints, studs, and a lamp at every crossing.
  vec2 q = vP.xz / 80.0, w = abs(fract(q) - 0.5), e = fwidth(q); float joint = smoothstep(0.5 - 0.02 - e.x, 0.5 - 0.005, w.x) + smoothstep(0.5 - 0.02 - e.y, 0.5 - 0.005, w.y); base *= 1.0 - 0.45 * min(joint, 1.0) * fine;
  vec2 s = fract(vP.xz / 400.0) - 0.5; float stud = exp(-dot(s, s) * 5200.0) * fine; vec3 c = vec3(0.0);
  for (int i = 0; i < ${BALLS}; i++) { vec4 b = uBall[i]; if (b.w < 0.5) continue; vec2 d = vP.xz - b.xz; float l = length(d), h = max(b.y, 0.0); shade *= 1.0 - 0.82 * exp(-l * l / (26000.0 + h * h * 0.4)) * exp(-h / 900.0);
    // The ball stands on its own reflection.
    vec3 r = reflect(v, vec3(0.0, 1.0, 0.0)), o = vP - vec3(b.x, h + 200.0, b.z); float m = dot(o, r), k = m * m - dot(o, o) + 40000.0; if (k > 0.0 && m < 0.0) { vec3 n = normalize(o + r * (-m - sqrt(k))); c += (uBallC[i] * (0.25 + 0.5 * max(n.y, 0.0)) * (glowAt(b.xz) + 0.1)) * 0.3; }
    c += uBallC[i] * (0.10 * exp(-l * l / 260000.0) + 0.3 * smoothstep(60.0, 0.0, abs(l - 285.0)) * exp(-h / 300.0)) * (0.4 + 0.6 * base); }
  vec3 r = reflect(v, vec3(0.0, 1.0, 0.0)); float f = 0.05 + 0.75 * pow(1.0 - max(-v.y, 0.0), 5.0), sun = max(uSunL.y, 0.0) * 0.3183 * smoothstep(-2800.0, -2300.0, vP.x) * 0.45;
  c += base * (g * 1.7 + uSunE * sun + vec3(0.11, 0.115, 0.15)) * shade + vec3(1.0, 0.75, 0.4) * stud * 1.6 * shade;
  if (r.z < -0.001) { float t = (${PANEL.z.toFixed(1)} - vP.z) / r.z; vec3 h = vP + r * t; c += panel(h.xy, 40.0) * f; }
  c += uSunE * pow(max(dot(r, uSunL), 0.0), 500.0) * 0.4;
  if (uOwner > 0.0) { // Somebody is leaning over the glass. Two eyes, a long way up, in the shine.
    vec3 h = vP + r * ((9000.0 - vP.y) / max(r.y, 0.05)); for (int i = 0; i < 2; i++) { vec2 d = (h.xz - vec2(275.0 + (float(i) * 2.0 - 1.0) * 1500.0, 1200.0)) / vec2(980.0, 640.0); float l = length(d); c += vec3(0.5, 0.75, 1.0) * uOwner * (0.10 * smoothstep(1.0, 0.8, l) * smoothstep(0.32, 0.42, l) + 0.05 * exp(-l * l)); } }
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
}`;
/** Coloured acrylic: ramps, the gallery, plastics. The second texture coordinate runs from edge to edge, 0 to 1. */
const CLEAR = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP, vN, vE, vLit; varying vec2 vM; varying vec4 vCol; uniform vec3 uGate;
${PIN_GLSL}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vE); float f = pow(1.0 - abs(dot(n, v)), 3.0), e = min(vM.y, 1.0 - vM.y), px = fwidth(vM.y), rim = smoothstep(0.035 + px, 0.012, e), kind = vCol.a; vec3 g = glowAt(vP.xz), t = vCol.rgb;
  float on = kind == 1.0 ? uGate.x : kind == 2.0 ? uGate.y : uGate.z, run = kind < 2.5 ? pow(0.5 + 0.5 * sin(vM.x * 0.0052 - uTime * 7.0), 6.0) : 0.0;
  vec3 c = t * (g * 0.35 + 0.03) + around(vP, reflect(v, dot(n, v) > 0.0 ? -n : n)) * (0.03 + 0.35 * f) + t * rim * (0.55 + 1.6 * on) * uPower + t * run * on * 0.55; float a = 0.16 + 0.3 * f + 0.6 * rim + 0.2 * on * run;
  if (kind > 2.5) { vec2 q = abs(fract(vP.xz / 250.0) - 0.5); a = mix(0.06 + 0.1 * on + 0.2 * f, a, rim); c += t * smoothstep(0.485, 0.5, max(q.x, q.y)) * 0.12 * (0.3 + on); }
  gl_FragColor = vec4(max(c, vec3(0.0)) , clamp(a, 0.0, 1.0));
}`;

export type PinUniforms = ReturnType<typeof pinUniforms>;
const px1 = (r: number, g: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export function pinUniforms() {
  const dots = new THREE.DataTexture(new Uint8Array(DW * DH), DW, DH, THREE.RedFormat); dots.minFilter = dots.magFilter = THREE.NearestFilter; dots.needsUpdate = true;
  const glow = new THREE.DataTexture(new Uint8Array(GW * GH * 4), GW, GH); glow.minFilter = glow.magFilter = THREE.LinearFilter; glow.needsUpdate = true;
  return { uArt: { value: px1(20, 24, 60) as THREE.Texture }, uBack: { value: px1(20, 10, 40) as THREE.Texture }, uDots: { value: dots }, uGlow: { value: glow }, uSunL: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: new THREE.Vector3() }, uDotC: { value: new THREE.Vector3(1, 0.36, 0.05) }, uWash: { value: new THREE.Vector3(1, 0.8, 0.5) },
    uTime: { value: 0 }, uPower: { value: 1 }, uOwner: { value: 0 }, uBall: { value: Array.from({ length: BALLS }, () => new THREE.Vector4()) }, uBallC: { value: Array.from({ length: BALLS }, () => new THREE.Vector3(1, 1, 1)) }, uTable: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uGate: { value: new THREE.Vector3() } };
}
export const solidMat = (u: PinUniforms) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: SOLID, side: THREE.DoubleSide });
export const floorMat = (u: PinUniforms) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FLOOR, side: THREE.DoubleSide });
export const clearMat = (u: PinUniforms) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: CLEAR, side: THREE.DoubleSide, transparent: true, depthWrite: false });
/** The picture and the display, standing up. */
export const panelMat = (u: PinUniforms) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP, vN, vE, vLit; varying vec2 vM; varying vec4 vCol;
${PIN_GLSL}
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(panel(vP.xy, length(fwidth(vP.xy))) + 0.004, 1.0);
}` });
/** The bottomless part of the bottomless scoop. */
export const holeMat = (u: PinUniforms) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, side: THREE.BackSide, fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP, vN, vE, vLit; varying vec2 vM; varying vec4 vCol;
${PIN_GLSL}
void main() {
  #include <logdepthbuf_fragment>
  float d = -vP.y, a = atan(vP.z - (${SCOOP[1]}.0), vP.x - ${SCOOP[0]}.0), i = floor(d / 300.0), f = fract(d / 300.0), w = fwidth(d / 300.0) + 0.02; vec3 h = 0.5 + 0.5 * cos(i * 0.55 + vec3(0.0, 2.1, 4.2) - uTime * 1.5);
  float ring = smoothstep(0.09 + w, 0.05, abs(f - 0.5)) / (1.0 + w * 6.0), lamp = step(abs(fract(a * 3.8197) - 0.5), 0.18);
  vec3 c = h * h * ring * (0.35 + 0.65 * lamp) * (1.0 + 1.5 * step(fract(i * 0.125 - uTime * 0.9), 0.25)) * 3.0 + vec3(0.012, 0.01, 0.025) + vec3(0.5, 0.6, 1.0) * 0.3 * smoothstep(600.0, 0.0, d);
  gl_FragColor = vec4(c * exp(-d / 13000.0), 1.0);
}` });

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); return g; };
/** The lamps let into the playfield: a lens of coloured plastic each, lit or not. */
export class Inserts {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private c: THREE.InstancedBufferAttribute; private list = LAMPS.map((l, i) => ({ l, i })).filter((o) => o.l.shape >= 0);
  constructor(u: PinUniforms) {
    const g = quad(), n = this.list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4); this.list.forEach(({ l }, i) => { A.set([l.x, l.z, l.l * 1.5, l.w * 1.5], i * 4); B.set([Math.cos(l.turn), Math.sin(l.turn), l.shape, l.y], i * 4); });
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aC', (this.c = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage))); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec4 aA, aB, aC; varying vec2 vQ, vH; varying vec4 vC; varying float vS; varying vec3 vE; uniform vec3 uEye;\nvoid main() { vQ = position.xz * 1.5; vC = aC; vS = aB.z; vH = aA.zw / 1.5; vec2 q = position.xz * aA.zw; vec3 p = vec3(aA.x + aB.x * q.x - aB.y * q.y, aB.w + 5.0, aA.y + aB.y * q.x + aB.x * q.y); vE = p - uEye; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec2 vQ, vH; varying vec4 vC; varying float vS; varying vec3 vE; uniform float uTime;
        void main() {
          #include <logdepthbuf_fragment>
          vec2 q = vQ; float d; // Less than nothing inside, 0 on the edge, in shares of its own size.
          if (vS < 0.5) d = length(q) - 1.0;
          else if (vS < 1.5) d = max(max(abs(q.y) + q.x * 0.95 - 0.95, -q.x - 1.0), max(-(q.x + 0.05), 0.0) > 0.0 ? abs(q.y) - 0.46 : -1.0);
          else if (vS < 2.5) { vec2 w = abs(q) - 0.82; d = length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - 0.18; }
          else if (vS < 3.5) { float a = atan(q.y, q.x), s = 1.2566; a = mod(a + s * 0.5, s) - s * 0.5; vec2 p = length(q) * vec2(cos(a), abs(sin(a))); d = dot(p - vec2(1.0, 0.0), normalize(vec2(0.62, 0.78))) * 1.0; }
          else d = abs(length(q) - 0.85) - 0.15;
          float e = fwidth(d) + 0.01, in_ = smoothstep(e, -e, d), rim = smoothstep(0.12 + e, 0.04, abs(d + 0.03)) * in_;
          vec2 h = fract(q * 3.5) - 0.5; float facet = 0.8 + 0.4 * smoothstep(0.45, 0.1, length(h)), core = exp(-dot(q, q) * 1.6), v = vC.a;
          vec3 c = vC.rgb * (0.05 + v * (1.1 + 1.7 * core) * facet) + vec3(1.0, 0.95, 0.85) * core * v * v * 0.7; c = mix(c, vec3(0.75, 0.7, 0.6) * (0.10 + 0.4 * v), rim * 0.8);
          float halo = exp(-max(d, 0.0) * 5.0) * v * smoothstep(0.5, 0.3, d); float a = max(in_, halo * 0.5); if (a < 0.004) discard; gl_FragColor = vec4(mix(vC.rgb * v * 1.1, c, in_), a);
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  update(on: Float32Array) { const c = this.c.array as Float32Array; this.list.forEach(({ i }, k) => { const o = i * 4, q = k * 4; c[q] = on[o + 1]!; c[q + 1] = on[o + 2]!; c[q + 2] = on[o + 3]!; c[q + 3] = Math.min(on[o]!, 2.5); }); this.c.needsUpdate = true; }
}

/** Adds up what every lamp throws on every part of the table. A few thousand sums, and the whole machine answers to its lights. */
export class Glow {
  private sum = new Float32Array(GW * GH * 3); private spots = LAMPS.map((l) => { const at: number[] = [], w: number[] = []; for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) { const d = Math.hypot(GX + (x + 0.5) * GS - l.x, GZ + (z + 0.5) * GS - l.z) / l.reach; if (d < 1) { at.push((z * GW + x) * 3); w.push((1 - d * d) ** 2 * l.k); } } return { at: Uint16Array.from(at), w: Float32Array.from(w) }; });
  constructor(private tex: THREE.DataTexture) {}
  update(on: Float32Array, balls: readonly { x: number; z: number; r: number; g: number; b: number }[]) {
    const s = this.sum, d = this.tex.image.data as Uint8Array; s.fill(0.02);
    for (let i = 0; i < this.spots.length; i++) { const v = on[i * 4]!; if (v < 0.03) continue; const r = on[i * 4 + 1]! * v, g = on[i * 4 + 2]! * v, b = on[i * 4 + 3]! * v, { at, w } = this.spots[i]!; for (let k = 0; k < at.length; k++) { const o = at[k]!, q = w[k]!; s[o] = s[o]! + r * q; s[o + 1] = s[o + 1]! + g * q; s[o + 2] = s[o + 2]! + b * q; } }
    for (const o of balls) for (let z = Math.floor((o.z - GZ) / GS) - 3; z < (o.z - GZ) / GS + 3; z++) for (let x = Math.floor((o.x - GX) / GS) - 3; x < (o.x - GX) / GS + 3; x++) { if (x < 0 || z < 0 || x >= GW || z >= GH) continue; const q = Math.max(0, 1 - ((GX + (x + 0.5) * GS - o.x) ** 2 + (GZ + (z + 0.5) * GS - o.z) ** 2) / 490000) ** 2, i = (z * GW + x) * 3; s[i] = s[i]! + o.r * q; s[i + 1] = s[i + 1]! + o.g * q; s[i + 2] = s[i + 2]! + o.b * q; }
    for (let i = 0, n = GW * GH; i < n; i++) { d[i * 4] = Math.min(255, Math.sqrt(s[i * 3]! / 4) * 255); d[i * 4 + 1] = Math.min(255, Math.sqrt(s[i * 3 + 1]! / 4) * 255); d[i * 4 + 2] = Math.min(255, Math.sqrt(s[i * 3 + 2]! / 4) * 255); }
    this.tex.needsUpdate = true;
  }
}

/** Silver balls, up to six. */
export class Spheres {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private a; private q; private t; n = 0;
  constructor(private u: PinUniforms, fine: number) {
    const s = new THREE.SphereGeometry(1, fine, fine / 2), g = new THREE.InstancedBufferGeometry(); g.setIndex(s.index); g.setAttribute('position', s.getAttribute('position')); const at = () => new THREE.InstancedBufferAttribute(new Float32Array(BALLS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', (this.a = at())); g.setAttribute('aQ', (this.q = at())); g.setAttribute('aT', (this.t = at()));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true,
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec4 aA, aQ, aT; varying vec3 vP, vN, vE, vO; varying vec4 vT; uniform vec3 uEye;\nvoid main() { vN = position; vP = aA.xyz + position * aA.w; vE = vP - uEye; vT = aT; vec4 q = vec4(-aQ.xyz, aQ.w); vO = position + 2.0 * cross(q.xyz, cross(q.xyz, position) + q.w * position); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vP, vN, vE, vO; varying vec4 vT;
        ${PIN_GLSL}
        void main() {
          #include <logdepthbuf_fragment>
          vec3 n = normalize(vN), v = normalize(vE), o = normalize(vO); float mu = max(-dot(n, v), 0.0), f = 0.6 + 0.4 * pow(1.0 - mu, 5.0);
          // Engraved seams and a row of ports, so that one can see it roll.
          float seam = min(abs(o.y), min(abs(o.x), abs(o.z))), w = fwidth(seam) + 0.004, line = smoothstep(0.012 + w, 0.008, seam), a = atan(o.z, o.x), port = smoothstep(0.05, 0.03, length(vec2(abs(o.y) - 0.42, (fract(a * 1.9099) - 0.5) * 0.45)));
          vec3 r = reflect(v, n), c = around(vP + n * 2.0, r) * f * mix(vec3(1.0), vT.rgb, 0.65) * 1.25; c += vT.rgb * (glowAt(vP.xz) * 0.2 + 0.02 + (0.10 + 0.25 * max(n.y, 0.0)) * smoothstep(2500.0, 9000.0, length(vE))); c *= 1.0 - 0.6 * line; c += mix(vT.rgb, vec3(1.0), 0.4) * port * 1.5;
          float sun = max(dot(n, uSunL), 0.0); c += uSunE * sun * 0.035 * vT.rgb; c += vT.rgb * pow(1.0 - mu, 2.5) * 0.9;
          gl_FragColor = vec4(max(c, vec3(0.0)), clamp(vT.a + (1.0 - mu) * 0.5 * step(vT.a, 0.99) * step(0.01, vT.a), 0.0, 1.0));
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; s.dispose();
  }
  /** `skip`: the one the eye is inside of. */
  update(balls: readonly Ball[], css: (who: number) => readonly [number, number, number], R: number, skip: Ball | null) {
    let n = 0; for (let i = 0; i < BALLS; i++) this.u.uBall.value[i]!.w = 0;
    balls.forEach((b, i) => { if (i >= BALLS || (b.held && b.z > 5000)) return; const c = css(b.who); if (!b.held) { this.u.uBall.value[i]!.set(b.x, b.lvl ? 4000 : b.y, b.z, 1); this.u.uBallC.value[i]!.set(c[0], c[1], c[2]); } if (b === skip) return; this.put(n++, b.x, b.y + (b.held ? -900 : R), b.z, R, c, b.q); }); this.n = n; this.flush();
  }
  put(i: number, x: number, y: number, z: number, r: number, c: readonly [number, number, number], q: readonly number[] = [0, 0, 0, 1], solid = 1) { this.a.setXYZW(i, x, y, z, r); this.q.setXYZW(i, q[0]!, q[1]!, q[2]!, q[3]!); this.t.setXYZW(i, c[0], c[1], c[2], solid); }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.a.needsUpdate = this.q.needsUpdate = this.t.needsUpdate = true; }
}
export const hueOf = (h: keyof typeof HUE) => HUE[h];
export { DECK };
