import * as THREE from 'three';
import type { SkinId } from '../universe/citylayout';
import { CITY_GLSL } from './citypaint';
import { patchLit, type LitUniforms } from './lit';

/**
 * One upright prism, drawn many thousand times. The vertex shader bends it to any footprint, taper and
 * number of sides, with a parapet round the roof; the pixel shader dresses it as stone, glass or scrap.
 */
const SEG = 24;

/** x: angle, y: level (0 foot, 1 outer rim, 2 inner rim, 3 roof, 4 its middle; 5 and 6 are a plain roof), z: middle of its segment, w: wall, top or inside. */
function prism(seg: number, plain: boolean): THREE.BufferGeometry {
  const p: number[] = [], idx: number[] = [], w = (Math.PI * 2) / seg, off = -w / 2 - (seg === 8 ? 0.1308997 : 0);
  const v = (a: number, l: number, m: number, k: number) => p.push(a, l, m, k) / 4 - 1;
  for (let i = 0; i < seg; i++) {
    const a = off + i * w, b = a + w, m = a + w / 2, t = plain ? 5 : 1;
    const bands = [[v(a, 0, m, 0), v(b, 0, m, 0), v(b, t, m, 0), v(a, t, m, 0)]];
    if (!plain) bands.push([v(a, 1, m, 1), v(b, 1, m, 1), v(b, 2, m, 1), v(a, 2, m, 1)], [v(a, 2, m, 2), v(b, 2, m, 2), v(b, 3, m, 2), v(a, 3, m, 2)]);
    for (const c of bands) idx.push(c[0]!, c[1]!, c[2]!, c[0]!, c[2]!, c[3]!);
    idx.push(v(m, plain ? 6 : 4, m, 1), v(a, plain ? 5 : 3, m, 1), v(b, plain ? 5 : 3, m, 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('aV', new THREE.BufferAttribute(new Float32Array(p), 4));
  // Three wants these to exist; nothing reads them.
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((p.length / 4) * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((p.length / 4) * 3).fill(0.577), 3));
  g.setIndex(idx);
  return g;
}

const VERT_PARS = /* glsl */ `
attribute vec4 aV; attribute vec4 aPos; attribute vec4 aX; attribute vec4 aZ; attribute vec4 aS; attribute vec4 aT;
uniform vec2 uReach; uniform float uGrow;
varying vec4 vF; varying vec4 vG; varying vec4 vT; varying vec3 vTan; flat varying vec4 vI;
vec3 cvP, cvN, cvT;
void cityVert() {
  float sides = floor(aS.z / 32.0), skin = aS.z - sides * 32.0, y0 = aPos.w, y1 = aS.x, lev = aV.y;
  vec3 X = aX.xyz, Z = aZ.xyz, U = normalize(cross(X, Z));
  float hx = aX.w, hz = aZ.w;
  float dist = length((modelViewMatrix * vec4(aPos.xyz, 1.0)).xyz);
  float k = 1.0 - smoothstep(uReach.x, uReach.y, dist);
  // Far buildings settle into the painted ground; small fittings just shrink.
  if (uGrow > 0.5) { y0 *= k; y1 *= k; } else { hx *= k; hz *= k; y1 = mix(y0, y1, k); }
  float th = aV.x, mid = aV.z, st = 6.2831853 / sides;
  if (sides == 8.0) { th += 0.1308997; mid += 0.1308997; }
  float ph = sides > 12.0 ? th : floor(mid / st + 0.5) * st, d = th - ph;
  vec2 e = vec2(cos(th), sin(th)) / cos(d), n = vec2(cos(ph), sin(ph));
  bool deck = skin == 8.0, bit = skin == 14.0 || skin == 15.0 || skin == 16.0 || skin == 18.0;
  float full = aS.x - aPos.w, lip = !deck && !bit && aS.y > 0.965 && skin != 5.0 && skin != 7.0 && skin != 9.0 && min(aX.w, aZ.w) > 3.0 && full > 4.5 && lev < 4.5 ? 1.05 * k : 0.0;
  float y = lev < 0.5 ? y0 : lev < 2.5 ? y1 + lip : y1;
  float tp = mix(1.0, aS.y, lev < 0.5 ? 0.0 : 1.0);
  vec2 h = vec2(hx, hz) * tp;
  if (deck) h += (y1 - y) * 2.0;
  vec2 hw = h;
  if (lev > 1.5) h -= lip > 0.0 ? 0.42 : 0.0;
  if (lev == 4.0 || lev == 6.0) h = vec2(0.0);
  vec2 q = e * h;
  cvP = aPos.xyz + X * q.x + Z * q.y + U * y;
  float run = length(vec2(n.y * hw.x, n.x * hw.y));
  float s = dot(X, Z); vec3 Xd = normalize(X - Z * s), Zd = normalize(Z - X * s);
  vec3 side = normalize(Xd * (n.x / hx) + Zd * (n.y / hz));
  float lean = deck ? 2.0 : (1.0 - aS.y) * min(hx, hz) / max(y1 - y0, 0.1);
  cvN = aV.w < 0.5 ? normalize(side + U * lean) : aV.w < 1.5 ? U : -side;
  cvT = normalize(cross(U, side));
  vF = vec4(sides > 12.0 ? th * 0.5 * (hw.x + hw.y) : tan(d) * run, uGrow > 0.5 ? y / max(k, 0.01) : y, sides > 12.0 ? 1e4 : tan(st * 0.5) * run, aV.w);
  vG = vec4(q, aPos.w, aS.x);
  vI = vec4(aS.w, skin, aX.w, aZ.w); vT = aT;
}
`;

const FRAG_PARS = /* glsl */ `
${CITY_GLSL}
uniform sampler2D uDetail; uniform vec3 uCLight; uniform float uClock;
varying vec4 vF; varying vec4 vG; varying vec4 vT; varying vec3 vTan; flat varying vec4 vI;
vec3 gAlb, gEmit, gN; float gRo, gMe, gSun, gRef;
float h1(vec2 p, float s) { return cbyte(chash(int(p.x), int(p.y), int(s * 65535.0), 7), 0); }
float cbox(vec2 p, vec2 h, vec2 w) { vec2 c = clamp((h - abs(p)) / w + 0.5, 0.0, 1.0); return c.x * c.y; }
/** Rooms lit or dark. When rooms are smaller than a pixel, bigger and bigger groups share one draw with the same mean. */
float rooms(vec2 id, float seed, float share, float lod) {
  float l = floor(lod), s = exp2(l);
  float a = h1(floor(id / s), seed + l * 0.01), b = h1(floor(id / s / 2.0), seed + (l + 1.0) * 0.01);
  float va = l < 0.5 ? step(1.0 - share, a) : share * 3.0 * a * a, vb = share * 3.0 * b * b;
  if (l > 0.5) va = share * mix(7.0 * pow(a, 6.0), 0.5 + a, smoothstep(2.0, 5.0, l)); vb = share * mix(7.0 * pow(b, 6.0), 0.5 + b, smoothstep(2.0, 5.0, l + 1.0));
  return mix(va, vb, lod - l) * mix(mix(1.0, 0.45, smoothstep(0.0, 2.5, lod)), 0.9, smoothstep(3.0, 6.0, lod));
}
void citySkin(vec3 vp, vec3 N) {
  int sk = int(vI.y + 0.5); float seed = vI.x, y = vF.y, u = vF.x;
  vec2 fw = max(abs(dFdx(vF.xy)) + abs(dFdy(vF.xy)), vec2(1e-4));
  float fp = 0.5 * (max(fw.x, fw.y) + sqrt(fw.x * fw.y)), dist = length(vp);
  vec3 q = vp - uPC, up = normalize(q); float mu = dot(up, uSunV), night = 1.0 - smoothstep(-0.05, 0.12, mu);
  vec3 V = vp / dist; vec3 T = normalize(vTan);
  gN = N; gEmit = vec3(0.0); gRo = 0.85; gMe = 0.0; gSun = 1.0; gRef = 1.0; gAlb = vT.rgb;
  vec4 d0 = texture2D(uDetail, vec2(u, y) / 23.0 + seed), d1 = texture2D(uDetail, vec2(u + vG.x * 0.3, y * 0.13) / 9.0 + seed * 3.0), d2 = texture2D(uDetail, vec2(u, y) / 3.1);
  float near = 1.0 - smoothstep(0.05, 0.4, fp);

  if (sk == 7) { gEmit = vT.rgb * mix(0.25, 1.0, night) * vT.w; gAlb = vec3(0.5); return; }
  if (sk == 8) {
    // Landing deck: poured slabs, painted circles, a ring of lamps, burnt middles.
    vec2 g = vG.xy, c = abs(g) - vT.xy, id = sign(g); float l = length(c), an = atan(c.y, c.x);
    vec4 e0 = texture2D(uDetail, g / 17.0), e1 = texture2D(uDetail, g / 2.3);
    gAlb = vec3(0.27, 0.262, 0.25) * (0.6 + 0.5 * e0.r + 0.35 * e1.r); gRo = 0.88;
    vec2 j = abs(fract(g / 5.0) - 0.5) * 5.0; float jt = max(clamp((0.03 - (2.5 - j.x)) / fw.x + 0.5, 0.0, 1.0), clamp((0.03 - (2.5 - j.y)) / fw.y + 0.5, 0.0, 1.0));
    gAlb *= 1.0 - 0.45 * jt * near;
    if (vF.w > 0.5) {
      float w = max(fp, 0.02), ring = clamp((0.32 - abs(l - 17.6)) / w + 0.5, 0.0, 1.0), wear = smoothstep(0.32, 0.55, e1.r * 0.6 + e0.r * 0.4);
      float hash = clamp((0.45 - abs(l - 16.6)) / w + 0.5, 0.0, 1.0) * step(0.5, fract(an * 11.4592));
      // A numeral of one to four bars, and a tick that shows which way to face.
      float nb = id.x < 0.0 ? (id.y < 0.0 ? 1.0 : 3.0) : (id.y < 0.0 ? 2.0 : 4.0);
      vec2 b = c * vec2(id.x, 1.0); float bars = 0.0;
      for (float i = 0.0; i < 4.0; i++) if (i < nb) bars = max(bars, cbox(b - vec2((i - (nb - 1.0) * 0.5) * 2.4, 0.0), vec2(0.55, 3.1), vec2(w)));
      float paint = max(ring, max(bars, hash * 0.8)) * mix(0.55, 1.0, wear);
      gAlb = mix(gAlb, vec3(0.5, 0.48, 0.42), paint * 0.85);
      gAlb = mix(gAlb, vec3(0.55, 0.3, 0.05), clamp((0.22 - abs(l - 18.5)) / w + 0.5, 0.0, 1.0) * 0.8);
      gAlb *= 1.0 - 0.55 * smoothstep(11.0, 1.0, l + (e0.r - 0.5) * 9.0);
      // Recessed lamps, twenty-four to a circle.
      float a = fract(an * 3.8197) - 0.5; vec2 lp = vec2(a * 0.2618 * l, l - 19.2); float dd = length(lp), sz = max(0.16, fp * 0.8);
      vec3 lc = mix(uCLight, vec3(1.0), 0.25);
      gEmit += lc * (smoothstep(sz, sz * 0.6, dd) * 14.0 * (0.16 / sz) + 0.09 * exp(-dd * dd * 0.35) * night) * mix(0.35, 1.0, night);
      float edge = min(vI.z - abs(g.x), vI.w - abs(g.y));
      gAlb = mix(gAlb, mix(vec3(0.5, 0.36, 0.05), vec3(0.03), step(0.5, fract((g.x + g.y) / 1.6))), cbox(vec2(edge - 0.45, 0.0), vec2(0.28, 9.0), vec2(w)) * wear * 0.8);
      gEmit += gAlb * vec3(1.0, 0.8, 0.55) * night * 0.5;
    }
    return;
  }
  bool top = vF.w > 0.5 && vF.w < 1.5;
  float ab = max(y, 0.0), H = vG.w;
  // Lower floors of a canyon lose the sun first and see less sky.
  float te = max(mu, 0.0) / sqrt(max(1.0 - mu * mu, 1e-4));
  gSun = mix(1.0, smoothstep(-8.0, 10.0, y - vT.w + 32.0 * te), smoothstep(70.0, 220.0, dist) * 0.9);
  float ao = mix(0.62, 1.0, smoothstep(0.0, max(6.0, vT.w * 0.85), ab)); 

  if (sk == 6) {
    vec4 e = texture2D(uDetail, vG.xy / 4.0 + y * 0.2);
    gAlb = mix(vec3(0.028, 0.055, 0.016), vec3(0.075, 0.1, 0.03), e.r) * (0.5 + d2.r) * ao; gN = normalize(N + T * (d2.g - 0.5) * 1.6 + up * (d2.b - 0.5) * 1.2); gRo = 0.95; return;
  }
  if (top) {
    vec4 e0 = texture2D(uDetail, vG.xy / 13.0 + seed), e1 = texture2D(uDetail, vG.xy / 2.7);
    vec3 c = mix(vec3(0.16, 0.155, 0.15), vT.rgb, 0.45) * (0.45 + 0.8 * e0.r) * (0.75 + 0.5 * e1.r);
    vec2 in0 = vec2(vI.z, vI.w) - abs(vG.xy); float rim = min(in0.x, in0.y);
    if (sk == 10) c = mix(vec3(0.03, 0.055, 0.017), vec3(0.07, 0.095, 0.03), e1.r) * (0.6 + 0.8 * e0.r) * mix(1.0, 2.2, cbox(vec2(abs(e0.r - 0.5), 0.0), vec2(0.025, 1.0), vec2(0.03)));
    else if (sk < 5 && seed > 0.3) {
      // Skylights and hatches.
      vec2 s = vG.xy / 7.0, si = floor(s); float on = step(0.72, h1(si + 40.0, seed));
      float m = cbox((fract(s) - 0.5) * 7.0, vec2(1.5, 2.2), fw.xy + 0.02) * on * step(5.0, rim) * near;
      c = mix(c, vec3(0.04), m); gEmit += uCLight * m * night * 0.35;
    }
    c *= mix(0.6, 1.0, smoothstep(0.0, 2.5, rim));
    gAlb = sk == 11 ? vT.rgb * (0.7 + 0.5 * e0.r) : c; gRo = sk == 11 ? 0.42 : 0.9; gMe = sk == 11 ? 0.75 : 0.0; return;
  }
  vec3 wall = vT.rgb * (0.78 + 0.44 * d0.r) * mix(1.0, 0.72 + 0.5 * d1.r, 0.8);
  float corner = vF.z - abs(u);
  if (sk == 5 || sk == 11) {
    float rib = sk == 11 ? 0.9 : 2.6; vec2 g = vec2(u / rib, y / (sk == 11 ? 3.2 : 2.6)), f = fract(g);
    float jn = max(cbox(vec2(f.x - 0.5, 0.0) * rib, vec2(rib * 0.5 - 0.03, 9.0), fw.xx), 0.0);
    wall *= 1.0 - 0.4 * (1.0 - jn) * near;
    if (sk == 11) { gN = normalize(N + T * cos(f.x * 6.2832) * 0.35 * near); gMe = 0.78; gRo = 0.3 + 0.35 * d1.r; wall *= mix(vec3(1.0), vec3(0.5, 0.62, 0.55), smoothstep(0.62, 0.8, d1.r) * 0.6); }
    // Obstruction lights on anything thin and high.
    float tip = max(1.0, fp * 1.3);
    if (H - vG.z > max(3.0, 7.0 * min(vI.z, vI.w)) && H > 30.0 && H - y < tip) gEmit += vec3(1.0, 0.06, 0.03) * mix(1.5, 7.0, night) * smoothstep(0.1, 0.9, sin(uClock * 2.6 + seed * 6.28)) * min(1.0, 3.0 / tip + 0.25);
    gAlb = wall * ao; return;
  }
  // Plain until each gets its own drawing.
  if (sk >= 14 && sk != 17) { gAlb = wall * ao; if (sk == 16) { gRo = 0.06; gAlb = vec3(0.02, 0.05, 0.06); } return; }
  if (sk == 9) {
    vec2 s = vec2(u, y - vG.z) ; vec2 id = floor(s / vec2(0.42, 0.6)); float on = step(0.45, h1(id, seed)) * cbox(fract(s / vec2(0.42, 0.6)) - 0.5, vec2(0.36), vec2(fw / 0.5));
    on = mix(0.3, on, near) * step(0.35, corner);
    gAlb = vec3(0.03); gEmit = vT.rgb * (0.16 + 1.5 * on) * mix(0.8, 1.5, night); gRo = 0.3; return;
  }
  if (sk == 4) {
    // Grown glass: flat facets, light moving far inside, rooms like seeds.
    vec2 g = vec2(u, y) / vec2(3.4, 9.0); vec2 id = floor(g), f = fract(g); float tri = step(f.x + f.y, 1.0);
    float a = h1(id, seed + tri * 0.3), lod = clamp(log2(fp / 2.2), 0.0, 1.0);
    float grain = mix(0.7 + 0.6 * a, 1.0, lod);
    float ln = min(abs(f.x + f.y - 1.0) * 2.4, min(min(f.x, 1.0 - f.x) * 3.4, min(f.y, 1.0 - f.y) * 9.0)), crack = clamp((0.05 - ln) / fp + 0.4, 0.0, 1.0) * min(1.0, 0.35 / fp + 0.1);
    float deep = pow(0.5 + 0.5 * sin(y * 0.021 + seed * 40.0 + d0.r * 3.0 - uClock * 0.05), 3.0), rim = pow(1.0 - abs(dot(V, N)), 3.0);
    gAlb = mix(vT.rgb, vec3(0.5, 0.52, 0.6), 0.35) * 0.5 * grain * ao; gMe = 0.5; gRo = mix(0.14 + 0.14 * a, 0.34, lod);
    gN = normalize(N + (T * (a - 0.5) + up * (h1(id + 9.0, seed) - 0.5)) * 0.09 * (1.0 - lod));
    vec2 sg = vec2(u / 1.7, y / 3.6); float seeds = rooms(floor(sg), seed, 0.16, max(0.0, log2(fp / 0.9))) * mix(cbox(fract(sg) - 0.5, vec2(0.27, 0.32), fw / vec2(1.7, 3.6)), 0.35, smoothstep(0.5, 1.5, fp));
    gEmit = uCLight * (crack * (0.06 + 0.42 * deep) + 0.07 * deep * grain + rim * 0.05 + seeds * 0.9) * mix(0.1, 1.0, night);
    gRef = 1.1; return;
  }

  // Everything with windows. Storey, bay, opening, panes to a room, share of rooms lit.
  float fh = 3.6, bw = 3.3, share = 0.34, glassy = 0.0; vec2 op = vec2(0.46, 0.54); float per = 1.0;
  if (sk == 1) { fh = 3.9; bw = 3.0; op = vec2(0.96, 0.5); per = 2.0; share = 0.42; glassy = 0.55; }
  if (sk == 2) { fh = 4.0; bw = 1.7; op = vec2(0.93, 0.84); per = 3.0; share = 0.36; glassy = 0.8; }
  if (sk == 3) { fh = 4.6; bw = 4.4; op = vec2(0.34, 0.3); share = 0.3; }
  if (sk == 10) { fh = 4.4; bw = 2.6; op = vec2(0.9, 0.62); per = 2.0; share = 0.4; glassy = 0.35; }
  float s1 = fract(seed * 7.31), s2 = fract(seed * 13.7); fh *= 0.94 + 0.16 * s1; bw *= 0.85 + 0.4 * s2; share *= 0.45 + 1.1 * s1;
  bool street = vG.z <= 0.0 && y < fh * 1.25; float yy = y;
  if (street) { yy = y / 1.25; op = vec2(0.86, 0.78); share = 0.75; }
  vec2 g = vec2(u / bw, yy / fh), id = floor(g), f = fract(g) - 0.5; vec2 wpx = fw / vec2(bw, fh);
  float show = 1.0 - smoothstep(0.35, 1.1, max(wpx.x, wpx.y * 0.8));
  // Plant floors: a louvred belt every so often on anything tall.
  float belt = H > 70.0 ? step(0.5 + mod(floor(seed * 90.0), 7.0), mod(id.y, 17.0)) * step(mod(id.y, 17.0), 1.5 + mod(floor(seed * 90.0), 7.0)) : 0.0;
  float blank = sk == 3 ? step(0.42, h1(floor(id / 2.0) + 3.0, seed)) : 0.0;
  float solid = max(max(belt, blank), max(step(corner, 0.55), step(H - y, sk == 2 ? 0.3 : 0.9)));
  vec2 fo = f - vec2(0.0, sk == 0 ? 0.02 : 0.04);
  float pane = cbox(fo, op * 0.5, wpx), mean = op.x * op.y;
  float win = mix(mean, pane, show) * (1.0 - solid);
  // The wall itself: joints, stains under sills, rust, frames.
  float jy = clamp((0.03 - abs(f.y + 0.5) * fh) / fw.y + 0.5, 0.0, 1.0), jx = clamp((0.025 - min(f.x + 0.5, 0.5 - f.x) * bw) / fw.x + 0.5, 0.0, 1.0);
  wall *= 1.0 - 0.35 * max(jy, sk == 0 ? 0.0 : jx) * near;
  if (sk == 0) wall *= 1.0 - 0.25 * smoothstep(0.0, -0.4, f.y) * step(abs(f.x), op.x * 0.5) * d1.r * show;
  if (sk == 0 && near > 0.0) { float sill = cbox(f - vec2(0.0, -op.y * 0.5 - 0.01), vec2(op.x * 0.56, 0.028), wpx), head = cbox(f - vec2(0.0, op.y * 0.5 + 0.045), vec2(op.x * 0.56, 0.03), wpx); wall *= 1.0 + 0.5 * max(sill, head) * near; }
  if (sk == 3) {
    float rust = smoothstep(0.45, 0.75, d1.r * 0.6 + d0.r * 0.5); wall = mix(wall, vec3(0.19, 0.075, 0.03) * (0.5 + d2.r), rust * 0.75);
    gN = normalize(N + T * sin(u * 14.0) * 0.32 * (1.0 - smoothstep(0.08, 0.25, fw.x)) * (1.0 - pane)); gRo = 0.62 + 0.3 * rust; gMe = 0.25 * (1.0 - rust);
    wall = mix(wall, wall * mix(vec3(1.0), vec3(0.7, 0.92, 0.94), step(0.7, h1(floor(id / vec2(3.0, 2.0)), seed + 0.2))), 0.7);
  }
  if (sk == 10) {
    float planter = cbox(f - vec2(0.0, -0.42), vec2(0.6, 0.1 + 0.07 * d2.r), wpx);
    vec3 leaf = mix(vec3(0.025, 0.05, 0.014), vec3(0.075, 0.1, 0.028), d2.r) * (0.6 + 0.8 * d0.r);
    float lush = smoothstep(0.35, 0.6, d0.r + 0.12); wall = mix(wall, leaf, mix(0.3, planter, show) * lush); win *= 1.0 - 0.75 * planter * lush * show;
  }
  wall = mix(wall, vec3(0.045), belt * (0.6 + 0.4 * step(0.5, fract(y * 2.2))) * 0.8);
  wall *= mix(1.0, 0.6 + 0.5 * d0.r, smoothstep(9.0, 0.0, ab));

  // Rooms.
  vec2 rid = vec2(floor(id.x / per), id.y); float lod = max(0.0, log2(max(fw.x / (bw * per), fw.y / fh) * 1.5));
  float busy = 0.55 + 0.9 * h1(vec2(floor(id.y / 3.0), 5.0), seed); float lit = rooms(rid, seed, clamp(share * busy, 0.02, 0.95), min(lod, 7.0));
  float hue = lod < 1.0 ? h1(rid + 77.0, seed) : 0.5; vec3 lc = mix(mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.86, 0.66), hue), mix(vec3(0.95, 0.97, 1.0), uCLight, 0.3), step(0.72, fract(seed * 5.1) + (hue - 0.5) * 0.12));
  lit *= 0.45 + 0.85 * (lod < 1.0 ? h1(rid + 53.0, seed) : 0.5); vec3 room = lc * 0.42;
  float glassN = 0.0;
  if (fp < 0.3 && dist < 320.0) {
    // Look in through the window: a box behind every pane, with walls, ceiling light and clutter.
    vec3 sz = vec3(bw * per, fh, 5.5), rp = vec3((g.x / per - rid.x) * sz.x, (f.y + 0.5) * fh, 0.0), rd = vec3(dot(V, T), dot(V, up), max(-dot(V, N), 0.02));
    vec3 tt = vec3((step(0.0, rd.x) * sz.x - rp.x) / (abs(rd.x) < 1e-4 ? 1e-4 : rd.x), (step(0.0, rd.y) * sz.y - rp.y) / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y), sz.z / rd.z);
    float t = min(tt.x, min(tt.y, tt.z)); vec3 hp = rp + rd * t; float r1 = h1(rid + 11.0, seed), r2 = h1(rid + 23.0, seed);
    vec3 paint = mix(vec3(0.55, 0.5, 0.43), mix(vec3(0.3, 0.38, 0.42), vec3(0.5, 0.3, 0.22), r1), step(0.6, r2));
    vec3 c = paint;
    if (t == tt.y) c = rd.y > 0.0 ? vec3(0.75) + 5.0 * cbox(hp.xz / sz.xz - 0.5, vec2(0.16, 0.24), vec2(0.03)) : vec3(0.2, 0.15, 0.11);
    else if (t == tt.z) { c *= 1.0 - 0.7 * step(hp.y, 0.9 + 1.1 * h1(vec2(floor(hp.x / 0.8), rid.y), seed + r1)) * step(0.3, r2); c = mix(c, vec3(0.7, 0.6, 0.5), 0.6 * cbox(vec2(hp.x / sz.x - 0.3 - 0.4 * r1, hp.y / fh - 0.62), vec2(0.13, 0.11), vec2(0.01))); }
    c *= 0.45 + 0.75 * exp(-0.12 * dot(hp - vec3(sz.x * 0.5, fh, sz.z * 0.5), hp - vec3(sz.x * 0.5, fh, sz.z * 0.5)));
    // Blinds, drawn to different heights.
    float bl = step(1.0 - 0.75 * h1(id + 31.0, seed) * step(0.55, h1(rid + 41.0, seed)), f.y / op.y + 0.5);
    if (street) {
      // Shops, each with its own colour of light; some are shut.
      float shop = floor(id.x / 5.0), a = h1(vec2(shop, 3.0), seed), b = h1(vec2(shop, 9.0), seed);
      vec3 tone = a < 0.55 ? vec3(1.0, 0.85, 0.66) : a < 0.75 ? vec3(0.8, 0.95, 1.0) : a < 0.9 ? uCLight : vec3(1.0, 0.62, 0.5);
      if (t == tt.z) c *= mix(1.0, 0.25 + 1.1 * h1(floor(hp.xy / vec2(0.45, 0.6)), seed + a), step(hp.y, 2.6) * 0.85) * mix(vec3(1.0), vec3(1.0, 0.75, 0.55), h1(floor(hp.xy / vec2(0.9, 0.6)), a));
      c *= tone * (0.18 + 0.75 * b * b); bl = step(0.88, b) * step(0.06, abs(f.x)); lc = vec3(1.0);
    }
    c = mix(c, vec3(0.5, 0.45, 0.38) * (0.85 + 0.15 * step(0.5, fract(y * 9.0))) * (street ? 0.12 : 1.0), bl * 0.9);
    room = mix(room, lc * c, smoothstep(0.3, 0.12, fp));
    if (street) { float w1 = bw / 3.0, m = abs(fract(u / w1) - 0.5) * w1; win *= 1.0 - max(cbox(vec2(w1 * 0.5 - m, 0.0), vec2(0.035, 1.0), fw.xx), cbox(vec2(0.0, y - 2.9), vec2(1.0, 0.04), fw.yy)); }
    float mull = sk == 0 && !street ? max(cbox(vec2(fo.x, 0.0), vec2(0.018, 1.0), wpx), cbox(vec2(0.0, fo.y - 0.05), vec2(1.0, 0.012), wpx)) : 0.0; win *= 1.0 - mull * 0.8;
    // Shadow of the reveal along the top and one side of the opening.
    float rev = smoothstep(0.0, 0.07, op.y * 0.5 - fo.y) * smoothstep(0.0, 0.05, op.x * 0.5 - abs(fo.x)); glassN = 1.0 - rev; room *= mix(0.4, 1.0, rev);
  }
  vec3 glass = mix(vec3(0.05, 0.06, 0.065), mix(vec3(0.34, 0.4, 0.44), vT.rgb, 0.25), glassy) * (1.0 - 0.6 * glassN);
  gAlb = mix(wall * ao, glass, win);
  gMe = mix(gMe, 0.25 + 0.6 * glassy, win); gRo = mix(gRo, mix(0.09, 0.26, smoothstep(0.2, 3.0, fp)), win);
  vec3 r = reflect(V, N); float ry = dot(r, up);
  // Glass mirrors the street below the skyline and the sky above it.
  float sky = smoothstep(-0.02, 0.16 + 0.1 * d0.r, ry - 0.28 * (1.0 - smoothstep(vT.w * 0.5, vT.w * 1.4, ab))); gRef = mix(1.0, mix(0.22, 1.35 - 0.5 * ry, sky), win);
  gN = normalize(gN + (T * (h1(id + 61.0, seed) - 0.5) + up * (h1(id + 67.0, seed) - 0.5)) * 0.022 * win * show);
  gEmit += room * lit * win * mix(0.05, 1.0, night) * (street ? 1.7 : 1.0) * mix(1.0, 2.6, smoothstep(4000.0, 26000.0, dist));
  // Light thrown back by the streets and walls around.
  gEmit += gAlb * uSunE * max(mu, 0.0) * 0.034 * (1.0 - gMe);
  // Street light on the lowest floors.
  gEmit += gAlb * mix(vec3(1.0, 0.6, 0.27), uCLight, 0.35) * night * 0.36 * exp(-ab / 6.0) * mix(0.55, 0.25 + 0.75 * pow(0.5 + 0.5 * cos(u * 0.2732), 2.0), show);
  // A lit crown on some towers.
  if (H > 90.0 && s2 > 0.62 && vF.z > 6.0 && sk < 3) gEmit += mix(uCLight, vec3(1.0, 0.93, 0.85), 0.3) * smoothstep(max(1.6, fp), 0.0, abs(H - 1.2 - y)) * min(1.0, 1.6 / fp) * night * 0.7;
}
`;

export interface KitUniforms { uClock: { value: number }; uCLight: { value: THREE.Color }; uDetail: { value: THREE.Texture } }

/** Solid city material. `near` and `far` are where it starts and finishes shrinking away. */
export function cityMaterial(lit: LitUniforms, kit: KitUniforms, near: number, far: number, grow: boolean): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const u = { ...kit, uReach: { value: new THREE.Vector2(near, far) }, uGrow: { value: grow ? 1 : 0 } };
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: grow ? THREE.FrontSide : THREE.DoubleSide }), lit, {
    key: 'city', uniforms: u, vertPars: VERT_PARS, vertNormal: 'cityVert(); objectNormal = cvN; vTan = mat3(modelViewMatrix) * cvT;', vertBegin: 'transformed = cvP;',
    fragPars: FRAG_PARS, color: 'citySkin(-vViewPosition, normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0)); diffuseColor.rgb = gAlb;', rough: 'roughnessFactor = gRo;', normal: 'normal = gN;', emissive: 'totalEmissiveRadiance += gEmit;',
  });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMe;')
      .replace('sunAt( geometryPosition )', 'sunAt( geometryPosition ) * gSun').replace('radiance += skyAt(', 'radiance += gRef * skyAt(');
  };
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', 'cityVert(); vec3 transformed = cvP;');
  };
  depth.customProgramCacheKey = () => 'city-depth';
  return { mat, depth };
}

