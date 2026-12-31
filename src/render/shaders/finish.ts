import { DEPTH_GLSL, NOISE_GLSL } from './common';
import { REAL_GLSL } from '../sums';

/**
 * What the picture gets once the scene is drawn, worked out from the depth buffer: contact shading,
 * reflections in wet ground and water, streaks at speed, and shafts of light from the star.
 */

/** Places in front of the eye from the depth buffer, and back again. uTan is the tangent of half the view, across and up. */
const VIEW_GLSL = /* glsl */ `
${DEPTH_GLSL}
uniform vec2 uTan;
vec3 viewAt(vec2 uv) { float z = viewDepth(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
vec2 uvOf(vec3 p) { return p.xy / (-p.z * uTan) * 0.5 + 0.5; }
`;

/**
 * Follows a mirrored ray across the screen, in even strides over the picture up to its edge, so that no
 * ray steps clean over something its neighbour meets. Returns how sure it is that it met something, and where.
 */
export const TRACE_GLSL = /* glsl */ `
${VIEW_GLSL}
uniform int uMirror; // steps; 0 is off
float trace(vec3 P, vec3 R, float jit, out vec2 hit) {
  hit = vec2(0.0);
  // How far the ray goes before it leaves the picture or comes too close to the eye.
  float far = -P.z * 60.0 + 200.0;
  vec4 in0 = vec4(uTan * -P.z - P.xy, uTan * -P.z + P.xy), out0 = vec4(uTan * R.z + R.xy, uTan * R.z - R.xy);
  for (int i = 0; i < 4; i++) if (out0[i] > 0.0) far = min(far, in0[i] / out0[i]);
  if (R.z > 0.0) far = min(far, (-0.12 - P.z) / R.z);
  if (far <= 0.0) return 0.0;
  // Across the picture a straight line stays straight, and one over the depth changes evenly along it.
  vec3 E = P + R * far; vec2 a = uvOf(P), b = uvOf(E); float ia = -1.0 / P.z, ib = -1.0 / E.z, last = 0.0, zl = -P.z;
  for (int i = 0; i < uMirror; i++) {
    float s = (float(i) + 0.4 + 0.6 * jit) / float(uMirror); s *= mix(s, 1.0, 0.35);
    float z = 1.0 / mix(ia, ib, s), gap = z - viewDepth(mix(a, b, s));
    if (gap > 0.004 * z && gap < abs(z - zl) * 1.2 + 0.05 * z + 0.15) {
      float n = last, f = s;
      for (int k = 0; k < 5; k++) { float m = (n + f) * 0.5; if (1.0 / mix(ia, ib, m) > viewDepth(mix(a, b, m))) f = m; else n = m; }
      hit = mix(a, b, f); vec2 e = min(hit, 1.0 - hit);
      return smoothstep(0.0, 0.09, e.x) * smoothstep(0.0, 0.12, e.y);
    }
    last = s; zl = z;
  }
  return 0.0;
}
`;

const HEAD = /* glsl */ `
precision highp float;
varying vec2 vUv;
`;

/** How boxed in each point is by what stands near it. Half size; the same 4 by 4 pattern everywhere, which AO_BLUR takes out exactly. */
export const AO_FRAG = /* glsl */ `
${HEAD}
${VIEW_GLSL}
uniform vec2 uTexel; uniform int uTaps;
void main() {
  // Onto a real depth sample, not between four of them.
  vec2 uv = (floor(vUv / uTexel) + 0.5) * uTexel;
  float z = viewDepth(uv);
  gl_FragColor = vec4(1.0, min(z, 60000.0), 0.0, 1.0); // half floats end at 65504
  if (z > 24000.0) return;
  vec3 P = viewAt(uv);
  vec3 l = P - viewAt(uv - vec2(uTexel.x, 0.0)), r = viewAt(uv + vec2(uTexel.x, 0.0)) - P, d = P - viewAt(uv - vec2(0.0, uTexel.y)), u = viewAt(uv + vec2(0.0, uTexel.y)) - P;
  vec3 N = cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u);
  float nl = length(N); if (nl < 1e-12) return; N /= nl;
  // The reach grows with distance, so a pebble and a mountain both sit in something.
  float R = clamp(z * 0.085, 0.42, 160.0), span = min(R / (z * uTan.y) * 0.5, 0.13);
  ivec2 c = ivec2(gl_FragCoord.xy) & 3; float turn = float((c.x * 5 + c.y * 11 + (c.x ^ c.y) * 3) & 15) / 16.0;
  float o = 0.0;
  for (int i = 0; i < uTaps; i++) {
    float k = (float(i) + 0.3 + 0.7 * fract(turn * 7.0)) / float(uTaps), a = (turn + float(i) * 0.381966) * 6.28318;
    vec2 q = uv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * span * k * k;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
    vec3 v = viewAt(q) - P; float vv = dot(v, v), f = max(0.0, 1.0 - vv / (R * R));
    o += f * clamp(dot(v, N) / sqrt(vv + 1e-6) - 0.12, 0.0, 1.0);
  }
  o = 2.1 * o / float(uTaps);
  gl_FragColor.r = mix(clamp(1.0 - o, 0.0, 1.0), 1.0, smoothstep(9000.0, 24000.0, z));
}`;

export const AO_BLUR = /* glsl */ `
${HEAD}
uniform sampler2D uTex; uniform vec2 uTexel;
void main() {
  vec4 m = texture2D(uTex, vUv); float s = 0.0, w = 0.0;
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
    vec4 q = texture2D(uTex, vUv + (vec2(x, y) + 0.5) * uTexel); float k = 1e-3 + max(0.0, 1.0 - abs(q.g - m.g) / (0.02 * m.g + 0.05));
    s += q.r * k; w += k;
  }
  gl_FragColor = vec4(s / w, m.g, 0.0, 1.0);
}`;

