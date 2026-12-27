/**
 * How the city material wears damage. Only prisms that carry `aCut` are touched: everything else reads the
 * default, whose last part is one, and takes a single branch.
 *
 * aCut: lowest and highest metre that still stands, how burnt it is, and its state: 1 whole, below a half
 * ruined (twice that is how hot), below zero a building site. aHole, aScar: where it was struck, in its own
 * axes, and how wide.
 */
export const RUIN_VERT = /* glsl */ `
  bool ruin = aCut.w < 0.5; float torn = 0.0;
  if (ruin) {
    if (aCut.x > aPos.w + 0.01) y0 = max(y0, aCut.x - 2.2);
    // The floor behind a broken wall lies a few metres below the highest tooth of it.
    if (aCut.y < aS.x - 0.01) { torn = aCut.w < -0.5 ? 1.0 : min(4.2, (min(y1, aCut.y) - y0) * 0.6); y1 = min(y1, aCut.y) - torn; lip = lev < 4.5 ? torn : 0.0; }
  }
`;

export const RUIN_FRAG = /* glsl */ `
flat varying vec4 vCut, vHole, vScar;
/** Metres outside the nearest hole, and how much of its soot reaches here. */
float gGap, gSoot, gWin;
vec2 tanAt() { vec2 a = dFdx(vG.xy), b = dFdy(vG.xy); float p = dFdx(vF.x), q = dFdy(vF.x); vec2 t = abs(p) > abs(q) ? a * sign(p) : b * sign(q); return t / max(length(t), 1e-6); }
/** Fire seen through smoke: rolls upward. */
vec3 blaze(vec2 p, float k) {
  float a = texture2D(uDetail, p / 5.0 + vec2(0.0, -uClock * 0.31)).r, b = texture2D(uDetail, p / 1.7 + vec2(uClock * 0.05, -uClock * 0.83)).r, h = a * 0.6 + b * 0.55 - 0.42 + k * 0.3;
  return vec3(1.0, 0.13, 0.012) * smoothstep(0.02, 0.3, h) * 1.6 + vec3(1.0, 0.42, 0.07) * smoothstep(0.2, 0.42, h) * 3.6 + vec3(1.0, 0.8, 0.45) * smoothstep(0.38, 0.6, h) * 5.0;
}
void gape(vec4 H, vec3 p, vec4 d0, vec4 d2) {
  if (H.w <= 0.0) return;
  vec3 q = p - H.xyz; vec2 s = floor(vec2(vF.x, p.y) / 0.42);
  // Walls let go a block at a time, so the edge goes in steps.
  float d = length(q * vec3(1.0, 1.08, 1.0)), e = texture2D(uDetail, (vec2(vF.x, p.y) + H.xz) / 13.0).r * 0.75 + texture2D(uDetail, s * 0.42 / 4.1).r * 0.5 - 0.6;
  gGap = min(gGap, d + e * min(H.w, 7.0) * 1.15 - H.w);
  float rise = max(q.y, 0.0); q.y -= rise * 0.55; float f = length(q) + (d0.r - 0.5) * H.w * 0.9; gSoot = max(gSoot, smoothstep(H.w * 2.3, H.w * 0.85, f) * (0.6 + 0.6 * d2.r) * smoothstep(9.0, 2.0, rise / max(H.w, 1.0)));
}
/** What shows through a hole in a wall: torn floors, partitions, whatever is still alight. Drawn by following the eye in. */
void inside(vec4 H, vec3 p, vec3 V, vec3 T, vec3 up, vec3 N, float heat, float night) {
  vec2 tn = tanAt(), on = vec2(tn.y, -tn.x); if (dot(on, p.xz) < 0.0) on = -on;
  vec3 rd = vec3(dot(V, T), dot(V, up), max(-dot(V, N), 0.03)), o = vec3(dot(p.xz - H.xz, tn), p.y - H.y, dot(p.xz - H.xz, on)); float u = vF.x, base = max(vG.z, 0.0), fh = 3.65, seed = vI.x;
  float far = min(min(vI.z, vI.w) * 1.4, 11.0), t = 0.12, got = 0.0; vec3 q = vec3(0.0), n = -vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < 22; i++) {
    t += 0.09 + t * 0.085; q = vec3(u, p.y, 0.0) + rd * t; if (q.z > far) break;
    vec3 w = o + vec3(rd.x, rd.y, -rd.z) * t; float r = length(w), k = texture2D(uDetail, vec2(q.x / 3.7, floor((q.y - base) / fh) * 0.37 + q.z / 6.0)).r;
    if (r < H.w * (0.42 + 0.75 * k)) continue;
    float f = mod(q.y - base, fh), g = mod(q.x + seed * 37.0, 5.2);
    if (f < 0.36) { got = 1.0; n = rd.y < 0.0 && f > 0.2 ? vec3(0.0, 1.0, 0.0) : rd.y > 0.0 && f < 0.14 ? vec3(0.0, -1.0, 0.0) : vec3(0.0, 0.0, 1.0); break; }
    if (g < 0.18) { got = 2.0; n = vec3(-sign(rd.x), 0.0, 0.0); break; }
  }
  if (got == 0.0) q.z = far;
  vec4 e = texture2D(uDetail, (got == 1.0 ? q.xz : q.zy) / 2.9 + seed), e1 = texture2D(uDetail, q.xy / 0.9 + q.z);
  float deep = exp(-q.z * 0.2), soot = smoothstep(0.35, 0.65, e.r + 0.15 * e1.r);
  vec3 c = got == 2.0 ? mix(vec3(0.36, 0.33, 0.27), paint(h1(vec2(floor(q.x / 5.2), floor((q.y - base) / fh)), seed)) * 0.5, 0.45) : vec3(0.3, 0.285, 0.265) * (n.z > 0.5 ? 1.25 : 0.8);
  c *= (0.45 + 0.8 * e1.r) * mix(1.0, 0.16, soot * 0.9);
  // Bent rods out of the edge of every floor.
  if (got == 1.0 && n.z > 0.5) c = mix(c, vec3(0.05, 0.03, 0.02), step(0.8, fract(q.x * 3.0)) * step(abs(mod(q.y - base, fh) - 0.18), 0.05));
  gAlb = c * deep * (0.3 + 0.7 * max(n.y, 0.35)); gN = normalize(T * n.x + up * n.y + N * n.z); gRo = 0.95; gMe = 0.0; gRef = 0.1; gSun = deep * 0.7; gSoft = 0.5; gShade = 1.0;
  float glow = heat * (0.35 + 0.65 * texture2D(uDetail, q.xy / 17.0 + seed).r) * (0.8 + 0.2 * sin(uClock * 9.0 + q.x) * sin(uClock * 5.3 + q.y));
  float low = smoothstep(2.6, 0.3, mod(q.y - base, fh));
  gEmit = c * vec3(1.0, 0.34, 0.08) * glow * 3.4 * (0.5 + low) + blaze(vec2(q.x + q.z * 0.7, q.y), heat - 0.45) * heat * low * smoothstep(0.42, 0.6, texture2D(uDetail, vec2(q.x / 9.0 + q.z / 7.0, floor((q.y - base) / fh) * 0.31 + seed)).r) * 1.3;
}
/** True if the damage is all there is to see here. */
bool ruined(vec3 vp, vec3 N) {
  float y = vF.y, w = vF.w, seed = vI.x, heat = clamp(vCut.w * 2.1, 0.0, 1.0), burn = vCut.z; bool site = vCut.w < -0.5; vec2 g = vG.xy;
  gGap = 1e3; gSoot = 0.0;
  vec3 up = normalize(vp - uPC); float night = 1.0 - smoothstep(-0.05, 0.12, dot(up, uSunV));
  float s = dot(floor(g / 0.46) * 0.46, vec2(1.0, 1.37)), n = clamp(texture2D(uDetail, vec2(s / 23.0, seed * 7.0)).r * 1.5 - 0.35 + 0.35 * (texture2D(uDetail, vec2(s / 3.0, seed * 3.0)).r - 0.5), 0.0, 1.0);
  float y0 = max(vG.z, vCut.x > vG.z + 0.01 ? vCut.x - 2.2 : vG.z), top = min(vG.w, vCut.y), J = site ? 1.0 : min(4.2, (top - y0) * 0.6), floorY = top - J; bool open = vCut.y < vG.w - 0.01;
  if (open && !site) { if (w > 0.5 && w < 1.5 ? y > floorY + 0.12 : y > top - J * n) discard; }
  if (vCut.x > vG.z + 0.01 && w < 0.5 && y < vCut.x - 2.2 * n) discard;
  vec4 d0 = texture2D(uDetail, vec2(vF.x, y) / 9.0 + seed), d2 = texture2D(uDetail, vec2(vF.x, y) / 2.3);
  vec3 p = vec3(g.x, y, g.y);
  bool raw = (w > 1.5) || (w > 0.5 && open);
  if (!raw) { gape(vHole, p, d0, d2); gape(vScar, p, d0, d2); }
  if (!raw && gGap > 0.0) return false;
  gN = N; gEmit = vec3(0.0); gRo = 0.94; gMe = 0.0; gSun = 1.0; gRef = 0.4; gSoft = 1.0; gShade = 1.0;
  if (!raw) { vec4 H = vScar.w > 0.0 && length(p - vScar.xyz) - vScar.w < length(p - vHole.xyz) - vHole.w ? vScar : vHole; if (min(H.w, 9.0) < 1.6) { gAlb = vec3(0.09, 0.082, 0.075) * (0.4 + d2.r); gSun = 0.5; return true; } inside(H, p, normalize(vp), normalize(vTan), up, N, heat, night); return true; }
  if (site) { vec4 a = texture2D(uDetail, g / 3.0), b = texture2D(uDetail, vec2(vF.x, y) / 3.0); gAlb = vec3(0.34, 0.33, 0.31) * (0.6 + 0.6 * (w > 1.5 ? b.r : a.r)); return true; }
  if (w > 1.5 && w < 2.5) {
    // Rooms with their doors open to the weather: paper, plaster, and the line where the floor was.
    float bay = floor((vF.x + seed * 31.0) / 4.3), f = mod(y - max(vG.z, 0.0), 3.65), old = step(0.5, h1(vec2(bay, 3.0), seed));
    vec3 c = mix(vec3(0.42, 0.38, 0.31), paint(h1(vec2(bay, floor((y - vG.z) / 3.65)), seed)) * 0.6, 0.5 * old); c = mix(vec3(0.3, 0.15, 0.1), c, smoothstep(0.35, 0.5, d0.r + 0.2 * d2.r)); c *= mix(1.0, 0.35, step(f, 0.3));
    float soot = burn * smoothstep(0.2, 0.62, d0.r * 0.6 + d2.r * 0.3 + 0.25); gAlb = mix(c * (0.5 + 0.7 * d2.r), vec3(0.014), soot * 0.93);
    gEmit = gAlb * vec3(1.0, 0.35, 0.09) * heat * 5.0 * smoothstep(top, floorY - 0.5, y); return true;
  }
  // Broken floor, seen from above or below.
  vec4 a = texture2D(uDetail, g / 7.0 + seed), b = texture2D(uDetail, g / 1.6), c = texture2D(uDetail, floor(g / 0.7) * 0.7 / 5.0);
  float lump = a.r * 0.6 + b.r * 0.4; gAlb = mix(vec3(0.24, 0.225, 0.205), vec3(0.23, 0.115, 0.075), smoothstep(0.5, 0.62, c.r)) * (0.25 + 1.1 * lump); gAlb = mix(gAlb, vec3(0.013), burn * smoothstep(0.42, 0.6, a.r + 0.15) * 0.92);
  vec3 T = normalize(vTan), Z = cross(up, T); gN = normalize(N + (T * (a.g + b.g - 1.0) + Z * (a.b + b.b - 1.0)) * 1.3);
  gEmit = blaze(g * 1.4, -0.4) * heat * smoothstep(0.52, 0.66, texture2D(uDetail, g / 11.0 + seed * 5.0).r) * 0.8 + vec3(1.0, 0.2, 0.03) * heat * smoothstep(0.57, 0.7, b.r) * (0.5 + 0.5 * sin(uClock * 2.0 + a.r * 30.0)) * 0.8;
  if (w > 2.5) gAlb *= 0.45;
  return true;
}
/** Soot, dead windows, bare edges, and fire in some of the rooms, over the wall as it was. */
void charred() {
  if (vCut.w < -0.5) { gEmit *= 0.0; return; }
  float y = vF.y, seed = vI.x, heat = clamp(vCut.w * 2.1, 0.0, 1.0), burn = vCut.z; vec4 a = texture2D(uDetail, vec2(vF.x / 11.0, y / 23.0) + seed), b = texture2D(uDetail, vec2(vF.x, y) / 2.7);
  float down = vCut.y < vG.w - 0.01 ? smoothstep(20.0, 0.0, vCut.y - y) : 0.0, soot = clamp(max(gSoot, burn * (0.3 + 0.7 * down) * smoothstep(0.3, 0.62, a.r + 0.2 * down + 0.1 * b.r)), 0.0, 1.0);
  float edge = smoothstep(0.75, 0.0, gGap + (b.r - 0.5) * 0.8); vec3 raw = vT.r > 2.3 * vT.g ? vec3(0.27, 0.12, 0.075) : vec3(0.33, 0.31, 0.28);
  gAlb = mix(gAlb, raw * (0.5 + 0.9 * b.r), edge); gRo = mix(gRo, 0.92, max(edge, soot)); gMe *= 1.0 - max(edge, soot); gN = normalize(gN + (normalize(vTan) * (b.g - 0.5)) * edge * 1.5);
  gAlb = mix(gAlb, vec3(0.013, 0.012, 0.011), soot * 0.9); gRef *= 1.0 - 0.8 * soot;
  float dead = clamp(burn * 1.6 + soot * 1.5, 0.0, 1.0); gEmit *= 1.0 - dead;
  vec2 id = floor(vec2(vF.x / 3.1, y / 3.65)); float k = smoothstep(0.62, 0.9, h1(id + 171.0, seed) * 0.6 + 0.65 * max(down, smoothstep(14.0, 2.0, gGap))) * heat;
  gEmit += gWin * blaze(vec2(vF.x, y) * 1.3, k * 0.8 - 0.35) * k * 0.8;
}
`;
