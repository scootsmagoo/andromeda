import { NOISE_GLSL } from './common';
import { REAL_GLSL } from '../sums';

/**
 * M31 as glowing, dusty volume. A 2D map (built once on the GPU) holds the disc's structure;
 * a ray march gives it thickness. The same code draws the galaxy map and the night sky,
 * so the sky really is the view from wherever you are. Units are thousands of light years.
 */
export const GALAXY_MAP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
${NOISE_GLSL}${REAL_GLSL}
float arm(float r, float th, float sharp, float shift) {
  float ph = 2.0 * (th - log(max(r, 0.5) / 5.0) * 5.2) + shift;
  return pow(0.5 + 0.5 * cos(ph), sharp);
}
void main() {
  vec2 p = (vUv - 0.5) * 170.0;
  float r = length(p), th = atan(p.y, p.x);
  // Coordinates that follow the arms: across them the angle changes, along them only log r does.
  float lr = log(max(r, 0.6)), phi = th - log(max(r, 0.5) / 5.0) * 5.2;
  vec2 pd = vec2(cos(phi), sin(phi));
  vec2 warp = vec2(vfbm(vec3(p * 0.16, 1.7), 4), vfbm(vec3(p * 0.16, 9.1), 4)) - 0.5;
  vec3 flow = vec3(pd * 5.5 + warp * 2.6, lr * 9.0);
  float lane = vfbm(flow, 6);
  float thread = vfbm(flow * vec3(3.1, 3.1, 2.6) + 40.0, 5);
  float f1 = vfbm(vec3(p * 0.30 + warp * 5.0, 3.0), 6);
  float f2 = vfbm(vec3(p * 1.25 + warp * 5.0, 8.0), 6);
  float wob = (f1 - 0.5) * 1.5;
  float edge = 1.0 - smoothstep(54.0, 82.0, r + (f1 - 0.5) * 26.0);
  float ring = exp(-pow((r - 33.0 + (f1 - 0.5) * 7.0) / 4.6, 2.0));
  float ring2 = exp(-pow((r - 49.0 + (f1 - 0.5) * 8.0) / 5.0, 2.0));
  float a = arm(r, th + wob * 0.35, 2.0, 0.0);
  float disc = exp(-r / 18.0);
  float old = exp(-r / 13.5) * (0.92 + 0.3 * a) * edge * (0.86 + 0.28 * f2) + 0.009 * edge;
  float young = (disc * 0.8 + 0.07) * (0.16 + a * 0.9 + ring * 0.85 + ring2 * 0.35) * smoothstep(6.0, 24.0, r) * edge;
  // Star clouds: ragged clumps strung along the arms.
  float clump = smoothstep(0.34, 0.74, lane * 0.45 + f2 * 0.55);
  young *= 0.22 + 2.3 * clump * clump + 1.1 * smoothstep(0.5, 0.75, thread) * clump;
  // Dust hugs the inner edge of each arm in long dark lanes.
  float da = arm(r, th + wob * 0.42 + 0.18, 2.6, 0.55);
  float r1 = pow(1.0 - abs(2.0 * lane - 0.96), 4.0), r2 = pow(1.0 - abs(2.0 * thread - 0.96), 3.0);
  float dust = (0.10 + da * 0.95 + ring * 0.8) * (r1 * (0.45 + 0.75 * r2) + 0.16 * r2) * (0.45 + 1.1 * f2) * smoothstep(1.0, 8.0, r) * edge * (exp(-r / 38.0) + 0.06);
  dust += 0.3 * exp(-pow((r - 3.0) / 1.4, 2.0)) * r1 * r2;
  // Star-forming knots.
  float knots = vfbm(vec3(p * 1.7, 21.0), 4);
  float hii = smoothstep(0.60, 0.78, knots) * (a * 0.8 + ring) * smoothstep(12.0, 24.0, r) * edge * (0.25 + disc * 3.0);
  // Every smaller copy is made from this one, down to a few dots for the whole galaxy.
  gl_FragColor = real(vec4(old, young, dust, hii));
}
`;

export const GALAXY_GLSL = /* glsl */ `
uniform sampler2D uGal;
uniform highp sampler3D uVol;
// The eye adapts: the galaxy is far brighter from inside its core than out on the rim.
float galaxyGlare(vec3 p) {
  float w = exp(-abs(p.y) / 2.2);
  return 1.0 + w * 2.4 * exp(-length(p.xz) / 16.0) + 7.0 * exp(-length(vec3(p.x, p.y / 0.62, p.z)) / 2.4);
}
// Photographic contrast, so lanes read as dark and star clouds as bright.
vec3 galaxyGrade(vec3 c, float k) {
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  return c * pow(max(l, 1e-4) / 0.45, k);
}
vec4 galaxyMarch(vec3 ro, vec3 rd, int steps, float jitter) {
  const float RB = 84.0, YB = 7.0;
  float b = dot(ro, rd), c = dot(ro, ro) - RB * RB;
  float disc = b * b - c;
  if (disc < 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  disc = sqrt(disc);
  float t0 = max(-b - disc, 0.0), t1 = -b + disc;
  float iy = 1.0 / (abs(rd.y) < 1e-5 ? 1e-5 : rd.y);
  float ya = (-YB - ro.y) * iy, yb = (YB - ro.y) * iy;
  t0 = max(t0, min(ya, yb)); t1 = min(t1, max(ya, yb));
  if (t1 <= t0) return vec4(0.0, 0.0, 0.0, 1.0);
  bool inside = t0 <= 0.0;
  // Dust is patchy up close: from within the disc, thin it so the far side still shines through.
  float within = exp(-abs(ro.y) / 1.6) * (1.0 - smoothstep(70.0, 84.0, length(ro.xz)));
  vec3 extK = mix(vec3(1.5, 2.1, 2.9) * 4.6, vec3(1.7, 2.1, 2.6) * 0.95, within);
  float span = t1 - t0, n = float(steps), tPrev = 0.0;
  // From outside, a dense centre: spend samples near the plane of the disc.
  vec3 col = vec3(0.0), T = vec3(1.0);
  float texel = 170.0 / float(textureSize(uGal, 0).x);
  float tm = clamp((-ro.y * iy - t0) / span, 0.0, 1.0);
  for (int i = 0; i < steps; i++) {
    float s0 = float(i) / n, s1 = float(i + 1) / n, sm = (float(i) + jitter) / n;
    float a0, a1, am;
    if (inside) { a0 = s0 * s0 * s0; a1 = s1 * s1 * s1; am = sm * sm * sm; }
    else {
      #define PLANE(s) (tm + (s < tm ? -1.0 : 1.0) * pow(abs(s - tm) / max(s < tm ? tm : 1.0 - tm, 1e-4), 1.7) * (s < tm ? tm : 1.0 - tm))
      a0 = PLANE(s0); a1 = PLANE(s1); am = PLANE(sm);
    }
    float ds = (a1 - a0) * span;
    float t = t0 + am * span;
    vec3 p = ro + rd * t;
    float ay = abs(p.y);
    // Blur to match the pixel's width or the length of the step, whichever is larger.
    float lod = log2(max(t * 0.0023, ds * length(rd.xz) * mix(0.3, 0.7, within)) / texel);
    vec4 m = textureLod(uGal, p.xz / 170.0 + 0.5, max(lod, 0.0));
    float bl = length(vec3(p.x, p.y / 0.62, p.z));
    float bulge = 2.6 * exp(-bl / 1.25) + 0.11 * exp(-bl / 4.6);
    float near = 1.0 - smoothstep(3.0, 34.0, t);
    float fine = 1.0, puff = 1.0;
    if (near > 0.0) {
      vec4 v1 = textureLod(uVol, p * vec3(0.21, 0.5, 0.21), 0.0), v2 = textureLod(uVol, p * vec3(0.9, 1.6, 0.9) + 0.3, 0.0), v3 = textureLod(uVol, p * vec3(3.7, 5.0, 3.7) + 0.6, 0.0);
      float d = v1.b * 0.5 + v2.b * 0.32 + v3.b * 0.18;
      fine = mix(1.0, pow(smoothstep(0.34, 0.74, d), 1.5) * 4.2, near);
      float e = v2.a * 0.52 + v3.a * 0.3 + (t < 16.0 ? textureLod(uVol, p * vec3(13.0, 17.0, 13.0) + 0.1, 0.0).a : 0.5) * 0.18;
      puff = mix(1.0, 0.22 + 2.6 * pow(smoothstep(0.3, 0.8, e), 1.6), near);
    }
    float old = m.r * exp(-ay / 0.75) * 0.95 + bulge;
    float young = m.g * exp(-ay / 0.22) * 1.5 * puff;
    float dust = (m.b * exp(-ay / 0.14) + 0.05 * m.r * exp(-ay / 0.3)) * fine;
    float hii = m.a * exp(-ay / 0.16) * puff * smoothstep(0.1, 2.5, t); // never drown the sky from inside a nebula
    vec3 em = old * vec3(1.0, 0.76, 0.5) + young * vec3(0.5, 0.73, 1.2) + hii * vec3(1.25, 0.3, 0.5);
    vec3 ext = dust * extK;
    vec3 st = exp(-ext * ds);
    col += T * em * ds * (0.5 + 0.5 * st);
    T *= st;
  }
  return vec4(col, dot(T, vec3(0.333)));
}
`;

export const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uEye;
uniform int uSteps;
${NOISE_GLSL}${REAL_GLSL}
${GALAXY_GLSL}
void main() {
  vec3 rd = normalize(vDir);
  vec3 c = galaxyGrade(galaxyMarch(uEye, rd, uSteps, 0.35 + 0.3 * hash13(rd * 911.0)).rgb * 2.2 / galaxyGlare(uEye), 1.15);
  c *= vec3(0.93, 1.0, 1.17);
  // Unresolved starlight gives the band its grain.
  float g = vfbm(rd * 190.0, 3);
  c *= 0.72 + 0.56 * g;
  // Distant galaxies and a trace of violet stop the void from being flat black.
  c += vec3(0.0010, 0.0012, 0.0020);
  gl_FragColor = vec4(real(c * 0.27), 1.0);
}
`;
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** Brightness of the galaxy seen whole, for the map. */
export const GALAXY_GAIN = 1.25;

/** M32 and M110, Andromeda's two bright companions. Needs nothing but a ray, in thousands of light years. */
export const SATELLITES_GLSL = /* glsl */ `
float puffball(vec3 ro, vec3 rd, vec3 c, vec3 sq, float R) {
  vec3 o = (ro - c) / sq, d = rd / sq;
  float t = max(-dot(o, d) / dot(d, d), 0.0);
  float r = length(o + d * t) / R;
  return exp(-r * 2.6) * 0.8 + 3.0 * exp(-r * 11.0);
}
vec3 satellites(vec3 ro, vec3 rd) {
  return vec3(1.0, 0.8, 0.58) * puffball(ro, rd, vec3(-26.0, 13.0, 30.0), vec3(1.0, 0.9, 1.0), 2.6) * 0.5
       + vec3(0.96, 0.82, 0.66) * puffball(ro, rd, vec3(24.0, -6.0, -52.0), vec3(1.0, 0.55, 0.7), 7.5) * 0.17;
}
`;
