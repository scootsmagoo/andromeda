import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../core/math';
import { overlay, type Over } from '../pipeline';
import type { PlanetBody } from '../planet';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { REAL_GLSL } from '../sums';
import type { World } from '../world';

/**
 * Weather as the eye has it: everything that hangs between here and there, or only looks as if it did. One pass over the finished picture,
 * which is not there at all on a fine day. It works in metres from the camera along east, up and south, with the ground curving away.
 *
 *   murk     up to three bodies of thick air: a rain curtain, a wall of sand, a whiteout, fog with hills standing out of it
 *   light    bows, halos, the aurora, an eclipse
 *   lies     hot air, which mirrors the sky on the ground and now and then a town on the sky
 */
type V3 = THREE.Vector3;
/** One body of thick air. */
export interface Murk {
  /** Its middle, a unit in planet axes, and how far out it goes, metres; 0 is everywhere. */ mid: V3; r: number; edge: number;
  /** How thick, one over metres; up to which height over the datum, and how ragged that is, metres. */ sigma: number; top: number; soft: number;
  /** How lumpy, 0 to 1, how big a lump is, metres, and how much taller than wide. */ puff: number; lump: number; tall: number;
  /** As lit, and how much it can hide from outside. */ rgb: THREE.Color; cap: number;
}
const murk = (): Murk => ({ mid: new THREE.Vector3(0, 1, 0), r: 0, edge: 0.3, sigma: 0, top: 1000, soft: 50, puff: 0, lump: 900, tall: 1, rgb: new THREE.Color(), cap: 1 });

const SKY = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uColor; uniform highp sampler3D uVol;
uniform vec2 uTan; uniform mat3 uRot; // view to east, up, south
uniform float uAlt, uEye, uR, uOcean, uTime;
uniform vec4 uMa[3], uMb[3], uMc[3]; uniform vec2 uMd[3]; uniform int uSteps, uRays;
uniform vec3 uSunL, uBowC, uHaloC; uniform vec4 uBow; uniform vec2 uHalo;
uniform vec4 uAur, uAurC, uAurD; uniform vec2 uAurO;
uniform vec4 uDisc; uniform vec3 uDiscC, uCorona;
uniform float uHeat, uNear; uniform vec4 uPhan; uniform float uPhanD, uPhanS;
${NOISE_GLSL}
${DEPTH_GLSL}
${REAL_GLSL}
vec2 onto(vec3 d) { vec3 v = d * uRot; return v.z > -1e-3 ? vec2(-1.0) : v.xy / (-v.z * uTan) * 0.5 + 0.5; }
float high(vec3 rd, float t) { return uAlt + t * rd.y + t * t * dot(rd.xz, rd.xz) / (2.0 * uR); }

