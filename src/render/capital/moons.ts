import * as THREE from 'three';
import { TAU, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { BARS, BAR_HALF, BOB, CORE, DEEP, DRUM, FLAT, MOONS, MOTORS, SLANT, SLATS, SLAT_HALF, THICK, TRENCH, gapMoon, slatAt, type MoonId } from '../../universe/capital/moons/plan';
import { Beams, emberMesh } from '../breakerfx';
import { patchLit } from '../lit';
import { Floating, Glints } from '../stationkit';
import type { World } from '../world';

/** The three moons of iron over Venar Prime, as things to look at: from the street, from orbit, and from the bottom of a trench. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), qi = new THREE.Quaternion(), t0 = V(), t1 = V();
/** Kinds of surface: 0 slat, 1 a turned body, 2 a planed face, 3 boxes and bars, 4 the ball of light, 5 old round iron. */
const PARS = /* glsl */ `varying vec3 vM; varying vec3 vL; varying float vK; varying float vT; varying float vIn;`;
const VERT = /* glsl */ `
attribute float aK; attribute vec3 aL; attribute vec4 aS;
#ifdef USE_INSTANCING
attribute float aT;
#endif
${PARS}
uniform float uTilt, uBreak, uTime;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
mat3 spun(vec3 a, float t) { float c = cos(t), s = sin(t), o = 1.0 - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
/** One corner of a slat: how far out from its middle and how far along it, turned by the tilt, and then wherever the break has sent it. */
void slat(vec3 p, vec4 s, inout vec3 at, inout vec3 n) {
  float la = s.x, side = s.z, b = la - uTilt, cn = cos(b), sn = sin(b), R = ${MOONS[0].r.toFixed(1)};
  float q = R * cos(la) + p.x * cn - p.y * sn, y = (R * sin(la) + p.x * sn + p.y * cn) * side; vec3 o = vec3(sin(p.z), 0.0, cos(p.z));
  at = o * q; at.y = y; float nq = n.x * cn - n.y * sn, ny = (n.x * sn + n.y * cn) * side; n = o * nq + vec3(cos(p.z), 0.0, -sin(p.z)) * n.z; n.y += ny;
  if (uBreak > 0.0) {
    float id = s.w, k = h1(id + 3.1), far = uBreak * (k < 0.28 ? 0.02 + 0.05 * k : pow(k, 2.0) * 1.15); vec3 m = vec3(sin(s.y), 0.0, cos(s.y)) * R * cos(la); m.y = R * sin(la) * side;
    vec3 ax = normalize(vec3(h1(id + 1.0), h1(id + 2.0), h1(id + 5.0)) - 0.5); mat3 T = spun(ax, uBreak * (k - 0.2) * 2.6 + step(0.28, k) * uTime * (0.004 + 0.012 * h1(id + 9.0)));
    at = T * (at - m) + m + (normalize(m) + (vec3(h1(id + 11.0), h1(id + 12.0), h1(id + 13.0)) - 0.5) * 1.3) * far * R * 0.8; n = T * n;
  }
}`;
const FRAG = /* glsl */ `
uniform float uCharge, uTime, uAlarm, uPower, uFlag, uWhich, uPale; uniform vec3 uGlow, uBulb, uInk, uWay;
vec3 gE = vec3(0.0); float gR = 0.6, gMt = 0.3;
float mh(vec2 p) { p = fract(p * vec2(0.1031, 0.1147) + 0.37); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.7); }
void plates(vec2 p, float cell, float px, float k, inout float tone, inout float line) {
  float row = floor(p.y / cell), w = cell * (0.8 + 2.4 * mh(vec2(row, cell * 0.01))); vec2 q = vec2(p.x / w + mh(vec2(row, 7.0 + cell * 0.01)), p.y / cell), id = floor(q), f = fract(q);
  float vis = (1.0 - smoothstep(0.08, 0.42, px / cell)) * k, e = min(min(f.x, 1.0 - f.x) * w, min(f.y, 1.0 - f.y) * cell);
  line = max(line, vis * min(k, 1.0) * (1.0 - smoothstep(cell * 0.004, cell * 0.012 + px * 1.3, e))); tone += vis * (0.4 + 0.6 * k) * (mh(id + cell * 0.013) - 0.5);
}
float lamps(vec2 p, vec2 cell, float px, float busy) {
  vec2 q = p / cell, id = floor(q), f = fract(q) - 0.5; float d = mh(floor(p / (cell * vec2(14.0, 26.0))) + 3.0), on = step(1.0 - busy * smoothstep(0.25, 0.9, d), mh(id + 11.0));
  float w = smoothstep(0.34, 0.26, abs(f.x)) * smoothstep(0.3, 0.2, abs(f.y)); return mix(on * w, busy * smoothstep(0.35, 0.95, d) * 0.085, smoothstep(0.3, 1.1, px / cell.y));
}
/** The Dominion's three chevrons in a diamond, painted: 1 where there is paint. */
float badge(vec2 q, float px) {
  float d = abs(q.x) + abs(q.y), s = 0.006 + px, ring = smoothstep(1.0 + s, 1.0 - s, d) * smoothstep(0.86 - s, 0.86 + s, d), body = 0.0, y = -q.y, a = abs(q.x);
  for (int i = 0; i < 3; i++) { vec2 k = i == 0 ? vec2(-0.24, 0.34) : i == 1 ? vec2(0.03, 0.34) : vec2(0.3, 0.24); float t = k.x + 0.12 * k.y - 0.67 * a, b = t + 0.16 * (1.25 - 0.25 * a / k.y); body = max(body, smoothstep(-s, s, y - t) * smoothstep(s, -s, y - b) * smoothstep(s, -s, a - k.y)); }
  return max(ring, body);
}`;
const COLOR = /* glsl */ `
{
  float px = max(length(fwidth(vM)) * 0.7, 0.01), tone = 0.0, line = 0.0, lit = 0.0, warm = 0.75; vec3 base = vec3(0.22); vec2 p = vL.xy; float seed = uWhich * 31.0;
  vec3 dM = normalize(vM); float paint = 0.0;
  if (vK < 0.5) {
    // A slat: black lacquer outside, and the red light of the core on whatever faces in.
    base = mix(vec3(0.115, 0.108, 0.112), vec3(0.17, 0.165, 0.17), step(0.5, mh(vec2(vT * 17.0, 3.0)))); p.x *= 1.0; plates(p, 1020.0, px, 0.45, tone, line); plates(p, 255.0, px, 0.35, tone, line); plates(p, 64.0, px, 0.3, tone, line); plates(p, 16.0, px, 0.3, tone, line);
    float edge = smoothstep(${(SLAT_HALF - 190).toFixed(1)}, ${(SLAT_HALF - 130).toFixed(1)}, abs(vL.y)); base = mix(base, vec3(0.3, 0.29, 0.29), edge * 0.8);
    lit = (vIn > 0.5 ? 0.35 : 1.0) * (lamps(p, vec2(34.0, 24.0), px, 0.13) + lamps(p + 700.0, vec2(190.0, 130.0), px, 0.05)) + edge * lamps(p, vec2(70.0, 60.0), px, 0.5) * 0.8;
    if (vIn > 0.5) gE += uGlow * (0.5 + 1.3 * uCharge) * uPower * (0.7 + 0.3 * mh(floor(p / 500.0))) * (0.55 + 0.45 * smoothstep(-${SLAT_HALF.toFixed(1)}, ${SLAT_HALF.toFixed(1)}, vL.y));
    else if (abs(vL.z) < 0.5) gE += uGlow * 0.0; else { base = vec3(0.1, 0.055, 0.05); gE += uGlow * 0.55 * uPower * (0.5 + uCharge); }
    gR = 0.38; gMt = 0.35;
  } else if (vK < 1.5) {
    // Turned on a lathe: rings of every width, brass where it points and where it hangs from.
    float q = length(vM.xz), R = ${MOONS[1].r.toFixed(1)}, la = vL.y, ring = mh(vec2(floor(la / 900.0), 5.0)), groove = abs(fract(la / 900.0) - 0.5) * 900.0; p = vec2(vL.x * max(floor(q / 800.0) * 800.0, 400.0), la);
    bool brass = vM.y < -R * 0.95 || vM.y > R * 0.96; plates(p, 900.0, px, 0.25, tone, line); plates(p, 225.0, px, 0.45, tone, line); plates(p, 56.0, px, 0.5, tone, line); line = max(line, 0.8 * smoothstep(440.0 - px, 449.0, groove) * (1.0 - smoothstep(200.0, 900.0, px)));
    base = brass ? vec3(0.52, 0.335, 0.13) * (0.85 + 0.3 * ring) : mix(vec3(0.085, 0.085, 0.095), vec3(0.27, 0.265, 0.27), ring * ring); base = mix(base, vec3(0.3, 0.03, 0.03), step(0.91, ring)); if (brass) { tone *= 0.5; gMt = 0.75; }
    // The long gallery round the middle: a street of glass, four storeys of it.
    float gal = step(abs(vM.y), 1500.0); vec2 g = vec2(p.x / 620.0, vM.y / 750.0), gf = abs(fract(g) - 0.5); float pane = smoothstep(0.47, 0.44, gf.x) * smoothstep(0.46, 0.42, gf.y); base = mix(base, vec3(0.05), gal * pane); gE += uBulb * gal * uPower * mix(pane * (0.5 + 0.9 * mh(floor(g) + 2.0)), 0.55, smoothstep(200.0, 700.0, px)) * 0.8;
    lit = (1.0 - gal) * (brass ? 0.25 : 1.0) * (lamps(p, vec2(30.0, 22.0), px, 0.12 + 0.2 * step(0.75, ring)) + lamps(p + 300.0, vec2(160.0, 120.0), px, 0.06));
    // Running lights on the edge of the great collar.
    gE += uBulb * step(abs(abs(vM.y) - 5600.0), 90.0 + px) * uPower * 0.5 * (px < 400.0 ? step(0.72, fract(p.x / 900.0)) : 0.3); gR = brass ? 0.3 : 0.45;
  } else if (vK < 2.5) {
    // Planed: bright, with the marks of the blade all one way. Near the edge, and on the side they are still at, it is not done yet.
    float done = vL.z > 0.5 ? 1.0 : smoothstep(-400.0, 400.0, vL.x - uWay.x), cut = floor(vL.y / 1400.0), mark = mh(vec2(cut, 2.0 + vL.z)), fine = mh(vec2(floor(vL.y / 90.0), 4.0)) - 0.5;
    plates(vL.yx, 2800.0, px, 0.7, tone, line); plates(vL.xy, 700.0, px, 0.45, tone, line); plates(vL.xy, 90.0, px, 0.35, tone, line); tone += fine * 0.35 * (1.0 - smoothstep(20.0, 120.0, px)) + (mark - 0.5) * 0.9;
    base = mix(vec3(0.17, 0.13, 0.11), vec3(0.2, 0.21, 0.235), done); gR = mix(0.8, 0.27 + 0.2 * mark, done); gMt = mix(0.1, 0.55, done);
    lit = lamps(vL.xy, vec2(36.0, 26.0), px, 0.06) + lamps(vL.xy + 300.0, vec2(220.0, 220.0), px, 0.05); warm = 0.35;
    // Floodlights along the rim, to see by.
    float rim = length(vL.xy) / ${Math.sqrt(MOONS[2].r ** 2 - FLAT ** 2).toFixed(1)}; gE += vec3(0.85, 0.93, 1.0) * base * uPower * (0.8 * smoothstep(0.55, 1.0, rim) + 0.10);
  } else if (vK < 3.5) {
    plates(p, 96.0, px, 0.7, tone, line); plates(p, 24.0, px, 0.7, tone, line); base = vec3(0.2, 0.2, 0.21) * (0.7 + 0.5 * vT); lit = lamps(p, vec2(9.0, 7.0), px, 0.3) * 1.3 + lamps(p, vec2(60.0, 44.0), px, 0.12);
    if (uWhich > 1.5) base = mix(vec3(0.42, 0.25, 0.1), vec3(0.3), step(0.7, vT));
  } else if (vK < 4.5) {
    // The core, behind its bars.
    vec2 a = vec2(atan(vM.x, vM.z) * 12.0 / 6.2832 * 2.0, asin(clamp(dM.y, -1.0, 1.0)) * 7.0), f = abs(fract(a) - 0.5); float bar = max(smoothstep(0.4, 0.46, f.x), smoothstep(0.38, 0.45, f.y)); p = a * 800.0; plates(p, 300.0, px, 0.5, tone, line);
    base = vec3(0.09); gE += uGlow * (1.0 - bar) * uPower * (2.6 + 5.0 * uCharge) * (0.75 + 0.25 * sin(uTime * 1.7 + a.y * 1.3 + floor(a.x) * 2.0)) + uGlow * (1.0 - bar) * (1.0 - uPower) * 0.25 * step(0.6, mh(floor(a)));
  } else {
    // Old and round: cast in one piece by people who did not know better.
    if (max(abs(vM.x), max(abs(vM.y), abs(vM.z))) > ${FLAT.toFixed(1)}) discard;
    float la = asin(clamp(dM.y, -1.0, 1.0)) * ${MOONS[2].r.toFixed(1)}; p = vec2(atan(vM.x, vM.z) * ${MOONS[2].r.toFixed(1)} * cos(floor(la / 1600.0) * 1600.0 / ${MOONS[2].r.toFixed(1)}), la); plates(p, 1600.0, px, 0.5, tone, line); plates(p, 400.0, px, 0.5, tone, line); plates(p, 100.0, px, 0.5, tone, line);
    base = mix(vec3(0.2, 0.155, 0.125), vec3(0.125, 0.12, 0.125), smoothstep(0.35, 0.7, mh(floor(p / 1600.0)) * 0.6 + 0.4 * mh(floor(p / 400.0)))); lit = lamps(p, vec2(30.0, 22.0), px, 0.15) + lamps(p + 300.0, vec2(150.0, 120.0), px, 0.06); gR = 0.85; gMt = 0.15;
  }
  // His mark, once, on the side that looks at his palace.
  if (uFlag > 0.0 && vK < 2.6 && vIn < 0.5) { vec3 e = uWhich > 1.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, -0.42, 0.907), sx = vec3(1.0, 0.0, 0.0), sy = cross(e, sx); float f = dot(dM, e); if (f > 0.6) { vec2 q = vec2(dot(dM, sx), dot(dM, sy)) / f / (uWhich > 1.5 ? 0.44 : 0.36); paint = badge(q, px / 11000.0) * uFlag; base = mix(base, uInk, paint * 0.92); gE += uInk * paint * 0.22 * uPower; lit *= 1.0 - paint; } }
  diffuseColor.rgb = base * (1.0 + 0.5 * tone) * (1.0 - 0.55 * line); gR = clamp(gR + 0.2 * tone + 0.2 * line, 0.2, 0.95);
  vec3 W = mix(uBulb, vec3(0.75, 0.88, 1.0), step(warm, mh(floor(p / 400.0)))); gE += mix(W, vec3(1.0, 0.16, 0.08), uAlarm * 0.8) * lit * uPower * (1.9 + uAlarm * sin(uTime * 5.0)); gE += base * uPale;
}`;

interface Parts { P: number[]; N: number[]; K: number[]; L: number[]; S: number[]; I: number[] }
const parts = (): Parts => ({ P: [], N: [], K: [], L: [], S: [], I: [] });
function put(o: Parts, p: readonly number[], n: readonly number[], k: number, l: readonly number[] = [0, 0, 0], s: readonly number[] = [0, 0, 0, 0]) { o.P.push(...p); o.N.push(...n); o.K.push(k); o.L.push(...l); o.S.push(...s); return o.K.length - 1; }
function grid(o: Parts, nu: number, nv: number, at: (u: number, v: number) => number, flip = false) {
  const ids: number[] = [], w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) ids.push(at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = ids[j * w + i]!, b = ids[j * w + i + 1]!, c = ids[(j + 1) * w + i]!, d = ids[(j + 1) * w + i + 1]!; if (flip) o.I.push(a, c, b, b, c, d); else o.I.push(a, b, c, b, d, c); }
}
function made(o: Parts): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', o.P, 3); f('normal', o.N, 3); f('aK', o.K, 1); f('aL', o.L, 3); f('aS', o.S, 4); g.setIndex(o.I); return g;
}
/** Turned on a lathe: points from the bottom up, with a shelf wherever the line turns sharply. */
function turned(o: Parts, line: readonly (readonly [number, number])[], k: number, nu: number) {
  let run = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [r0, y0] = line[i]!, [r1, y1] = line[i + 1]!, dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy); if (l < 1) continue;
    const norm = (j: number): [number, number] => { const a = line[Math.max(0, j - 1)]!, b = line[j]!, c = line[Math.min(line.length - 1, j + 1)]!, n0 = V(b[1] - a[1], a[0] - b[0]).normalize(), n1 = V(c[1] - b[1], b[0] - c[0]).normalize(), own = V(dy, -dr).normalize(); const m = n0.dot(n1) > 0.9 ? n0.add(n1).normalize() : own; return [m.x, m.y]; }, n0 = norm(i), n1 = norm(i + 1), s0 = run;
    grid(o, nu, 1, (u, v) => { const a = u * TAU, r = r0 + dr * v, n = v ? n1 : n0; return put(o, [Math.sin(a) * r, y0 + dy * v, Math.cos(a) * r], [Math.sin(a) * n[0], n[1], Math.cos(a) * n[0]], k, [a, s0 + l * v, 0]); }); run += l;
  }
}
function fitting(): THREE.BufferGeometry {
  const o = parts(), R = MOONS[0].r, h = SLAT_HALF, t = THICK / 2; let id = 0;
  for (const side of [1, -1]) for (let i = 0; i < SLATS; i++) {
    const la = slatAt(i), n = Math.max(6, Math.round(26 * Math.cos(la)));
    for (let j = 0; j < n; j++) {
      const a0 = (j / n) * TAU, a1 = ((j + 1) / n) * TAU - 60 / (R * Math.cos(la)), S = [la, (a0 + a1) / 2, side, ++id], w = R * Math.cos(la);
      // Outside, inside, and the two long edges; each of them from one end to the other.
      const faces: [number, number, number, number, number, number, number][] = [[t, -h, t, h, 1, 0, 0], [-t, h, -t, -h, -1, 0, 1], [t, h, -t, h, 0, 1, 0], [-t, -h, t, -h, 0, -1, 0]];
      for (const [x0, y0, x1, y1, nx, ny, inn] of faces) grid(o, 8, 1, (u, v) => { const a = a0 + (a1 - a0) * u; return put(o, [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v, a], [nx, ny, 0], 0, [a * w, ny ? x0 + (x1 - x0) * v + h * ny : y0 + (y1 - y0) * v, inn ? -1 : ny ? 1 : 0], S); }, side < 0);
      for (const [a, d] of [[a0, -1], [a1, 1]] as const) grid(o, 1, 1, (u, v) => put(o, [(u - 0.5) * 2 * t, (v - 0.5) * 2 * h, a], [0, 0, d], 0, [u * 600, (v - 0.5) * 2 * h * 0.8, 0], S), side * d > 0);
    }
  }
  turned(o, [[R * 0.02, -R * CORE], ...Array.from({ length: 23 }, (_, i): [number, number] => { const a = -Math.PI / 2 + 0.06 + (i / 22) * (Math.PI - 0.12); return [Math.cos(a) * R * CORE, Math.sin(a) * R * CORE]; }), [R * 0.02, R * CORE]], 4, 96);
  return made(o);
}
/** The floor of the trench, the caps and the post: what stays where it is when the slats go. */
function frame(): THREE.BufferGeometry {
  const o = parts(), R = MOONS[0].r, lo = R - DEEP - DRUM, hi = R - DEEP, h = TRENCH * 1.6, wall = (r: number, y0: number, y1: number, out: number) => grid(o, 192, 1, (u, v) => { const a = u * TAU; return put(o, [Math.sin(a) * r, y0 + (y1 - y0) * v, Math.cos(a) * r], [Math.sin(a) * out, 0, Math.cos(a) * out], 3, [a * r, y0 + (y1 - y0) * v, 1]); }, out < 0);
  wall(hi, -h, h, 1); wall(lo, -h, h, -1); for (const s of [1, -1]) grid(o, 192, 1, (u, v) => { const a = u * TAU, r = s > 0 ? hi + (lo - hi) * v : lo + (hi - lo) * v; return put(o, [Math.sin(a) * r, h * s, Math.cos(a) * r], [0, s, 0], 3, [a * r, r, 0]); });
  for (const s of [1, -1]) { const y = R * 0.975 * s, e = 900, r = R * 0.155, pts: [number, number][] = [[0, y - e], [r * 0.9, y - e], [r, y - e * 0.6], [r, y + e * 0.6], [r * 0.9, y + e], [0, y + e]]; turned(o, pts, 1, 64); }
  for (const s of [1, -1]) turned(o, s > 0 ? [[R * 0.045, R * CORE * 0.98], [R * 0.045, R * 0.96]] : [[R * 0.045, -R * 0.96], [R * 0.045, -R * CORE * 0.98]], 1, 32);
  return made(o);
}
function square(): THREE.BufferGeometry {
  const o = parts(), R = MOONS[2].r, r = Math.sqrt(R * R - FLAT * FLAT); grid(o, 128, 64, (u, v) => { const a = u * TAU, la = (v - 0.5) * Math.PI, n = [Math.sin(a) * Math.cos(la), Math.sin(la), Math.cos(a) * Math.cos(la)]; return put(o, n.map((x) => x * R), n, 5); });
  const faces: [V3, V3, number][] = [[V(0, 0, 1), V(1, 0, 0), 1], [V(0, 0, -1), V(-1, 0, 0), 2], [V(1, 0, 0), V(0, 0, -1), 3], [V(-1, 0, 0), V(0, 0, 1), 0], [V(0, 1, 0), V(1, 0, 0), 5], [V(0, -1, 0), V(1, 0, 0), 6]];
  for (const [n, x, k] of faces) { const y = V().crossVectors(n, x); grid(o, 96, 6, (u, v) => { const a = u * TAU, q = V().copy(n).multiplyScalar(FLAT).addScaledVector(x, Math.cos(a) * r * v).addScaledVector(y, Math.sin(a) * r * v); return put(o, q.toArray(), n.toArray(), 2, [Math.cos(a) * r * v, Math.sin(a) * r * v, k]); }, true); }
  return made(o);
}
type Box = { m: THREE.Matrix4; tone: number };
const boxAt = (p: V3, x: V3, y: V3, w: number, h: number, d: number, tone: number): Box => { const z = V().crossVectors(x, y); return { m: new THREE.Matrix4().makeBasis(x.clone().multiplyScalar(w), y.clone().multiplyScalar(h), z.multiplyScalar(d)).setPosition(p), tone }; };
/** What stands about on them. */
function boxes(which: MoonId): Box[] {
  const rng = new Rng(0x3005 + which), out: Box[] = [], def = MOONS[which], up = V(0, 1, 0);
  if (which === 0) {
    const ring = (a: number, r: number) => V(Math.sin(a) * r, 0, Math.cos(a) * r), side = (a: number) => V(Math.cos(a), 0, -Math.sin(a));
    for (const b of BARS) { const n = ring(b.a, 1); out.push(boxAt(ring(b.a, (b.lo + b.hi) / 2), side(b.a), n, BAR_HALF * 2, b.hi - b.lo, TRENCH * 2.7, rng.next() * 0.6)); }
    for (let i = 0; i < 1500; i++) { const a = rng.next() * TAU, s = rng.chance(0.5) ? 1 : -1, y = s * rng.range(380, 1420), t = rng.range(60, 320) * (Math.abs(y) > 800 ? 1.5 : 0.5), n = ring(a, 1); out.push(boxAt(ring(a, def.r - DEEP + t * 0.45).setY(y), side(a), n, rng.range(60, 330), t, rng.range(60, 260), rng.next())); }
    for (const a of MOTORS) { const n = ring(a, 1); for (const s of [-1, 1]) out.push(boxAt(ring(a, def.r - DEEP + 480).setY(s * 800), side(a), n, 760, 960, 420, 0.9)); }
  } else if (which === 1) {
    for (let i = 0; i < 1900; i++) { const s = rng.chance(0.5) ? 1 : -1, y = s * (rng.chance(0.5) ? rng.range(1700, 5200) : rng.range(6000, 24000)), a = rng.next() * TAU, r = Math.sqrt(Math.max(0, def.r ** 2 - y * y)), n = V(Math.sin(a) * r, y, Math.cos(a) * r).normalize(), h = rng.range(16, 110), x = V().crossVectors(up, n).normalize(); out.push(boxAt(n.clone().multiplyScalar(def.r + h * 0.4), x, n, rng.range(60, 420), h, rng.range(60, 240), rng.next() * 0.7)); }
    // The lift dock, under the gallery on the side that looks at the palace.
    for (const [x, y, w, h, d] of [[0, -2600, 1500, 120, 2600], [-700, -2400, 90, 520, 2400], [700, -2400, 90, 520, 2400], [0, -2050, 1500, 90, 1500]] as const) out.push(boxAt(V(x, y, def.r + d * 0.3), V(1, 0, 0), up, w, h, d, 0.55));
  } else {
    // Scaffolding on the side they are still at (-x), and the plane itself on its rails.
    const r = Math.sqrt(def.r ** 2 - FLAT ** 2), n = V(-1, 0, 0), x = V(0, 0, 1);
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const u = i * 2700, v = j * 2700; if (Math.hypot(u, v) > r * 0.97 || u > -1500) continue; const at = V(-FLAT - 700, v, u); out.push(boxAt(at, x, n, 90, 1400, 90, 0.2)); out.push(boxAt(V(-FLAT - 1350, v + 1350, u), x, up, 110, 2700, 90, 0.2)); out.push(boxAt(V(-FLAT - 1300, v, u + 1350), x, up, 2700, 90, 110, 0.3)); if (rng.chance(0.4)) out.push(boxAt(V(-FLAT - 1180, v + 700, u + 700), x, n, 1300, 60, 1300, 0.1)); }
    for (let i = 0; i < 1300; i++) { const d = V().set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(); if (Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)) * def.r > FLAT - 500) continue; const h = rng.range(20, 130); out.push(boxAt(d.clone().multiplyScalar(def.r + h * 0.4), V().crossVectors(up, d).normalize(), d, rng.range(60, 380), h, rng.range(60, 300), 0.8)); }
  }
  return out;
}
/** The thing they are planing it with: a carpenter's plane, eight kilometres long, and the shaving coming out of the top. */
function planer(): THREE.BufferGeometry {
  const o = parts(), box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skew = 0) => { const c = (i: number): [number, number, number] => [(i & 1 ? x1 : x0) + (i & 2 ? skew : 0), i & 2 ? y1 : y0, i & 4 ? z1 : z0]; for (const [a, b, d, n] of [[1, 5, 3, [1, 0, 0]], [4, 0, 6, [-1, 0, 0]], [2, 3, 6, [0, 1, 0]], [4, 5, 0, [0, -1, 0]], [5, 4, 7, [0, 0, 1]], [0, 1, 2, [0, 0, -1]]] as [number, number, number, number[]][]) { const A = V(...c(a)), B = V(...c(b)), D = V(...c(d)), N = V().crossVectors(B.clone().sub(A), D.clone().sub(A)).normalize(); void n; grid(o, 1, 1, (u, v) => { const p = A.clone().addScaledVector(B.clone().sub(A), u).addScaledVector(D.clone().sub(A), v); return put(o, p.toArray(), N.toArray(), 3, [u * B.distanceTo(A), v * D.distanceTo(A), 1]); }); } };
  box(-4000, 4000, 60, 900, -1500, 1500); box(-3600, -2300, 900, 1900, -420, 420, -500); box(2500, 3300, 900, 1700, -380, 380); box(-700, -100, 900, 2400, -1150, 1150, -900);
  // The curl.
  for (const s of [1, -1]) grid(o, 90, 1, (u, v) => { const a = u * 15, r = 1500 - u * 1150, cx = 1400, cy = 2100; return put(o, [cx - Math.cos(a) * r, cy + Math.sin(a) * r - 300 * (1 - u), (v - 0.5) * 2300], [-Math.cos(a) * s, Math.sin(a) * s, 0], 2, [a * 900, (v - 0.5) * 2300, 2]); }, s < 0);
  return made(o);
}

