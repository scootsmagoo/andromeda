import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { KitUniforms } from '../citykit';
import { patchLit, type LitUniforms } from '../lit';
import { MARK } from './insignia-glsl';

/** How a length of silk is worked. */
export const WEAVE = { state: 0, gilt: 1, neon: 2, stencil: 3, scrawl: 4, own: 5, quilt: 6, blank: 7 } as const;
/** And how it is hung: down a wall, over somebody's head as they come down under it, or behind something that flies. */
export const HUNG = { wall: 0, wing: 1, towed: 2 } as const;

/**
 * Every piece of silk in sight, in two draws: fine cloth close by, plain further off. The card moves it: wind, the sag of a corner that has let go,
 * the fall, and the heap it makes. Its frame is its hook: x along the wall, y up, z out into the street.
 */
const SHAPE = /* glsl */ `
attribute vec4 aSilk; attribute vec4 aFall; attribute vec3 aOne; attribute vec3 aTwo; attribute float aWeave; uniform float uClock;
varying vec2 vQ; varying vec4 vS; varying vec3 vOne; varying vec3 vTwo; varying vec2 vW; varying float vHigh;
vec3 silkAt(vec2 q) {
  float w = aSilk.x, h = aSilk.y, top = aSilk.z, sd = aSilk.w * 40.0, D = aFall.x, sl = aFall.y, t = uClock;
  if (aFall.z > 1.5) {
    float s = q.x * 0.5 + 0.5, l = s * w * 2.0, A = 0.1 + 0.05 * l;
    return vec3(l, -q.y * h * (1.0 - 0.08 * s) - s * s * 0.5, A * (sin(l * 0.75 - t * 6.5 + sd) + 0.35 * sin(l * 1.7 - t * 11.0 + q.y * 2.0)) * s);
  }
  if (aFall.z > 0.5) {
    float a = q.x * 1.2, e = 1.0 - 0.25 * q.x * q.x;
    return vec3(sin(a) * w, cos(a) * w * 0.62 + 0.07 * sin(q.y * 9.0 - t * 17.0 + q.x * 5.0) * q.y - 0.3 * (1.0 - q.y) * (1.0 - q.y), (q.y - 0.4) * h * e);
  }
  float len = h - abs(q.x) * w * 0.72, y = q.y * len, f = y / max(h, 0.1), big = clamp(h / 20.0, 0.5, 1.7) * (0.55 + aFall.w);
  float gust = 0.5 + 0.5 * sin(t * 0.31 + sd) * sin(t * 0.17 + sd * 1.7), A = f * (0.15 + 0.5 * f) * big;
  float z = 0.05 + A * (1.1 * gust + 0.42 * sin(f * 5.0 - t * 1.9 + sd + q.x * 1.3) + 0.2 * sin(f * 12.0 - t * 3.4 + sd * 2.0 - q.x * 2.1)) + 0.05 * (1.0 + sin(q.x * 9.0 + sin(f * 6.0 + sd) * 1.4 + t * 0.6)) * (0.35 + f);
  vec3 p = vec3(q.x * w + 0.08 * w * f * sin(f * 4.0 - t * 1.3 + sd), -y, max(z, 0.04));
  if (sl > 0.001) {
    // By one corner: all of it hangs from the left hook, gathered in folds.
    float u = q.x * 0.5 + 0.5; vec3 s = vec3(-w + u * w * (0.16 + 0.42 * f) + 0.22 * big * f * sin(t * 1.1 + sd - f * 3.0), -y * 0.95 - u * w * 1.75, 0.16 + 0.14 * sin(u * 17.0 + f * 5.0 + t * 0.8) * (0.4 + f) + A * (0.9 * gust + 0.5 * sin(f * 4.0 - t * 2.3 + sd)));
    p = mix(p, s, sl);
  }
  if (D > 0.001) {
    float k = min(D, 9.0); p.y -= D; p.x += 0.07 * k * sin(t * 3.0 + f * 3.0 + sd); p.z += 0.14 * k * (1.0 + sin(t * 4.3 + f * 7.0 + q.x * 2.0 + sd)) * (1.0 - 0.6 * f);
    float over = 0.07 - top - p.y;
    if (over > 0.0) { float m = min(over, 1.0); p.y = -top + 0.07 + 0.11 * m * (1.0 + sin(over * 2.9 + q.x * 5.0 + sd)) * (1.0 + 0.5 * sin(q.x * 11.0 + sd)); p.z = mix(p.z, 0.25 + 2.3 * (1.0 - exp(-over * 0.16)) + 0.3 * sin(over * 1.7 + q.x * 2.0), m); p.x += 0.3 * m * sin(over * 2.1 + sd); }
  }
  return p;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uDetail; uniform vec3 uCLight; uniform float uClock; uniform vec2 uReach;
varying vec2 vQ; varying vec4 vS; varying vec3 vOne; varying vec3 vTwo; varying vec2 vW; varying float vHigh;
vec3 sAlb, sEmit; float sRo;
${MARK}
void silk() {
  float dist = length(vViewPosition), speck = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))); if (speck < smoothstep(uReach.x, uReach.y, dist)) discard;
  float w = vS.x, h = vS.y, sd = vS.w; int m = int(vW.x + 0.5); vec2 p = vec2(vQ.x * w, vQ.y * h); float px = fwidth(p.x) + fwidth(p.y) + 1e-4, soft = clamp(px / max(w * 0.74, 0.01), 0.004, 0.5);
  vec3 up = normalize(-vViewPosition - uPC); float night = 1.0 - smoothstep(-0.05, 0.12, dot(up, uSunV));
  vec3 d = texture2D(uDetail, p * 0.31 + sd).rgb, e = texture2D(uDetail, p * vec2(1.7, 0.4)).rgb; float weave = 0.86 + 0.28 * d.r;
  vec3 RED = vec3(0.4, 0.008, 0.016), INK = vec3(0.009, 0.007, 0.01), BONE = vec3(0.78, 0.7, 0.54), GOLD = vec3(0.62, 0.36, 0.075);
  float n = vW.y > 1.5 ? 1.0 : max(1.0, floor(h / (w * 7.0))), cell = h / n; vec2 q = vec2(p.x, mod(p.y, cell) - cell * 0.5 + (n < 1.5 && vW.y < 0.5 ? w * 0.35 : 0.0)) / (w * 0.72); q.y = -q.y;
  if (vW.y > 1.5) q = vec2(vQ.x * w, (0.5 - vQ.y) * h) / (h * 0.4);
  vec3 mk = markAt(q, soft); float ax = abs(vQ.x), es = clamp(px / w, 0.004, 0.3), edge = smoothstep(0.86 - es, 0.86 + es, ax), thread = smoothstep(0.022 + es, 0.022, abs(ax - 0.82)); vec3 glow = vec3(0.0); sRo = 0.5;
  vec3 a = RED;
  if (m == 5 || m == 6) {
    // Theirs now.
    float k = floor(sd * 5.999);
    if (m == 6) {
      vec2 g = p / 0.95, id = floor(g), f = fract(g); float r = h21(id + floor(sd * 91.0)), tri = step(0.5, h21(id + 7.0)) * step(f.x, f.y); float c = fract(r + tri * 0.37);
      a = c < 0.3 ? RED * 1.15 : c < 0.52 ? vOne : c < 0.72 ? vTwo : c < 0.86 ? BONE * 0.8 : mix(vOne, vTwo, 0.5) * 0.6; vec2 s = min(f, 1.0 - f); float st = smoothstep(0.06, 0.03, min(s.x, s.y)) * step(0.5, fract((f.x + f.y) * 7.0)) * (1.0 - smoothstep(0.03, 0.12, px)); a = mix(a, BONE, st * 0.7);
    } else {
      float c; if (k < 1.0) c = step(0.5, fract(p.y / (w * 1.1))); else if (k < 2.0) c = smoothstep(-0.05, 0.05, sin(p.y / w * 2.6 + sin(p.x / w * 3.1) * 0.9)); else if (k < 3.0) { vec2 g = vec2(p.x, mod(p.y, w * 2.4) - w * 1.2) / w; c = smoothstep(0.62 + es, 0.62 - es, length(g)) * step(0.16, abs(length(g) - 0.4)); } else if (k < 4.0) { vec2 g = vec2(p.x, mod(p.y, w * 2.2) - w * 1.1) / w; c = doodle(-g.xy * vec2(1.0, 1.0), floor(h21(vec2(floor(p.y / (w * 2.2)), sd)) * 3.999), es); } else if (k < 5.0) c = step(0.5, fract((p.x + p.y) / (w * 1.4))); else c = step(vQ.x, 0.0);
      a = mix(vOne, vTwo, c); a = mix(a, vTwo, smoothstep(0.9 - es, 0.9 + es, ax));
    }
    sRo = 0.8;
  } else {
    vec3 ink = RED * 0.5, pale = GOLD * 1.25, brd = RED * 0.32, thr = GOLD; /* Woven in, and never a pale field. */
    if (m == 1) { a = vec3(0.016, 0.014, 0.018); ink = vec3(0.07, 0.04, 0.008); pale = GOLD * 1.5; brd = GOLD * 0.9; sRo = 0.38; }
    if (m == 2) { a = vec3(0.07, 0.008, 0.05); ink = vec3(0.012, 0.004, 0.02); pale = vTwo; brd = vec3(0.012, 0.004, 0.02); thr = vTwo; glow = vTwo * (mk.y * (1.1 + 0.9 * sin(uClock * 2.2 + q.y * 5.0)) + thread * 0.9) * mix(0.35, 1.6, night); }
    if (m == 3) { a = vec3(0.3, 0.245, 0.165); brd = a * 0.8; thr = a; pale = a; ink = vec3(0.3, 0.02, 0.015) * (0.5 + 0.9 * d.g); mk *= vec3(1.0, 1.0, 1.0) * smoothstep(0.3, 0.52, texture2D(uDetail, p * 0.7 + sd * 3.0).r + 0.25); sRo = 0.95; }
    a = mix(a, brd, edge); a = mix(a, thr, thread * (m == 7 ? 0.0 : 1.0));
    if (m == 7) { a = mix(a * 0.75 + 0.02, RED * 1.15, mk.x); a = mix(a, INK, edge); }
    else a = mix(a, mix(ink, pale, mk.y), mk.x);
    if (m == 4) { vec2 c = vec2(p.x, mod(p.y, w * 2.1) - w * 1.05) / w; float ch = doodle(vec2(c.x, -c.y) * 1.05, floor(h21(vec2(floor(p.y / (w * 2.1)), sd + 3.0)) * 3.999), es * 1.5 + 0.02) * smoothstep(0.25, 0.5, d.g + 0.15); a = mix(a, mix(vTwo, vec3(0.9), 0.35), ch * 0.92); }
  }
  if (vW.y > 0.5 && vW.y < 1.5) sRo = 0.95;
  sAlb = a * weave * (0.94 + 0.12 * e.g);
  // Sun through it from behind, and lamps at its foot after dark.
  float foot = clamp(1.0 - (vHigh - 4.0) / 34.0, 0.0, 1.0); vec3 lamp = mix(vec3(1.0, 0.66, 0.38), uCLight, 0.35);
  sEmit = sAlb * uSunE * max(dot(up, uSunV), 0.0) * 0.022 + sAlb * lamp * night * (0.25 + 1.5 * foot * foot) + glow * 1.0;
}`;
const cloth = (nu: number, nv: number) => {
  const p: number[] = [], u: number[] = [], i: number[] = []; for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { p.push((a / nu) * 2 - 1, b / nv, 0); u.push(0, 0, 1); }
  for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const o = b * (nu + 1) + a; i.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(i); return g;
};
export interface Cloth { /** Hook, in the mesh's own axes. */ m: THREE.Matrix4; w: number; h: number; top: number; seed: number; weave: number; hung: number; /** Metres it has come down. */ drop: number; /** 0 by both corners to 1 by one. */ slack: number; /** How lively the air is. */ wild: number; one: Rgb; two: Rgb }
export class Silk {
  readonly group = new THREE.Group(); private fine: THREE.InstancedMesh; private plain: THREE.InstancedMesh; readonly mat: THREE.MeshStandardMaterial;
  constructor(lit: LitUniforms, kit: KitUniforms, readonly most: number, near: number, far: number, lean: boolean) {
    this.mat = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), lit, { key: 'prime-silk', uniforms: { ...kit, uReach: { value: new THREE.Vector2(near, far) } }, vertPars: SHAPE, fragPars: FRAG, color: 'silk(); diffuseColor.rgb = sAlb;', rough: 'roughnessFactor = sRo;', emissive: 'totalEmissiveRadiance += sEmit;',
      vertNormal: 'vec2 q0 = position.xy; vec3 s0 = silkAt(q0), su = silkAt(q0 + vec2(0.05, 0.0)) - s0, sv = silkAt(q0 + vec2(0.0, 0.02)) - s0, sn = cross(sv, su); float sl = dot(sn, sn); objectNormal = sl > 1e-12 ? sn / sqrt(sl) : vec3(0.0, 0.0, 1.0); if (aFall.z > 0.5 && aFall.z < 1.5) objectNormal = -objectNormal;',
      vertBegin: 'transformed = s0; vQ = vec2(q0.x, aFall.z > 1.5 ? q0.y : q0.y * (1.0 - abs(q0.x) * aSilk.x * 0.72 / max(aSilk.y, 0.1))); vS = aSilk; vOne = aOne; vTwo = aTwo; vW = vec2(aWeave, aFall.z); vHigh = aSilk.z + s0.y;' });
    const make = (g: THREE.BufferGeometry, n: number) => { const a = (k: string, s: number) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage)); a('aSilk', 4); a('aFall', 4); a('aOne', 3); a('aTwo', 3); a('aWeave', 1); const m = new THREE.InstancedMesh(g, this.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.matrixAutoUpdate = true; this.group.add(m); return m; };
    this.fine = make(lean ? cloth(6, 16) : cloth(10, 30), 40); this.plain = make(cloth(4, 9), most);
  }
  /** Puts out the whole lot again. Nearest first: the first few are the fine ones. */
  lay(list: readonly Cloth[]) { const k = Math.min(list.length, 40); this.fill(this.fine, list, 0, k); this.fill(this.plain, list, k, Math.min(list.length, k + this.most)); }
  private fill(m: THREE.InstancedMesh, list: readonly Cloth[], from: number, to: number) {
    const A = m.geometry.attributes, s = A.aSilk!.array as Float32Array, f = A.aFall!.array as Float32Array, o = A.aOne!.array as Float32Array, t = A.aTwo!.array as Float32Array, v = A.aWeave!.array as Float32Array; let n = 0;
    for (let i = from; i < to; i++, n++) { const c = list[i]!; m.setMatrixAt(n, c.m); s[n * 4] = c.w; s[n * 4 + 1] = c.h; s[n * 4 + 2] = c.top; s[n * 4 + 3] = c.seed; f[n * 4] = c.drop; f[n * 4 + 1] = c.slack; f[n * 4 + 2] = c.hung; f[n * 4 + 3] = c.wild; for (let j = 0; j < 3; j++) { o[n * 3 + j] = c.one[j]!; t[n * 3 + j] = c.two[j]!; } v[n] = c.weave; }
    m.count = n; m.visible = n > 0; if (!n) return; const say = (a: THREE.BufferAttribute, k: number) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }; say(m.instanceMatrix, 16); say(A.aSilk as THREE.BufferAttribute, 4); say(A.aFall as THREE.BufferAttribute, 4); say(A.aOne as THREE.BufferAttribute, 3); say(A.aTwo as THREE.BufferAttribute, 3); say(A.aWeave as THREE.BufferAttribute, 1);
  }
  dispose() { this.group.removeFromParent(); for (const m of [this.fine, this.plain]) { m.geometry.dispose(); m.dispose(); } this.mat.dispose(); }
}
