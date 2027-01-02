import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { Cell } from './citysigns';
import type { KitUniforms } from './citykit';
import { patchLit, type LitUniforms } from './lit';

/** What a triangle of street furniture is made of. */
export const Mat = { Plain: 0, Metal: 1, Cloth: 2, Painted: 3, Lightbox: 4, Neon: 5, Lamp: 6, Rail: 7, Leaf: 8, Poster: 9, Jet: 10, Flower: 11, Signal: 12,
  /** For great buildings, with `k` the size of a piece in metres: riveted plates, glazing with bars, melt under a crust (k is heat), courses of tile. */
  Plate: 20, Glaze: 21, Molten: 22, Tile: 23,
  /** A fan in its housing and a wisp of steam, each on one square picture (`sign` with WHOLE); cloth that stirs, held along its first edge. */
  Fan: 24, Steam: 25, Loose: 26, /** A glass roof from below: daylight by day, and what the lamps under it make of it by night. */ Skylight: 27 } as const;
export const WHOLE: Cell = [0, 0, 1, 1];
export type MatId = (typeof Mat)[keyof typeof Mat];

/** Growing arrays, so that a tile's worth of awnings does not become a million boxed numbers. */
class Grow<T extends Float32Array | Uint8Array | Int8Array | Uint16Array | Uint32Array> {
  n = 0;
  constructor(public a: T) {}
  room(k: number) { if (this.n + k > this.a.length) { const b = new (this.a.constructor as new (n: number) => T)(Math.max(this.a.length * 2, this.n + k)); b.set(this.a as never); this.a = b; } }
  /** What is in it. A tile's worth is handed over as it is: copying it all was most of a frame, and it is let go of once it is on the card. */
  done() { return (this.n > 40_000 ? this.a.subarray(0, this.n) : this.a.slice(0, this.n)) as T; }
}
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
/** Sizes of triangle, metres across, that a tile sorts its own into. */
const FINE = [0.4, 0.28, 0.2, 0.14, 0.1, 0.07, 0.05];
/** Metres a cloth or railing coordinate can run to. */
const SPAN = 64;

/**
 * Everything on a street that is not an upright prism: canopies, wires, statues, letters. One mesh a tile.
 * Points are given in the frame set by `at`: x along, y up, z out to the front.
 */
