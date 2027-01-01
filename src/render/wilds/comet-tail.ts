import * as THREE from 'three';
import { clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';

/**
 * The comet from anywhere: a fan of dust that falls behind as it goes, a thin blue tail of gas that does not, and the glow round the head. Worked out dot by
 * dot along the line of sight, small, with a different set of steps each frame laid over the frames before, and then put into the picture under what glows.
 * Kilometres, in the comet’s own axes (see comet-shape.ts).
 */
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const MARCH = /* glsl */ `
precision highp float; precision highp sampler3D; layout(location = 1) out vec4 oFar;
varying vec2 vUv; uniform highp sampler3D uVol; uniform vec3 uEye, uStarC, uTint; uniform mat3 uRot; uniform vec2 uTan; uniform float uFrame, uTime, uBloom, uDust, uVeil; uniform vec4 uBurst; uniform int uSteps;
${DEPTH_GLSL}
void main() {
  vec3 vd = vec3((vUv * 2.0 - 1.0) * uTan, -1.0), rd = normalize(uRot * vd); float room = min(viewDepth(vUv) * length(vd) * 0.001, 900.0);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); oFar = vec4(400.0, room, 0.0, 1.0);
  vec3 inv = 1.0 / (rd + (1.0 - step(1e-5, abs(rd))) * 1e-5), h0 = (vec3(-30.0, -32.0, -34.0) - uEye) * inv, h1 = (vec3(228.0, 32.0, 92.0) - uEye) * inv, lo = min(h0, h1), hi = max(h0, h1);
  float t = max(max(max(lo.x, lo.y), lo.z), 0.0), t1 = min(min(min(hi.x, hi.y), hi.z), room); if (t >= t1) return;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399), T = 1.0, D = 0.0, W = 0.0; vec3 C = vec3(0.0);
  // Looking towards the star every grain is lit from behind.
  float mu = clamp(-rd.x, 0.0, 1.0), ph = 0.8 + 0.55 * mu * mu * mu; bool first = true;
  for (int i = 0; i < uSteps; i++) {
    if (t >= t1 || T < 0.02) break;
    vec3 p = uEye + rd * t; float x = max(p.x, 0.0), u = p.z - 0.0009 * x * x, w = 1.5 + 0.125 * x, th = 1.1 + 0.055 * x, wi = 0.5 + 0.024 * x, r = length(p);
    float a = length(vec2(u / w, p.y / th)), b = length(p.yz) / wi, dt = min(min(th * max(0.42, (a - 2.0) * 0.8), wi * max(0.6, (b - 2.0) * 0.8)), max(r * 0.24, 0.22)) + 0.011 * t;
    if (first) { t += dt * jit; first = false; continue; }
    dt = min(dt, t1 - t + 1e-4); float near = 0.05 + 0.95 * smoothstep(2.0, 26.0, t), lod = clamp(log2(0.3 + t * 0.012), 0.0, 3.0), dust = 0.0, ion = 0.0, rose = 0.0, f0 = 0.5, on = smoothstep(-0.8, 2.5, p.x) * (1.0 - smoothstep(150.0, 214.0, p.x));
    if (a < 2.6 && on > 0.0) {
      // Streamers lie along it, finer ones across the grain of the big ones, and all of it is on the move.
      float n = textureLod(uVol, vec3(u / w * 0.34 + 0.2, p.y / th * 0.16, p.x * 0.0052 - uTime * 0.0021), lod).r, f = textureLod(uVol, vec3(u / w * 1.13 + p.x * 0.0021, p.y / th * 0.42 + 0.3, p.x * 0.0026 - uTime * 0.0034), lod).g, k = textureLod(uVol, vec3(p.x * 0.021 - uTime * 0.012, p.y * 0.05, u * 0.06), lod).b;
      float s = smoothstep(0.34, 0.72, n * 0.55 + f * 0.45); dust = exp(-a * a * 1.15) * on * (0.06 + 2.6 * s * s * s) * (0.5 + k) * exp(-x * 0.0098) * 1.7 / sqrt(th); rose = smoothstep(0.42, 0.62, f) * uBloom; f0 = f;
      dust *= mix(1.0, smoothstep(0.02, 0.5, abs(p.y) / th), uVeil * (1.0 - smoothstep(6.0, 26.0, t)));
    }
    if (b < 2.6 && on > 0.0) { float an = x * 0.021 + 0.7 * sin(x * 0.05 - uTime * 0.11), c = cos(an), s = sin(an); vec2 q = vec2(c * p.y - s * p.z, s * p.y + c * p.z) / wi; float n = textureLod(uVol, vec3(q * 0.42 + 0.5, p.x * 0.0035 - uTime * 0.011), lod).g, m = textureLod(uVol, vec3(q * 0.13, p.x * 0.011 - uTime * 0.02), lod).r; float s2 = smoothstep(0.44, 0.7, n); ion = exp(-b * b * 0.9) * on * (0.10 + 3.0 * s2 * s2) * (0.3 + 1.3 * m) * exp(-x * 0.006) * 1.0 / sqrt(wi); }
    float glow = 0.8 * exp(-r / 5.0) / (0.35 + r * r * 0.14), hood = r - p.x; glow += 0.014 * exp(-r / 16.0) * (0.4 + exp(-(hood - 13.0) * (hood - 13.0) * 0.12) + exp(-(hood - 7.0) * (hood - 7.0) * 0.35)); if (r < 26.0) { float n = textureLod(uVol, p / max(r, 0.4) * 0.55 + vec3(0.0, 0.0, 0.4 - r * 0.02 + uTime * 0.004), 0.0).r; glow *= 0.25 + 2.2 * smoothstep(0.35, 0.75, n); }
    glow *= (1.0 - smoothstep(17.0, 30.0, r)) * smoothstep(2.9, 4.6, r) * mix(0.3, 1.0, smoothstep(6.0, 34.0, length(uEye)));
    // The ring that goes out when it breaks.
    if (uBurst.w > 0.0) { float e = abs(r - uBurst.x) / (0.6 + uBurst.x * 0.09); glow += uBurst.w * exp(-e * e) * (0.3 + 0.7 * textureLod(uVol, p / max(r, 0.4) * 0.8, 0.0).r); }
    float d = (dust * uDust + glow) * near; if (d + ion > 1e-5) {
      vec3 col = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.74, 0.46), smoothstep(4.0, 110.0, p.x + (f0 - 0.5) * 60.0)) * uStarC * dust * uDust; col = mix(col, vec3(1.0, 0.36, 0.52) * dust * 1.5, rose * 0.85); col = (col + mix(mix(uTint, vec3(1.0, 0.75, 0.82), uBloom * 0.35), vec3(1.0, 0.97, 0.9), smoothstep(7.0, 0.5, r) * 0.7) * glow * 1.5) * ph * near + vec3(0.17, 0.42, 1.0) * ion * 1.5 * near;
      float ex = d * 0.42 + ion * 0.06, al = 1.0 - exp(-ex * dt), g = ex > 1e-5 ? al / ex : dt; C += T * col * g; D += T * al * t; W += T * al; T *= 1.0 - al;
    }
    t += dt;
  }
  gl_FragColor = vec4(min(C, vec3(30.0)), T); oFar = vec4(W > 0.002 ? D / W : 400.0, room, 0.0, 1.0);
}`;
const BLEND = /* glsl */ `
precision highp float; layout(location = 1) out vec4 oFar; varying vec2 vUv; uniform sampler2D uNow, uNowFar, uWas, uWasFar; uniform vec3 uMove; uniform mat3 uRot, uWasRot; uniform vec2 uTan, uWasTan, uTexel; uniform float uKeep;
void main() {
  vec4 c = texture2D(uNow, vUv), m = c, m2 = c * c; oFar = texture2D(uNowFar, vUv); float n = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec2 u = vUv + vec2(float(x), float(y)) * uTexel; float g = texture2D(uNowFar, u).g; if (abs(log(max(min(g, 90.0), 1e-4) / max(min(oFar.g, 90.0), 1e-4))) > 0.4) continue; vec4 q = texture2D(uNow, u); m += q; m2 += q * q; n += 1.0; }
  m /= n; vec4 sd = sqrt(max(m2 / n - m * m, 0.0)) * 1.5; vec3 v = transpose(uWasRot) * (uRot * normalize(vec3((vUv * 2.0 - 1.0) * uTan, -1.0)) * min(oFar.r, 400.0) + uMove); vec2 uv = v.xy / (max(-v.z, 1e-4) * uWasTan) * 0.5 + 0.5, e = abs(uv - 0.5); float ok = v.z < 0.0 && max(e.x, e.y) < 0.5 ? uKeep : 0.0, far = texture2D(uWasFar, uv).g;
  ok *= 1.0 - smoothstep(0.25, 0.6, abs(log(max(far, 1e-4) / max(oFar.g, 1e-4)))) * step(min(far, oFar.g), 60.0); gl_FragColor = max(mix(m * 0.6 + c * 0.4, clamp(texture2D(uWas, uv), m - sd, m + sd), ok), vec4(0.0));
}`;
const LAY = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uTex, uFar; uniform vec2 uSize, uTan; uniform float uGain;
${DEPTH_GLSL}
void main() {
  float room = min(viewDepth(vUv) * length(vec3((vUv * 2.0 - 1.0) * uTan, 1.0)) * 0.001, 900.0); vec2 g = vUv * uSize - 0.5, b = floor(g), f = g - b; vec4 c = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), u = (b + o + 0.5) / uSize; float far = textureLod(uFar, u, 0.0).g, k = ((o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 1e-3) / (0.02 + abs(log(max(room, 1e-4) / max(far, 1e-4)))); c += textureLod(uTex, u, 0.0) * k; w += k; }
  c /= max(w, 1e-5); gl_FragColor = vec4(c.rgb * uGain, 1.0 - clamp(c.a, 0.0, 1.0));
}`;
const u = <T>(value: T) => ({ value });
const LOOKS = { least: { share: 0.26, steps: 26, dots: 3500 }, low: { share: 0.33, steps: 34, dots: 7000 }, medium: { share: 0.42, steps: 48, dots: 15000 }, high: { share: 0.5, steps: 64, dots: 24000 } } as const;

export class Tail {
  /** Kilometres, own axes. */ readonly eye = new THREE.Vector3(); readonly rot = new THREE.Matrix3(); gain = 1; private tan = new THREE.Vector2(1, 1); readonly dots: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private hold: Floating;
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private march: THREE.ShaderMaterial; private blend: THREE.ShaderMaterial;
  private now!: THREE.WebGLRenderTarget; private a!: THREE.WebGLRenderTarget; private b!: THREE.WebGLRenderTarget; private w = 0; private h = 0; private wasEye = new THREE.Vector3(); private wasRot = new THREE.Matrix3(); private wasTan = new THREE.Vector2(1, 1); private fresh = true; private frame = 0; private back = new THREE.Quaternion(); private q = new THREE.Quaternion(); private m4 = new THREE.Matrix4(); private look; readonly time = { value: 0 };
  /** Blossom in it, 0 to 1; how thick the dust is; how far it stands back from the river; and the ring: km out, and how bright. */ readonly mood = { bloom: u(0), dust: u(1), veil: u(0), burst: u(new THREE.Vector4(0, 0, 0, 0)) };
  constructor(private world: World, private at: THREE.Vector3, readonly turn: THREE.Quaternion, star: THREE.Color, tint: THREE.Color, seed: number) {
    this.look = LOOKS[world.tier]; this.back.copy(turn).invert(); const D = world.pipe.depthUniforms, raw = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.march = raw(MARCH, { ...D, uVol: u(world.tex.volume), uEye: u(this.eye), uRot: u(this.rot), uTan: u(this.tan), uFrame: u(0), uTime: this.time, uStarC: u(star), uTint: u(tint), uSteps: u(this.look.steps), uBloom: this.mood.bloom, uDust: this.mood.dust, uVeil: this.mood.veil, uBurst: this.mood.burst });
    this.blend = raw(BLEND, { uNow: u(null), uNowFar: u(null), uWas: u(null), uWasFar: u(null), uMove: u(new THREE.Vector3()), uRot: u(this.rot), uWasRot: u(this.wasRot), uTan: u(this.tan), uWasTan: u(this.wasTan), uTexel: u(new THREE.Vector2()), uKeep: u(0) });
    const lay = raw(LAY, { ...D, uTex: u(null), uFar: u(null), uSize: u(new THREE.Vector2()), uTan: u(this.tan), uGain: u(1) }); lay.transparent = true; lay.blending = THREE.CustomBlending; lay.blendSrc = THREE.OneFactor; lay.blendDst = THREE.OneMinusSrcAlphaFactor;
    const g = new THREE.PlaneGeometry(2, 2); this.quad = new THREE.Mesh(g, this.march); this.quad.frustumCulled = false; this.scene.add(this.quad); this.mesh = new THREE.Mesh(g, lay); this.mesh.frustumCulled = false; this.mesh.renderOrder = -90; this.mesh.onBeforeRender = () => this.paint();
    // What glitters: ice, all the way from the head to the end, always going the same way.
    const N = this.look.dots, r = new Rng(seed), P = new Float32Array(N * 4), S = new Float32Array(N * 3); for (let i = 0; i < N; i++) { P.set([r.next(), r.gauss(), r.gauss(), r.next()], i * 4); S.set([P[i * 4]!, P[i * 4 + 1]!, P[i * 4 + 2]!], i * 3); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(S, 3)); G.setAttribute('aP', new THREE.BufferAttribute(P, 4));
    this.dots = new THREE.Points(G, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...D, uT: this.time, uBloom: this.mood.bloom, uPart: u(0) }, vertexShader: /* glsl */ `attribute vec4 aP; uniform float uT, uBloom; uniform vec2 uRes; varying vec3 vC; varying float vZ;
      void main() {
        float kind = fract(aP.w * 13.7), sp = 0.6 + 0.8 * fract(aP.w * 51.3); vec3 p; float s, dim; vec3 c;
        if (kind < 0.2) { s = fract(aP.x + uT * 0.008 * sp); float r = 2600.0 + 17000.0 * s; vec3 d = normalize(vec3(aP.y - 0.2, aP.z, aP.w * 4.0 - 2.0) + 1e-3); p = d * r; p.x += s * s * 14000.0; dim = (1.0 - s) * smoothstep(0.0, 0.1, s); c = vec3(0.75, 1.0, 0.95); }
        else { s = fract(aP.x + uT * 0.0016 * sp); float x = s * s * 190e3 + 1500.0; bool gas = kind > 0.86; float k = gas ? 250.0 + 0.016 * x : 700.0 + 0.062 * x; p = vec3(x, aP.y * (gas ? k : 500.0 + 0.022 * x), aP.z * k + (gas ? 0.0 : 0.9e-6 * x * x)); dim = smoothstep(0.0, 0.05, s) * (1.0 - s * 0.85); c = gas ? vec3(0.35, 0.6, 1.3) : mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.42, 0.6), uBloom * step(0.45, fract(aP.w * 7.7))); }
        vec4 v = modelViewMatrix * vec4(p, 1.0); float d = length(v.xyz), pix = projectionMatrix[1][1] * uRes.y * 0.5, big = 5.0 + 22.0 * pow(fract(aP.w * 91.1), 6.0), px = big * pix / max(d, 1.0), sz = clamp(px, 1.5, 9.0), tw = sin(uT * (0.7 + 2.5 * fract(aP.w * 33.0)) + aP.w * 400.0); tw = 0.25 + 2.4 * smoothstep(0.72, 1.0, tw);
        vC = c * dim * tw * min(1.0, sqrt(px / sz + 0.004)) * smoothstep(150.0, 900.0, d) * 1.7; vZ = -v.z; gl_PointSize = sz; gl_Position = projectionMatrix * v;
      }`, fragmentShader: /* glsl */ `varying vec3 vC; varying float vZ; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); gl_FragColor = vec4(vC * exp(-r * 3.0) * smoothstep(1.0, 0.5, r), 0.0); }` })); this.dots.frustumCulled = false; this.dots.renderOrder = 3; this.hold = new Floating(world, at); this.hold.quaternion.copy(turn); this.hold.add(this.dots);
  }
  async ready(): Promise<void> { const r = this.world.renderer, was = r.getRenderTarget(); this.size(); for (const [m, t] of [[this.march, this.now], [this.blend, this.a]] as const) { this.quad.material = m; r.setRenderTarget(t); const p = r.compileAsync(this.scene, this.cam); r.setRenderTarget(was); await p; } }
  show() { this.world.fx.add(this.mesh, this.hold); }
  private size() { const P = this.world.pipe.size, w = Math.max(8, Math.round(P.x * this.look.share)), h = Math.max(8, Math.round(P.y * this.look.share)); if (this.now && w === this.w && h === this.h) return; this.w = w; this.h = h; this.drop(); const make = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.now = make(); this.a = make(); this.b = make(); this.fresh = true; }
  private drop() { this.now?.dispose(); this.a?.dispose(); this.b?.dispose(); }
  private rel = new THREE.Vector3();
  private paint() {
    const w = this.world, r = w.renderer, was = r.getRenderTarget(), C = w.camera, U = this.march.uniforms, B = this.blend.uniforms, L = this.mesh.material.uniforms; this.size(); this.wasEye.copy(this.eye); this.wasRot.copy(this.rot); this.wasTan.copy(this.tan);
    this.eye.copy(this.rel.copy(w.camPos).sub(this.at).applyQuaternion(this.back).multiplyScalar(0.001)); this.q.copy(this.back).multiply(C.quaternion); this.rot.setFromMatrix4(this.m4.makeRotationFromQuaternion(this.q)); this.tan.set(C.projectionMatrixInverse.elements[0]!, C.projectionMatrixInverse.elements[5]!); U.uFrame!.value = this.frame = (this.frame + 1) % 1024;
    const move = this.wasEye.distanceTo(this.eye); B.uKeep!.value = this.fresh || move > 9 ? 0 : clamp(0.92 - move * 0.6, 0.6, 0.92); (B.uMove!.value as THREE.Vector3).copy(this.eye).sub(this.wasEye); B.uNow!.value = this.now.textures[0]; B.uNowFar!.value = this.now.textures[1]; B.uWas!.value = this.a.textures[0]; B.uWasFar!.value = this.a.textures[1]; (B.uTexel!.value as THREE.Vector2).set(1 / this.w, 1 / this.h);
    this.quad.material = this.march; r.setRenderTarget(this.now); r.render(this.scene, this.cam); this.quad.material = this.blend; r.setRenderTarget(this.b); r.render(this.scene, this.cam); const t = this.a; this.a = this.b; this.b = t; this.fresh = false; r.setRenderTarget(was);
    L.uTex!.value = this.a.textures[0]; L.uFar!.value = this.a.textures[1]; (L.uSize!.value as THREE.Vector2).set(this.w, this.h); L.uGain!.value = this.gain;
  }
  dispose() { this.mesh.removeFromParent(); this.hold.removeFromParent(); this.drop(); this.mesh.geometry.dispose(); for (const m of [this.mesh.material, this.march, this.blend, this.dots.material]) m.dispose(); this.dots.geometry.dispose(); }
}
