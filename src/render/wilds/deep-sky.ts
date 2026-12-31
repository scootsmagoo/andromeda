import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import { EYE, HIGH, JET, LID, LOW, type DeepPlan } from '../../game/wilds/deep/plan';
import type { PlanetBody } from '../planet';
import { DEPTH_GLSL, FULLSCREEN_VERT, NOISE_GLSL } from '../shaders/common';
import { REAL_GLSL } from '../sums';
import type { World } from '../world';

type V3 = THREE.Vector3;
const ROWS = 4, WIDE = 256, REACH = 170e3;

/** Where the light is, for whatever is in there: the tables of the plan as a small picture, and the sun coming down the eye. Axes are those of the eye. */
export const DEEP_LIGHT = /* glsl */ `
uniform sampler2D uProf; uniform vec3 uSun, uSunE; uniform float uBend, uEye;
vec4 slab(float alt, float row) { return textureLod(uProf, vec2(clamp((alt - ${LOW.toFixed(1)}) / ${(HIGH - LOW).toFixed(1)}, 0.002, 0.998), (row + 0.5) / ${ROWS}.0), 0.0); }
float altOf(vec3 p) { return p.y + dot(p.xz, p.xz) * uBend; }
// The part of the sun that comes in by the eye. It stands at a slant, so one wall is bright and the other is not.
float eyeLit(vec3 p, float alt) {
  if (alt > 2000.0) return 1.0;
  vec2 q = p.xz + uSun.xz * ((2000.0 - alt) / max(uSun.y, 0.15));
  return uEye * smoothstep(${(EYE * 1.12).toFixed(1)}, ${(EYE * 0.9).toFixed(1)}, length(q)) * smoothstep(-19.0e3, -12.5e3, alt);
}
vec3 sunHere(vec3 p, float alt, vec4 row) { return uSunE * mix(row.rgb, vec3(1.0, 0.9, 0.76), eyeLit(p, alt)); }
`;

const FIELD = /* glsl */ `
uniform highp sampler3D uVol; uniform vec3 uDrift; uniform float uT, uSwirl, uWell; uniform vec4 uGap;
const float EYE_R = ${EYE.toFixed(1)};
// 1 in the middle of the pipe of the jet, 0 at its wall, less outside.
float pipeAt(vec3 p, float alt, out float round_) { vec2 c = p.xz - vec2(${JET.x.toFixed(1)}, 0.0); round_ = 0.0; float d = length(vec2(length(c) - ${JET.r.toFixed(1)}, alt - ${JET.y.toFixed(1)})); if (d < 6000.0) round_ = atan(c.y, -c.x) * ${JET.r.toFixed(1)}; return d; }
/** How much cloud there is at a place, 0 to 1; under 0 it says how far from being cloud it is. */
float cloud(vec3 p, float alt, vec4 row, float tall, float far, bool fine) {
  float r = length(p.xz), near = exp(-r / 42000.0), a = uSwirl * uEye * (near * 2.6 * log2(1.0 + r / 9000.0) + uT * 0.0016 * near), cs = cos(a), sn = sin(a);
  vec3 q = vec3(cs * p.x - sn * p.z, alt, sn * p.x + cs * p.z) + uDrift; float cut = row.r;
  float big = textureLod(uVol, q * vec3(1.0 / 150e3, 1.0 / 210e3, 1.0 / 150e3), 0.0).b - 0.5;
  // The eye: a well with a wall round it, and the wall stands higher than the rest.
  if (r < 60000.0 && alt > -24000.0) {
    float deepK = smoothstep(${(LID - 3500).toFixed(1)}, ${(LID + 1500).toFixed(1)}, alt), R = EYE_R * mix(0.72, 1.0, smoothstep(${LID.toFixed(1)}, 3000.0, alt)) * (1.0 + big * 0.22);
    cut += uEye * deepK * (0.5 * smoothstep(1.06, 0.9, r / R) - 0.2 * exp(-pow((r / R - 1.25) / 0.22, 2.0)) * smoothstep(9500.0, 5000.0, alt));
  }
  cut -= big * 0.34 * mix(1.0, smoothstep(17000.0, 34000.0, r), uEye * smoothstep(-20000.0, -14000.0, alt));
  vec3 s = vec3(1.0, 1.0 / max(tall, 0.3), 1.0);
  float d = textureLod(uVol, q * s / 46e3, 0.0).r * 0.56 + textureLod(uVol, q * s / 13.7e3 + 0.31, 0.0).r * 0.44;
  // The road the cable goes down, and room round whatever is on its way up.
  if (alt < -9000.0 && alt > -33000.0) cut += uWell * 0.34 * smoothstep(alt > -26000.0 ? 1150.0 : 2100.0, alt > -26000.0 ? 380.0 : 700.0, r) * smoothstep(-32500.0, -30500.0, alt);
  if (uGap.w > 0.0) cut += 0.5 * smoothstep(1.5, 0.75, length(p - uGap.xyz) / uGap.w);
  d -= cut;
  if (alt < -26000.0 && alt > -40000.0) {
    float ang, w = pipeAt(p, alt, ang);
    if (w < 4200.0) {
      // Streaks a mile long, going round it like the thread in a barrel.
      vec2 c = p.xz - vec2(${JET.x.toFixed(1)}, 0.0); float turn = atan(alt - ${JET.y.toFixed(1)}, length(c) - ${JET.r.toFixed(1)});
      vec3 k = vec3((ang - uT * ${(JET.run * 0.6).toFixed(1)}) / 26e3, turn * 0.32 + ang / 21e3, w / 5200.0);
      float st = textureLod(uVol, k, 0.0).r * 0.6 + textureLod(uVol, k * vec3(3.0, 2.0, 2.0) + 0.4, 0.0).r * 0.4, wall = smoothstep(${(JET.tube * 0.9).toFixed(1)}, ${(JET.tube * 1.25).toFixed(1)}, w) * smoothstep(4200.0, 1500.0, w);
      d = mix(d, st - 0.47, wall) - 0.8 * smoothstep(${(JET.tube * 1.2).toFixed(1)}, ${(JET.tube * 0.7).toFixed(1)}, w);
    }
  }
  if (fine && d > -0.12 && d < 0.35) {
    float e = textureLod(uVol, q / 3700.0, 0.0).r * 0.6 + (far < 9000.0 ? textureLod(uVol, q / 930.0, 0.0).g * 0.4 : 0.2);
    d -= (1.0 - e) * row.b * 1.7 * (1.0 - smoothstep(0.05, 0.35, d)) - row.b * 0.5;
  }
  return d;
}
`;

