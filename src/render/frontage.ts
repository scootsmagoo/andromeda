/**
 * Ground floors that say what goes on behind them. Beside the shops there are open workshops with the town's own trade in them,
 * archways through to a yard, and wash houses; and here too is what every wall knows about its street: which town and what sort
 * of quarter it stands in (`districtCode` in universe/districts.ts), how late people stay up there and the colour of their lamps.
 * Spliced into the city's pixel shader behind cityfacade.ts.
 */
export const DISTRICT_GLSL = /* glsl */ `
uniform float uLate;
/** Which town, by purpose, and which quarter. Things that stand in none say 0 and 0. */
int gTown; float gWard;
void district() { float c = fract(vT.w) * 128.0; if (c > 96.0) c = 0.0; gWard = floor(c / 12.0); gTown = int(c - gWard * 12.0); }
/** The light each trade gives off: what a town looks like from the air. */
const vec3 TRADE[12] = vec3[12](vec3(1.0, 0.66, 0.3), vec3(1.0, 0.46, 0.3), vec3(0.86, 0.95, 0.46), vec3(0.5, 0.95, 0.92), vec3(1.0, 0.4, 0.13), vec3(0.62, 0.8, 1.0), vec3(1.0, 0.3, 0.66), vec3(0.36, 0.78, 1.0), vec3(1.0, 0.6, 0.28), vec3(1.0, 0.76, 0.46), vec3(1.0, 0.9, 0.74), vec3(1.0, 0.3, 0.18));
/** How much of a town is still up in the small hours. */
const float WAKE[12] = float[12](0.16, 0.14, 0.05, 0.07, 0.3, 0.12, 0.42, 0.34, 0.1, 0.24, 0.08, 0.26);
/** Lamps behind the windows of a quarter. */
vec3 hood() {
  vec3 t = TRADE[gTown];
  return gWard < 0.5 ? mix(vec3(0.72, 0.88, 1.0), t, 0.55) : gWard < 1.5 ? mix(vec3(1.0, 0.78, 0.5), t, 0.35) : gWard < 2.5 ? mix(vec3(1.0, 0.7, 0.42), t, 0.75) : gWard < 3.5 ? mix(vec3(1.0, 0.58, 0.28), t, 0.2) : gWard < 4.5 ? mix(vec3(1.0, 0.56, 0.2), t, 0.3) : gWard < 5.5 ? vec3(1.0, 0.8, 0.52) : gWard < 6.5 ? vec3(1.0, 0.72, 0.42) : uCLight;
}
/** Share of rooms with somebody up in them. Homes fill at dusk, empty towards midnight and wake before the sun; offices go home early. */
float awake(bool home) {
  float l = uLate, w = WAKE[gTown] * (gWard > 1.5 && gWard < 2.5 ? 1.3 : gWard > 4.5 ? 0.5 : 1.0);
  float s = home ? 0.05 + 0.5 * (1.0 - smoothstep(0.26, 0.6, l + 0.25 * w)) + 0.3 * smoothstep(0.86, 1.0, l) : 0.09 + 0.42 * (1.0 - smoothstep(0.08, 0.4, l)) + 0.2 * smoothstep(0.9, 1.0, l);
  return s + w * (1.0 - s);
}
/** Share of shops with the shutter down: few by day, most after midnight except where nobody goes to bed. */
float closed(float night) { return mix(0.12, mix(0.62, 0.1, min(1.0, WAKE[gTown] * 2.2)), night * smoothstep(0.24, 0.62, uLate)); }
`;

