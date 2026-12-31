import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, type Rgb } from '../../core/math';
import { BAY, HEART, RIB0, RIBS, midX, midY, wall, type Tick } from '../../game/strange/animal/plan';
import { patchLit, type LitUniforms } from '../lit';

/**
 * How the inside of the Long Animal is drawn. Light comes from a nerve that runs down the middle, so it falls on the ground from
 * overhead wherever overhead is; the part of it near the player is lent to the sun, so that there are shadows. All of it breathes.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COLS = 128, S0 = -80, S1 = 1400;
/** What the air is like along it: light, haze (and how thick), and how much things glow of their own accord. */
export interface Mood { at: number; light: Rgb; haze: Rgb; thick: number; lume: number }
export const MOODS: readonly Mood[] = [
  { at: -80, light: [2.6, 3.4, 4.2], haze: [0.1, 0.19, 0.26], thick: 0.006, lume: 0.3 }, { at: 30, light: [2.7, 3.1, 3.4], haze: [0.1, 0.15, 0.19], thick: 0.007, lume: 0.4 }, { at: 125, light: [4.2, 2.9, 1.7], haze: [0.2, 0.1, 0.06], thick: 0.007, lume: 0.6 },
  { at: 190, light: [6, 4.7, 3.2], haze: [0.17, 0.095, 0.085], thick: 0.0062, lume: 0.6 }, { at: 315, light: [5.6, 4.3, 3.1], haze: [0.15, 0.085, 0.095], thick: 0.0065, lume: 0.6 }, { at: 372, light: [1.6, 1.9, 3.1], haze: [0.045, 0.07, 0.15], thick: 0.007, lume: 0.8 },
  { at: 630, light: [1.7, 2.1, 3.4], haze: [0.05, 0.085, 0.17], thick: 0.007, lume: 0.8 }, { at: 700, light: [5.4, 4.2, 3.7], haze: [0.27, 0.15, 0.19], thick: 0.0088, lume: 1 }, { at: 860, light: [5.2, 3.9, 3.5], haze: [0.27, 0.13, 0.17], thick: 0.0088, lume: 1 },
  { at: 930, light: [5, 2.5, 1.35], haze: [0.085, 0.014, 0.016], thick: 0.0075, lume: 1 }, { at: 1090, light: [4.8, 2.3, 1.3], haze: [0.08, 0.013, 0.022], thick: 0.0075, lume: 1 }, { at: 1135, light: [1.1, 0.95, 2.1], haze: [0.022, 0.016, 0.06], thick: 0.01, lume: 1 },
  { at: 1240, light: [1, 0.9, 2], haze: [0.02, 0.018, 0.06], thick: 0.01, lume: 1 }, { at: 1290, light: [1.1, 1.4, 1.7], haze: [0.012, 0.025, 0.036], thick: 0.006, lume: 0.5 }, { at: 1400, light: [1, 1.4, 1.9], haze: [0.01, 0.024, 0.036], thick: 0.005, lume: 0.4 },
];
/** Shared by every material in there: where in a breath and a beat it is, and the air. */
export class Air {
  readonly data = new Float32Array(COLS * 2 * 4); readonly tex = new THREE.DataTexture(this.data, COLS, 2, THREE.RGBAFormat, THREE.FloatType);
  readonly u = { uAir: { value: this.tex as THREE.Texture }, uGut: { value: new THREE.Vector4(0, 0, 1, 0) }, uHead: { value: V(0, 1, 0) }, uWind: { value: 0 }, uGlass: { value: 0 }, uDetail: { value: null as THREE.Texture | null } };
  /** What to add to a place as drawn to have it in the realm's own axes. */ readonly root = { value: V() };
  constructor(detail: THREE.Texture) { this.u.uDetail.value = detail; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; }
  /** Light and haze at a place, as last painted. */
  at(s: number, light: THREE.Color, haze: THREE.Color) { const k = clamp((s - S0) / (S1 - S0), 0, 1) * (COLS - 1), i = Math.min(COLS - 2, Math.floor(k)), f = k - i, D = this.data, g = (r: number, c: number) => lerp(D[(r * COLS + i) * 4 + c]!, D[(r * COLS + i + 1) * 4 + c]!, f); light.setRGB(g(0, 0), g(0, 1), g(0, 2)); haze.setRGB(g(1, 0), g(1, 1), g(1, 2)); }
  /** Paints the air for this frame. `change` may do as it likes with one column: light, haze, thickness, glow. */
  paint(t: Tick, time: number, change: (s: number, c: { l: THREE.Color; h: THREE.Color; thick: number; lume: number }) => void) {
    const D = this.data, c = { l: new THREE.Color(), h: new THREE.Color(), thick: 0, lume: 0 }; let j = 1;
    for (let i = 0; i < COLS; i++) { const s = S0 + ((S1 - S0) * i) / (COLS - 1); while (j < MOODS.length - 1 && s > MOODS[j]!.at) j++; const a = MOODS[j - 1]!, b = MOODS[j]!, f = smoothstep(a.at, b.at, s); c.l.setRGB(lerp(a.light[0], b.light[0], f), lerp(a.light[1], b.light[1], f), lerp(a.light[2], b.light[2], f)); c.h.setRGB(lerp(a.haze[0], b.haze[0], f), lerp(a.haze[1], b.haze[1], f), lerp(a.haze[2], b.haze[2], f)); c.thick = lerp(a.thick, b.thick, f); c.lume = lerp(a.lume, b.lume, f); change(s, c); D.set([c.l.r, c.l.g, c.l.b, c.thick], i * 4); D.set([c.h.r, c.h.g, c.h.b, c.lume], (COLS + i) * 4); }
    this.tex.needsUpdate = true; this.u.uGut.value.set(t.breath % 1, t.beat % 1000, t.vital, time % 3600);
  }
  dispose() { this.tex.dispose(); }
}
const f1 = (x: number) => { const s = String(x); return /[.e]/.test(s) ? s : `${s}.0`; };
/** The sums of plan.ts, for the card. */
export const GUT = /* glsl */ `
  uniform vec4 uGut; uniform float uWind;
  vec2 midOf(float s) { return vec2(26.0 * sin(s / 190.0 + 0.4), 18.0 * sin(s / 150.0 + 1.9)); }
  float bellOf(float x, float c, float w) { float k = (x - c) / w; return exp(-k * k); }
  float kickOf(float f) { f = fract(f); float a = (f - 0.09) / 0.05, b = (f - 0.32) / 0.06; return exp(-a * a) + 0.55 * exp(-b * b); }
  float beatOf(float s) { return kickOf(uGut.y - abs(s - ${f1(HEART)}) * 0.0035); }
  float heaveOf(float s) { return uGut.z * ((0.15 + 1.15 * bellOf(s, 785.0, 80.0) - 0.08 * bellOf(s, 1187.0, 60.0)) * sin(uGut.x * 6.28318 - s * 0.022) + (0.05 + 0.62 * bellOf(s, ${f1(HEART)}, 70.0)) * beatOf(s)); }`;
