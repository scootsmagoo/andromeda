import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { patchLit, type LitUniforms } from '../lit';

/**
 * A curtain: something wide that hangs in folds from a rail, comes down, and can be drawn from the middle. Two sorts of cloth: velvet, and a
 * quilt of sixteen pieces, one from each ward, of which those not yet given are sacking. Its frame is its rail: x along it, y up, z out.
 */
const SHAPE = /* glsl */ `
uniform float uClock, uDrop, uPart, uFold, uWild; uniform vec2 uSize; varying vec2 vQ; varying float vFold;
vec3 drapeAt(vec2 q) {
  float s = q.x < 0.0 ? -1.0 : 1.0, u = abs(q.x), w = uSize.x, h = uSize.y, open = uPart * 0.78, n = uFold, t = uClock;
  float x = s * w * (open + u * (1.0 - open)), f = q.y, down = f * uDrop;
  float deep = mix(0.55, 1.5, uPart) * w / n, ph = q.x * n * 3.14159;
  float gust = 0.5 + 0.5 * sin(t * 0.37 + q.x * 1.7) * sin(t * 0.21 + 1.3), blow = uWild * f * f * (0.4 + 1.2 * gust) * (1.0 + 0.5 * sin(q.x * 2.6 - t * 0.9));
  float z = deep * sin(ph + 0.35 * sin(f * 4.0 + ph * 0.3)) * (0.55 + 0.45 * f) + blow * (1.0 + 0.35 * sin(f * 6.0 - t * 1.7 + q.x * 3.0));
  // What has not come down yet is a roll along the rail, and the foot of it swings as it stops.
  float bob = (1.0 - uDrop) * step(0.001, uDrop);
  return vec3(x + 0.12 * w / n * cos(ph) * f, -down * h + 0.25 * h / 20.0 * cos(ph) * step(0.97, f), z + bob * 0.9 * sin(f * 9.0 - t * 5.0) * f);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uDetail; uniform vec3 uCloth[16]; uniform vec3 uHem; uniform float uGiven[16]; uniform vec2 uSize; uniform float uQuilt, uClock, uGlow; varying vec2 vQ; varying float vFold;
vec3 rAlb, rEmit;
float rh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void drape() {
  vec2 m = vQ * vec2(uSize.x, uSize.y); vec3 d = texture2D(uDetail, m * 0.35).rgb, e = texture2D(uDetail, m * vec2(1.9, 0.35)).rgb; float px = fwidth(m.x) + fwidth(m.y) + 1e-4; vec3 c;
  if (uQuilt > 0.5) {
    vec2 g = vec2(vQ.x * 0.5 + 0.5, vQ.y) * 4.0; g = clamp(g, 0.001, 3.999); vec2 id = floor(g), f = fract(g); int i = int(id.y * 4.0 + id.x + 0.5); vec3 col = vec3(0.1); float on = 0.0; for (int k = 0; k < 16; k++) if (k == i) { col = uCloth[k]; on = uGiven[k]; }
    // Each piece is made of smaller ones, cut by somebody else.
    vec2 cell = f * (3.0 + floor(rh(id) * 3.0)), ci = floor(cell), cf = fract(cell); float r = rh(ci + id * 7.0), tri = step(0.45, rh(ci + id * 3.1)) * step(cf.x, mix(cf.y, 1.0 - cf.y, step(0.5, r))); float v = fract(r + tri * 0.43);
    vec3 a = v < 0.34 ? col : v < 0.58 ? col * 0.45 + 0.02 : v < 0.8 ? mix(col, vec3(0.62, 0.52, 0.36), 0.62) : col.brg * 0.7 + 0.03;
    vec3 sack = vec3(0.2, 0.155, 0.1) * (0.75 + 0.5 * e.r); c = mix(sack, a, on);
    vec2 q = min(f, 1.0 - f) * uSize.xy * vec2(0.5, 0.25); float near = min(q.x, q.y), line = smoothstep(0.34 + px, 0.34 - px, abs(near - 0.5) * 2.6), dash = step(0.45, fract((m.x + m.y) * 0.9)); c = mix(c, vec3(0.75, 0.66, 0.46), line * dash * 0.75 * (1.0 - smoothstep(0.3, 1.4, px)));
  } else c = uCloth[0] * (0.7 + 0.6 * e.r);
  float hem = smoothstep(0.955 - px * 0.02, 0.96, vQ.y); c = mix(c, uHem, hem);
  float fold = 0.52 + 0.48 * vFold; rAlb = c * (0.84 + 0.3 * d.r) * mix(0.62, 1.12, fold);
  vec3 up = normalize(-vViewPosition - uPC); float night = 1.0 - smoothstep(-0.05, 0.12, dot(up, uSunV)), foot = vQ.y * vQ.y;
  rEmit = rAlb * uSunE * max(dot(up, uSunV), 0.0) * 0.02 + rAlb * vec3(1.0, 0.72, 0.42) * night * (0.16 + 0.95 * foot) * uGlow;
}`;
export interface DrapeOpts { w: number; h: number; folds: number; quilt?: boolean; cloth: readonly Rgb[]; given?: readonly boolean[]; hem?: Rgb; /** Metres the foot of it blows. */ wild?: number; lean?: boolean }
export class Drape {
  readonly mesh: THREE.Mesh; private u; private mat: THREE.MeshStandardMaterial;
  constructor(lit: LitUniforms, detail: THREE.Texture, o: DrapeOpts) {
    const col = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(...(o.cloth[i % o.cloth.length] as [number, number, number])));
    this.u = { uDetail: { value: detail }, uClock: { value: 0 }, uDrop: { value: 1 }, uPart: { value: 0 }, uFold: { value: o.folds }, uWild: { value: o.wild ?? 1 }, uSize: { value: new THREE.Vector2(o.w, o.h) }, uCloth: { value: col }, uGiven: { value: Array.from({ length: 16 }, (_, i) => (o.given?.[i] ?? true ? 1 : 0)) }, uHem: { value: new THREE.Vector3(...(o.hem ?? [0.5, 0.33, 0.1])) }, uQuilt: { value: o.quilt ? 1 : 0 }, uGlow: { value: 1 } };
    const nu = Math.round(o.folds * (o.lean ? 5 : 9)), nv = o.lean ? 10 : 22, p: number[] = [], n: number[] = [], ix: number[] = []; for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { p.push((a / nu) * 2 - 1, b / nv, 0); n.push(0, 0, 1); } for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = b * (nu + 1) + a; /* Nobody is caught by the cloth between the two halves. */ ix.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
    this.mat = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }), lit, { key: 'rising-drape', uniforms: this.u, vertPars: SHAPE, fragPars: FRAG, color: 'drape(); diffuseColor.rgb = rAlb;', emissive: 'totalEmissiveRadiance += rEmit;',
      vertNormal: 'vec2 q0 = position.xy; vec3 s0 = drapeAt(q0), su = drapeAt(q0 + vec2(0.004, 0.0)) - s0, sv = drapeAt(q0 + vec2(0.0, 0.02)) - s0; vec3 sn = cross(sv, su); float sl = dot(sn, sn); objectNormal = sl > 1e-14 ? sn / sqrt(sl) : vec3(0.0, 0.0, 1.0);', vertBegin: 'transformed = s0; vQ = q0; vFold = sin(q0.x * uFold * 3.14159);' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  set drop(v: number) { this.u.uDrop.value = v; } get drop() { return this.u.uDrop.value; } set part(v: number) { this.u.uPart.value = v; } get part() { return this.u.uPart.value; }
  given(l: readonly boolean[]) { l.forEach((v, i) => { this.u.uGiven.value[i] = v ? 1 : 0; }); }
  update(t: number, glow = 1) { this.u.uClock.value = t % 3600; this.u.uGlow.value = glow; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
/** A colour for each ward, in the order of WARD_IDS: what its piece of the quilt is made of. */
export const PIECES: readonly Rgb[] = [[0.13, 0.17, 0.1], [0.42, 0.2, 0.06], [0.05, 0.2, 0.13], [0.45, 0.5, 0.42], [0.08, 0.2, 0.36], [0.4, 0.03, 0.04], [0.5, 0.35, 0.05], [0.46, 0.05, 0.3], [0.38, 0.14, 0.03], [0.48, 0.1, 0.03], [0.5, 0.26, 0.05], [0.12, 0.3, 0.09], [0.42, 0.03, 0.18], [0.03, 0.3, 0.32], [0.22, 0.08, 0.36], [0.5, 0.24, 0.3]];
