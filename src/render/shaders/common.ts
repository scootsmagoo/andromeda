/** GLSL shared by several passes. */

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const NOISE_GLSL = /* glsl */ `
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float vfbm(vec3 p, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < oct; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(17.1, 3.7, 9.2); a *= 0.5; }
  return s;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/** Turns the logarithmic depth buffer back into metres along the camera axis. */
export const DEPTH_GLSL = /* glsl */ `
uniform highp sampler2D uDepth;
uniform float uLogFar; // log2(far + 1)
float viewDepth(vec2 uv) { return exp2(texture2D(uDepth, uv).r * uLogFar) - 1.0; }
`;

/** Sunlight and skylight for anything standing on, or flying near, a planet. */
export const LIT_PARS = /* glsl */ `
uniform vec3 uPC;       // planet centre, view space
uniform float uPR;
uniform vec3 uSunV;     // direction to the star, view space
uniform vec3 uSunE;     // irradiance
uniform vec3 uTau;      // vertical optical depth at sea level
uniform float uAtmoH;
uniform vec3 uSkyAmb;
uniform vec3 uStarAmb;
uniform float uTown;
float airmass(float mu) { mu = max(mu, 0.0); return 1.0 / (mu + 0.085 * exp(-6.0 * mu)); }
vec3 sunAt(vec3 vp) {
  vec3 q = vp - uPC;
  float r = length(q);
  float mu = dot(q, uSunV) / r;
  float k = min(uPR / r, 1.0);
  float dip = sqrt(max(0.0, 1.0 - k * k));
  float vis = smoothstep(-0.02, 0.012, mu + dip);
  float dens = uAtmoH > 0.0 ? exp(-max(r - uPR, 0.0) / uAtmoH) : 0.0;
  return uSunE * vis * exp(-uTau * dens * airmass(mu + dip * 0.5));
}
vec3 skyAt(vec3 vp, vec3 n) {
  vec3 q = vp - uPC;
  float r = length(q);
  vec3 up = q / r;
  float mu = dot(up, uSunV);
  float dens = uAtmoH > 0.0 ? exp(-max(r - uPR, 0.0) / (uAtmoH * 2.0)) : 0.0;
  float day = smoothstep(-0.18, 0.35, mu);
  // Dusk skylight warms and fades.
  vec3 c = uSkyAmb * mix(vec3(1.0, 0.72, 0.62), vec3(1.0), smoothstep(-0.05, 0.3, mu)) * day * dens;
  float hemi = 0.62 + 0.38 * dot(n, up);
  vec3 bounce = uSunE * 0.028 * max(mu, 0.0) * (0.5 - 0.5 * dot(n, up)) + uSunE * vec3(1.06, 1.0, 0.92) * (0.145 * uTown * sqrt(max(mu, 0.0)) * (1.0 - 0.25 * dot(n, up)));
  return c * hemi + bounce + uStarAmb * (0.7 + 0.3 * hemi);
}
`;