type Kit = { mat: THREE.Material; depth: THREE.Material };
/** Collects prisms for one tile. */
export class PrismBag {
  private lists: Record<4 | 6 | 8 | 24, number[]> = { 4: [], 6: [], 8: [], 24: [] };
  /** Small fittings make do with fewer sides. */
  constructor(private trim: boolean) {}
  get size() {
    return (this.lists[4].length + this.lists[6].length + this.lists[8].length + this.lists[24].length) / 20;
  }
  /** Centre at ground level, side directions with half widths, foot and roof heights, sides, taper, skin, seed, tint, extra. */
  add(x: number, y: number, z: number, ex: ArrayLike<number>, hx: number, ez: ArrayLike<number>, hz: number, y0: number, y1: number, n: number, taper: number, skin: SkinId, seed: number, r: number, g: number, b: number, w: number) {
    this.lists[n === 4 || n === 6 || n === 8 ? n : 24].push(x, y, z, y0, ex[0]!, ex[1]!, ex[2]!, hx, ez[0]!, ez[1]!, ez[2]!, hz, y1, taper, skin + 32 * (n === 20 ? SEG : n), (seed >>> 0) / 4294967296, r, g, b, w);
  }
  /** Full meshes, then plain ones without parapets for a distance, sharing the same buffers. */
  meshes(m: Kit, radius: number, trash: THREE.BufferGeometry[]): { full: THREE.Mesh[]; plain: THREE.Mesh[] } {
    const out = { full: [] as THREE.Mesh[], plain: [] as THREE.Mesh[] };
    for (const seg of [4, 6, 8, 24] as const) {
      const data = this.lists[seg];
      if (!data.length) continue;
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(data), 20), attrs = [0, 1, 2, 3, 4].map((i) => new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
      for (const plain of this.trim ? [true] : [false, true]) {
        const src = shape(plain && !this.trim && seg === 24 ? 12 : seg, plain), g = new THREE.InstancedBufferGeometry();
        g.index = src.index;
        for (const k of SHARED) g.setAttribute(k, src.getAttribute(k));
        ['aPos', 'aX', 'aZ', 'aS', 'aT'].forEach((k, i) => g.setAttribute(k, attrs[i]!));
        g.instanceCount = data.length / 20;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
        const mesh = new THREE.Mesh(g, m.mat);
        mesh.customDepthMaterial = m.depth;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        trash.push(g);
        out[plain ? 'plain' : 'full'].push(mesh);
      }
    }
    return out;
  }
}
const SHARED = ['aV', 'position', 'normal'];
const shapes = new Map<number, THREE.BufferGeometry>();
const shape = (seg: number, plain: boolean) => {
  const k = seg * 2 + (plain ? 1 : 0);
  return shapes.get(k) ?? shapes.set(k, prism(seg, plain)).get(k)!;
};

/** Frees a tile's own buffers and leaves the shared prism alone. */
export function freeTile(g: THREE.BufferGeometry) {
  for (const k of SHARED) g.deleteAttribute(k);
  g.setIndex(null);
  g.dispose();
}
