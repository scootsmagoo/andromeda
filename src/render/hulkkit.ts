import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../core/math';
import { patchLit, type LitUniforms } from './lit';

/**
 * Made things that have been under water for a long time. A small mesh builder, and one material that knows what the sea does to
 * steel, to timber and to brass: rust that runs, planks that open, growth on whatever faces up, and no daylight indoors.
 */
type P3 = readonly [number, number, number];
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), one = v(1, 1, 1);
/** What a thing is made of. */
export const M = { paint: 0, rust: 1, timber: 2, brass: 3, glass: 4, lamp: 5, cloth: 6, clean: 7, /** Painted, and the part of it that was always wet painted another colour. */ skin: 8 } as const;
export class Hulk {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; i: number[] = []; private m = new THREE.Matrix4(); private nm = new THREE.Matrix3(); private col: Rgb = [0.5, 0.5, 0.5]; private kind = 0;
  get count() { return this.p.length / 3; }
  mat(kind: keyof typeof M, c: Rgb): this { this.kind = M[kind]; this.col = c; return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1): this { const was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), one.clone().multiplyScalar(s))); this.nm.getNormalMatrix(this.m); fn(); this.m = was; this.nm.getNormalMatrix(this.m); return this; }
  toward(a: P3, b: P3, fn: (l: number) => void) { const d = v(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(...a), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.divideScalar(l || 1)), one)); this.nm.getNormalMatrix(this.m); fn(l); this.m = was; this.nm.getNormalMatrix(this.m); }
  vert(q: THREE.Vector3, n: THREE.Vector3): number { const a = q.clone().applyMatrix4(this.m), b = n.clone().applyMatrix3(this.nm).normalize(); this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.c.push(...this.col); this.k.push(this.kind); return this.p.length / 3 - 1; }
  /** Four corners, anticlockwise from outside, cut up fine enough for shade to lie on. */
  quad(a: P3, b: P3, c: P3, d: P3, step = 1.1) {
    const A = v(...a), B = v(...b), C = v(...c), D = v(...d), nu = Math.max(1, Math.min(24, Math.ceil(Math.max(A.distanceTo(B), D.distanceTo(C)) / step))), nv = Math.max(1, Math.min(24, Math.ceil(Math.max(A.distanceTo(D), B.distanceTo(C)) / step))), n = B.clone().sub(A).cross(D.clone().sub(A)); if (n.lengthSq() < 1e-10) n.copy(C).sub(B).cross(D.clone().sub(C)); n.normalize(); const at = this.count, p = v(), q = v();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.lerpVectors(A, B, i / nu); q.lerpVectors(D, C, i / nu); this.vert(p.lerp(q, j / nv), n); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = at + j * (nu + 1) + i; this.i.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1); }
  }
  /** Eight corners: bottom four then top four, each anticlockwise from above starting at -x +z. */
  hexa(q: readonly P3[], step = 1.1) { const [a, b, c, d, e, f, g, h] = q as [P3, P3, P3, P3, P3, P3, P3, P3]; this.quad(a, b, f, e, step); this.quad(b, c, g, f, step); this.quad(c, d, h, g, step); this.quad(d, a, e, h, step); this.quad(e, f, g, h, step); this.quad(d, c, b, a, step); }
  box(x: number, y: number, z: number, w: number, h: number, l: number, step = 1.1) { const a = x - w / 2, b = x + w / 2, c = z - l / 2, d = z + l / 2, e = y + h; this.hexa([[a, y, d], [b, y, d], [b, y, c], [a, y, c], [a, e, d], [b, e, d], [b, e, c], [a, e, c]], step); }
  bar(a: P3, b: P3, w: number, l = w) { this.toward(a, b, (h) => this.box(0, 0, 0, w, h, l, 2)); }
  /** Radius and height, turned about y. */
  lathe(prof: readonly (readonly [number, number])[], n = 12, a0 = 0, a1 = TAU) {
    for (let i = 0; i + 1 < prof.length; i++) { const [r0, h0] = prof[i]!, [r1, h1] = prof[i + 1]!, l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = -(r1 - r0) / l, at = this.count; for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, c = Math.cos(a), s = Math.sin(a); this.vert(v(c * r0, h0, s * r0), v(c * nr, ny, s * nr)); this.vert(v(c * r1, h1, s * r1), v(c * nr, ny, s * nr)); } for (let j = 0; j < n; j++) { const o = at + j * 2; this.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
  }
  rod(a: P3, b: P3, r: number, r2 = r, n = 8, caps = true) { this.toward(a, b, (l) => { const s = Math.max(1, Math.ceil(l / 2)), p: [number, number][] = Array.from({ length: s + 1 }, (_, i) => [r + ((r2 - r) * i) / s, (l * i) / s]); this.lathe(caps ? [[0.001, 0], ...p, [0.001, l]] : p, n); }); }
  ball(x: number, y: number, z: number, r: number, n = 12, sq = 1) { const m = Math.max(4, n >> 1); this.at(x, y, z, () => this.lathe(Array.from({ length: m + 1 }, (_, i): [number, number] => [Math.sin((i / m) * Math.PI) * r + 1e-4, -Math.cos((i / m) * Math.PI) * r * sq]), n)); }
  /** Any grid of points, `w` + 1 across, with a hole wherever it says null. Normals from the lie of it. */
  sheet(w: number, h: number, f: (i: number, j: number) => P3, skip: (i: number, j: number) => boolean = () => false, flip = false) {
    const at = this.count, P = (i: number, j: number) => v(...f(clamp(i, 0, w), clamp(j, 0, h)));
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const n = P(i + 1, j).sub(P(i - 1, j)).cross(P(i, j + 1).sub(P(i, j - 1))); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); if (flip) n.negate(); this.vert(P(i, j), n.normalize()); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (skip(i, j)) continue; const o = at + j * (w + 1) + i, e = o + w + 1; if (flip) this.i.push(o, e, o + 1, o + 1, e, e + 1); else this.i.push(o, o + 1, e, e, o + 1, e + 1); }
  }
  build(shade?: Float32Array): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.count, s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { s[i * 2] = this.k[i]!; s[i * 2 + 1] = shade?.[i] ?? 1; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aSk', new THREE.BufferAttribute(s, 2)); g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

/** How much sky each corner can see, asked of whatever is solid: `ray` says how far one gets from a point. In slices. */
export function* shadeHulk(k: Hulk, ray: (x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) => number, to: (p: P3) => P3, dir: (p: P3) => P3, least = 0.05): Generator<void, Float32Array> {
  const out = new Float32Array(k.count), D: P3[] = [[0, 1, 0], [0.75, 0.6, 0.2], [-0.75, 0.6, -0.2], [0.2, 0.55, -0.8], [-0.2, 0.55, 0.8]], M0 = 16, memo = new Map<string, number>();
  for (let i = 0; i < k.count; i++) {
    const n: P3 = [k.n[i * 3]!, k.n[i * 3 + 1]!, k.n[i * 3 + 2]!], N = dir(n), q = to([k.p[i * 3]! + n[0] * 0.34, k.p[i * 3 + 1]! + n[1] * 0.34, k.p[i * 3 + 2]! + n[2] * 0.34]), key = `${Math.round(q[0] * 2)},${Math.round(q[1] * 2)},${Math.round(q[2] * 2)}`; let s = memo.get(key);
    if (s === undefined) { let t = 0, w = 0; for (const d of [...D, N]) { const l = Math.hypot(...d), a = ray(q[0], q[1], q[2], d[0] / l, d[1] / l, d[2] / l, M0) / M0, g = d === N ? 0.8 : 1; t += a * a * g; w += g; } s = t / w; memo.set(key, s); if (memo.size % 40 === 0) yield; }
    out[i] = clamp(least + (1 - least) * s * 1.25, 0, 1);
  }
  return out;
}

export interface HulkLook { /** Where the paint went from red lead to a colour, ship's metres. */ line: number; under: Rgb; grown: number; turf: Rgb; crust: readonly [Rgb, Rgb, Rgb]; silt: Rgb; /** 0 looked after to 1 not. */ worn?: number }
export function hulkMat(lit: LitUniforms, detail: THREE.Texture, time: THREE.IUniform, L: HulkLook, instanced = false): THREE.MeshStandardMaterial {
  const c = (q: Rgb) => ({ value: new THREE.Color(...q) });
  void instanced;
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), lit, {
    key: 'hulk', uniforms: { uDetail: { value: detail }, uTime: time, uLine: { value: L.line }, uUnder: c(L.under), uGrown: { value: L.grown }, uWorn: { value: L.worn ?? 1 }, uTurf: c(L.turf), uC0: c(L.crust[0]), uC1: c(L.crust[1]), uC2: c(L.crust[2]), uSilt: c(L.silt) },
    vertPars: 'attribute vec2 aSk; varying vec3 vRP, vRN; varying vec2 vSk;', vertBegin: 'vRP = position; vRN = normal; vSk = aSk;',
    fragPars: /* glsl */ `varying vec3 vRP, vRN; varying vec2 vSk; uniform sampler2D uDetail; uniform vec3 uUnder, uTurf, uC0, uC1, uC2, uSilt; uniform float uLine, uGrown, uWorn, uTime; float hkSky = 1.0, hkH = 0.0, hkR = 0.85, hkM = 0.0; vec3 hkGlow = vec3(0.0), hkFl = vec3(0.0);
      vec3 skyZ(vec3 p, vec3 n) { return skyAt(p, n) * hkSky; } vec3 sunZ(vec3 p) { return sunAt(p) * smoothstep(0.04, 0.3, hkSky); }
      #define skyAt skyZ
      #define sunAt sunZ`,
    color: /* glsl */ `{
      float kd = floor(vSk.x + 0.5), wl = step(7.5, kd); if (wl > 0.5) kd = 0.0; hkSky = vSk.y; vec3 rn = normalize(vRN), an = abs(rn), base = diffuseColor.rgb;
      vec2 q = an.y > 0.7 ? vRP.zx : an.x > an.z ? vRP.zy : vRP.xy; vec3 d0 = texture2D(uDetail, q / 7.3).rgb, d1 = texture2D(uDetail, q / 1.7 + 0.2).rgb, d2 = texture2D(uDetail, q / 0.41).rgb, run = texture2D(uDetail, vec2(q.x / 1.1, q.y / 14.0)).rgb; float up = rn.y * (gl_FrontFacing ? 1.0 : -1.0);
      if (kd < 1.5) {
        // Plates in courses, rivets along them, paint hanging on where it can.
        vec2 pl = vec2(q.x / 2.4 + floor(q.y / 1.25) * 0.5, q.y / 1.25), f = fract(pl), e = min(f, 1.0 - f) * vec2(2.4, 1.25); float ed = min(e.x, e.y), far = length(vViewPosition), sm = smoothstep(26.0, 6.0, far);
        float seam = smoothstep(0.03, 0.0, ed) * sm, riv = smoothstep(0.03, 0.016, length(vec2(fract((e.x < e.y ? q.y : q.x) / 0.16) - 0.5, (ed - 0.09) / 0.16) * 0.16)) * sm;
        float hold = kd > 0.5 ? 0.0 : smoothstep(0.42, 0.56, d0.r * 0.45 + d1.g * 0.35 + run.r * 0.3 - 0.05); hold = kd > 0.5 ? hold : mix(1.0, hold, uWorn); vec3 rust = mix(vec3(0.055, 0.024, 0.014), vec3(0.36, 0.13, 0.04), clamp(d1.r * 0.9 + d2.r * 0.45 - 0.25, 0.0, 1.0)); rust = mix(rust, vec3(0.34, 0.15, 0.04), smoothstep(0.6, 0.8, run.g) * 0.6);
        vec3 paint = mix(base, uUnder, wl > 0.5 ? smoothstep(uLine + 0.06, uLine - 0.06, vRP.y) : 0.0) * (0.7 + 0.5 * d1.b); paint = mix(paint, rust, smoothstep(0.5, 0.75, run.b) * 0.55 * (0.06 + 0.94 * uWorn)); if (kd > 0.5) rust = mix(rust, base * (0.6 + 0.6 * d1.r), 0.35);
        base = mix(rust, paint, hold) * (1.0 - 0.55 * seam) * (1.0 + 0.35 * riv); hkH = hold * 0.02 + riv * 0.05 - seam * 0.05 + d2.r * 0.03 * (1.0 - hold); hkR = mix(0.95, 0.7, hold);
      } else if (kd < 2.5) {
        float wide = 0.28, row = floor(q.y / wide), g = fract(q.y / wide), off = fract(sin(row * 91.7) * 437.5), but = abs(fract((q.x + off * 5.0) / 5.0) - 0.5) * 5.0, gap = max(smoothstep(0.09, 0.02, min(g, 1.0 - g)), smoothstep(0.03, 0.01, 2.5 - but)); vec3 gr = texture2D(uDetail, vec2(q.x / 2.6 + off, q.y / 0.21)).rgb; float worm = smoothstep(0.3, 0.24, d2.b);
        base *= (0.45 + 0.75 * gr.r + 0.3 * (off - 0.5)); base = mix(base, vec3(0.09, 0.1, 0.07), 0.35 * d0.g); base *= (1.0 - 0.8 * gap) * (1.0 - 0.6 * worm); hkH = gr.r * 0.03 - gap * 0.09 - worm * 0.02; hkR = 0.92;
      } else if (kd < 3.5) { float green = smoothstep(0.35, 0.6, d1.r * 0.6 + d0.g * 0.5); base = mix(base * (0.6 + 0.5 * d2.g), vec3(0.09, 0.27, 0.2) * (0.6 + 0.7 * d2.r), green * 0.85); hkM = (1.0 - green) * 0.75; hkR = mix(0.35, 0.9, green); hkH = d2.r * 0.02; }
      else if (kd < 4.5) { base *= 0.4 + 0.3 * d1.r; hkR = 0.2; }
      else if (kd < 5.5) hkGlow = base * 2.4;
      else if (kd < 6.5) { base *= 0.75 + 0.35 * d1.g; hkH = 0.01 * sin(q.x * 90.0) * sin(q.y * 90.0); }
      else { base *= 0.8 + 0.3 * d1.g; hkR = 0.45; hkH = d2.r * 0.004; }
      if (kd < 4.5 && uGrown > 0.0) {
        float day = smoothstep(0.1, 0.55, vSk.y), silt = smoothstep(0.35, 0.85, up + (d1.r - 0.5) * 0.9) * 0.85; base = mix(base, uSilt * (0.7 + 0.5 * d2.g), silt * (0.45 + 0.4 * (1.0 - day)));
        float k0 = smoothstep(0.49, 0.62, d0.r * 0.6 + d1.b * 0.4) * day, k1 = smoothstep(0.52, 0.64, d0.b * 0.55 + d1.r * 0.45) * day, k2 = smoothstep(0.56, 0.68, d0.g * 0.5 + d1.g * 0.5 - up * 0.08) * (0.3 + 0.7 * day), kt = max(smoothstep(0.35, 0.8, up + (d1.g - 0.5)), 0.55 * smoothstep(0.45, 0.62, d0.g)) * day;
        base = mix(base, uTurf * (0.6 + 0.9 * d2.r), kt * 0.8 * uGrown); vec3 cr = mix(mix(uC0, uC1, k1), uC2, k2); float kc = max(max(k0, k1), k2) * uGrown * (0.5 + 0.5 * d2.g); base = mix(base, cr * (0.5 + 0.9 * d2.r), kc); hkFl = cr * kc; hkR = mix(hkR, 0.95, max(kc, kt)); hkM *= 1.0 - max(kc, kt); hkH += kc * 0.05;
      }
      diffuseColor.rgb = base; }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(hkH), dFdy(hkH)) * 0.55 * smoothstep(18.0, 4.0, length(vViewPosition)); normal = normalize(abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2)); }`,
    rough: 'roughnessFactor = hkR;',
    emissive: 'totalEmissiveRadiance += hkGlow; { vec3 l = skyAt(-vViewPosition, normal); totalEmissiveRadiance += hkFl * max(l.g, l.b) * 0.3; }',
  });
}