const MARCH = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform mat4 uInvProj; uniform mat3 uCamRot, uSite; uniform vec3 uCam; uniform int uSteps, uTaps; uniform float uReach, uOpen, uCamAlt, uLidK;
uniform vec3 uTint0, uTint1, uTint2, uHeat, uSpark; uniform vec4 uFlash[3];
${DEPTH_GLSL}
${NOISE_GLSL}
${DEEP_LIGHT}
${FIELD}
void main() {
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, nearNdc, 1.0);
  vec3 vd = normalize(v.xyz / v.w), rd = normalize(uSite * (uCamRot * vd));
  float dist = viewDepth(vUv) / -vd.z, solid = 1.0;
  // The painted ball is not in the way of anything: the real clouds go down through it.
  { float r0 = 0.5 / uBend, b = rd.y * (r0 + uCam.y) + dot(rd.xz, uCam.xz), c = (uCamAlt) * (2.0 * r0 + uCamAlt), D = b * b - c; if (uCamAlt > 0.0 && D > 0.0 && b < 0.0 && dist > uCamAlt * (2.0 * r0 + uCamAlt) / (-b + sqrt(D)) * 0.985 - 400.0) solid = 0.0; }
  if (dist > uReach) solid = 0.0;
  float tmax = solid > 0.5 ? dist : uReach, t = 0.0;
  // From high above, straight to where there is something.
  float top = 14000.0; if (uCamAlt > top) { if (rd.y >= -0.002) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } t = max(0.0, (uCamAlt - top) / -rd.y * 0.96); }
  float jit = ign(gl_FragCoord.xy), cosS = dot(rd, uSun);
  float hg1 = 0.35 / pow(max(1.36 - 1.2 * cosS, 0.05), 1.5), hg2 = 0.6 / pow(max(1.06 + 0.5 * cosS, 0.05), 1.5), phase = 0.3 + 0.5 * hg1 + 0.14 * hg2, soft = 0.55 + 0.35 * hg1;
  vec3 L = vec3(0.0), lastAir = vec3(0.0); float T = 1.0, dsum = 0.0, wsum = 0.0, grain = 90.0, d = -0.2, ext = 0.0;
  t += grain * jit; int i = 0; float stride = 0.0, miss = 0.0; bool close = false;
  for (; i < uSteps + uNil; i++) {
    if (t >= tmax) break;
    // Long steps over the gaps. The first that lands in cloud is taken back and gone over again in short ones, which grow as it gets thicker.
    float ds = close ? max(grain * 0.7, t * 0.011) * (1.0 + stride) : max(grain * 1.3, t * (0.035 + min(max(-d, 0.0) * 0.42, 0.11)));
    ds = min(ds, tmax - t + 1.0); vec3 p = uCam + rd * (t + ds * (0.2 + 0.6 * jit)); float alt = altOf(p);
    if (alt > 16000.0) { t += max(ds, 1200.0); d = -1.0; continue; }
    vec4 r0 = slab(alt, 0.0), r1 = slab(alt, 1.0), r2 = slab(alt, 2.0), r3 = slab(alt, 3.0);
    d = cloud(p, alt, r0, r2.a, t, true);
    if (!close && d > 0.0 && ds > grain * 1.5) { close = true; stride = 0.0; miss = 0.0; continue; }
    if (close) { if (d > 0.0) { stride += 0.22; miss = 0.0; } else { stride *= 0.5; if (++miss > 2.0) close = false; } }
    float dn = clamp(d * 6.0, 0.0, 1.0), sig = r0.g * dn, hz = r0.a; ext = sig + hz;
    vec3 sun = sunHere(p, alt, r1); float flash = 0.0;
    for (int k = 0; k < 3; k++) { vec3 e = p - uFlash[k].xyz; flash += uFlash[k].w / (1.0 + dot(e, e) * 1.2e-7); }
    float ed = 1.0; if (alt < -26000.0 && alt > -40000.0) { float g; float w = pipeAt(p, alt, g); ed = 1.0 + 9.0 * exp(-w / 900.0); }
    lastAir = r3.rgb + sun * soft * 0.045 * (0.35 + r3.rgb);
    vec3 S = lastAir * hz + uSpark * flash * hz * 0.35 + uSpark * 0.02 * (ed - 1.0) * hz;
    if (dn > 0.001) {
      // Shade: how much more cloud there is on the way to the light, which is the sun up here and the fire down there.
      vec3 to = normalize(mix(uSun, vec3(0.0, -1.0, 0.0), r1.a)); float od = dn * 0.35;
      for (int k = 0; k < uTaps; k++) { float far = k == 0 ? 750.0 : 2600.0; vec3 q = p + to * far; float qa = altOf(q); od += clamp(cloud(q, qa, slab(qa, 0.0), r2.a, 1e6, false) * 5.5, 0.0, 1.0) * (k == 0 ? 1.1 : 1.9); }
      float lit = exp(-od * 1.55) * 0.82 + exp(-od * 0.36) * 0.18, powder = 1.0 - 0.5 * exp(-dn * 4.0);
      float tone = textureLod(uVol, (p + uDrift) * vec3(1.0, 2.5, 1.0) / 120e3, 0.0).b;
      vec3 alb = mix(mix(uTint0, uTint2, smoothstep(0.4, 0.62, tone)), uTint1, smoothstep(0.5, 0.3, tone) * 0.7); alb = mix(alb, vec3(1.0), 0.22); alb = max(mix(vec3(dot(alb, vec3(0.3333))), alb, 1.25), vec3(0.0));
      vec3 amb = r2.rgb * (0.4 + 0.6 * lit) * (1.0 - 0.45 * dn);
      vec3 c = alb * (sun * lit * powder * phase * 1.35) * (1.0 - r1.a) + mix(alb, vec3(1.0), 0.5) * amb + uHeat * r1.a * r3.a * 1.6 * lit + uHeat * r1.a * 0.5 * lit * lit * smoothstep(-38000.0, -60000.0, alt);
      c += uSpark * flash * (0.35 + 0.65 * lit) * 1.1 + uSpark * 0.03 * (ed - 1.0);
      // The bed boils: cells of it, brighter at the seams.
      if (alt < -54000.0) {
        vec3 k = vec3(p.x, uT * 45.0, p.z); float s = abs(textureLod(uVol, k / 31000.0, 0.0).b - 0.5) * 60.0, s2 = abs(textureLod(uVol, k / 11000.0 + 0.4, 0.0).b - 0.5) * 46.0, hot = exp(-s * s) + 0.12 * exp(-s * s * 0.06) + 0.4 * exp(-s2 * s2);
        c += (uHeat * 1.6 + uHeat.rrg * 0.5 * hot) * r3.a * (0.03 + 4.2 * hot) * (0.05 + 0.95 * smoothstep(-24000.0, -43000.0, uCamAlt));
      }
      S += c * sig;
    }
    float st = exp(-ext * ds), w = T * (1.0 - st);
    L += w * S / max(ext, 1e-9); dsum += w * t; wsum += w; T *= st; t += ds;
    if (T < 0.012) { T = 0.0; break; }
  }
  // Out of steps: whatever is left is distance.
  if (t < tmax && T > 0.0 && i >= uSteps) { float st = exp(-ext * min(tmax - t, 60e3)); L += T * (1.0 - st) * lastAir; T *= st; }
  if (solid < 0.5) {
    float far = wsum > 0.0 ? dsum / wsum : 0.0, f = 1.0 - smoothstep(uReach * 0.55, uReach * 0.95, far) * smoothstep(1000.0, 14000.0, uCamAlt); L *= f; T = mix(1.0, T, f);
    // Under the clouds there is no sky and no far side, only more of the same.
    L += T * uLidK * lastAir; T *= 1.0 - uLidK;
  }
  L *= uOpen; T = mix(1.0, T, uOpen);
  gl_FragColor = vec4(L, T);
}`;

export const SMOOTH = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uSky; uniform vec2 uTexel;
${DEPTH_GLSL}
float far(vec2 u) { return min(viewDepth(u), 6e4); }
void main() {
  float d0 = far(vUv); vec4 a = vec4(0.0); float s = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = vUv + vec2(x, y) * uTexel; float d = far(u), w = 1.0 / (1.0 + 30.0 * abs(d - d0) / min(d, d0)); a += texture2D(uSky, u) * w; s += w; }
  gl_FragColor = a / s;
}`;
export const LAY = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uSky; uniform vec2 uTexel;
${REAL_GLSL}
${DEPTH_GLSL}
float far(vec2 u) { return min(viewDepth(u), 6e4); }
void main() {
  float d0 = far(vUv); vec2 g = vUv / uTexel - 0.5, b = floor(g), f = g - b; vec4 a = vec4(0.0); float s = 0.0;
  for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1), u = (b + o + 0.5) * uTexel; float d = far(u), w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) / (1.0 + 60.0 * abs(d - d0) / min(d, d0)); a += texture2D(uSky, u) * w; s += w; }
  // The ship itself, between dots that all saw past it: nothing is in front of it.
  a = mix(vec4(0.0, 0.0, 0.0, 1.0), a / max(s, 1e-4), smoothstep(0.0, 0.06, s));
  gl_FragColor = vec4(real(a.rgb), 1.0 - clamp(a.a, 0.0, 1.0));
}`;

const half = THREE.DataUtils.toHalfFloat;
/** The tables of a plan as a picture the card can look things up in. */
function table(p: DeepPlan) {
  const a = new Uint16Array(WIDE * ROWS * 4), put = (r: number, i: number, v: readonly number[]) => { for (let k = 0; k < 4; k++) a[(r * WIDE + i) * 4 + k] = half(v[k]!); };
  for (let i = 0; i < WIDE; i++) { const s = p.at(LOW + ((i + 0.5) / WIDE) * (HIGH - LOW)); put(0, i, [s.cut, s.sigma, s.ragged, s.haze]); put(1, i, [...s.sun, s.below]); put(2, i, [...s.amb, s.tall]); put(3, i, [...s.air, s.glow]); }
  const t = new THREE.DataTexture(a, WIDE, ROWS, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** Everything in there that is not a thing: cloud, haze, light and distance, laid over the finished scene by its depth. */
export class DeepSky {
  readonly mesh: THREE.Mesh; readonly prof: THREE.DataTexture;
  /** Shared with everything drawn by `DEEP_LIGHT`. */ readonly light: { uProf: THREE.IUniform; uSun: { value: V3 }; uSunE: { value: THREE.Color }; uBend: { value: number }; uEye: { value: number } };
  /** Lightning: where, and how bright just now. */ readonly flash = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
  /** Something vast on its way through: where, and how much room it makes. */ readonly gap = new THREE.Vector4();
  readonly drift = new THREE.Vector3();
  /** 0 in space to 1 inside. */ open = 0;
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private quad: THREE.Mesh;
  private march: THREE.ShaderMaterial; private smooth: THREE.ShaderMaterial; private lay: THREE.ShaderMaterial;
  constructor(private world: World, body: PlanetBody, plan: DeepPlan, /** From system axes to the eye's. */ private toSite: THREE.Matrix4, private camAt: (out: V3) => number) {
    const u = <T>(value: T) => ({ value }), P = world.pipe, D = P.depthUniforms, spec = P.spec, c = (x: readonly number[]) => new THREE.Color(x[0], x[1], x[2]), pale = (x: readonly number[]) => c(x).lerp(new THREE.Color(1, 1, 1), 0.12);
    this.prof = table(plan); this.drift.set(...plan.drift);
    this.light = { uProf: u(this.prof), uSun: u(new THREE.Vector3(0, 1, 0)), uSunE: u(body.sunE.clone()), uBend: u(0.5 / body.def.radius), uEye: u(1) };
    const depth = { uDepth: D.uDepth, uLogFar: D.uLogFar }, o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const tier = world.tier, steps = { least: 34, low: 46, medium: 68, high: 92 }[tier], mat = (f: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: f, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.march = mat(MARCH, {
      ...this.light, ...depth, uVol: u(world.tex.volume), uInvProj: u(new THREE.Matrix4()), uCamRot: u(new THREE.Matrix3()), uSite: u(new THREE.Matrix3()), uCam: u(new THREE.Vector3()), uCamAlt: u(0), uSteps: u(steps), uTaps: u(tier === 'least' ? 1 : 2), uReach: u(REACH), uOpen: u(0), uLidK: u(0), uNil: u(0),
      uDrift: u(this.drift), uT: u(0), uSwirl: u(plan.swirl), uWell: u(1), uGap: u(this.gap), uTint0: u(pale(plan.bands[0]!)), uTint1: u(pale(plan.bands[1]!)), uTint2: u(pale(plan.bands[2]!)), uHeat: u(c(plan.heat)), uSpark: u(c(plan.spark)), uFlash: u(this.flash),
    });
    this.smooth = mat(SMOOTH, { ...depth, uSky: u(this.a.texture), uTexel: u(new THREE.Vector2()) });
    this.lay = mat(LAY, { ...depth, uSky: u(this.b.texture), uTexel: u(new THREE.Vector2()) });
    Object.assign(this.lay, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.scale = Math.max(tier === 'least' ? 0.3 : 0.45, spec.cloudScale);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.march); this.quad.frustumCulled = false; this.scene.add(this.quad);
    // Before every other light that is laid over the picture, so that engines and sparks shine through.
    this.mesh = new THREE.Mesh(this.quad.geometry, this.lay); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000; this.mesh.visible = false;
    this.mesh.onBeforeRender = (r, _s, cam) => this.render(r as THREE.WebGLRenderer, cam as THREE.PerspectiveCamera);
    world.fx.add(this.mesh);
    // Asked for well before anybody is near enough to see it.
    const was = world.renderer.getRenderTarget(); world.renderer.setRenderTarget(this.a); for (const m of [this.smooth, this.march]) { this.quad.material = m; world.renderer.compile(this.scene, this.cam); } world.renderer.setRenderTarget(was);
  }
  private scale: number;
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) { this.quad.material = m; r.setRenderTarget(t); r.render(this.scene, this.cam); }
  private render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    const u = this.march.uniforms, S = this.world.pipe.size, w = Math.max(2, Math.ceil(S.x * this.scale)), h = Math.max(2, Math.ceil(S.y * this.scale));
    if (this.a.width !== w || this.a.height !== h) { this.a.setSize(w, h); this.b.setSize(w, h); }
    const alt = this.camAt(u.uCam!.value as V3); u.uCamAlt!.value = alt; u.uT!.value = this.world.time; u.uInvProj!.value = cam.projectionMatrixInverse;
    (u.uCamRot!.value as THREE.Matrix3).setFromMatrix4(cam.matrixWorld); (u.uSite!.value as THREE.Matrix3).setFromMatrix4(this.toSite);
    u.uReach!.value = Math.max(REACH, alt * 4.5); u.uOpen!.value = this.open; u.uLidK!.value = smoothstep(-13e3, -21e3, alt);
    (this.smooth.uniforms.uTexel!.value as THREE.Vector2).set(1 / w, 1 / h); (this.lay.uniforms.uTexel!.value as THREE.Vector2).set(1 / w, 1 / h);
    const was = r.getRenderTarget(); this.pass(r, this.march, this.a); this.pass(r, this.smooth, this.b); r.setRenderTarget(was);
  }
  dispose() { this.world.fx.remove(this.mesh); this.a.dispose(); this.b.dispose(); this.prof.dispose(); this.quad.geometry.dispose(); for (const m of [this.march, this.smooth, this.lay]) m.dispose(); }
}
