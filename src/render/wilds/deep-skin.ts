import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { DEEP_LIGHT, type DeepSky } from './deep-sky';

type V3 = THREE.Vector3;
/** Soft, hard or thin things put together out of simple shapes, with their colours, their own light and how much they give in the wind painted on. */
export class Mold {
  p: number[] = []; n: number[] = []; c: number[] = []; s: number[] = []; i: number[] = [];
  /** What the next shape is made of: colour, own light, sway, and the time it sways at. */
  col: Rgb = [0.5, 0.5, 0.5]; glow = 0; sway = 0; beat = 0; /** Lets light through: gasbags, fins. */ thin = 0;
  private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []; private q = new THREE.Vector3(); private k = new THREE.Matrix3();
  get count() { return this.p.length / 3; }
  paint(col: Rgb, glow = 0, thin = 0) { this.col = col; this.glow = glow; this.thin = thin; return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))); fn(); this.m = this.stack.pop()!; return this;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, sway = this.sway) {
    const q = this.q; q.set(x, y, z).applyMatrix4(this.m); this.p.push(q.x, q.y, q.z); q.set(nx, ny, nz).applyMatrix3(this.k.setFromMatrix4(this.m)); if (q.lengthSq() < 1e-12) q.set(0, 1, 0); q.normalize(); this.n.push(q.x, q.y, q.z);
    this.c.push(this.col[0], this.col[1], this.col[2], this.glow); this.s.push(sway, this.beat, this.thin); return this.count - 1;
  }
  /** A net, `w` by `h`, the places by `f`; `g` may change the paint before each corner. */
  net(w: number, h: number, f: (u: number, v: number, o: V3) => void, g?: (u: number, v: number) => void, flip = false) { for (const _ of this.weave(w, h, f, g, flip)) void _; return this; }
  /** The same a row at a time, for a large one. */
  *weave(w: number, h: number, f: (u: number, v: number, o: V3) => void, g?: (u: number, v: number) => void, flip = false): Generator<void> {
    const at = this.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), e = 0.004;
    for (let j = 0; j <= h; j++) { for (let i = 0; i <= w; i++) {
      const u = i / w, v = j / h; f(u, v, q); f(u + e, v, a); f(u - e, v, b); f(u, v + e, c); f(u, v - e, d); a.sub(b); c.sub(d); a.cross(c); if (a.lengthSq() < 1e-9) a.set(0, 1, 0); if (flip) a.negate(); a.normalize(); g?.(u, v); this.vert(q.x, q.y, q.z, a.x, a.y, a.z);
    } yield; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = at + j * (w + 1) + i, k = o + w + 1; if (flip) this.i.push(o, k, o + 1, o + 1, k, k + 1); else this.i.push(o, o + 1, k, k, o + 1, k + 1); }
  }
  /** Turned on a wheel about +Y: `prof` is [radius, height] from the top down. */
  turned(prof: readonly (readonly [number, number])[], seg = 20, rib = 0, ribs = 0, g?: (a: number, k: number) => void) {
    const L = prof.length - 1;
    return this.net(seg, L * 2, (u, v, o) => { const t = Math.min(Math.max(v, 0), 1) * L, i = Math.min(L - 1, Math.floor(t)), f = t - i, p0 = prof[Math.max(0, i - 1)]!, p1 = prof[i]!, p2 = prof[i + 1]!, p3 = prof[Math.min(L, i + 2)]!, c = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f * f * f), a = u * Math.PI * 2, r = Math.max(c(0), 0.001) * (1 - rib * Math.abs(Math.cos(a * ribs * 0.5)) ** 6); o.set(Math.cos(a) * r, c(1), -Math.sin(a) * r); }, g && ((u, v) => g(u * Math.PI * 2, v)), true);
  }
  box(w: number, h: number, d: number) {
    const x = w / 2, y = h / 2, z = d / 2;
    for (const [nx, ny, nz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const ux = Math.abs(ny) + Math.abs(nz), o = this.count, U = [ux ? 1 : 0, 0, ux ? 0 : 1] as const, W = [ny * U[2] - nz * U[1], nz * U[0] - nx * U[2], nx * U[1] - ny * U[0]] as const;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) this.vert((nx + U[0] * a + W[0] * b) * x, (ny + U[1] * a + W[1] * b) * y, (nz + U[2] * a + W[2] * b) * z, nx, ny, nz);
      this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    return this;
  }
  /** A pipe or a rope through some places. */
  rope(pts: readonly V3[], r: (t: number) => number, seg = 6, per = 1) {
    const c = new THREE.CatmullRomCurve3(pts as V3[]), n = Math.max(2, Math.round((pts.length - 1) * per)), T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), P = new THREE.Vector3(), at = this.count;
    for (let j = 0; j <= n; j++) { const t = j / n; c.getPoint(t, P); c.getTangent(t, T); U.set(0, 1, 0); if (Math.abs(T.y) > 0.9) U.set(1, 0, 0); W.crossVectors(T, U).normalize(); U.crossVectors(W, T); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), q = r(t); this.vert(P.x + (W.x * x + U.x * y) * q, P.y + (W.y * x + U.y * y) * q, P.z + (W.z * x + U.z * y) * q, W.x * x + U.x * y, W.y * x + U.y * y, W.z * x + U.z * y); } }
    for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const o = at + j * (seg + 1) + i, k = o + seg + 1; this.i.push(o, o + 1, k, k, o + 1, k + 1); }
    return this;
  }
  bar(a: V3, b: V3, r: number, seg = 5) { return this.rope([a, b], () => r, seg); }
  done(many = 0) {
    const g = many ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.s, 3));
    return g;
  }
}

