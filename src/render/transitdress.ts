import type { Rgb } from '../core/math';
import type { Purpose } from '../universe/character';
import { MAKES } from '../universe/transit';
import { Mat, type Soup } from './streetkit';
import { slabBox } from './transitcar';
import type { StopLook } from './transitstop';

/**
 * What makes a stop one of this town's and no other's: a sign that stands over the street with the town's trade on top of it, an
 * entrance to the stairs worth walking through, the same emblem over the roof and over the lifts, and a painted band between.
 */
const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k], TAU = 6.2832;
/** Two colours a town of each sort is fond of: paint, and light. */
export const HUES: Record<Purpose, readonly [Rgb, Rgb]> = {
  harbour: [[0.03, 0.12, 0.24], [0.5, 0.85, 1]], bazaar: [[0.5, 0.09, 0.05], [1, 0.62, 0.22]], granary: [[0.42, 0.3, 0.06], [1, 0.82, 0.4]], spa: [[0.05, 0.3, 0.3], [0.45, 1, 0.9]], forge: [[0.09, 0.075, 0.07], [1, 0.36, 0.08]], breakers: [[0.4, 0.17, 0.03], [1, 0.72, 0.2]],
  pleasure: [[0.32, 0.03, 0.2], [1, 0.4, 0.75]], signal: [[0.05, 0.06, 0.14], [0.35, 0.6, 1]], pilgrim: [[0.5, 0.46, 0.36], [1, 0.8, 0.5]], university: [[0.05, 0.16, 0.08], [1, 0.88, 0.62]], court: [[0.2, 0.03, 0.07], [1, 0.84, 0.55]], observatory: [[0.025, 0.03, 0.1], [0.7, 0.78, 1]],
};

