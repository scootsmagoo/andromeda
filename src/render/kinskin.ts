import { hex, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Skin, type Block, type Vol } from '../universe/cityvol';
import type { PeopleId } from '../universe/peoples';

/**
 * Surfaces only some peoples build with: mushroom, comb, living wood, leaves and stacked cabins. Spliced into the pixel shader
 * in citykit.ts beside the ordinary ones, and coloured here rather than by the town, since no town owns these colours.
 */
export const KIN_GLSL = /* glsl */ `
/** Six-sided cells one across: place in the cell, then its number. */
vec4 hexCell(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 0.8660254)) / s.xyxy) + 0.5, h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy * 2.0) : vec4(h.zw, c.zw * 2.0 + 1.0);
}
float hexD(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
vec3 dusk(float h) { h = fract(h) * 3.0; return h < 1.0 ? vec3(0.2, 0.15, 1.0) : h < 2.0 ? vec3(0.04, 0.75, 0.64) : vec3(0.63, 0.2, 1.0); }
void kinSkin(int sk, float seed, float y, float u, vec2 fw, float fp, float dist, float mu, float night, float near, vec3 vp, vec3 V, vec3 T, vec3 up, vec3 N, vec4 d0, vec4 d1, vec4 d2) {
  bool top = vF.w > 0.5 && vF.w < 1.5, under = vF.w > 2.5; vec2 g = vG.xy, R = vI.zw; float H = vG.w, B = vG.z, tall = H - B, ab = max(y, 0.0), corner = vF.z - abs(u), ao = mix(0.6, 1.0, smoothstep(0.0, 5.0, ab));
  gDay = sunAt(vp) * smoothstep(-0.05, 0.6, mu); gSoft = 1.0; gRo = 0.8; float facing = clamp(-dot(V, N), 0.0, 1.0);
  if (sk == 44) { float beat = vT.w > 90.0 ? 0.5 + 0.5 * sin(uClock * 2.0 + seed * 40.0) : 1.0; gSoft = 0.0; gAlb = vT.rgb * 0.5; gEmit = vT.rgb * mix(0.22, 1.0, night) * 2.6 * beat; return; }
  if (sk == 40) {
    // Mushroom: skin with warts above, lit gills below.
    vec3 lamp = dusk(seed * 7.0); float r = length(g / R);
    if (under || dot(N, up) < -0.12) {
      if (!under) r = 1.0 - 0.85 * (1.0 - clamp((y - B) / tall, 0.0, 1.0)); float a = atan(g.y, g.x), n = floor(min(R.x, R.y) * 9.0) * 4.0, s = abs(fract(a * n / 6.2831853) - 0.5) * 2.0, w = n / max(length(g), 0.3) * fp * 0.35; s = mix(smoothstep(0.1, 0.9, s), 0.5, clamp(w, 0.0, 1.0));
      gAlb = mix(vec3(0.42, 0.36, 0.5), lamp, 0.25) * (0.25 + 0.75 * s) * (0.75 + 0.5 * d2.r); gEmit = lamp * (0.12 + 0.88 * s) * mix(0.1, 1.15, night) * (0.25 + 0.95 * smoothstep(1.0, 0.25, r)) * (0.92 + 0.08 * sin(uClock * 0.7 + seed * 30.0)); gSoft = 0.3; return;
    }
    vec2 q = g / (min(R.x, R.y) > 3.0 ? 1.9 : 0.5), id = floor(q), f = fract(q) - 0.5; float a = h1(id, seed), b = h1(id + 17.0, seed), flat_ = smoothstep(0.15, 0.6, dot(N, up)), k = min(R.x, R.y) > 3.0 ? fp / 1.9 : fp / 0.5;
    float wart = disc(f - (vec2(a, b) - 0.5) * 0.5 + (d2.gb - 0.5) * 0.12, 0.09 + 0.2 * b * b, k + 0.02) * step(0.38, a) * mix(0.25, 1.0, flat_) * smoothstep(1.0, 0.1, k);
    vec3 c = vT.rgb * (0.7 + 0.6 * d2.r) * (0.82 + 0.36 * d0.r); c = mix(c, c * 1.7 + 0.03, smoothstep(0.55, 1.0, r) * 0.5); c *= 1.0 - 0.25 * smoothstep(0.52, 0.6, texture2D(uDetail, g / 6.0 + seed).r) * near;
    gAlb = mix(c, vec3(0.62, 0.6, 0.66), wart * 0.85) * ao; if (!top) N = normalize(N + up * ((y - B) / tall - 0.5) * 0.6); gN = normalize(N + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 0.3 * near); gRo = mix(0.38, 0.8, wart);
    // Light soaks up through the flesh and out at the warts.
    gEmit = lamp * night * (0.035 + 0.75 * wart + 0.22 * pow(1.0 - facing, 2.5) + 0.07 * smoothstep(0.7, 1.0, r)) + gAlb * gDay * 0.05; return;
  }
  if (sk == 45) {
    // Stalk: pale, stringy, with round windows.
    vec3 lamp = dusk(seed * 7.0); float fib = texture2D(uDetail, vec2(u / 0.9, y / 14.0) + seed).r;
    vec3 c = vT.rgb * (0.62 + 0.62 * fib) * (0.8 + 0.4 * d0.r); c = mix(c, vec3(0.05, 0.075, 0.05), smoothstep(1.6, 0.0, ab + (d2.r - 0.5) * 1.6) * 0.6); gAlb = c * ao; gRo = 0.72; gN = normalize(N + T * (fib - 0.5) * 1.1 * near);
    if (top || under) { gAlb *= 0.8; if (under) gEmit = lamp * 0.1 * night; return; }
    if (tall > 2.4 && min(R.x, R.y) > 1.7) {
      float bw = vF.z > 900.0 ? 6.2831853 * min(R.x, R.y) / max(3.0, floor(6.2831853 * min(R.x, R.y) / 2.5)) : 2.0 * vF.z / max(1.0, floor(2.0 * vF.z / 2.6)); vec2 q = vec2((vF.z > 900.0 ? u : u + vF.z) / bw, (y - max(B, 0.0) - 0.35) / 2.9), id = floor(q), p = (fract(q) - 0.5) * vec2(bw, 2.9);
      float a = h1(id + 9.0, seed), r = 0.42 + 0.26 * h1(id + 31.0, seed), l = length(p), on = step(0.24, a) * step(0.0, q.y) * step(max(B, 0.0) + (id.y + 1.0) * 2.9, H + 0.3) * (vF.z > 900.0 ? 1.0 : step(0.9, vF.z)), pane = disc(p, r, fp + 0.01) * on, rim = disc(p, r + 0.13, fp + 0.01) * on - pane;
      float bars = max(smoothstep(0.03 + fp, 0.02, abs(p.x)), smoothstep(0.03 + fp, 0.02, abs(p.y))) * near; vec3 room = mix(lamp, vec3(0.9, 0.7, 1.0), 0.25 * a) * (0.55 + 0.6 * smoothstep(r, 0.0, l)) * (0.75 + 0.5 * d2.r);
      float lit = step(0.32, a); gAlb = mix(gAlb, vec3(0.02, 0.02, 0.035), pane); gAlb = mix(gAlb, vT.rgb * 0.45, rim); gN = normalize(gN + (T * p.x + up * p.y) / max(l, 0.1) * rim * 0.8); gRo = mix(gRo, 0.15, pane);
      gEmit += room * pane * (1.0 - 0.8 * bars) * lit * mix(0.12, 1.05, night) + lamp * 0.1 * exp(-max(l - r, 0.0) * 2.2) * on * lit * night * (1.0 - pane);
    }
    gEmit += gAlb * lamp * night * 0.12; return;
  }
  if (sk == 41) {
    // Comb: six-sided cells of wax, some sealed, some full of amber light.
    float s = under || top ? 1.7 : min(R.x, R.y) > 1.6 ? 1.18 : 0.42; vec2 q = (under || top ? g : vec2(u, y)) / s; vec4 c = hexCell(q); float e = 0.5 - hexD(c.xy), a = h1(c.zw + 400.0, seed), b = h1(c.zw + 433.0, seed), k = fp / s, show = 1.0 - smoothstep(0.25, 0.8, k);
    vec3 wax = mix(vT.rgb, vec3(0.7, 0.48, 0.2), 0.3) * (0.7 + 0.6 * d0.r) * (0.85 + 0.3 * d2.r); float inside = smoothstep(0.075 - k, 0.1 + k, e), rib = top || under ? 0.0 : smoothstep(0.34, 0.2, corner);
    float kind = a < 0.26 ? 0.0 : a < 0.8 ? 1.0 : 2.0; if (tall < 1.7 || top) kind = a < 0.86 ? 0.0 : 1.0; inside *= 1.0 - rib;
    vec3 amber = mix(vec3(0.95, 0.4, 0.035), vec3(1.0, 0.62, 0.14), b), cell = kind < 0.5 ? wax * 1.15 : kind < 1.5 ? amber * vec3(0.42, 0.34, 0.3) : vec3(0.05, 0.025, 0.01);
    float dome = 1.0 - smoothstep(0.0, 0.42, length(c.xy)); gAlb = mix(wax * 0.92, cell * (0.7 + 0.5 * d2.r), inside * show + (1.0 - show) * 0.6); gAlb = mix(gAlb, wax, rib * 0.6) * ao;
    gN = normalize(N + (T * c.x + up * c.y) * (kind < 0.5 ? 1.3 : -0.9) * inside * show * (1.0 - smoothstep(0.1, 0.3, k)) + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 0.2 * near); gRo = mix(0.55, kind > 0.5 && kind < 1.5 ? 0.12 : 0.6, inside);
    // Honey light: behind the amber all night, and the sun through it by day.
    float glow = kind < 0.5 ? 0.05 : kind < 1.5 ? 0.45 + 0.75 * dome : 0.12, lit = kind < 1.5 ? 1.0 : step(0.5, b); float hum = 0.9 + 0.1 * sin(uClock * 0.8 + b * 40.0); if (kind > 0.5 && kind < 1.5) glow *= 0.1 + 1.1 * step(0.56, b);
    gEmit = amber * mix(0.12, glow * lit * hum, show) * mix(0.0, 1.0, max(inside, 1.0 - show)) * night * (under ? 1.2 : top ? 0.22 : 0.95) * mix(1.0, 0.5, smoothstep(300.0, 2500.0, dist)); gEmit += wax * vec3(1.0, 0.5, 0.15) * 0.04 * night + amber * gDay * (0.012 + 0.03 * pow(1.0 - facing, 2.0)) * inside * step(0.5, kind); return;
  }
  if (sk == 42) {
    // Living wood: deep furrows, moss toward the foot, windows where branches used to be.
    float wind = u + 0.6 * sin(y * 0.21 + seed * 20.0) + 0.25 * sin(y * 0.77), f1 = texture2D(uDetail, vec2(wind / 2.1, y / 17.0) + seed).r, f2 = texture2D(uDetail, vec2(wind / 0.7, y / 6.0) + seed * 3.0).r, fur = f1 * 0.62 + f2 * 0.38;
    vec3 c = vT.rgb * mix(0.72, 0.3 + 1.1 * smoothstep(0.3, 0.68, fur), max(near, 0.35)); float moss = smoothstep(0.42, 0.62, d0.r + 0.32 * smoothstep(5.0, 0.0, ab) + (top ? 0.3 : 0.0) + 0.12 * dot(N, up)); c = mix(c, mix(vec3(0.035, 0.06, 0.012), vec3(0.1, 0.14, 0.03), d2.r), moss * 0.8);
    gAlb = c * ao; gRo = 0.92; gN = normalize(N + T * (f2 - 0.5) * 1.7 * near + up * (d2.b - 0.5) * 0.4 * near);
    if (top) { float r = length(g) + 0.25 * d2.r, ring = 0.5 + 0.5 * sin(r * 16.0); gAlb = mix(vec3(0.24, 0.15, 0.075), vec3(0.34, 0.23, 0.12), mix(ring, 0.5, smoothstep(0.05, 0.2, fp))) * (0.7 + 0.6 * d0.r); return; }
    if (under) { gAlb *= 0.7; gEmit = vec3(1.0, 0.6, 0.2) * 0.008 * night; return; }
    if (tall > 3.2 && min(R.x, R.y) > 1.7 && tall < R.x * 6.0) {
      float bw = vF.z > 900.0 ? 6.2831853 * min(R.x, R.y) / max(3.0, floor(6.2831853 * min(R.x, R.y) / 3.1)) : 2.0 * vF.z / max(1.0, floor(2.0 * vF.z / 3.1)); vec2 q = vec2((vF.z > 900.0 ? u : u + vF.z) / bw, (y - max(B, 0.0) - 0.6) / 3.3); float ro = floor(q.y); q.x += vF.z > 900.0 ? 0.5 * mod(ro, 2.0) : 0.0; vec2 id = floor(q), p = (fract(q) - 0.5) * vec2(bw, 3.3);
      float a = h1(id + 9.0, seed), b = h1(id + 31.0, seed); p += (vec2(b, a) - 0.5) * vec2(0.7, 0.5); vec2 h = vec2(0.42 + 0.2 * b, 0.66 + 0.25 * a); float l = length(p / h), w = fp / 0.5 + 0.01, on = step(0.36, a) * step(0.0, q.y) * step(max(B, 0.0) + 0.6 + (ro + 1.0) * 3.3, H + 0.6), pane = clamp((1.0 - l) / w + 0.5, 0.0, 1.0) * on, rim = clamp((1.36 - l) / w + 0.5, 0.0, 1.0) * on - pane;
      float bars = max(smoothstep(0.03 + fp, 0.02, abs(p.x)), smoothstep(0.03 + fp, 0.02, abs(p.y - 0.15))) * near; vec3 room = mix(vec3(1.0, 0.5, 0.13), vec3(0.62, 0.95, 0.2), step(0.76, b)); gAlb = mix(gAlb, vec3(0.03, 0.025, 0.015), pane); gAlb = mix(gAlb, vT.rgb * 1.25 * (0.7 + 0.5 * f2), rim); gN = normalize(mix(gN, N + (T * p.x + up * p.y) * 1.1, rim)); gRo = mix(gRo, 0.2, pane);
      gEmit += room * pane * (1.0 - 0.8 * bars) * (0.6 + 0.5 * (1.0 - l)) * mix(0.07, 0.8, night) + room * 0.2 * exp(-max(l - 1.0, 0.0) * 1.8) * on * (1.0 - pane) * night;
    }
    return;
  }
  if (sk == 46) {
    // Leaves in clumps, ragged against the sky, with something alight in them after dark.
    bool lies = top || under || abs(dot(N, up)) > 0.62; vec2 q = lies ? g : vec2(u, y); vec4 e0 = texture2D(uDetail, q / 4.3 + seed), e1 = texture2D(uDetail, q / 1.25 + seed * 3.0), e2 = texture2D(uDetail, q / 0.42); float clump = e0.r * 0.55 + e1.r * 0.45, leaf = mix(0.5, e2.r, near);
    if (near > 0.0 && facing < 0.42 && !top) { float bite = clump * 0.6 + e2.a * 0.4; if (bite > 0.42 + facing * 1.1) discard; }
    // One round head of leaves, though it is made of cones.
    if (!top) { float t = (y - B) / tall, n = dot(N, up), taper = 1.0 - n / sqrt(max(1.0 - n * n, 1e-4)) * tall / min(R.x, R.y), e = under ? -1.4 : taper > 1.0 ? mix(-1.1, 0.0, t) : taper > 0.5 ? mix(0.0, 0.8, t) : mix(0.8, 3.0, t); if (!under) N = normalize(N - up * n + up * e); }
    vec3 dark = vT.rgb * vec3(0.16, 0.24, 0.12), pale = vT.rgb; gAlb = mix(dark, pale, smoothstep(0.3, 0.68, clump) * (0.45 + 0.9 * leaf)) * (under ? 0.35 : 1.0) * mix(0.7, 1.0, smoothstep(-0.4, 0.8, dot(N, up)));
    gN = normalize(N + (T * (e1.g - 0.5) + up * (e1.b - 0.5)) * 2.6 * (1.0 - smoothstep(0.2, 1.4, fp)) + (T * (e2.g - 0.5) + up * (e2.b - 0.5)) * near); gRo = 0.88; float thru = max(0.0, -dot(gN, uSunV)); gEmit = gAlb * vec3(0.9, 1.0, 0.25) * gDay * (0.035 + 0.12 * thru);
    vec2 s = q / 2.3, id = floor(s); float a = h1(id + 50.0, seed), t = uClock * (0.12 + 0.1 * a) + a * 30.0; vec2 p = (fract(s) - 0.5) * 2.3 - vec2(sin(t), cos(t * 1.3)) * 0.7; float r = max(0.07, fp * 0.7); gEmit += smoothstep(0.42, 0.62, texture2D(uDetail, q / 23.0 + seed).r) * (a > 0.8 ? vec3(1.0, 0.8, 0.4) : vec3(0.56, 1.0, 0.25)) * smoothstep(r, r * 0.4, length(p)) * step(0.62, a) * night * 1.7 * min(1.0, 0.01 / (r * r)); return;
  }
  if (sk == 47) {
    // What their yards are laid with. vT.w says whose: 1 moss and glowing threads, 2 leaf litter and roots, 3 six-sided tiles with light in the joints, 4 swept concrete with painted bays.
    vec4 e0 = texture2D(uDetail, g / 11.0 + seed), e1 = texture2D(uDetail, g / 2.7), e2 = texture2D(uDetail, g / 0.8); gAlb = vT.rgb * (0.55 + 0.6 * e0.r + 0.35 * e1.r); gRo = 0.9; gN = normalize(N + (T * (e2.g - 0.5) + cross(up, T) * (e2.b - 0.5)) * 0.5 * near); int who = int(vT.w + 0.5);
    if (who == 1) {
      vec2 q = g / 1.15 + (e1.gb - 0.5) * 0.5, id = floor(q), f = fract(q) - 0.5; float a = h1(id + 300.0, seed), st = cbox(f, vec2(0.44), vec2(fp + 0.03)); gAlb = mix(vec3(0.028, 0.05, 0.045) * (0.6 + 0.9 * e2.r), gAlb * (0.7 + 0.6 * a), st * step(0.22, a) * smoothstep(0.7, 0.45, e0.r)); gRo = mix(0.95, 0.42, st);
      // Threads under the moss, with a slow pulse running along them.
      float fld = sin(g.x * 0.31 + 2.2 * sin(g.y * 0.19 + seed * 9.0)) + sin(g.y * 0.37 + 2.2 * sin(g.x * 0.16)) + (e1.r - 0.5) * 0.25, ln = abs(fld), wd = 0.05 + fp * 0.35, vein = smoothstep(wd, 0.0, ln) * 0.05 / wd, pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uClock * 0.7 + g.x * 0.13 - g.y * 0.1), 2.0);
      vec2 s2 = fract(g / 0.9) - 0.5; float dot_ = step(0.9, h1(floor(g / 0.9) + 700.0, seed)) * disc(s2 * 0.9, 0.05, fp + 0.02) * (0.05 / (0.05 + fp)); gEmit = mix(vec3(0.04, 0.75, 0.64), vec3(0.3, 0.2, 1.0), smoothstep(-0.3, 0.3, sin(g.x * 0.07 + g.y * 0.05))) * (vein * 0.55 * pulse + dot_ * 0.9) * night;
    } else if (who == 2) { float leaf = smoothstep(0.5, 0.62, e2.r) * smoothstep(0.25, 0.04, fp), path = smoothstep(0.03, 0.0, abs(e0.g - 0.5)); gAlb = mix(mix(vec3(0.03, 0.05, 0.012), vec3(0.075, 0.1, 0.025), e1.r), mix(vec3(0.2, 0.11, 0.03), vec3(0.26, 0.2, 0.05), e1.g), leaf * near * smoothstep(0.35, 0.65, e0.r)) * (0.6 + 0.7 * e2.a); gAlb = mix(gAlb, vT.rgb * (0.6 + 0.8 * e2.r), path * 0.8); }
    else if (who == 3) { vec4 c = hexCell(g / 1.5); float e = 0.5 - hexD(c.xy), a = h1(c.zw + 500.0, seed), k = fp / 1.5, joint = 1.0 - smoothstep(0.02, 0.035 + k, e); joint *= min(1.0, 0.05 / max(k, 0.05)); gAlb *= 0.7 + 0.6 * a; gRo = mix(0.35, 0.6, a); gAlb *= 1.0 - 0.6 * joint; gEmit = vec3(1.0, 0.45, 0.06) * night * (joint * 0.3 * step(0.5, e0.g) + 0.4 * step(0.965, a) * (1.0 - joint)); }
    else { vec2 j = abs(fract(g / 3.0) - 0.5) * 3.0; float jt = smoothstep(0.03 + fp, 0.02, 1.5 - max(j.x, j.y)); gAlb *= 1.0 - 0.4 * jt * near; gRo = 0.6; float l = smoothstep(0.07 + fp, 0.05, abs(abs(fract(g.x / 12.0) - 0.5) * 12.0 - 0.0)) * step(0.3, fract(g.y / 2.4)); gAlb = mix(gAlb, vec3(0.6, 0.35, 0.05), l * 0.7 * smoothstep(0.25, 0.4, e1.r)); }
    return;
  }
  // Cabins: one prism, one cabin. Panels, a band of window, corner castings, a stripe of its owner's colour and a light that says all is well.
  seed = fract(seed + floor(vT.r * 256.0 + 0.5) * 0.02855 + floor(B * 16.0 + 0.5) * 0.00856); vec2 hs = vec2(vF.z, tall * 0.5), p = vec2(u, y - B - hs.y); vec3 trim = vec3(0.045, 0.05, 0.055), coat = vT.rgb * (0.86 + 0.28 * d0.r) * (1.0 - 0.3 * smoothstep(0.56, 0.75, d1.r) * near);
  float own = fract(seed * 91.0); vec3 mark = own < 0.3 ? vec3(0.75, 0.17, 0.03) : own < 0.55 ? vec3(0.03, 0.14, 0.4) : own < 0.8 ? vec3(0.03, 0.42, 0.5) : vec3(0.75, 0.42, 0.04), lamp = own < 0.5 ? vec3(0.05, 0.75, 1.0) : own < 0.8 ? vec3(1.0, 0.32, 0.05) : vec3(0.85, 0.93, 1.0); gRo = 0.42; gMe = 0.15;
  if (top || under) {
    vec2 q = g / 2.4, f = abs(fract(q) - 0.5) * 2.4; float seam = 1.0 - smoothstep(0.02, 0.05 + fp, 1.2 - max(f.x, f.y)); vec2 in0 = R - abs(g); float rim = min(in0.x, in0.y); gAlb = coat * 0.75 * (1.0 - 0.45 * seam * near);
    if (top && fract(seed * 23.0) > 0.45 && min(R.x, R.y) > 1.8) { vec2 c = g / vec2(1.05, 1.75), cf = abs(fract(c) - 0.5); float on = step(0.35, rim); gAlb = mix(gAlb, mix(vec3(0.4), vec3(0.012, 0.02, 0.05) + 0.03 * d2.r, step(max(cf.x, cf.y), 0.46)), on); gRo = mix(gRo, 0.16, on); }
    if (under) { gAlb *= 0.6; float l = smoothstep(max(0.12, fp), 0.04, abs(abs(g.y) - R.y * 0.5)) * step(abs(g.x), R.x * 0.7); gEmit = vec3(0.8, 0.92, 1.0) * l * mix(0.15, 1.3, night); }
    return;
  }
  float w = fp + 0.004, cast_ = 1.0 - step(0.42, corner), frame = max(1.0 - smoothstep(0.13, 0.13 + w, hs.y - abs(p.y)), 1.0 - smoothstep(0.13, 0.13 + w, corner)); float ribs = fract(u / 0.3) - 0.5, r1 = 1.0 - smoothstep(0.05, 0.16, fw.x);
  gAlb = coat; gN = normalize(N + T * sin(ribs * 6.2832) * 0.3 * r1 * (1.0 - frame)); float st = band(p.y, -hs.y + 0.34, -hs.y + 0.56, fw.y); gAlb = mix(gAlb, mark, st * step(0.2, own)); gAlb = mix(gAlb, trim, max(frame * 0.8, cast_ * step(hs.y - 0.5, abs(p.y))));
  if (tall > 1.9 && tall < 9.0 && hs.x > 0.8) {
    // Its end is one big pane; its side a row with rounded corners.
    bool end = hs.x < 2.4; float bw = end ? hs.x * 2.0 : 2.0 * (hs.x - 0.3) / max(1.0, floor((hs.x - 0.3) / 1.15)); float X = end ? 0.0 : floor((u + hs.x - 0.3) / bw), x = end ? u : (fract((u + hs.x - 0.3) / bw) - 0.5) * bw; vec2 h = end ? vec2(hs.x - 0.5, min(hs.y - 0.42, 1.05)) : vec2(bw * 0.5 - 0.24, 0.52), q = abs(vec2(x, p.y - (end ? 0.05 : 0.18))) - h + 0.2;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.2, a = h1(vec2(X + 5.0, floor(vG.x * 0.0) + (abs(g.x) * R.y > abs(g.y) * R.x ? 3.0 : 7.0)), seed), have = end ? 1.0 : step(0.3, a), pane = clamp(-d / w + 0.5, 0.0, 1.0) * have, rim = clamp((0.09 - d) / w + 0.5, 0.0, 1.0) * have - pane; float lit = step(0.36, h1(vec2(X, 11.0), seed));
    vec3 room = (fract(a * 13.0) < 0.55 ? vec3(0.85, 0.93, 1.0) : fract(a * 13.0) < 0.8 ? vec3(1.0, 0.72, 0.4) : lamp) * (0.45 + 0.4 * smoothstep(-0.2, 1.1, p.y) + 0.25 * step(0.55, fract(x * 0.9 + a)) * step(p.y, -0.05)); float F = 0.06 + 0.94 * pow(1.0 - facing, 5.0);
    gAlb = mix(gAlb, trim, rim); gAlb = mix(gAlb, vec3(0.015, 0.02, 0.024), pane); gMe *= 1.0 - pane; gRo = mix(gRo, 0.1, pane); gN = normalize(mix(gN, N, pane)); gEmit += room * pane * lit * mix(0.07, 1.0, night) + pane * F * mirror(reflect(V, N), vp, u, y, seed, fp, dist, T, up, N, gDay); gRef = 1.0 - 0.9 * pane;
  }
  if (tall > 1.2) { vec2 q = vec2(u - hs.x + 0.62, p.y - hs.y + 0.42); float r = max(0.09, fp * 0.8); gEmit += lamp * smoothstep(r, r * 0.5, length(q)) * mix(1.2, 5.0, night) * min(1.0, 0.02 / (r * r)) * (0.55 + 0.45 * step(0.12, fract(uClock * 0.33 + seed * 17.0))); float strip = band(p.y, hs.y - 0.24, hs.y - 0.17, fw.y) * step(0.62, own) * step(0.3, corner); gEmit += lamp * strip * mix(0.1, 1.6, night) * min(1.0, 0.07 / max(fw.y, 0.07)); }
}
`;

