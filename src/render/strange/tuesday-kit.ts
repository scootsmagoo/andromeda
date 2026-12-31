import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { patchLit, type LitUniforms } from '../lit';

/**
 * A small workshop for things that have to come to pieces. Every solid made with it belongs to a piece, and one number sends all the
 * pieces off and brings them home again: the drawing is a function of that number and nothing else, so it plays either way.
 */
export type P3 = readonly [number, number, number];
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), one = v(1, 1, 1);
/** What a thing is made of. The shader knows them by number. */
export const STUFF = { paint: 0, brass: 1, wood: 2, tile: 3, paper: 4, glow: 5, cloth: 6, leaf: 7, plate: 8, stone: 9, panes: 10, bulb: 11 } as const;
export type Stuff = keyof typeof STUFF;

export class Smith {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; w: number[] = []; i: number[] = [];
  private m = new THREE.Matrix4(); private nm = new THREE.Matrix3(); private col: Rgb = [0.5, 0.5, 0.5]; private kind = 0; private lot = 0; private held = 0;
  /** Finer or coarser curves. */
  constructor(readonly fine = 1) {}
  get count() { return this.p.length / 3; }
  of(kind: Stuff, c: Rgb): this { this.kind = STUFF[kind]; this.col = c; return this; }
  /** Everything made in here stays in one piece. */
  piece(fn: () => void) { this.part(); this.held++; fn(); this.held--; this.part(); }
  private part() { if (!this.held) this.lot++; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1) { const was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), one.clone().multiplyScalar(s))); this.nm.getNormalMatrix(this.m); fn(); this.m = was; this.nm.getNormalMatrix(was); }
  toward(a: P3, b: P3, fn: (l: number) => void) { const d = v(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(...a), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.divideScalar(l || 1)), one)); this.nm.getNormalMatrix(this.m); fn(l); this.m = was; this.nm.getNormalMatrix(was); }
  vert(q: THREE.Vector3, n: THREE.Vector3): number { const a = q.clone().applyMatrix4(this.m), b = n.clone().applyMatrix3(this.nm).normalize(); this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.c.push(...this.col); this.k.push(this.kind); this.w.push(this.lot); return this.p.length / 3 - 1; }
  /** Four corners, anticlockwise from outside. */
  quad(a: P3, b: P3, c: P3, d: P3, step = 1.6) {
    this.part(); const A = v(...a), B = v(...b), C = v(...c), D = v(...d), nu = Math.max(1, Math.min(24, Math.ceil(Math.max(A.distanceTo(B), D.distanceTo(C)) / step))), nv = Math.max(1, Math.min(24, Math.ceil(Math.max(A.distanceTo(D), B.distanceTo(C)) / step))), n = B.clone().sub(A).cross(D.clone().sub(A)); if (n.lengthSq() < 1e-10) n.copy(C).sub(B).cross(D.clone().sub(C)); n.normalize(); const at = this.count, p = v(), q = v();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.lerpVectors(A, B, i / nu); q.lerpVectors(D, C, i / nu); this.vert(p.lerp(q, j / nv), n); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = at + j * (nu + 1) + i; this.i.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1); }
  }
  hexa(q: readonly P3[], step = 1.6) { const [a, b, c, d, e, f, g, h] = q as [P3, P3, P3, P3, P3, P3, P3, P3]; this.part(); this.held++; this.quad(a, b, f, e, step); this.quad(b, c, g, f, step); this.quad(c, d, h, g, step); this.quad(d, a, e, h, step); this.quad(e, f, g, h, step); this.quad(d, c, b, a, step); this.held--; }
  /** Middle of the foot of it, then how wide, high and deep. */
  box(x: number, y: number, z: number, w: number, h: number, l: number, step = 1.6) { const a = x - w / 2, b = x + w / 2, c = z - l / 2, d = z + l / 2, e = y + h; this.hexa([[a, y, d], [b, y, d], [b, y, c], [a, y, c], [a, e, d], [b, e, d], [b, e, c], [a, e, c]], step); }
  bar(a: P3, b: P3, w: number, l = w) { this.toward(a, b, (h) => this.box(0, 0, 0, w, h, l, 2)); }
  /** Radius and height, turned about y. */
  lathe(prof: readonly (readonly [number, number])[], n = 12, a0 = 0, a1 = TAU) {
    this.part(); n = Math.max(3, Math.round(n * this.fine));
    for (let i = 0; i + 1 < prof.length; i++) { const [r0, h0] = prof[i]!, [r1, h1] = prof[i + 1]!, l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = -(r1 - r0) / l, at = this.count; for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, c = Math.cos(a), s = Math.sin(a); this.vert(v(c * r0, h0, s * r0), v(c * nr, ny, s * nr)); this.vert(v(c * r1, h1, s * r1), v(c * nr, ny, s * nr)); } for (let j = 0; j < n; j++) { const o = at + j * 2; this.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
  }
  rod(a: P3, b: P3, r: number, r2 = r, n = 7) { this.toward(a, b, (l) => { const s = Math.max(1, Math.ceil(l / 2)), p: [number, number][] = Array.from({ length: s + 1 }, (_, i) => [r + ((r2 - r) * i) / s, (l * i) / s]); this.lathe([[0.001, 0], ...p, [0.001, l]], n); }); }
  ball(x: number, y: number, z: number, r: number, n = 12, sq = 1) { const m = Math.max(4, n >> 1); this.at(x, y, z, () => this.lathe(Array.from({ length: m + 1 }, (_, i): [number, number] => [Math.sin((i / m) * Math.PI) * r + 1e-4, -Math.cos((i / m) * Math.PI) * r * sq]), n)); }
  /** A ring lying in the xz plane: how far out, how thick. */
  hoop(x: number, y: number, z: number, R: number, r: number, n = 24, m = 6, a0 = 0, a1 = TAU) {
    this.part(); this.at(x, y, z, () => { const at = this.count; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const a = a0 + ((a1 - a0) * j) / n, b = (i / m) * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); this.vert(v(ca * (R + r * cb), r * sb, sa * (R + r * cb)), v(ca * cb, sb, sa * cb)); } for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const o = at + j * (m + 1) + i, e = o + m + 1; this.i.push(o, o + 1, e, e, o + 1, e + 1); } });
  }
  /**
   * `bend` takes a finished place and the way it faces to where they really are. `shade` is how much light gets to each corner.
   * The pattern on a surface goes by metres along it as it was before bending.
   */
  build(shade?: Float32Array | null, bend?: (p: THREE.Vector3, n: THREE.Vector3) => void): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.count, P = new Float32Array(this.p), N = new Float32Array(this.n), uv = new Float32Array(n * 2), sk = new Float32Array(n * 2), mid = new Map<number, [number, number, number, number]>(), ch = new Float32Array(n * 4), a = v(), b = v();
    for (let i = 0; i < n; i++) {
      const o = i * 3, x = P[o]!, y = P[o + 1]!, z = P[o + 2]!, nx = Math.abs(N[o]!), ny = Math.abs(N[o + 1]!), nz = Math.abs(N[o + 2]!);
      uv[i * 2] = ny > 0.7 ? x : nx > nz ? z : x; uv[i * 2 + 1] = ny > 0.7 ? z : y; sk[i * 2] = this.k[i]!; sk[i * 2 + 1] = shade?.[i] ?? 1;
      if (bend) { bend(a.set(x, y, z), b.set(N[o]!, N[o + 1]!, N[o + 2]!)); P.set([a.x, a.y, a.z], o); N.set([b.x, b.y, b.z], o); }
      const l = this.w[i]!; let q = mid.get(l); if (!q) mid.set(l, (q = [0, 0, 0, 0])); q[0] += P[o]!; q[1] += P[o + 1]!; q[2] += P[o + 2]!; q[3]++;
    }
    for (let i = 0; i < n; i++) { const l = this.w[i]!, q = mid.get(l)!, s = Math.sin(l * 12.9898) * 43758.5453; ch.set([q[0] / q[3], q[1] / q[3], q[2] / q[3], s - Math.floor(s)], i * 4); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aSk', new THREE.BufferAttribute(sk, 2)); g.setAttribute('aCh', new THREE.BufferAttribute(ch, 4)); g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

/** How far to the first box along a ray. Boxes are six numbers: least and most of x, y, z. */
export function rayBoxes(B: readonly number[][], x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) {
  let best = max; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (const b of B) { const x0 = (b[0]! - x) * ix, x1 = (b[1]! - x) * ix, y0 = (b[2]! - y) * iy, y1 = (b[3]! - y) * iy, z0 = (b[4]! - z) * iz, z1 = (b[5]! - z) * iz, n = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), f = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (f > 0 && n < f && n < best) best = Math.max(0, n); }
  return best;
}
const AWAY: P3[] = [[0, 1, 0], [0.7, 0.65, 0.25], [-0.7, 0.65, -0.25], [0.2, 0.5, -0.84], [-0.25, 0.6, 0.76], [0.1, 0.25, -0.96]];
/** How open each corner of the work is, asked of the boxes round it. In slices. */
export function* openness(k: Smith, B: readonly number[][], reach = 5): Generator<void, Float32Array> {
  const out = new Float32Array(k.count), memo = new Map<number, number>();
  for (let i = 0; i < k.count; i++) {
    const nx = k.n[i * 3]!, ny = k.n[i * 3 + 1]!, nz = k.n[i * 3 + 2]!, x = k.p[i * 3]! + nx * 0.16, y = k.p[i * 3 + 1]! + ny * 0.16, z = k.p[i * 3 + 2]! + nz * 0.16, key = ((Math.round(x * 3) + 900) * 997 + Math.round(y * 3) + 99) * 991 + Math.round(z * 3) + 99; let s = memo.get(key);
    if (s === undefined) { let t = 0; const near = B.filter((b) => b[0]! < x + reach && b[1]! > x - reach); for (const d of AWAY) t += rayBoxes(near, x, y, z, d[0], d[1], d[2], reach) / reach; s = t / AWAY.length; memo.set(key, s); if (memo.size % 60 === 0) yield; }
    out[i] = 0.2 + 0.8 * s;
  }
  return out;
}

