import type { Rgb } from '../../core/math';
import { Mat, type Soup } from '../streetkit';

/** What is cast, cut and bolted: himself in bronze, the posts, what cloth and screens hang on. Drawn with the street's own soup, in the frame it has been set to. */
type P3 = readonly [number, number, number];
const BRONZE: Rgb = [0.2, 0.135, 0.065], DARK: Rgb = [0.07, 0.055, 0.04], IRON: Rgb = [0.055, 0.053, 0.055], GILT: Rgb = [0.62, 0.38, 0.1], GRANITE: Rgb = [0.1, 0.097, 0.094], CHALK: Rgb = [0.7, 0.66, 0.56], GLOW: Rgb = [1, 0.72, 0.42];

/** A skin over rings: height, middle, half widths, and how square it is (1 round, towards 0 a box). Smooth all over. */
function skin(g: Soup, rows: readonly (readonly [y: number, x: number, z: number, rx: number, rz: number, sq?: number])[], n: number, s: number, oy: number, ease = 1) {
  const P = (r: (typeof rows)[number], t: number): P3 => { const c = Math.cos(t), q = Math.sin(t), e = r[5] ?? 1, k = e >= 1 ? 1 : 1 / Math.pow(Math.pow(Math.abs(c), 2 / e) + Math.pow(Math.abs(q), 2 / e), e / 2); return [(r[1] + c * k * r[3]) * s, oy + r[0] * s, (r[2] + q * k * r[4]) * s]; };
  const ids: number[][] = rows.map((r, j) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 6.2832, p = P(r, t), a = P(r, t + 0.05), b = P(r, t - 0.05), u = P(rows[Math.min(rows.length - 1, j + 1)]!, t), d = P(rows[Math.max(0, j - 1)]!, t), tx = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], ty = [u[0] - d[0], u[1] - d[1], u[2] - d[2]]; return g.v(...p, ty[1]! * tx[2]! - ty[2]! * tx[1]! + 1e-7, (ty[2]! * tx[0]! - ty[0]! * tx[2]!) * ease, ty[0]! * tx[1]! - ty[1]! * tx[0]!); }));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = ids[j]![i]!, b = ids[j]![i + 1]!, c = ids[j + 1]![i + 1]!, d = ids[j + 1]![i]!; g.tri(a, b, c); g.tri(a, c, d); }
}
/** A limb: thick along a bent line, without seams. */
function limb(g: Soup, pts: readonly P3[], r: readonly number[], n: number, s: number, oy: number) {
  let px: P3 = [1, 0, 0]; const rings = pts.map((p, j) => { const a = pts[Math.max(0, j - 1)]!, b = pts[Math.min(pts.length - 1, j + 1)]!, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, z = d.map((q) => q / l); let x = [px[0], px[1], px[2]]; const k = x[0]! * z[0]! + x[1]! * z[1]! + x[2]! * z[2]!; x = x.map((q, i) => q - z[i]! * k); let m = Math.hypot(...x); if (m < 0.1) { x = [0, 0, 1]; m = 1; } x = x.map((q) => q / m); px = x as unknown as P3; const y = [z[1]! * x[2]! - z[2]! * x[1]!, z[2]! * x[0]! - z[0]! * x[2]!, z[0]! * x[1]! - z[1]! * x[0]!]; return Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 6.2832, c = Math.cos(t), q = Math.sin(t), o = [0, 1, 2].map((h) => x[h]! * c + y[h]! * q); return g.v((p[0] + o[0]! * r[j]!) * s, oy + (p[1] + o[1]! * r[j]!) * s, (p[2] + o[2]! * r[j]!) * s, o[0]!, o[1]!, o[2]!); }); });
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { g.tri(rings[j]![i]!, rings[j]![i + 1]!, rings[j + 1]![i + 1]!); g.tri(rings[j]![i]!, rings[j + 1]![i + 1]!, rings[j + 1]![i]!); }
}
function block(g: Soup, x: number, y: number, z: number, hx: number, hy: number, hz: number) {
  const X = [x - hx, x + hx], Y = [y - hy, y + hy], Z = [z - hz, z + hz];
  g.quad(X[0]!, Y[1]!, Z[1]!, X[1]!, Y[1]!, Z[1]!, X[1]!, Y[0]!, Z[1]!, X[0]!, Y[0]!, Z[1]!); g.quad(X[1]!, Y[1]!, Z[0]!, X[0]!, Y[1]!, Z[0]!, X[0]!, Y[0]!, Z[0]!, X[1]!, Y[0]!, Z[0]!); g.quad(X[1]!, Y[1]!, Z[1]!, X[1]!, Y[1]!, Z[0]!, X[1]!, Y[0]!, Z[0]!, X[1]!, Y[0]!, Z[1]!); g.quad(X[0]!, Y[1]!, Z[0]!, X[0]!, Y[1]!, Z[1]!, X[0]!, Y[0]!, Z[1]!, X[0]!, Y[0]!, Z[0]!); g.quad(X[0]!, Y[1]!, Z[0]!, X[1]!, Y[1]!, Z[0]!, X[1]!, Y[1]!, Z[1]!, X[0]!, Y[1]!, Z[1]!); g.quad(X[0]!, Y[0]!, Z[1]!, X[1]!, Y[0]!, Z[1]!, X[1]!, Y[0]!, Z[0]!, X[0]!, Y[0]!, Z[0]!);
}
/** His boots, which are bolted down. Up to the knee. */
export function boots(g: Soup, H: number, n = 12, metal: Rgb = BRONZE) {
  const s = H / 2.24; g.use(Mat.Metal, metal);
  for (const e of [-1, 1]) { const x = e * 0.17, z = e > 0 ? 0.1 : -0.06; skin(g, [[0, x * 1.06, z + 0.08, 0.085, 0.2, 0.7], [0.05, x * 1.06, z + 0.08, 0.088, 0.205, 0.8], [0.1, x * 1.05, z + 0.06, 0.08, 0.17], [0.15, x * 1.03, z, 0.072, 0.1], [0.24, x, z - 0.02, 0.072, 0.082], [0.42, x, z - 0.03, 0.094, 0.1], [0.55, x * 0.98, z - 0.02, 0.1, 0.105], [0.57, x * 0.98, z - 0.02, 0.112, 0.118], [0.6, x * 0.98, z - 0.02, 0.112, 0.118], [0.6, x * 0.98, z - 0.02, 0.02, 0.02]], n, s, 0); }
}
/**
 * The rest of him, `H` from sole to crown, looking out over +z with the Rule stood beside him. `bent` puts a bend in the Rule; `scarf` is what
 * it says. He is all tunic, cape and chin: from below, which is where one is, that is what there is.
 */
