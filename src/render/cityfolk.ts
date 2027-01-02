/**
 * What the peoples build with, drawn into the walls by the city's own pixel shader (citykit.ts): skins from 20 up.
 * Each is a wall or a roof that nobody else in town has, lit windows and all, for the price of a plain box.
 */
export const FOLK_GLSL = /* glsl */ `
/** Distance to the nearest edge of a hexagon grid of unit width, and which hexagon. */
vec4 hexes(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 0.866)) / s.xyxy) + 0.5; vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  vec4 r = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5); vec2 a = abs(r.xy); return vec4(0.5 - max(dot(a, vec2(0.5, 0.8660254)), a.x), r.zw, atan(r.y, r.x));
}
/** Where one is in its hexagon, from the middle of it. */
vec2 hexMid(vec2 p) { const vec2 s = vec2(1.0, 1.7320508); vec2 a = p - (floor(p / s) + 0.5) * s, b = p - (floor((p - vec2(0.5, 0.866)) / s) + 1.0) * s; return dot(a, a) < dot(b, b) ? a : b; }
/** Glazed tile: hexagons with an eye in each, slit like their own, in the wall's own colour, its neighbour and white, gold in the joints. Returns colour, gloss in w. */
vec4 glaze(vec2 p, vec3 c, float seed, float fp) {
  vec4 h = hexes(p); float w = fp + 0.004, near = 1.0 - smoothstep(0.08, 0.5, fp), k = h1(h.yz * 2.0 + 60.0, seed), d = 0.5 - h.x; vec2 eye = hexMid(p) * vec2(1.0, 0.86);
  vec3 two = c.b > c.r ? vec3(0.02, 0.24, 0.26) : vec3(0.5, 0.18, 0.03), pale = vec3(0.74, 0.7, 0.58), gold = vec3(0.62, 0.38, 0.09);
  float a = smoothstep(w, -w, length(eye) - 0.245), b = smoothstep(w, -w, length(vec2(abs(eye.x) + 0.17, eye.y)) - 0.265), e = smoothstep(w, -w, h.x - 0.035), q = smoothstep(w, -w, abs(h.x - 0.09) - 0.016);
  vec3 t = mix(c * (0.75 + 0.5 * k), two, step(0.72, k)); t = mix(t, pale, a); t = mix(t, c * 0.45, b); t = mix(t, pale * 0.9, q); t = mix(t, gold, e);
  return vec4(mix(mix(c, pale, 0.22), t, near), mix(0.35, 0.16, near));
}
/** Inside of an oval, soft by a pixel. */
float oval(vec2 p, vec2 h, vec2 w) { return clamp((1.0 - length(p / h)) * min(h.x, h.y) / max(w.x, w.y) + 0.5, 0.0, 1.0); }
void folkSkin(int sk, bool top, float u, float y, float H, float seed, vec2 fw, float fp, float near, float night, float ao, float sides, vec3 V, vec3 N, vec3 T, vec3 up, vec4 d0, vec4 d1, vec4 d2) {
  float slope = 1.0 / max(sqrt(max(1.0 - dot(N, up) * dot(N, up), 0.0)), 0.12), base = max(vG.z, 0.0), ys = y - base, HS = H - base, half_ = vF.z > 900.0 ? 1e3 : vF.z, corner = half_ - abs(u);
  vec3 c = vT.rgb, warm = mix(uCLight, vec3(1.0, 0.62, 0.28), 0.8), street = vec3(1.0, 0.6, 0.3) * night;
  vec2 p = top ? vG.xy : vec2(u, ys * slope);
  if (sk == 20) {
    // Scale tiles in courses, each lapping the one below, no two fired quite alike.
    vec2 s = vec2(0.42, 0.36); vec2 g = p / s; float row = floor(g.y); g.x += 0.5 * mod(row, 2.0); vec2 f = fract(g); float x = f.x - 0.5, lap = f.y - (0.42 - sqrt(max(0.0, 0.25 - x * x)) * 0.84), up_ = step(0.0, lap);
    vec2 id = vec2(floor(g.x), row); float a = h1(id + (1.0 - up_) * 31.0, seed), px = max(fw.x / s.x, fw.y * slope / s.y), show = 1.0 - smoothstep(0.3, 1.0, px), edge = smoothstep(0.16, 0.0, abs(lap)) * show;
    gAlb = c * mix(0.92, 0.6 + 0.75 * a, show) * (0.8 + 0.4 * d0.r) * (1.0 - 0.6 * edge * (1.0 - up_)) * mix(1.0, 0.75, smoothstep(0.55, 0.75, d1.r)) * ao; gAlb = mix(gAlb, vec3(0.05, 0.07, 0.03), 0.4 * smoothstep(0.62, 0.8, d0.r) * near);
    gN = normalize(N + (T * x * 1.1 - up * (0.4 - lap) * 0.8) * show * 0.6); gRo = 0.34 + 0.25 * a; gEmit = gAlb * street * 0.05; return;
  }
  if (sk == 21) {
    // Reed: laid in thick courses with ragged ends, silver on the weather side, roped down along the ridge.
    float jag = texture2D(uDetail, vec2(p.x / 0.9, 0.3)).r * 0.35, yy = p.y + jag, row = floor(yy / 1.15), f = fract(yy / 1.15); vec4 e = texture2D(uDetail, vec2(p.x * 1.9 + row * 0.37, p.y * 0.22)), e1 = texture2D(uDetail, vec2(p.x * 0.33, row * 0.21 + p.y * 0.03) + seed);
    float show = 1.0 - smoothstep(0.08, 0.5, fp), lip = smoothstep(0.0, 0.16, f); gAlb = c * (0.55 + 0.75 * mix(0.5, e.r, show)) * (0.7 + 0.6 * e1.r) * mix(1.0, 0.45 + 0.55 * lip, 0.4 + 0.6 * show); gAlb = mix(gAlb, vec3(0.3, 0.29, 0.26) * (0.6 + 0.6 * e.r), 0.45 * smoothstep(0.4, 0.75, e1.g));
    float cap = top ? 0.0 : smoothstep(0.85 + fp, 0.85 - fp, H - y); gAlb = mix(gAlb, c * 0.42, cap * 0.8); if (!top) gAlb *= 1.0 - 0.7 * cap * step(0.82, fract(u / 1.4)) * show;
    gN = normalize(N + (T * (e.g - 0.5) * 1.3 + up * (0.35 - 0.7 * lip) * show) * 0.7); gRo = 0.97; gAlb *= ao; gEmit = gAlb * street * 0.05; return;
  }
  if (sk == 27) {
    // Paving: hand-cut flags, worn hollow where people walk.
    vec2 q = p / 1.35, i = floor(q), f = q - i; float d = 9.0, dd = 9.0; vec2 id = i; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 o = vec2(float(a), float(b)), m = o + 0.5 + 0.34 * (vec2(h1(i + o + 90.0, seed), h1(i + o + 170.0, seed)) * 2.0 - 1.0) - f; float l = max(abs(m.x), abs(m.y)); if (l < d) { dd = d; d = l; id = i + o; } else dd = min(dd, l); }
    float px = fp / 1.35, show = 1.0 - smoothstep(0.12, 0.7, px), j = smoothstep(0.02, 0.055 + px, dd - d), a = h1(id + 90.0, seed); vec4 e = texture2D(uDetail, p / 2.3), e0 = texture2D(uDetail, p / 19.0);
    gAlb = c * mix(0.95, 0.72 + 0.5 * a, show) * (0.75 + 0.5 * e.r) * (0.72 + 0.55 * e0.r) * mix(1.0, 0.45 + 0.55 * j, show); gN = normalize(N + (T * (e.g - 0.5) + cross(up, T) * (e.b - 0.5)) * 0.3 * near); gRo = 0.62 + 0.3 * e0.g; gEmit = gAlb * mix(uCLight, vec3(1.0, 0.75, 0.5), 0.6) * night * 0.055; return;
  }
  if (sk == 22) { vec4 t = glaze(p / 1.15, c, seed, fp / 1.15); gAlb = t.rgb * (0.85 + 0.3 * d0.r) * ao; gRo = t.w + 0.2 * d2.r; gN = normalize(N + (T * (d0.g - 0.5) + up * (d0.b - 0.5)) * 0.14 * near); gEmit = gAlb * street * 0.09; return; }
  if (top) {
    // Flat roofs of all these: beaten earth or slab, swept, a dark line where the wall comes up.
    vec4 e = texture2D(uDetail, p / 6.0 + seed), e1 = texture2D(uDetail, p / 1.7); vec2 in0 = vec2(vI.z, vI.w) - abs(p); float rim = min(in0.x, in0.y);
    gAlb = mix(c, vec3(dot(c, vec3(0.34))), 0.35) * (0.55 + 0.45 * e.r) * (0.8 + 0.4 * e1.r) * mix(0.55, 1.0, smoothstep(0.0, 1.6, rim)); if (sk == 23) { vec4 t = glaze(p / 1.15, vec3(0.03, 0.14, 0.3), seed, fp / 1.15); gAlb = mix(gAlb, t.rgb, band(rim, 0.9, 1.9, fp + 0.02) * step(0.45, fract(seed * 5.0))); } gRo = 0.92; gN = normalize(N + (T * (e1.g - 0.5) + cross(up, T) * (e1.b - 0.5)) * 0.3 * near); gEmit = gAlb * street * 0.03; return;
  }
  float s1 = fract(seed * 7.31), s2 = fract(seed * 13.7), s3 = fract(seed * 29.3), side = sides == 4.0 ? floor(atan(vG.y / vI.w, vG.x / vI.z) / 1.5708 + 0.5) : 0.0, facing = max(-dot(V, N), 0.1); vec2 ray = vec2(dot(V, T), dot(V, up)) / facing, dp = vec2(u, ys);
  float run = half_ > 900.0 ? 0.0 : half_ * 2.0;
  if (sk == 25) {
    // Timber frame: posts, rails and a boarded foot.
    float bays = run > 0.0 ? max(1.0, floor(run / 1.9 + 0.5)) : 0.0, bw = run > 0.0 ? run / bays : 1.9, fh = HS / max(1.0, floor(HS / 3.1 + 0.5)); vec2 g = vec2((u + (run > 0.0 ? half_ : 0.0)) / bw, ys / fh), id = floor(g); vec2 q = (fract(g) - 0.5) * vec2(bw, fh);
    float post = max(1.0 - band(q.x, -bw * 0.5 + 0.11, bw * 0.5 - 0.11, fw.x), 1.0 - band(q.y, -fh * 0.5 + 0.13, fh * 0.5 - 0.16, fw.y)), foot = 1.0 - band(q.y, -fh * 0.5 + 0.95, 9.0, fw.y), rail = band(q.y, -fh * 0.5 + 0.9, -fh * 0.5 + 1.03, fw.y);
    // Reed woven on the slant between the posts, and in most bays three slits like gills, one over another, for light and air.
    float k = h1(id + vec2(side * 40.0 + 11.0, 0.0), seed), solid = step(0.8, k), hand = mod(id.x + id.y, 2.0) * 2.0 - 1.0, show = 1.0 - smoothstep(0.03, 0.16, fp), wood = 0.7 + 0.6 * texture2D(uDetail, vec2(u * 0.3, ys * 3.0) + seed).r; vec4 pl = texture2D(uDetail, vec2(q.x * 2.6 + id.x, ys * 0.18)); float gap = band(abs(fract(q.x / 0.19) - 0.5), 0.45, 1.0, fw.x / 0.19) * show;
    vec2 wv = vec2(q.x * hand + q.y, q.x * hand - q.y) / 0.17; float over = step(0.5, fract((floor(wv.x) + floor(wv.y)) * 0.5)), strand = over > 0.5 ? fract(wv.x) : fract(wv.y); vec4 e = texture2D(uDetail, wv * vec2(over > 0.5 ? 0.31 : 0.06, over > 0.5 ? 0.06 : 0.31)); vec3 reed = vec3(0.34, 0.27, 0.13) * (0.7 + 0.6 * e.r) * mix(0.8, mix(0.72, 1.0, over) * (0.45 + 1.1 * strand * (1.0 - strand) * 2.2), show);
    float gill = 0.0, rim = 0.0, ly = -9.0; vec2 gp = vec2(q.x, q.y - 0.22); for (float i = -1.0; i < 1.5; i++) { vec2 m = vec2(gp.x, gp.y - i * 0.42 - gp.x * hand * 0.34 + gp.x * gp.x * 0.35); float hh = 0.145 * (1.0 - pow(abs(m.x) / (bw * 0.36), 2.0)), g0 = clamp((hh - abs(m.y)) / fw.y + 0.5, 0.0, 1.0) * step(abs(m.x), bw * 0.36); gill = max(gill, g0); rim = max(rim, clamp((hh + 0.075 - abs(m.y)) / fw.y + 0.5, 0.0, 1.0) * step(abs(m.x), bw * 0.4)); }
    float panel = (1.0 - post) * (1.0 - foot) * (1.0 - rail); gill *= panel * (1.0 - solid); rim = max(rim * panel * (1.0 - solid) - gill, 0.0); vec3 tim = c * wood, board = mix(c, vec3(0.13, 0.085, 0.05), 0.5) * (0.55 + 0.8 * pl.r) * (1.0 - 0.6 * gap); float screen = panel, on = step(0.3, h1(id + vec2(side * 40.0, 7.0), seed));
    gAlb = mix(mix(board, reed, panel), tim, max(max(post, rail), rim)); gAlb = mix(gAlb, vec3(0.02), gill) * ao; vec3 lamp = mix(warm * vec3(1.0, 0.86, 0.7), vec3(0.2, 0.85, 0.72), step(0.84, h1(id + vec2(side * 40.0, 27.0), seed)));
    gEmit = lamp * gill * on * (0.7 + 0.9 * exp(-dot(gp, gp) * 1.4)) * mix(0.14, 1.5, night) + lamp * panel * (1.0 - gill) * on * (1.0 - solid) * (0.05 + 0.10 * (1.0 - over) * show) * night; gEmit += gAlb * street * 0.10;
    gN = normalize(N + (T * (pl.g - 0.5) + up * (d2.b - 0.5)) * 0.35 * near); gRo = mix(0.55, 0.9, screen); gAlb *= 1.0 - 0.35 * smoothstep(0.55, 0.0, H - y) ; return;
  }
  if (sk == 24) {
    // Cut from the rock: great blocks without mortar, a carved belt at each storey with fire behind it, and slots to see out of.
    float fh = HS / max(1.0, floor(HS / 4.6 + 0.5)), fl = floor(ys / fh), fy = ys - fl * fh; vec2 s = vec2(2.3, fh / 3.0), g = vec2(u, ys) / s; float row = floor(g.y); g.x += 0.37 * mod(row, 3.0) + 0.2 * h1(vec2(row, 3.0), seed); vec2 id = vec2(floor(g.x), row), f = (fract(g) - 0.5) * s; float a = h1(id, seed), show = 1.0 - smoothstep(0.1, 0.8, fp);
    vec2 e = s * 0.5 - abs(f); float joint = smoothstep(0.02 + fp, 0.055 + fp * 1.6, min(e.x, e.y)), bev = smoothstep(0.2, 0.05, min(e.x, e.y)); vec3 rock = c * (0.62 + 0.45 * d0.r + 0.3 * d2.r) * mix(0.95, 0.82 + 0.36 * a, show) * mix(1.0, 0.35 + 0.65 * joint, show); gN = normalize(N + (e.x < e.y ? T * sign(f.x) : up * sign(f.y)) * bev * 0.6 * show + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 0.55 * near + (T * (d0.g - 0.5) + up * (d0.b - 0.5)) * 0.4);
    // The belt: steps and chevrons by turns, cut a hand deep.
    float bh = 0.95, by = fy - (fh - bh - 0.25), inb = band(by, 0.0, bh, fw.y) * step(fl + 0.5, HS / fh); vec2 q = vec2(u / 0.95, by / bh); float cx = abs(fract(q.x) - 0.5) * 2.0, st = floor(cx * 4.0) / 4.0, w = fp * 1.2 + 0.03, zig = s1 < 0.5 ? abs(q.y - 0.18 - 0.62 * st) : abs(abs(q.y - 0.5) - 0.36 * (1.0 - cx)), cut = smoothstep(0.1 + w, 0.1 - w, zig) * inb, frame = max(band(by, -0.1, 0.0, fw.y), band(by, bh, bh + 0.1, fw.y));
    rock = mix(rock, c * 1.55 * (0.7 + 0.5 * d2.r), frame * 0.8 * show); rock *= 1.0 - 0.7 * cut * mix(0.5, 1.0, show);
    float pulse = 0.75 + 0.25 * sin(uClock * 0.7 + u * 0.35 + seed * 40.0); vec3 fire = vec3(1.0, 0.3, 0.055); gEmit = fire * cut * mix(0.10, 0.95, night) * pulse * mix(0.45, 1.0, show) * step(0.25, s2);
    // Slots: narrower at the head, deep, a fire somewhere inside.
    float bw = 3.4 + s3, bx = run > 0.0 ? run / max(1.0, floor(run / bw)) : bw; vec2 k = vec2((u + (run > 0.0 ? half_ : 0.0)) / bx, fl); vec2 o = vec2((fract(k.x) - 0.5) * bx, fy - fh * 0.38); float room = step(0.3, h1(vec2(floor(k.x) + side * 40.0, fl + 5.0), seed)) * step(0.5, corner - 0.6), hw = 0.42 - 0.12 * o.y, win = band(abs(o.x), -1.0, hw, fw.x) * band(abs(o.y), -1.0, 0.85, fw.y) * room * step(1.0, HS / 3.6), jam = (band(abs(o.x), -1.0, hw + 0.2, fw.x) * band(abs(o.y), -1.0, 1.05, fw.y) * room - win) * step(1.0, HS / 3.6);
    rock = mix(rock, c * 1.7 * (0.75 + 0.5 * d2.r), max(jam, 0.0) * 0.75); vec2 in_ = o + ray * 0.6; float deep = band(abs(in_.x), -1.0, 0.44, 0.1) * band(abs(in_.y), -1.0, 0.8, 0.12), home = 0.35 + 0.65 * h1(vec2(floor(k.x) + side * 40.0, fl + 25.0), seed);
    gAlb = mix(rock, c * 0.25, win) * ao; gEmit = mix(gEmit, fire * vec3(1.0, 1.35, 1.6) * (0.12 + deep * (0.5 + 0.5 * exp(-(in_.y + 0.8) * 1.4))) * home * mix(0.3, 1.25, night), win); gEmit += gAlb * street * 0.10; gRo = mix(0.55 + 0.35 * d2.r, 0.9, cut); return;
  }
  if (sk == 26) {
    // Clay laid up by hand in the colours of the cliff it is meant to be, and round holes in it at odd heights, some with a painted lip.
    float n = run > 0.0 ? max(1.0, floor(run / 2.3 + 0.5)) : max(4.0, floor(6.2832 * max(vI.z, vI.w) / 2.6 + 0.5)), bw = run > 0.0 ? run / n : 0.0, ux = run > 0.0 ? (u + half_) / bw : atan(vG.y, vG.x) / 6.2832 * n + n; if (run <= 0.0) bw = 6.2832 * 0.5 * (vI.z + vI.w) / n;
    float col = floor(ux), fh = 3.3, off = 1.25 * h1(vec2(col, 2.0 + side * 9.0), seed); vec2 q = vec2((fract(ux) - 0.5) * bw, 0.0); float ry = (ys - off) / fh, fl = floor(ry); q.y = (fract(ry) - 0.45) * fh; vec2 id = vec2(col + side * 40.0, fl); float a = h1(id, seed), b = h1(id + 17.0, seed), r = 0.42 + 0.22 * b, open = step(0.34, a) * step(0.0, fl) * step(q.y + (H - y), 1e3) * step(1.6, H - y) * step((vG.z < 0.5 ? 3.1 : 0.9) + r, ys) * step(r + 0.35, bw * 0.5);
    vec2 hs = vec2(r, r * 1.22); float win = oval(q, hs, fw) * open, ring = max(oval(q, hs + 0.17, fw) * open - win, 0.0); vec3 pick_ = b < 0.3 ? vec3(0.6, 0.34, 0.03) : b < 0.55 ? vec3(0.03, 0.11, 0.38) : b < 0.75 ? vec3(0.52, 0.04, 0.07) : vec3(0.04, 0.26, 0.17);
    float lump = d0.r * 0.6 + d1.r * 0.4; vec3 wall = c * (0.74 + 0.42 * lump) * (0.92 + 0.16 * d2.r); wall *= 1.0 - 0.3 * smoothstep(0.52, 0.7, texture2D(uDetail, vec2(u / 3.1, y / 31.0) + seed).r) * near; gN = normalize(N + (T * (d0.g - 0.5) + up * (d0.b - 0.5)) * 0.5 + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 0.22 * near);
    // Bands in the clay, running on from one storey into the next like beds in a rock face.
    float yw = y + 0.35 * sin(u * 0.31 + seed * 9.0) + 0.5 * (d1.g - 0.5), bed = yw / 2.35 + s1 * 5.0, bf = fract(bed), bi = h1(vec2(floor(bed), 4.0), seed), th = 0.05 + 0.16 * bi, far_ = smoothstep(0.1, 0.6, fp / 2.35), seamy = mix(clamp((th - bf) * 2.35 / fw.y + 0.5, 0.0, 1.0) * smoothstep(0.0, fw.y / 2.35 + 0.004, bf), th, far_); wall = mix(wall, bi < 0.34 ? c * vec3(0.62, 0.36, 0.24) : bi < 0.68 ? c * vec3(0.8, 0.6, 0.4) : c * vec3(1.25, 1.22, 1.15), seamy * 0.8); wall *= 1.0 - (vG.z < 0.5 ? 0.35 * smoothstep(1.6, 0.0, ys) : 0.0);
    wall = mix(wall, pick_ * (0.75 + 0.5 * d2.r), ring * (a > 0.62 ? 0.85 : 0.0)); wall *= 1.0 - 0.35 * ring * step(a, 0.62); float shade = band(q.y, -hs.y - 0.75, -hs.y - 0.16, 0.2) * band(abs(q.x), -1.0, hs.x + 0.1, 0.1) * open; wall *= 1.0 - 0.35 * shade * near;
    vec2 in_ = q + ray * 0.45; float deep = oval(in_, hs, fw + 0.08), lit = step(0.42, h1(id + 31.0, seed)); vec2 lp = q + ray * 1.4 - vec2(0.0, 0.2); gAlb = mix(wall, wall * 0.12, win) * mix(0.8, 1.0, ao); gEmit = win * mix(vec3(1.0, 0.72, 0.38), vec3(0.45, 0.75, 1.0), step(0.86, b)) * (0.05 + deep * (0.35 + 1.1 * exp(-dot(lp, lp) * 1.3))) * lit * mix(0.12, 1.15, night) + gAlb * street * 0.10; gRo = 0.9; return;
  }
  // 23. Plaster as smooth as an egg, tile to shoulder height and under the roof, and tall six-sided windows with tile about them and a screen inside.
  float fh = HS / max(1.0, floor(HS / 4.1 + 0.5)), fl = floor(ys / fh), fy = ys - fl * fh, bw = run > 0.0 ? run / max(1.0, floor(run / 3.1 + 0.5)) : 3.1, ux = (u + (run > 0.0 ? half_ : 0.0)) / bw; vec2 id = vec2(floor(ux) + side * 40.0, fl), q = vec2((fract(ux) - 0.5) * bw, fy - fh * 0.52);
  float a = h1(id, seed), open = step(0.25, a) * step(0.95, corner) * step(2.6, HS) * (vG.z < 0.5 ? step(0.5, fl) : 1.0); vec2 hs = vec2(0.52, 1.12); float dw = max(abs(q.x) - hs.x, abs(q.x) * 0.62 + abs(q.y) - hs.y - 0.1), win = clamp(-dw / fp + 0.5, 0.0, 1.0) * open, about = clamp((0.3 - dw) / fp + 0.5, 0.0, 1.0) * open - win;
  vec3 blue = s2 < 0.45 ? vec3(0.02, 0.13, 0.36) : s2 < 0.75 ? vec3(0.02, 0.25, 0.28) : vec3(0.45, 0.13, 0.03); vec4 t = glaze(dp / 0.62, blue, seed, fp / 0.62); float dado = (vG.z < 0.5 ? 1.0 - band(ys, 1.9 + 0.5 * s1, 1e3, fw.y) : 0.0), frieze = band(H - y, 0.25, 1.25, fw.y), tile = clamp(dado + frieze + max(about, 0.0), 0.0, 1.0);
  vec3 wall = c * (0.8 + 0.32 * d0.r) * (0.93 + 0.14 * d2.r); wall *= 1.0 - 0.22 * smoothstep(0.52, 0.7, d1.r) * near; float line = band(ys, 2.05 + 0.5 * s1, 2.17 + 0.5 * s1, fw.y) * step(vG.z, 0.5) + band(H - y, 1.35, 1.45, fw.y); wall = mix(wall, vec3(0.5, 0.3, 0.07), clamp(line, 0.0, 1.0)); wall = mix(wall, t.rgb, tile); gRo = mix(0.88, t.w + 0.12, tile); gN = normalize(N + (T * (d0.g - 0.5) + up * (d0.b - 0.5)) * 0.2);
  vec4 hx = hexes(q / 0.2); float screen = smoothstep(0.06 + fp, 0.1 + fp, hx.x) , show = 1.0 - smoothstep(0.03, 0.14, fp), pass = mix(0.55, screen, show), lit = step(0.4, h1(id + 31.0, seed)); vec2 in_ = q + ray * 0.35; float deep = clamp((hs.x - abs(in_.x)) / 0.15, 0.0, 1.0);
  gAlb = mix(wall, vec3(0.2, 0.11, 0.05) * (1.0 - 0.8 * pass), win) * ao; gEmit = win * pass * mix(vec3(1.0, 0.6, 0.22), vec3(0.3, 0.72, 1.0), step(0.9, a)) * (0.06 + 0.9 * deep * lit) * mix(0.10, 1.1, night) + gAlb * street * (0.09 + 0.08 * tile);
}`;