export interface Burst {
  [k: string]: THREE.IUniform;
  /** Where it starts, and how far the quickest piece has gone, metres. */ uFrom: { value: THREE.Vector4 };
  /** How long the shock takes to get about (metres of `uFrom.w` lost to each metre of distance), turns to a metre, heat of torn edges, and how much things hum before it. */ uHow: { value: THREE.Vector4 };
  /** Lamps and windows, 0 to 1; the red light from the engine, 0 to 1; seconds; how much of a clean mirror brass sees. */ uLive: { value: THREE.Vector4 };
}
export const makeBurst = (): Burst => ({ uFrom: { value: new THREE.Vector4() }, uHow: { value: new THREE.Vector4(1, 0.1, 0, 0) }, uLive: { value: new THREE.Vector4(1, 0, 0, 1) } });
/** Shared by the two ends of the shader and by the shadows: where a corner has got to. */
const BURST = /* glsl */ `
  attribute vec4 aCh; uniform vec4 uFrom, uHow, uLive; varying float vHot;
  mat3 tuTurn(vec3 a, float t) { float s = sin(t), c = cos(t), o = 1.0 - c; return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c); }
  void tuGo(inout vec3 p, inout vec3 n) {
    vec3 d = aCh.xyz - uFrom.xyz; float l = length(d), s1 = fract(aCh.w * 91.7), s2 = fract(aCh.w * 47.3), s3 = fract(aCh.w * 23.1);
    float a = max(uFrom.w - l * uHow.x, 0.0) * (0.3 + 0.7 * s1 * s1); vHot = 0.0;
    vec3 hum = vec3(sin(uLive.z * 41.0 + aCh.w * 60.0), sin(uLive.z * 37.0 + s1 * 60.0), sin(uLive.z * 43.0 + s2 * 60.0)) * uHow.w;
    if (a > 0.0) {
      vec3 ax = normalize(vec3(s1 - 0.5, s2 - 0.5, s3 - 0.4) + vec3(0.0, 0.0, 0.021)); mat3 R = tuTurn(ax, a * uHow.y * (0.3 + s2) * 6.0);
      p = aCh.xyz + R * (p - aCh.xyz) + (d / max(l, 0.01) + (vec3(s2, s3, s1) - 0.5) * 0.7) * a; n = R * n; vHot = uHow.z * (0.06 + 0.94 * s3 * s3);
    }
    p += hum;
  }`;