export const FRONTAGE_GLSL = /* glsl */ `
/** How far a ray from rp goes before it leaves a room of size sz: across, up, and in. */
vec3 leaves(vec3 rp, vec3 rd, vec3 sz) { vec2 s = mix(vec2(-1.0), vec2(1.0), step(0.0, rd.xy)), d = s * max(abs(rd.xy), vec2(1e-3)); return vec3((step(0.0, d) * sz.xy - rp.xy) / d, sz.z / rd.z); }

/** A trade carried on in an open room: 0 to 11 as the towns are numbered, 12 a wash house, 13 a kitchen. */
vec3 workshop(vec3 rp, vec3 rd, vec3 sz, vec2 id, float seed, int k, float fp) {
  vec3 tt = leaves(rp, rd, sz); float t = min(tt.x, min(tt.y, tt.z)), w = fp * 1.4 + 0.004, r = h1(id + 15.0, seed), r2 = h1(id + 16.0, seed), T = uClock + r * 40.0; vec3 hp = rp + rd * t, c;
  bool low = t == tt.y && rd.y < 0.0, high = t == tt.y && rd.y > 0.0, back = t == tt.z; vec2 q = back ? hp.xy : hp.zy;
  // The light it is done by, where that comes from, and how much of the room it leaves dark.
  vec3 L = vec3(1.0, 0.8, 0.54), src = vec3(sz.x * 0.5, 2.7, 2.2), own = vec3(0.0); float dim_ = 0.2;
  c = low ? vec3(0.2, 0.18, 0.16) * (0.7 + 0.6 * texture2D(uDetail, hp.xz / 2.6).r) : high ? vec3(0.14, 0.11, 0.09) * (0.6 + 0.8 * step(0.18, fract(hp.z / 0.9))) : vec3(0.32, 0.25, 0.2) * (0.75 + 0.5 * texture2D(uDetail, q / 1.7 + r).r);
  bool wall = !low && !high;
  if (k == 0 || k == 5) {
    // Freight in tiers; or plates off some hull, leaning, and somebody burning through one.
    if (wall) { vec2 g = q / (k == 0 ? vec2(1.25, 0.92) : vec2(0.8, 2.3)), gi = floor(g), f = (fract(g) - 0.5) * (k == 0 ? vec2(1.25, 0.92) : vec2(0.8, 2.3)); float a = h1(gi, seed + r); float on = k == 0 ? step(gi.y, 2.2 + 0.0 * a) * step(0.12, a) : step(q.y, 1.2 + 1.3 * a);
      vec3 box = paint(a * 5.0) * (0.75 + 0.5 * step(0.5, fract(f.x / 0.14))); if (k == 5) box = mix(vec3(0.22, 0.2, 0.19), paint(a * 3.0), 0.35) * (0.6 + 0.9 * texture2D(uDetail, q / 0.9 + a).r);
      c = mix(c, box * (k == 0 ? 1.0 - 0.6 * (1.0 - cbox(f, vec2(0.58, 0.41), vec2(w))) : 1.0), on); if (k == 0) c = mix(c, vec3(0.6, 0.55, 0.45), cbox(f - vec2(0.3, 0.1), vec2(0.12, 0.09), vec2(w)) * on); }
    if (k == 5) { float z = 2.7; float arc = step(0.35, fract(T * 0.13)) * (0.55 + 0.45 * sin(T * 71.0) * sin(T * 43.0)); src = vec3(sz.x * (0.3 + 0.4 * r2), 0.9, z); L = mix(vec3(1.0, 0.7, 0.42), vec3(0.55, 0.78, 1.0) * 1.3, arc); if (z < t * rd.z) { vec2 p = (rp + rd * z / rd.z).xy - src.xy; own += vec3(0.6, 0.82, 1.0) * arc * (disc(p, 0.05, w) * 14.0 + 0.7 * exp(-dot(p, p) * 9.0)); } }
  } else if (k == 1) {
    // Sacks and cones of spice under a hundred little lamps.
    if (wall) { vec2 g = q / vec2(0.62, 0.8), gi = floor(g), f = fract(g) - 0.5; float a = h1(gi, seed + r); c = mix(c, paint(a * 7.0 + 0.12) * 1.25 * (0.6 + 0.5 * texture2D(uDetail, q / 0.4).r), step(abs(f.x), 0.42 - 0.5 * max(f.y, 0.0)) * step(q.y, 2.5)); }
    vec2 lp = hp.xz; if (high || back) { vec2 g = fract(q / vec2(0.7, 0.55)) - 0.5; float a = h1(floor(q / vec2(0.7, 0.55)), seed); own += paint(a * 9.0) * 5.0 * disc(g, 0.13, w * 2.0) * step(2.4, hp.y) * step(0.3, a); }
  } else if (k == 2) {
    // Trays of seedlings to the ceiling, each with its own strip of light.
    L = vec3(1.0, 0.72, 0.92); dim_ = 0.4;
    if (wall) { float a = h1(vec2(floor(q.x / 0.5), floor(q.y / 0.62)), seed + r), f = fract(q.y / 0.62) * 0.62; vec4 e = texture2D(uDetail, q / 0.55 + a); c = mix(vec3(0.05, 0.045, 0.05), mix(vec3(0.05, 0.2, 0.03), vec3(0.32, 0.55, 0.1), e.r) * 1.3, step(f, 0.1 + 0.32 * a + 0.12 * e.g) * step(0.05, f)); own += vec3(1.0, 0.55, 0.85) * 1.7 * band(f, 0.56, 0.6, w) ; c = mix(c, vec3(0.5), band(f, 0.0, 0.05, w)); }
  } else if (k == 3) {
    // Warm water, blue tiles and a good deal of steam.
    L = vec3(0.62, 0.95, 1.0); src = vec3(sz.x * 0.5, 0.3, 3.0); dim_ = 0.35; vec2 g = (low ? hp.xz : q) / 0.16, f = abs(fract(g) - 0.5); float a = h1(floor(g), seed); c = mix(vec3(0.5, 0.66, 0.66), vec3(0.12, 0.42, 0.48), step(0.62, a) * (1.0 - smoothstep(0.03, 0.1, fp))) * (1.0 - 0.35 * step(0.45, max(f.x, f.y)) * (1.0 - smoothstep(0.02, 0.06, fp)));
    if (low && hp.z > 1.6) { vec2 e = texture2D(uDetail, hp.xz / 1.5 + T * 0.03).gb; c = vec3(0.05, 0.3, 0.34); own += vec3(0.2, 0.75, 0.8) * (0.35 + 1.4 * smoothstep(0.55, 0.7, e.x * 0.6 + e.y * 0.5)); }
  } else if (k == 4) {
    // The furnace at the back, and whoever feeds it, black against it.
    float beat = 0.86 + 0.14 * sin(T * 2.3) * sin(T * 3.7 + 1.0); L = vec3(1.0, 0.45, 0.15) * 2.6 * beat; src = vec3(sz.x * 0.5, 1.2, sz.z - 0.6); dim_ = 0.2;
    if (back) { vec2 p = q - vec2(sz.x * 0.5, 0.95); c *= 0.6 + 0.4 * step(0.06, fract(q.y / 0.24)); float m = max(cbox(p, vec2(0.75, 0.55), vec2(w)), disc(p - vec2(0.0, 0.5), 0.75, w)); own += vec3(1.0, 0.36, 0.07) * m * (2.2 + 3.5 * smoothstep(0.35, 0.7, texture2D(uDetail, vec2(q.x * 0.5, q.y * 0.4 - T * 0.35)).r)) * beat; c *= 1.0 - m; }
    else if (wall) { vec2 f = vec2((fract(q.x / 0.38) - 0.5) * 0.38, q.y - 1.95); float a = h1(vec2(floor(q.x / 0.38), 2.0), seed); c = mix(c, vec3(0.05), max(band(abs(f.x), -1.0, 0.018, w) * band(f.y, -0.6 * a - 0.2, 0.0, w), cbox(f + vec2(0.0, 0.25 + 0.6 * a), vec2(0.05 + 0.06 * a, 0.07), vec2(w)))); }
    if (3.4 < t * rd.z) { vec2 p = (rp + rd * 3.4 / rd.z).xy; for (float i = 0.0; i < 5.0; i++) { float f = fract(T * (0.5 + 0.13 * i) + i * 0.37); vec2 s = vec2(sz.x * 0.5 + (h1(vec2(i, floor(T * (0.5 + 0.13 * i) + i * 0.37)), seed) - 0.5) * 2.6 * f, 1.0 + 1.7 * f - 1.9 * f * f); own += vec3(1.0, 0.6, 0.2) * 6.0 * disc(p - s, 0.02, w) * (1.0 - f); } }
  } else if (k == 6) {
    // Machines that take money and play a tune.
    L = mix(TRADE[6], vec3(0.6, 0.4, 1.0), r); dim_ = 0.35; if (low) c = paint(r2) * (0.5 + 0.5 * mod(floor(hp.x / 0.5) + floor(hp.z / 0.5), 2.0));
    if (wall) { vec2 g = vec2(q.x / 0.78, 0.0), f = vec2((fract(g.x) - 0.5) * 0.78, q.y); float a = h1(vec2(floor(g.x), 3.0), seed + r); vec3 e = paint(a * 9.0) * 1.6; c = mix(c * 0.5, vec3(0.04), cbox(f - vec2(0.0, 1.0), vec2(0.33, 1.0), vec2(w))); vec2 m = floor(vec2(f.x / 0.13, f.y / 0.13)); float b = h1(m + floor(T * (1.0 + a)) * 3.0, seed + a);
      own += cbox(f - vec2(0.0, 1.32), vec2(0.26, 0.3), vec2(w)) * mix(e, e.brg, step(0.5, b)) * (0.4 + 1.6 * b) + e * 2.5 * cbox(f - vec2(0.0, 1.88), vec2(0.28, 0.05), vec2(w)) + e.gbr * 1.5 * cbox(f - vec2(0.0, 0.82), vec2(0.24, 0.02), vec2(w)); }
  } else if (k == 7) {
    // Every message there ever was, blinking.
    L = vec3(0.45, 0.72, 1.0); dim_ = 0.16; if (wall) { vec2 g = q / vec2(0.09, 0.075), gi = floor(g); float a = h1(gi, seed + r), post_ = step(0.9, fract(q.x / 0.85)); c = mix(vec3(0.05, 0.055, 0.065), vec3(0.14), post_); float on = step(0.6, a) * step(0.35, fract(T * (0.2 + 1.6 * a) + a * 17.0)) * (1.0 - post_) * step(q.y, 2.6); own += mix(vec3(0.2, 0.9, 1.0), a > 0.93 ? vec3(1.0, 0.5, 0.1) : vec3(0.3, 1.0, 0.55), step(0.8, a)) * mix(0.33, disc(fract(g) - 0.5, 0.28, w * 9.0), 1.0 - smoothstep(0.012, 0.04, fp)) * on * 2.6; }
  } else if (k == 8) {
    // Banks of candles, one for each person who climbed.
    L = vec3(1.0, 0.62, 0.28); src = vec3(sz.x * 0.5, 1.3, sz.z - 0.7); dim_ = 0.1;
    if (back) { vec2 g = vec2(q.x / 0.17, q.y / 0.24), gi = floor(g), f = (fract(g) - 0.5) * vec2(0.17, 0.24); float a = h1(gi, seed), on = step(q.y, 1.75) * step(0.35, q.y) * step(0.18, a); c = mix(c, vec3(0.6, 0.52, 0.4), cbox(f + vec2(0.0, 0.07), vec2(0.025, 0.06), vec2(w)) * on); vec2 p = f - vec2(0.006 * sin(T * 7.0 + a * 30.0), 0.025); own += vec3(1.0, 0.68, 0.3) * on * (mix(0.12, disc(p * vec2(1.6, 1.0), 0.03, w), 1.0 - smoothstep(0.02, 0.06, fp)) * 7.0 + 0.35 * exp(-dot(p, p) * 260.0));
      vec2 o = q - vec2(sz.x * 0.5, 2.35); c = mix(c, vec3(0.7, 0.5, 0.18), band(length(o), 0.34, 0.42, w)); }
  } else if (k == 9) {
    // Books to the ceiling, a ladder, a green lamp.
    if (wall) { vec2 g = q / vec2(0.055, 0.34), gi = floor(g), f = fract(g); float a = h1(gi, seed + r); c = mix(vec3(0.12, 0.07, 0.04), paint(h1(vec2(floor(gi.x / 6.0), gi.y), seed) + a * 0.12) * (0.55 + 0.6 * a), step(f.y, 0.62 + 0.24 * a) * step(0.08, f.y)); c = mix(c, vec3(0.2, 0.12, 0.06), step(0.93, fract(q.x / 1.1))); float lx = q.x - sz.x * r; c = mix(c, vec3(0.4, 0.26, 0.12), max(band(abs(abs(lx) - 0.22), -1.0, 0.025, w), band(abs(lx), -1.0, 0.22, w) * step(0.86, fract(q.y / 0.3)))); }
  } else if (k == 10) {
    // Pigeonholes, seals, and a clerk with all day.
    L = vec3(1.0, 0.9, 0.72); if (low) c = mix(vec3(0.5, 0.48, 0.44), vec3(0.08), mod(floor(hp.x / 0.6) + floor(hp.z / 0.6), 2.0)); if (wall) { vec2 g = q / vec2(0.3, 0.26), f = (fract(g) - 0.5) * vec2(0.3, 0.26); float a = h1(floor(g), seed + r); c = mix(vec3(0.26, 0.15, 0.07), vec3(0.05, 0.03, 0.02), cbox(f, vec2(0.13, 0.11), vec2(w))); c = mix(c, vec3(0.68, 0.62, 0.48) * (0.6 + 0.4 * a), cbox(f + vec2(0.0, 0.11 - 0.09 * a), vec2(0.11, 0.09 * a), vec2(w)) * step(0.25, a)); c = mix(c, vec3(0.5, 0.05, 0.03), disc(f + vec2(0.0, 0.05), 0.02, w) * step(0.8, a)); }
  } else if (k == 11) {
    // Glass being ground by red light, so that nobody loses their eyes for the evening.
    L = vec3(1.0, 0.3, 0.16) * 1.3; dim_ = 0.14; if (wall) { vec2 g = q / vec2(0.95, 0.95), f = (fract(g) - 0.5) * 0.95; float a = h1(floor(g), seed + r), R = 0.16 + 0.24 * a, d = length(f); c = mix(c, vec3(0.5, 0.36, 0.14), band(d, R, R + 0.05, w) * step(q.y, 2.8)); c = mix(c, vec3(0.03, 0.05, 0.07), disc(f, R, w) * step(q.y, 2.8)); own += vec3(0.5, 0.75, 1.0) * disc(f, R, w) * step(q.y, 2.8) * (0.05 + 0.8 * smoothstep(0.1, 0.0, abs(f.x + f.y - 0.12 * sin(rd.x * 6.0)))); }
  } else if (k == 12) {
    // A wash house: drums going round.
    L = vec3(0.6, 0.66, 0.68); dim_ = 0.3; if (low) c = mix(vec3(0.5), vec3(0.16, 0.3, 0.36), mod(floor(hp.x / 0.4) + floor(hp.z / 0.4), 2.0)); if (wall) { vec2 g = q / vec2(0.86, 0.95), gi = floor(g), f = (fract(g) - 0.5) * vec2(0.86, 0.95); float a = h1(gi, seed + r), on = step(gi.y, 1.5), d = length(f), an = atan(f.y, f.x) + T * (a > 0.4 ? 2.6 + 3.0 * a : 0.0); c = mix(vec3(0.55, 0.6, 0.6), vec3(0.62, 0.63, 0.62), cbox(f, vec2(0.4, 0.44), vec2(w))); c = mix(c, vec3(0.3), band(d, 0.27, 0.32, w) * on); c = mix(c, mix(vec3(0.05, 0.08, 0.1), mix(paint(a * 5.0), paint(a * 5.0 + 0.4), step(0.0, sin(an * 2.0))), step(d, 0.24 + 0.05 * sin(an * 3.0)) * step(0.05, d)), disc(f, 0.27, w) * on); own += vec3(0.3, 1.0, 0.5) * 2.0 * disc(f - vec2(0.3, 0.37), 0.02, w) * on * step(0.4, a); }
  } else {
    // A kitchen with its front off: pans, flames, a rail of orders.
    L = vec3(1.0, 0.74, 0.44); if (wall) { c = mix(vec3(0.5, 0.48, 0.42), paint(r2), 0.3) * (0.8 + 0.2 * step(0.06, fract(q.x / 0.15)) * step(0.06, fract(q.y / 0.15))); vec2 f = vec2((fract(q.x / 0.5) - 0.5) * 0.5, q.y - 2.0); float a = h1(vec2(floor(q.x / 0.5), 4.0), seed); c = mix(c, vec3(0.45, 0.2, 0.08), disc(f + vec2(0.0, 0.2), 0.1 + 0.09 * a, w)); c = mix(c, vec3(0.03), band(abs(f.x), -1.0, 0.015, w) * band(f.y, -0.15, 0.1, w)); }
    if (2.9 < t * rd.z) { vec2 p = (rp + rd * 2.9 / rd.z).xy; float x = (fract(p.x / 0.9) - 0.5) * 0.9, a = h1(vec2(floor(p.x / 0.9), 6.0), seed); c = mix(c, vec3(0.1), band(p.y, -1.0, 0.95, w)); own *= 1.0 - band(p.y, -1.0, 0.95, w); c = mix(c, vec3(0.05), cbox(vec2(x, p.y - 1.08), vec2(0.19, 0.08), vec2(w))); own += mix(vec3(0.2, 0.5, 1.0), vec3(1.0, 0.5, 0.12), a) * 3.0 * cbox(vec2(x, p.y - 0.975), vec2(0.15, 0.02), vec2(w)) * (0.7 + 0.3 * sin(T * 19.0 + x * 60.0)); }
  }
  vec3 to = hp - src; float near_ = 1.0 / (1.0 + 0.32 * dot(to, to)); vec3 e = min(hp, sz - hp); if (t == tt.x) e.x = 9.0; if (t == tt.y) e.y = 9.0; if (back) e.z = 9.0;
  c *= L * (dim_ + 1.5 * near_) * (0.5 + 0.5 * smoothstep(0.0, 0.5, min(e.x, min(e.y, e.z)))); c += own;
  // Whoever works there, moving about a little, at a bench.
  float z = 2.5; if (z < t * rd.z && k != 3) {
    vec2 p = (rp + rd * z / rd.z).xy; float x0 = sz.x * (0.28 + 0.44 * r2) + 0.3 * sin(T * 0.31) * step(0.4, r), s = 0.5 * L.g; vec3 coat = paint(r * 4.0 + 0.2) * (0.25 + 0.4 * dim_ + s * 0.5) * L; if (k == 4 || k == 8) coat *= 0.25;
    c = mix(c, coat, person(p - vec2(x0, 0.0), w)); c = mix(c, vec3(0.4, 0.27, 0.19) * L * (k == 4 || k == 8 ? 0.3 : 0.7), disc((p - vec2(x0, 1.62)) * vec2(1.25, 1.0), 0.1, w));
    float side = sz.x * (r2 > 0.5 ? 0.0 : 1.0), bx = abs(p.x - side), bench = step(k == 8 ? 9.0 : 0.0, 1.0) * max(band(bx, -1.0, sz.x * 0.42, w) * band(p.y, 0.8, 0.88, w), band(abs(bx - sz.x * 0.38), -1.0, 0.04, w) * band(p.y, 0.0, 0.8, w)); c = mix(c, vec3(0.2, 0.12, 0.07) * L * 0.7, bench);
  }
  // A bare lamp on its wire over the work.
  z = 2.1; if (z < t * rd.z && k != 3 && k != 4 && k != 8 && k != 5) { vec2 p = (rp + rd * z / rd.z).xy - vec2(sz.x * (0.35 + 0.3 * r), 2.45); float d2_ = dot(p, p); c = mix(c, vec3(0.03), band(abs(p.x), -1.0, 0.008, w) * step(0.0, p.y)); c = mix(c, vec3(0.05), cbox(p - vec2(0.0, 0.09), vec2(0.16 - 0.9 * max(p.y - 0.06, 0.0), 0.05), vec2(w))); c += L * (4.0 * disc(p, 0.06, w) + 0.14 * exp(-d2_ * 9.0)); }
  return c;
}

/** Through an arch into a yard: vault, a lamp, and the back of somebody's house with a tree before it. */
vec3 throughArch(vec3 rp, vec3 rd, float wide, float tall, vec2 id, float seed, float fp, float night, vec3 day) {
  const float IN = 5.5, FAR = 17.0; vec3 tt = leaves(rp, rd, vec3(wide, tall, IN)); float t = min(tt.x, min(tt.y, tt.z)), w = fp * 1.5 + 0.004, r = h1(id + 15.0, seed), r2 = h1(id + 16.0, seed); vec3 lampC = mix(vec3(1.0, 0.64, 0.32), hood(), 0.4), c;
  if (t < tt.z) {
    vec3 hp = rp + rd * t; vec2 q = t == tt.y ? hp.xz : hp.zy; c = vec3(0.34, 0.28, 0.22) * (0.65 + 0.6 * texture2D(uDetail, q / 1.8 + r).r) * (0.8 + 0.2 * step(0.08, fract(q.y / 0.32)) * step(0.05, fract(q.x / 0.6 + 0.5 * mod(floor(q.y / 0.32), 2.0))));
    vec3 to = hp - vec3(wide * 0.5, tall - 0.5, 2.6); c *= lampC * mix(0.12, 0.75, night) / (1.0 + 0.4 * dot(to, to)) + day * mix(0.02, 0.09, smoothstep(0.0, IN, hp.z)) + 0.03;
  } else {
    float s = FAR / rd.z; vec3 hp = rp + rd * s; bool low = hp.y < 0.0; if (low) { s = -rp.y / rd.y; hp = rp + rd * s; }
    vec3 to = hp - vec3(wide * (r2 * 3.0 - 1.0), 2.8, FAR - 2.0); float lit = 1.0 / (1.0 + 0.1 * dot(to, to)); vec3 L = lampC * lit * mix(0.0, 0.85, night) + day * 0.16 + 0.035;
    if (low) { vec2 g = hp.xz / 0.32; c = vec3(0.24, 0.22, 0.19) * (0.7 + 0.5 * h1(floor(g), seed)) * (1.0 - 0.4 * step(0.42, max(abs(fract(g.x) - 0.5), abs(fract(g.y) - 0.5))) * (1.0 - smoothstep(0.03, 0.1, fp))) * L; }
    else { vec2 g = (hp.xy + vec2(40.0, -0.3)) / vec2(2.4, 3.1), gi = floor(g), f = (fract(g) - 0.5) * vec2(2.4, 3.1); float a = h1(gi, seed + r), on = cbox(f, vec2(0.5, 0.85), vec2(w)); c = mix(vec3(0.42, 0.34, 0.26), paint(r2 * 3.0), 0.35) * (0.8 + 0.4 * texture2D(uDetail, hp.xy / 3.0).r) * L * (1.0 - 0.25 * band(max(abs(f.x) - 0.5, abs(f.y) - 0.85), 0.0, 0.12, w)); c = mix(c, step(1.0 - awake(true) * 1.2, a) * mix(vec3(1.0, 0.68, 0.36), vec3(1.0, 0.86, 0.66), r) * mix(0.1, 0.8, night) + vec3(0.03) + day * 0.02, on); }
    // The tree, and washing if nobody is grand.
    float z = 12.0; if (z < s * rd.z) { vec2 p = (rp + rd * z / rd.z).xy - vec2(wide * (0.1 + 0.8 * r), 0.0); vec4 e = texture2D(uDetail, p / 1.4 + r); float leaf = disc(p - vec2(0.0, 3.3) + (e.gb - 0.5) * 1.3, 1.5, 0.05 + w); c = mix(c, vec3(0.1, 0.06, 0.035) * L, band(abs(p.x), -1.0, 0.09, w) * band(p.y, 0.0, 2.6, w)); c = mix(c, mix(vec3(0.05, 0.1, 0.025), vec3(0.2, 0.28, 0.07), e.r) * (L * 1.6), leaf); }
  }
  // The lamp in the vault, where you see it.
  float z = 2.6; if (z < t * rd.z) { vec2 p = (rp + rd * z / rd.z).xy - vec2(wide * 0.5, tall - 0.62); c = mix(c, vec3(0.03), band(abs(p.x), -1.0, 0.012, w) * step(0.0, p.y)); c += lampC * (disc(p * vec2(1.3, 1.0), 0.13, w) * 3.5 + 0.12 * exp(-dot(p, p) * 5.0)) * mix(0.4, 1.0, night); }
  return c;
}

/** Whether a unit is let to somebody who works in the open, and at what: -1 for an ordinary shop. */
int letTo(vec2 id, float seed) {
  float a = h1(id + 21.0, seed), b = h1(id + 22.0, seed), much = gWard > 6.5 ? 0.0 : gWard > 3.5 && gWard < 4.5 ? 0.66 : gWard > 1.5 && gWard < 3.5 ? 0.46 : gWard < 0.5 ? 0.3 : 0.36;
  if (a > much) return -1;
  return b < 0.66 ? gTown : b < 0.8 ? 12 : 13;
}
`;