const VERT = (mode: string) => /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aCol; attribute vec3 aSway; uniform float uTime; varying vec4 vC; varying vec3 vN, vP, vM; varying float vThin, vLit;
#ifdef MANY
attribute vec4 aAt, aTurn, aLife; // place and size; which way round; its own time, tone, light and speed
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#endif
uniform mat4 uHome; // to the axes of the eye
${mode}
void main() {
  vec3 p = position, n = normal; vec4 life = vec4(0.0, 0.0, 1.0, 0.0);
  #ifdef MANY
  life = aLife;
  #endif
  vM = position; vC = aCol; vThin = aSway.z; vLit = life.z;
  bend(p, n, life);
  #ifdef MANY
  p = turn(aTurn, p * aAt.w) + aAt.xyz; n = turn(aTurn, n);
  #endif
  vec4 w = uHome * vec4(p, 1.0); vP = w.xyz; vN = mat3(uHome) * n;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`;
const FRAG = (paint: string) => /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${DEEP_LIGHT}
uniform highp sampler3D uVol; uniform float uTime, uLamps; uniform vec3 uHeat, uSpark, uEyeAt, uTorch; uniform vec4 uFlash[3];
varying vec4 vC; varying vec3 vN, vP, vM; varying float vThin, vLit;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(uEyeAt - vP + 1e-4), col = vC.rgb, own = vec3(0.0); float alt = altOf(vP), wet = 0.0;
  ${paint}
  vec4 r1 = slab(alt, 1.0), r2 = slab(alt, 2.0), r3 = slab(alt, 3.0); vec3 sun = sunHere(vP, alt, r1);
  float nl = dot(n, uSun), l = max(nl, 0.0), up = n.y * 0.5 + 0.5, rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  // Skins let the sun through: the far side of a gasbag glows.
  float through = vThin * (0.55 * max(-nl, 0.0) + 0.25 * pow(max(dot(-v, uSun), 0.0), 3.0) + 0.16);
  vec3 c = col * sun * (l * 0.3183 * (1.0 - 0.35 * vThin) + through * 0.3183) + col * r2.rgb * (0.42 + 0.58 * up) * 1.15 + col * uHeat * r1.a * (0.02 + 0.32 * r3.a + 0.1 * smoothstep(-44000.0, -60000.0, alt)) * (1.0 - up) * 1.6;
  c += (col * 0.3 + 0.06) * rim * (r3.rgb + sun * 0.05);
  for (int k = 0; k < 3; k++) { vec3 e = uFlash[k].xyz - vP; float q = length(e) + 1.0; c += col * uSpark * uFlash[k].w * 0.5 * (0.3 + 0.7 * max(dot(n, e / q), 0.0)) / (1.0 + q * q * 1.2e-7); }
  { vec3 h = normalize(uSun + v); c += sun * wet * pow(max(dot(n, h), 0.0), 40.0) * step(0.0, nl) * 0.5; }
  // The ship's own lamp, for the last kilometre in the dark.
  { vec3 e = uEyeAt - vP; float q = length(e); float cone = smoothstep(0.86, 0.97, dot(-e / max(q, 1.0), uTorch)); c += col * vec3(1.0, 0.95, 0.85) * uLamps * cone * max(dot(n, v), 0.0) * 1.6 * smoothstep(2600.0, 200.0, q); }
  c += vC.rgb * vC.a * vLit + own;
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
}`;

/** What everything drawn in there has in common, kept up by whoever owns it. */
export interface SkinShared { [k: string]: THREE.IUniform }
export const skinShared = (sky: DeepSky, vol: THREE.Texture, heat: Rgb, spark: Rgb): SkinShared => ({
  ...sky.light, uVol: { value: vol }, uTime: { value: 0 }, uLamps: { value: 0 }, uHeat: { value: new THREE.Color(...heat) }, uSpark: { value: new THREE.Color(...spark) }, uEyeAt: { value: new THREE.Vector3() }, uTorch: { value: new THREE.Vector3(0, 0, -1) }, uFlash: { value: sky.flash },
});
/** `bend` is the body of a function of `p`, `n`, `life`; `paint` may change `col`, `n`, `own`, `wet`. */
export function skin(shared: SkinShared, o: { many?: boolean; pars?: string; bend?: string; fragPars?: string; paint?: string; uniforms?: Record<string, THREE.IUniform>; both?: boolean }) {
  return new THREE.ShaderMaterial({
    vertexShader: (o.many ? '#define MANY\n' : '') + VERT(`${o.pars ?? ''}\nvoid bend(inout vec3 p, inout vec3 n, vec4 life) { ${o.bend ?? ''} }`), fragmentShader: FRAG(o.paint ?? '').replace('void main()', `${o.fragPars ?? ''}\nvoid main()`),
    uniforms: { ...shared, uHome: { value: new THREE.Matrix4() }, ...o.uniforms }, side: o.both ? THREE.DoubleSide : THREE.FrontSide,
  });
}
/** Many of one shape: the numbers of each, to be written every frame. */
export class Crowd {
  readonly mesh: THREE.Mesh; readonly at: Float32Array; readonly turn: Float32Array; readonly life: Float32Array; private a: THREE.InstancedBufferAttribute[]; private g: THREE.InstancedBufferGeometry;
  constructor(m: Mold, mat: THREE.Material, readonly n: number) {
    this.g = m.done(n) as THREE.InstancedBufferGeometry; this.at = new Float32Array(n * 4); this.turn = new Float32Array(n * 4); this.life = new Float32Array(n * 4); for (let i = 0; i < n; i++) this.turn[i * 4 + 3] = 1;
    this.a = [this.at, this.turn, this.life].map((x) => new THREE.InstancedBufferAttribute(x, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aAt', this.a[0]!); this.g.setAttribute('aTurn', this.a[1]!); this.g.setAttribute('aLife', this.a[2]!); this.g.instanceCount = n;
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false;
  }
  set(i: number, p: V3, s: number, q: THREE.Quaternion) { const k = i * 4; this.at[k] = p.x; this.at[k + 1] = p.y; this.at[k + 2] = p.z; this.at[k + 3] = s; this.turn[k] = q.x; this.turn[k + 1] = q.y; this.turn[k + 2] = q.z; this.turn[k + 3] = q.w; }
  send(n = this.n) { this.g.instanceCount = n; for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
  dispose() { this.g.dispose(); }
}
