import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import type { Lamp } from '../colonykit';
import { Daylight } from '../daylight';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

/** What plates and girders are no good for: cloth in the wind, ice with a lamp behind it, rock, silk, water and what comes up out of a molten world. One mesh, one material. */
export const M = { cloth: 0, rock: 1, ice: 2, lava: 3, water: 4, silk: 5, hide: 6, gill: 7 } as const;
export type P3 = [number, number, number];
const PEAK = 40, enc = (v: number) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255);

export class Soft {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; lit: number[] = []; idx: number[] = [];
  private kind = 0; private c: Rgb = [0.5, 0.5, 0.5]; private sway = 0; private glow: Rgb = [0, 0, 0]; private T = [0, 0, 0, 1, 0, 1];
  get nv() { return this.pos.length / 3; }
  /** What comes next: what it is, its colour, how far the wind moves it in metres, and light of its own. */
  use(kind: number, c: Rgb, o: { sway?: number; glow?: Rgb } = {}): this { this.kind = kind; this.c = c; this.sway = o.sway ?? 0; this.glow = o.glow ?? [0, 0, 0]; return this; }
  at(x: number, y: number, z: number, fn: () => void, r = 0, s = 1) { const t = this.T, c = Math.cos(t[4]!), n = Math.sin(t[4]!), k = t[3]!; this.T = [t[0]! + (c * x + n * z) * k, t[1]! + y * k, t[2]! + (c * z - n * x) * k, k * s, t[4]! + r]; fn(); this.T = t; }
  /** A skin over a grid. `f` says where, and may say what colour, how much it moves and how brightly. `wrap` joins the last column to the first. `in` turns it to face the other way. */
  grid(nu: number, nv: number, f: (u: number, v: number, i: number, j: number) => P3 | { p: P3; c?: Rgb; sway?: number; glow?: Rgb }, o: { wrap?: boolean; in?: boolean; tile?: [number, number] } = {}) {
    const at = this.nv, W = nu + 1, P: P3[] = [], t = this.T, cs = Math.cos(t[4]!), sn = Math.sin(t[4]!), k = t[3]!, [tu, tv] = o.tile ?? [1, 1];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = f(i / nu, j / nv, i, j), r = Array.isArray(q) ? { p: q } : q, p = r.p, c = ('c' in r && r.c) || this.c, g = ('glow' in r && r.glow) || this.glow, s = ('sway' in r && r.sway !== undefined ? r.sway : this.sway) as number;
      P.push([t[0]! + (cs * p[0] + sn * p[2]) * k, t[1]! + p[1] * k, t[2]! + (cs * p[2] - sn * p[0]) * k]); this.pos.push(...P[P.length - 1]!); this.uv.push((i / nu) * tu, (j / nv) * tv);
      this.col.push(enc(c[0]), enc(c[1]), enc(c[2]), this.kind); this.lit.push(enc(g[0] / PEAK), enc(g[1] / PEAK), enc(g[2] / PEAK), Math.round(clamp(s / 2, 0, 1) * 255));
    }
    const sgn = o.in ? -1 : 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const l = P[j * W + (i ? i - 1 : o.wrap ? nu - 1 : 0)]!, r = P[j * W + (i < nu ? i + 1 : o.wrap ? 1 : nu)]!, d = P[Math.max(0, j - 1) * W + i]!, u = P[Math.min(nv, j + 1) * W + i]!;
      const ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2], bx = u[0] - d[0], by = u[1] - d[1], bz = u[2] - d[2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const n = Math.hypot(x, y, z); if (n < 1e-9) { x = 0; y = sgn; z = 0; } else { x /= n; y /= n; z /= n; }
      this.nor.push(x * sgn, y * sgn, z * sgn);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at + j * W + i, b = a + 1, c = a + W + 1, d = a + W; if (o.in) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d); }
  }
  /** Lamps on all of it. What is thin is lit from either side, and ice carries it a good way in. */
  *bake(lamps: readonly Lamp[], base = 0.01): Generator<void, void> {
    const o = [0, 0, 0], N = this.nv;
    for (let i = 0; i < N; i++) {
      const k = this.col[i * 4 + 3]!; if (k === M.lava) continue; const x = this.pos[i * 3]!, y = this.pos[i * 3 + 1]!, z = this.pos[i * 3 + 2]!, nx = this.nor[i * 3]!, ny = this.nor[i * 3 + 1]!, nz = this.nor[i * 3 + 2]!, far = k === M.ice ? 1.7 : 1, soft = k === M.ice ? 0.75 : k === M.silk ? 0.6 : k === M.cloth || k === M.hide ? 0.4 : 0.12;
      o[0] = o[1] = o[2] = base;
      for (const l of lamps) { const r = l.r * far, dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > r * r) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / r, n = (dx * nx + dy * ny + dz * nz) / d, e = (((k === M.rock || k === M.water ? Math.max(0, n) : Math.abs(n)) * (1 - soft) + soft) * l.p * f * f) / (1 + d2 * (k === M.ice ? 0.06 : 0.2)); o[0]! += e * l.c[0]; o[1]! += e * l.c[1]; o[2]! += e * l.c[2]; }
      for (let c = 0; c < 3; c++) { const g = (this.lit[i * 4 + c]! / 255) ** 2; this.lit[i * 4 + c] = enc(g + o[c]! / PEAK); }
      if (i % 500 === 499) yield;
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true)); g.setAttribute('aG', new THREE.BufferAttribute(new Uint8Array(this.lit), 4, true)); g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}