const MOVE = /* glsl */ `{ vec2 gr = midOf(iP.z) - iP.xy; float gl = length(gr); transformed.xy += gr / max(gl, 1.0) * heaveOf(iP.z) * smoothstep(6.0, 26.0, gl); }`;
const GUT_FRAG = /* glsl */ `
  ${GUT} varying vec3 iP; uniform highp sampler2D uAir; uniform vec3 uHead; vec3 gIn = vec3(0.0, 1.0, 0.0), gInV = vec3(0.0, 1.0, 0.0), gL = vec3(0.0), gH = vec3(0.0); float gThick = 0.0, gLume = 0.0, gNear = 0.0, gBeat = 0.0;
  void gutStart() { float k = clamp((iP.z - ${f1(S0)}) / ${f1(S1 - S0)}, 0.0, 1.0) * ${f1(COLS - 1)}, i = min(floor(k), ${f1(COLS - 2)}), f = k - i; int a = int(i); vec4 l = mix(texelFetch(uAir, ivec2(a, 0), 0), texelFetch(uAir, ivec2(a + 1, 0), 0), f), h = mix(texelFetch(uAir, ivec2(a, 1), 0), texelFetch(uAir, ivec2(a + 1, 1), 0), f);
    gL = l.rgb; gThick = l.a; gH = h.rgb; gLume = h.a; vec2 r = midOf(iP.z) - iP.xy; gIn = vec3(r / max(length(r), 0.5), 0.0); gInV = (viewMatrix * vec4(gIn, 0.0)).xyz; gNear = smoothstep(0.35, 0.9, dot(gIn, uHead)); gBeat = beatOf(iP.z); }
  vec3 gutSun(vec3 vp) { return gL * gNear * 0.86; }
  vec3 gutSky(vec3 vp, vec3 n) { float d = dot(n, gInV); return gL * (0.12 + (1.0 - gNear) * 0.86 * max(d, 0.0) + 0.1 * d * d) + gH * (1.6 + 0.8 * d); }`;
