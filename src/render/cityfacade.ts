import { FRONTAGE_GLSL } from './frontage';

/**
 * What city prisms look like up close: masonry, windows with depth, shop fronts, and the odd skins (cloth,
 * planks, water, lit boards, hedges). Spliced into the pixel shader in citykit.ts, which decides how much
 * of it a pixel is close enough to need. Everything here fades to its own mean by footprint.
 */
export const FACADE_GLSL = /* glsl */ `
float band(float x, float a, float b, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
float disc(vec2 p, float r, float w) { return clamp((r - length(p)) / w + 0.5, 0.0, 1.0); }
/** Paint box: the tins a town really buys, blending a little between neighbours. */
const vec3 TINS[12] = vec3[12](vec3(0.3, 0.05, 0.035), vec3(0.62, 0.5, 0.33), vec3(0.04, 0.13, 0.09), vec3(0.6, 0.3, 0.05), vec3(0.035, 0.08, 0.17), vec3(0.55, 0.52, 0.45), vec3(0.42, 0.14, 0.06), vec3(0.08, 0.24, 0.25), vec3(0.2, 0.26, 0.13), vec3(0.09, 0.085, 0.08), vec3(0.5, 0.24, 0.19), vec3(0.2, 0.09, 0.14));
vec3 paint(float h) { float x = fract(h) * 12.0; int i = int(x); return mix(TINS[i], TINS[(i + 1) % 12], fract(x) * 0.45); }
float gShade;
/** An opening of half size h, round headed if arch is 1. */
float hole(vec2 p, vec2 h, float arch, vec2 w) {
  if (arch < 0.5) return cbox(p, h, w);
  float d = p.y > h.y - h.x ? h.x - length(vec2(p.x, p.y - h.y + h.x)) : h.x - abs(p.x); return clamp(d / w.x + 0.5, 0.0, 1.0) * clamp((p.y + h.y) / w.y + 0.5, 0.0, 1.0);
}

/** Courses, joints and weather of a wall. m: 0 render, 1 ashlar, 2 panels, 3 tile, 4 brick. Bevels lean gN, so joints catch the sun. */
void masonry(int m, vec2 p, vec2 fw, float seed, float near, vec4 d0, vec4 d2, vec3 T, vec3 up, inout vec3 wall) {
  if (m == 0) {
    // Render: trowel marks, hairline cracks, patches fallen off to the brick.
    float crack = smoothstep(0.03, 0.0, abs(d0.r - 0.47) + fw.x) * smoothstep(0.5, 0.7, d0.a), bare = smoothstep(0.66, 0.69, d0.r + (d2.r - 0.5) * 0.12) * step(0.5, fract(seed * 17.0));
    wall *= (0.86 + 0.28 * d2.r) * (1.0 - 0.45 * crack * near); wall = mix(wall, vec3(0.2, 0.09, 0.055) * (0.6 + 0.8 * d2.r), bare * near);
    gN = normalize(gN + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 0.35 * near); return;
  }
  vec2 s = m == 1 ? vec2(1.1, 0.52) : m == 2 ? vec2(1.65, 1.2167) : m == 3 ? vec2(0.36, 0.12) : vec2(0.23, 0.0762);
  float gap = m == 1 ? 0.014 : m == 2 ? 0.011 : m == 3 ? 0.005 : 0.0065;
  vec2 c = p / s; float row = floor(c.y); c.x += m == 2 ? 0.0 : 0.5 * mod(row, 2.0);
  vec2 f = fract(c) - 0.5, id = vec2(floor(c.x), row), px = fw / s; float show = 1.0 - smoothstep(0.35, 1.1, max(px.x, px.y));
  vec3 mortar = m == 4 ? vec3(0.33, 0.29, 0.245) : wall * 0.42;
  float lose = m == 4 ? 0.2 : m == 3 ? 0.1 : 0.05;
  if (show > 0.0) {
    float a = h1(id, seed), b = h1(id + 7.0, seed), face = cbox(f * s, s * 0.5 - gap, fw + 0.002);
    vec3 one = wall * (m == 4 ? 0.62 + 0.72 * a : m == 3 ? 0.78 + 0.44 * a : 0.86 + 0.28 * a) * (m == 1 ? 0.82 + 0.36 * d2.r : 0.9 + 0.2 * d2.r);
    if (m == 4) one = mix(one, one * vec3(0.5, 0.45, 0.5), step(0.9, b));
    vec2 e = smoothstep(s * 0.5 - gap - (m == 1 ? 0.045 : 0.018), s * 0.5 - gap, abs(f * s)) * sign(f);
    gN = normalize(gN + (T * e.x + up * e.y) * 0.6 * show * face + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * (m == 3 ? 0.05 : 0.28) * near);
    if (m == 3) gRo = mix(0.85, 0.28, face * show);
    if (m == 2) { vec2 h = abs(abs(f * s) - s * vec2(0.36, 0.34)); one *= 1.0 - 0.6 * disc(h, 0.03, fw.x); }
    wall = mix(mix(wall, mortar, lose), mix(mortar, one, face), show);
  } else wall = mix(wall, mortar, lose);
}

/** Someone standing with feet at the origin: head, neck, shoulders, arms and legs. */
float person(vec2 p, float w) {
  if (abs(p.x) > 0.4 || p.y > 1.85) return 0.0;
  float ax = abs(p.x), body = p.y > 1.38 ? mix(0.05, 0.2, smoothstep(1.5, 1.4, p.y)) : p.y > 0.8 ? mix(0.155, 0.205, smoothstep(0.95, 1.4, p.y)) : mix(0.1, 0.16, p.y / 0.8);
  return max(disc((p - vec2(0.0, 1.62)) * vec2(1.25, 1.0), 0.118, w), max(band(ax, p.y < 0.76 ? 0.018 : -1.0, body, w) * band(p.y, 0.0, 1.54, w), band(ax - (1.45 - p.y) * 0.07, 0.195, 0.255, w) * band(p.y, 0.78, 1.42, w)));
}
#if SHOP
/** Inside of a shop: a lit box with stocked walls, people part way in and a dressed window. rp runs from the room's own corner. */
vec3 shopRoom(vec3 rp, vec3 rd, vec3 sz, vec2 id, float seed, float kind, float fp, vec3 tone) {
  vec3 tt = vec3((step(0.0, rd.x) * sz.x - rp.x) / (abs(rd.x) < 1e-3 ? (rd.x < 0.0 ? -1e-3 : 1e-3) : rd.x), (step(0.0, rd.y) * sz.y - rp.y) / (abs(rd.y) < 1e-3 ? (rd.y < 0.0 ? -1e-3 : 1e-3) : rd.y), sz.z / rd.z);
  float t = min(tt.x, min(tt.y, tt.z)), w = fp * 1.4 + 0.004, r = h1(id + 5.0, seed), r2 = h1(id + 6.0, seed); vec3 hp = rp + rd * t, c, dye = paint(r2);
  if (t == tt.y) {
    if (rd.y > 0.0) c = vec3(0.34) + 3.2 * band(abs(fract(hp.x / 1.6) - 0.5) * 1.6, -1.0, 0.09, w * 2.0) * band(fract(hp.z / 1.3), 0.15, 0.85, 0.05);
    else { vec2 q = floor(hp.xz / 0.45); c = mix(mix(vec3(0.3, 0.2, 0.12), vec3(0.45), step(0.5, r)), vec3(0.12), 0.5 * mod(q.x + q.y, 2.0) * step(0.5, r)); }
  } else {
    vec2 q = t == tt.z ? hp.xy : hp.zy; c = mix(vec3(0.62, 0.56, 0.47), dye, 0.45);
    if (kind < 0.62 || kind > 0.86) {
      // Shelves of goods in runs of one colour, narrow for books and bottles.
      float cw = kind > 0.86 ? 0.09 : 0.24; vec2 g = q / vec2(cw, 0.46), gi = floor(g), f = fract(g); float a = h1(gi, seed + r), run = h1(floor(gi / vec2(5.0, 1.0)), seed + r2);
      float item = band(abs(f.x - 0.5) * cw, -1.0, cw * (0.34 + 0.12 * a), w) * band(f.y * 0.46, 0.03, 0.18 + 0.2 * a, w), on = step(q.y, 2.45) * step(0.1, a);
      vec3 shelf = vec3(0.17, 0.12, 0.085); c = mix(c, mix(shelf, paint(run + a * 0.12) * (0.6 + 0.7 * a) * (0.55 + 1.1 * f.x * (1.4 - f.x)) * (1.0 - 0.45 * smoothstep(0.24, 0.42, f.y)) + 0.22 * band(f.y, 0.2, 0.32, w * 2.0) * step(0.5, run), item * on), step(q.y, 2.5));
      c = mix(c, vec3(0.5, 0.4, 0.28), band(f.y * 0.46, -0.1, 0.03, w) * step(q.y, 2.5));
    } else {
      // Pictures, or a menu board, on a plain wall over a dado.
      vec2 g = q / vec2(1.3, 9.0), gi = floor(g); float a = h1(gi, seed + r); vec2 f = vec2((fract(g.x) - 0.5) * 1.3, q.y - 1.75);
      c = mix(c, vec3(0.08), cbox(f, vec2(0.42, 0.34), vec2(w))); c = mix(c, paint(a) * (0.6 + 0.9 * step(0.5, fract(f.y * 5.0 + a * f.x * 6.0))), cbox(f, vec2(0.38, 0.3), vec2(w)));
      c = mix(c, vec3(0.16, 0.1, 0.06), step(q.y, 0.95));
    }
  }
  // Light pools under the lamps and fails in the corners.
  vec3 cr = min(hp, sz - hp); if (t == tt.x) cr.x = 9.0; if (t == tt.y) cr.y = 9.0; if (t == tt.z) cr.z = 9.0; c *= (0.22 + 0.62 * exp(-0.3 * abs(hp.z - 1.6)) * (0.7 + 0.45 * cos(hp.x * 4.333))) * (0.45 + 0.55 * smoothstep(0.0, 0.5, min(cr.x, min(cr.y, cr.z))));
  float reach = t * rd.z;
  // Counter or tables, and whoever is there.
  float z = sz.z * 0.5; if (z < reach) {
    vec2 q = (rp + rd * (z / rd.z)).xy; float k = floor(q.x / 1.25), a = h1(vec2(k, id.x), seed + 0.3), fx = (fract(q.x / 1.25) - 0.5) * 1.25;
    c = mix(c, paint(a * 3.0) * 0.55, person(vec2(fx + (a - 0.5) * 0.5, q.y), w) * step(0.52, a)); c = mix(c, vec3(0.5, 0.33, 0.23), disc(vec2(fx + (a - 0.5) * 0.5, q.y - 1.6) * vec2(1.25, 1.0), 0.1, w) * step(0.52, a));
    float top = kind < 0.35 ? 1.0 : 0.76, bar = step(0.25, h1(vec2(floor(q.x / 2.5), id.x), seed + 0.7));
    c = mix(c, mix(vec3(0.2, 0.12, 0.07), dye * 0.7, step(0.5, r)) * (0.75 + 0.25 * step(0.08, fract(q.x / 0.6))), band(q.y, -1.0, top, w) * bar); c = mix(c, vec3(0.75, 0.7, 0.62), band(q.y, top - 0.05, top, w) * bar);
  }
  c *= tone;
  // Hanging lamps.
  z = sz.z * 0.28; if (z < reach) {
    vec2 q = (rp + rd * (z / rd.z)).xy; float hang = 2.05 + 0.25 * r; vec2 f = vec2((fract(q.x / 1.45) - 0.5) * 1.45, q.y - hang); float d = length(f);
    c = mix(c, vec3(0.04), band(abs(f.x), -1.0, 0.008, w) * step(hang, q.y)); c += tone * (3.6 * disc(f, 0.1 + 0.05 * r2, w) + 0.16 * exp(-d * d * 7.0));
  }
  // The window itself.
  z = 0.5; if (z < reach) {
    vec2 q = (rp + rd * (z / rd.z)).xy; vec3 lit = tone * 1.15;
    if (kind < 0.34) {
      // Boxes and bottles in a heap.
      vec2 g = (q - vec2(0.0, 0.42)) / vec2(0.3, 0.26), gi = floor(g), f = fract(g) - 0.5; float a = h1(gi, seed + r2), pile = 1.0 + 2.6 * h1(vec2(floor(gi.x / 3.0), 2.0), seed + r);
      c = mix(c, paint(h1(vec2(floor(gi.x / 3.0), gi.y), seed + r)) * lit * (0.4 + 0.4 * a) * (0.75 + 0.9 * f.x) * (0.8 + 0.7 * f.y) + 0.3 * lit * cbox(f, vec2(0.2, 0.08), vec2(0.08)) * step(0.4, a), cbox(f * vec2(0.3, 0.26), mix(vec2(0.13, 0.12), vec2(0.06, 0.1), step(0.6, a)), vec2(w)) * step(0.0, gi.y) * step(gi.y, pile) * step(0.12, a)); c = mix(c, vec3(0.42, 0.33, 0.22) * lit * (0.55 + 0.45 * step(0.36, q.y)), band(q.y, -1.0, 0.42, w));
    } else if (kind < 0.56) {
      // Clothes on stands.
      float k = floor(q.x / 1.0), a = h1(vec2(k, 4.0), seed + r); vec2 f = vec2((fract(q.x) - 0.5), q.y - 0.12); float coat = band(abs(f.x), -1.0, mix(0.15 + 0.12 * a, 0.2, smoothstep(0.55, 1.35, f.y)) - 0.04 * smoothstep(0.2, 0.0, abs(f.y - 1.02)), w) * band(f.y, 0.4 + 0.5 * h1(vec2(k, 8.0), seed), 1.45, w);
      c = mix(c, vec3(0.5, 0.45, 0.4) * lit, person(f, w) * step(0.45, a)); c = mix(c, paint(a * 5.0) * lit * (0.55 + 0.35 * sin(q.x * 40.0 + f.y * 3.0) * f.x + 1.6 * (0.25 - f.x * f.x * 3.0)), coat * step(0.45, a));
    } else if (kind < 0.76) {
      // A table for two.
      float a = h1(vec2(floor(q.x / 1.9), 4.0), seed + r); vec2 f = vec2((fract(q.x / 1.9) - 0.5) * 1.9, q.y);
      float wood = max(max(cbox(f - vec2(0.0, 0.74), vec2(0.36, 0.022), vec2(w)), cbox(f - vec2(0.0, 0.36), vec2(0.025, 0.36), vec2(w))), max(cbox(vec2(abs(f.x) - 0.68, f.y - 0.44), vec2(0.19, 0.025), vec2(w)), cbox(vec2(abs(f.x) - 0.86, f.y - 0.45), vec2(0.022, 0.45), vec2(w))));
      c = mix(c, vec3(0.22, 0.12, 0.06) * lit, wood); c = mix(c, paint(a * 7.0) * 0.6 * lit, max(cbox(vec2(abs(f.x) - 0.7 + (f.y - 0.8) * 0.12, f.y - 0.78), vec2(0.12 + 0.05 * smoothstep(0.5, 0.95, f.y), 0.28), vec2(w * 2.0)), disc(vec2(abs(f.x) - 0.6, f.y - 1.22) * vec2(1.2, 1.0), 0.1, w)) * step(0.45, a)); c += tone * 1.6 * disc(f - vec2(0.0, 0.83), 0.035, w);
    } else if (kind < 0.86) {
      // Screens, all showing something.
      vec2 g = q / vec2(0.95, 0.72), gi = floor(g), f = (fract(g) - 0.5) * vec2(0.95, 0.72); float a = h1(gi, seed + r), m = cbox(f, vec2(0.4, 0.27), vec2(w)) * step(0.3, a) * step(gi.y, 2.5);
      c = mix(c, vec3(0.03), cbox(f, vec2(0.43, 0.3), vec2(w)) * step(0.3, a) * step(gi.y, 2.5)); c = mix(c, 1.5 * mix(paint(a * 4.0), paint(a * 4.0 + 0.3), smoothstep(-0.2, 0.2, f.y + 0.1 * sin(f.x * 9.0 + uClock * (0.4 + a)))), m);
    } else {
      // Plants.
      vec4 e = texture2D(uDetail, q / 1.3 + r); float a = h1(vec2(floor(q.x / 0.8), 3.0), seed + r); vec2 f = vec2((fract(q.x / 0.8) - 0.5) * 0.8, q.y - 0.75 - 0.35 * a);
      c = mix(c, paint(a) * 0.5 * lit, cbox(vec2(f.x, q.y - 0.2), vec2(0.16, 0.2), vec2(w))); c = mix(c, mix(vec3(0.05, 0.13, 0.03), vec3(0.22, 0.36, 0.08), e.r) * (0.4 + 1.1 * e.a) * lit, disc(f + (e.gb - 0.5) * 0.5, 0.32 + 0.1 * a, 0.03 + w));
    }
  }
  return c;
}

${FRONTAGE_GLSL}
/** Street level: one unit after another, each with its own paint, sign, door and trade. y from the pavement, tall is the height to fill, shut the share closed. */
void shopRow(float u, float y, float tall, float side, float seed, float shut, vec2 fw, float fp, float dist, float night, vec3 V, vec3 T, vec3 up, vec3 N, vec4 d0, vec4 d2, inout vec3 alb, out float win, out vec3 glow) {
  win = 0.0; glow = vec3(0.0);
  float hw = vF.z > 900.0 ? 600.0 : vF.z, len = 2.0 * hw - 0.9; if (len < 2.2) return;
  float n = max(1.0, floor(len / (4.4 + 3.0 * fract(seed * 3.7)) + 0.5)), w = len / n, X = (u + hw - 0.45) / w, k = clamp(floor(X), 0.0, n - 1.0), x = (X - k - 0.5) * w;
  vec2 id = vec2(k + side * 64.0, 2.0); float a = h1(id, seed), b = h1(id + 1.0, seed), c = h1(id + 2.0, seed), d = h1(id + 3.0, seed), e = h1(id + 4.0, seed);
  vec2 aw = fw + 0.003; float half_ = w * 0.5 - 0.2, F1 = min(3.9, tall - 0.14), F0 = F1 - 0.66, G0 = b > 0.55 ? 0.14 : 0.55, G1 = F0 - 0.07;
  float in_ = band(abs(x), -1.0, half_, aw.x);
  vec3 coat = paint(a) * mix(0.75, 1.1, c), trim = mix(coat * 0.45, vec3(0.5, 0.44, 0.34), step(0.6, d));
  if (e > 0.11 && e < 0.17 && w > 3.4 && gWard < 6.5) {
    // Through to a yard behind.
    float aw2 = min(1.7, w * 0.4), top = min(tall - 0.5, 3.5); vec2 p = vec2(x, y - top * 0.5); float o = hole(p, vec2(aw2, top * 0.5), 1.0, aw), rim = max(hole(vec2(x, y - top * 0.5 - 0.1), vec2(aw2 + 0.26, top * 0.5 + 0.18), 1.0, aw) - o, 0.0);
    alb = mix(alb, alb * 1.4, rim * (0.8 + 0.2 * step(0.06, fract(y / 0.4)))); vec3 in_ = hood() * mix(0.02, 0.14, night) + gDay * 0.004;
    if (fp < 0.2 && dist < 260.0) in_ = mix(in_, throughArch(vec3(x + aw2, max(y, 0.01), 0.0), vec3(dot(V, T), dot(V, up), max(-dot(V, N), 0.03)), aw2 * 2.0, top, id, seed, fp * (1.0 + 2.0 / max(dist, 1.0)), night, gDay), smoothstep(0.2, 0.09, fp));
    alb *= 1.0 - o; glow += in_ * o; return;
  }
  if (e < 0.11 && w > 3.0) {
    // The way up to the homes above: a panelled door in an arch, with a lamp over it.
    vec2 p = vec2(x, y); float o = max(cbox(p - vec2(0.0, 1.15), vec2(0.72, 1.15), aw), disc(p - vec2(0.0, 2.3), 0.72, aw.x)), rim = max(cbox(p - vec2(0.0, 1.15), vec2(0.95, 1.15), aw), disc(p - vec2(0.0, 2.3), 0.95, aw.x)) - o;
    vec2 q = vec2(abs(x) - 0.35, fract(y / 0.78) * 0.78 - 0.39); float panel = cbox(q, vec2(0.24, 0.29), aw) * step(y, 2.3);
    alb = mix(alb, alb * 1.35, max(rim, 0.0)); alb = mix(alb, coat * (0.7 + 0.5 * panel) * (0.8 + 0.4 * d2.r) * smoothstep(-0.9, 0.7, 0.72 - abs(x) + 0.3), o); alb = mix(alb, vec3(0.6, 0.45, 0.2), disc(p - vec2(0.12, 1.1), 0.04, aw.x));
    float fan = disc(p - vec2(0.0, 2.36), 0.6, aw.x) * step(2.36, y) * step(0.06, abs(fract(atan(y - 2.36, x) * 1.59) - 0.5)); glow += vec3(1.0, 0.72, 0.42) * 0.5 * fan * mix(0.5, 1.0, night); float l = length(p - vec2(1.25, 2.35)); glow += vec3(1.0, 0.7, 0.4) * (disc(p - vec2(1.25, 2.35), 0.11, aw.x) * 3.0 + 0.1 * exp(-l * l * 2.0) * night); return;
  }
  alb = mix(alb, coat * (0.86 + 0.28 * d2.r) * (1.0 - 0.25 * smoothstep(0.55, 0.75, d0.r)), in_ * band(y, -9.0, F1, aw.y)); gN = normalize(mix(gN, N, in_ * band(y, -9.0, F1, aw.y))); gRo = mix(gRo, 0.45, in_ * band(y, -9.0, F1, aw.y));
  // Fascia with a cornice, and a name in letters nobody here can read.
  float fas = in_ * band(y, F0, F1, aw.y); vec2 q = vec2(x, y - (F0 + F1) * 0.5); float bright = step(0.35, d);
  alb = mix(alb, coat * (0.9 + 0.2 * d2.r), fas); alb *= 1.0 + 0.8 * in_ * band(y, F1 - 0.09, F1, aw.y) - 0.5 * in_ * band(y, F1 - 0.16, F1 - 0.09, aw.y);
  float gs = 0.4, name = half_ * (0.4 + 0.4 * c); vec2 cell = vec2(q.x / gs, q.y / 0.36 + 0.5), ci = floor(cell), cf = fract(cell); vec2 bit = floor(cf * vec2(4.4, 4.99)); float stroke = step(bit.x, 2.5) * step(0.44, h1(bit + vec2(ci.x * 5.0, 0.0), seed + a)) * step(0.0, cell.y) * step(cell.y, 1.0) * step(abs(q.x), name) * step(0.13, h1(ci, seed + b));
  float sh = 1.0 - smoothstep(0.05, 0.16, fp); stroke = mix(0.36 * band(abs(q.y), -1.0, 0.18, aw.y) * step(abs(q.x), name), stroke, sh);
  vec3 ink = bright > 0.5 ? mix(vec3(1.0, 0.82, 0.55), mix(uCLight, paint(b) * 1.6, 0.6), step(0.45, c)) : vec3(0.7, 0.62, 0.48);
  alb = mix(alb, ink * 0.6, stroke * in_ * 0.9); glow += ink * stroke * in_ * bright * mix(0.35, 1.2, night) + ink * bright * 0.02 * night * fas * smoothstep(0.5, 0.0, abs(q.y));
  float below = in_ * band(y, -9.0, F0, aw.y);
  gShade *= 1.0 - 0.45 * below * smoothstep(0.55, 0.0, F0 - y);
  if (e > 1.0 - shut) {
    // Closed: a painted roller shutter, someone's picture half worn off it.
    float sl = fract(y / 0.11), on = below * band(abs(x), -1.0, half_ - 0.1, aw.x) * step(0.05, y), f1 = 1.0 - smoothstep(0.03, 0.09, fw.y);
    vec3 sheet = mix(vec3(0.3, 0.31, 0.32), paint(d), 0.35); vec2 m = vec2(x, y - 1.5); float s1 = sin(length(m - vec2(1.0 - 2.0 * a, 0.4)) * 4.0 + b * 6.0 + d0.r * 3.0), s2 = sin(m.x * (1.0 + 2.0 * c) + m.y * 2.4 + a * 9.0);
    if (d > 0.4) sheet = mix(sheet, mix(paint(a + 0.4), paint(b + 0.1), smoothstep(-0.04, 0.04, s2)) * 0.8, smoothstep(-0.05, 0.05, s1) * step(0.36, d2.r * 0.5 + d0.r * 0.5));
    alb = mix(alb, sheet * (1.0 + 0.4 * (sl - 0.5) * f1) * (0.75 + 0.4 * d2.r), on); gN = normalize(gN + up * (sl - 0.5) * 0.7 * f1 * on); gRo = mix(gRo, 0.5, on); return;
  }
  int let_ = letTo(id, seed);
  if (let_ >= 0) {
    // Open to the street: no glass, a shutter rolled up under the sign, and somebody's work.
    float hd = F0 - 0.34, m = in_ * band(abs(x), -1.0, half_ - 0.12, aw.x) * band(y, 0.03, hd, aw.y), roll = in_ * band(y, hd, F0 - 0.03, aw.y); vec3 r = mix(TRADE[let_ < 12 ? let_ : 1], vec3(1.0, 0.8, 0.55), 0.4) * 0.22;
    alb = mix(alb, vec3(0.24, 0.24, 0.23) * (0.7 + 0.5 * step(0.4, fract(y / 0.07)) * (1.0 - smoothstep(0.02, 0.06, fw.y))), roll);
    if (fp < 0.2 && dist < 260.0) r = mix(r, workshop(vec3(x + w * 0.5, clamp(y, 0.02, F0), 0.0), vec3(dot(V, T), dot(V, up), max(-dot(V, N), 0.03)), vec3(w, F0 + 0.1, 5.5), id, seed, let_, fp * (1.0 + 2.0 / max(dist, 1.0))), smoothstep(0.2, 0.09, fp));
    alb *= 1.0 - m; glow += r * m * mix(0.6, 0.5, night); glow += alb * TRADE[let_ < 12 ? let_ : 1] * (1.0 - m) * below * 0.08 * night; return;
  }
  // Frame, door, stall riser.
  float ds = d < 0.5 ? -1.0 : 1.0, dx = x - ds * (half_ - 0.85), door = below * band(abs(dx), -1.0, 0.6, aw.x), fr = 0.055;
  float bay = max(1.0, floor((2.0 * half_ - 1.4) / 1.6 + 0.5)), px = (x * ds + half_) / ((2.0 * half_ - 1.4) / bay), mx = abs(fract(px) - 0.5) * (2.0 * half_ - 1.4) / bay, pw = 0.5 * (2.0 * half_ - 1.4) / bay;
  float pane = below * (1.0 - door) * band(mx, -9.0, pw - fr, aw.x) * band(y, G0, G1, aw.y) * (1.0 - band(y, 2.42, 2.5, aw.y));
  float dg = below * band(abs(dx), -1.0, 0.44, aw.x) * max(band(y, 0.42, 2.12, aw.y), band(y, 2.3, G1, aw.y));
  win = max(pane, dg);
  float riser = below * (1.0 - door) * band(y, -9.0, G0 - 0.05, aw.y);
  if (b < 0.3) { vec2 ti = vec2(x, y) / 0.12; alb = mix(alb, mix(trim * 1.4, vec3(0.55), mod(floor(ti.x) + floor(ti.y), 2.0) * 0.6), riser * (1.0 - smoothstep(0.03, 0.1, fp))); }
  alb *= 1.0 - 0.35 * riser * smoothstep(0.35, 0.0, y); alb = mix(alb, vec3(0.62, 0.48, 0.22), below * cbox(vec2(dx + ds * 0.5, y - 1.15), vec2(0.018, 0.22), aw));
  vec3 tone = c < 0.5 ? vec3(1.0, 0.8, 0.55) : c < 0.7 ? vec3(1.0, 0.92, 0.8) : c < 0.84 ? vec3(0.78, 0.93, 1.0) : mix(uCLight, paint(a) * 1.5, 0.4);
  float open = 0.75 + 0.5 * a; vec3 room = tone * 0.3;
  if (fp < 0.2 && dist < 260.0) {
    float face = max(-dot(V, N), 0.03); vec3 rd = vec3(dot(V, T), dot(V, up), face), rp = vec3(x + w * 0.5, clamp(y, 0.02, F0), 0.0);
    // Glass set back behind the frame: the sill and jambs show from the side.
    vec2 back = rd.xy / face * 0.12; float seen = below * band(mx + sign(fract(px) - 0.5) * back.x * ds * -1.0, -9.0, pw - fr, aw.x) * band(y + back.y, G0, G1, aw.y); float jamb = pane * (1.0 - seen); win *= 1.0 - jamb * (1.0 - door); alb = mix(alb, coat * 0.5, jamb);
    vec3 r = shopRoom(rp, rd, vec3(w, F0 + 0.1, 5.5), id, seed, b * 0.35 + a * 0.65, fp * (1.0 + 2.0 / max(dist, 1.0)), tone); room = mix(room, r, smoothstep(0.2, 0.09, fp));
  }
  glow += room * open * win * mix(0.62, 0.42, night);
  // Its light on its own frame and step.
  glow += alb * tone * (1.0 - win) * below * mix(0.05, 0.12, night);
}

#endif
#if KIT == 0
/** A big lit picture: adverts for things that need no words. p is -1 to 1 across, with the shape in k. */
vec3 boardArt(vec2 p, float k, float seed, vec3 tint, float w) {
  float beat = uClock / 7.0 + seed * 9.0, id = floor(beat), t = fract(beat), kind = floor(h1(vec2(id, 3.0), seed) * 6.0), a = h1(vec2(id, 5.0), seed), b = h1(vec2(id, 6.0), seed); w = max(w, 0.004);
  vec3 A = mix(tint, paint(a), 0.35), B = mix(paint(a + 0.42) * 1.2, tint.brg, 0.3), c = mix(A * 0.12, B * 0.45, p.y * 0.5 + 0.5); vec2 q = vec2(p.x * k, p.y);
  if (kind < 1.0) {
    // A world with a ring, turning.
    vec2 o = q - vec2((a - 0.5) * k, -0.1); float r = length(o), l = clamp(dot(o, vec2(-0.6, 0.6)) * 1.3 + 0.5, 0.0, 1.0); c = mix(c, A * (0.15 + 1.3 * l) * (0.8 + 0.35 * sin(o.y * 17.0 + sin(o.x * 5.0 + uClock * 0.4) * 1.4)), disc(o, 0.55, w));
    vec2 e = vec2(o.x * 0.92 + o.y * 0.38, (o.y * 0.92 - o.x * 0.38) * 4.0); float rr = length(e); c = mix(c, B * 1.5 + 0.3, band(rr, 0.78, 1.0, w * 4.0) * (1.0 - step(r, 0.55) * step(0.0, e.y)) * 0.9);
  } else if (kind < 2.0) { float s = fract(q.x * 0.8 + q.y * 0.6 - uClock * 0.12); c = mix(A * 1.1, B * 1.1, band(s, 0.1, 0.55, w)); c = mix(c, vec3(1.3), band(s, 0.62, 0.7, w)); c = mix(c, vec3(0.03), disc(q, 0.62, w)); c = mix(c, vec3(1.4) * mix(A, vec3(1.0), 0.5), band(length(q), 0.4, 0.5, w) * step(0.1, abs(fract(atan(q.y, q.x) / 6.2832 * 3.0 + uClock * 0.1) - 0.5))); }
  else if (kind < 3.0) {
    // A bottle before a burst of rays.
    float ry = sin(atan(q.y + 0.2, q.x) * 9.0 + uClock * 0.35); c = mix(A * 0.35, A * 0.95, smoothstep(-0.2, 0.2, ry)); float bt = max(cbox(q + vec2(0.0, 0.25), vec2(0.24, 0.5), vec2(w)), cbox(q - vec2(0.0, 0.45), vec2(0.09, 0.3), vec2(w))); c = mix(c, B * (0.5 + 1.2 * smoothstep(0.24, -0.2, q.x)) + 0.12, bt); c = mix(c, vec3(1.2), cbox(q + vec2(0.0, 0.25), vec2(0.24, 0.14), vec2(w)));
  } else if (kind < 4.0) { for (float i = 0.0; i < 4.0; i++) { float y = 0.55 * (i / 1.5 - 1.0) * 0.7 + 0.22 * sin(q.x * (2.0 + i) + uClock * (0.5 + 0.2 * i) + i * 2.0 + a * 6.0); c += mix(A, B, i / 3.0) * (0.02 / (abs(q.y - y) + 0.018)) * 0.9; } }
  else if (kind < 5.0) {
    // A face in two flat colours.
    vec2 o = q - vec2((b - 0.5) * k * 0.9, 0.05); c = mix(A * 0.9, B * 0.8, step(0.0, o.x + o.y * 0.3)); float head = disc(o * vec2(1.25, 1.0), 0.42, w); c = mix(c, vec3(0.03), max(disc((o - vec2(0.05, 0.1)) * vec2(1.05, 1.0), 0.5, w), cbox(o + vec2(0.0, 0.85), vec2(0.55, 0.3), vec2(w)))); c = mix(c, mix(vec3(0.85, 0.5, 0.36), B, 0.35) * (1.15 - 0.6 * step(0.0, o.x)), max(head, cbox(o + vec2(0.0, 0.5), vec2(0.13, 0.2), vec2(w)))); c = mix(c, mix(tint, vec3(1.0), 0.4) * 1.5, cbox(o - vec2(0.0, 0.05), vec2(0.36, 0.07), vec2(w)));
  } else { vec2 g = floor(q * 4.0), f = fract(q * 4.0) - 0.5; float h = h1(g + 20.0, seed + a), s = 0.5 + 0.5 * sin(uClock * 1.3 + h * 12.0); c = mix(A * 0.12, mix(A, B, h) * (0.5 + s), disc(f, 0.16 + 0.3 * s, w * 4.0)); }
  // A caption in blocks along the bottom, then a wipe to the next.
  float cap = band(p.y, -0.86, -0.7, w) * step(-0.85, p.x) * step(p.x, -0.85 + 0.9 * b + 0.3) * step(0.18, h1(vec2(floor(q.x * 11.0), 1.0), seed + a)) * step(0.15, fract(q.x * 11.0)); c = mix(c, vec3(1.25), cap);
  return c * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.96, t);
}

#endif
/** What a pane mirrors: the far side of the street, windows and all, and the sky above its roofs. */
vec3 mirror(vec3 r, vec3 vp, float u, float y, float seed, float fp, float dist, vec3 T, vec3 up, vec3 N, vec3 day) {
  float rn = max(dot(r, N), 0.02), ry = dot(r, up), s = 26.0 / rn, U = u + dot(r, T) * s, Y = y + ry * s, wide = fp * (dist + s) / dist / rn;
  float b = floor(U / 21.0), tall = max(7.0, vT.w) * (0.45 + 0.75 * h1(vec2(b + 90.0, 1.0), seed)), a = h1(vec2(b + 90.0, 2.0), seed);
  vec3 sky = skyAt(vp, r) * 0.3183 * mix(2.3, 1.2, clamp(ry * 1.6, 0.0, 1.0));
  vec2 g = fract(vec2(U / 3.4, Y / 3.7)) - 0.5; float pn = mix(0.27, cbox(g, vec2(0.24, 0.28), vec2(wide / 3.0)), 1.0 - smoothstep(0.4, 1.6, wide));
  vec3 house = mix(vec3(0.42, 0.34, 0.26), vT.rgb, 0.4 + 0.3 * a) * (0.6 + 0.6 * a) * (1.0 - 0.75 * pn) * (day * 0.11 + skyAt(vp, N) * 0.2);
  float roof = smoothstep(-0.5 - wide, 0.5 + wide, Y - tall), foot = smoothstep(0.4, -0.4, Y);
  return mix(mix(house, sky, max(roof, smoothstep(0.035, 0.02, rn) * 0.4)), vec3(0.16) * (day * 0.1 + skyAt(vp, up) * 0.25), foot);
}
`;