export interface SoftUniforms extends Record<string, THREE.IUniform> { uTime: { value: number }; uDim: { value: THREE.Color }; uGust: { value: number }; uDetail: { value: THREE.Texture }; /** How hot the lava runs, 1 usual. */ uHeat: { value: number }; /** Snow or dust lying on it: colour, and how much. */ uLie: { value: THREE.Vector4 } }
export const softUniforms = (detail: THREE.Texture, time: THREE.IUniform, dim: THREE.IUniform, lie: THREE.Vector4): SoftUniforms => ({ uDetail: { value: detail }, uTime: time as { value: number }, uDim: dim as { value: THREE.Color }, uGust: { value: 0.5 }, uHeat: { value: 1 }, uLie: { value: lie } });
export function softMaterial(lit: LitUniforms, u: SoftUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  return patchLit(m, lit, {
    key: 'outland-soft', uniforms: u,
    vertPars: 'attribute vec4 aC, aG; uniform float uTime, uGust; varying vec4 vC, vG; varying vec3 vP, vNo; varying vec2 vU;',
    vertBegin: `vC = aC; vG = aG; vP = position; vNo = normal; vU = uv;
      { float s = aG.w * 2.0; if (s > 0.004) { float h = dot(position.xz, vec2(0.37, 0.29)); transformed += vec3(0.3, 0.75, 0.24) * s * (0.25 + uGust) * (sin(uTime * 1.7 + h) * 0.6 + sin(uTime * (2.9 + uGust) + h * 2.3) * 0.4); } }`,
    fragPars: `varying vec4 vC, vG; varying vec3 vP, vNo; varying vec2 vU; uniform sampler2D uDetail; uniform float uTime, uHeat; uniform vec3 uDim; uniform vec4 uLie; uniform mat4 modelViewMatrix;
      float gThin, gR; vec3 gB, gE;
      vec4 tri(float s, vec3 w) { return texture2D(uDetail, vP.yz / s) * w.x + texture2D(uDetail, vP.xz / s) * w.y + texture2D(uDetail, vP.xy / s) * w.z; }
      vec3 bump(float s, vec3 w) { vec3 a = texture2D(uDetail, vP.yz / s).rgb, b = texture2D(uDetail, vP.xz / s).rgb, c = texture2D(uDetail, vP.xy / s).rgb; return vec3(0.0, a.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z; }`,
    color: `{
      float k = floor(vC.a * 255.0 + 0.5); vec3 base = vC.rgb * vC.rgb, L = vG.rgb * vG.rgb * ${PEAK.toFixed(1)}, n = normalize(vNo), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
      float near = 1.0 - smoothstep(20.0, 120.0, length(vViewPosition)), face = gl_FrontFacing ? 1.0 : -1.0; gThin = 0.0; gR = 0.92; gB = vec3(0.0); gE = vec3(0.0);
      if (k < 0.5) { vec2 q = vU * 26.0; float weave = 0.5 + 0.5 * sin(q.x * 40.0) * sin(q.y * 40.0), worn = tri(2.3, w).r; base *= (0.78 + 0.42 * worn) * (1.0 - 0.12 * weave * near); gThin = 0.75; gE = base * L * uDim * 0.42; }
      else if (k < 1.5) { vec4 a = tri(23.0, w), b = tri(5.1, w), c = tri(1.1, w); float band = sin(vP.y * 1.9 + a.r * 7.0) * 0.5 + 0.5, fine = sin(vP.y * 8.5 + a.r * 16.0 + b.r * 3.0) * 0.5 + 0.5; base *= (0.66 + 0.5 * a.r) * (0.8 + 0.4 * b.r) * (0.86 + 0.3 * c.r) * mix(1.0, 0.72 + 0.4 * band, 1.0 - w.y) * mix(1.0, 0.86 + 0.2 * fine, (1.0 - w.y) * near);
        gB = bump(5.1, w) * 0.9 + bump(1.1, w) * 0.7 * near + bump(23.0, w) * 0.8; gE = base * L * uDim * 0.3183; float lie = smoothstep(1.0 - uLie.w, 1.25 - uLie.w, n.y * face * 0.9 + (b.r - 0.5) * 0.7); base = mix(base, uLie.rgb * (0.8 + 0.4 * c.r), lie * step(0.001, uLie.w)); }
      else if (k < 2.5) { vec4 a = tri(17.0, w), b = tri(3.7, w); float crack = 1.0 - smoothstep(0.0, 0.07, abs(a.r + (b.r - 0.5) * 0.25 - 0.5)), up = smoothstep(0.35, 0.8, n.y * face + (b.r - 0.5) * 0.5), deep = smoothstep(0.35, 0.65, a.g);
        base = mix(base, base * vec3(0.34, 0.66, 0.86), 0.35 + 0.5 * deep); base = mix(base, vec3(0.62, 0.74, 0.8), crack * 0.35); base = mix(base, vec3(0.76, 0.82, 0.87), up); gThin = 0.3 * (1.0 - up); gR = mix(0.24 + 0.3 * b.r, 0.85, up); gB = bump(3.7, w) * 0.5 + bump(17.0, w) * 0.7;
        gE = L * uDim * mix(vec3(0.16, 0.3, 0.36), vec3(0.3), 0.3) * (1.0 - 0.4 * up) * (0.7 + 0.6 * a.r) + L * uDim * crack * 0.1; }
      else if (k < 3.5) { vec2 q = vU; float a = texture2D(uDetail, vec2(q.x / 9.0, q.y / 21.0 - uTime * 0.021)).r, b = texture2D(uDetail, vec2(q.x / 3.1, q.y / 6.3 - uTime * 0.052) + a * 0.35).r, c = texture2D(uDetail, vec2(q.x / 1.2, q.y / 1.9 - uTime * 0.11)).r, hot = smoothstep(0.66, 0.36, a * 0.55 + b * 0.45 - (uHeat - 1.0) * 0.16), rim = smoothstep(0.56, 0.5, abs(a * 0.5 + b * 0.5 - 0.5) * 8.0);
        base = vec3(0.022, 0.018, 0.017); gB = vec3(b - 0.5, 0.0, c - 0.5) * 0.8; gR = 0.85; gE = (vec3(0.95, 0.07, 0.008) * (0.12 + 0.5 * rim) + vec3(1.0, 0.24, 0.025) * hot * 2.6 + vec3(1.0, 0.6, 0.2) * hot * hot * hot * 3.4 * (0.5 + c)) * uHeat * (0.75 + 0.5 * uDim.r); }
      else if (k < 4.5) { vec2 q = vP.xz; vec2 a = texture2D(uDetail, q * 0.13 + uTime * 0.011).gb, b = texture2D(uDetail, q * 0.37 - uTime * 0.017).gb; vec2 t = a + b - 1.0; gB = vec3(t.x, 0.0, t.y) * 0.28; gR = 0.07; gE = base * L * uDim * 0.3 + L * uDim * 0.02 * smoothstep(0.1, 0.3, abs(t.x)); }
      else if (k < 5.5) { vec2 q = abs(fract(vU) - 0.5); float seam = smoothstep(0.478, 0.494, max(q.x, q.y)), m = tri(3.1, w).r; base *= 0.86 + 0.24 * m; base = mix(base, base * 0.45, seam); gThin = 0.9 * (1.0 - 0.6 * seam); gR = 0.45; gE = base * L * uDim * 0.85; gB = bump(3.1, w) * 0.15; }
      else if (k < 6.5) { float a = tri(1.7, w).r, b = tri(0.4, w).r, patchy = smoothstep(0.46, 0.5, tri(7.3, w).r); base *= (0.7 + 0.5 * a) * (0.85 + 0.3 * b) * (0.82 + 0.3 * patchy); vec2 q = abs(fract(vU) - 0.5); base *= 1.0 - 0.45 * smoothstep(0.47, 0.49, max(q.x, q.y)) * step(1e-5, abs(vU.x) + abs(vU.y)); gThin = 0.22; gE = base * L * uDim * 0.36; gB = bump(1.7, w) * 0.5; float lie = smoothstep(1.05 - uLie.w, 1.3 - uLie.w, n.y * face + (a - 0.5) * 0.6); base = mix(base, uLie.rgb, lie * step(0.001, uLie.w)); }
      else { float a = tri(4.1, w).r, rib = 0.5 + 0.5 * sin(vU.x * 6.28318); base *= (0.7 + 0.6 * a) * (0.75 + 0.35 * rib); gThin = 0.35; gE = L * uDim * (0.35 + 0.65 * rib) * (0.8 + 0.2 * sin(uTime * 0.7 + vP.x * 0.3)); gB = bump(4.1, w) * 0.4; }
      diffuseColor.rgb = clamp(base, 0.0, 1.0);
    }`,
    normal: '{ vec3 b = mat3(modelViewMatrix) * gB; vec3 q = normal - b * 0.9; if (dot(q, q) > 1e-6) normal = normalize(q); }',
    rough: 'roughnessFactor = clamp(gR, 0.05, 1.0);', thin: 'gThin', gloss: '(gR < 0.5 ? 1.0 : 0.3)', emissive: 'totalEmissiveRadiance += gE;',
  });
}