void thick(int i, vec3 rd, float far, float jit, inout vec3 col) {
  vec4 a = uMa[i], b = uMb[i], c = uMc[i]; if (b.x <= 0.0) return;
  float t0 = uNear, t1 = far, hh = dot(rd.xz, rd.xz), lid = b.y + b.z * 1.5;
  if (a.z > 0.0) {
    float bb = dot(rd.xz, a.xy), C = dot(a.xy, a.xy) - a.z * a.z;
    if (hh < 1e-5) { if (C > 0.0) return; }
    else { float D = bb * bb - hh * C; if (D <= 0.0) return; D = sqrt(D); t0 = max(t0, (bb - D) / hh); t1 = min(t1, (bb + D) / hh); }
  }
  if (uAlt < lid) { if (rd.y > 1e-4) t1 = min(t1, (lid - uAlt) / rd.y); } else { if (rd.y > -1e-4) return; t0 = max(t0, (uAlt - lid) / -rd.y); }
  t1 = min(t1, t0 + 7.0 / b.x + (t0 > uNear + 1.0 ? a.w * a.z * 1.1 : 0.0)); if (t1 <= t0) return;
  float len = t1 - t0, T = 1.0, prev = 0.0; vec3 L = vec3(0.0);
  for (int j = 0; j < uSteps + uNil; j++) {
    float u = (float(j) + 1.0) / float(uSteps), s1 = u * u * len, m = mix(prev, s1, jit), t = t0 + m, h = high(rd, t); vec2 p = rd.xz * t - a.xy;
    vec3 q = vec3(p.x, h / uMd[i].y, p.y) / uMd[i].x; float n = 0.5;
    if (b.w > 0.0) n = textureLod(uVol, q, 0.0).b * 0.62 + textureLod(uVol, q * 3.1 + 0.37, 0.0).g * 0.38;
    float e = a.z > 0.0 ? 1.0 - smoothstep(1.0 - a.w, 1.0, length(p) / a.z + (n - 0.5) * b.w * 0.3) : 1.0;
    // It comes down to the ground at its rim, or from the side it would end like a wall sawn through.
    float lid1 = b.y * (a.z > 0.0 ? 1.0 - 0.9 * smoothstep(0.8, 1.0, length(p) / a.z + (n - 0.5) * 0.12) : 1.0);
    e *= 1.0 - smoothstep(lid1 - b.z, lid1 + b.z, h + (n - 0.5) * b.w * 2.0 * b.z);
    e *= 1.0 + (n - 0.5) * b.w * 1.2;
    float k = exp(-max(e, 0.0) * b.x * (s1 - prev));
    L += T * (1.0 - k) * c.rgb * (1.0 + (n - 0.5) * b.w * 1.1) * (0.82 + 0.3 * clamp(h / max(b.y, 1.0), 0.0, 1.0)); T *= k; prev = s1; if (T < 0.01) break;
  }
  col = mix(col, col * T + L, c.a);
}

// Violet at 0, red at 1, and nothing beyond either.
vec3 spectrum(float x) { vec3 d = (x - vec3(0.86, 0.5, 0.14)) / vec3(0.24, 0.23, 0.2); return exp(-d * d) * vec3(1.0, 0.86, 0.95) * smoothstep(-0.25, 0.0, x) * smoothstep(1.3, 1.05, x); }

vec3 aurora(vec3 rd, float jit) {
  if (rd.y < 0.02) return vec3(0.0);
  vec3 sum = vec3(0.0); float n = float(uRays);
  for (int j = 0; j < uRays + uNil; j++) {
    float f = (float(j) + jit) / n, H = uAurC.w * (1.0 + 1.6 * f * f), k = 2.0 * H / uR, t = 2.0 * H / (rd.y + sqrt(rd.y * rd.y + k)); vec2 p = rd.xz * t - uAurO;
    vec3 q = vec3(p / 210e3, uTime * 0.0035); vec2 w = textureLod(uVol, q * 1.7 + 0.2, 0.0).rb - 0.5;
    // A curtain is where a slow field crosses its middle. Folds come from bending the field and rays from finer stuff along it.
    float v = textureLod(uVol, vec3(q.xy + w * 0.16, q.z), 0.0).b - 0.5, line = exp(-v * v * 900.0), ray = 0.35 + 1.3 * textureLod(uVol, vec3(p / 17e3 + w * 2.0, uTime * 0.02), 0.0).g;
    float fall = smoothstep(0.0, 0.05, f) * exp(-f * 3.2), pulse = 1.0 + uAur.y * exp(-pow(abs(fract(length(p) / 130e3 - uAur.z) - 0.5) * 5.0, 2.0)) * 3.0;
    sum += line * ray * fall * pulse * mix(uAurC.rgb, uAurD.rgb, smoothstep(0.12, 0.65, f + (w.x) * 0.5)) * smoothstep(420e3, 120e3, t);
  }
  return sum * (3.2 / n) * uAur.x * smoothstep(0.02, 0.12, rd.y);
}