export class Soup {
  private pos = new Grow(new Float32Array(24576));
  private nor = new Grow(new Int8Array(32768));
  private col = new Grow(new Uint8Array(32768));
  private ink = new Grow(new Uint8Array(32768));
  private uv = new Grow(new Uint16Array(16384));
  private idx = new Grow(new Uint32Array(32768));
  private o = [0, 0, 0]; private e = [1, 0, 0]; private f = [0, 0, 1]; private u = [0, 1, 0];
  private cx = 0; private cz = 0; private by = 0; private ca = 1; private sa = 0;
  private c: [number, number, number, number] = [0, 0, 0, 0]; private i: [number, number, number, number] = [0, 0, 0, 0];
  get size() { return this.idx.n / 3; }
  /** Points so far, for finding a piece again afterwards. */
  get points() { return this.pos.n / 3; }
  /** Places that shed light on what is around them: tile metres, colour, strength, reach. */
  readonly glows: { x: number; y: number; z: number; c: Rgb; p: number; r: number; /** Height above the paving it lights, or 0 where the ground is painted lit already. */ h: number }[] = [];
  glow(x: number, y: number, z: number, c: Rgb, p: number, r: number, h = y) {
    const X = this.cx + x * this.ca - z * this.sa, Z = this.cz + x * this.sa + z * this.ca, Y = this.by + y, [a, b, d] = [0, 1, 2].map((k) => this.o[k]! + this.e[k]! * X + this.f[k]! * Z + this.u[k]! * Y);
    this.glows.push({ x: a!, y: b!, z: d!, c, p, r, h });
  }
  /** Light lying on the paving before a lit front: half as wide as `hw`, reaching `out` from the wall. */
  readonly spills: { x: number; y: number; z: number; ax: Rgb; az: Rgb; c: Rgb; p: number }[] = [];
  spill(x: number, z: number, hw: number, out: number, c: Rgb, p: number, y = 0.08) {
    const O = this.where(x, y, z), A = this.where(x + hw, y, z), B = this.where(x, y, z + out);
    this.spills.push({ x: O[0], y: O[1], z: O[2], ax: [A[0] - O[0], A[1] - O[1], A[2] - O[2]], az: [B[0] - O[0], B[1] - O[1], B[2] - O[2]], c, p });
  }
  /** Places somebody small might sit, and which way is out, in tile metres. */
  readonly perches: { at: Rgb; out: Rgb; h: number }[] = [];
  perch(x: number, y: number, z: number) { const a = this.where(x, y, z), b = this.where(x, y, z + 1); this.perches.push({ at: a, out: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h: y }); }
  private where(x: number, y: number, z: number): [number, number, number] {
    const X = this.cx + x * this.ca - z * this.sa, Z = this.cz + x * this.sa + z * this.ca, Y = this.by + y;
    return [0, 1, 2].map((k) => this.o[k]! + this.e[k]! * X + this.f[k]! * Z + this.u[k]! * Y) as [number, number, number];
  }
  /** The block everything that follows stands in: its place in the tile and its axes. */
  block(x: number, y: number, z: number, eu: ArrayLike<number>, ev: ArrayLike<number>, up: ArrayLike<number>) {
    this.o = [x, y, z];
    for (let k = 0; k < 3; k++) { this.e[k] = eu[k]!; this.f[k] = ev[k]!; this.u[k] = up[k]!; }
    this.at(0, 0, 0, 0);
  }
  at(x: number, z: number, a: number, base: number) { this.cx = x; this.cz = z; this.by = base; this.ca = Math.cos(a); this.sa = Math.sin(a); }
  /** Sets down what `f` draws so much higher up in the same frame. */ lift(y: number, f: () => void) { this.by += y; f(); this.by -= y; }
  /** Colour, second colour, and a number each material reads its own way (0 to 16). */
  use(m: MatId, c: Rgb, ink: Rgb = c, k = 1) {
    this.c = [byte(Math.sqrt(c[0])), byte(Math.sqrt(c[1])), byte(Math.sqrt(c[2])), m];
    this.i = [byte(Math.sqrt(ink[0])), byte(Math.sqrt(ink[1])), byte(Math.sqrt(ink[2])), byte(k / 16)];
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, w = 0): number {
    const X = this.cx + x * this.ca - z * this.sa, Z = this.cz + x * this.sa + z * this.ca, Y = this.by + y, NX = nx * this.ca - nz * this.sa, NZ = nx * this.sa + nz * this.ca, l = 127 / (Math.hypot(nx, ny, nz) || 1);
    const p = this.pos, n = this.nor, c = this.col, i = this.ink, t = this.uv, at = p.n / 3;
    p.room(3); n.room(4); c.room(4); i.room(4); t.room(2);
    for (let k = 0; k < 3; k++) { p.a[p.n++] = this.o[k]! + this.e[k]! * X + this.f[k]! * Z + this.u[k]! * Y; n.a[n.n++] = (this.e[k]! * NX + this.f[k]! * NZ + this.u[k]! * ny) * l; }
    n.n++;
    for (let k = 0; k < 4; k++) { c.a[c.n++] = this.c[k]!; i.a[i.n++] = this.i[k]!; }
    t.a[t.n++] = Math.max(0, Math.min(1, u)) * 65535; t.a[t.n++] = Math.max(0, Math.min(1, w)) * 65535;
    return at;
  }
  tri(a: number, b: number, c: number) { const i = this.idx; i.room(3); i.a[i.n++] = a; i.a[i.n++] = b; i.a[i.n++] = c; }
  /** Four corners in order; texture metres run along the first edge and down the second. */
  quad(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, u0 = 0, w0 = 0) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = dx - ax, vy = dy - ay, vz = dz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, lu = (u0 + Math.hypot(ux, uy, uz)) / SPAN, lv = (w0 + Math.hypot(vx, vy, vz)) / SPAN;
    const a = this.v(ax, ay, az, nx, ny, nz, u0 / SPAN, w0 / SPAN), b = this.v(bx, by, bz, nx, ny, nz, lu, w0 / SPAN), c = this.v(cx, cy, cz, nx, ny, nz, lu, lv), d = this.v(dx, dy, dz, nx, ny, nz, u0 / SPAN, lv);
    this.tri(a, b, c); this.tri(a, c, d);
  }
  /** An upright picture from the sheet, readable from its front. `turn` faces it along x instead of z. */
  sign(x: number, y: number, z: number, hw: number, hh: number, t: Cell, turn = 0) {
    const c = Math.cos(turn), s = Math.sin(turn), n = [-s, c], k = (e: number, h: number) => this.v(x - e * hw * c, y + h * hh, z - e * hw * s, n[0]!, 0, n[1]!, e < 0 ? t[0] : t[2], h < 0 ? t[1] : t[3]);
    const a = k(-1, -1), b = k(1, -1), d = k(1, 1), e = k(-1, 1);
    this.tri(a, b, d); this.tri(a, d, e);
  }
  /** Straight rod with `n` sides, thick enough to see. */
  rod(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1 = r0, n = 4) {
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const l = Math.hypot(dx, dy, dz) || 1e-6; dx /= l; dy /= l; dz /= l;
    const flat = Math.abs(dy) > 0.9, px = flat ? 1 : dz, pz = flat ? 0 : -dx, m = Math.hypot(px, pz) || 1, ex = px / m, ez = pz / m, d = ex * dx + ez * dz, x1 = ex - dx * d, y1 = -dy * d, z1 = ez - dz * d;
    const x2 = dy * z1 - dz * y1, y2 = dz * x1 - dx * z1, z2 = dx * y1 - dy * x1, at = this.pos.n / 3;
    for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * 6.2832, c = Math.cos(t), s = Math.sin(t), nx = x1 * c + x2 * s, ny = y1 * c + y2 * s, nz = z1 * c + z2 * s; this.v(ax + nx * r0, ay + ny * r0, az + nz * r0, nx, ny, nz); this.v(bx + nx * r1, by + ny * r1, bz + nz * r1, nx, ny, nz); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.tri(at + i * 2, at + j * 2, at + i * 2 + 1); this.tri(at + j * 2, at + j * 2 + 1, at + i * 2 + 1); }
  }
  /** Rods through a list of points. */
  bend(p: readonly (readonly [number, number, number])[], r0: number, r1 = r0, n = 3) { for (let i = 1; i < p.length; i++) { const a = r0 + ((r1 - r0) * (i - 1)) / (p.length - 1), b = r0 + ((r1 - r0) * i) / (p.length - 1); this.rod(...p[i - 1]!, ...p[i]!, a, b, n); } }
  /** Anything turned on a lathe: pairs of radius and height, bottom up. */
  turned(x: number, y: number, z: number, p: readonly (readonly [number, number])[], n = 8, sx = 1, sz = 1) {
    const at = this.pos.n / 3;
    for (let j = 0; j < p.length; j++) {
      const a = p[Math.max(0, j - 1)]!, b = p[Math.min(p.length - 1, j + 1)]!, ny = a[0] - b[0], nr = b[1] - a[1];
      for (let i = 0; i < n; i++) { const t = (i / n) * 6.2832, c = Math.cos(t), s = Math.sin(t); this.v(x + c * p[j]![0] * sx, y + p[j]![1], z + s * p[j]![0] * sz, c * nr, ny, s * nr, i / n, j / p.length); }
    }
    for (let j = 0; j + 1 < p.length; j++) for (let i = 0; i < n; i++) { const a = at + j * n + i, b = at + j * n + ((i + 1) % n); if (p[j]![0] > 1e-4) this.tri(a, b, a + n); if (p[j + 1]![0] > 1e-4) this.tri(b, b + n, a + n); }
  }
  /** Egg of any proportions. */
  egg(x: number, y: number, z: number, rx: number, ry: number, rz: number, n = 6, m = 4) {
    const p: [number, number][] = [];
    for (let j = 0; j <= m; j++) { const t = (j / m) * Math.PI; p.push([Math.sin(t) * rx, -Math.cos(t) * ry]); }
    const from = this.pos.n, leafy = this.c[3] === Mat.Leaf || this.c[3] === Mat.Flower;
    this.turned(x, y, z, p, n, 1, rz / rx);
    // Nothing that grows is an egg.
    if (leafy) for (let i = from; i < this.pos.n; i += 3) { const k = Math.sin(i * 1.7 + from) * 0.16 * Math.min(rx, ry); for (let j = 0; j < 3; j++) this.pos.a[i + j]! += (this.nor.a[(i / 3) * 4 + j]! / 127) * k; }
  }
  /** Little pointed bulb. */
  bulb(x: number, y: number, z: number, r: number) {
    const t = this.v(x, y + r, z, 0, 1, 0), b = this.v(x, y - r, z, 0, -1, 0), a = [0, 1, 2].map((i) => this.v(x + Math.cos(i * 2.094) * r, y, z + Math.sin(i * 2.094) * r, Math.cos(i * 2.094), 0, Math.sin(i * 2.094)));
    for (let i = 0; i < 3; i++) { this.tri(a[i]!, a[(i + 1) % 3]!, t); this.tri(a[(i + 1) % 3]!, a[i]!, b); }
  }
  /** A hanging line; calls back at even steps along it. */
  sag(ax: number, ay: number, az: number, bx: number, by: number, bz: number, drop: number, r: number, hang = 0, each?: (x: number, y: number, z: number, i: number) => void) {
    const n = Math.max(4, Math.min(10, Math.round(Math.hypot(bx - ax, bz - az) / 2.6))), P = (t: number) => [ax + (bx - ax) * t, ay + (by - ay) * t - 4 * drop * t * (1 - t), az + (bz - az) * t] as const;
    if (r > 0.02) for (let i = 0; i < n; i++) this.rod(...P(i / n), ...P((i + 1) / n), r, r, 3);
    else {
      // A wire is a slanted ribbon: nobody can see round it.
      const l = Math.hypot(bx - ax, bz - az) || 1, ox = (-(bz - az) / l) * r, oz = ((bx - ax) / l) * r, at = this.pos.n / 3;
      for (let i = 0; i <= n; i++) { const [x, y, z] = P(i / n); this.v(x + ox, y + r, z + oz, ox, r, oz); this.v(x - ox, y - r, z - oz, ox, r, oz); }
      for (let i = 0; i < n; i++) { this.tri(at + i * 2, at + i * 2 + 2, at + i * 2 + 1); this.tri(at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 3); }
    }
    if (each) for (let i = 0; i < hang; i++) each(...P((i + 0.5) / hang), i);
  }
  /** Round or many-cornered parasol: panels in two colours by turns, with a hanging edge. */
  parasol(x: number, y: number, z: number, r: number, h: number, n = 8, edge = 0.16) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, ax = Math.cos(a) * r, az = Math.sin(a) * r, bx = Math.cos(b) * r, bz = Math.sin(b) * r, u = (i % 2 ? 0.3 : 0.9) / SPAN, m = (a + b) / 2;
      const t = this.v(x, y + h, z, 0, 1, 0, u, 0), p = this.v(x + ax, y, z + az, ax * h, r, az * h, u, 0), q = this.v(x + bx, y, z + bz, bx * h, r, bz * h, u, 0);
      this.tri(t, p, q);
      if (edge) { const c = Math.cos(m), s = Math.sin(m), k = [this.v(x + ax, y, z + az, c, 0, s, u, 0), this.v(x + bx, y, z + bz, c, 0, s, u, 0), this.v(x + bx, y - edge, z + bz, c, 0, s, u, 0), this.v(x + ax, y - edge, z + az, c, 0, s, u, 0)] as const; this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]); }
    }
  }
  /** Triangles put in order of how much of the view they can fill, coarsest first, with how many there are of each: far tiles draw only the start. Lamps count for more than their size, being seen from further. */
  private steps: number[] | null = null;
  *sort(): Generator<void, void> {
    const { a, n } = this.idx, p = this.pos.a, m = this.col.a, k = FINE.length, bin = new Uint8Array(n / 3), count = new Array<number>(k + 1).fill(0);
    for (let i = 0, t = 0; i < n; i += 3, t++) {
      if ((t & 16383) === 16383) yield;
      const u = a[i]! * 3, v = a[i + 1]! * 3, w = a[i + 2]! * 3, ax = p[v]! - p[u]!, ay = p[v + 1]! - p[u + 1]!, az = p[v + 2]! - p[u + 2]!, bx = p[w]! - p[u]!, by = p[w + 1]! - p[u + 1]!, bz = p[w + 2]! - p[u + 2]!, x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, q = m[a[i]! * 4 + 3]!, s = Math.sqrt(x * x + y * y + z * z) * (q === Mat.Lamp || q === Mat.Neon ? 12 : 1);
      let b = 0; while (b < k && s < FINE[b]! * FINE[b]!) b++; bin[t] = b; count[b]!++;
    }
    yield;
    const at = [0]; for (let b = 0; b < k; b++) at.push(at[b]! + count[b]! * 3);
    const out = new Uint32Array(n), ends = at.slice(1).concat(n);
    for (let i = 0, t = 0; i < n; i += 3, t++) { if ((t & 32767) === 32767) yield; const b = bin[t]!, j = at[b]!; out[j] = a[i]!; out[j + 1] = a[i + 1]!; out[j + 2] = a[i + 2]!; at[b] = j + 3; }
    this.idx.a = out; this.steps = ends;
  }
  /** Leaves out triangles smaller than `least` metres across. */
  static fine(g: THREE.BufferGeometry, least: number) { const e = g.userData.steps as number[] | undefined; if (!e) return; let b = FINE.length; while (b > 0 && FINE[b - 1]! <= least) b--; g.setDrawRange(0, e[b]!); }
  build(radius: number): THREE.BufferGeometry | null {
    if (!this.idx.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.done(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.done(), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.done(), 4, false));
    g.setAttribute('aInk', new THREE.BufferAttribute(this.ink.done(), 4, false));
    g.setAttribute('aUv', new THREE.BufferAttribute(this.uv.done(), 2, true));
    g.setIndex(new THREE.BufferAttribute(this.idx.done(), 1)); if (this.steps) g.userData.steps = this.steps;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
    // Typed copies live on the graphics card from the first frame on.
    for (const a of [...Object.values(g.attributes), g.index!]) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = EMPTY; });
    return g;
  }
}
const EMPTY = new Float32Array(0);
/** Takes a run of points out of a finished mesh. Its numbers have gone to the card, so only that stretch is sent again, as nothing. */
export function wipe(g: THREE.BufferGeometry, from: number, to: number) {
  const a = g.getAttribute('position') as THREE.BufferAttribute;
  if (to <= from) return;
  if (a.array === EMPTY) { a.array = new Float32Array(a.count * 3); g.userData.sent = true; }
  if (g.userData.sent) a.addUpdateRange(from * 3, (to - from) * 3); else a.array.fill(0, from * 3, to * 3);
  a.needsUpdate = true;
}