export function himselfIn(g: Soup, H: number, o: { n?: number; metal?: Rgb; bent?: boolean; scarf?: readonly [Rgb, Rgb] } = {}) {
  const s = H / 2.24, n = o.n ?? 16, M = o.metal ?? BRONZE, D: Rgb = [M[0] * 0.45, M[1] * 0.45, M[2] * 0.5], HI: Rgb = [M[0] * 1.6, M[1] * 1.5, M[2] * 1.3]; g.use(Mat.Metal, M);
  for (const e of [-1, 1]) limb(g, [[e * 0.17, 0.57, e > 0 ? 0.08 : -0.08], [e * 0.185, 0.72, e > 0 ? 0.07 : -0.04], [e * 0.16, 0.9, 0.01], [e * 0.1, 1.04, 0]], [0.1, 0.135, 0.145, 0.13], n, s, 0);
  // Tunic: skirts, waist, and a chest that has been helped.
  skin(g, [[0.8, 0, 0, 0.315, 0.225, 0.9], [0.84, 0, 0, 0.318, 0.228, 0.9], [1.0, 0, 0, 0.262, 0.19], [1.08, 0, 0, 0.228, 0.165], [1.2, 0, 0.012, 0.248, 0.185, 0.95], [1.34, 0, 0.03, 0.296, 0.218, 0.9], [1.46, 0, 0.02, 0.312, 0.205, 0.85], [1.55, 0, -0.005, 0.28, 0.155, 0.85], [1.61, 0, -0.015, 0.17, 0.115], [1.64, 0, -0.01, 0.1, 0.095]], n + 6, s, 0);
  g.use(Mat.Metal, D); skin(g, [[1.045, 0, 0, 0.25, 0.184], [1.05, 0, 0, 0.256, 0.19], [1.11, 0, 0, 0.25, 0.186], [1.115, 0, 0, 0.243, 0.18]], n + 6, s, 0); g.use(Mat.Metal, HI); block(g, 0, 1.08 * s, 0.188 * s, 0.05 * s, 0.036 * s, 0.012 * s);
  // A sash from the shoulder, buttons, and the medals, which are for posture.
  limb(g, [[0.25, 1.52, 0.07], [0.15, 1.4, 0.212], [0.02, 1.25, 0.212], [-0.14, 1.12, 0.165], [-0.235, 1.06, 0.04]], [0.03, 0.034, 0.034, 0.034, 0.026], 6, s, 0);
  for (let i = 0; i < 9; i++) { const x = -0.075 - (i % 3) * 0.06, y = 1.42 - Math.floor(i / 3) * 0.055, z = 0.235 - (i % 3) * 0.02; block(g, x * s, y * s, z * s, 0.022 * s, 0.014 * s, 0.01 * s); g.egg(x * s, (y - 0.024) * s, z * s, 0.014 * s, 0.014 * s, 0.01 * s, 6, 3); }
  for (const e of [-1, 1]) { skin(g, [[1.525, e * 0.325, -0.005, 0.1, 0.1], [1.555, e * 0.325, -0.005, 0.112, 0.112], [1.585, e * 0.315, -0.005, 0.1, 0.1], [1.595, e * 0.3, -0.005, 0.01, 0.01]], n, s, 0); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; g.rod((e * 0.325 + Math.cos(a) * 0.1) * s, 1.53 * s, Math.sin(a) * 0.1 * s, (e * 0.33 + Math.cos(a) * 0.108) * s, 1.46 * s, Math.sin(a) * 0.108 * s, 0.014 * s, 0.01 * s, 4); } }
  // Left fist on the hip; the right has the Rule.
  g.use(Mat.Metal, M); limb(g, [[0.3, 1.52, 0], [0.4, 1.42, -0.03], [0.52, 1.25, -0.06], [0.45, 1.15, 0.03], [0.3, 1.1, 0.14]], [0.1, 0.098, 0.078, 0.068, 0.056], n, s, 0); g.egg(0.285 * s, 1.1 * s, 0.16 * s, 0.062 * s, 0.056 * s, 0.062 * s, 8, 5);
  limb(g, [[-0.3, 1.52, 0], [-0.41, 1.43, 0.02], [-0.5, 1.27, 0.1], [-0.53, 1.25, 0.24], [-0.54, 1.29, 0.36]], [0.1, 0.096, 0.078, 0.066, 0.055], n, s, 0); g.egg(-0.545 * s, 1.31 * s, 0.4 * s, 0.056 * s, 0.07 * s, 0.056 * s, 8, 5);
  const rule = (y: number): P3 => { const t = Math.max(0, (y - 1.45) / 1.05); return o.bent ? [-0.56 - 0.62 * t * t, y - 0.3 * t * t * t, 0.4 + 0.1 * t] : [-0.56, y, 0.4]; };
  g.use(Mat.Metal, HI); for (let i = 0; i < 15; i++) { const a = rule((i / 15) * 2.5), b = rule(((i + 1) / 15) * 2.5); g.quad((a[0] - 0.04) * s, b[1] * s, (b[2] + 0.014) * s, (a[0] + 0.04) * s, b[1] * s, (b[2] + 0.014) * s, (a[0] + 0.04) * s, a[1] * s, (a[2] + 0.014) * s, (a[0] - 0.04) * s, a[1] * s, (a[2] + 0.014) * s); g.rod(a[0] * s, a[1] * s, a[2] * s, b[0] * s, b[1] * s, b[2] * s, 0.036 * s, 0.036 * s, 4); }
  g.use(Mat.Metal, D); for (let i = 0; i < 24; i++) { const y = 0.1 + i * 0.1, a = rule(y), w = i % 5 ? 0.018 : 0.036; block(g, (a[0] - 0.036 + w) * s, a[1] * s, (a[2] + 0.034) * s, w * s, 0.006 * s, 0.006 * s); }
  // The cape is having a day of its own: off the shoulders and away to one side.
  g.use(Mat.Metal, D); const C = (u: number, v: number): P3 => { const a = (u - 0.5) * (1.9 - 0.5 * v), sw = v * v * 0.55; return [(Math.sin(a) * (0.33 + 0.34 * v) + sw) * s, (1.56 - v * 1.33 + 0.1 * v * v * Math.sin(u * 7)) * s, (-Math.cos(a) * (0.13 + 0.3 * v) - 0.02 - 0.055 * (0.3 + v) * Math.sin(u * 21 + v * 2.2) - v * 0.12) * s]; }, nu = 22, nv = 9, id: number[][] = [];
  for (let j = 0; j <= nv; j++) { id.push([]); for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = C(u, v), a = C(u + 0.01, v), b = C(u, v + 0.01), x = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], y = [b[0] - p[0], b[1] - p[1], b[2] - p[2]]; id[j]!.push(g.v(...p, x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]! - 1e-6)); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { g.tri(id[j]![i]!, id[j]![i + 1]!, id[j + 1]![i + 1]!); g.tri(id[j]![i]!, id[j + 1]![i + 1]!, id[j + 1]![i]!); }
  // Collar, neck, face; and then the chin, which was modelled separately and sent for twice.
  g.use(Mat.Metal, D); skin(g, [[1.59, 0, -0.005, 0.125, 0.12], [1.7, 0, 0.012, 0.104, 0.106], [1.705, 0, 0.012, 0.09, 0.09]], n, s, 0);
  g.use(Mat.Metal, [M[0] * 1.25, M[1] * 1.2, M[2] * 1.15]); skin(g, [[1.64, 0, 0.0, 0.072, 0.075], [1.74, 0, 0.03, 0.1, 0.11], [1.8, 0, 0.03, 0.112, 0.125, 0.9], [1.88, 0, 0.022, 0.112, 0.125], [1.95, 0, 0.01, 0.112, 0.13], [2.0, 0, 0.0, 0.11, 0.128]], n, s, 0);
  skin(g, [[1.685, 0, 0.1, 0.03, 0.03], [1.69, 0, 0.115, 0.086, 0.07, 0.65], [1.73, 0, 0.145, 0.102, 0.085, 0.6], [1.775, 0, 0.13, 0.1, 0.075, 0.7], [1.8, 0, 0.1, 0.085, 0.06]], n, s, 0); g.egg(0, 1.728 * s, 0.229 * s, 0.006 * s, 0.03 * s, 0.006 * s, 5, 3);
  skin(g, [[1.845, 0, 0.145, 0.034, 0.05], [1.87, 0, 0.142, 0.03, 0.052], [1.93, 0, 0.126, 0.016, 0.03], [1.945, 0, 0.12, 0.01, 0.02]], 8, s, 0); for (const e of [-1, 1]) { limb(g, [[e * 0.015, 1.935, 0.146], [e * 0.055, 1.948, 0.138], [e * 0.1, 1.932, 0.09]], [0.014, 0.018, 0.01], 6, s, 0); g.egg(e * 0.05 * s, 1.912 * s, 0.126 * s, 0.022 * s, 0.014 * s, 0.016 * s, 7, 4); g.egg(e * 0.118 * s, 1.88 * s, 0.01 * s, 0.014 * s, 0.036 * s, 0.024 * s, 7, 4); limb(g, [[e * 0.035, 1.822, 0.152], [e * 0.0, 1.826, 0.16]], [0.006, 0.009], 5, s, 0); limb(g, [[e * 0.1, 1.96, -0.02], [e * 0.128, 1.9, -0.07], [e * 0.16, 1.9, -0.14]], [0.03, 0.03, 0.008], 6, s, 0); }
  // The hat. Let out four times.
  g.use(Mat.Metal, D); skin(g, [[1.965, 0, 0.005, 0.126, 0.145], [2.02, 0, 0.0, 0.13, 0.15], [2.025, 0, 0.0, 0.13, 0.15]], n, s, 0); g.use(Mat.Metal, M); skin(g, [[2.02, 0, 0, 0.13, 0.148], [2.1, 0, -0.005, 0.185, 0.195], [2.155, 0, 0.005, 0.212, 0.222], [2.18, 0, 0.0, 0.2, 0.21], [2.24, 0, 0.03, 0.03, 0.03]], n + 4, s, 0);
  g.use(Mat.Metal, HI); skin(g, [[1.975, 0, 0.1, 0.135, 0.12, 0.9], [1.955, 0, 0.145, 0.12, 0.115, 0.9], [1.945, 0, 0.16, 0.02, 0.02]], n, s, 0); const d = g.v(0, 2.155 * s, 0.245 * s, 0, 0, 1), e1 = g.v(0.045 * s, 2.095 * s, 0.215 * s, 0.4, 0, 1), e2 = g.v(-0.045 * s, 2.095 * s, 0.215 * s, -0.4, 0, 1), e3 = g.v(0, 2.035 * s, 0.175 * s, 0, 0, 1); g.tri(d, e1, e3); g.tri(d, e3, e2);
  if (o.scarf) { const [A, B] = o.scarf, ring = Array.from({ length: 15 }, (_, i): P3 => { const a = (i / 14) * 6.2832; return [Math.sin(a) * 0.15, 1.64 + 0.03 * Math.cos(a), Math.cos(a) * 0.14 + 0.02]; }); for (let i = 0; i < 14; i++) { g.use(Mat.Cloth, i % 2 ? A : B); limb(g, [ring[i]!, ring[i + 1]!], [0.052, 0.052], 8, s, 0); } for (let i = 0; i < 9; i++) { g.use(Mat.Cloth, i % 2 ? A : B); const y = 1.62 - i * 0.075, z = 0.19 + 0.045 * Math.sin(i * 0.6); block(g, (0.11 + i * 0.012) * s, y * s, z * s, 0.062 * s, 0.038 * s, 0.014 * s); } }
}
/** What he stands on, over what is there already: the mark's own shape, with a step. Height of it returned. */
export function plinth(g: Soup, w: number): number { g.use(Mat.Plate, GRANITE, [0.13, 0.126, 0.12], 2.2); block(g, 0, 0.35, 0, w, 0.35, w); block(g, 0, 1.0, 0, w * 0.82, 0.32, w * 0.82); g.use(Mat.Metal, GILT); block(g, 0, 0.72, 0, w * 0.86, 0.03, w * 0.86); return 1.32; }