/** What people do with a flat roof when it is theirs. Panels, beds, a deck with lamps on a string, a pool: more of one or the other by town, and lit by night, so that a city seen from above is lived in. */
export const ROOF_GLSL = /* glsl */ `
void roofLife(vec2 p, vec2 half_, float seed, float fp, float night, inout vec3 c, inout vec3 emit, inout float rough) {
  vec2 g = p / 7.4, id = floor(g), f = (fract(g) - 0.5) * 7.4; float a = h1(id + 50.0, seed), b = h1(id + 51.0, seed), e = h1(id + 52.0, seed), w = fp + 0.01; vec2 far = half_ - abs((id + 0.5) * 7.4);
  if (min(far.x, far.y) < 3.2 || a < (gWard > 3.5 && gWard < 4.5 ? 0.66 : 0.42)) return;
  float green = gTown == 2 ? 0.75 : gTown == 6 || gTown == 7 ? 0.12 : gTown == 4 || gTown == 5 ? 0.18 : 0.34, play = gTown == 6 ? 0.75 : gTown == 3 ? 0.6 : gTown == 1 || gTown == 9 ? 0.45 : 0.28;
  vec2 hs = vec2(2.0 + 1.0 * b, 1.7 + 1.0 * e), q = e > 0.5 ? f : f.yx; float in_ = cbox(q, hs, vec2(w)); vec4 t = texture2D(uDetail, p / 1.3);
  if (b < green) {
    // Beds in rows, or under glass where that is what the town is for; those burn all night.
    float r = fract(q.y / 1.3), bed = band(r * 1.3, 0.2, 1.1, w); vec3 crop = mix(vec3(0.04, 0.09, 0.02), mix(vec3(0.2, 0.26, 0.05), paint(e * 7.0), step(0.75, t.g) * 0.7), t.r); c = mix(c, mix(vec3(0.17, 0.13, 0.1), crop, mix(0.7, bed, 1.0 - smoothstep(0.3, 1.2, fp))), in_);
    if (gTown == 2 && a > 0.55) { float bar = 1.0 - band(fract(q.x / 1.1) * 1.1, 0.05, 1.05, w); emit += in_ * mix(vec3(1.0, 0.55, 0.8), vec3(1.0, 0.86, 0.4), step(0.5, e)) * (0.03 + 0.4 * night) * (0.6 + 0.6 * t.r) * (1.0 - 0.7 * bar); rough = mix(rough, 0.2, in_); }
  } else if (b < green + (1.0 - green) * play) {
    // Boards to sit out on, with lamps round the edge; or somewhere to swim.
    if (e > (gTown == 3 || gTown == 6 ? 0.4 : 0.86)) { float edge = cbox(q, hs - 0.35, vec2(w)); vec2 r = texture2D(uDetail, p / 2.3 + uClock * 0.02).gb; c = mix(c, mix(vec3(0.5, 0.48, 0.44), vec3(0.03, 0.22, 0.26), edge), in_); emit += edge * mix(vec3(0.15, 0.75, 0.85), TRADE[gTown], 0.25) * night * (0.25 + 0.6 * smoothstep(0.5, 0.68, r.x * 0.5 + r.y * 0.5)); rough = mix(rough, 0.08, edge); }
    else {
      c = mix(c, vec3(0.24, 0.15, 0.085) * (0.7 + 0.5 * h1(vec2(floor(q.y / 0.16), id.x), seed)) * (1.0 - 0.5 * (1.0 - band(fract(q.y / 0.16) * 0.16, 0.012, 0.15, w)) * (1.0 - smoothstep(0.05, 0.2, fp))), in_);
      vec2 m = abs(q) - hs + 0.2; float s = m.x > m.y ? q.y : q.x, l = length(vec2(max(m.x, m.y), (fract(s / 0.9) - 0.5) * 0.9)), R = max(0.07, fp * 0.8); emit += hood() * night * in_ * (smoothstep(R, R * 0.4, l) * 4.0 * (0.0049 / (R * R)) + c * (1.6 * exp(-l * l * 2.0) + 0.35));
    }
  } else if (e < 0.6) { vec2 r = vec2(fract(q.x / 1.1) * 1.1, fract(q.y / 1.9) * 1.9); float cell_ = band(r.x, 0.03, 1.07, w) * band(r.y, 0.25, 1.65, w); c = mix(c, mix(vec3(0.5), vec3(0.012, 0.02, 0.05), 0.95), in_ * mix(cell_, 0.7, smoothstep(0.4, 1.5, fp))); rough = mix(rough, 0.12, in_ * cell_); }
}
`;
