import * as THREE from 'three';
import { DEPTH_GLSL, FULLSCREEN_VERT } from '../shaders/common';
import type { World } from '../world';
import { LAY, SMOOTH } from './deep-sky';
import { RING_GLSL, type RingLight } from './ring-light';

const f = (x: number) => x.toFixed(1), CLOUD = [1500, 4300] as const;
const MARCH = /* glsl */ `
precision highp float; varying vec2 vUv;
uniform mat4 uInvProj; uniform mat3 uRot; uniform int uSteps, uHaze; uniform vec4 uPuff; // how much cloud, how hazy, how stormy, the ship's own clear place
uniform int uNil;
${DEPTH_GLSL}
${RING_GLSL}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 hit(vec2 o, vec2 d, float a, float r) { float b = dot(o, d), c = dot(o, o) - r * r, D = b * b - a * c; if (D <= 0.0 || a < 1e-7) return vec2(1.0, -1.0); D = sqrt(D); return vec2(-b - D, -b + D) / a; }
vec3 P0, RD;
float cover(vec3 q, float far) {
  float big = textureLod(uVol, q / 61000.0 + vec3(0.13, 0.0, uTurn.z * 0.00006), 0.0).b, mid = textureLod(uVol, q / 17000.0 + vec3(uTurn.z * 0.0001, 0.0, 0.0), 0.0).r; return clamp((big - 0.5) * 1.9 + (mid - 0.5) * 1.25 + uPuff.x, 0.0, 1.0);
}
// Noise is asked for in axes that stay with the ring and not with the frame, or the clouds would jump with it.
vec3 fixedTo(vec3 p) { float c = cos(uTurn.y), s = sin(uTurn.y); vec2 q = vec2(RR - p.y, p.x); return vec3(q.x * c - q.y * s, -p.z, q.x * s + q.y * c); }
float cloud(vec3 p, float h, float t) {
  float k = (h - ${f(CLOUD[0])}) / ${f(CLOUD[1] - CLOUD[0])}; if (k <= 0.0 || k >= 1.0) return 0.0; vec3 q = fixedTo(p); float c = cover(q, t); if (c < 0.02) return 0.0;
  float round_ = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.28 + 0.6 * c, 0.5 + 0.55 * c, k)), d = c * round_; if (d < 0.02) return 0.0;
  float a = textureLod(uVol, q / 5200.0, 0.0).r; d -= (1.0 - a) * 0.62; if (t < 34000.0) d -= (1.0 - textureLod(uVol, q / 1350.0, 0.0).g) * 0.3 * (1.0 - t / 34000.0); return clamp(d * 3.2, 0.0, 1.0) * (1.0 - smoothstep(HALFW - 700.0, HALFW, abs(p.z)));
}
// One side of the ring: the air there, and the cloud in it. The picture so far is L and how much of what is behind still shows, T.
void side(float t0, float t1, float jit, inout vec3 L, inout float T, vec2 o2, vec2 d2, float a2) {
  if (t1 <= t0) return; float mean = 1e9, Tc = 1.0; vec3 Lc = vec3(0.0);
  // The layer of cloud, where the ray goes through it on this side.
  vec2 lo = hit(o2, d2, a2, RR - ${f(CLOUD[0])}), hi = hit(o2, d2, a2, RR - ${f(CLOUD[1])}); float c0 = max(t0, lo.x), c1 = min(t1, lo.y);
  if (lo.y > lo.x && c1 > c0) {
    if (hi.y > hi.x) { if (t0 < hi.x) c1 = min(c1, hi.x); else c0 = max(c0, hi.y); }
    if (hi.y > hi.x && c0 < hi.x && c1 > hi.x) c1 = hi.x;
    if (c1 > c0 + 1.0) {
      float len = min(c1 - c0, 60000.0), sum = 0.0, wsum = 0.0; int n = c0 > 45000.0 ? max(uSteps / 2, 6) : uSteps;
      for (int i = 0; i < n + uNil; i++) {
        float k0 = float(i) / float(n), k = (float(i) + jit) / float(n), t = c0 + len * k * mix(k, 1.0, 0.45), ds = len / float(n) * (0.45 + 1.1 * k); vec3 p = P0 + RD * t; float h = RR - length(vec2(RR - p.y, p.x)), d = cloud(p, h, t); if (d < 0.004) continue;
        if (uPuff.w > 0.5) d *= smoothstep(20.0, 260.0, t);
        float day = dayAt(p); vec3 up = normalize(vec3(-p.x, RR - p.y, 0.0)), sun = sunHere(p, day); float od = cloud(p + up * 420.0, h + 420.0, t + 34000.0) * 1.0 + cloud(p + up * 1100.0, h + 1100.0, t + 34000.0) * 1.6, lit = exp(-od * 1.25) * 0.8 + 0.2 * exp(-od * 0.3), k1 = clamp((h - ${f(CLOUD[0])}) / 2400.0, 0.0, 1.0);
        vec3 S = sun * lit * 0.19 * (1.0 - 0.35 * exp(-d * 5.0)) + skyHere(day, 1.0) * (0.45 + 0.75 * k1); S = mix(S, S * vec3(0.4, 0.43, 0.5), uPuff.z * 0.7);
        float st = exp(-d * ds * 0.0021); float w = Tc * (1.0 - st); Lc += w * S; sum += w * t; wsum += w; Tc *= st; if (Tc < 0.02) { Tc = 0.0; break; }
      }
      if (wsum > 1e-3) mean = sum / wsum;
    }
  }
  float Th = 1.0; vec3 Lh = vec3(0.0); bool put = mean > 1e8; float len = t1 - t0;
  for (int i = 0; i < uHaze + uNil; i++) {
    float k0 = float(i) / float(uHaze), k1 = float(i + 1) / float(uHaze), a = t0 < 1000.0 ? k0 * k0 : k0, b = t0 < 1000.0 ? k1 * k1 : k1, t = t0 + len * mix(a, b, jit), ds = len * (b - a);
    if (!put && t > mean) { Lh += Th * Lc; Th *= Tc; put = true; }
    vec3 p = P0 + RD * t; float h = RR - length(vec2(RR - p.y, p.x)), rho = exp(-max(h, 0.0) / 2300.0) * (1.0 - smoothstep(HALFW - 200.0, HALFW + 500.0, abs(p.z))); if (rho < 0.002) continue;
    float day = dayAt(p); vec3 d = normalize(uSunF - p); float mu = dot(RD, d), ph = 0.75 + 0.5 * mu * mu + 0.55 * pow(max(mu, 0.0), 10.0), ext = rho * uPuff.y * 3.1e-5;
    vec3 S = sunHere(p, day) * vec3(0.42, 0.76, 1.3) * 0.118 * ph + vec3(0.016, 0.026, 0.05); float st = exp(-ext * ds); Lh += Th * (1.0 - st) * S; Th *= st;
  }
  if (!put) { Lh += Th * Lc; Th *= Tc; }
  L += T * Lh; T *= Th;
}
void main() {
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, nearNdc, 1.0); vec3 vd = normalize(v.xyz / v.w); RD = normalize(uRot * vd); P0 = uEye; float dist = min(viewDepth(vUv) / -vd.z, 9e5); gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  vec2 o2 = vec2(RR - P0.y, P0.x), d2 = vec2(-RD.y, RD.x); float a2 = dot(d2, d2);
  // Only between the two edges is there any air.
  float zz = abs(RD.z) < 1e-5 ? 1e-5 : RD.z, z0 = (-HALFW - 400.0 - P0.z) / zz, z1 = (HALFW + 400.0 - P0.z) / zz, s0 = max(0.0, min(z0, z1)), s1 = min(dist, max(z0, z1)); if (s1 <= s0) return;
  vec2 outer = a2 < 1e-7 ? (dot(o2, o2) < RR * RR ? vec2(-1e9, 1e9) : vec2(1.0, -1.0)) : hit(o2, d2, a2, RR + 60.0), inner = hit(o2, d2, a2, RR - 12000.0); if (outer.y <= outer.x) return; s0 = max(s0, outer.x); s1 = min(s1, outer.y); if (s1 <= s0) return;
  float jit = ign(gl_FragCoord.xy), T = 1.0; vec3 L = vec3(0.0);
  if (inner.y > inner.x) { side(s0, min(s1, inner.x), jit, L, T, o2, d2, a2); side(max(s0, inner.y), s1, jit, L, T, o2, d2, a2); } else side(s0, s1, jit, L, T, o2, d2, a2);
  gl_FragColor = vec4(L, T);
}`;