export interface Shot { /** System space. */ to: V3; power: number; reach: number }
export class Moon {
  readonly centre = V(); readonly quat = new THREE.Quaternion();
  /** How full the gun is, 0 to 1; how upset they are; how far the slats are open; how far it has come apart; how much of it is switched on. */
  charge = 0; alarm = 0; tilt = SLANT.rest; broken = 0; power = 1; flag = 1; shot: Shot | null = null;
  /** Not quite upright any more. */ lean = 0;
  readonly def; private group: Floating; private fx: Floating; private time = { value: 0 }; private heat = { value: 1 }; private beams: Beams; private lights: Glints; private ember: ReturnType<typeof emberMesh>; private fine: THREE.InstancedMesh; private plane: THREE.Mesh | null = null; private bin: { dispose(): void }[] = [];
  private u = { uCharge: { value: 0 }, uTime: this.time, uAlarm: { value: 0 }, uPower: { value: 1 }, uFlag: { value: 1 }, uWhich: { value: 0 }, uPale: { value: 0 }, uGlow: { value: new THREE.Color(1, 0.13, 0.06) }, uBulb: { value: new THREE.Color(1, 0.78, 0.48) }, uInk: { value: new THREE.Color(0.55, 0.035, 0.04) }, uWay: { value: V() }, uTilt: { value: SLANT.rest as number }, uBreak: { value: 0 } };
  /** More lights for whoever wants them, this frame: own axes. */ readonly spots: [number, number, number, number, number, number, number, number][] = [];
  constructor(private world: World, readonly which: MoonId) {
    this.def = MOONS[which]; this.u.uWhich.value = which; if (which === 1) this.u.uGlow.value.setRGB(1, 0.42, 0.1); if (which === 2) this.u.uGlow.value.setRGB(0.5, 0.75, 1);
    const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3 }), world.lit, {
      key: 'primemoon', uniforms: this.u, vertPars: VERT,
      vertNormal: /* glsl */ `vec3 mAt = position; if (aS.z != 0.0) slat(position, aS, mAt, objectNormal);`,
      vertBegin: /* glsl */ `
        transformed = mAt; vK = aK; vL = aL; vT = aS.z != 0.0 ? h1(aS.w) : 0.5; vIn = aS.z != 0.0 && aL.z < -0.5 ? 1.0 : 0.0;
        #ifdef USE_INSTANCING
          vM = (instanceMatrix * vec4(position, 1.0)).xyz; vT = aT; vec3 sz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), an = abs(normal);
          vL = an.y > 0.5 ? vec3(position.xz * sz.xz, 0.0) : an.x > 0.5 ? vec3(position.zy * sz.zy, 1.0) : vec3(position.xy * sz.xy, 1.0); vL.xy += aT * 900.0;
        #else
          vM = mAt;
        #endif`,
      fragPars: PARS + FRAG, color: COLOR, rough: 'roughnessFactor = gR;', emissive: 'totalEmissiveRadiance += gE;',
    });
    this.group = new Floating(world, this.centre); this.fx = new Floating(world, this.centre);
    const add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.group.add(m); this.bin.push(g); return m; };
    if (which === 0) { add(fitting()); add(frame()); const g = new THREE.SphereGeometry(this.def.r - DEEP - DRUM - 260, 64, 40), dark = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.006, 0.0055, 0.007) }); this.lining = new THREE.Mesh(g, dark); this.lining.frustumCulled = false; this.group.add(this.lining); this.bin.push(g, dark); } else if (which === 1) { const o = parts(); turned(o, BOB, 1, 160); add(made(o)); } else { add(square()); this.plane = add(planer()); this.plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(-1, 0, 0), V(0, -1, 0))); }
    const list = boxes(which), box = new THREE.BoxGeometry(1, 1, 1), n = box.getAttribute('position').count; box.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(n).fill(3), 1)); box.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); box.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); box.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(list.map((b) => b.tone)), 1));
    this.fine = new THREE.InstancedMesh(box, mat, list.length); list.forEach((b, i) => this.fine.setMatrixAt(i, b.m)); this.fine.frustumCulled = false; this.group.add(this.fine);
    const deep = world.pipe.depthUniforms, em = { value: this.u.uGlow.value }; this.beams = new Beams(8, deep, this.time, em); this.lights = new Glints(96, deep, this.time); this.ember = emberMesh(900, { uTime: this.time, uEmber: em, uHeat: this.heat }); this.ember.visible = false; this.group.add(this.ember); this.beams.mesh.renderOrder = 3; this.fx.add(this.beams.mesh, this.lights.mesh);
    this.bin.push(mat, box, this.fine, this.beams.mesh.geometry, this.beams.mesh.material, this.lights, this.ember.geometry, this.ember.material as THREE.Material); world.scene.add(this.group); world.fx.add(this.fx);
  }
  paint(lamp: THREE.ColorRepresentation, ink: THREE.ColorRepresentation, glow?: THREE.ColorRepresentation) { this.u.uBulb.value.set(lamp); this.u.uInk.value.set(ink); if (glow !== undefined) this.u.uGlow.value.set(glow); }
  get glow() { return this.u.uGlow.value; }
  local(p: V3, out = V()) { return out.copy(p).sub(this.centre).applyQuaternion(qi.copy(this.quat).invert()); }
  globe(p: V3, out = V()) { return out.copy(p).applyQuaternion(this.quat).add(this.centre); }
  gap(p: V3) { const l = p.distanceTo(this.centre); if (l > this.def.r * 3.2) return l - this.def.r * 2.4; const q = this.local(p, t0); if (this.broken > 0.5) return Math.max(-50, q.length() - this.def.r * CORE); return gapMoon(this.which, q.x, q.y, q.z, this.tilt); }
  /** Where the gun gathers, own axes. */
  muzzle(out = V()) { const r = this.def.r; return this.which === 0 ? out.set(0, -0.42, 0.907).multiplyScalar(r * 1.16) : this.which === 1 ? out.set(0, -r * 2.42, 0) : out.set(0, 0, FLAT + 2600); }
  /** Behind the slats while they are shut: nobody sees stars through a moon. Gone as soon as one can go in. */ private lining: THREE.Mesh | null = null;
  private ways: V3[] = [];
  /** How much the city and its haze light up the side it sees. For those down there: from close by it is as dark as it is. */ pale = 0;
  update(dt: number, time: number, cam: V3) {
    /* Nobody indoors sees the sky, and three of these are eighty thousand triangles of every room. */ this.group.visible = this.fx.visible = !this.world.sealed;
    this.time.value = time % 3600; const u = this.u, d = cam.distanceTo(this.centre), C = this.charge, s = this.shot, ease = (a: number, b: number, k: number) => a + (b - a) * (dt ? 1 - Math.exp(-dt * k) : 1);
    u.uCharge.value = ease(u.uCharge.value, Math.max(C, s?.power ?? 0), 5); u.uAlarm.value = ease(u.uAlarm.value, this.alarm, 2); u.uPower.value = ease(u.uPower.value, this.power, 0.8); u.uFlag.value = this.flag; u.uPale.value = this.pale; u.uTilt.value = this.tilt; u.uBreak.value = this.broken;
    this.group.quaternion.copy(this.quat); this.fx.quaternion.copy(this.quat); this.fine.visible = d < 420e3 && this.broken < 0.5; if (this.lining) this.lining.visible = this.broken < 0.02 && Math.abs(this.tilt - SLANT.rest) < 0.03;
    const R = this.def.r, P = u.uPower.value, G = u.uGlow.value, T = this.time.value; this.beams.reset(); this.lights.reset();
    if (this.plane) { const at = -3000 + (this.power > 0.5 ? 5200 * Math.sin(time * 0.02) : -4000); this.plane.position.set(-FLAT - 20, 0, at); u.uWay.value.set(at, 0, 0); }
    // Riding lights: round the waist, and at the ends.
    if (P > 0.05) {
      const n = 12, far = smoothstep(60e3, 900e3, d); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU, r = this.which === 2 ? R * 1.01 : R * 1.02, y = this.which === 0 ? 0 : this.which === 1 ? 5600 : 0; let x = Math.sin(a) * r, z = Math.cos(a) * r; if (this.which === 2) { const k = FLAT / Math.max(Math.abs(x), Math.abs(z), FLAT); x *= k; z *= k; } this.lights.add(x, y, z, 700 + 1700 * far, G.r * 3 * P, G.g * 3 * P, G.b * 3 * P, 1 + i / n); }
      const ends: [number, number][] = this.which === 1 ? [[-R * 2.36, 1], [R * 2.16, 1]] : [[-R * (this.which === 2 ? 0.81 : 1.01), 0.8], [R * (this.which === 2 ? 0.81 : 1.01), 0.8]]; for (const [y, k] of ends) this.lights.add(0, y, 0, 1500 + 2600 * far, 5 * k * P, 1.1 * k * P, 0.7 * k * P, 1.3);
    }
    for (const q of this.spots) this.lights.add(...q); this.spots.length = 0;
    const F = this.muzzle(t1), power = s?.power ?? 0, gather = smoothstep(0.05, 1, C), N = 6; while (this.ways.length < N) { const i = this.ways.length, a = ((i + 0.5) / N) * TAU; this.ways.push(this.which === 0 ? V(Math.sin(a) * 0.34, -0.42 + Math.cos(a) * 0.34, 0.86).setLength(R * 1.01) : this.which === 1 ? V(Math.sin(a) * R * 0.37, -R * 0.98, Math.cos(a) * R * 0.37) : V(Math.sin(a) * R * 0.5, Math.cos(a) * R * 0.5, FLAT)); }
    if (gather + power > 0.01) { this.ways.forEach((p, i) => this.beams.add(p, F, 70 + 130 * power, (0.3 + 0.6 * gather) * smoothstep(i / 9, i / 9 + 0.2, C + power), 1, i + 0.3)); const g = 10 * gather * gather + 30 * power; this.lights.add(F.x, F.y, F.z, 9000 + 9000 * power, G.r * g, G.g * g, G.b * g); }
    this.ember.visible = gather + power > 0.02; this.ember.position.copy(F); this.ember.scale.setScalar(Math.max(0.05, gather * (1.2 + 0.25 * Math.sin(T * 31)) + power)); this.heat.value = 1 + power;
    if (s && s.power > 0) this.beams.add(F.clone(), this.local(s.to), 420 * (0.4 + 0.6 * s.power), s.power, s.reach, 9.1);
    this.beams.flush(); this.lights.flush();
  }
  dispose() { this.world.scene.remove(this.group); this.world.fx.remove(this.fx); for (const b of this.bin) b.dispose(); }
}