/** Everything made in the workshop is painted with this: in there by `world.self`, out here by `world.lit`. */
export function smithMat(lit: LitUniforms, detail: THREE.Texture, u: Burst): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), lit, {
    key: 'tuesday', uniforms: { uDetail: { value: detail }, ...u },
    vertPars: `${BURST}\nattribute vec2 aUv, aSk; varying vec2 vTU, vSk; varying vec3 vTN;`, vertNormal: 'vTN = objectNormal; vec3 tuP = position; tuGo(tuP, objectNormal);', vertBegin: 'transformed = tuP; vTU = aUv; vSk = aSk;',
    fragPars: /* glsl */ `varying vec2 vTU, vSk; varying vec3 vTN; varying float vHot; uniform sampler2D uDetail; uniform vec4 uLive; float tuR = 0.7, tuM = 0.0, tuH = 0.0, tuSh = 1.0; vec3 tuG = vec3(0.0);
      vec3 skyT(vec3 p, vec3 n) { return skyAt(p, n) * tuSh; }
      #define skyAt skyT`,
    color: /* glsl */ `{
      float kd = floor(vSk.x + 0.5); tuSh = vSk.y; vec2 q = vTU; vec3 base = diffuseColor.rgb, d0 = texture2D(uDetail, q / 6.1).rgb, d1 = texture2D(uDetail, q / 1.3 + 0.2).rgb; float far = length(vViewPosition), sm = 1.0 - smoothstep(12.0, 40.0, far), fine = 1.0 - smoothstep(3.0, 9.0, far);
      if (kd < 0.5) { base *= 0.86 + 0.2 * d0.r + 0.08 * d1.g; tuR = 0.55 + 0.2 * d1.r; tuH = d1.r * 0.004; }
      else if (kd < 1.5) { float old = smoothstep(0.5, 0.72, d0.g * 0.6 + d1.r * 0.4); base = mix(base, base * vec3(0.5, 0.42, 0.34), old * 0.7); tuM = 0.55; tuR = 0.28 + 0.3 * old + 0.1 * d1.b; }
      else if (kd < 2.5) { float wide = 0.19, row = floor(q.y / wide), g = fract(q.y / wide), off = fract(sin(row * 91.7) * 437.5), pw = fwidth(q.y / wide), gap = smoothstep(0.07 + pw, 0.02, min(g, 1.0 - g)) * sm * 0.1 / (0.1 + pw); vec3 gr = texture2D(uDetail, vec2(q.x / 2.3 + off, q.y / 0.17)).rgb; float gn = mix(0.5, gr.r, 0.35 + 0.65 * fine); base *= 0.6 + 0.55 * gn + 0.28 * (off - 0.5); base *= 1.0 - 0.6 * gap; tuR = 0.42 + 0.2 * gr.r; tuH = (gr.r * 0.003 - gap * 0.01) * fine; }
      else if (kd < 3.5) { vec2 t = q / 0.42, f = fract(t), e = min(f, 1.0 - f); float ch = mod(floor(t.x) + floor(t.y), 2.0), pw = max(fwidth(t.x), fwidth(t.y)), jo = smoothstep(0.05 + pw, 0.015, min(e.x, e.y)) * sm * 0.08 / (0.08 + pw); base = mix(base, vec3(0.62, 0.58, 0.5), mix(0.5, ch, sm)) * (0.88 + 0.2 * d1.r); base *= 1.0 - 0.45 * jo; tuR = 0.24 + 0.3 * jo + 0.12 * d0.r; tuH = -jo * 0.006 * fine; }
      else if (kd < 4.5) { vec2 t = q * vec2(2.2, 1.55); t.y += 0.5 * mod(floor(t.x), 2.0); vec2 f = fract(t) - 0.5; float r = length(f * vec2(1.0, 1.25)), pet = 0.24 + 0.07 * cos(atan(f.y, f.x + 0.0001) * 6.0); float m = smoothstep(pet + 0.03, pet - 0.03, r) - smoothstep(0.1, 0.06, r), st = smoothstep(0.035, 0.0, abs(abs(f.x) - 0.5)); base *= 1.0 + (0.42 * m + 0.2 * st) * sm; base *= 0.9 + 0.16 * d0.r; tuR = 0.85; }
      else if (kd < 5.5) { tuG = base * uLive.x; base *= 0.25; }
      else if (kd < 6.5) { base *= 0.72 + 0.4 * d1.g; tuH = 0.002 * sin(q.x * 90.0) * sin(q.y * 90.0) * fine * fine; tuR = 0.95; }
      else if (kd < 7.5) { base *= 0.65 + 0.75 * d1.r; tuR = 0.6; }
      else if (kd < 8.5) { vec2 pl = vec2(q.x / 1.9 + floor(q.y / 1.1) * 0.5, q.y / 1.1), f = fract(pl), e = min(f, 1.0 - f) * vec2(1.9, 1.1); float ed = min(e.x, e.y), seam = smoothstep(0.03, 0.0, ed) * sm, riv = smoothstep(0.03, 0.016, length(vec2(fract((e.x < e.y ? q.y : q.x) / 0.16) - 0.5, (ed - 0.09) / 0.16) * 0.16)) * sm, ver = smoothstep(0.52, 0.72, d0.r * 0.6 + d1.b * 0.4); base = mix(base * (0.75 + 0.4 * d1.r), vec3(0.13, 0.3, 0.25), ver * 0.55) * (1.0 - 0.6 * seam) * (1.0 + 0.4 * riv); tuM = 0.4 * (1.0 - ver); tuR = 0.4 + 0.35 * ver; tuH = riv * 0.02 - seam * 0.02; }
      else if (kd < 9.5) { float vein = smoothstep(0.06, 0.0, abs(d0.r - 0.5)) * 0.35; base *= 0.86 + 0.22 * d0.b; base *= 1.0 - vein * 0.6; tuR = 0.3 + 0.2 * d1.r; }
      else if (kd < 10.5) {
        // The outside, from far off: courses of plate, and rows of windows with somebody in.
        vec2 c = q / vec2(9.0, 13.0), f = fract(c), id = floor(c); float h = fract(sin(dot(id, vec2(12.7, 78.2))) * 4375.5), near = 1.0 - smoothstep(1800.0, 9000.0, far);
        float win = step(0.26, f.x) * step(f.x, 0.74) * step(0.24, f.y) * step(f.y, 0.78) * near, pane = 1.0 - 0.7 * (smoothstep(0.025, 0.0, abs(f.x - 0.5)) + smoothstep(0.02, 0.0, abs(f.y - 0.6))) * (1.0 - smoothstep(500.0, 1500.0, far));
        base *= 0.8 + 0.3 * texture2D(uDetail, q / 60.0).r + 0.12 * d0.g; base = mix(base, base * 0.55, smoothstep(0.1, 0.0, min(f.y, 1.0 - f.y))); base = mix(base, vec3(0.02, 0.025, 0.03), win); tuR = mix(0.6, 0.15, win);
        tuG = mix(vec3(1.0, 0.5, 0.17), vec3(1.0, 0.72, 0.4), h) * (win * step(0.3, h) * (0.35 + 1.5 * h) * pane + (1.0 - near) * 0.12) * uLive.x;
      } else { tuG = base * (0.25 + 0.75 * uLive.x) * (0.8 + 0.2 * sin(uLive.z * 2.0 + vTU.x * 3.0)); base *= 0.3; }
      float hot = vHot * (0.45 + 0.8 * d0.r); tuG += vec3(1.0, 0.27, 0.05) * hot * hot * 5.0; base *= 1.0 - 0.6 * min(vHot, 1.0);
      diffuseColor.rgb = base; }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(tuH), dFdy(tuH)) * smoothstep(16.0, 3.0, length(vViewPosition)); vec3 nn = abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2); if (dot(nn, nn) > 1e-12) normal = normalize(nn); }`,
    rough: 'roughnessFactor = tuR;',
    emissive: /* glsl */ `{
      totalEmissiveRadiance += tuG; vec3 n = normalize(vTN + vec3(0.0, 0.0, 1e-4)), e = normalize(vViewPosition), rr = reflect(-e, normal);
      // Light has a side to come from even in the shade: cool through the glass, warm off the wood. Brass sees bands of both.
      vec3 amb = uStarAmb * tuSh; totalEmissiveRadiance += diffuseColor.rgb * amb * (vec3(0.16, 0.19, 0.26) * max(-n.z, 0.0) + vec3(0.2, 0.13, 0.08) * max(n.z, 0.0));
      if (tuM > 0.0) { float b = 0.5 + 0.5 * sin(rr.y * 5.0 + rr.x * 3.0 + 1.2), f = 1.0 - max(dot(normal, e), 0.0); totalEmissiveRadiance += diffuseColor.rgb * (amb + uSunE * 0.012) * (0.25 + 1.5 * b * b * b + 0.9 * f * f) * tuM * 1.6 * uLive.w; }
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.13, 0.04) * uLive.y * (0.35 + 0.3 * tuSh); }`,
  });
}
/** What throws the shadows has to be where the picture says it is. */
export function smithShade(u: Burst) {
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  d.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BURST}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; tuGo(transformed, dn);'); };
  d.customProgramCacheKey = () => 'tuesday-depth'; return d;
}