/** The air in it, and the clouds: drawn small and laid over the picture by its depth. */
export class Air {
  /** How much cloud there is (about nought), how thick the haze is, and how dark the weather. */ readonly puff = new THREE.Vector4(0.03, 1, 0, 0);
  readonly mesh: THREE.Mesh; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam = new THREE.Camera(); private quad: THREE.Mesh; private m: THREE.ShaderMaterial[]; private scale: number; private q = new THREE.Matrix4();
  constructor(private world: World, private L: RingLight) {
    const u = <T>(value: T) => ({ value }), D = world.pipe.depthUniforms, depth = { uDepth: D.uDepth, uLogFar: D.uLogFar }, o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, t = world.tier;
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o); this.scale = { least: 0.26, low: 0.36, medium: 0.48, high: 0.55 }[t];
    const mat = (g: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: g, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.m = [mat(MARCH, { ...L.u, ...depth, uInvProj: u(new THREE.Matrix4()), uRot: u(new THREE.Matrix3()), uSteps: u({ least: 9, low: 13, medium: 22, high: 32 }[t]), uHaze: u({ least: 5, low: 6, medium: 9, high: 12 }[t]), uPuff: u(this.puff) }), mat(SMOOTH, { ...depth, uSky: u(this.a.texture), uTexel: u(new THREE.Vector2()) }), mat(LAY, { ...depth, uSky: u(this.b.texture), uTexel: u(new THREE.Vector2()) })];
    Object.assign(this.m[2]!, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m[0]); this.quad.frustumCulled = false; this.scene.add(this.quad); this.mesh = new THREE.Mesh(this.quad.geometry, this.m[2]); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000; this.mesh.onBeforeRender = (r, _s, c) => this.draw(r as THREE.WebGLRenderer, c as THREE.PerspectiveCamera); this.mesh.visible = false; world.fx.add(this.mesh);
    void world.pipe.warm.ahead(this.scene, this.cam, this.quad, [[this.m[0]!, this.a], [this.m[1]!, this.b]]).then(() => { this.mesh.visible = true; });
  }
  /** Turning the ring's axes into the system's. */ readonly quat = new THREE.Quaternion();
  private draw(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    const u = this.m[0]!.uniforms, S = this.world.pipe.size, w = Math.max(2, Math.ceil(S.x * this.scale)), h = Math.max(2, Math.ceil(S.y * this.scale)); if (this.a.width !== w || this.a.height !== h) { this.a.setSize(w, h); this.b.setSize(w, h); }
    u.uInvProj!.value = cam.projectionMatrixInverse; this.q.makeRotationFromQuaternion(q0.copy(this.quat).invert()).multiply(cam.matrixWorld).premultiply(this.L.toFrame); (u.uRot!.value as THREE.Matrix3).setFromMatrix4(this.q);
    for (const m of [this.m[1]!, this.m[2]!]) (m.uniforms.uTexel!.value as THREE.Vector2).set(1 / w, 1 / h);
    const was = r.getRenderTarget(); for (const [m, t] of [[this.m[0]!, this.a], [this.m[1]!, this.b]] as const) { this.quad.material = m; r.setRenderTarget(t); r.render(this.scene, this.cam); } r.setRenderTarget(was);
  }
  dispose() { this.world.fx.remove(this.mesh); this.a.dispose(); this.b.dispose(); this.quad.geometry.dispose(); for (const m of this.m) m.dispose(); }
}
const q0 = new THREE.Quaternion();
