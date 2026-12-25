import { NOISE_GLSL } from './common';

/**
 * M31 as glowing, dusty volume. A 2D map (built once on the GPU) holds the disc's structure;
 * a ray march gives it thickness. The same code draws the galaxy map and the night sky,
 * so the sky really is the view from wherever you are. Units are thousands of light years.
 */
export const GALAXY_MAP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
${NOISE_GLSL}
float arm(float r, float th, float sharp, float shift) {
  float ph = 2.0 * (th - log(max(r, 0.5) / 5.0) * 5.2) + shift;
  return pow(0.5 + 0.5 * cos(ph), sharp);
}
void main() {
  vec2 p = (vUv - 0.5) * 170.0;
  float r = length(p), th = atan(p.y, p.x);
  // Shear the noise along the arms so filaments follow the rotation.
  float sw = log(max(r, 0.6)) * 5.2;
  float cs = cos(sw), sn = sin(sw);
  vec2 q = mat2(cs, -sn, sn, cs) * p;
  vec3 w = vec3(q * 0.09, 1.7);
  vec2 warp = vec2(vfbm(w, 4), vfbm(w + 9.1, 4)) - 0.5;
  float f1 = vfbm(vec3(p * 0.32 + warp * 5.0, 3.0), 6);
  float f2 = vfbm(vec3(p * 1.1 + warp * 9.0, 8.0), 6);
  float ridge = 1.0 - abs(2.0 * vfbm(vec3(p * 0.42 + warp * 7.0, 5.0), 6) - 1.0);
  float wob = (f1 - 0.5) * 1.7;
  float edge = 1.0 - smoothstep(62.0, 82.0, r + (f1 - 0.5) * 16.0);
  float ring = exp(-pow((r - 33.0 + (f1 - 0.5) * 6.0) / 5.5, 2.0));
  float ring2 = exp(-pow((r - 49.0) / 5.0, 2.0));
  float a = arm(r, th + wob * 0.35, 2.2, 0.0);
  float disc = exp(-r / 18.0);
  float old = disc * (0.75 + 0.35 * a) * edge * (0.86 + 0.28 * f2);
  float young = (disc * 0.9 + 0.05) * (0.08 + a * 1.05 + ring * 0.75 + ring2 * 0.2) * smoothstep(5.0, 20.0, r) * edge;
  young *= 0.25 + 1.9 * pow(f2, 1.7) * (0.35 + 1.3 * f1);
  // Dust hugs the inner edge of each arm.
  float da = arm(r, th + wob * 0.42 + 0.18, 3.4, 0.55);
  float dust = (0.12 + da * 1.0 + ring * 0.75) * pow(ridge, 3.2) * (0.35 + 1.3 * f2) * smoothstep(1.2, 9.0, r) * edge * (exp(-r / 34.0) + 0.12);
  dust += 0.35 * exp(-pow((r - 3.2) / 1.5, 2.0)) * pow(ridge, 4.0);
  // Star-forming knots.
  float knots = vfbm(vec3(p * 1.7, 21.0), 4);
  float hii = smoothstep(0.62, 0.8, knots) * (a * 0.9 + ring) * smoothstep(12.0, 24.0, r) * edge * (0.25 + disc * 3.0);
  gl_FragColor = vec4(old, young, dust, hii);
}
`;

export const GALAXY_GLSL = /* glsl */ `
uniform sampler2D uGal;
uniform highp sampler3D uVol;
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
  float span = t1 - t0, n = float(steps), tPrev = 0.0;
  // From outside, a dense centre: spend samples near the plane of the disc.
  vec3 col = vec3(0.0), T = vec3(1.0);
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
    float lod = log2(max(t, 0.02) * 0.16 / 0.083 + 0.001) - 3.0;
    vec4 m = textureLod(uGal, p.xz / 170.0 + 0.5, max(lod, 0.0));
    float bl = length(vec3(p.x, p.y / 0.62, p.z));
    float bulge = 2.6 * exp(-bl / 1.25) + 0.11 * exp(-bl / 4.6);
    float near = 1.0 - smoothstep(3.0, 34.0, t);
    float fine = 1.0, puff = 1.0;
    if (near > 0.0) {
      vec4 v1 = textureLod(uVol, p * vec3(0.21, 0.5, 0.21), 0.0), v2 = textureLod(uVol, p * vec3(0.9, 1.6, 0.9) + 0.3, 0.0), v3 = textureLod(uVol, p * vec3(3.7, 5.0, 3.7) + 0.6, 0.0);
      float d = v1.b * 0.5 + v2.b * 0.32 + v3.b * 0.18;
      fine = mix(1.0, pow(smoothstep(0.34, 0.74, d), 1.5) * 4.2, near);
      puff = mix(1.0, 0.45 + 1.1 * (v2.a * 0.6 + v3.a * 0.4), near);
    }
    float old = m.r * exp(-ay / 0.75) * 0.95 + bulge;
    float young = m.g * exp(-ay / 0.22) * 1.5 * puff;
    float dust = (m.b * exp(-ay / 0.14) + 0.05 * m.r * exp(-ay / 0.3)) * fine;
    float hii = m.a * exp(-ay / 0.16) * puff;
    vec3 em = old * vec3(1.0, 0.76, 0.5) + young * vec3(0.56, 0.74, 1.12) + hii * vec3(1.25, 0.3, 0.5);
    vec3 ext = dust * vec3(1.5, 2.15, 3.1) * 1.7;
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
${NOISE_GLSL}
${GALAXY_GLSL}
void main() {
  vec3 rd = normalize(vDir);
  vec3 c = galaxyMarch(uEye, rd, uSteps, 0.5).rgb;
  // Unresolved starlight gives the band its grain.
  float g = vfbm(rd * 190.0, 3);
  c *= 0.72 + 0.56 * g;
  // Distant galaxies and a trace of violet stop the void from being flat black.
  c += vec3(0.0016, 0.0019, 0.0032);
  gl_FragColor = vec4(c * 0.05, 1.0);
}
`;
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