/**
 * Lays the shading over the scene and lets wet ground show what stands on it. Anything that wants to
 * mirror writes how much as a negative alpha, which nothing else does and glass in front of it wipes out.
 */
export const SURFACE_FRAG = /* glsl */ `
${HEAD}
${REAL_GLSL}
uniform sampler2D uColor, uAO; uniform vec2 uAOTexel; uniform vec3 uUpV, uSkyC, uGlowC, uSunV; uniform float uUseAO, uDark;
${TRACE_GLSL}
${NOISE_GLSL}
void main() {
  vec4 src = texture2D(uColor, vUv); vec3 col = src.rgb; float z = viewDepth(vUv), wet = clamp(-src.a, 0.0, 1.0);
  if (wet > 0.01 && z < 700.0 && uMirror > 0) {
    vec3 P = viewAt(vUv), V = normalize(P), N = uUpV;
    float c = max(dot(N, -V), 0.0), F = 0.03 + 0.97 * pow(1.0 - c, 5.0);
    vec3 R = reflect(V, N); vec2 hit; float jit = ign(gl_FragCoord.xy), got = trace(P, R, jit, hit), e = max(dot(R, N), 0.0);
    vec3 sky = uSkyC * mix(1.7, 0.75, sqrt(e)) + uGlowC * pow(max(dot(R, uSunV), 0.0), 24.0);
    if (got > 0.0) sky = mix(sky, min(texture2D(uColor, hit).rgb, vec3(4.0)), got);
    col = mix(col, sky, F * wet * (1.0 - smoothstep(400.0, 700.0, z)));
  }
  if (uUseAO > 0.5 && z < 24000.0) {
    vec2 g = vUv / uAOTexel - 0.5, f = fract(g); vec2 b = (floor(g) + 0.5) * uAOTexel; float s = 0.0, w = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i & 1, i >> 1), k2 = mix(1.0 - f, f, o); vec4 q = texture2D(uAO, b + o * uAOTexel);
      float k = (k2.x * k2.y + 1e-3) * (1e-4 + max(0.0, 1.0 - abs(q.g - z) / (0.03 * z + 0.06))); s += q.r * k; w += k;
    }
    float ao = s / w;
    // Lamps and open sunlight are not dimmed by what stands beside them; shade is.
    ao = mix(ao, 1.0, 0.45 * smoothstep(0.25, 1.6, dot(col, vec3(0.3, 0.6, 0.1)) * uDark));
    // What is left in a corner has bounced off its walls, so it keeps a little of their colour.
    col *= mix(vec3(ao), pow(vec3(ao), vec3(0.82, 0.95, 1.05)), 0.6);
  }
  gl_FragColor = vec4(real(col), 1.0);
}`;

/** Smears the ground along the way it is going by. Turning the head never smears anything, nor does whatever is nearer than uKeep. */
export const RUSH_FRAG = /* glsl */ `
${HEAD}
uniform sampler2D uColor; uniform vec3 uGo; uniform float uKeep;
${VIEW_GLSL}
${NOISE_GLSL}
void main() {
  vec4 c = texture2D(uColor, vUv); gl_FragColor = c;
  float z = viewDepth(vUv); if (z < uKeep || z > 40000.0) return;
  vec3 was = viewAt(vUv) + uGo; if (was.z > -0.5) was.z = -0.5;
  vec2 v = vUv - uvOf(was); v.y *= uTan.y / uTan.x; float l = length(v); v *= min(1.0, 0.028 / max(l, 1e-6)); v.y *= uTan.x / uTan.y;
  // The middle of the view is where the player is looking.
  v *= smoothstep(0.03, 0.32, length((vUv - 0.5) * vec2(uTan.x / uTan.y, 1.0)));
  if (length(v) < 0.0008) return;
  float j = ign(gl_FragCoord.xy) - 0.5; vec3 s = c.rgb; float w = 1.0;
  for (int i = 0; i < 8; i++) {
    vec2 q = vUv + v * ((float(i) + 0.5 + j) / 8.0 - 0.5); float k = step(uKeep, viewDepth(q));
    s += min(texture2D(uColor, q).rgb, vec3(40.0)) * k; w += k;
  }
  gl_FragColor = vec4(s / w, 1.0);
}`;

/** Light past the edges of things toward the star. Quarter size: it has no edges of its own. */
export const SHAFT_FRAG = /* glsl */ `
${HEAD}
uniform sampler2D uColor; uniform vec2 uSunUv; uniform float uAspect;
${DEPTH_GLSL}
void main() {
  vec2 d = uSunUv - vUv; float far = length(d * vec2(uAspect, 1.0)); vec3 s = vec3(0.0);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); if (far > 1.1) return;
  for (int i = 0; i < 28; i++) {
    float t = (float(i) + 0.5) / 28.0; vec2 q = vUv + d * t; vec2 e = min(q, 1.0 - q); float in1 = smoothstep(-0.02, 0.06, min(e.x, e.y));
    vec2 g = (uSunUv - q) * vec2(uAspect, 1.0);
    // Only what is brighter than plain sky: the star and the blaze round it.
    vec3 c = min(texture2D(uColor, clamp(q, 0.0, 1.0)).rgb, vec3(16.0)); c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(1.12, 0.98, 0.8), 0.7); c *= smoothstep(1.6, 5.0, max(c.r, c.g));
    s += c * step(1e6, viewDepth(clamp(q, 0.0, 1.0))) * exp(-dot(g, g) * 40.0) * in1;
  }
  gl_FragColor.rgb = s / 28.0 * pow(1.0 - min(far / 1.1, 1.0), 2.0);
}`;