/** Makes any lit material one that belongs in there. `still` for what is moved by other hands, `inst` for what comes in numbers. */
export function belong<T extends THREE.MeshStandardMaterial>(m: T, air: Air, o: { still?: boolean; inst?: boolean } = {}): T {
  const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, air.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 iP;\n${GUT}`).replace('#include <project_vertex>', o.still || o.inst ? `iP = ${o.inst ? '(modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz + uRoot' : '(modelMatrix * vec4(transformed, 1.0)).xyz + uRoot'};\n#include <project_vertex>` : `iP = transformed; ${MOVE}\n#include <project_vertex>`);
    if (o.still || o.inst) { s.vertexShader = s.vertexShader.replace('varying vec3 iP;', 'varying vec3 iP; uniform vec3 uRoot;'); s.uniforms.uRoot = air.root; }
    s.fragmentShader = s.fragmentShader.replace('vec3 sunAt(vec3 vp) {', `${GUT_FRAG}\nvec3 sunAt(vec3 vp) { return gutSun(vp); }\nvec3 sunOut(vec3 vp) {`).replace('vec3 skyAt(vec3 vp, vec3 n) {', 'vec3 skyAt(vec3 vp, vec3 n) { return gutSky(vp, n); }\nvec3 skyOut(vec3 vp, vec3 n) {')
      .replace('#include <clipping_planes_fragment>', 'gutStart();\n#include <clipping_planes_fragment>').replace('#include <opaque_fragment>', 'outgoingLight = mix(gH * 0.9, outgoingLight, exp(-length(vViewPosition) * gThick));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `${key()}-gut${o.inst ? 'i' : o.still ? 's' : ''}`; return m;
}

export const O = { wall: 0, bone: 1, nerve: 2, sac: 3, bark: 4, hair: 5, heart: 6, shell: 7 } as const;
const PAL: readonly (readonly [number, Rgb, Rgb])[] = [[-80, [0.2, 0.07, 0.12], [0.6, 0.34, 0.38]], [60, [0.24, 0.06, 0.09], [0.72, 0.36, 0.36]], [165, [0.13, 0.035, 0.055], [0.42, 0.17, 0.18]], [330, [0.12, 0.035, 0.06], [0.38, 0.16, 0.2]], [375, [0.08, 0.055, 0.13], [0.32, 0.26, 0.42]], [640, [0.09, 0.055, 0.14], [0.34, 0.25, 0.42]], [700, [0.24, 0.05, 0.12], [0.66, 0.27, 0.35]], [870, [0.24, 0.045, 0.09], [0.62, 0.24, 0.28]], [935, [0.11, 0.025, 0.045], [0.42, 0.14, 0.15]], [1095, [0.1, 0.025, 0.055], [0.38, 0.13, 0.17]], [1140, [0.045, 0.035, 0.11], [0.2, 0.15, 0.36]], [1245, [0.04, 0.035, 0.1], [0.18, 0.15, 0.34]], [1290, [0.05, 0.075, 0.09], [0.24, 0.3, 0.32]], [1400, [0.05, 0.075, 0.09], [0.24, 0.3, 0.32]]];
export function flesh(s: number, k: number): Rgb { let i = 1; while (i < PAL.length - 1 && s > PAL[i]![0]) i++; const a = PAL[i - 1]!, b = PAL[i]!, f = smoothstep(a[0], b[0], s), g = (n: 0 | 1 | 2): number => lerp(lerp(a[1][n], b[1][n], f), lerp(a[2][n], b[2][n], f), k); return [g(0), g(1), g(2)]; }

/** A builder for soft things. `kind` says what it is made of; `sway` moves in the wind; `glow` shines; `t` is along it and round it. */
export class Organ {
  p: number[] = []; n: number[] = []; c: number[] = []; o: number[] = []; t: number[] = []; i: number[] = []; kind: number = O.wall; col: Rgb = [0.5, 0.3, 0.3]; phase = 0; glow = 0;
  get count() { return this.p.length / 3; }
  as(kind: keyof typeof O, col: Rgb, glow = 0, phase = 0): this { this.kind = O[kind]; this.col = col; this.glow = glow; this.phase = phase; return this; }
  vert(p: V3, n: V3, sway: number, a: number, b: number) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(...this.col); this.o.push(this.kind, sway, this.phase, this.glow); this.t.push(a, b); return this.count - 1; }
  /** A tube along places, `r` at each: closed at the ends if it comes to nothing there. */
  tube(at: readonly V3[], r: (k: number) => number, sides = 8, sway: (k: number) => number = () => 0, len = 1) {
    const n = at.length, o = this.count, t = V(), x = V(1, 0, 0), y = V(), q = V(), m = V(); t.copy(at[1]!).sub(at[0]!).normalize(); if (Math.abs(t.x) > 0.8) x.set(0, 1, 0); let L = 0;
    for (let j = 0; j < n; j++) { t.copy(at[Math.min(n - 1, j + 1)]!).sub(at[Math.max(0, j - 1)]!).normalize(); x.addScaledVector(t, -x.dot(t)).normalize(); y.crossVectors(t, x); if (j) L += at[j]!.distanceTo(at[j - 1]!); const k = j / (n - 1), R = r(k); for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU; m.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); this.vert(q.copy(at[j]!).addScaledVector(m, R), m, sway(k), L * len, i / sides); } }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) { const a = o + j * (sides + 1) + i, b = a + sides + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  /** Something round, pulled about by `f` if there is one: given a unit direction, gives how far out. */
  ball(at: V3, r: number, sway = 0, w = 8, h = 5, f?: (d: V3) => number) {
    const o = this.count, d = V(), q = V(); for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = (i / w) * TAU, b = (j / h) * Math.PI; d.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); this.vert(q.copy(at).addScaledVector(d, r * (f ? f(d) : 1)), d, sway, j / h, i / w); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = o + j * (w + 1) + i, b = a + w + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    if (f) this.smooth(o, w, h);
  }
  /** Normals again from the lie of a grid that has been pulled about. */
  smooth(o: number, w: number, h: number) { const g = (i: number, j: number, v: V3) => v.fromArray(this.p, (o + clamp(j, 0, h) * (w + 1) + ((i % w) + w) % w) * 3), a = V(), b = V(), c = V(), d = V(); for (let j = 1; j < h; j++) for (let i = 0; i <= w; i++) { a.subVectors(g(i + 1, j, a), g(i - 1, j, b)); c.subVectors(g(i, j + 1, c), g(i, j - 1, d)); a.cross(c).normalize(); const k = (o + j * (w + 1) + i) * 3; if (a.x * this.n[k]! + a.y * this.n[k + 1]! + a.z * this.n[k + 2]! < 0) a.negate(); this.n[k] = a.x; this.n[k + 1] = a.y; this.n[k + 2] = a.z; } }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(this.o, 4)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/** The wall itself, between two places along it. */
