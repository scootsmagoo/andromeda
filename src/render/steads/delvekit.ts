import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import { Noise } from '../../core/noise';
import type { Lamp } from '../../universe/delveplan';
import type { Masonry } from '../../universe/masonry';
import { LAMPS, patchLit, type LitUniforms } from '../lit';

/**
 * What the insides of a dungeon are made of. One material does all of it, by `Kind`, and any number of lamps are worked into the corners
 * as colour and the way it comes from, so that forty torches cost what none do. Each room has a dimmer of its own.
 */
export const Kind = { Worn: 0, Block: 1, Plank: 2, Plate: 3, Tile: 4, Marble: 5, Rock: 6, Bone: 7, Glow: 8, Brick: 9, Flesh: 10, Cloth: 11, Books: 12, Grate: 13, Water: 14, Flag: 15, Slab: 16, Metal: 17, Boxes: 18, Hazard: 19 } as const;
export const ROOMS = 40;
export type Paint = readonly [kind: number, rgb: Rgb];

const UV = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), N = new THREE.Vector3(), noise = new Noise(4711);

/** Shapes into triangles, in whatever axes `at` has set. */
export class Work {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = []; g: number[] = []; r: number[] = [];
  private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []; private kind = 0; private rgb: Rgb = [0.5, 0.5, 0.5]; private glow = 0;
  /** Which room's dimmer it goes by. */ room = 0; /** Metres a face is cut into, so that light has something to land on. */ cell = 1.5; /** How far things wander from straight. */ wild = 0;
  paint(q: Paint, k = 1): this { this.kind = q[0]; this.rgb = [q[1][0] * k, q[1][1] * k, q[1][2] * k]; this.glow = q[0] === Kind.Glow ? 1 : 0; return this; }
  lit(rgb: Rgb, k = 1): this { this.kind = Kind.Glow; this.rgb = [rgb[0] * k, rgb[1] * k, rgb[2] * k]; this.glow = 1; return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1): this { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(E.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))); fn(); this.m = this.stack.pop()!; return this; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    P.set(x, y, z).applyMatrix4(this.m); N.set(nx, ny, nz).transformDirection(this.m);
    if (this.wild) { const k = this.wild, a = P.x * 0.45, b = P.y * 0.45, c = P.z * 0.45; P.x += noise.get(a, b, c) * k * 1.5 + noise.get(a * 3, b * 3, c * 3) * k * 0.5; P.y += noise.get(a + 31, b, c) * k * 1.1; P.z += noise.get(a, b + 47, c) * k * 1.5 + noise.get(a * 3, b * 3 + 9, c * 3) * k * 0.5; }
    this.p.push(P.x, P.y, P.z); this.n.push(N.x, N.y, N.z); this.u.push(u, v); this.c.push(this.rgb[0], this.rgb[1], this.rgb[2], this.kind); this.g.push(this.glow); this.r.push(this.room); return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  /** A flat face from `o` along `a` and `b`, which are edges; its front is a × b. Measured in metres, from `u0`, `v0`. */
  face(o: readonly number[], a: readonly number[], b: readonly number[], u0 = 0, v0 = 0, cell = this.cell) {
    const la = Math.hypot(a[0]!, a[1]!, a[2]!), lb = Math.hypot(b[0]!, b[1]!, b[2]!); if (la < 1e-4 || lb < 1e-4) return; UV.set(a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!).normalize();
    const nx = UV.x, ny = UV.y, nz = UV.z, turn = this.kind === Kind.Plank && lb > la * 1.6, I = Math.max(1, Math.round(la / cell)), J = Math.max(1, Math.round(lb / cell)), s = this.p.length / 3;
    for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) { const p = i / I, q = j / J; this.vert(o[0]! + a[0]! * p + b[0]! * q, o[1]! + a[1]! * p + b[1]! * q, o[2]! + a[2]! * p + b[2]! * q, nx, ny, nz, turn ? v0 + lb * q : u0 + la * p, turn ? u0 + la * p : v0 + lb * q); }
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) { const k = s + j * (I + 1) + i; this.i.push(k, k + 1, k + I + 2, k, k + I + 2, k + I + 1); }
  }
  /** A box about its middle. `f`: which faces, +x -x +y -y +z -z from bit 0. `bev`: corners taken off. */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, bev = 0, f = 63) {
    const e = Math.min(bev, hx * 0.45, hy * 0.45, hz * 0.45), X = hx - e, Y = hy - e, Z = hz - e, c = this.cell, u = x * 0.37, v = y - hy;
    if (f & 1) this.face([x + hx, y - Y, z + Z], [0, 0, -2 * Z], [0, 2 * Y, 0], -z - Z, v, c); if (f & 2) this.face([x - hx, y - Y, z - Z], [0, 0, 2 * Z], [0, 2 * Y, 0], z - Z, v, c);
    if (f & 4) this.face([x - X, y + hy, z + Z], [2 * X, 0, 0], [0, 0, -2 * Z], x - X, -z - Z, c); if (f & 8) this.face([x - X, y - hy, z - Z], [2 * X, 0, 0], [0, 0, 2 * Z], x - X, z - Z, c);
    if (f & 16) this.face([x - X, y - Y, z + hz], [2 * X, 0, 0], [0, 2 * Y, 0], x - X, v, c); if (f & 32) this.face([x + X, y - Y, z - hz], [-2 * X, 0, 0], [0, 2 * Y, 0], -x - X, v, c);
    if (e <= 0.001) return; void u; const S = [-1, 1] as const;
    // The corners that catch the light.
    for (const a of S) for (const b of S) {
      const q = Math.SQRT1_2, strip = (p: number[], r: number[], n: number[]) => { const l = Math.hypot(r[0]! - p[0]!, r[1]! - p[1]!, r[2]! - p[2]!); void l; return [p, r, n] as const; }; void strip;
      this.edge([x + a * hx, y + b * Y, z - Z], [x + a * X, y + b * hy, z - Z], [0, 0, 2 * Z], [a * q, b * q, 0]); this.edge([x - X, y + a * hy, z + b * Z], [x - X, y + a * Y, z + b * hz], [2 * X, 0, 0], [0, a * q, b * q]); this.edge([x + a * hx, y - Y, z + b * Z], [x + a * X, y - Y, z + b * hz], [0, 2 * Y, 0], [a * q, 0, b * q]);
    }
  }
  private edge(a: number[], b: number[], l: number[], n: number[]) { const d = Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!), L = l[0]! + l[1]! + l[2]!, A = this.vert(a[0]!, a[1]!, a[2]!, n[0]!, n[1]!, n[2]!, 0, 0), B = this.vert(b[0]!, b[1]!, b[2]!, n[0]!, n[1]!, n[2]!, d, 0), C = this.vert(b[0]! + l[0]!, b[1]! + l[1]!, b[2]! + l[2]!, n[0]!, n[1]!, n[2]!, d, L), D = this.vert(a[0]! + l[0]!, a[1]! + l[1]!, a[2]! + l[2]!, n[0]!, n[1]!, n[2]!, 0, L); const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, cx = uy * l[2]! - uz * l[1]!, cy = uz * l[0]! - ux * l[2]!, cz = ux * l[1]! - uy * l[0]!; if (cx * n[0]! + cy * n[1]! + cz * n[2]! > 0) this.i.push(A, B, C, A, C, D); else this.i.push(A, C, B, A, D, C); }
  /** Something turned on a lathe, standing on `y`: radius and height, pairs, from the bottom. */
  turn(x: number, y: number, z: number, prof: readonly (readonly [number, number])[], n = 12, arc = Math.PI * 2, from = 0) {
    let run = 0; for (let j = 0; j + 1 < prof.length; j++) { const [r0, h0] = prof[j]!, [r1, h1] = prof[j + 1]!, l = Math.hypot(r1 - r0, h1 - h0) || 1e-6, nr = (h1 - h0) / l, ny = (r0 - r1) / l, s = this.p.length / 3; for (let i = 0; i <= n; i++) { const a = from + (i / n) * arc, c = Math.cos(a), q = Math.sin(a), w = a * Math.max(r0, r1, 0.2); this.vert(x + c * r0, y + h0, z + q * r0, c * nr, ny, q * nr, w, run); this.vert(x + c * r1, y + h1, z + q * r1, c * nr, ny, q * nr, w, run + l); } run += l; for (let i = 0; i < n; i++) { const k = s + i * 2; this.i.push(k, k + 1, k + 3, k, k + 3, k + 2); } }
  }
  rod(x: number, y: number, z: number, r: number, h: number, n = 10, r1 = r) { this.turn(x, y, z, [[0, 0], [r, 0], [r1, h], [0, h]], n); }
  ball(x: number, y: number, z: number, r: number, n = 10, sy = 1) { const m = Math.max(4, n >> 1), prof = Array.from({ length: m + 1 }, (_, i) => [Math.sin((i / m) * Math.PI) * r, -Math.cos((i / m) * Math.PI) * r * sy] as const); this.turn(x, y, z, prof, n); }
  /** Part of a ring in the plane of x and y, `w` thick and `d` deep. */
  arch(x: number, y: number, z: number, R: number, w: number, d: number, a0 = 0, a1 = Math.PI, n = 14) {
    for (let i = 0; i < n; i++) { const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n, k = [[Math.cos(p), Math.sin(p)], [Math.cos(q), Math.sin(q)]] as const, v = (r: number, e: number, s: number, nx: number, ny: number, nz: number) => this.vert(x + k[e]![0] * r, y + k[e]![1] * r, z + s * d, nx, ny, nz, (e ? q : p) * R, r - R + s * d); const o = R + w;
      for (const s of [1, -1]) { const a = v(R, 0, s, 0, 0, s), b = v(o, 0, s, 0, 0, s), c = v(o, 1, s, 0, 0, s), e = v(R, 1, s, 0, 0, s); if (s > 0) this.i.push(a, b, c, a, c, e); else this.i.push(a, c, b, a, e, c); }
      for (const [r, s] of [[R, -1], [o, 1]] as const) { const a = v(r, 0, -1, k[0][0] * s, k[0][1] * s, 0), b = v(r, 0, 1, k[0][0] * s, k[0][1] * s, 0), c = v(r, 1, 1, k[1][0] * s, k[1][1] * s, 0), e = v(r, 1, -1, k[1][0] * s, k[1][1] * s, 0); if (s > 0) this.i.push(a, c, b, a, e, c); else this.i.push(a, b, c, a, c, e); } }
  }
  ring(x: number, y: number, z: number, R: number, r: number, n = 18, m = 6) { const s = this.p.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (i / n) * Math.PI * 2, b = (j / m) * Math.PI * 2, c = Math.cos(b), q = Math.sin(b); this.vert(x + Math.cos(a) * (R + c * r), y + Math.sin(a) * (R + c * r), z + q * r, Math.cos(a) * c, Math.sin(a) * c, q, a * R, b * r); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = s + i * (m + 1) + j; this.i.push(k, k + m + 1, k + m + 2, k, k + m + 2, k + 1); } }
  /** A limb from one point to another. */
  limb(a: readonly [number, number, number], b: readonly [number, number, number], r0: number, r1 = r0, n = 8) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); if (l < 1e-4) return; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)); this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1))); this.turn(0, 0, 0, [[0, -r0 * 0.5], [r0, 0], [r1, l], [0, l + r1 * 0.5]], n); this.m = this.stack.pop()!; }
  get size() { return this.p.length / 3; }
  /** With what light has been worked out for it, if any: seven numbers and a dimmer a corner. */
  build(L?: { l: Float32Array; d: Float32Array }): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.size, f = (k: string, a: number[] | Float32Array, w: number) => g.setAttribute(k, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), w)); f('position', this.p, 3); f('normal', this.n, 3); f('aUv', this.u, 2); f('aC', this.c, 4); const l = L?.l ?? new Float32Array(n * 4).fill(1), d = L?.d ?? new Float32Array(n * 4); if (!L) for (let i = 0; i < n; i++) { l[i * 4] = l[i * 4 + 1] = l[i * 4 + 2] = 0; d[i * 4 + 3] = this.r[i]!; } f('aL', l, 4); f('aD', d, 4); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}