const FRAG = /* glsl */ `
uniform sampler2D uDetail, uSheet; uniform vec3 uCLight; uniform float uClock; uniform vec2 uReach;
varying vec2 vST; varying vec4 vC; varying vec4 vK; varying vec3 vL; varying vec3 vFace;
vec3 sAlb, sEmit; float sRo, sMe, sUp;
void soup() {
  vec3 vp = -vViewPosition; float dist = length(vp);
  float speck = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  if (speck < smoothstep(uReach.x, uReach.y, dist)) discard;
  int m = int(vC.w + 0.5); float k = vK.w * 16.0 / 255.0; vec2 st = vST * ${SPAN}.0;
  vec3 up = normalize(vp - uPC), a = vC.rgb, ink = vK.rgb; float night = 1.0 - smoothstep(-0.05, 0.12, dot(up, uSunV));
  vec3 d = texture2D(uDetail, vL.xz * 0.37 + vL.yy * 0.29).rgb, e = texture2D(uDetail, vL.xz * 1.9 + vL.yy * 1.3).rgb;
  float grain = (0.72 + 0.56 * d.r) * (0.85 + 0.3 * e.g); sRo = 0.82; sMe = 0.0; sEmit = vec3(0.0); sAlb = a * grain; sUp = 0.0;
  vec3 street = mix(vec3(1.0, 0.62, 0.3), uCLight, 0.4) * night;
  if (m == 1) { sRo = 0.3 + 0.35 * d.r; sMe = 0.75; }
  else if (m == 2 || m == 26) {
    sAlb = mix(a, ink, step(0.5, fract(st.x / max(k, 0.05) * 0.5))) * (0.8 + 0.4 * d.r) * (0.93 + 0.07 * step(0.5, fract(dot(vL, vec3(9.0))))); sRo = 0.95;
    // Sun and lamps come through cloth.
    sEmit = sAlb * (uSunE * max(dot(up, uSunV), 0.0) * 0.022 + street * 0.3);
  }
  else if (m == 3 || m == 4 || m == 5 || m == 9) {
    // Letters have a front only: two-sided signs are two signs.
    if (dot(vFace, vViewPosition) < 0.0) discard;
    vec3 t = texture2D(uSheet, vST).rgb, orn = m == 9 ? mix(ink.gbr, vec3(0.85, 0.8, 0.7), 0.3) : mix(ink, a, 0.3);
    float tone = m == 9 ? 0.35 + 1.3 * t.b : 0.7 + 0.6 * t.b;
    sAlb = mix(mix(a * tone, orn, t.g), ink, t.r) * (1.0 - 0.97 * smoothstep(0.6, 0.85, min(t.r, t.g))); sRo = 0.5; // Letters and ornament at once is black.
    if (m == 3) { sAlb *= 0.8 + 0.3 * d.r; sRo = 0.7; sEmit = sAlb * street * 0.7 * k; }
    else if (m == 5) { sEmit = ink * smoothstep(0.25, 0.7, t.r) * k * mix(0.55, 1.0, night) + mix(ink, ink.brg, 0.5) * t.g * k * 0.5 * mix(0.4, 1.0, night); sAlb = a * 0.4 * (1.0 - t.r); }
    else { sEmit = sAlb * k * mix(0.3, 1.0 / (1.0 + 4.0 * dot(sAlb, vec3(0.33))), night); sRo = 0.25; }
  }
  else if (m == 6) { sEmit = a * k * mix(0.22, 1.0, night); sAlb = a * 0.5 + 0.2; }
  else if (m == 7) {
    vec2 g = st / vec2(k * 0.1 + 0.02, 1.0); float w = fwidth(g.x), bar = clamp((0.16 - abs(fract(g.x) - 0.5)) / max(w, 0.001) + 0.5, 0.0, 1.0);
    if (mix(bar, 0.32, smoothstep(0.4, 1.0, w)) < 0.25 + 0.5 * speck * step(0.4, w)) discard; sRo = 0.5; sMe = 0.4;
  }
  else if (m == 8 || m == 11) {
    float c = texture2D(uDetail, vL.xz * 0.55 + vL.y * 0.8).a, f = texture2D(uDetail, vL.zy * 1.7 + vL.x).a;
    if (mix(c, f, 0.55) > 0.5 + 0.3 * smoothstep(20.0, 110.0, dist)) discard;
    sAlb = a * (0.35 + 1.1 * e.r) * (0.7 + 0.6 * d.b); if (m == 11) sAlb = mix(sAlb, ink * (0.6 + 0.6 * e.g), mix(smoothstep(0.54, 0.6, texture2D(uDetail, vL.xz * 2.7 + vL.y * 1.7).g), 0.4, smoothstep(6.0, 30.0, dist))); sRo = 0.95;
  }
  else if (m == 10) {
    // Water in the air: ragged streaks falling back.
    float n = texture2D(uDetail, vec2(vST.x * 3.0 + vL.x, vST.y * 1.4 - uClock * 0.9)).a * 0.6 + texture2D(uDetail, vec2(vST.x * 7.0, vST.y * 2.6 - uClock * 1.7)).r * 0.4;
    if (n > 0.52 - 0.22 * vST.y) discard; sAlb = vec3(0.75, 0.85, 0.9); sRo = 0.15; sEmit = sAlb * street * 0.5;
  }
  else if (m == 12) { float t = fract(uClock / 24.0 + k * 0.0625 * 3.0), on = step(vST.x, t) * step(t, vST.y); sEmit = a * mix(0.06, 9.0, on); sAlb = a * 0.15; sRo = 0.3; }
  else if (m == 20) {
    vec2 g = vST * 64.0 / max(k, 0.2), id = floor(g), c = abs(fract(g) - 0.5), w = fwidth(g) + 1e-4; float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5), px = max(w.x, w.y), nr = 1.0 - smoothstep(0.08, 0.35, px);
    float seam = max(smoothstep(0.5 - 0.018 - w.x, 0.5 - 0.006, c.x), smoothstep(0.5 - 0.018 - w.y, 0.5 - 0.006, c.y)) * nr;
    vec2 rv = (fract(g * vec2(8.0)) - 0.5) / 8.0; float rivet = (1.0 - smoothstep(0.012, 0.02, length(rv))) * step(0.42, max(c.x, c.y)) * (1.0 - smoothstep(0.01, 0.04, px));
    float streak = texture2D(uDetail, vec2(vL.x + vL.z, vL.y * 0.07) * 0.21).r;
    sAlb = mix(a, ink, step(0.86, h) * nr) * grain * mix(1.0, 0.72 + 0.56 * h, nr) * (0.72 + 0.5 * streak) * (1.0 - 0.72 * seam) * (1.0 + 0.5 * rivet); sRo = 0.42 + 0.3 * d.r; sMe = 0.45;
  }
  else if (m == 21) {
    vec2 g = vST * 64.0 / max(k, 0.2), id = floor(g), c = abs(fract(g) - 0.5), w = fwidth(g) + 1e-4; float h = fract(sin(dot(id, vec2(39.3, 11.13))) * 24634.6), px = max(w.x, w.y), nr = 1.0 - smoothstep(0.15, 0.6, px);
    float bar = mix(0.16, max(smoothstep(0.455 - w.x, 0.455 + w.x, c.x), smoothstep(0.455 - w.y, 0.455 + w.y, c.y)), nr);
    sAlb = mix(a * 0.12, ink * grain, bar); sRo = mix(0.08, 0.5, bar); sMe = mix(0.0, 0.5, bar);
    sEmit = (1.0 - bar) * a * mix(vec3(0.02), mix(vec3(1.0, 0.72, 0.42), a, 0.35) * mix(1.0, 0.45 + 1.0 * h, nr) * 1.5, night);
  }
  else if (m == 22) {
    vec2 q = vec2(st.x * 0.22, st.y * 0.22 - uClock * 0.12); float n = texture2D(uDetail, q).a * 0.6 + texture2D(uDetail, q * 2.7 + vec2(uClock * 0.03, 0.0)).r * 0.4, hot = smoothstep(0.36, 0.62, n);
    sAlb = mix(ink, a * 0.3, hot); sRo = 0.6; sEmit = mix(a * a * 0.12, a, hot) * k * mix(0.75, 1.0, night);
  }
  else if (m == 23) {
    vec2 g = vST * 64.0 / max(k, 0.1); float row = floor(g.y); g.x += 0.5 * mod(row, 2.0); vec2 f = fract(g), w = fwidth(g) + 1e-4; float h = fract(sin(dot(vec2(floor(g.x), row), vec2(17.1, 61.7))) * 43758.5), nr = 1.0 - smoothstep(0.2, 0.7, max(w.x, w.y));
    float lip = smoothstep(0.62, 1.0, f.y + 0.35 * abs(f.x - 0.5)) * nr;
    sAlb = mix(a, ink, step(0.8, h) * nr) * grain * mix(1.0, 0.75 + 0.5 * h, nr) * (1.0 - 0.6 * lip); sRo = 0.55 + 0.25 * d.r;
  }
  else if (m == 24) {
    vec2 p = vST * 2.0 - 1.0; float l = length(p), w = fwidth(l) + 0.01, an = atan(p.y, p.x), hole = smoothstep(0.84 + w, 0.84 - w, l), turn = uClock * (1.5 + 4.0 * fract(k * 7.3)) + k * 9.0;
    float blade = smoothstep(-0.1, 0.1, sin(an * 4.0 + turn * 4.0 + l * 1.3)), far = smoothstep(0.05, 0.3, w), ring = step(0.86, fract(l * 6.0)) * (1.0 - far);
    sAlb = mix(a * grain, mix(vec3(0.012), a * 0.55, mix(blade, 0.4, far) * smoothstep(0.1, 0.2, l)), hole); sAlb = mix(sAlb, a * 0.8, max(ring * hole, smoothstep(0.17 + w, 0.17 - w, l))); sRo = 0.5; sMe = 0.4; sEmit = sAlb * street * 0.2;
  }
  else if (m == 25) {
    // Rises, spreads and is gone.
    vec2 q = vec2((vST.x - 0.5) * (1.3 - 0.5 * vST.y) + 0.12 * sin(vST.y * 5.0 - uClock * 0.9 + k), vST.y); float n = texture2D(uDetail, vec2(q.x * 0.9 + k, q.y * 0.55 - uClock * 0.16)).r * 0.6 + texture2D(uDetail, vec2(q.x * 2.1, q.y * 1.3 - uClock * 0.3) + k).a * 0.4;
    float body = smoothstep(0.42, 0.62, n) * smoothstep(0.5, 0.12, abs(q.x)) * smoothstep(0.0, 0.12, q.y) * smoothstep(1.0, 0.3, q.y); if (body < 0.4 + 0.45 * speck) discard;
    sAlb = vec3(0.7) * a; sRo = 1.0; sEmit = a * (uSunE * max(dot(up, uSunV), 0.0) * 0.03 + street * 0.14); return;
  }
  else if (m == 27) {
    vec2 g = vST * 64.0 / max(k, 0.2), c = abs(fract(g) - 0.5), w = fwidth(g) + 1e-4; float h = fract(sin(dot(floor(g), vec2(39.3, 11.13))) * 24634.6), nr = 1.0 - smoothstep(0.15, 0.6, max(w.x, w.y)), bar = mix(0.16, max(smoothstep(0.455 - w.x, 0.455 + w.x, c.x), smoothstep(0.455 - w.y, 0.455 + w.y, c.y)), nr);
    sAlb = mix(a * 0.2, ink * grain, bar); sRo = mix(0.2, 0.5, bar); sMe = 0.3 * bar; sEmit = (1.0 - bar) * a * mix(1.0, 0.8 + 0.4 * h, nr) * mix(vec3(1.5), vec3(0.5, 0.4, 0.28), night);
  }
  if (m < 2 || m == 20 || m == 23 || m == 7 || m == 8 || m == 11) sEmit += sAlb * street * (m > 7 ? 0.1 : 0.2);
}`;