void main() {
  vec3 v = vec3((vUv * 2.0 - 1.0) * uTan, -1.0); float l = length(v); vec3 rd = uRot * (v / l); vec2 uv = vUv;
  float far = viewDepth(vUv) * l, hh = dot(rd.xz, rd.xz); bool sky = far > 3.0e5;
  if (uOcean > 0.5 && rd.y < 0.0 && uAlt > 0.0) { float q = rd.y * rd.y - 2.0 * uAlt * hh / uR; if (q > 0.0) { float t = 2.0 * uAlt / (sqrt(q) - rd.y); if (t < far) { far = t; sky = false; } } }
  float jit = ign(gl_FragCoord.xy);
  // Hot air over the ground bends what is seen through it, and far off bends it all the way up again: that is the lake.
  float lake = 0.0;
  if (uHeat > 0.0) {
    float n = textureLod(uVol, vec3(rd.xz * 7.0, uTime * 0.05 + rd.y * 30.0), 0.0).g - 0.5, low = exp(-pow(rd.y / 0.045, 2.0));
    uv.y += n * uHeat * low * smoothstep(40.0, 500.0, far) * 0.008; uv.x += (textureLod(uVol, vec3(rd.xz * 9.0 + 0.3, uTime * 0.04), 0.0).b - 0.5) * uHeat * low * smoothstep(40.0, 500.0, far) * 0.004;
    if (!sky && rd.y < 0.0) {
      lake = uHeat * smoothstep(150.0, 360.0, far + n * 260.0) * smoothstep(-0.05, -0.022, rd.y);
      vec2 m = onto(normalize(vec3(rd.x, -rd.y * 1.15 + 0.004 + n * 0.006, rd.z))); if (m.y > 1.0 || m.y < 0.0 || m.x < 0.0 || m.x > 1.0) lake = 0.0; else if (lake > 0.0) uv = mix(uv, m, step(0.001, lake));
    }
  }
  vec3 col = real(texture2D(uColor, clamp(uv, 0.0, 1.0)).rgb);
  if (lake > 0.0 && lake < 1.0) col = mix(real(texture2D(uColor, vUv).rgb), col * vec3(0.9, 0.96, 1.0), lake);
  if (uPhan.w > 0.0 && far > uPhanD) {
    float x = uPhan.x * rd.z - uPhan.y * rd.x, z = dot(uPhan.xy, rd.xz), u = atan(x, max(z, 1e-3)) / uPhan.z;
    if (z > 0.0 && abs(u) < 1.0) {
      float wob = textureLod(uVol, vec3(u * 2.0, rd.y * 14.0, uTime * 0.05), 0.0).g - 0.5, y = rd.y + sqrt(2.0 * max(uEye, 0.0) / uR); u += wob * 0.025; y -= 0.003;
      float i = floor(u * 21.0), h1 = hash12(vec2(i, uPhanS)), h2 = hash12(vec2(floor(u * 8.0), uPhanS + 3.0)), w = fract(u * 21.0) - 0.5, top = (1.0 - u * u) * (0.18 + 0.3 * h2 + 0.5 * step(0.72, h1) * smoothstep(0.34, 0.26, abs(w)) + (h1 < 0.3 ? 0.35 * sqrt(max(0.0, 0.25 - w * w)) : 0.0));
      float Y = y / (uPhan.z * 0.32), in_ = y > 0.0 ? smoothstep(0.03, 0.0, Y - top) : smoothstep(0.05, 0.0, -Y * 1.7 - top + wob * 0.15) * 0.6;
      col = mix(col, col * vec3(0.5, 0.56, 0.66), in_ * uPhan.w * smoothstep(1.0, 0.8, abs(u)));
    }
  }
  if (uDisc.w > 0.0 && sky) {
    float d = length(rd - uDisc.xyz) / uDisc.w; vec3 side = rd - uDisc.xyz; float ang = atan(dot(side, normalize(cross(uDisc.xyz, vec3(0.13, 0.9, 0.41)))), side.y);
    if (d < 9.0) { float ray = 0.5 + 0.9 * textureLod(uVol, vec3(cos(ang), sin(ang), 0.3) * 0.33, 0.0).b + 0.4 * textureLod(uVol, vec3(cos(ang), sin(ang), 0.7) * 0.9, 0.0).g; col = mix(col, min(col, uDiscC * 3.0), (1.0 - smoothstep(0.98, 1.03, d)) ); col += uCorona * ray * smoothstep(0.97, 1.04, d) * (exp(-(d - 1.0) * 3.2) * 1.5 + exp(-(d - 1.0) * 0.9) * 0.25) * smoothstep(9.0, 5.0, d); }
  }
  if (uAur.x > 0.0 && sky) col += aurora(rd, jit);
  for (int i = 0; i < 3; i++) thick(i, rd, far, jit, col);
  if (uBow.x > 0.0) {
    float a = degrees(acos(clamp(-dot(rd, uSunL), -1.0, 1.0)));
    if (a < 56.0) {
      float in_ = uBow.x * smoothstep(40.0, 900.0, far) * (0.3 + 0.7 * smoothstep(-0.2, 0.75, dot(normalize(rd.xz + 1e-5), uBow.yz))) * (0.75 + 0.5 * textureLod(uVol, vec3(rd.xz * 0.8, rd.y), 0.0).b);
      vec3 b = spectrum((a - 40.4) / 2.0) + vec3(0.09) * (1.0 - smoothstep(37.0, 41.0, a)) * smoothstep(0.0, 30.0, a) + spectrum((a - 38.9) / 1.1) * 0.12;
      if (uBow.w > 0.0) b += spectrum((53.4 - a) / 3.2) * 0.3 * uBow.w; col *= 1.0 - 0.1 * in_ * smoothstep(42.6, 43.2, a) * smoothstep(51.0, 50.0, a); col += b * uBowC * in_;
    }
  }
  if (uHalo.x > 0.0) {
    float a = degrees(acos(clamp(dot(rd, uSunL), -1.0, 1.0))), air = sky ? 1.0 : 0.5 * smoothstep(300.0, 4000.0, far), ring = smoothstep(21.3, 21.9, a) * exp(-max(a - 21.9, 0.0) * 0.34);
    vec3 c = ring * mix(vec3(1.0, 0.62, 0.4), vec3(0.82, 0.92, 1.0), smoothstep(21.6, 22.9, a)) * 0.5;
    float el = degrees(asin(clamp(rd.y, -1.0, 1.0)) - asin(clamp(uSunL.y, -1.0, 1.0))), az = degrees(acos(clamp(dot(normalize(rd.xz + 1e-5), normalize(uSunL.xz + 1e-5)), -1.0, 1.0))) * cos(asin(clamp(uSunL.y, -1.0, 1.0)));
    c += exp(-el * el * 0.9) * (exp(-pow((az - 22.4) / 0.8, 2.0)) * vec3(1.3, 0.7, 0.35) + step(22.4, az) * exp(-(az - 22.4) * 0.45) * vec3(0.7, 0.85, 1.0)) * 0.9 * smoothstep(0.97, 0.75, uSunL.y);
    c += exp(-el * el * 2.4) * 0.09 * smoothstep(3.0, 20.0, az); c += exp(-pow(az / 0.9, 2.0)) * exp(-abs(el) * 0.16) * 0.35 * uHalo.y;
    col += c * uHaloC * uHalo.x * air;
  }
  gl_FragColor = vec4(max(real(col), 0.0), 1.0);
}`;

const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), rot = new THREE.Matrix3(), cam = new THREE.Vector3(), up = new THREE.Vector3(), east = new THREE.Vector3(), south = new THREE.Vector3(), a = new THREE.Vector3();
const u = <T>(value: T) => ({ value });
const four = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());

export class WeatherSky {
  readonly murk = [murk(), murk(), murk()];
  /** How much bow; which way the rain went, planet axes, and how much of a second one. */ bow = 0; twice = 0; readonly rain = new THREE.Vector3(); readonly bowC = new THREE.Color();
  halo = 0; readonly haloC = new THREE.Color();
  /** Strength, how hard it is pulsing, how far the pulse has run; its middle, and what colours it has, low and high. */ aurora = 0; pulse = 0; wave = 0; readonly over = new THREE.Vector3(0, 1, 0); readonly low = new THREE.Color(0.12, 1, 0.42); readonly tall = new THREE.Color(0.55, 0.16, 0.9); /** How high up it hangs, metres. */ shell = 52e3;
  /** How much of the sun the companion has, where it stands (planet axes) and how big that looks, radians. */ eclipse = 0; readonly disc = new THREE.Vector3(0, 1, 0); discR = 0; readonly discC = new THREE.Color(); corona = 0;
  /** Metres of clean air round the camera: indoors. */ near = 0;
  heat = 0; /** A town that is not there: where, planet axes, how wide, how much of it there is to be seen. */ readonly ghost = new THREE.Vector3(); ghostK = 0; ghostW = 0.12; ghostSeed = 1;
  time = 0;
  private m: THREE.ShaderMaterial; private draw: Over;
  constructor(private world: World, private body: PlanetBody) {
    const D = world.pipe.depthUniforms, lean = world.tier === 'least' || world.tier === 'low';
    this.m = overlay(SKY, { uDepth: D.uDepth, uLogFar: D.uLogFar, uColor: u(null), uVol: u(world.tex.volume), uNil: u(0), uTan: u(new THREE.Vector2()), uRot: u(new THREE.Matrix3()), uAlt: u(0), uEye: u(0), uR: u(body.def.radius), uOcean: u(body.def.ocean ? 1 : 0), uTime: u(0), uMa: u(four(3)), uMb: u(four(3)), uMc: u(four(3)), uMd: u([0, 1, 2].map(() => new THREE.Vector2(1, 1))), uSteps: u(lean ? 7 : world.tier === 'medium' ? 11 : 16), uRays: u(lean ? 9 : world.tier === 'medium' ? 16 : 26), uSunL: u(new THREE.Vector3(0, 1, 0)), uBow: u(new THREE.Vector4()), uBowC: u(this.bowC), uHalo: u(new THREE.Vector2()), uHaloC: u(this.haloC), uAur: u(new THREE.Vector4()), uAurC: u(new THREE.Vector4()), uAurD: u(new THREE.Vector4()), uAurO: u(new THREE.Vector2()), uDisc: u(new THREE.Vector4()), uDiscC: u(this.discC), uCorona: u(new THREE.Color()), uHeat: u(0), uNear: u(0), uPhan: u(new THREE.Vector4()), uPhanD: u(0), uPhanS: u(1) });
    this.draw = (at, to, pass, camera) => { if (world.nearest !== body || world.sealed) return false; this.set(at, camera); pass(this.m, to); return true; };
  }
  get any() { return this.murk.some((x) => x.sigma > 0) || this.bow > 0.004 || this.halo > 0.004 || this.aurora > 0.004 || this.eclipse > 0 || this.heat > 0.004 || this.ghostK > 0.004; }
  private on = false;
  /** Once a frame: it is only in the way while there is something to see. */
  update(time: number) { this.time = time; const want = this.any; if (want === this.on) return; this.on = want; if (want) this.world.pipe.over.add(this.draw); else this.world.pipe.over.delete(this.draw); }
  /** Metres east and south of the camera something stands, by its direction. */
  private spot(d: V3, out: { x: number; y: number }) { const k = this.body.def.radius; a.copy(d).sub(up); out.x = a.dot(east) * k; out.y = a.dot(south) * k; }
  private set(at: THREE.Texture, camera: THREE.PerspectiveCamera) {
    const U = this.m.uniforms, b = this.body, t = this.time; b.toLocal(this.world.camPos, cam); up.copy(cam).normalize(); east.set(up.z, 0, -up.x); if (east.lengthSq() < 1e-6) east.set(1, 0, 0); east.normalize(); south.copy(east).cross(up);
    U.uColor!.value = at; (U.uTan!.value as THREE.Vector2).set(camera.projectionMatrixInverse.elements[0]!, camera.projectionMatrixInverse.elements[5]!);
    // View to world, world to planet, planet to here.
    rot.setFromMatrix4(m4.makeRotationFromQuaternion(q.copy(b.quat).invert())); const here = U.uRot!.value as THREE.Matrix3; here.set(east.x, east.y, east.z, up.x, up.y, up.z, south.x, south.y, south.z).multiply(rot).multiply(rot.setFromMatrix4(camera.matrixWorld));
    const alt = cam.length() - b.def.radius; U.uAlt!.value = alt; U.uEye!.value = Math.max(0.5, alt - Math.max(0, b.heightAt(up))); U.uTime!.value = t % 20000;
    const sun = U.uSunL!.value as V3, L = (v: V3, out: V3) => { const x = v.dot(east), y = v.dot(up), z = v.dot(south); return out.set(x, y, z); }; a.copy(b.sunDir).applyQuaternion(q); L(a.clone(), sun);
    this.murk.forEach((x, i) => { const A = (U.uMa!.value as THREE.Vector4[])[i]!, B = (U.uMb!.value as THREE.Vector4[])[i]!, C = (U.uMc!.value as THREE.Vector4[])[i]!; if (x.r > 0) this.spot(x.mid, A); else A.set(0, 0, 0, 0); A.z = x.r; A.w = Math.max(0.02, x.edge); B.set(x.sigma, x.top, Math.max(1, x.soft), x.puff); C.set(x.rgb.r, x.rgb.g, x.rgb.b, x.cap); (U.uMd!.value as THREE.Vector2[])[i]!.set(x.lump, x.tall); });
    const B = U.uBow!.value as THREE.Vector4; a.copy(this.rain); const bx = a.dot(east), bz = a.dot(south), bl = Math.hypot(bx, bz) || 1; B.set(this.bow, bx / bl, bz / bl, this.twice);
    (U.uHalo!.value as THREE.Vector2).set(this.halo, smoothstep(0.35, 0.05, sun.y));
    (U.uAur!.value as THREE.Vector4).set(this.aurora, this.pulse, this.wave, 0); (U.uAurC!.value as THREE.Vector4).set(this.low.r, this.low.g, this.low.b, this.shell); (U.uAurD!.value as THREE.Vector4).set(this.tall.r, this.tall.g, this.tall.b, 0); this.spot(this.over, U.uAurO!.value as THREE.Vector2);
    const D = U.uDisc!.value as THREE.Vector4, d = new THREE.Vector3(); L(this.disc, d); D.set(d.x, d.y, d.z, this.eclipse > 0 ? this.discR : 0); (U.uCorona!.value as THREE.Color).setRGB(0.9, 0.95, 1).multiplyScalar(this.corona);
    U.uHeat!.value = this.heat; U.uNear!.value = this.near; const G = U.uPhan!.value as THREE.Vector4; if (this.ghostK > 0) { a.copy(this.ghost).sub(cam); const x = a.dot(east), z = a.dot(south), l = Math.hypot(x, z) || 1; G.set(x / l, z / l, clamp(this.ghostW, 0.02, 0.6), this.ghostK); U.uPhanD!.value = l * 0.8; } else G.w = 0; U.uPhanS!.value = this.ghostSeed;
  }
  dispose() { this.world.pipe.over.delete(this.draw); this.m.dispose(); }
}
export const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * damp(rate, dt);