const h = (...c: string[]) => c.map(hex);
/** What their yards are laid with: which of the patterns above, and its colour. */
const LAID: Partial<Record<PeopleId, readonly [number, Rgb]>> = { nuumi: [1, hex('#35344c')], thessil: [2, hex('#5a4630')], kyth: [3, hex('#8a5a24')], unowned: [4, hex('#8c9196')] };
/** A sheet of their own ground over a block's lot, a hand's breadth up. Only where towns are level. */
export const yardOf = (o: Block) => { const l = o.site ? LAID[o.zone?.enclave?.people as PeopleId] : undefined; return l && { x: (o.lot[0] + o.lot[1]) / 2, z: (o.lot[2] + o.lot[3]) / 2, hx: (o.lot[1] - o.lot[0]) / 2, hz: (o.lot[3] - o.lot[2]) / 2, who: l[0], c: l[1] }; };
/** What each is made in, most usual first. */
const TINTS: Partial<Record<number, readonly Rgb[]>> = {
  [Skin.Cap]: h('#3d3a80', '#1f5868', '#5c3478', '#5a56a0', '#2b3a70', '#2f6e74'), [Skin.Stem]: h('#8a86a6', '#77769c', '#7d949e', '#958aa8'),
  [Skin.Comb]: h('#c07c22', '#a05e16', '#d89a3a', '#7c4412', '#e0b060'), [Skin.Bark]: h('#7a5c3c', '#8f7048', '#6a5236', '#a3855a'), [Skin.Crown]: h('#5f8a2c', '#7a9a34', '#4a7a30', '#93a03a', '#3f7044'),
  [Skin.Metal]: h('#565c64', '#6a7078', '#454a52'), [Skin.Yard]: h('#6a6460'), [Skin.Cabin]: h('#e2e5e6', '#d9dcdc', '#e07a2a', '#c8ccd0', '#3f6488', '#e8e2d4', '#8a9098'),
};
const LIGHT: Partial<Record<PeopleId, readonly Rgb[]>> = { nuumi: h('#6a5aff', '#2fd8c8', '#c868ff'), kyth: h('#ffb020', '#ff9410', '#ffcf5a'), thessil: h('#ffd890', '#b8f57a', '#ffe6a0'), unowned: h('#40d8ff', '#ff8a28', '#eef6ff') };
/** Colour of a prism in one of these skins. */
export function kinTint(v: Vol, who: PeopleId | undefined): Rgb {
  // Cabins and boughs of one house are each their own colour, though they fall as one.
  const r = new Rng(v.skin === Skin.Cabin || v.skin === Skin.Crown ? hash32(v.seed, Math.round(v.x * 4), Math.round(v.z * 4), v.skin === Skin.Cabin ? Math.round(v.b * 4) : 0) : v.seed ^ 0x33), l = v.skin === Skin.Glow ? (who && LIGHT[who]) ?? LIGHT.unowned! : TINTS[v.skin]!;
  const c = r.chance(0.4) ? l[0]! : r.pick(l), k = v.skin === Skin.Glow ? 1 : r.range(0.8, 1.05); return [c[0] * k, c[1] * k, c[2] * k];
}