/** Light from every lamp near by onto some points. `shade` asks the walls. */
export class Bake {
  private from = new THREE.Vector3(); private dir = new THREE.Vector3();
  constructor(private lamps: readonly (Lamp & { rgb: Rgb })[], private stone: Masonry | null, private ambient: Rgb) {}
  near(x: number, y: number, z: number, r: number) { return this.lamps.filter((l) => Math.hypot(l.x - x, l.y - y, l.z - z) < l.r + r); }
  point(L: readonly (Lamp & { rgb: Rgb })[], x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: boolean, l: Float32Array, d: Float32Array, i: number, room: number) {
    let r = this.ambient[0], g = this.ambient[1], b = this.ambient[2], dx = 0, dy = 0, dz = 0, sum = 0; const S = this.stone, f = this.from.set(x + nx * 0.09, y + ny * 0.09, z + nz * 0.09), q = this.dir;
    for (const a of L) {
      q.set(a.x - f.x, a.y - f.y, a.z - f.z); const e = q.length(); if (e >= a.r || e < 1e-3) continue; q.divideScalar(e); const c = q.x * nx + q.y * ny + q.z * nz, fall = 1 - e / a.r; let k = (a.p * fall * fall * (0.1 + 0.9 * Math.max(0, c * 0.86 + 0.14))) / (1 + e * e * 0.13); if (k < 0.004) continue;
      if (shade && S && e > 0.7 && S.ray(f, q, e - 0.55)) k *= 0.09;
      r += a.rgb[0] * k; g += a.rgb[1] * k; b += a.rgb[2] * k; const w = k * (a.rgb[0] + a.rgb[1] + a.rgb[2]); sum += w; dx += q.x * w; dy += q.y * w; dz += q.z * w;
    }
    let ao = 1; if (shade && S) { const ax = Math.abs(ny) > 0.7 ? 1 : 0, ay = ax ? 0 : 1; let tx = ay * nz, ty = -ax * nz, tz = ax * ny - ay * nx; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; for (const [u, v] of AROUND) if (S.blocked(x + nx * 0.28 + tx * u + bx * v, y + ny * 0.28 + ty * u + by * v, z + nz * 0.28 + tz * u + bz * v, 0)) ao -= 0.15; }
    const o = i * 4; l[o] = r; l[o + 1] = g; l[o + 2] = b; l[o + 3] = ao; if (sum > 0) { d[o] = dx / sum; d[o + 1] = dy / sum; d[o + 2] = dz / sum; } else d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = room;
  }
}
const AROUND = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const;

