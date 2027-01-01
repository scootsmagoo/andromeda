/** The mark as sums, so that it is sharp on a manhole cover and on a front sixty metres high: as `strutt.ts` `mark`, chin down, in a square from -1 to 1 with y up. x: how much of it is there; y: how much of that is the light part; z: how far inside the edge. */
export const MARK = /* glsl */ `
vec3 markAt(vec2 p, float soft) {
  float l = abs(p.x) + abs(p.y), ax = abs(p.x), y = -p.y, in0 = smoothstep(1.0 + soft, 1.0 - soft, l);
  float pale = smoothstep(0.86 + soft, 0.86 - soft, l) * smoothstep(0.76 - soft, 0.76 + soft, l);
  for (int i = 0; i < 3; i++) {
    float k = i == 0 ? -0.24 : i == 1 ? 0.03 : 0.3, w = i == 2 ? 0.24 : 0.34, a = k + 0.12 * w - 0.67 * ax, b = k + 0.12 * w + 0.2 - ax * (0.67 + 0.04 / w);
    pale = max(pale, smoothstep(a - soft, a + soft, y) * smoothstep(b + soft, b - soft, y) * smoothstep(w + soft, w - soft, ax));
  }
  return vec3(in0, pale * in0, 1.0 - l);
}
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
float lineAt(vec2 p, vec2 a, vec2 b, float w, float soft) { vec2 d = b - a; float t = clamp(dot(p - a, d) / max(dot(d, d), 1e-5), 0.0, 1.0); return smoothstep(w + soft, w - soft, length(p - a - d * t)); }
/** What people draw when they are given a wall: a flower, a sun, a fish, a house with a crooked chimney. */
float doodle(vec2 p, float which, float soft) {
  float r = length(p), a = atan(p.y, p.x + 1e-5), w = 0.055;
  if (which < 1.0) { float R = 0.42 + 0.2 * cos(a * 5.0); return max(smoothstep(w + soft, w - soft, abs(r - R)), smoothstep(w + soft, w - soft, abs(r - 0.16))); }
  if (which < 2.0) return max(smoothstep(w + soft, w - soft, abs(r - 0.36)), smoothstep(0.35, 0.6, cos(a * 9.0)) * smoothstep(0.5 - soft, 0.5 + soft, r) * smoothstep(0.82 + soft, 0.82 - soft, r));
  if (which < 3.0) { vec2 q = vec2(p.x + 0.12, abs(p.y)); float b = smoothstep(w + soft, w - soft, abs(length(q * vec2(1.0, 1.9)) - 0.55)); return max(b * step(-0.9, p.x), max(lineAt(q, vec2(0.5, 0.06), vec2(0.86, 0.36), w, soft), max(lineAt(vec2(p.x, p.y), vec2(0.74, 0.36), vec2(0.74, -0.36), w, soft), smoothstep(0.07 + soft, 0.07 - soft, length(p - vec2(-0.4, 0.06)))))); }
  float h = max(max(lineAt(p, vec2(-0.5, -0.6), vec2(0.5, -0.6), w, soft), lineAt(vec2(abs(p.x), p.y), vec2(0.5, -0.6), vec2(0.5, 0.1), w, soft)), lineAt(vec2(abs(p.x), p.y), vec2(0.62, 0.02), vec2(0.0, 0.58), w, soft));
  return max(h, max(lineAt(p, vec2(0.3, 0.34), vec2(0.42, 0.74), w, soft), lineAt(p, vec2(-0.1, -0.6), vec2(-0.1, -0.15), w, soft)));
}
`;