/** One material for all of it. `near` and `far` are where it starts and finishes fading out. */
export function streetMaterial(lit: LitUniforms, kit: KitUniforms, sheet: THREE.Texture, near: number, far: number): THREE.MeshStandardMaterial {
  const mat = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), lit, {
    key: 'street', uniforms: { ...kit, uSheet: { value: sheet }, uReach: { value: new THREE.Vector2(near, far) } },
    vertPars: 'attribute vec4 aCol; attribute vec4 aInk; attribute vec2 aUv; uniform float uClock; varying vec2 vST; varying vec4 vC; varying vec4 vK; varying vec3 vL; varying vec3 vFace;',
    vertBegin: 'vST = aUv; vC = vec4(aCol.rgb * aCol.rgb / 65025.0, aCol.w); vK = vec4(aInk.rgb * aInk.rgb / 65025.0, aInk.w); vL = position; vFace = normalMatrix * normal; if (aCol.w > 25.5 && aCol.w < 26.5) { float w = min(aUv.y * 64.0, 1.6), t = uClock * 1.7 + dot(position, vec3(0.5, 0.7, 0.6)); transformed += normal * w * w * (0.05 * sin(t) + 0.03 * sin(t * 2.3 + 1.0) + 0.02); }',
    fragPars: FRAG, color: 'soup(); diffuseColor.rgb = sAlb;', rough: 'roughnessFactor = sRo;', normal: 'normal = normalize(vNormal); if (dot(normal, vViewPosition) < 0.0) normal = -normal;', emissive: 'totalEmissiveRadiance += sEmit;',
  });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMe;'); };
  return mat;
}

/** Rounds of lamplight on paving too far off to be lit in earnest. Shown at night, one mesh a tile. */
export function poolMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uNight: { value: 0 } },
    vertexShader: `varying vec2 vQ; varying vec3 vC;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vQ = position.xy; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; uniform float uNight;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
      #include <logdepthbuf_fragment>
        float f = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(vC * f * f * (0.35 + 0.65 * f) * uNight, 1.0);
      }`,
  });
}