/** Whatever the air is full of: a pool of spores, a wall of sand, white wind, ash. A ring of ground a given way across, up to a height, seen from inside it or out. */
export class Murk {
  readonly mesh: THREE.Mesh; private geo = new THREE.CylinderGeometry(1, 1, 1, 24, 1); private mat: THREE.ShaderMaterial; private day = new Daylight(); private e = new THREE.Vector3(); private q = new THREE.Quaternion();
  /** Metres: how far across, up to where; how thick, a metre; and how hard it blows, which shows. */ top = 5; dens = 0; wind = 0;
  constructor(private world: World, tint: Rgb, readonly R: number, group: THREE.Object3D, readonly low = -24) {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, uEye: { value: this.e }, uTint: { value: new THREE.Color(...tint) }, uTop: { value: 0 }, uLow: { value: low }, uDens: { value: 0 }, uWind: { value: 0 }, uTime: { value: 0 }, uR: { value: R }, uLight: { value: new THREE.Color() }, uGlow: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: 'varying vec3 vL; varying float vZ; void main() { vec4 w = vec4(position, 1.0); vL = (modelMatrix * w).xyz; vec4 v = modelViewMatrix * w; vL = position * vec3(1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `varying vec3 vL; varying float vZ; uniform vec3 uEye, uTint, uLight, uGlow; uniform float uTop, uLow, uDens, uWind, uTime, uR; uniform vec2 uRes; uniform sampler2D uDetail; ${DEPTH_GLSL}
        float thick(vec3 p) { vec2 q = p.xz + uTime * uWind * vec2(0.9, 0.5); float n = texture2D(uDetail, q / 61.0).r * 0.6 + texture2D(uDetail, q / 23.0 + p.y * 0.02 + uTime * 0.006).r * 0.4, r = length(p.xz) / uR; return smoothstep(uTop + 1.0, uTop - 2.5 - uTop * 0.25, p.y - (n - 0.5) * (4.0 + uTop * 0.35)) * (1.0 - smoothstep(0.62, 1.0, r + (n - 0.5) * 0.3)) * (0.35 + 1.3 * n); }
        void main() {
          float H = uTop + 8.0 - uLow; vec3 P = vec3(vL.x * uR, (vL.y + 0.5) * H + uLow, vL.z * uR), d = P - uEye; float len = length(d); if (len < 0.01 || vZ < 0.001) discard; d /= len; float far = min(len, viewDepth(gl_FragCoord.xy / uRes) * len / vZ), t0 = 0.0;
          if (uEye.y > uTop + 8.0) { if (d.y > -1e-4) discard; t0 = (uTop + 8.0 - uEye.y) / d.y; }
          float R2 = dot(uEye.xz, uEye.xz); if (R2 > uR * uR) { float a = max(dot(d.xz, d.xz), 1e-5), b = dot(uEye.xz, d.xz), h = b * b - a * (R2 - uR * uR); if (h < 0.0 || b > 0.0) discard; t0 = max(t0, (-b - sqrt(h)) / a); }
          if (far <= t0) discard; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, was = 0.0;
          for (int i = 0; i < 7; i++) { float f = (float(i) + 1.0) / 7.0; f *= f; float mid = mix(was, f, j); sum += thick(uEye + d * mix(t0, far, mid)) * (f - was); was = f; }
          float a = 1.0 - exp(-sum * (far - t0) * uDens);
          if (uWind > 2.0) { float az = atan(d.z, d.x); float s = texture2D(uDetail, vec2(az * 2.2 + uTime * 0.5, d.y * 9.0 - uTime * 0.3 + az * 3.0)).r * texture2D(uDetail, vec2(az * 5.0 + uTime * 1.3, d.y * 17.0 + az * 5.0)).g; a = clamp(a * (0.82 + 0.9 * s), 0.0, 1.0) ; }
          a = clamp(a, 0.0, 0.985); vec3 c = uTint * uLight + uGlow * exp(-max(uEye.y + d.y * far, 0.0) * 0.1); gl_FragColor = vec4(c * a, a);
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; group.add(this.mesh);
  }
  get glow() { return this.mat.uniforms.uGlow!.value as THREE.Color; }
  /** `at` is where the patch is and `turn` how it lies, both in system space. */
  update(time: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    const m = this.mesh, u = this.mat.uniforms; m.visible = this.dens > 0.0005; if (!m.visible) return; const H = this.top + 8 - this.low; m.scale.set(this.R, H, this.R); m.position.y = this.low + H / 2;
    this.e.copy(this.world.camPos).sub(at).applyQuaternion(this.q.copy(turn).invert()); this.day.update(this.world); const L = u.uLight!.value as THREE.Color, s = this.day.uSunE.value, a = this.day.uSkyAmb.value; L.setRGB(0.1 * s.r + 0.5 * a.r + 0.006, 0.1 * s.g + 0.5 * a.g + 0.006, 0.1 * s.b + 0.5 * a.b + 0.007);
    u.uTop!.value = this.top; u.uDens!.value = this.dens; u.uWind!.value = this.wind; u.uTime!.value = time % 3600;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