/** A post at the kerb: two horns, a frame with room for a picture, and a lamp over that. `tip`: its horns look at the sky. Front is +z, the pavement. */
export function post(g: Soup, H: number, tip: boolean, worn: boolean) {
  const B: Rgb = worn ? [0.11, 0.06, 0.035] : IRON; g.use(Mat.Plate, GRANITE, GRANITE, 1); block(g, 0, 0.16, 0, 0.36, 0.3, 0.36); g.use(Mat.Metal, B);
  g.turned(0, 0.46, 0, [[0.2, 0], [0.2, 0.1], [0.12, 0.22], [0.095, 0.3], [0.075, H - 1.2], [0.11, H - 1.15], [0.11, H - 1.05], [0.06, H - 0.95], [0.05, H - 0.55]], 4); g.use(Mat.Metal, GILT); g.turned(0, H - 0.1, 0, [[0.01, 0], [0.16, 0.2], [0.01, 0.42]], 4, 1, 0.35);
  // Frame.
  g.use(Mat.Metal, B); block(g, 0, 1.78, 0.14, 0.44, 0.58, 0.035); g.use(Mat.Metal, GILT); for (const e of [-1, 1]) { block(g, e * 0.425, 1.78, 0.18, 0.022, 0.58, 0.02); block(g, 0, 1.78 + e * 0.565, 0.18, 0.44, 0.022, 0.02); } g.use(Mat.Metal, B); g.bend([[0, 2.36, 0.1], [0, 2.62, 0.2], [0, 2.6, 0.42]], 0.025, 0.02, 4); g.use(Mat.Lamp, GLOW, GLOW, 5); block(g, 0, 2.54, 0.42, 0.26, 0.02, 0.05); g.use(Mat.Metal, B); block(g, 0, 2.585, 0.42, 0.29, 0.03, 0.08);
  for (const e of [-1, 1]) {
    const y = H - 0.75, d: P3 = tip ? [e * 0.35, 0.93, 0.12] : [e * 0.93, -0.16, 0.34], p = (t: number, r = 0): P3 => [e * 0.12 + d[0] * t, y + d[1] * t + r, d[2] * t]; g.use(Mat.Metal, B); g.rod(0, y, 0, ...p(0.16), 0.05, 0.06, 6); g.egg(...p(0.18), 0.11, 0.11, 0.11, 8, 5);
    const N = 12, rr = [0.06, 0.085, 0.13, 0.2, 0.31, 0.36], tt = [0.2, 0.42, 0.62, 0.78, 0.9, 0.93], u: P3 = Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], x = norm(crossed(d, u)), v = crossed(x, d); let was: number[] = []; for (let j = 0; j < 6; j++) { const c = p(tt[j]!), now = Array.from({ length: N + 1 }, (_, i) => { const a = (i / N) * 6.2832, q = [0, 1, 2].map((k) => x[k]! * Math.cos(a) + v[k]! * Math.sin(a)); return g.v(c[0] + q[0]! * rr[j]!, c[1] + q[1]! * rr[j]!, c[2] + q[2]! * rr[j]!, q[0]! - d[0] * 0.4, q[1]! - d[1] * 0.4, q[2]! - d[2] * 0.4); }); if (was.length) for (let i = 0; i < N; i++) { g.tri(was[i]!, was[i + 1]!, now[i + 1]!); g.tri(was[i]!, now[i + 1]!, now[i]!); } was = now; }
    g.use(Mat.Metal, GILT); g.egg(...p(0.72), 0.06, 0.06, 0.06, 7, 4);
  }
}
const crossed = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** The pole a length of cloth hangs from, and the rope that holds it, tied off at the foot where somebody could reach it. Frame: the hook, z 0 the wall. `low` is the ground, seen from the hook. */
export function pole(g: Soup, w: number, low: number, gilt: boolean) {
  const B: Rgb = gilt ? GILT : [0.3, 0.19, 0.08]; g.use(Mat.Metal, B); g.rod(-w - 0.4, 0.05, 0.85, w + 0.4, 0.05, 0.85, 0.075, 0.075, 6); for (const e of [-1, 1]) { g.turned(e * (w + 0.5), -0.17, 0.85, [[0.01, 0], [0.16, 0.22], [0.01, 0.44]], 4); g.rod(e * w * 0.8, 0.05, 0.85, e * w * 0.8, 0.5, -0.1, 0.045, 0.045, 4); g.rod(e * w * 0.8, 0.0, 0.85, e * w * 0.8, -0.5, -0.1, 0.03, 0.03, 4); }
  const x = w + 0.3; g.use(Mat.Cloth, CHALK); g.rod(x, 0, 0.84, x, low + 1.15, 0.3, 0.016, 0.016, 3); g.use(Mat.Metal, DARK); block(g, x, low + 1.15, 0.12, 0.13, 0.2, 0.1); g.rod(x - 0.2, low + 1.2, 0.3, x + 0.2, low + 1.2, 0.3, 0.03, 0.03, 5); g.use(Mat.Cloth, CHALK); g.turned(x, low + 0.98, 0.3, [[0.07, 0], [0.11, 0.08], [0.1, 0.2], [0.06, 0.3]], 7);
}
/** What a great screen is bolted into, and the cabinet under it that somebody has a key to. Frame: the middle of the picture, z 0 a little off the wall. */
export function casing(g: Soup, w: number, h: number, low: number, back: number, open: boolean) {
  const X = w, Y = h / 2; g.use(Mat.Plate, IRON, [0.08, 0.078, 0.08], 1.6); block(g, 0, 0, -0.34, X + 0.35, Y + 0.35, 0.26); g.use(Mat.Metal, GILT); for (const e of [-1, 1]) { block(g, e * (X + 0.24), 0, -0.02, 0.1, Y + 0.34, 0.1); block(g, 0, e * (Y + 0.24), -0.02, X + 0.34, 0.1, 0.1); } g.use(Mat.Metal, IRON); block(g, 0, Y + 0.62, 0.25, X + 0.5, 0.07, 0.5);
  for (const e of [-1, 1]) for (const f of [-1, 1]) g.rod(e * X * 0.8, f * Y * 0.8, -0.4, e * X * 0.8, f * Y * 0.8 + 0.8, back - 0.05, 0.06, 0.06, 4); g.rod(0, -Y, -0.4, 0, low + 2, back + 0.12, 0.05, 0.05, 5);
  const y = low + 1.35, z = back + 0.16; g.use(Mat.Plate, [0.16, 0.15, 0.14], IRON, 0.9); block(g, 0, y, z, 0.42, 0.62, 0.16); g.use(Mat.Lamp, open ? [0.2, 1, 0.45] : [1, 0.25, 0.1], GLOW, 5); block(g, 0.28, y + 0.5, z + 0.17, 0.035, 0.035, 0.015); g.use(Mat.Metal, GILT); g.rod(-0.3, y - 0.12, z + 0.2, -0.3, y + 0.12, z + 0.2, 0.02, 0.02, 4);
}
/** Stone round a relief, lamps along its foot. Frame: its middle, z 0 its face. */
export function surround(g: Soup, w: number, h: number) { const Y = h / 2; g.use(Mat.Plain, [0.2, 0.19, 0.175]); for (const e of [-1, 1]) { block(g, e * (w + 0.3), 0, -0.1, 0.3, Y + 0.5, 0.45); block(g, 0, e * (Y + 0.28), -0.1, w + 0.1, 0.28, 0.42); } block(g, 0, Y + 0.75, 0, w + 0.9, 0.2, 0.62); g.use(Mat.Metal, IRON); block(g, 0, -Y - 0.1, 0.75, w * 0.9, 0.08, 0.14); g.use(Mat.Lamp, GLOW, GLOW, 7); for (let i = 0; i < 6; i++) block(g, ((i + 0.5) / 6 - 0.5) * 2 * w * 0.88, -Y + 0.0, 0.75, 0.28, 0.03, 0.07); }
/** Four fans and a battery, with a pole behind for what it pulls. Flies along +x, and is a metre and a half across. */
export function mule(g: Soup) { g.use(Mat.Plate, IRON, GILT, 0.6); g.egg(0, 0, 0, 0.9, 0.34, 0.42, 10, 6); g.use(Mat.Metal, IRON); for (const a of [-1, 1]) for (const b of [-1, 1]) { g.rod(a * 0.4, 0.05, b * 0.2, a * 0.85, 0.2, b * 0.85, 0.05, 0.05, 5); g.turned(a * 0.9, 0.12, b * 0.9, [[0.42, 0], [0.46, 0.05], [0.46, 0.16], [0.42, 0.2]], 12); g.use(Mat.Plain, [0.02, 0.02, 0.022]); g.turned(a * 0.9, 0.2, b * 0.9, [[0.4, 0], [0.05, 0.03], [0.001, 0.05]], 10); g.use(Mat.Metal, IRON); } g.rod(-0.8, 0, 0, -2.2, 0.05, 0, 0.03, 0.03, 4); g.rod(-2.2, 0.9, 0, -2.2, -0.9, 0, 0.035, 0.035, 5); g.use(Mat.Lamp, [1, 0.12, 0.06], GLOW, 8); g.egg(0.85, -0.1, 0, 0.09, 0.09, 0.09, 6, 4); g.use(Mat.Lamp, [1, 0.8, 0.6], GLOW, 6); g.egg(-0.5, -0.32, 0, 0.1, 0.06, 0.1, 6, 3); }