/** What the town lives by, in metal and lamplight, about two metres across at `k` 1, standing on (x, y, z) and the same from both sides of the z axis. */
export function emblem(s: Soup, p: Purpose, x: number, y: number, z: number, k: number, metal: Rgb, turn = 0) {
  const [paint, light] = HUES[p], M = () => s.use(Mat.Metal, metal), L = (n = 4) => s.use(Mat.Lamp, light, light, n), C = () => s.use(Mat.Metal, paint); s.at(x, z, turn, y);
  const rod = (ax: number, ay: number, bx: number, by: number, r = 0.05, q = r, az = 0, bz = az) => s.rod(ax * k, ay * k, az * k, bx * k, by * k, bz * k, r * k, q * k, 5), ball = (px: number, py: number, r: number, pz = 0) => s.egg(px * k, py * k, pz * k, r * k, r * k, r * k, 8, 5), ring = (cx: number, cy: number, r: number, w: number, n = 14, a0 = 0, a1 = TAU) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n; rod(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(b) * r, cy + Math.sin(b) * r, w); } }, flat = (pts: readonly (readonly [number, number])[], dz = 0.04) => { for (const e of [dz, -dz]) for (let i = 1; i < pts.length - 1; i += 2) { const a = pts[0]!, b = pts[i]!, c = pts[i + 1]!, d = pts[i + 2] ?? c; s.quad(a[0] * k, a[1] * k, e * k, b[0] * k, b[1] * k, e * k, c[0] * k, c[1] * k, e * k, d[0] * k, d[1] * k, e * k); } };
  M(); rod(0, 0, 0, 0.35, 0.09);
  if (p === 'harbour') { rod(0, 0.35, 0, 1.75, 0.08); rod(-0.42, 1.4, 0.42, 1.4, 0.06); ring(0, 1.92, 0.17, 0.05, 10); ring(0, 1.05, 0.72, 0.08, 9, Math.PI * 1.1, Math.PI * 1.9); for (const e of [-1, 1]) rod(e * 0.68, 0.83, e * 0.82, 1.12, 0.12, 0.01); L(); ball(0, 1.92, 0.11); }
  else if (p === 'bazaar') { for (const [a, b, c] of [[-0.62, 0.95, 0.24], [0, 1.3, 0.32], [0.62, 0.95, 0.24]] as const) { M(); rod(a, b + c, a, 1.9, 0.025); C(); s.turned(a * k, (b + c * 0.8) * k, 0, [[c * 0.5 * k, 0], [c * 0.2 * k, 0.12 * k]], 8); L(3.2); s.egg(a * k, b * k, 0, c * 0.85 * k, c * 1.15 * k, c * 0.85 * k, 8, 5); } M(); rod(-0.8, 1.9, 0.8, 1.9, 0.06); rod(0, 0.35, 0, 0.9, 0.06); }
  else if (p === 'granary') { for (let i = -3; i <= 3; i++) { M(); rod(0, 0.4, i * 0.24, 1.45 - Math.abs(i) * 0.09, 0.035); s.use(Mat.Metal, [0.6, 0.42, 0.1]); s.egg(i * 0.265 * k, (1.68 - Math.abs(i) * 0.1) * k, 0, 0.095 * k, 0.27 * k, 0.095 * k, 6, 4); } C(); s.turned(0, 0.72 * k, 0, [[0.2 * k, 0], [0.24 * k, 0.1 * k], [0.2 * k, 0.2 * k]], 8); L(3); ball(0, 0.82, 0.14); }
  else if (p === 'spa') { C(); s.turned(0, 0.3 * k, 0, [[0.2 * k, 0], [0.62 * k, 0.34 * k], [0.7 * k, 0.5 * k]], 14); L(2.6); s.turned(0, 0.78 * k, 0, [[0.64 * k, 0], [0, 0.03 * k]], 14); for (const [a, h] of [[-0.3, 0.75], [0, 1.15], [0.3, 0.75]] as const) { let px = a * 0.5, py = 0.85; for (let i = 1; i <= 6; i++) { const qx = a * 0.5 + Math.sin(i * 1.05) * 0.12 + (a * i) / 9, qy = 0.85 + (h * i) / 6; rod(px, py, qx, qy, 0.055 * (1.15 - i / 6), 0.05 * (1 - i / 7)); px = qx; py = qy; } } }
  else if (p === 'forge') { C(); s.turned(0, 0.3 * k, 0, [[0.55 * k, 0], [0.45 * k, 0.2 * k], [0.62 * k, 0.55 * k], [0.7 * k, 0.6 * k]], 8); L(6); for (const [a, h, r] of [[0, 1.05, 0.26], [-0.26, 0.65, 0.17], [0.27, 0.75, 0.18]] as const) s.turned(a * k, 0.88 * k, 0, [[r * 0.6 * k, 0], [r * k, h * 0.3 * k], [r * 0.4 * k, h * 0.7 * k], [0, h * k]], 6); }
  else if (p === 'breakers') { ring(0, 1.05, 0.72, 0.09, 12, -0.5, Math.PI + 0.5); for (let i = 0; i < 5; i++) { const a = 0.1 + i * 0.735; rod(Math.cos(a) * 0.72, 1.05 + Math.sin(a) * 0.72, Math.cos(a) * 0.38, 1.05 + Math.sin(a) * 0.38, 0.07); } C(); ring(0, 1.05, 0.34, 0.08, 10); L(3.6); s.turned(0, 1.05 * k, 0, [[0, -0.02 * k]], 3); ball(0, 1.05, 0.25); }
  else if (p === 'pleasure') { for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i * TAU) / 5, b = a + TAU / 10, c = a - TAU / 10; C(); flat([[0, 1.15], [Math.cos(c) * 0.36, 1.15 + Math.sin(c) * 0.36], [Math.cos(a) * 0.9, 1.15 + Math.sin(a) * 0.9], [Math.cos(b) * 0.36, 1.15 + Math.sin(b) * 0.36]], 0.06); L(6); for (const [q, r] of [[a, 0.86], [a, 0.55], [b, 0.36]] as const) for (const e of [-0.1, 0.1]) ball(Math.cos(q) * r, 1.15 + Math.sin(q) * r, 0.065, e); } }
  else if (p === 'signal') { rod(0, 0.35, 0, 2.2, 0.06, 0.02); for (const [h, w] of [[0.9, 0.62], [1.25, 0.48], [1.6, 0.34]] as const) { M(); rod(-w, h, w, h, 0.03); rod(0, h, 0, h, 0.03, 0.03, -w, w); L(5); for (const e of [-1, 1]) { ball(e * w, h, 0.06); ball(0, h, 0.06, e * w); } } L(7); ball(0, 2.24, 0.12); }
  else if (p === 'pilgrim') { rod(-0.7, 0.35, -0.7, 1.75, 0.06); rod(0.7, 0.35, 0.7, 1.75, 0.06); rod(-0.7, 0.35, 0.7, 0.35, 0.06); rod(-0.86, 1.75, 0.86, 1.75, 0.09); s.use(Mat.Metal, [0.62, 0.44, 0.14]); s.turned(0, 0.72 * k, 0, [[0.5 * k, 0], [0.4 * k, 0.12 * k], [0.32 * k, 0.6 * k], [0.12 * k, 0.8 * k], [0.05 * k, 1 * k]], 12); L(4); ball(0, 0.68, 0.12); for (const e of [-1, 1]) ball(e * 0.7, 1.96, 0.12); }
  else if (p === 'university') { C(); for (const e of [-1, 1]) flat([[0, 0.55], [e * 0.85, 0.75], [e * 0.85, 1.6], [0, 1.4]], 0.09); s.use(Mat.Plain, [0.72, 0.68, 0.56]); for (const e of [-1, 1]) flat([[0, 0.62], [e * 0.76, 0.8], [e * 0.76, 1.52], [0, 1.36]], 0.12); M(); rod(0, 0.4, 0, 1.45, 0.05); L(5); ball(0, 1.85, 0.19); M(); rod(0, 1.45, 0, 1.68, 0.03); }
  else if (p === 'court') { rod(0, 0.3, 0, 1.75, 0.07); rod(-0.75, 1.62, 0.75, 1.62, 0.05); for (const e of [-1, 1]) { M(); rod(e * 0.75, 1.62, e * 0.5, 0.95, 0.018); rod(e * 0.75, 1.62, e * 1.0, 0.95, 0.018); C(); s.turned(e * 0.75 * k, 0.82 * k, 0, [[0.05 * k, 0], [0.22 * k, 0.05 * k], [0.32 * k, 0.15 * k]], 10); L(3); s.turned(e * 0.75 * k, 0.94 * k, 0, [[0.28 * k, 0], [0, 0.02 * k]], 10); } L(4); ball(0, 1.92, 0.15); }
  else { ring(0, 1.15, 0.78, 0.05, 16); for (const t of [0.5, -0.5]) { const n = 16; M(); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, q = (u: number): readonly [number, number, number] => [Math.cos(u) * 0.7 * Math.cos(t), 1.15 + Math.cos(u) * 0.7 * Math.sin(t), Math.sin(u) * 0.7], A = q(a), B = q(b); s.rod(A[0] * k, A[1] * k, A[2] * k, B[0] * k, B[1] * k, B[2] * k, 0.035 * k, 0.035 * k, 4); } } L(4.5); ball(0, 1.15, 0.25); ball(0.7 * Math.cos(0.5), 1.15 + 0.7 * Math.sin(0.5), 0.08); }
  s.at(0, 0, 0, 0);
}