export function* wallMesh(s0: number, s1: number, step: number, round: number): Generator<void, THREE.BufferGeometry> {
  const W = round, H = Math.ceil((s1 - s0) / step), g = new Organ(), P = new Float32Array((W + 1) * (H + 1) * 3), v = V(), a = V(), b = V(), c = V(), d = V();
  const inside = (i: number, j: number, o: V3) => { const s = s0 + ((s1 - s0) * j) / H, t = (i / W) * TAU, r = wall(s, t); return o.set(midX(s) + Math.cos(t) * r, midY(s) + Math.sin(t) * r, s); };
  for (let j = 0; j <= H; j++) { for (let i = 0; i <= W; i++) { inside(i % W, j, v); v.toArray(P, (j * (W + 1) + i) * 3); } if (j % 6 === 0) yield; }
  const at = (i: number, j: number, o: V3) => (j < 0 || j > H ? inside(((i % W) + W) % W, j, o) : o.fromArray(P, (j * (W + 1) + (((i % W) + W) % W)) * 3));
  g.as('wall', [1, 1, 1]);
  for (let j = 0; j <= H; j++) { const s = s0 + ((s1 - s0) * j) / H; for (let i = 0; i <= W; i++) { at(i, j, v); a.subVectors(at(i + 1, j, a), at(i - 1, j, b)); c.subVectors(at(i, j + 1, c), at(i, j - 1, d)); a.cross(c).normalize().negate(); const t = i / W, k = 0.5 + 0.24 * Math.sin(t * TAU * 3 + s * 0.05) * Math.sin(s * 0.037 + 1) + 0.2 * Math.sin(t * TAU * 11 + s * 0.21) * Math.sin(s * 0.13); g.col = flesh(s, clamp(k, 0, 1)); g.vert(v, a, 0, s, t); } if (j % 20 === 0) yield; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * (W + 1) + i, k = o + W + 1; g.i.push(o, k, o + 1, o + 1, k, k + 1); }
  return g.build();
}