export interface DelveUniforms { [k: string]: THREE.IUniform; uTime: { value: number }; uRoom: { value: Float32Array }; uHaze: { value: THREE.Vector4 }; uSelf: { value: THREE.Vector4 } }
export const delveUniforms = (detail: THREE.Texture): DelveUniforms => ({ uDetail: { value: detail }, uTime: { value: 0 }, uRoom: { value: new Float32Array(ROOMS).fill(1) }, uHaze: { value: new THREE.Vector4(0, 0, 0, 0.02) }, uSelf: { value: new THREE.Vector4(1, 1, 1, 0) } });
/** The room's own light with lamps of its own, for what moves: fires, sparks, whatever is thrown. The ones that stand still are in the walls already. */
export const ownLamps = (lit: LitUniforms): LitUniforms => ({ ...lit, uLampN: { value: 0 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) } });

export function delveMaterial(lit: LitUniforms, u: DelveUniforms): THREE.MeshStandardMaterial {
  const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), lit, {
    key: 'delve', uniforms: u,
    vertPars: `attribute vec2 aUv; attribute vec4 aC, aL, aD; varying vec2 vU; varying vec4 vC; varying vec4 vL; varying vec3 vD; uniform float uRoom[${ROOMS}]; flat varying float vK;`,
    vertBegin: `vU = aUv; vC = aC; vK = aC.w; vL = vec4(aL.rgb * uRoom[int(aD.w + 0.5)], aL.a); vD = normalMatrix * aD.xyz;`,
    fragPars: `varying vec2 vU; varying vec4 vC; varying vec4 vL; varying vec3 vD; flat varying float vK; uniform sampler2D uDetail; uniform float uTime; uniform vec4 uHaze, uSelf; float gH, gG, gGlow; vec3 gFlat;
      vec2 cellOf(vec2 p, vec2 s, float off, out vec2 f) { p /= s; p.x += off * mod(floor(p.y), 2.0); vec2 c = floor(p); f = (p - c) * s; f = min(f, s - f); return c; }
      float pick(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5); }`,
    color: `{
      vec2 p = vU, f; float far = length(vViewPosition), near = 1.0 - smoothstep(10.0, 34.0, far); vec4 d0 = texture2D(uDetail, p / 1.7), d1 = texture2D(uDetail, p / 7.3); float k = vK + 0.5, h = d0.r - 0.5, w = d1.r - 0.5, px = max(0.006, far * 0.0016), fw = max(length(dFdx(p)), length(dFdy(p))), fine = smoothstep(0.014, 0.05, fw); vec3 c = vC.rgb; gG = 0.12; gH = h * 0.02; gGlow = 0.0;
      if (k < 1.0) c *= 1.0 + 0.45 * h + 0.5 * w;
      else if (k < 2.0) { vec2 q = cellOf(p, vec2(1.5, 0.75), 0.5, f); float e = smoothstep(0.012, 0.05 + px, min(f.x, f.y)), r = pick(q); c *= (0.78 + 0.44 * r) * (1.0 + 0.5 * h + 0.4 * w) * mix(0.42, 1.0, e); gH += e * 0.035 + r * 0.01; }
      else if (k < 3.0) { vec2 q = cellOf(p, vec2(3.4, 0.24), 0.37, f); float e = smoothstep(0.003, 0.014 + px, f.y) * smoothstep(0.0, 0.012 + px, f.x), g = texture2D(uDetail, vec2(p.x * 0.11, p.y * 1.9) + pick(q)).r - 0.5; c *= (0.72 + 0.5 * pick(q)) * (1.0 + 0.9 * g) * mix(0.35, 1.0, e); gH = e * 0.014 + g * 0.012; }
      else if (k < 4.0) { vec2 q = cellOf(p, vec2(2.2, 1.3), 0.0, f); float e = smoothstep(0.004, 0.016 + px, min(f.x, f.y)); vec2 v = mod(p, vec2(0.55, 0.433)) - vec2(0.275, 0.2165); float riv = min(f.x, f.y) < 0.13 ? smoothstep(0.035, 0.02, length(v)) : 0.0, rust = smoothstep(0.05, 0.3, w + h * 0.4 - 0.05 * f.y); c *= (0.84 + 0.3 * pick(q)) * (1.0 + 0.35 * h) * mix(0.35, 1.0, e); c = mix(c, vec3(0.16, 0.06, 0.022), rust * 0.72); gG = mix(0.6, 0.1, rust); gH = e * 0.012 + riv * 0.018 * near + h * 0.006; }
      else if (k < 5.0) { vec2 q = cellOf(p, vec2(0.3, 0.15), 0.5, f); float e = smoothstep(0.002, 0.007 + px, min(f.x, f.y)), r = pick(q), crack = step(0.965, r); c *= mix(vec3(0.84), (0.84 + 0.28 * r) * mix(vec3(0.3, 0.28, 0.24), vec3(1.0), e), (1.0 - smoothstep(9.0, 24.0, far)) * (1.0 - fine)) * (1.0 - 0.6 * crack * (1.0 - fine)); c *= 1.0 - 0.5 * smoothstep(0.0, 0.28, w) ; gG = 0.9 * mix(e * (1.0 - crack), 0.8, fine); gH = (e * 0.006 + r * 0.003) * (1.0 - fine); }
      else if (k < 6.0) { float v = abs(texture2D(uDetail, p / 5.1 + d1.gb * 0.16).r - 0.5), v2 = abs(d1.g - 0.5); c = mix(c * 0.5, c, smoothstep(0.0, 0.05, v)) * (1.0 + 0.3 * w); c += vec3(0.5, 0.33, 0.1) * smoothstep(0.016, 0.0, v2) * 0.35; vec2 q = cellOf(p, vec2(2.4), 0.0, f); float e = smoothstep(0.002, 0.008 + px, min(f.x, f.y)); c *= mix(0.45, 1.0, e) * (0.93 + 0.14 * pick(q)); gG = 0.95; gH = e * 0.004; }
      else if (k < 7.0) { vec4 d2 = texture2D(uDetail, p / 3.1); float s = d2.r - 0.5; c *= 1.0 + 0.8 * s + 0.6 * h + 0.5 * w; c = mix(c, c * vec3(1.25, 0.95, 0.7), smoothstep(0.0, 0.3, w)); gH = s * 0.3 + h * 0.07; gG = 0.2; }
      else if (k < 8.0) { c *= 1.0 + 0.5 * h + 0.4 * w; gH = h * 0.02; gG = 0.25; }
      else if (k < 9.0) { gGlow = 1.0; }
      else if (k < 10.0) { vec2 q = cellOf(p, vec2(0.27, 0.09), 0.5, f); float e = smoothstep(0.003, 0.011 + px, min(f.x, f.y)); c *= mix(0.9, (0.66 + 0.6 * pick(q)) * mix(0.5, 1.0, e), (1.0 - smoothstep(5.0, 17.0, far)) * (1.0 - fine)) * (1.0 + 0.4 * h + 0.5 * w); gH = e * 0.011 * (1.0 - fine) + h * 0.01 * (1.0 - fine); }
      else if (k < 11.0) { float s = texture2D(uDetail, p / 2.3 + vec2(0.0, sin(uTime * 0.7 + p.x) * 0.006)).r, v = smoothstep(0.1, 0.0, abs(d1.r - 0.5)); c = mix(c, c * vec3(1.7, 0.5, 0.55), v * 0.8) * (0.7 + 0.7 * s); gH = s * 0.11 + v * 0.05 * (1.0 + 0.5 * sin(uTime * 1.6 + d1.r * 9.0)); gG = 0.95; }
      else if (k < 12.0) { float wv = sin(p.x * 420.0) * sin(p.y * 420.0); c *= 1.0 + 0.3 * h + 0.2 * w + 0.1 * wv * smoothstep(5.0, 1.0, far); gG = 0.0; gH = h * 0.008; }
      else if (k < 13.0) { float row = floor(p.y / 0.42), y = fract(p.y / 0.42) * 0.42, x = p.x / 0.062 + pick(vec2(row, 3.0)) * 9.0; float b = floor(x), fx = fract(x), r = pick(vec2(b, row)), t = 0.27 + 0.1 * r; vec3 hue = r < 0.3 ? vec3(0.16, 0.03, 0.02) : r < 0.52 ? vec3(0.03, 0.07, 0.04) : r < 0.74 ? vec3(0.17, 0.1, 0.035) : r < 0.9 ? vec3(0.025, 0.04, 0.09) : vec3(0.3, 0.26, 0.18); float in1 = step(y, t) * smoothstep(0.0, 0.16, fx) * smoothstep(1.0, 0.84, fx); c = y > 0.385 ? c : mix(vec3(0.004), hue * (1.0 + 0.6 * h) + vec3(0.3, 0.2, 0.06) * step(abs(y - t * 0.72), 0.008) * step(0.4, pick(vec2(b, row + 7.0))), in1); gH = (y > 0.385 ? 0.05 : in1 * 0.03 * (0.5 + r)) * near; gG = 0.2; }
      else if (k < 14.0) { vec2 v = abs(fract(p / vec2(0.09, 0.32)) - 0.5); float hole = smoothstep(0.34, 0.28, v.x) * smoothstep(0.45, 0.41, v.y) * near; c = mix(c * (1.0 + 0.5 * h), vec3(0.004), hole); gG = 0.5 * (1.0 - hole); gH = -hole * 0.01; }
      else if (k < 15.0) { vec2 q = p * 0.16; float a = texture2D(uDetail, q + uTime * vec2(0.011, 0.007)).r, b = texture2D(uDetail, q * 1.7 - uTime * vec2(0.009, 0.013)).r; gH = (a + b) * 0.1; c *= 0.8 + 0.5 * a; gG = 1.6; }
      else if (k < 16.0) { vec2 q = cellOf(p + d1.gb * 0.06, vec2(1.3, 1.05), 0.43, f); float e = smoothstep(0.006, 0.03 + px, min(f.x, f.y)), r = pick(q); c *= (0.72 + 0.5 * r) * (1.0 + 0.45 * h + 0.5 * w) * mix(0.35, 1.0, e); gH = e * 0.02 + r * 0.012 + h * 0.012; gG = 0.3; }
      else if (k < 17.0) { vec2 q = cellOf(p, vec2(2.4, 1.6), 0.0, f); float e = smoothstep(0.004, 0.012 + px, min(f.x, f.y)), hole = smoothstep(0.03, 0.022, length(f - vec2(0.42, 0.4))), run = smoothstep(0.1, 0.5, texture2D(uDetail, vec2(p.x * 0.5, p.y * 0.05)).r - 0.3); c *= (0.9 + 0.16 * pick(q)) * (1.0 + 0.25 * h + 0.35 * w) * mix(0.5, 1.0, e) * (1.0 - 0.7 * hole) * (1.0 - 0.3 * run); gH = e * 0.008 - hole * 0.03; }
      else if (k < 18.0) { float s = texture2D(uDetail, vec2(p.x * 2.6, p.y * 0.09)).r - 0.5; c *= (0.72 + 0.3 * smoothstep(-0.25, 0.2, w)) * (1.0 + 0.4 * s + 0.7 * h); gG = 0.85; gH = s * 0.003 + h * 0.005; }
      else if (k < 19.0) { vec2 q = cellOf(p, vec2(0.52, 0.34), 0.0, f); float e = smoothstep(0.006, 0.02 + px, min(f.x, f.y)), r = pick(q); vec2 m = mod(p, vec2(0.52, 0.34)) - vec2(0.26, 0.17); float knob = smoothstep(0.045, 0.032, length(m - vec2(0.13, 0.0))), plate = step(abs(m.x + 0.1), 0.08) * step(abs(m.y), 0.035), shut = step(0.04, r); c *= (0.75 + 0.4 * r) * (1.0 + 0.3 * h) * mix(0.25, 1.0, e) * mix(0.08, 1.0, shut); c = mix(c, vec3(0.55, 0.35, 0.1), max(knob, plate * 0.7) * shut); gH = e * 0.012 * shut + knob * 0.02; gG = 0.7 * shut; }
      else { float s = step(0.5, fract((p.x + p.y) / 0.62)); c = mix(vec3(0.02), c, s) * (1.0 + 0.5 * h + 0.7 * min(w, 0.1)); gG = 0.3; }
      diffuseColor.rgb = max(c, vec3(0.0)) * uSelf.rgb; }`,
    normal: `{ gFlat = normal; vec3 X = dFdx(vViewPosition), Y = dFdy(vViewPosition); float hx = dFdx(gH), hy = dFdy(gH); vec3 R1 = cross(Y, normal), R2 = cross(normal, X); float det = dot(X, R1), fade = 1.0 - smoothstep(16.0, 42.0, length(vViewPosition)); vec3 g = sign(det) * (hx * R1 + hy * R2) * fade; vec3 q = abs(det) * normal + g; if (dot(q, q) > 1e-18) { q = normalize(q); normal = dot(q, gFlat) > 0.05 ? q : gFlat; } }`,
    rough: 'roughnessFactor = clamp(0.95 - 0.6 * gG, 0.16, 1.0);',
    emissive: `{ float dl = length(vD); vec3 D = dl > 1e-3 ? vD / dl : gFlat; float on = max(0.0, dot(normal, D)), off = max(0.0, dot(gFlat, D)), turn = clamp((0.3 + on) / (0.3 + off), 0.25, 2.2); vec3 L = max(vL.rgb, vec3(0.0)) * mix(1.0, turn, clamp(dl * 1.3, 0.0, 1.0)) * clamp(vL.a, 0.0, 1.0);
      vec3 H = normalize(D + normalize(vViewPosition) + vec3(1e-5)); float s = pow(max(0.0, dot(normal, H)), 6.0 + 46.0 * min(1.0, gG)) * gG * gG * dl;
      totalEmissiveRadiance += gGlow > 0.5 ? diffuseColor.rgb * max(0.06, vL.a > 1.5 ? 1.0 : 1.0) : diffuseColor.rgb * L + L * s * 0.55; if (gGlow > 0.5) diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance += uSelf.a * vec3(0.9, 0.3, 0.12); }`,
  });
  // Air with something in it, over everything else.
  const base = m.onBeforeCompile; m.onBeforeCompile = function (s, r) { base.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ float a = 1.0 - exp(-length(vViewPosition) * uHaze.w); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze.rgb, clamp(a, 0.0, 0.92)); }').replace('#include <common>', '#include <common>'); }; return m;
}
export const grey = (c: Rgb, k: number): Rgb => [clamp(c[0] * k, 0, 9), clamp(c[1] * k, 0, 9), clamp(c[2] * k, 0, 9)];