/** Everything of that at one platform. */
export function* dress(s: Soup, q: StopLook, p: Purpose): Generator<void, void> {
  const { W, H, T, S, line, style } = q, mode = line.mode, m = MAKES[mode], [paint, light] = HUES[p], C = line.colour, name = S.names[q.station]!, warm = q.lamp ?? T.warm, y0 = W.slabs[0]!.t0, roof = W.slabs.find((b) => b.k === 'roof')!, mid = (roof.x0 + roof.x1) / 2, crown = roof.t0 + (style === 'crystal' || style === 'brass' ? 0.72 : style === 'clean' ? 0.3 : 0.42);
  // Over the roof, both ways along the street.
  emblem(s, p, mid, crown, mode === 'rail' ? 7 : 0, mode === 'rail' ? 1 : 0.8, T.metal); if (mode === 'rail') emblem(s, p, mid, crown, -7, 1, T.metal); yield;
  // A painted band along the back of it with studs that light up, for whoever is across the road.
  { const x = roof.x1 + 0.05, z0 = roof.z0 + 0.1, z1 = roof.z1 - 0.1, t = roof.t0 + 0.02, b = t - 0.34; s.use(Mat.Metal, paint); s.quad(x, b, z1, x, b, z0, x, t, z0, x, t, z1); s.use(Mat.Lamp, light, light, 3.6); const n = Math.round((z1 - z0) / 1.1); for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) / n) * (z1 - z0); s.quad(x + 0.01, b + 0.12, z + 0.06, x + 0.01, b + 0.12, z - 0.06, x + 0.01, b + 0.22, z - 0.06, x + 0.01, b + 0.22, z + 0.06); } }
  yield;
  /** A plate with the name on it, lit, to be read from both ends of the street. */
  const plate = (x: number, y: number, z: number, hw: number) => { const hh = (hw * 56) / 512; s.use(Mat.Metal, T.steel); slabBox(s, x - hw - 0.05, x + hw + 0.05, y - hh - 0.05, y + hh + 0.05, z - 0.05, z + 0.05); s.use(Mat.Lightbox, T.board, T.ink, 1.7); s.sign(x, y, z + 0.056, hw, hh, name, 0); s.sign(x, y, z - 0.056, hw, hh, name, Math.PI); };
  if (mode === 'tram') {
    // Tall enough to be seen over a parked lorry, at the end people come from.
    const x = m.plat.x1 - 0.85, z = -m.plat.hz + 0.7, h = 4.9; s.use(Mat.Metal, T.steel); s.rod(x, y0, z, x, y0 + h, z, 0.075, 0.055, 8); s.turned(x, y0, z, [[0.24, 0], [0.24, 0.1], [0.11, 0.35]], 8);
    s.use(Mat.Metal, dim(C, 0.8)); slabBox(s, x - 0.42, x + 0.42, y0 + 3.72, y0 + 4.5, z - 0.05, z + 0.05); s.use(Mat.Lamp, C, C, 2.4); for (const e of [-0.056, 0.056]) s.quad(x - 0.36, y0 + 3.78, z + e, x + 0.36, y0 + 3.78, z + e, x + 0.36, y0 + 4.44, z + e, x - 0.36, y0 + 4.44, z + e);
    // A tram from in front: a body, two windows, two lamps.
    s.use(Mat.Lamp, [1, 1, 0.95], C, 2.6); for (const e of [-0.06, 0.06]) for (const [a, b, c, d] of [[-0.17, 0.17, 3.92, 3.98], [-0.17, -0.11, 3.92, 4.3], [0.11, 0.17, 3.92, 4.3], [-0.17, 0.17, 4.26, 4.32], [-0.17, 0.17, 4.06, 4.1], [-0.02, 0.02, 4.1, 4.3]] as const) s.quad(x + a, y0 + c, z + e, x + b, y0 + c, z + e, x + b, y0 + d, z + e, x + a, y0 + d, z + e);
    plate(x, y0 + 3.45, z, 1.0); emblem(s, p, x, y0 + h - 0.1, z, 0.5, T.metal); return;
  }
  const wz = W.way[1], g = -H;
  if (mode === 'rail') {
    const st = W.slabs.find((b) => b.k === 'stair')!, a = st.x0 - 0.22, b = st.x1 + 0.22, z = wz - 0.9, h = 4.1, mx = (a + b) / 2, r = (b - a) / 2;
    // The way in: an arch as they build them here, the name across it, the town's trade on top.
    if (style === 'brass') { s.use(Mat.Metal, T.metal); for (const x of [a, b]) s.turned(x, g - 0.3, z, [[0.3, 0], [0.3, 0.6], [0.16, 0.8], [0.13, h - 0.6], [0.26, h - 0.1], [0.26, h + 0.1]], 10); s.use(Mat.Metal, T.steel); for (let i = 0; i < 10; i++) { const u = (i / 10) * Math.PI, v = ((i + 1) / 10) * Math.PI; s.rod(mx + Math.cos(u) * r, g + h - 0.2 + Math.sin(u) * r * 0.8, z, mx + Math.cos(v) * r, g + h - 0.2 + Math.sin(v) * r * 0.8, z, 0.1, 0.1, 5); s.rod(mx + Math.cos(u) * r, g + h - 0.2 + Math.sin(u) * r * 0.8, z, mx + Math.cos(u) * r * 0.55, g + h - 0.2 + Math.sin(u) * r * 0.42, z, 0.035, 0.035, 4); } }
    else if (style === 'clean') { s.use(Mat.Plain, T.body); slabBox(s, a - 0.18, a + 0.08, g, g + h + 0.5, z - 0.5, z + 0.5); slabBox(s, b - 0.08, b + 0.18, g, g + h + 0.5, z - 0.5, z + 0.5); slabBox(s, a - 0.18, b + 0.18, g + h + 0.2, g + h + 0.5, z - 0.9, z + 0.9); s.use(Mat.Lamp, light, light, 5); slabBox(s, a + 0.082, a + 0.1, g + 0.4, g + h + 0.2, z - 0.05, z + 0.05, 'tb'); slabBox(s, b - 0.1, b - 0.082, g + 0.4, g + h + 0.2, z - 0.05, z + 0.05, 'tb'); }
    else if (style === 'patched') { for (const [x, c] of [[a, [0.3, 0.1, 0.04]], [b, [0.08, 0.17, 0.16]]] as const) { s.use(Mat.Metal, c as unknown as Rgb); s.rod(x, g - 0.3, z, x, g + h + 0.7, z, 0.14, 0.14, 4); s.rod(x, g + h - 0.8, z, mx, g + h + 0.7, z, 0.07, 0.07, 4); } s.use(Mat.Metal, paint); slabBox(s, a - 0.35, b + 0.35, g + h + 0.62, g + h + 0.72, z - 0.7, z + 0.8); s.use(Mat.Lamp, light, light, 6); for (let i = 0; i <= 6; i++) s.bulb(a + ((b - a) * i) / 6, g + h + 0.52, z + 0.72, 0.07); }
    else if (style === 'crystal') { for (const x of [a, b]) { s.use(Mat.Metal, [0.16, 0.15, 0.28]); s.turned(x, g - 0.3, z, [[0.4, 0], [0.26, 1.4], [0.18, h], [0, h + 2.4]], 5); s.use(Mat.Lamp, light, light, 4); s.rod(x, g + 0.4, z + 0.3, x, g + h - 0.2, z + 0.2, 0.03, 0.03, 3); } s.use(Mat.Metal, [0.22, 0.2, 0.4]); for (const e of [-1, 1]) s.rod(mx + e * r, g + h - 0.3, z, mx, g + h + 1.1, z, 0.13, 0.05, 4); }
    else { s.use(Mat.Plain, [0.17, 0.11, 0.06]); for (const e of [-1, 1]) s.bend([[mx + e * r, g - 0.3, z], [mx + e * r * 1.08, g + h * 0.55, z], [mx + e * r * 0.8, g + h, z], [mx, g + h + 0.75, z]], 0.24, 0.12, 6); s.use(Mat.Leaf, [0.06, 0.15, 0.04]); for (const [e, h1] of [[-0.8, 0.15], [0.8, 0.2], [-0.35, 0.65], [0.4, 0.68]] as const) s.egg(mx + e * r, g + h + h1, z, 0.55, 0.32, 0.5, 7, 4); }
    plate(mx, g + h - 0.38, z + 0.12, Math.min(1.5, r + 0.35)); emblem(s, p, mx, g + h + (style === 'clean' ? 0.45 : style === 'crystal' ? 1.0 : 0.72), z, 0.85, T.metal); yield;
    // The stairs are the town's colour down the side, with a light at every fifth step; and lamps under the platform, for the street below.
    const n = 9; for (const e of [st.x0 - 0.012, st.x1 + 0.012]) for (let i = 0; i < n; i++) { const u = i / n, v = (i + 0.86) / n, Y = (t: number) => st.t0 + (st.t1 - st.t0) * t, Z = (t: number) => st.z0 + (st.z1 - st.z0) * t; s.use(Mat.Metal, paint); s.quad(e, Y(u) - 0.42, Z(u), e, Y(v) - 0.42, Z(v), e, Y(v) + 0.1, Z(v), e, Y(u) + 0.1, Z(u)); s.use(Mat.Lamp, light, light, 3); const w = (u + v) / 2; s.quad(e * 1.0015, Y(w) - 0.2, Z(w) - 0.12, e * 1.0015, Y(w) - 0.2, Z(w) + 0.12, e * 1.0015, Y(w) - 0.1, Z(w) + 0.12, e * 1.0015, Y(w) - 0.1, Z(w) - 0.12); }
  } else {
    // Something to see over the roofs, on top of the lifts; and at their feet, a hood over the way in.
    const c = roof.x1 - 0.2, ax = W.shafts[0]!.x0; emblem(s, p, (ax + c) / 2, roof.t0 + 0.1, 0, 1.35, T.metal);
    for (const f of W.shafts) { const z = f.out < 0 ? f.z0 : f.z1, e = f.out; s.use(Mat.Metal, paint); s.quad(f.x0 - 0.2, g + 2.95, z, f.x1 + 0.2, g + 2.95, z, f.x1 + 0.2, g + 2.6, z + e * 1.3, f.x0 - 0.2, g + 2.6, z + e * 1.3); s.use(Mat.Lamp, light, light, 4); slabBox(s, f.x0 - 0.2, f.x1 + 0.2, g + 2.56, g + 2.62, z + e * 1.3 - 0.03, z + e * 1.3 + 0.03); }
    // Rings up the shaft, brighter towards the top, so that it reads as a way up from a street away.
    const n = Math.max(3, Math.round(H / 9)); for (let i = 1; i < n; i++) { const y = g + (H * i) / n, x0 = W.shafts[0]!.x0 - 0.04, x1 = W.shafts[0]!.x1 + 0.04; s.use(Mat.Lamp, i % 2 ? light : C, light, 2 + (3 * i) / n); for (const [z0, z1] of [[-2.4, 2.4]] as const) { s.quad(x1, y, z1, x1, y, z0, x1, y + 0.16, z0, x1, y + 0.16, z1); s.quad(x0, y, z0, x1, y, z0, x1, y + 0.16, z0, x0, y + 0.16, z0); s.quad(x1, y, z1, x0, y, z1, x0, y + 0.16, z1, x1, y + 0.16, z1); } }
    plate((ax + W.shafts[0]!.x1) / 2, g + 3.35, 3.7, 1.15); 
  }
  yield;
  // Under the deck.
  s.use(Mat.Lamp, warm, warm, 5); const d = W.slabs[0]!; for (let i = 0; i < 5; i++) { const z = d.z0 + ((i + 0.5) / 5) * (d.z1 - d.z0), x = (d.x0 + d.x1) / 2, u = d.t0 - d.d - 0.02; s.quad(x - 0.7, u, z - 0.08, x + 0.7, u, z - 0.08, x + 0.7, u, z + 0.08, x - 0.7, u, z + 0.08); } if (mode === 'rail') { }
}