export function organMat(lit: LitUniforms, air: Air, time: THREE.IUniform, o: { still?: boolean; inst?: boolean } = {}): THREE.MeshStandardMaterial {
  const hx = midX(HEART), hy = midY(HEART);
  return belong(patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), lit, {
    key: 'organ', uniforms: { uTime: time },
    vertPars: 'attribute vec4 aO; attribute vec2 aT; varying vec4 vO; varying vec2 vT; varying vec3 vN0; uniform float uTime;',
    vertBegin: /* glsl */ `vO = aO; vT = aT; vN0 = normal; { float br = sin(uGut.x * 6.28318 - position.z * 0.022);
      if (aO.x > 2.5 && aO.x < 3.5)
      #ifdef USE_INSTANCING
        transformed += normal * 0.04 * br;
      #else
        transformed += normal * (0.32 + 0.3 * aO.w) * br * 0.6;
      #endif
      if (aO.x > 5.5 && aO.x < 6.5) { vec3 hc = vec3(${f1(+hx.toFixed(4))}, ${f1(+hy.toFixed(4))}, ${f1(HEART)}), hd = position - hc; float hk = kickOf(uGut.y - 0.02 - 0.0008 * (hd.z + 30.0)); transformed += hd * (0.085 * hk - 0.02) * uGut.z * smoothstep(60.0, 28.0, length(hd)); }
      transformed.z += aO.y * (uWind * 0.32 + (0.35 + 0.1 * abs(uWind)) * sin(uTime * 1.7 + aO.z * 6.283 + position.x * 0.3)); transformed.x += aO.y * 0.3 * sin(uTime * 1.3 + aO.z * 9.0); }`,
    fragPars: /* glsl */ `varying vec4 vO; varying vec2 vT; varying vec3 vN0; uniform sampler2D uDetail; uniform float uTime, uGlass; vec3 oG = vec3(0.0); float oH = 0.0, oR = 0.5;
      float paneOf(float s, float t) { float f = (s - ${f1(RIB0)}) / ${f1(BAY)}; if (f < 0.0 || f > ${f1(RIBS - 1)}) return 0.0; float u = (fract(f) - 0.5) * 2.0, v = (fract(t * 5.0 + 0.25) - 0.5) * 2.0; return max(0.0, 1.0 - (u * u * u * u * 1.9 + v * v * 1.25)); }`,
    color: /* glsl */ `{
      float kd = floor(vO.x + 0.5), far = length(vViewPosition); vec3 c = diffuseColor.rgb; float f1 = smoothstep(60.0, 12.0, far), f2 = smoothstep(18.0, 4.0, far);
      if (kd < 0.5) {
        vec4 d0 = texture2D(uDetail, vec2(vT.x / 74.0, vT.y * 5.0)), d1 = texture2D(uDetail, vec2(vT.x / 13.0, vT.y * 22.0)), d2 = texture2D(uDetail, vec2(vT.x / 2.7, vT.y * 105.0));
        // Veins: where the noise crosses the middle. Big ones carry the beat along with them.
        float v0 = smoothstep(0.045, 0.0, abs(d0.r - 0.5)), v1 = smoothstep(0.06, 0.0, abs(d1.r - 0.5)) * 0.6; c *= 0.62 + 0.42 * d1.r + 0.3 * mix(0.5, d2.r, f1); vec3 blood = c * vec3(0.5, 0.28, 0.42); c = mix(c, blood, max(v0 * 0.75, v1 * 0.5)); c = mix(c, c * vec3(1.3, 1.2, 1.05), smoothstep(0.55, 0.8, d0.g));
        float w = paneOf(iP.z, vT.y), skin = smoothstep(0.0, 0.3, w); c = mix(c, vec3(0.05, 0.08, 0.16), skin * 0.8); if (w > 0.34 + 0.05 * d1.r) discard;
        oH = d0.r * 1.5 + d1.r * 0.5 + d2.r * 0.09 * f1 + v0 * 0.35 + v1 * 0.12; oH *= clamp(length(iP.xy - midOf(iP.z)) / 42.0, 0.2, 1.0); oR = mix(0.26, 0.6, d1.g);
        oG = c * (0.05 + 0.5 * v0 * gBeat * gLume) + gL * v0 * gBeat * gLume * 0.05; oG += vec3(0.05, 0.22, 0.42) * skin * (0.55 + 0.45 * d1.r);
        // Under your feet and a little ahead: it feels where you are.
      } else if (kd < 1.5) { vec4 d = texture2D(uDetail, vec2(vT.x / 9.0, vT.y * 2.0)); c *= 0.62 + 0.62 * d.r; c = mix(c, c * vec3(0.55, 0.5, 0.55), smoothstep(0.55, 0.75, d.g)); oH = d.r * 0.2; oR = 0.55; }
      else if (kd < 2.5) { float run = 0.0; for (int k = 0; k < 2; k++) { float f = fract(vT.x * 0.0035 - uTime * (0.16 + 0.07 * float(k)) + vO.z + float(k) * 0.37); run += smoothstep(0.0, 0.03, f) * smoothstep(0.16, 0.03, f); } oG = c * vO.w * (0.55 + 0.45 * gBeat + 1.5 * run); oR = 0.3; }
      else if (kd < 3.5) { float e = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), br = 0.5 + 0.5 * sin(uGut.x * 6.28318 - iP.z * 0.022); vec4 d = texture2D(uDetail, vT * vec2(0.6, 0.6) + vO.z); c = mix(c * 0.8, c * vec3(1.15, 1.05, 1.0), d.r); oG = c * (0.1 + 0.32 * e * e + vO.w * (0.12 + 0.5 * br)) * (0.7 + 0.6 * d.r); oH = d.r * 0.12; oR = 0.32; }
      else if (kd < 4.5) { vec4 d = texture2D(uDetail, vec2(vT.x / 5.0, vT.y * 2.0)); float ring = 0.5 + 0.5 * sin(vT.x * 5.2); c *= 0.5 + 0.5 * d.r + 0.28 * ring; oH = ring * 0.1 + d.r * 0.14; oG = c * 0.04; oR = 0.42; }
      else if (kd < 5.5) { c *= 0.45 + 0.9 * vT.x; oG = c * (0.05 + vO.w * vT.x * vT.x * 0.9); oR = 0.7; }
      else if (kd < 6.5) { vec4 d = texture2D(uDetail, vec2(vT.x * 2.0, vT.y * 5.0)), d3 = texture2D(uDetail, vec2(vT.x * 9.0, vT.y * 24.0)); float v = smoothstep(0.05, 0.0, abs(d.r - 0.5)), k = kickOf(uGut.y - 0.02), e = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); c *= 0.55 + 0.5 * d.r + 0.35 * d3.r; oG = vec3(1.0, 0.16, 0.05) * (0.06 + 0.5 * k) * (0.35 + 0.8 * d.g) + vec3(3.2, 0.75, 0.2) * v * (0.12 + 0.95 * k) + vec3(1.0, 0.2, 0.08) * e * e * (0.1 + 0.5 * k); oH = d.r * 1.3 + d3.r * 0.35 + v * 0.7; oR = 0.3; }
      else { vec4 d = texture2D(uDetail, vT * vec2(1.0, 2.0) + vO.z); c *= 0.5 + 0.8 * d.r; oG = c * vO.w * (0.6 + 0.4 * sin(uTime * 3.0 + vO.z * 20.0)); oR = 0.35; oH = d.r * 0.06; }
      diffuseColor.rgb = c; }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(oH), dFdy(oH)); vec3 nn = abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2) * smoothstep(120.0, 20.0, length(vViewPosition)); float ln = length(nn); if (ln > 1e-12) normal = nn / ln; }`,
    rough: 'roughnessFactor = oR;', emissive: 'totalEmissiveRadiance += oG;',
  }), air, o);
}
