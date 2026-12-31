import * as THREE from 'three';
import { overlay, type Over } from '../pipeline';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { REAL_GLSL } from '../sums';
import type { World } from '../world';
import { DISC, ROUND, RS, WAVE } from '../../game/wilds/maw/well';

/**
 * What the Maw does to the picture. Light is followed through it for every other dot or so: where it comes out, and how much fire it met on the way, go into two
 * small pictures. The second pass, at full size, looks up what is really there in the direction the light came from: the scene as drawn where that is on the screen, and
 * the sky where it is not.
 */
const F = (n: number) => n.toFixed(4);
/** The height of the fire and the lie of its waves: the same sums as in well.ts, which the ship goes by. */
const FIRE = /* glsl */ `
uniform float uTime; uniform vec2 uBig;
float swell(float r) { return ${F(WAVE.high)} * smoothstep(${F(DISC.in)}, 4.4, r) * (1.0 - smoothstep(8.0, ${F(DISC.out)}, r)); }
float crestAt(float r, float th) { float p = ${F(WAVE.arms)} * (th - ${F(WAVE.turn)} * uTime) + ${F(WAVE.wind)} * log(r), c = 0.5 + 0.5 * cos(p + 0.45 * sin(p)); return c * c * c; }
float bigAt(float r) { float d = r - uBig.x, w = d > 0.0 ? 0.42 : 1.3; return uBig.y * exp(-d * d / (w * w)); }
`;
const MARCH = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 oFire; layout(location = 1) out vec4 oWay;
varying vec2 vUv;
${DEPTH_GLSL}
${NOISE_GLSL}
uniform vec2 uTan; uniform mat3 uRot; uniform vec3 uRo; uniform highp sampler3D uVol; uniform int uSteps; uniform float uStride, uFade, uJet; uniform vec4 uTorn;
${FIRE}
#define EDGE 24.0
vec3 heat(float t) {
  // From a dull coal through orange to blue white.
  return vec3(1.0, 0.1, 0.012) * smoothstep(0.02, 0.4, t) * 0.4 + vec3(1.0, 0.3, 0.045) * smoothstep(0.25, 0.75, t) * 1.2 + vec3(1.0, 0.74, 0.42) * smoothstep(0.62, 1.15, t) * 2.2 + vec3(0.55, 0.78, 1.25) * smoothstep(1.05, 1.75, t) * 3.4;
}
// Two copies of the grain, each wound up by the turning for a while and then let go of while the other is showing.
float grain(float r, float th, float y, float lod, float fine) {
  float w = ${F(ROUND / RS)} / (r * sqrt(r)), s = 0.0, k0 = uTime / 9.0;
  for (int i = 0; i < 2 + uNil; i++) {
    float k = fract(k0 + float(i) * 0.5), a = th - w * (k - 0.5) * 9.0, u = a * 0.1591549, id = float(i) * 0.37 + floor(k0 + float(i) * 0.5) * 0.191;
    // Long along the way it turns, thin across it.
    vec3 p = vec3(u * 2.0 + id, r * 0.13 + id * 1.7, y * 0.7 + id);
    float n = textureLod(uVol, p, lod).b * 0.5 + textureLod(uVol, vec3(u * 5.0, r * 0.55, y) + id * 2.3, lod + 0.4).r * 0.5;
    if (fine > 0.0) n += (textureLod(uVol, vec3(u * 23.0, r * 2.6, y * 3.0) + id, 0.0).r - 0.42) * 0.62 * fine + (textureLod(uVol, vec3(u * 97.0, r * 13.0, y * 9.0) - id, 0.0).g - 0.45) * 0.42 * fine * fine;
    s += n * (1.0 - abs(2.0 * k - 1.0));
  }
  return s;
}
void main() {
  vec3 vd = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float vl = length(vd); vec3 rd = uRot * (vd / vl);
  float D = viewDepth(vUv) * vl / ${F(RS)}, R = length(uRo), toward = -dot(uRo, rd);
  vec3 n0 = uRo / R; float c0 = dot(rd, n0), miss = sqrt(max(R * R - toward * toward, 0.0));
  // What is nearer than the hole stands in front of it all.
  bool near = D < max(toward, 1.6);
  float edge = 1.0 - smoothstep(0.6 * EDGE, EDGE, toward > 0.0 ? miss : R);
  oFire = vec4(0.0, 0.0, 0.0, 1.0); oWay = vec4(rd, near ? 1.0 : 0.0);
  float ta = 0.0;
  if (R > EDGE) { float d = EDGE * EDGE - miss * miss; if (toward < 0.0 || d <= 0.0) return; ta = toward - sqrt(d); if (near && D < ta) return; }
  // Somebody hanging still so far down sees the sky drawn together over their head.
  vec3 v = n0 * c0 + (rd - n0 * c0) / sqrt(max(1.0 - 1.0 / max(R, 1.02), 0.02)); v = mix(rd, v, edge);
  vec3 p = uRo + rd * ta, hv = cross(p, v); float h2 = dot(hv, hv), T = 1.0, gone = ta, jit = ign(gl_FragCoord.xy); vec3 col = vec3(0.0); bool hole = false;
  float t = 0.0;
  for (int i = 0; i < uSteps + uNil; i++) {
    float r = length(p); if (r < 1.0) { hole = true; break; } if (r > EDGE + 0.5 && dot(p, v) > 0.0) break;
    float dt = clamp((r - 0.55) * uStride, 0.05, 3.0);
    // Close to the fire the first steps are short: that is where its hills are.
    float over = abs(p.y); if (r < 12.5 && over < 1.6) dt = min(dt, min(0.02 + 0.2 * t, 0.55) + over * 0.4);
    if (r < 12.5 && r > 2.4 && over < 1.2) { float rh = length(p.xz), hh = (crestAt(max(rh, 1.0), atan(-p.z, p.x)) - 0.25) * swell(rh) + bigAt(rh); dt = min(dt, 0.09 + 0.012 * gone + abs(p.y - hh) * 1.3); }
    if (i == 0) dt *= 0.8 + 0.2 * jit;
    vec3 a = -1.5 * h2 * p / (r * r * r * r * r), vn = v + a * dt, q = p + vn * dt; float ds = length(q - p); bool last = false;
    if (near && gone + ds > D) { float k = clamp((D - gone) / ds, 0.0, 1.0); q = mix(p, q, k); ds *= k; last = true; }
    float ra = length(p.xz), rb = length(q.xz);
    if (min(ra, rb) < ${F(DISC.out + 1.6)} && max(ra, rb) > ${F(DISC.in - 0.35)}) {
      // How much of the layer this step went through, worked out and not guessed at, so that a long step cannot miss it.
      vec3 m = (p + q) * 0.5; float rm = max(length(m.xz), 0.5), th = atan(-m.z, m.x), hs = (crestAt(rm, th) - 0.25) * swell(rm) + bigAt(rm);
      float ya = p.y - hs, yb = q.y - hs, k = abs(ya - yb) > 1e-4 ? clamp(ya / (ya - yb), 0.0, 1.0) : 0.5;
      vec3 c = mix(p, q, k); float rr = length(c.xz); th = atan(-c.z, c.x);
      float cr = crestAt(rr, th), sw = swell(rr), bg = bigAt(rr); hs = (cr - 0.25) * sw + bg; ya = p.y - hs; yb = q.y - hs;
      float far = gone + ds * k, fine = 1.0 - smoothstep(1.0, 9.0, far), H = (0.03 + 0.01 * rr) * (1.0 - 0.72 * fine), x0 = clamp(ya / H, -3.0, 3.0), x1 = clamp(yb / H, -3.0, 3.0);
      float thick = abs(yb - ya) > 1e-3 * ds ? abs((tanh(x1 * 1.2) - tanh(x0 * 1.2)) / (yb - ya)) * H * 0.886 * ds : exp(-x0 * x0) * ds;
      float body = smoothstep(${F(DISC.in - 0.3)}, ${F(DISC.in + 0.55)}, rr) * (1.0 - smoothstep(${F(DISC.out - 3.2)}, ${F(DISC.out + 1.4)}, rr));
      if (thick * body > 1e-4) {
        float lod = clamp(log2(max(far, 1.0) * 0.12), 0.0, 3.0);
        float n = grain(rr, th, c.y - hs, lod, fine);
        // Torn into streamers toward the outside, and gaps swept clear.
        float ragged = smoothstep(6.0, ${F(DISC.out + 1.0)}, rr), lane = 0.5 + 0.5 * sin(rr * 5.3 + sin(rr * 2.1) * 1.7), f = smoothstep(0.2 + 0.34 * ragged, 0.62 + 0.16 * ragged, n + 0.06 * lane + 0.12 * cr * (sw + 0.02) * 6.0);
        float dens = body * (0.03 + 2.4 * f * f) * (1.0 + 1.5 * bg);
        // Thin about the ship itself, or there would be nothing to see from in it but the inside of a lampshade.
        dens *= 0.04 + 0.96 * smoothstep(0.03, 0.55, far);
        float tau = thick * dens * 9.0, al = 1.0 - exp(-min(tau, 30.0));
        // Coming at us it is bright and blue; going away, dull and red.
        vec3 go = normalize(cross(vec3(0.0, 1.0, 0.0), c)); float beta = min(0.707 / sqrt(max(rr - 1.0, 0.6)), 0.62), g = sqrt(1.0 - beta * beta) / (1.0 + beta * dot(go, normalize(vn))) * sqrt(max(1.0 - 1.0 / rr, 0.05)) * 1.18;
        float tmp = pow(${F(DISC.in)} / rr, 0.8) * (0.4 + 0.72 * f) * g + (cr * sw * 1.6 + bg * 0.55) * (0.4 + f);
        vec3 glow = heat(tmp) * (0.16 + 1.25 * f * f) * g * g * 1.3;
        // Close to, streaks of hotter gas in cooler, and the sides of the waves that face the middle brighter than those that do not.
        glow *= mix(1.0, 0.13 + 1.9 * smoothstep(0.4, 0.74, n), fine) * (1.0 + 2.6 * sw * sin(${F(WAVE.arms)} * (th - ${F(WAVE.turn)} * uTime) + ${F(WAVE.wind)} * log(rr)) * -1.0);
        // The lip of a wave, lit through.
        glow += vec3(1.0, 0.62, 0.3) * (pow(cr, 3.0) * sw * 5.0 + bg * bg * 2.2) * f * mix(1.0, 0.2 + 1.6 * smoothstep(0.42, 0.7, n), fine) * exp(-x0 * x0 * 0.1);
        col += T * al * glow; T *= 1.0 - al * 0.985;
      }
    }
    // A thread of light up each pole.
    float ay = abs(q.y); if (ay > 1.0 && uJet > 0.0) { float w = 0.1 + 0.045 * ay, ax = dot(q.xz, q.xz) / (w * w); if (ax < 8.0) col += T * vec3(0.4, 0.55, 1.3) * exp(-ax) * ds * uJet * smoothstep(1.0, 2.0, ay) * (1.0 - smoothstep(9.0, 21.0, ay)) * (0.35 + 1.1 * textureLod(uVol, vec3(q.xz * 0.3, ay * 0.11 - uTime * 0.35), 0.0).b); }
    // Light that has been round once or more.
    float ring = (length(q) - 1.5) * 4.5; col += T * vec3(1.0, 0.74, 0.5) * 0.02 * ds * exp(-ring * ring);
    if (T < 0.01) break;
    gone += ds; t += ds; p = q; v = vn; if (last) break;
  }
  if (hole && !near) T = 0.0;
  oFire = vec4(min(col, vec3(60.0)) * uFade, mix(1.0, T, uFade)); oWay = vec4(normalize(mix(rd, normalize(v), edge)), near ? 1.0 : 0.0);
}`;

const LOOK = /* glsl */ `
precision highp float;
varying vec2 vUv;
${REAL_GLSL}
${DEPTH_GLSL}
uniform sampler2D uColor, uFire, uWay; uniform vec2 uTan, uSmall; uniform mat3 uRot, uToSky, uToView; uniform vec3 uRo; uniform samplerCube uCube; uniform float uSky, uWheel, uSpin, uBlue; uniform vec3 uPole;
vec2 at(vec3 d) { return d.xy / (max(-d.z, 1e-4) * uTan) * 0.5 + 0.5; }
vec3 wheel(vec3 d, float a) { float c = cos(a), s = sin(a); return d * c + cross(uPole, d) * s + uPole * dot(uPole, d) * (1.0 - c); }
void main() {
  vec3 vd = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float vl = length(vd); vd /= vl;
  float D = viewDepth(vUv) * vl / ${F(RS)}, toward = -dot(uRo, uRot * vd); bool near = D < max(toward, 1.6);
  // The small pictures, without the side of an edge that this dot is not on.
  vec2 g = vUv * uSmall - 0.5, f = fract(g); ivec2 b = ivec2(floor(g)), m = ivec2(uSmall) - 1; vec4 fire = vec4(0.0); vec3 way = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), q = clamp(b + o, ivec2(0), m); vec2 k2 = mix(1.0 - f, f, vec2(o)); vec4 y = texelFetch(uWay, q, 0);
    float k = (k2.x * k2.y + 1e-4) * ((y.w > 0.5) == near ? 1.0 : 1e-3); fire += texelFetch(uFire, q, 0) * k; way += y.xyz * k; w += k;
  }
  fire /= w; vec4 src = texture2D(uColor, vUv);
  if (near) { gl_FragColor = vec4(real(src.rgb * fire.a + fire.rgb), 1.0); return; }
  way = dot(way, way) > 1e-8 ? normalize(way) : uRot * vd; vec3 d = uToView * way, sky = uToSky * way, bg = src.rgb;
  float off = length(d - vd);
  if (off > 1e-5 || uWheel > 0.0) {
    vec3 dx = dFdx(sky), dy = dFdy(sky);
    if (uWheel > 0.001) {
      // The nights going round, faster than the eye can follow: each star a stroke.
      bg = vec3(0.0); for (int i = 0; i < 9; i++) bg += textureGrad(uCube, wheel(sky, uSpin - uWheel * float(i) / 9.0), dx, dy).rgb; bg /= 9.0;
    } else bg = textureGrad(uCube, sky, dx, dy).rgb;
    bg *= uSky; vec3 cube = bg;
    float on = d.z < -0.05 ? 1.0 : 0.0; vec2 uv = at(d), e = min(uv, 1.0 - uv); on *= smoothstep(0.0, 0.03, min(e.x, e.y));
    if (on > 0.0) {
      float zl = length(vec3((uv * 2.0 - 1.0) * uTan, 1.0)), S = viewDepth(uv) * zl / ${F(RS)};
      // Something not much further than the hole is bent by less.
      if (S > max(toward, 1.6) && S < 1e6 && toward > 0.0) { vec3 d2 = normalize(mix(vd, d, 1.0 - toward / S)); vec2 u2 = at(d2); float S2 = viewDepth(u2) * zl / ${F(RS)}; if (S2 > toward) { uv = u2; S = S2; } }
      bool sk = S > 1e8; if (S > max(toward, 1.6)) bg = mix(cube, texture2D(uColor, uv).rgb, on * (sk ? (1.0 - smoothstep(0.0, 0.004, uWheel)) * (1.0 - smoothstep(0.03, 0.22, off)) : 1.0));
    }
  }
  float l = dot(bg, vec3(0.3, 0.6, 0.1)); bg = mix(bg, vec3(0.45, 0.75, 1.6) * l * 1.5, uBlue * 0.75) * (1.0 + 2.2 * uBlue);
  gl_FragColor = vec4(real(bg * fire.a + fire.rgb), 1.0);
}`;

const STEPS = { least: [34, 0.21, 0.4], low: [44, 0.17, 0.45], medium: [72, 0.115, 0.5], high: [100, 0.09, 0.6] } as const;

export class Lens {
  private rt: THREE.WebGLRenderTarget | null = null; private march: THREE.ShaderMaterial; private look: THREE.ShaderMaterial; private size: number;
  /** Turns the Maw's own axes into the system's. */
  readonly quat = new THREE.Quaternion();
  private m = new THREE.Matrix4(); private inv = new THREE.Quaternion(); private q = new THREE.Quaternion();
  on = true;
  constructor(private world: World, private at: THREE.Vector3) {
    const S = STEPS[world.tier], u = <T>(value: T) => ({ value }), tan = u(new THREE.Vector2(1, 1)), rot = u(new THREE.Matrix3()), ro = u(new THREE.Vector3(0, 0, 50)), depth = world.pipe.depthUniforms;
    this.size = S[2];
    this.march = overlay(MARCH, { uDepth: depth.uDepth, uLogFar: depth.uLogFar, uNil: u(0), uTan: tan, uRot: rot, uRo: ro, uVol: u(world.tex.volume), uSteps: u(S[0]), uStride: u(S[1]), uFade: u(1), uJet: u(0.16), uTorn: u(new THREE.Vector4()), uTime: u(0), uBig: u(new THREE.Vector2()) });
    this.look = overlay(LOOK, { uDepth: depth.uDepth, uLogFar: depth.uLogFar, uColor: u(null), uFire: u(null), uWay: u(null), uTan: tan, uSmall: u(new THREE.Vector2(1, 1)), uRot: rot, uToSky: u(new THREE.Matrix3()), uToView: u(new THREE.Matrix3()), uRo: ro, uCube: u(world.sky.cube.texture), uSky: world.sky.brightness, uWheel: u(0), uSpin: u(0), uBlue: u(0), uPole: u(new THREE.Vector3(0.3, 0.9, 0.31).normalize()) });
    (this.march as THREE.ShaderMaterial).glslVersion = THREE.GLSL3;
    world.pipe.over.add(this.draw);
  }
  /** `time` of the fire; `big` the great wave; `wheel` radians the stars go by in one picture, `spin` where they have got to; `blue` 0 to 1. */
  set(time: number, big: { at: number; high: number }, wheel: number, spin: number, blue: number, jet: number) {
    const a = this.march.uniforms, b = this.look.uniforms; a.uTime!.value = time; a.uBig!.value.set(big.at, big.high); a.uJet!.value = jet; b.uWheel!.value = wheel; b.uSpin!.value = spin; b.uBlue!.value = blue;
  }
  set fade(k: number) { this.march.uniforms.uFade!.value = k; }
  private draw: Over = (at, to, pass, camera) => {
    if (!this.on) return false;
    const a = this.march.uniforms, b = this.look.uniforms, w = Math.max(8, Math.round(to.width * this.size)), h = Math.max(8, Math.round(to.height * this.size));
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    const e = camera.projectionMatrixInverse.elements; a.uTan!.value.set(e[0]!, e[5]!);
    this.inv.copy(this.quat).invert(); a.uRo!.value.copy(this.world.camPos).sub(this.at).applyQuaternion(this.inv).divideScalar(RS);
    a.uRot!.value.setFromMatrix4(this.m.makeRotationFromQuaternion(this.q.copy(this.inv).multiply(camera.quaternion)));
    b.uToSky!.value.setFromMatrix4(this.m.makeRotationFromQuaternion(this.quat));
    b.uToView!.value.setFromMatrix4(this.m.makeRotationFromQuaternion(this.q.invert()));
    pass(this.march, this.rt); b.uFire!.value = this.rt.textures[0]; b.uWay!.value = this.rt.textures[1]; b.uSmall!.value.set(w, h); b.uColor!.value = at; pass(this.look, to);
    return true;
  };
  dispose() { this.world.pipe.over.delete(this.draw); this.rt?.dispose(); this.march.dispose(); this.look.dispose(); }
}
