import * as THREE from 'three';
import { Skin, type SkinId } from '../universe/citylayout';
import { FACADE_GLSL } from './cityfacade';
import { DISTRICT_GLSL, ROOF_GLSL } from './frontage';
import { KIN_GLSL } from './kinskin';
import { standIn } from './warmup';
import { CIVIC_GLSL } from './civic/skins';
import { CITY_GLSL } from './citypaint';
import { FOLK_GLSL } from './cityfolk';
import { RUIN_FRAG, RUIN_VERT } from './cityruin';
import { patchLit, type LitUniforms } from './lit';

/**
 * One upright prism, drawn many thousand times. The vertex shader bends it to any footprint, taper and
 * number of sides, with a parapet round the roof; the pixel shader dresses it as stone, glass or scrap.
 */
export const SEG = 24;

/** x: angle, y: level (0 foot, 1 outer rim, 2 inner rim, 3 roof, 4 its middle; 5 and 6 are a plain roof, 7 and 8 the underside), z: middle of its segment, w: wall, top, inside or underside. */
function prism(seg: number, plain: boolean, bare = false): THREE.BufferGeometry {
  const p: number[] = [], idx: number[] = [], w = (Math.PI * 2) / seg, off = -w / 2 - (seg === 8 ? 0.1308997 : 0);
  const v = (a: number, l: number, m: number, k: number) => p.push(a, l, m, k) / 4 - 1;
  for (let i = 0; i < seg; i++) {
    const a = off + i * w, b = a + w, m = a + w / 2, t = plain || bare ? 5 : 1;
    const bands = [[v(a, 0, m, 0), v(b, 0, m, 0), v(b, t, m, 0), v(a, t, m, 0)]];
    if (!plain && !bare) bands.push([v(a, 1, m, 1), v(b, 1, m, 1), v(b, 2, m, 1), v(a, 2, m, 1)], [v(a, 2, m, 2), v(b, 2, m, 2), v(b, 3, m, 2), v(a, 3, m, 2)]);
    for (const c of bands) idx.push(c[0]!, c[1]!, c[2]!, c[0]!, c[2]!, c[3]!);
    // An underside for whatever hangs in the air. Seen only from close by.
    if (!plain) idx.push(v(m, 8, m, 3), v(b, 7, m, 3), v(a, 7, m, 3));
    idx.push(v(m, t > 4 ? 6 : 4, m, 1), v(a, t > 4 ? 5 : 3, m, 1), v(b, t > 4 ? 5 : 3, m, 1));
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
attribute vec4 aV; attribute vec4 aPos; attribute vec4 aX; attribute vec4 aZ; attribute vec4 aS; attribute vec4 aT; attribute vec4 aCut; attribute vec4 aHole; attribute vec4 aScar;
uniform vec2 uReach; uniform float uGrow, uFine;
varying vec4 vF; varying vec4 vG; varying vec4 vT; varying vec3 vTan; flat varying vec4 vI, vCut, vHole, vScar;
vec3 cvP, cvN, cvT;
void cityVert() {
  float sides = floor(aS.z / 64.0), skin = aS.z - sides * 64.0, y0 = aPos.w, y1 = aS.x, lev = aV.y;
  vec3 X = aX.xyz, Z = aZ.xyz, U = normalize(cross(X, Z));
  float hx = aX.w, hz = aZ.w;
  bool ridge = sides == 5.0, wide = aX.w > aZ.w; if (ridge) sides = 4.0;
  float dist = length((modelViewMatrix * vec4(aPos.xyz, 1.0)).xyz);
  float k = 1.0 - smoothstep(uReach.x, uReach.y, dist);
  // Far buildings settle into the painted ground; small fittings just shrink.
  if (uGrow > 0.5) { y0 *= k; y1 *= k; } else { hx *= k; hz *= k; y1 = mix(y0, y1, k); }
  // What would be a few dots across shrinks to nothing before it is left out altogether: PrismBag.fine.
  if (uFine > 0.0) { float a = aX.w * 2.0, b = aZ.w * 2.0, h = aS.x - aPos.w, big = max(a, max(b, h)), mid = a + b + h - big - min(a, min(b, h)), s = sqrt(big * mid), f = 1.0 - smoothstep(0.7, 0.95, dist / (s * max(1.0, s / 6.0) * uFine)); hx *= f; hz *= f; y1 = mix(y0, y1, f); }
  float th = aV.x, mid = aV.z, st = 6.2831853 / sides;
  if (sides == 8.0) { th += 0.1308997; mid += 0.1308997; }
  float ph = sides > 12.0 ? th : floor(mid / st + 0.5) * st, d = th - ph;
  vec2 e = vec2(cos(th), sin(th)) / cos(d), n = vec2(cos(ph), sin(ph));
  bool deck = skin == 8.0, bit = skin == 14.0 || skin == 15.0 || skin == 16.0 || skin == 17.0 || skin == 18.0 || skin == 20.0 || skin == 21.0 || skin == 27.0 || skin > 29.0;
  float full = aS.x - aPos.w, lip = !deck && !bit && aS.y > 0.965 && skin != 5.0 && skin != 7.0 && skin != 9.0 && min(aX.w, aZ.w) > 3.0 && full > 4.5 && lev < 4.5 ? 1.05 * k : 0.0;
  bool under = lev > 6.5;
${RUIN_VERT}  float y = lev < 0.5 || under ? y0 : lev < 2.5 ? y1 + lip : y1;
  float tp = mix(1.0, aS.y, ruin ? clamp((y - aPos.w) / full, 0.0, 1.0) : lev < 0.5 || under ? 0.0 : 1.0);
  vec2 h = vec2(hx, hz) * (ridge ? (wide ? vec2(1.0, tp) : vec2(tp, 1.0)) : vec2(tp));
  if (deck) h += (y1 - y) * 2.0;
  vec2 hw = h;
  if (lev > 1.5 && !under) h -= torn > 0.0 ? (lev < 2.5 || aV.w > 1.5 ? min(vec2(0.3), h * 0.3) : vec2(0.0)) : vec2(lip > 0.0 ? 0.42 : 0.0);
  if (lev == 4.0 || lev == 6.0 || lev == 8.0 || (under && aPos.w <= 0.0)) h = vec2(0.0);
  vec2 q = e * h;
  cvP = aPos.xyz + X * q.x + Z * q.y + U * y;
  float run = length(vec2(n.y * hw.x, n.x * hw.y));
  float s = dot(X, Z); vec3 Xd = normalize(X - Z * s), Zd = normalize(Z - X * s);
  vec3 side = normalize(Xd * (n.x / hx) + Zd * (n.y / hz));
  float lean = deck ? 2.0 : (1.0 - aS.y) * min(hx, hz) / max(y1 - y0, 0.1);
  if (ridge) lean *= abs(wide ? n.y : n.x);
  cvN = aV.w < 0.5 ? normalize(side + U * lean) : aV.w < 1.5 ? U : aV.w > 2.5 ? -U : -side;
  cvT = normalize(cross(U, side));
  vF = vec4(sides > 12.0 ? th * 0.5 * (hw.x + hw.y) : tan(d) * run, uGrow > 0.5 ? y / max(k, 0.01) : y, sides > 12.0 ? 1e4 : tan(st * 0.5) * run, aV.w);
  vG = vec4(q, aPos.w, aS.x);
  vI = vec4(aS.w, aS.z, aX.w, aZ.w); vT = aT; vCut = aCut; vHole = aHole; vScar = aScar;
}
`;

const FRAG_PARS = /* glsl */ `
${CITY_GLSL}
uniform sampler2D uDetail; uniform vec3 uCLight; uniform float uClock;
varying vec4 vF; varying vec4 vG; varying vec4 vT; varying vec3 vTan; flat varying vec4 vI;
vec3 gAlb, gEmit, gN, gDay; float gRo, gMe, gSun, gRef, gSoft;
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
${DISTRICT_GLSL}
${FACADE_GLSL}
${ROOF_GLSL}
#if KIT == 6
${KIN_GLSL}
#endif
${RUIN_FRAG}
#if KIT == 4
${FOLK_GLSL}
#endif
#if KIT == 5
${CIVIC_GLSL}
#endif
void skinBody(vec3 vp, vec3 N) {
  district();
  float sides = floor(vI.y / 64.0); int sk = int(vI.y - sides * 64.0 + 0.5); if (sides == 5.0) sides = 4.0; float seed = vI.x, y = vF.y, u = vF.x;
  vec2 fw = max(abs(dFdx(vF.xy)) + abs(dFdy(vF.xy)), vec2(1e-4));
  float fp = 0.5 * (max(fw.x, fw.y) + sqrt(fw.x * fw.y)), dist = length(vp);
  vec3 q = vp - uPC, up = normalize(q); float mu = dot(up, uSunV), night = 1.0 - smoothstep(-0.05, 0.12, mu);
  vec3 V = vp / dist; vec3 T = normalize(vTan);
  gN = N; gEmit = vec3(0.0); gRo = 0.85; gMe = 0.0; gSun = 1.0; gRef = 1.0; gShade = 1.0; gSoft = 1.0; gAlb = vT.rgb;
  vec4 d0 = texture2D(uDetail, vec2(u, y) / 23.0 + seed), d1 = texture2D(uDetail, vec2(u + vG.x * 0.3, y * 0.13) / 9.0 + seed * 3.0), d2 = texture2D(uDetail, vec2(u, y) / 3.1);
  float near = 1.0 - smoothstep(0.05, 0.4, fp);

#if KIT == 0
  if (sk == 7) { gSoft = 0.0; gEmit = vT.rgb * mix(0.05, 1.0, night) * vT.w; gAlb = vec3(0.5); return; }
#endif
#if KIT == 6
  kinSkin(sk, seed, y, u, fw, fp, dist, mu, night, near, vp, V, T, up, N, d0, d1, d2);
#else
  if (vF.w > 2.5 && sk != 14) {
    // Soffits: boarded, with lamps let into them.
    vec2 g = vG.xy / 2.4, c = (fract(g) - 0.5) * 2.4; float w = max(fp, 0.02), seam = clamp((0.035 - abs(abs(c.x) - 1.2)) / w + 0.5, 0.0, 1.0) * near;
    float on = step(0.5, fract((floor(g.x) + floor(g.y)) * 0.5)) * step(3.0, min(vI.z, vI.w)) * step(float(sk), 19.5), r = max(0.16, fp); gEmit = mix(uCLight, vec3(1.0, 0.85, 0.65), 0.6) * on * smoothstep(r, r * 0.6, length(c)) * (0.0256 / (r * r)) * mix(1.2, 5.0, night);
    gAlb = mix(vT.rgb, vec3(0.3, 0.28, 0.25), 0.5) * (0.4 + 0.3 * texture2D(uDetail, vG.xy / 5.0).r) * (1.0 - 0.5 * seam); return;
  }
#if KIT == 0
  if (sk == 8) {
    gSoft = 0.0;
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
#endif
  bool top = (vF.w > 0.5 && vF.w < 1.5) || vF.w > 2.5;
  float ab = max(y, 0.0), H = vG.w;
  // Lower floors of a canyon lose the sun first and see less sky.
  float te = max(mu, 0.0) / sqrt(max(1.0 - mu * mu, 1e-4));
  gDay = sunAt(vp) * smoothstep(-0.05, 0.6, mu);
  gSun = mix(1.0, smoothstep(-8.0, 10.0, y - vT.w + 32.0 * te), smoothstep(70.0, 220.0, dist) * 0.9);
  float ao = mix(0.62, 1.0, smoothstep(0.0, max(6.0, vT.w * 0.85), ab)); 

#if KIT == 5
  civicSkin(sk, vp, V, N, T, up, u, y, H, seed, fw, fp, near, night, ao, top, d0, d1, d2);
#elif KIT == 4
  folkSkin(sk, top, u, y, H, seed, fw, fp, near, night, ao, sides, V, N, T, up, d0, d1, d2);
#else
#if KIT == 0
  if (sk == 17) {
    // Lit board: pictures on the broad sides, a frame round them, dots when you stand close.
    vec2 hs = vec2(vF.z, (H - vG.z) * 0.5), p = vec2(u, y - vG.z - hs.y); gAlb = vec3(0.035); gRo = 0.5; float broad = max(vI.z, vI.w); if (top || vF.z < min(broad * 0.5, 0.7)) return;
    float in_ = cbox(p, hs - min(0.14, hs.y * 0.08), fw), k = hs.x / hs.y; vec3 c = boardArt(p / hs, k, seed, vT.rgb, fp / hs.y); vec2 dots = fract(p / 0.035) - 0.5; c *= mix(1.0, 1.7 * smoothstep(0.5, 0.2, length(dots)) + 0.15, 1.0 - smoothstep(0.004, 0.015, fp));
    gSoft = 0.0; gEmit = c * in_ * max(vT.w, 0.15) * mix(0.75, 1.0, night); gAlb = mix(vec3(0.09), vec3(0.02), in_); gRo = 0.35; return;
  }
  if (sk == 16) {
    // Water: two sheets of ripples sliding over each other, sky on top and tiles showing through.
    vec2 g = vG.xy; vec4 e0 = texture2D(uDetail, g / 3.7 + vec2(uClock * 0.021, uClock * 0.013)), e1 = texture2D(uDetail, g / 1.3 - vec2(uClock * 0.034, -uClock * 0.02));
    vec2 rp = (e0.gb - 0.5) * 0.5 + (e1.gb - 0.5) * 0.35; float calm = 1.0 - smoothstep(0.05, 0.5, fp); vec3 X = normalize(T - up * dot(T, up)), Z = cross(up, X); vec3 n = top ? normalize(N + (X * rp.x + Z * rp.y) * 0.9 * calm) : N;
    float fr = 0.04 + 0.96 * pow(1.0 - clamp(-dot(V, n), 0.0, 1.0), 5.0); vec2 ti = abs(fract((g + rp * 0.4) / 0.5) - 0.5); float gr = clamp((0.47 - max(ti.x, ti.y)) / fp * 0.1 + 0.5, 0.0, 1.0);
    gAlb = mix(vec3(0.006, 0.02, 0.022), vec3(0.02, 0.07, 0.072), 0.5 * e1.r + 0.4 * gr * calm) * mix(0.8, 1.0, ao); gAlb += (top ? 0.07 : 0.0) * smoothstep(0.62, 0.8, e0.a * e1.a + 0.3 * e1.r) * calm; gSoft = 0.4; gN = n; gRo = 0.07; gRef = 0.0;
    vec3 r = reflect(V, n); gEmit += skyAt(vp, r) * 0.3183 * 2.2 * fr + uCLight * night * (fr * 0.22 * smoothstep(0.45, 0.62, e1.r) + vec3(0.3, 0.75, 0.8) * 0.02); return;
  }
  if (sk == 14) {
    // Striped cloth. Lit from behind it glows, and its hem is cut in scallops.
    bool wide = vI.z > vI.w; float s = top ? (wide ? vG.x : vG.y) : u, st = 0.42, m = clamp((abs(fract(s / st / 2.0) - 0.5) - 0.25) * 2.0 * st / fw.x + 0.5, 0.0, 1.0); m = mix(m, 0.5, smoothstep(0.4, 1.0, fw.x / st));
    if (!top && vF.z > 0.4 && H - vG.z > 0.1) { float c = abs(fract(s / st + 0.5) - 0.5) * 2.0; if (y - vG.z < (1.0 - sqrt(max(0.0, 1.0 - c * c))) * min(0.12, (H - vG.z) * 0.5) && fp < 0.08) discard; }
    vec2 q = top ? vG.xy : vec2(u, y); vec4 e = texture2D(uDetail, q / 1.9 + seed); vec3 pale = fract(seed * 9.0) < 0.7 ? vec3(0.72, 0.66, 0.54) : vT.rgb * 0.45; gAlb = mix(vT.rgb, pale, m) * (0.8 + 0.4 * e.r);
    gN = normalize(N + (T * (e.g - 0.5) + up * (e.b - 0.5)) * 0.35 * near); gRo = 0.92; float thru = max(0.0, -dot(N, uSunV)) + (dot(N, up) < -0.3 ? 0.35 * max(mu, 0.0) : 0.0);
    gEmit += gAlb * gAlb * gDay * 0.3 * thru + gAlb * uCLight * night * 0.12; return;
  }
  if (sk == 15) {
    // Planks along the longer way, each with its own grain.
    bool wide = vI.z > vI.w; vec2 q = top ? (wide ? vG.xy : vG.yx) : vF.z > (H - vG.z) * 0.5 ? vec2(u, y) : vec2(y, u); float w = 0.13; vec2 g = q / vec2(2.3, w); float row = floor(g.y); g.x += h1(vec2(row, 1.0), seed); float a = h1(vec2(floor(g.x), row), seed), f = fract(g.y), fx = fract(g.x);
    vec4 e = texture2D(uDetail, vec2(q.x / 2.6, q.y * 1.7) + a * 7.0); float sh = 1.0 - smoothstep(0.03, 0.12, fp), gap = 1.0 - band(f * w, 0.006, w - 0.006, fp + 0.002) * band(fx * 2.3, 0.004, 2.296, fp + 0.002);
    gAlb = vT.rgb * mix(0.9, (0.62 + 0.55 * a) * (0.6 + 0.8 * e.r) * (1.0 - 0.75 * gap), sh) * ao; gN = normalize(N + (T * (e.g - 0.5) + up * (e.b - 0.5)) * 0.35 * sh); gRo = 0.72; return;
  }
  if (sk == 18) {
    // Clipped hedge: leaves in clumps, dark between them, paler where the shears went last.
    vec2 q = top ? vG.xy : vec2(u + vG.x * 0.0, y); vec4 e0 = texture2D(uDetail, q / 1.1 + seed), e1 = texture2D(uDetail, q / 0.37 + seed * 3.0); float leaf = mix(0.5, e1.r * 0.6 + (1.0 - e1.a) * 0.4, near), tip = top ? 1.0 : smoothstep(vG.z, H, y);
    gAlb = mix(vec3(0.014, 0.03, 0.008), mix(vec3(0.06, 0.105, 0.022), vec3(0.13, 0.17, 0.04), e0.r * tip), clamp((leaf - 0.32) * 2.4, 0.0, 1.3) * (0.4 + 0.9 * e0.r)) * mix(vec3(1.0), vT.rgb / max(max(vT.r, vT.g), max(vT.b, 0.01)), 0.35) * (0.55 + 0.45 * tip); gN = normalize(N + (T * (e1.g - 0.5) + up * (e1.b - 0.5)) * 1.5 * near); gRo = 0.85;
    gEmit += gAlb * vec3(0.8, 1.0, 0.3) * gDay * 0.05; return;
  }
  if (sk == 6) {
    vec4 e = texture2D(uDetail, vG.xy / 4.0 + y * 0.2);
    gAlb = mix(vec3(0.028, 0.055, 0.016), vec3(0.075, 0.1, 0.03), e.r) * (0.5 + d2.r) * ao; gN = normalize(N + T * (d2.g - 0.5) * 1.6 + up * (d2.b - 0.5) * 1.2); gRo = 0.95; return;
  }
#endif
  if (top) {
    vec4 e0 = texture2D(uDetail, vG.xy / 13.0 + seed), e1 = texture2D(uDetail, vG.xy / 2.7);
    vec3 c = mix(vec3(0.16, 0.155, 0.15), vT.rgb, 0.45) * (0.45 + 0.8 * e0.r) * (0.75 + 0.5 * e1.r);
    vec2 in0 = vec2(vI.z, vI.w) - abs(vG.xy); float rim = min(in0.x, in0.y);
    if (sk == 10) c = mix(vec3(0.03, 0.055, 0.017), vec3(0.07, 0.095, 0.03), e1.r) * (0.6 + 0.8 * e0.r) * mix(1.0, 2.2, cbox(vec2(abs(e0.r - 0.5), 0.0), vec2(0.025, 1.0), vec2(0.03)));
    else if (sk < 5 && seed > 0.3) {
      // Skylights and hatches.
      vec2 s = vG.xy / 7.0, si = floor(s); float on = step(0.72, h1(si + 40.0, seed));
      float m = cbox((fract(s) - 0.5) * 7.0, vec2(1.5, 2.2), fw.xy + 0.02) * on * step(5.0, rim) * near;
      vec2 bar = abs(fract((fract(s) - 0.5) * 7.0 / vec2(0.75, 1.1)) - 0.5); c = mix(c, vec3(0.04), m); gEmit += hood() * m * night * 0.13 * (1.0 - 0.8 * step(0.45, max(bar.x, bar.y)));
    }
    if (sk != 10 && sk != 11) {
      // Pale sheet in strips, or gravel, or tar with puddles.
      float kind = fract(seed * 19.0), seam = 1.0 - band(fract(vG.x / 1.9) * 1.9, 0.03, 1.87, fw.x); if (kind < 0.4) c = mix(c, vec3(0.34, 0.33, 0.31) * (0.55 + 0.6 * e0.r) * (0.85 + 0.3 * e1.r), 0.7) * (1.0 - 0.35 * seam * near); else if (kind > 0.75) { float wet = smoothstep(0.6, 0.64, e0.r + 0.06 * e1.r); c = c * mix(0.6, 0.3, wet); gSoft = 1.0; if (wet > 0.5) { gAlb = c; gRo = 0.12; return; } }
    }
    c *= mix(0.6, 1.0, smoothstep(0.0, 2.5, rim));
    float rr = 0.9;
#if KIT == 1 || KIT == 2
    if ((sk < 4 || sk == 13) && gWard < 6.5 && fp < 9.0 && min(vI.z, vI.w) > 5.0) roofLife(vG.xy, vec2(vI.z, vI.w), seed, fp, night, c, gEmit, rr);
#endif
    gAlb = sk == 11 ? vT.rgb * (0.7 + 0.5 * e0.r) : c; gRo = sk == 11 ? 0.42 : rr; gMe = sk == 11 ? 0.75 : 0.0; return;
  }
  vec3 wall = vT.rgb * (0.78 + 0.44 * d0.r) * mix(1.0, 0.72 + 0.5 * d1.r, 0.8);
  float corner = vF.z - abs(u);
#if KIT == 7
  gAlb = wall * ao; return;
#elif KIT == 0
  if (sk == 5 || sk == 11) {
    float rib = sk == 11 ? 0.9 : 2.6; vec2 g = vec2(u / rib, y / (sk == 11 ? 3.2 : 2.6)), f = fract(g);
    float jn = max(cbox(vec2(f.x - 0.5, 0.0) * rib, vec2(rib * 0.5 - 0.03, 9.0), fw.xx), 0.0);
    wall *= 1.0 - 0.4 * (1.0 - jn) * near;
    if (sk == 11) { gN = normalize(N + T * cos(f.x * 6.2832) * 0.35 * near); gMe = 0.78; gRo = 0.3 + 0.35 * d1.r; wall *= mix(vec3(1.0), vec3(0.5, 0.62, 0.55), smoothstep(0.62, 0.8, d1.r) * 0.6); }
    if (sk == 5 && min(vF.z, H - max(vG.z, 0.0)) > 0.9) { wall = vT.rgb * (0.8 + 0.4 * d0.r); masonry(fract(seed * 11.0) < 0.6 ? 1 : 2, vec2(u, y), fw, seed, near, d0, d2, T, up, wall); wall *= 1.0 - 0.25 * smoothstep(0.55, 0.7, d1.r) * near; }
    // Obstruction lights on anything thin and high.
    float tip = max(1.0, fp * 1.3);
    if (H - vG.z > max(3.0, 7.0 * min(vI.z, vI.w)) && H > 30.0 && H - y < tip) gEmit += vec3(1.0, 0.06, 0.03) * mix(1.5, 7.0, night) * smoothstep(0.1, 0.9, sin(uClock * 2.6 + seed * 6.28)) * min(1.0, 3.0 / tip + 0.25);
    gAlb = wall * ao; return;
  }
  {
    vec2 s = vec2(u, y - vG.z) ; vec2 id = floor(s / vec2(0.42, 0.6)); float on = step(0.45, h1(id, seed)) * cbox(fract(s / vec2(0.42, 0.6)) - 0.5, vec2(0.36), vec2(fw / 0.5));
    on = mix(0.3, on, near) * step(0.35, corner);
    gAlb = vec3(0.03); gEmit = vT.rgb * (0.16 + 1.5 * on) * mix(0.8, 1.5, night); gRo = 0.3; return;
  }
#elif KIT == 3
  {
    // Grown glass: flat facets, light moving far inside, rooms like seeds.
    vec2 g = vec2(u, y) / vec2(3.4, 9.0); vec2 id = floor(g), f = fract(g); float tri = step(f.x + f.y, 1.0);
    float a = h1(id, seed + tri * 0.3), lod = clamp(log2(fp / 2.2), 0.0, 1.0);
    float grain = mix(0.7 + 0.6 * a, 1.0, lod);
    float ln = min(abs(f.x + f.y - 1.0) * 2.4, min(min(f.x, 1.0 - f.x) * 3.4, min(f.y, 1.0 - f.y) * 9.0)), crack = clamp((0.05 - ln) / fp + 0.4, 0.0, 1.0) * min(1.0, 0.35 / fp + 0.1);
    float deep = pow(0.5 + 0.5 * sin(y * 0.021 + seed * 40.0 + d0.r * 3.0 - uClock * 0.05), 3.0), rim = pow(1.0 - abs(dot(V, N)), 3.0);
    gAlb = mix(vT.rgb, vec3(0.5, 0.52, 0.6), 0.35) * 0.5 * grain * ao; gMe = 0.5; gRo = mix(0.27 + 0.12 * a, 0.36, lod);
    gN = normalize(N + (T * (a - 0.5) + up * (h1(id + 9.0, seed) - 0.5)) * 0.09 * (1.0 - lod));
    vec2 sg = vec2(u / 1.7, y / 3.6); float seeds = rooms(floor(sg), seed, mix(0.16, 0.04 + 0.36 * awake(false), night), max(0.0, log2(fp / 0.9))) * mix(cbox(fract(sg) - 0.5, vec2(0.27, 0.32), fw / vec2(1.7, 3.6)), 0.35, smoothstep(0.5, 1.5, fp));
    float face = max(-dot(V, N), 0.1); vec2 ray = vec2(dot(V, T), dot(V, up)) / face; float close_ = 1.0 - smoothstep(0.06, 0.25, fp);
#if SHOP
    if (vG.z < 3.0 && y - vG.z < 4.6 && vF.z > 1.9 && H > 12.0) {
      // Its foot is hollowed out for trade.
      float w = 0.0; vec3 glow = vec3(0.0), wall = gAlb; shopRow(u, y - vG.z, 4.6, floor(atan(vG.y, vG.x) * 0.955 + 6.0), seed, closed(night) * 0.7, fw, fp, dist, night, V, T, up, N, d0, d2, wall, w, glow);
      float F = 0.06 + 0.94 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0); gAlb = mix(wall * gShade * ao, vec3(0.02), w); gMe = 0.0; gRo = mix(0.62, 0.12, w); gRef = 1.0 - 0.9 * w; gSoft = 1.0 - w; gEmit = glow * (1.0 - 0.6 * F) + w * F * mirror(reflect(V, N), vp, u, y, seed, fp, dist, T, up, N, gDay); return;
    }
#endif
    // Flaws and milky veins at two depths, sliding past each other as you walk.
    vec2 uv = vec2(u, y); float v1 = texture2D(uDetail, (uv + ray * 0.7) / vec2(7.0, 15.0) + a).r, v2 = texture2D(uDetail, (uv + ray * 2.4) / vec2(12.0, 23.0) + a * 3.0).r, vein = 0.55 * smoothstep(0.05, 0.0, abs(v1 - 0.5)) * smoothstep(0.35, 0.6, v2) + 0.4 * smoothstep(0.1, 0.0, abs(v2 - 0.52)), cloud_ = smoothstep(0.45, 0.75, v2);
    gAlb *= 1.0 + close_ * (0.9 * vein + 0.7 * cloud_ - 0.35); gMe = 0.25;
    // Rooms are bubbles in it: round headed, set deep, a lamp in each.
    vec2 cp = (fract(sg) - 0.5) * vec2(1.7, 3.6), ch = vec2(0.5, 1.15); float inh = hole(cp, ch, 1.0, fw) * step(0.45, h1(floor(sg) + 70.0, seed)) * close_, deepIn = hole(cp + ray * 0.45, ch, 1.0, fw), home = rooms(floor(sg), seed, mix(0.35, awake(true), night), 0.0); vec2 lp = cp + ray * 1.3 - vec2(0.0, 0.45); float ld = length(lp);
    vec3 hd = hood(); hd *= hd; vec3 warm = mix(mix(uCLight, vec3(1.0, 0.66, 0.36), 0.55 + 0.4 * a), hd, 0.35 * night), in_ = warm * ((0.16 + 0.4 * exp(-ld * ld * 1.6)) * deepIn + 1.8 * disc(lp, 0.11, fp + 0.01)) + vec3(0.03, 0.025, 0.04); gAlb = mix(gAlb, mix(vT.rgb * 0.4 * ao, vec3(0.02), deepIn), inh); gMe = mix(gMe, 0.0, inh); seeds *= 1.0 - close_;
    float F = 0.1 + 0.9 * pow(1.0 - clamp(-dot(V, gN), 0.0, 1.0), 5.0);
    gEmit = hd * seeds * mix(0.1, 1.1, night) + uCLight * (crack * (0.04 + 0.3 * deep) + 0.07 * deep * grain + rim * 0.05 + close_ * vein * (0.02 + 0.16 * deep) * (1.0 - inh)) * mix(0.1, 1.0, night) + inh * in_ * (0.25 + 0.75 * home) * mix(0.5, 1.0, night);
    gEmit += F * mix(vec3(1.0), vT.rgb * 1.5 + 0.2, 0.5) * mirror(reflect(V, gN), vp, u, y, seed, fp, dist, T, up, N, gDay); gRef = 0.15; return;
  }

#else
  // Everything with windows. Storey, bay, opening, panes to a room, share of rooms lit.
  float s1 = fract(seed * 7.31), s2 = fract(seed * 13.7), s3 = fract(seed * 29.3), base = max(vG.z, 0.0), ys = y - base, HS = H - base;
  const bool mason = KIT == 1; bool foot = vG.z <= 0.0 || sk == 12;
  float side = sides == 4.0 ? (abs(vG.x) * vI.w > abs(vG.y) * vI.z ? (vG.x > 0.0 ? 1.0 : 2.0) : (vG.y > 0.0 ? 3.0 : 4.0)) : 0.0;
  float fh = 3.65, bw = 2.9 + 1.1 * s2, share = 0.34, glassy = 0.05, SH = mason ? 4.9 : 0.0; vec2 op = vec2(0.46, 0.54); float per = 1.0, arch = 0.0, pair = 0.0;
  if (sk == 1) { fh = 3.9; bw = 3.0; op = vec2(0.96, 0.5); per = 2.0; share = 0.42; glassy = 0.3; SH = 3.9; }
  if (sk == 2) { fh = HS / max(1.0, floor(HS / 4.0 + 0.5)); bw = 1.5 + 0.5 * s2; op = vec2(0.93, 0.8); per = 3.0; share = 0.36; glassy = 0.5; SH = fh * 1.0; }
  if (sk == 3) { fh = HS / max(1.0, floor(HS / 4.6 + 0.5)); bw = 4.4; op = vec2(0.34, 0.3); share = 0.3; SH = fh; }
  if (sk == 10) { fh = HS / max(1.0, floor(HS / 4.4 + 0.5)); bw = 2.6; op = vec2(0.9, 0.62); per = 2.0; share = 0.4; glassy = 0.2; SH = fh; }
  if (sk == 12 && HS < 7.0) SH = HS;
  // Bays fill each side exactly, so no window is cut by a corner.
  float run = sides == 4.0 ? 2.0 * (side < 2.5 ? vI.w : vI.z) : sides < 12.0 ? 2.0 * tan(3.14159 / sides) * min(vI.z, vI.w) : 0.0, half_ = vF.z > 900.0 ? 0.0 : vF.z, bays = max(1.0, floor((run - 0.8) / bw + 0.5)), inset = run > 0.0 ? 0.4 * half_ * 2.0 / run : 0.0;
  if (run > 0.0) bw = 2.0 * (half_ - inset) / bays;
  bool office = !mason && sk != 10 && gWard < 3.5; share = mix(share, awake(!office), night) * (sk == 3 ? 0.8 : 1.0); share *= 0.5 + s1;
#if SHOP
  bool street = foot && ys < SH;
#else
  const bool street = false;
#endif
  vec2 g = vec2((u + half_ - inset) / bw, (ys - SH) / fh + 1.0), id = floor(g), f = fract(g) - 0.5; vec2 wpx = fw / vec2(bw, fh);
  float show = 1.0 - smoothstep(0.35, 1.1, max(wpx.x, wpx.y * 0.8)), rows = floor((HS - 0.95 - SH) / fh + 1.02);
  bool ended = mason && id.y >= rows;
  // The shape of its windows: plain, arched, paired, tall with shutters, wide, or arched pairs.
  float kind = mason ? floor(s2 * 5.99) : -1.0, nobile = mason && id.y < 1.5 ? 1.0 : 0.0; vec2 hs = op * 0.5 * vec2(bw, fh), pm = f * vec2(bw, fh);
  if (mason) {
    hs = vec2(0.62, 1.0); pm.y -= 0.12;
    if (kind == 1.0) { arch = 1.0; hs = vec2(0.66, 1.12); }
    if (kind == 2.0) { pair = 0.62; hs = vec2(0.44, 1.0); }
    if (kind == 3.0) { hs = vec2(0.56, 1.24); pm.y += 0.14; }
    if (kind == 4.0) hs = vec2(min(1.15, bw * 0.36), 0.92);
    if (kind == 5.0) { arch = 1.0; pair = 0.56; hs = vec2(0.43, 1.1); }
    // Bays bricked up or left blank here and there, the same all the way up.
    if (h1(vec2(id.x + 9.0, side), seed) < 0.07) hs.x = 0.0;
  } else pm.y -= 0.04 * fh;
  float pick_ = pair > 0.0 ? sign(pm.x) : 1.0; vec2 pw = vec2(pm.x - pick_ * pair, pm.y);
  // Plant floors: a louvred belt every so often on anything tall.
  float belt = H > 70.0 ? step(0.5 + mod(floor(seed * 90.0), 7.0), mod(id.y, 17.0)) * step(mod(id.y, 17.0), 1.5 + mod(floor(seed * 90.0), 7.0)) : 0.0;
  float blank = sk == 3 ? step(0.42, h1(floor(id / 2.0) + 3.0, seed + side)) : 0.0;
  float solid = max(max(belt, blank), max(mason ? 0.0 : step(corner, 0.4), max(step(H - y, sk == 2 ? 0.3 : 0.9), ended ? 1.0 : 0.0))), keep = 1.0 - solid;
  float pane = hole(pw, hs, arch, fw), mean = mason ? hs.x * hs.y * 4.0 * (pair > 0.0 ? 2.0 : 1.0) * (1.0 - 0.11 * arch) / (bw * fh) : op.x * op.y, close_ = (1.0 - smoothstep(0.05, 0.14, fp)) * keep * step(0.01, hs.x);
  if (street) { pane = 0.0; mean = 0.0; close_ = 0.0; }
  float win = mix(mean, pane, show) * keep;
  float facing = max(-dot(V, N), 0.08); vec2 ray = vec2(dot(V, T), dot(V, up)) / facing, sun = vec2(dot(uSunV, T), dot(uSunV, up)) / max(dot(uSunV, N), 0.12); float lit0 = step(0.0, dot(uSunV, N));

  // The wall itself.
  bool red = sk == 13 || (sk != 1 && sk != 3 && vT.r > 2.3 * vT.g); int m = red ? 4 : sk == 0 || sk == 12 ? (s3 < 0.36 ? 1 : s3 < 0.68 ? 0 : s3 < 0.86 ? 3 : 2) : sk == 1 ? (s3 < 0.6 ? 2 : 3) : -1; vec3 pale = red ? mix(vec3(0.46, 0.4, 0.31), wall, 0.12) : wall * 1.28;
  if (sk == 0 || sk == 13 || sk == 1 || sk == 12) {
    // Dressed stone at the foot and on the corners of the better houses.
    float quoin = mason && s1 > 0.4 && vF.z < 900.0 ? 1.0 - step(0.42 + 0.22 * step(0.5, fract(ys / 1.04)), corner) : 0.0; bool dressed = foot && ys < (red && s1 > 0.5 ? SH : 0.7) && mason;
    if (quoin > 0.5 || dressed) { wall = pale * 0.92; masonry(1, vec2(u, ys), fw, seed, near, d0, d2, T, up, wall); } else masonry(m, vec2(u, ys), fw, seed, near, d0, d2, T, up, wall);
  }
  // Rain leaves long streaks from every ledge, and the street its grime.
  float streak = texture2D(uDetail, vec2(u / 6.1, y / 47.0) + seed * 5.0).r * 0.6 + 0.4 * d1.r; wall *= 1.0 - 0.22 * smoothstep(0.5, 0.66, streak) * near;
  float under = smoothstep(-hs.y - 1.5, -hs.y, pw.y) * step(pw.y, -hs.y) * band(abs(pw.x), -1.0, hs.x + 0.1, 0.15 + fw.x); wall *= 1.0 - 0.4 * under * smoothstep(0.35, 0.65, streak) * show * keep * (street ? 0.0 : 1.0);
  wall *= mix(1.0, 0.62 + 0.5 * d0.r, smoothstep(6.0, 0.0, ab)) * mix(1.0, 0.72, smoothstep(0.5, 0.0, ab + (d2.r - 0.5) * 0.5) * near);
  float veil = 0.0; vec3 cloth = vec3(0.0);
  if (mason && !street) {
    float w = fw.x + 0.004, wide = hs.x + 0.17, ex = abs(pw.x), yb = pw.y + hs.y, yt = pw.y - hs.y;
    // Surround, sill and head, standing proud: each throws a shadow the way the sun says.
    float rim = max(hole(pw, hs + 0.15, arch, fw) - pane, 0.0) * step(0.25, s1), sill = cbox(pw + vec2(0.0, hs.y + 0.09), vec2(wide + 0.08, 0.075), fw), head = (1.0 - arch) * step(0.5, fract(seed * 41.0)) * cbox(pw - vec2(0.0, hs.y + 0.27), vec2(wide + 0.1, 0.09), fw), key = arch * band(ex, -1.0, 0.1, w) * band(yt, -0.03, 0.26, w);
    float drop = clamp(sun.y * 0.13, 0.05, 0.5), shs = band(ex, -1.0, wide + 0.06, w) * band(yb, -0.165 - drop, -0.165, w * 2.0), shh = step(0.001, head + step(0.5, fract(seed * 41.0)) * (1.0 - arch)) * band(ex, -1.0, wide + 0.08, w) * band(yt, 0.18 - drop, 0.18, w * 2.0);
    float up_ = max(sill, max(head, key)) * close_; wall = mix(wall, pale * (0.9 + 0.25 * d2.r), max(rim * 0.85, up_) * close_); gN = normalize(gN + up * 0.5 * max(sill, head) * close_ * smoothstep(-0.02, 0.05, max(yb + 0.09, -1.0) * step(yb, 0.1) + step(0.1, yb) * (yt - 0.27)));
    float dark = max(shs, shh) * (1.0 - up_) * close_; gSun *= 1.0 - 0.75 * dark; wall *= 1.0 - 0.3 * dark;
    // Shutters, some closed on the heat.
    if (kind == 3.0 || (kind == 0.0 && s1 < 0.5)) {
      float shut = step(0.86, h1(id + vec2(side * 64.0, 3.0), seed)), sw = shut > 0.5 ? hs.x : 0.46, at = shut > 0.5 ? 0.0 : hs.x + 0.12 + sw * 0.5, sx = shut > 0.5 ? ex : ex - at, on = band(abs(sx), -1.0, shut > 0.5 ? sw : sw * 0.5, w) * band(abs(pw.y), -1.0, hs.y, fw.y) * keep, sl = fract(pw.y / 0.085), fs = 1.0 - smoothstep(0.02, 0.06, fw.y);
      vec3 c = paint(s3 * 3.0 + 0.08 * step(0.8, h1(id + 5.0, seed))) * (0.8 + 0.3 * s2) * (0.8 + 0.4 * d2.r); float frame = 1.0 - cbox(vec2(shut > 0.5 ? abs(sx) - sw * 0.5 : sx, abs(pw.y) - hs.y * 0.5), vec2(sw * 0.5 - 0.05, hs.y * 0.5 - 0.05), fw);
      wall = mix(wall, c * mix(1.0 + (sl - 0.5) * 0.9 * fs, 1.1, frame), on * show); gN = normalize(gN + up * (sl - 0.5) * 0.8 * fs * on * (1.0 - frame)); win *= 1.0 - on * shut;
    }
    // String courses at each floor of some, little brackets under the cornice of others.
    float floor_ = band(f.y * fh + fh * 0.5, 0.0, 0.16, fw.y), dr = band(f.y * fh + fh * 0.5, -1.0, 0.0, fw.y); if (fract(seed * 53.0) > 0.45) { wall = mix(wall, pale, floor_ * near * (1.0 - pane)); float under_ = band(f.y * fh - fh * 0.5, -0.18, 0.0, fw.y + 0.05); gSun *= 1.0 - 0.6 * under_ * near; wall *= 1.0 - 0.25 * under_ * near; }
    float br = H - y; if (br < 1.35 && vG.z <= 0.0) { float dent = band(br, 0.78, 1.12, fw.y) * band(abs(fract(u / 0.42) - 0.5) * 0.42, -1.0, 0.12, fw.x); wall = mix(wall * (1.0 - 0.35 * smoothstep(1.35, 0.8, br) * near), pale, dent * near); }
    // Coolers bolted under a window, dripping.
    if (close_ > 0.0 && h1(id + vec2(side * 64.0, 21.0), seed) < 0.16 * step(0.35, s3)) { vec2 q = pw + vec2(-0.15, hs.y + 0.52); float box = cbox(q, vec2(0.42, 0.28), fw), fan = disc(q - vec2(0.08, 0.0), 0.22, fw.x); wall = mix(wall * (1.0 - 0.45 * cbox(q + vec2(0.0, 0.38), vec2(0.4, 0.14), vec2(0.12)) * close_), vec3(0.42, 0.41, 0.38) * (0.85 + 0.3 * d2.r) * (1.0 - fan * (0.55 + 0.3 * step(0.5, fract(length(q - vec2(0.08, 0.0)) * 18.0)))), box * close_); }
  }
#if KIT == 2
  if (sk == 1) {
    // Ribbon: bands of panel or ribbed sheet between strips of glass.
    if (s3 > 0.6) { float rb = fract(u / 0.3) - 0.5, r1 = (1.0 - smoothstep(0.06, 0.2, fw.x)) * (1.0 - pane); gN = normalize(gN + T * sin(rb * 6.2832) * 0.5 * r1); wall *= 1.0 - 0.3 * band(abs(rb), 0.4, 0.6, fw.x / 0.3) * r1; }
    float lip = band(f.y * fh, -op.y * 0.5 * fh + 0.04 * fh - 0.1, -op.y * 0.5 * fh + 0.04 * fh, fw.y); wall *= 1.0 + 0.5 * lip * near;
  }
  if (sk == 2 && !street) {
    // Curtain wall: opaque glass across each floor, caps on the mullions, and on some deep fins.
    float cap = band(abs(abs(f.x) - 0.5) * bw, -1.0, 0.035, fw.x), sp = band(f.y * fh, -0.6 * fh, -0.5 * fh + 0.62, fw.y); win *= 1.0 - cap * near; wall = mix(wall * 0.8, vec3(0.09, 0.1, 0.11) + 0.35 * wall, sp * (1.0 - cap)); gRo = mix(0.45, 0.2, sp * (1.0 - cap)); gMe = 0.35; 
    if (s3 > 0.55) { float D = 0.38, x0 = f.x > 0.0 ? 0.5 : -0.5, xx = (f.x - x0) * bw, e = ray.x * D, fin = max(band(xx, min(0.0, e) - 0.04, max(0.0, e) + 0.04, fw.x), 0.0); fin *= 1.0 - smoothstep(0.1, 0.35, fw.x); vec3 fc = mix(vec3(0.5), wall * 1.6, 0.5); wall = mix(wall, fc * (0.62 + 0.38 * band(abs(xx - e), -1.0, 0.045, fw.x)), fin); win *= 1.0 - fin; gRo = mix(gRo, 0.5, fin); }
  }
  if (sk == 3) {
    float rust = smoothstep(0.45, 0.75, d1.r * 0.6 + d0.r * 0.5); wall = mix(wall, vec3(0.19, 0.075, 0.03) * (0.5 + d2.r), rust * 0.75);
    // Plates of different makes, bolted on edge to edge.
    vec2 pl = vec2(u / 2.9, ys / 2.3) + vec2(0.37 * floor(ys / 2.3), 0.0), pi_ = floor(pl), pf = (fract(pl) - 0.5) * vec2(2.9, 2.3); float a = h1(pi_, seed + 0.2 + side * 0.01), b = h1(pi_ + 31.0, seed), seam = (1.0 - cbox(pf, vec2(1.435, 1.135), fw)) * near;
    wall *= mix(1.0, 0.6 + 0.7 * a, 0.8); wall = mix(wall, vec3(dot(wall, vec3(0.3, 0.55, 0.15))), 0.4 * a); wall = mix(wall, mix(wall, paint(b) * 0.8, 0.7), step(0.84, a)); wall *= 1.0 - 0.6 * seam; vec2 bo = abs(fract(pf / 0.36) - 0.5) * 0.36; float edge = max(abs(pf.x) - 1.3, abs(pf.y) - 1.0); wall *= 1.0 + 0.8 * disc(vec2(length(bo) - 0.0, 0.0), 0.022, fw.x) * step(0.03, edge) * step(edge, 0.12) * (1.0 - smoothstep(0.01, 0.03, fp));
    if (a > 0.96 && abs(pf.y) < 0.32) wall = mix(wall, mix(vec3(0.5, 0.33, 0.03), vec3(0.02), step(0.5, fract((pf.x + pf.y) / 0.7))) * (0.6 + 0.6 * d2.r), near * 0.8);
    gN = normalize(N + T * sin(u * 14.0) * 0.32 * step(0.4, b) * (1.0 - smoothstep(0.08, 0.25, fw.x)) * (1.0 - pane)); gRo = 0.62 + 0.3 * rust; gMe = 0.25 * (1.0 - rust);
    // Pipes up the wall, throwing shadows.
    float px = u / 7.3 + s2, pd = (fract(px) - 0.5) * 7.3, po = step(0.5, h1(vec2(floor(px), side), seed)), pr = 0.13, pp = po * band(abs(pd), -1.0, pr, fw.x) * (1.0 - smoothstep(0.1, 0.3, fw.x)); gSun *= 1.0 - 0.7 * po * band(pd + sun.x * 0.25, -pr, pr, fw.x) * (1.0 - pp) * near * lit0; wall = mix(wall, vec3(0.2, 0.17, 0.15) * (0.7 + 0.6 * d2.r) * (1.0 + 0.5 * band(fract(ys / 3.1) * 3.1, 0.0, 0.14, fw.y)), pp); gN = normalize(gN + T * clamp(pd / pr, -1.0, 1.0) * 1.4 * pp); win *= 1.0 - pp;
  }
  if (sk == 10) {
    float planter = cbox(f - vec2(0.0, -0.42), vec2(0.6, 0.1 + 0.07 * d2.r), wpx);
    vec3 leaf = mix(vec3(0.03, 0.06, 0.016), vec3(0.1, 0.14, 0.035), d2.r) * (0.6 + 0.8 * d0.r);
    // Vines let down from the ledge above.
    float vine = smoothstep(0.52, 0.6, texture2D(uDetail, vec2(u / 2.3, y / 9.0) + seed).r + 0.12 * (f.y - 0.3) + 0.1 * (d2.r - 0.5)) * near;
    float lush = smoothstep(0.35, 0.6, d0.r + 0.12); planter = max(planter, vine * 0.9); wall = mix(wall, leaf, mix(0.3, planter, show) * max(lush, vine)); win *= 1.0 - 0.85 * planter * max(lush, vine) * show; gN = normalize(gN + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 1.3 * planter * near);
  }
#endif
  wall = mix(wall, vec3(0.045), belt * (0.6 + 0.4 * step(0.5, fract(y * 2.2))) * 0.8);

  vec3 glowIn = vec3(0.0); float shopWin = 0.0;
#if SHOP
  if (street) { shopRow(u, ys, SH, side, seed, sk == 3 ? 0.25 + 0.6 * closed(night) : closed(night), fw, fp, dist, night, V, T, up, N, d0, d2, wall, shopWin, glowIn); win = shopWin; wall *= gShade; glassy = 0.05; hs = vec2(9.0); pw = vec2(0.0); }
#endif

  // Rooms.
  vec2 rid = vec2(floor(id.x / per) + side * 64.0, id.y); float lod = max(0.0, log2(max(fw.x / (bw * per), fw.y / fh) * 1.5));
  float busy = 0.55 + 0.9 * h1(vec2(floor(id.y / 3.0), 5.0), seed); float lit = rooms(rid, seed, clamp(share * busy, 0.02, 0.95), min(lod, 7.0));
  float hue = lod < 1.0 ? h1(rid + 77.0, seed) : 0.5; vec3 lc = mix(mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.86, 0.66), hue), mix(vec3(0.95, 0.97, 1.0), uCLight, 0.3), step(0.72, fract(seed * 5.1) + (hue - 0.5) * 0.12));
  // One room in a dozen by coloured light, or the flicker of a screen.
  if (lod < 1.0) { float odd = h1(rid + 91.0, seed); lc = mix(lc, odd < 0.04 ? paint(hue) * 1.5 : vec3(0.42, 0.6, 1.0) * (0.75 + 0.25 * sin(uClock * (2.0 + hue) + sin(uClock * 5.3 + hue * 9.0) * 1.5)), step(odd, 0.09) * (1.0 - lod)); }
  // Each quarter burns its own sort of lamp, which is most of what you see of it from the air.
  lc = mix(lc, hood() * (0.75 + 0.35 * hue), mix(0.35, 0.9, smoothstep(200.0, 1200.0, dist))); lc = mix(lc, pow(lc, vec3(mix(1.4, 2.5, smoothstep(250.0, 1300.0, dist)))), night);
  lit *= 0.45 + 0.85 * (lod < 1.0 ? h1(rid + 53.0, seed) : 0.5);
  if (lod < 2.0 && night > 0.0 && !street) {
    // The stairs are always lit, top to bottom; in offices one floor is, and the cleaners take it with them.
    float on = mason ? (H > 9.0 ? step(abs(id.x - floor(bays * fract(seed * 71.0 + side * 0.37))), 0.1) : 0.0) : office ? step(abs(id.y - floor(fract(uLate * 1.7 + s3) * rows)), 0.1) : 0.0; on *= 1.0 - smoothstep(1.0, 2.0, lod);
    lit = mix(lit, 0.62, on * night); lc = mix(lc, mason ? vec3(0.9, 1.0, 0.78) : vec3(0.9, 0.96, 1.0), on * 0.7);
  }
  vec3 room = lc * 0.34, dayRoom = vec3(0.012);
  vec3 frameC = mason ? (fract(seed * 61.0) < 0.55 ? vec3(0.55, 0.52, 0.46) : paint(s1 + 0.3) * 0.7) : vec3(0.07);
  if (!street && fp < 0.3 && dist < 320.0 && win > 0.001) {
    // The pane sits back in the wall, so its reveal shows from the side and shades it.
    float R = mason ? 0.24 : 0.07; vec2 pg = pw + ray * R; float seen = mason ? hole(pg, hs, arch, fw) : 1.0, rev = mason ? win * (1.0 - seen) * close_ : 0.0;
    if (mason) { wall = mix(wall, pale * 0.62, step(0.001, rev)); win = mix(win, win * seen, close_); gSun *= 1.0 - win * close_ * (1.0 - hole(pg + sun * R, hs, arch, fw + 0.02)); }
    // Look in: a box behind every pane, with walls, a lamp, somebody home.
    vec3 sz = vec3(bw * per, fh, 5.0), rp = vec3((g.x / per - floor(id.x / per)) * sz.x, (f.y + 0.5) * fh, 0.0), rd = vec3(dot(V, T), dot(V, up), max(-dot(V, N), 0.02));
    vec3 tt = vec3((step(0.0, rd.x) * sz.x - rp.x) / (abs(rd.x) < 1e-3 ? (rd.x < 0.0 ? -1e-3 : 1e-3) : rd.x), (step(0.0, rd.y) * sz.y - rp.y) / (abs(rd.y) < 1e-3 ? (rd.y < 0.0 ? -1e-3 : 1e-3) : rd.y), sz.z / rd.z);
    float t = min(tt.x, min(tt.y, tt.z)); vec3 hp = rp + rd * t; float r1 = h1(rid + 11.0, seed), r2 = h1(rid + 23.0, seed), sw = fp * 1.5 + 0.01;
    vec3 c = step(0.55, r2) > 0.5 ? mix(vec3(0.4), paint(r1), 0.5) : vec3(0.56, 0.5, 0.42);
    if (t == tt.y) c = rd.y > 0.0 ? vec3(0.7) + 3.0 * cbox(hp.xz / sz.xz - 0.5, vec2(0.16, 0.1), vec2(0.03)) * step(0.4, r1) : vec3(0.2, 0.15, 0.11);
    else { vec2 q = t == tt.z ? hp.xy : hp.zy; float tall = 0.7 + 1.4 * h1(vec2(floor(q.x / 0.9), rid.y), seed + r1); c = mix(c, mix(vec3(0.15, 0.1, 0.07), paint(h1(floor(q / vec2(0.18, 0.4)), seed)) * 0.6, step(0.25, fract(q.y / 0.4)) * step(1.5, tall)), step(q.y, tall) * step(0.35, r2)); c = mix(c, paint(r1 + 0.2) * 0.8, cbox(q - vec2(1.2 + r1, 1.8), vec2(0.4, 0.28), vec2(0.02))); }
    c *= 0.4 + 0.8 * exp(-0.12 * dot(hp - vec3(sz.x * 0.5, fh, 2.0), hp - vec3(sz.x * 0.5, fh, 2.0)));
    float z = 1.7; if (z < t * rd.z) { vec2 q = (rp + rd * (z / rd.z)).xy; vec2 lp = q - vec2(sz.x * (0.25 + 0.5 * r1), 2.35 + 0.2 * r2); float ld = length(lp); c = mix(c, vec3(0.05), max(person(q - vec2(sz.x * (0.3 + 0.4 * r2), 0.0), sw) * step(0.72, r1) * 0.92, band(abs(lp.x), -1.0, 0.01, sw) * step(0.0, lp.y) * step(r2, 0.7))); c += (2.2 * disc(lp, 0.15, sw) + 0.25 * exp(-ld * ld * 3.0)) * step(r2, 0.7); }
    room = mix(room, lc * c * 1.15, smoothstep(0.3, 0.12, fp)); dayRoom = c * 0.03;
    // Curtains, blinds and things on the sill hang at the glass, and catch daylight.
    float k1 = h1(id + vec2(31.0 + side * 64.0, 0.0), seed), k2 = h1(id + vec2(47.0 + side * 64.0, 0.0), seed); vec2 q = pg / hs; float ex = abs(q.x);
    if (k1 < 0.42) { float drawn = 0.28 + 0.75 * k2 * k2, fold = 0.84 + 0.16 * sin(pg.x * 38.0 + q.y * 1.5); veil = band((ex - (1.0 - drawn)) * hs.x, 0.0, 99.0, sw); cloth = mix(vec3(0.6, 0.55, 0.47), paint(k2 * 5.0 + s1) * 0.8, step(0.72, k2)) * fold; }
    else if (k1 < 0.62) { veil = band(pg.y, hs.y * (0.9 - 1.5 * k2), 99.0, sw); cloth = vec3(0.56, 0.53, 0.46) * mix(0.85, 0.6 + 0.5 * fract(pg.y / 0.06), 1.0 - smoothstep(0.015, 0.04, fp)); }
    else if (k1 < 0.74 && mason) { veil = disc((pg - vec2((k2 - 0.5) * hs.x, -hs.y + 0.22)) + (d2.gb - 0.5) * 0.4, 0.2, sw); cloth = vec3(0.05, 0.1, 0.025) * (0.5 + 1.2 * d2.r); }
    if (!mason) veil *= step(k1, 0.62) * 0.85;
    veil *= smoothstep(0.3, 0.15, fp); room = mix(room, lc * cloth * 0.8, veil); dayRoom = mix(dayRoom, cloth * 0.09, veil);
    // Sashes: two over two, small panes over one, or a single light with a transom.
    if (mason) { float w = fw.x, sty = floor(fract(seed * 37.0) * 3.0), bars = 1.0 - hole(pg, hs - 0.06, arch, fw); bars = max(bars, band(abs(pg.y - (sty == 2.0 ? hs.y * 0.42 : 0.0)), -1.0, 0.028, w)); if (sty != 2.0 || kind == 4.0) bars = max(bars, band(abs(kind == 4.0 ? abs(pg.x) - hs.x * 0.45 : pg.x), -1.0, 0.022, w)); if (sty == 1.0 && pg.y > 0.0) bars = max(bars, max(band(abs(abs(pg.x) - hs.x * 0.5), -1.0, 0.012, w), band(abs(pg.y - hs.y * 0.5), -1.0, 0.012, w))); bars *= win * close_; wall = mix(wall, frameC, step(0.001, bars) * (1.0 - step(0.001, rev))); win -= bars * win; }
  }
  // Glass: dark by itself, all of it in what it mirrors and what is behind it.
  vec3 tint = mix(vec3(0.7, 0.85, 0.9), vT.rgb * 1.6, 0.35); float wob = win * show;
  vec3 gn = normalize(N + (T * (h1(id + 61.0, seed) - 0.5) + up * (h1(id + 67.0, seed) - 0.5) + (T * (d0.g - 0.5) + up * (d0.b - 0.5)) * 0.6) * 0.03 * wob); float cosv = clamp(-dot(V, gn), 0.0, 1.0), F = mix(0.055, 0.34, glassy) + (1.0 - mix(0.055, 0.34, glassy)) * pow(1.0 - cosv, 5.0);
  gAlb = mix(wall * ao, mix(vec3(0.018, 0.022, 0.024) + 0.05 * glassy * tint, cloth * 0.55, veil), win);
  gMe = mix(gMe, 0.0, win); gRo = mix(gRo, mix(0.09, 0.26, smoothstep(0.2, 3.0, fp)), win); gRef = 1.0 - 0.9 * win; gN = normalize(mix(gN, gn, win));
  gEmit += win * F * mix(vec3(1.0), tint * 1.25, glassy) * mirror(reflect(V, gn), vp, u, y, seed, fp, dist, T, up, N, gDay);
  if (street) gEmit += glowIn * (1.0 - 0.6 * F);
  else gEmit += win * (1.0 - F) * (room * lit * mix(0.09, 1.0, night) + dayRoom * (gDay + skyAt(vp, N))) * mix(1.0, 2.6, smoothstep(4000.0, 26000.0, dist));
  // Towers have metal round the top, and after dark they are lit from every ledge, up their corners or in rings; the light is the quarter's own.
  if (H > 64.0 && !street) {
    float how = fract(seed * 83.0), big = smoothstep(64.0, 150.0, H), rim = H - y, band = clamp(H * 0.035, 3.0, 26.0);
    if (how > 0.4 && vF.z > 4.0) { float on = smoothstep(band + fp, band - fp, rim) * big * (1.0 - win * 0.7); gAlb = mix(gAlb, (fract(how * 7.0) < 0.55 ? vec3(0.26, 0.15, 0.075) : vec3(0.42, 0.3, 0.12)) * ao, on * 0.8); gMe = mix(gMe, 0.6, on); gRo = mix(gRo, 0.38, on); }
    if (night > 0.0) {
      vec3 own = mix(hood(), vec3(1.0, 0.84, 0.6), 0.35), e = vec3(0.0);
      // A wash of light from the foot of each tier, and what is left of it at the top.
      if (how < 0.62) e += wall * own * (1.0 - win) * (vG.z > 6.0 ? 2.1 * exp(-(y - vG.z) / (7.0 + 0.05 * H)) : 0.0) + wall * own * (1.0 - win) * 1.1 * exp(-rim / (band * 0.9));
      if (sides == 4.0 && how > 0.3 && how < 0.56) { float w = max(0.45, fp * 0.8); e += own * smoothstep(w, 0.0, corner) * (0.45 / w) * 2.4; }
      if (how > 0.78) { float every = fh * (6.0 + floor(fract(seed * 19.0) * 9.0)), w = max(0.5, fp * 0.8), d = abs(fract((y - vG.z) / every) - 0.5) * every; e += own * smoothstep(w, 0.0, every * 0.5 - d) * (0.5 / w) * 1.3; }
      if (s2 > 0.5 && vF.z > 4.0) { float w = max(1.4 + 0.003 * H, fp); e += mix(own, uCLight, 0.3) * smoothstep(w, 0.0, abs(rim - 1.4)) * min(1.0, (1.4 + 0.003 * H) / fp) * 2.0; }
      gEmit += e * big * night;
    }
  }
  gSoft = 1.0 - win; gWin = street ? 0.0 : win;
#endif
#endif
#endif
}
void citySkin(vec3 vp, vec3 N) {
  gDay = vec3(0.0); gWin = 0.0; bool hurt = vCut.w < 0.5;
#if RUIN
  if (hurt && ruined(vp, N)) return;
#endif
  skinBody(vp, N);
#if RUIN
  if (hurt) charred();
#endif
  // Light thrown back by the street and the walls across it: warm, and most on faces turned from the sun.
  gEmit += gAlb * gDay * vec3(1.06, 1.0, 0.9) * (0.035 + 0.05 * clamp(-dot(gN, uSunV), 0.0, 1.0)) * (1.0 - gMe) * gSoft;
  // Street lamps on whatever stands low, in pools along the walls.
  float mu = dot(normalize(vp - uPC), uSunV), night = 1.0 - smoothstep(-0.05, 0.12, mu); if (night > 0.0) gEmit += gAlb * mix(mix(vec3(1.0, 0.6, 0.27), uCLight, 0.35), TRADE[gTown], gWard > 1.5 && gWard < 2.5 ? 0.6 : 0.2) * night * 0.36 * exp(-max(vF.y, 0.0) / 6.0) * mix(0.55, 0.25 + 0.75 * pow(0.5 + 0.5 * cos(vF.x * 0.2732), 2.0), 1.0 - smoothstep(300.0, 900.0, length(vp))) * gSoft;
}
`;

export interface KitUniforms { uClock: { value: number }; /** 0 at dusk, 1 at dawn, where the player is. */ uLate?: { value: number }; uCLight: { value: THREE.Color }; uDetail: { value: THREE.Texture } }

/**
 * What a prism is made of, as far as its shader goes. One shader for every wall in the galaxy took Windows a minute and a half to put together, and the
 * browser gave the graphics card up for dead before that. So there is a small one for each family of skins, and shops only for walls with a foot in the street.
 */
export const enum Made { Plain, Stone, Modern, Glass, Folk, Civic, Kin, Bare, ShopStone, ShopModern, ShopGlass }
export const MADES = 11;
export const madeOf = (skin: number, foot: number): number => {
  if (skin >= 40) return Made.Kin; if (skin >= 30) return Made.Civic; if (skin >= 20) return Made.Folk;
  if (skin === 0 || skin === 13) return foot <= 0 ? Made.ShopStone : Made.Stone;
  if (skin === 12) return Made.ShopStone;
  if (skin === 4) return foot < 3 ? Made.ShopGlass : Made.Glass;
  if (skin === 1 || skin === 2 || skin === 3 || skin === 10) return foot <= 0 ? Made.ShopModern : Made.Modern;
  return Made.Plain;
};

/** The city's materials, made as they are asked for. */
export class CityStuff {
  readonly depth = new THREE.MeshDepthMaterial();
  private mats: (THREE.MeshStandardMaterial | undefined)[] = [];
  private u: Record<string, THREE.IUniform>;
  /** `near` and `far` are where things start and finish shrinking away. `ruin` is for prisms that carry damage. */
  constructor(private lit: LitUniforms, kit: KitUniforms, near: number, far: number, private side: THREE.Side, grow = false, fine = 0, private ruin = false) {
    const u = this.u = { uLate: { value: 0 }, ...kit, uReach: { value: new THREE.Vector2(near, far) }, uGrow: { value: grow ? 1 : 0 }, uFine: { value: fine } };
    this.depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', 'cityVert(); vec3 transformed = cvP;');
    };
    this.depth.customProgramCacheKey = () => 'city-depth';
  }
  of(made: number): THREE.MeshStandardMaterial {
    const old = this.mats[made]; if (old) return old;
    const shop = made >= Made.ShopStone, mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: this.side }), this.lit, {
      key: 'city', uniforms: this.u, vertPars: VERT_PARS, vertNormal: 'cityVert(); objectNormal = cvN; vTan = mat3(modelViewMatrix) * cvT;', vertBegin: 'transformed = cvP;',
      fragPars: FRAG_PARS, color: 'citySkin(-vViewPosition, normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0)); diffuseColor.rgb = gAlb;', rough: 'roughnessFactor = gRo;', normal: 'normal = gN;', emissive: 'totalEmissiveRadiance += gEmit;',
    });
    mat.defines = { ...mat.defines, KIT: shop ? made - Made.ShopStone + Made.Stone : made, SHOP: shop ? 1 : 0, RUIN: this.ruin ? 1 : 0 };
    const base = mat.onBeforeCompile;
    mat.onBeforeCompile = (s, r) => {
      base.call(mat, s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMe;')
        .replace('sunAt( geometryPosition )', 'sunAt( geometryPosition ) * gSun').replace('radiance += skyAt(', 'radiance += gRef * skyAt(');
    };
    // Shops start out as walls, and walls as bare ones.
    if (made !== Made.Bare && made !== Made.Plain) standIn(mat, () => this.of(shop ? made - Made.ShopStone + Made.Stone : Made.Bare));
    return this.mats[made] = mat;
  }
  dispose() { for (const m of this.mats) m?.dispose(); this.depth.dispose(); }
}

/** How large a thing so many metres across counts as, for being left out far away. Whole houses stay much longer than what is on them. The vertex shader has the same rule. */
const seem = (s: number) => s * Math.max(1, s / 6);

/** Sides of the shapes prisms are drawn with. A hundred more is the same without a parapet, for the peoples' roofs, which have none: half the work. 110 and 120 are round things of theirs, small and large. */
const SEGS = [4, 6, 8, 12, 24, 104, 106, 108, 110, 112, 120, 124] as const, ROUND = 20;
type Seg = (typeof SEGS)[number];
/** Collects prisms for one tile. */
export class PrismBag {
  /** One list for each shape and make: shape by shape, and the makes in order. */
  private lists: (number[] | undefined)[] = [];
  /** Small fittings make do with fewer sides. */
  constructor(private trim: boolean) {}
  /** Leaves out whatever is smaller than `least` metres: a tile keeps its prisms largest first, and one far off draws only the start of the list. */
  static fine(m: THREE.Mesh, least: number) {
    const g = m.geometry as THREE.InstancedBufferGeometry, s = g.userData.sizes as Float32Array | undefined; if (!s) return;
    let a = 0, b = s.length; if (least > 0) while (a < b) { const c = (a + b) >> 1; if (s[c]! >= least) a = c + 1; else b = c; } else a = b;
    g.instanceCount = a; m.userData.none = a === 0;
  }
  /** Largest first. Not for things on the pavement, which are found again by their place in the list. */
  private sorted(d: number[]): { data: Float32Array; sizes: Float32Array } {
    const n = d.length / 20, size = new Float32Array(n), data = new Float32Array(d.length);
    for (let i = 0; i < n; i++) { const k = i * 20, a = d[k + 7]! * 2, b = d[k + 11]! * 2, h = d[k + 12]! - d[k + 3]!, big = Math.max(a, b, h); size[i] = seem(Math.sqrt(big * (a + b + h - big - Math.min(a, b, h)))); }
    // Size in centimetres and place in one number, which sorts without anybody having to be asked.
    const order = Float64Array.from(size, (s, i) => Math.floor(s * 100) * 1048576 + i).sort(), sizes = new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = order[n - 1 - i]! % 1048576, t = i * 20; sizes[i] = size[k]!; for (let j = 0; j < 20; j++) data[t + j] = d[k * 20 + j]!; }
    return { data, sizes };
  }
  private bufs: (THREE.InstancedInterleavedBuffer | undefined)[] = [];
  /** How many of each there are so far. */
  mark(): number[] { return Array.from({ length: SEGS.length * MADES }, (_, k) => (this.lists[k]?.length ?? 0) / 20); }
  /** Takes out what was put in between two marks. */
  wipe(from: readonly number[], to: readonly number[]) {
    from.forEach((_, k) => {
      const b = this.bufs[k], a = b?.array as Float32Array | undefined;
      if (!a || to[k]! <= from[k]!) return;
      for (let i = from[k]!; i < to[k]!; i++) { a[i * 20 + 7] = a[i * 20 + 11] = 0; a[i * 20 + 12] = a[i * 20 + 3]!; }
      b!.addUpdateRange(from[k]! * 20, (to[k]! - from[k]!) * 20); b!.needsUpdate = true;
    });
  }
  get size() {
    let n = 0; for (const l of this.lists) if (l) n += l.length; return n / 20;
  }
  /** Centre at ground level, side directions with half widths, foot and roof heights, sides, taper, skin, seed, tint, extra. */
  add(x: number, y: number, z: number, ex: ArrayLike<number>, hx: number, ez: ArrayLike<number>, hz: number, y0: number, y1: number, n: number, taper: number, skin: SkinId, seed: number, r: number, g: number, b: number, w: number) {
    let seg: Seg, sides = n === 20 ? SEG : n;
    if (skin >= Skin.Cap) {
      // Bark, caps and leaves with eight sides are only round things that are small.
      const round = n > 8 || (n === 8 && skin !== Skin.Cabin && skin !== Skin.Glow && skin !== Skin.Comb);
      seg = round ? (n === 8 || hx < (skin === Skin.Crown ? 7 : 3.2) ? 110 : 120) : n === 4 || n === 5 ? 104 : n === 6 ? 106 : 8; if (round) sides = ROUND;
    } else {
      const s = n === 5 ? 4 : n === 4 || n === 6 || n === 8 || n === 12 ? n : 24, bare = !this.trim && skin >= Skin.Scales && (taper <= 0.965 || y1 - y0 <= 4.5 || Math.min(hx, hz) <= 3 || skin === 20 || skin === 21 || skin === 27 || skin >= Skin.Stone);
      seg = (bare ? s + 100 : s) as Seg;
    }
    (this.lists[SEGS.indexOf(seg) * MADES + madeOf(skin, y0)] ??= []).push(x, y, z, y0, ex[0]!, ex[1]!, ex[2]!, hx, ez[0]!, ez[1]!, ez[2]!, hz, y1, taper, skin + 64 * sides, (seed >>> 0) / 4294967296, r, g, b, w);
  }
  /** Full meshes, then plain ones without parapets for a distance, sharing the same buffers. */
  meshes(m: CityStuff, radius: number, trash: THREE.BufferGeometry[]): { full: THREE.Mesh[]; plain: THREE.Mesh[] } {
    const out = { full: [] as THREE.Mesh[], plain: [] as THREE.Mesh[] };
    for (let k = 0; k < this.lists.length; k++) {
      const data = this.lists[k], seg = SEGS[Math.floor(k / MADES)]!;
      if (!data) continue;
      const order = this.trim ? null : this.sorted(data), buf = (this.bufs[k] = new THREE.InstancedInterleavedBuffer(order?.data ?? new Float32Array(data), 20)), attrs = [0, 1, 2, 3, 4].map((i) => new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
      for (const plain of this.trim ? [true] : [false, true]) {
        const src = shape(plain && !this.trim && (seg % 100 === 24 || seg === 120) ? (seg % 100) / 2 : seg % 100, plain, seg > 100), g = new THREE.InstancedBufferGeometry();
        g.index = src.index;
        for (const k of SHARED) g.setAttribute(k, src.getAttribute(k));
        ['aPos', 'aX', 'aZ', 'aS', 'aT'].forEach((k, i) => g.setAttribute(k, attrs[i]!));
        g.instanceCount = data.length / 20; if (order) g.userData.sizes = order.sizes;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
        const mesh = new THREE.Mesh(g, m.of(k % MADES));
        mesh.customDepthMaterial = m.depth;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        trash.push(g);
        if (seg > 100) mesh.userData.bare = true;
        out[plain ? 'plain' : 'full'].push(mesh);
      }
    }
    return out;
  }
}
export const SHARED = ['aV', 'position', 'normal'];
const shapes = new Map<number, THREE.BufferGeometry>();
export const shape = (seg: number, plain: boolean, bare = false) => {
  const k = seg * 4 + (plain ? 1 : bare ? 2 : 0);
  return shapes.get(k) ?? shapes.set(k, prism(seg, plain, bare)).get(k)!;
};

/** Frees a tile's own buffers and leaves the shared prism alone. */
export function freeTile(g: THREE.BufferGeometry) {
  for (const k of SHARED) g.deleteAttribute(k);
  g.setIndex(null);
  g.dispose();
}
