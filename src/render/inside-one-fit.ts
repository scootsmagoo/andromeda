import type { Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import { arch, blend, type P3, type Piece } from './civic/kit';
import { Mat, dim, type Hall } from './inside-one-hall';

/** What rooms are fitted out with: floors, walls with ways through them, windows, roofs to look up at, stairs, and things to sit on or stand behind. Each draws itself and says what of it is solid. */
export const GOLD: Rgb = [0.62, 0.4, 0.11], PAPER: Rgb = [0.6, 0.56, 0.45], INK: Rgb = [0.03, 0.028, 0.03];
export type Pave = 'check' | 'plank' | 'plate' | 'border' | 'ring';
/** A floor laid in pieces, a little uneven in colour as floors are. */
export function pave(d: Hall, p: Piece, x0: number, x1: number, z0: number, z1: number, kind: Pave = 'check', y = 0, size = 1.6, c1 = d.look.floor, c2 = d.look.floor2) {
  const tone = (i: number, j: number) => 0.86 + ((hash32(d.of.seed, i + 99, j + 99) & 255) / 255) * 0.28, F = (a: number, b: number, c: number, e: number) => p.face([a, y, c], [b, y, c], [b, y, e], [a, y, e]);
  if (kind === 'plate') { p.use(Mat.Plate, c1, c2, 1.9); F(x0, x1, z0, z1); return; }
  p.use(Mat.Plain, dim(c2, 0.45)); p.face([x0, y - 0.045, z0], [x1, y - 0.045, z0], [x1, y - 0.045, z1], [x0, y - 0.045, z1]);
  const w = kind === 'plank' ? 0.55 : size, l = kind === 'plank' ? 4.6 : size, n = Math.max(1, Math.round((x1 - x0) / w)), m = Math.max(1, Math.round((z1 - z0) / l)), sx = (x1 - x0) / n, sz = (z1 - z0) / m, g = 0.018, edge = Math.min(n, m) > 6 ? 2 : 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const rim = i < edge || j < edge || i >= n - edge || j >= m - edge, dark = kind === 'check' ? (i + j) % 2 === 1 : kind === 'border' ? (rim ? (i + j) % 2 === 0 : (i % 4 === 0 && j % 4 === 0)) : kind === 'ring' ? Math.abs(Math.hypot(i + 0.5 - n / 2, j + 0.5 - m / 2) % 5 - 2.5) < 0.6 : (hash32(i, j, d.of.seed) & 7) === 0, off = kind === 'plank' ? ((i * 0.37) % 1) * sz : 0;
    p.use(Mat.Plain, dim(dark ? c2 : c1, tone(i, j))); const za = z0 + j * sz + off, zb = Math.min(z1, za + sz); F(x0 + i * sx + g, x0 + (i + 1) * sx - g, za + g, zb - g); if (off && !j) F(x0 + i * sx + g, x0 + (i + 1) * sx - g, z0 + g, z0 + off - g);
  }
}

export interface Way { /** Middle of it along the wall, how wide, how high. */ c: number; w: number; h: number; round?: boolean }
/**
 * A wall along x (or along z, when `turned`) at `at`, seen from both sides, with ways through it. Skirting, boarding to the height of
 * an elbow and a cornice, as in any building somebody was proud of. `solid` for one between rooms; the outer ones are the edge of the plan already.
 */
export function wall(d: Hall, p: Piece, turned: boolean, at: number, from: number, to: number, h: number, o: { ways?: Way[]; th?: number; solid?: boolean; dado?: number; c?: Rgb; mat?: 'plain' | 'plate' | 'tile' | 'brick'; k?: number; bare?: boolean; base?: number } = {}) {
  const th = o.th ?? 0.3, L = d.look, c = o.c ?? L.wall, ways = [...(o.ways ?? [])].sort((a, b) => a.c - b.c), y0 = o.base ?? 0, dado = o.dado ?? 1.15, mat = o.mat ?? 'plain';
  const box = (u: number, v: number, a: number, b: number, off: number) => { if (v - u < 0.02 || b - a < 0.01) return; if (turned) p.box(at, (a + b) / 2, (u + v) / 2, th / 2 + off, (b - a) / 2, (v - u) / 2); else p.box((u + v) / 2, (a + b) / 2, at, (v - u) / 2, (b - a) / 2, th / 2 + off); };
  const skin = () => p.use(mat === 'plate' ? Mat.Plate : mat === 'plain' ? Mat.Plain : Mat.Tile, c, mat === 'plain' ? c : L.wall2, o.k ?? (mat === 'plate' ? 2.4 : 0.9));
  const run = (u: number, v: number) => {
    if (v - u < 0.03) return; skin(); box(u, v, y0 + dado, h, 0); if (dado) { p.use(Mat.Plain, L.dado); box(u, v, y0, y0 + dado, 0.03); if (!o.bare) { p.use(Mat.Metal, d.pal.metal); box(u, v, y0 + dado - 0.03, y0 + dado + 0.05, 0.06); } }
    if (!o.bare) { p.use(Mat.Plain, dim(L.dado, 0.6)); box(u, v, y0, y0 + 0.2, 0.06); p.use(Mat.Plain, blend(c, d.pal.trim, 0.6)); box(u, v, h - 0.5, h - 0.28, 0.14); box(u, v, h - 0.28, h, 0.24); }
    if (o.solid) turned ? d.solid(at, (u + v) / 2, th / 2, (v - u) / 2, h, y0) : d.solid((u + v) / 2, at, (v - u) / 2, th / 2, h, y0);
  };
  let u = from; for (const w of ways) { run(u, w.c - w.w / 2); u = w.c + w.w / 2; skin(); box(w.c - w.w / 2, u, y0 + w.h, h, 0); if (o.solid) turned ? d.solid(at, w.c, th / 2, w.w / 2, h, y0 + w.h) : d.solid(w.c, at, w.w / 2, th / 2, h, y0 + w.h); frame(d, p, turned, at, w, th, y0); } run(u, to);
}
/** What goes round a way through a wall. */
function frame(d: Hall, p: Piece, turned: boolean, at: number, w: Way, th: number, y = 0) {
  const T = d.style === 'patched' ? d.look.steel : blend(d.pal.trim, d.look.wall, 0.2), P = (u: number, v: number, t: number): P3 => (turned ? [at + t, v + y, u] : [u, v + y, at + t]); p.use(d.style === 'patched' || d.style === 'crystal' ? Mat.Metal : Mat.Plain, T);
  for (const e of [-1, 1]) { const u = w.c + e * (w.w / 2 + 0.12), k = P(u, w.h / 2, 0); p.box(k[0], k[1], k[2], turned ? th / 2 + 0.1 : 0.14, w.h / 2, turned ? 0.14 : th / 2 + 0.1); }
  if (w.round) { const a = arch(w.w / 2 + 0.1, w.w * 0.2, 10); for (const t of [-th / 2 - 0.05, th / 2 + 0.05]) for (let i = 1; i < a.length; i++) p.beam(P(w.c + a[i - 1]![0], w.h + a[i - 1]![1] - 0.02, t), P(w.c + a[i]![0], w.h + a[i]![1] - 0.02, t), 0.14, 0.26); }
  if (w.h < 5) { const f = P(w.c, 0.002, 0); p.box(f[0], f[1], f[2], turned ? th / 2 + 0.16 : w.w / 2, 0.01, turned ? w.w / 2 : th / 2 + 0.16); }
  const k = P(w.c, w.h + 0.14, 0); p.box(k[0], k[1], k[2], turned ? th / 2 + 0.12 : w.w / 2 + 0.3, 0.14, turned ? w.w / 2 + 0.3 : th / 2 + 0.12);
}
/** A window on a wall that faces `out` (its sign): daylight behind bars, in a frame, as the town makes them. */
export function pane(d: Hall, p: Piece, turned: boolean, at: number, out: 1 | -1, c: number, w: number, y0: number, y1: number, tint: Rgb = [1, 1, 1]) {
  const st = d.style, P = (u: number, y: number, t = 0.05): P3 => (turned ? [at + out * t, y, u] : [u, y, at + out * t]), top = st === 'brass' || st === 'organic' ? arch(w, w * (st === 'organic' ? 1.25 : 1), 10) : st === 'crystal' ? ([[-w, 0], [0, w * 1.5], [w, 0]] as [number, number][]) : null;
  d.glass(P(c - w, y0), P(c + w, y0), P(c + w, y1), P(c - w, y1), tint); if (top) for (let i = 1; i < top.length; i++) { const A = top[i - 1]!, B = top[i]!; d.glass(P(c, y1), P(c + A[0], y1 + A[1]), P(c + B[0], y1 + B[1]), P(c, y1), tint); }
  p.use(st === 'clean' || st === 'crystal' || st === 'patched' ? Mat.Metal : Mat.Plain, st === 'patched' ? d.look.steel : st === 'crystal' ? d.pal.metal : d.pal.trim); const B = (a: P3, b: P3, r: number) => p.beam(a, b, r, r);
  for (const e of [-1, 1]) B(P(c + e * (w + 0.08), y0 - 0.1, 0.1), P(c + e * (w + 0.08), y1, 0.1), 0.26); B(P(c - w - 0.3, y0 - 0.12, 0.16), P(c + w + 0.3, y0 - 0.12, 0.16), 0.24);
  if (top) for (let i = 1; i < top.length; i++) B(P(c + top[i - 1]![0] * 1.05, y1 + top[i - 1]![1] * 1.05, 0.1), P(c + top[i]![0] * 1.05, y1 + top[i]![1] * 1.05, 0.1), 0.22); else B(P(c - w - 0.2, y1 + 0.08, 0.1), P(c + w + 0.2, y1 + 0.08, 0.1), 0.26);
  p.use(Mat.Metal, dim(d.look.steel, 0.5)); const n = Math.max(2, Math.round(w / 0.55)), m = Math.max(2, Math.round((y1 - y0) / 1.3)); for (let i = 1; i < n; i++) B(P(c - w + (2 * w * i) / n, y0, 0.09), P(c - w + (2 * w * i) / n, y1 + (top ? w * 0.7 : 0), 0.09), 0.06); for (let j = 1; j <= m; j++) B(P(c - w, y0 + ((y1 - y0) * j) / m, 0.09), P(c + w, y0 + ((y1 - y0) * j) / m, 0.09), 0.06);
}
/** A pillar with a foot and a head, and solid. */
export function pillar(d: Hall, p: Piece, x: number, z: number, t: number, r: number, c = d.pal.trim, b = 0) {
  const st = d.style, h = t - b; d.post(x, z, r * 1.25, t, b);
  if (st === 'patched') { p.use(Mat.Plate, blend(d.look.steel, d.pal.paint, 0.35), d.look.steel, 1.2); p.box(x, b + 0.25, z, r * 1.5, 0.25, r * 1.5); p.use(Mat.Metal, d.look.steel); p.truss([x, b + 0.4, z], [x, t, z], r * 1.7, r * 1.7, r * 0.2); return; }
  if (st === 'organic') { p.use(Mat.Plain, d.look.wood); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + x; p.g.bend(Array.from({ length: 9 }, (_, j): P3 => { const u = j / 8, k = r * (0.62 + 1.1 * (1 - u) ** 5 + 1.5 * Math.max(0, u - 0.72)); return [x + Math.cos(a + u * 2.2) * k, b + u * h, z + Math.sin(a + u * 2.2) * k]; }), r * 0.62, r * 0.46, 6); } return; }
  const k = st === 'crystal' ? 6 : 20; p.use(Mat.Plain, c); p.box(x, b + 0.16, z, r * 1.45, 0.16, r * 1.45); p.lathe(x, b + 0.32, z, st === 'clean' ? [[r, 0], [r, h - 0.7], [r * 1.5, h - 0.33]] : [[r * 1.3, 0], [r * 1.34, 0.2], [r * 1.02, 0.42], [r, h * 0.35], [r * 0.86, h - 1.6], [r * 0.95, h - 1.45], [r * 0.9, h - 1.3], [r * 1.35, h - 0.75]], k); p.box(x, t - 0.2, z, r * 1.5, 0.2, r * 1.5);
  if (st === 'brass') { p.use(Mat.Metal, GOLD); p.ring(x, b + 1.1, z, r * 1.03, 0.05, 18); p.ring(x, t - 1.35, z, r * 0.98, 0.06, 18); }
  if (st === 'crystal' || st === 'clean') { p.use(Mat.Lamp, d.look.lamp, d.look.lamp, st === 'clean' ? 2.2 : 3); p.ring(x, t - 0.62, z, r * (st === 'clean' ? 1.3 : 1.16), 0.05, k); }
}

/**
 * The roof over a hall that runs along z: springs from `h` at the sides and rises by `rise` in the middle, with ribs every `bay` metres and
 * daylight along the top. Each way of building does its own: vault, trusses, folded glass, bent timber.
 */
export function roof(d: Hall, p: Piece, x0: number, x1: number, z0: number, z1: number, h: number, rise: number, bay = 5.5, c = d.look.wall) {
  const st = d.style, x = (x0 + x1) / 2, W = (x1 - x0) / 2, n = Math.max(2, Math.round((z1 - z0) / bay)), B = (z1 - z0) / n;
  const pts: [number, number][] = st === 'patched' ? [[-W, 0], [-W * 0.3, rise * 0.82], [0, rise], [W * 0.3, rise * 0.82], [W, 0]] : st === 'clean' ? [[-W, 0], [-W * 0.86, rise * 0.72], [-W * 0.6, rise], [0, rise], [W * 0.6, rise], [W * 0.86, rise * 0.72], [W, 0]] : arch(W, rise, 20, st === 'crystal' ? 0.85 : st === 'organic' ? 0.45 : 0);
  // The skin, with the crown of it left open for light.
  const lit = (i: number) => { const m = Math.abs((pts[i - 1]![0] + pts[i]![0]) / 2) / W; return st === 'clean' ? m < 0.45 : m < (st === 'patched' ? 0.4 : st === 'crystal' ? 0.5 : 0.24); };
  for (let i = 1; i < pts.length; i++) {
    const A = pts[i - 1]!, C = pts[i]!; if (lit(i)) { for (let j = 0; j < n; j++) { const g = 0.35; d.glass([x + A[0], h + A[1], z0 + j * B + g], [x + C[0], h + C[1], z0 + j * B + g], [x + C[0], h + C[1], z0 + (j + 1) * B - g], [x + A[0], h + A[1], z0 + (j + 1) * B - g], st === 'crystal' ? [0.8, 0.82, 1.25] : [0.85, 0.85, 0.85]); } continue; }
    p.use(st === 'patched' ? Mat.Plate : st === 'organic' ? Mat.Tile : Mat.Plain, st === 'patched' ? d.look.wall2 : st === 'organic' ? d.look.wood : c, st === 'organic' ? dim(d.look.wood, 0.7) : d.look.wall2, st === 'patched' ? 2 : 0.6); p.face([x + A[0], h + A[1], z0], [x + C[0], h + C[1], z0], [x + C[0], h + C[1], z1], [x + A[0], h + A[1], z1]);
  }
  // Ends, filled in.
  p.use(Mat.Plain, d.look.wall2); for (const [z, o] of [[z0, 1], [z1, -1]] as const) p.gable(pts, z, x, true, h, o);
  for (let j = 0; j <= n; j++) {
    const z = z0 + j * B, r = st === 'organic' ? 0.34 : 0.26; p.use(st === 'patched' || st === 'crystal' || st === 'clean' ? Mat.Metal : Mat.Plain, st === 'patched' ? d.look.steel : st === 'organic' ? dim(d.look.wood, 0.8) : st === 'crystal' ? d.pal.metal : st === 'clean' ? [0.6, 0.62, 0.64] : d.pal.trim);
    for (let i = 1; i < pts.length; i++) p.beam([x + pts[i - 1]![0], h + pts[i - 1]![1] - r * 0.5, z], [x + pts[i]![0], h + pts[i]![1] - r * 0.5, z], r * 1.3, r * 2.1);
    if (st === 'patched' || st === 'clean') { p.truss([x0, h + 0.1, z], [x1, h + 0.1, z], 0.7, 1.1, 0.075, 2.2); if (st === 'patched') for (const e of [-0.55, 0, 0.55]) p.beam([x + e * W, h + 0.5, z], [x + e * W, h + rise * (1 - Math.abs(e) * 0.6), z], 0.16); }
    else if (st === 'brass' && j % 1 === 0) { p.use(Mat.Metal, dim(GOLD, 0.8)); p.rod([x0, h + 0.2, z], [x1, h + 0.2, z], 0.05, 5); p.rod([x, h + 0.2, z], [x, h + rise - 0.3, z], 0.04, 5); }
  }
  p.use(Mat.Metal, st === 'patched' ? d.look.steel : d.pal.metal); for (let i = 2; i < pts.length - 1; i += st === 'clean' || st === 'patched' ? 1 : 4) p.beam([x + pts[i]![0], h + pts[i]![1] - 0.1, z0], [x + pts[i]![0], h + pts[i]![1] - 0.1, z1], 0.14, 0.2);
  // Light down from it, once the sun has something to say.
  const s = d.of.seed % 2 ? 1 : -1; for (let j = 0; j < n; j++) d.sunbeam([x - 0.9, h + rise - 0.4, z0 + (j + 0.22) * B], [x - 0.9, h + rise - 0.4, z0 + (j + 0.78) * B], [s * 0.42, -1, 0.12], [1, 0.95, 0.85], 1.5);
}

/** Steps up from (x, z) at `y0` to `y1`, going the way `dir` points (0 +z, 1 +x, 2 -z, 3 -x), `w` wide. Returns where they end. */
export function stairs(d: Hall, p: Piece, x: number, z: number, dir: 0 | 1 | 2 | 3, w: number, y0: number, y1: number, open = false): { x: number; z: number } {
  const n = Math.ceil((y1 - y0) / 0.3), up = (y1 - y0) / n, run = 0.46, [ux, uz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[dir], L = d.look;
  for (let i = 0; i < n; i++) {
    const cx = x + ux * (i + 0.5) * run, cz = z + uz * (i + 0.5) * run, t = y0 + (i + 1) * up, hx = ux ? run / 2 : w / 2, hz = uz ? run / 2 : w / 2, b = open ? Math.max(0, t - 0.7) : 0;
    p.use(d.style === 'patched' ? Mat.Plate : Mat.Plain, i % 2 ? L.floor : dim(L.floor, 0.9), L.floor2, 1); p.box(cx, (t + b) / 2, cz, hx, (t - b) / 2, hz); p.use(Mat.Metal, d.pal.metal); p.box(cx - ux * run * 0.46, t - 0.02, cz - uz * run * 0.46, ux ? 0.03 : hx, 0.035, uz ? 0.03 : hz); d.solid(cx, cz, hx, hz, t, b);
  }
  const ex = x + ux * n * run, ez = z + uz * n * run; for (const e of [-1, 1]) { const sx = uz * e * (w / 2 + 0.05), sz = ux * e * (w / 2 + 0.05); slope(d, p, [x + sx, y0, z + sz], [ex + sx, y1, ez + sz]); for (let i = 0; i < n; i++) d.solid(x + sx + ux * (i + 0.5) * run, z + sz + uz * (i + 0.5) * run, ux ? run / 2 : 0.05, uz ? run / 2 : 0.05, y0 + (i + 1) * up + 1, open ? Math.max(0, y0 + i * up - 0.4) : 0, 0, true); }
  return { x: ex, z: ez };
}
function slope(d: Hall, p: Piece, A: P3, B: P3) {
  const c: Rgb = d.style === 'patched' ? d.look.steel : d.style === 'brass' ? GOLD : d.pal.metal; p.use(Mat.Rail, c, c, 1.6); p.face([A[0], A[1] + 1, A[2]], [B[0], B[1] + 1, B[2]], [B[0], B[1], B[2]], [A[0], A[1], A[2]]); p.use(Mat.Metal, d.style === 'organic' ? d.look.wood : c); p.rod([A[0], A[1] + 1.03, A[2]], [B[0], B[1] + 1.03, B[2]], 0.055, 6);
}
/** A rail to lean on, along x or z, that stops people walking off the edge of things. */
export function rail(d: Hall, p: Piece, x0: number, z0: number, x1: number, z1: number, y = 0) {
  slope(d, p, [x0, y, z0], [x1, y, z1]); d.solid((x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.06, Math.abs(x1 - x0) / 2), Math.max(0.06, Math.abs(z1 - z0) / 2), y + 1.05, y, 0, true); p.use(Mat.Metal, d.pal.metal); const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.4)); for (let i = 0; i <= n; i++) p.box(x0 + ((x1 - x0) * i) / n, y + 0.53, z0 + ((z1 - z0) * i) / n, 0.05, 0.53, 0.05);
}
/** A floor over a floor. Whatever holds it up is somebody else's business. */
export function deck(d: Hall, p: Piece, x0: number, x1: number, z0: number, z1: number, y: number, kind: Pave = 'plank') {
  d.solid((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y, y - 0.4); pave(d, p, x0, x1, z0, z1, kind, y + 0.005, 1.4); p.use(Mat.Plain, dim(d.look.wall2, 0.9)); p.box((x0 + x1) / 2, y - 0.22, (z0 + z1) / 2, (x1 - x0) / 2, 0.19, (z1 - z0) / 2); p.use(Mat.Metal, d.pal.metal); for (const [a, b, c, e] of [[x0, x1, z0, z0], [x0, x1, z1, z1], [x0, x0, z0, z1], [x1, x1, z0, z1]] as const) p.box((a + b) / 2, y - 0.12, (c + e) / 2, Math.max(0.05, (b - a) / 2), 0.07, Math.max(0.05, (e - c) / 2));
}

// ---- Furniture

/** A place to do business over, `long` metres of it, turned by `a`; whoever works there stands on its -z side. */
export function counter(d: Hall, p: Piece, x: number, z: number, long: number, a = 0, deep = 0.75) {
  const L = d.look; d.solid(x, z, long / 2, deep / 2, 1.08, 0, a); p.use(Mat.Plain, L.dado); p.box(x, 0.5, z, long / 2 - 0.05, 0.5, deep / 2 - 0.08, a); p.use(Mat.Plain, dim(L.wood, 1.5)); p.box(x, 1.04, z, long / 2 + 0.05, 0.045, deep / 2 + 0.06, a); p.use(Mat.Metal, d.pal.metal); const s = Math.sin(a), c = Math.cos(a), f = deep / 2 - 0.05; p.box(x - s * f, 0.12, z + c * f, long / 2, 0.05, 0.05, a); p.box(x - s * f, 0.86, z + c * f, long / 2, 0.02, 0.05, a);
}
/** A table with papers, a lamp and a chair on its -z side. Somebody sitting there faces +z in its own axes. */
export function desk(d: Hall, p: Piece, x: number, z: number, a = 0, w = 1.9, lamp = true) {
  const L = d.look, s = Math.sin(a), c = Math.cos(a), at = (u: number, v: number): [number, number] => [x + u * c - v * s, z + u * s + v * c]; d.solid(x, z, w / 2, 0.45, 0.78, 0, a);
  p.use(Mat.Plain, dim(L.wood, 1.35)); p.box(x, 0.76, z, w / 2, 0.035, 0.46, a); p.use(Mat.Plain, L.wood); for (const e of [-1, 1]) { const [px, pz] = at(e * (w / 2 - 0.28), 0); p.box(px, 0.37, pz, 0.24, 0.37, 0.4, a); }
  p.use(Mat.Plain, PAPER); for (let i = 0; i < 3; i++) { const [px, pz] = at(-w * 0.28 + i * 0.34, 0.05 - (i % 2) * 0.12); p.box(px, 0.805 + i * 0.008, pz, 0.11, 0.012 + 0.02 * (i % 2), 0.15, a + i * 0.4); }
  if (lamp) { const [lx, lz] = at(w * 0.38, 0.16); p.use(Mat.Metal, d.pal.metal); p.lathe(lx, 0.79, lz, [[0.1, 0], [0.1, 0.03], [0.02, 0.05], [0.02, 0.36]], 8); p.use(Mat.Lamp, L.lamp, L.lamp, 3.2); p.lathe(lx, 1.12, lz, [[0.14, 0], [0.09, 0.13]], 10); }
  seat(d, p, ...at(0, -0.8), a);
}
/** A chair 0.5 high, facing +z in its own axes. Not solid: somebody is usually in it. */
export function seat(d: Hall, p: Piece, x: number, z: number, a = 0) { const L = d.look, s = Math.sin(a), c = Math.cos(a); p.use(Mat.Cloth, L.cloth, L.cloth, 1); p.box(x, 0.47, z, 0.24, 0.04, 0.23, a); p.use(Mat.Plain, L.wood); p.box(x + s * 0.24, 0.78, z - c * 0.24, 0.24, 0.3, 0.03, a); for (const i of [-1, 1]) for (const j of [-1, 1]) { const u = i * 0.2, v = j * 0.19; p.box(x + u * c - v * s, 0.22, z + u * s + v * c, 0.025, 0.22, 0.025, a); } }
/** A long seat with a back, facing +z in its own axes. */
export function bench(d: Hall, p: Piece, x: number, z: number, long: number, a = 0, y = 0, solid = true) {
  const L = d.look, s = Math.sin(a), c = Math.cos(a); if (solid) d.solid(x, z, long / 2, 0.26, y + 0.5, y, a); p.use(Mat.Plain, dim(L.wood, 1.3)); p.box(x, y + 0.46, z, long / 2, 0.04, 0.26, a); p.box(x + s * 0.26, y + 0.76, z - c * 0.26, long / 2, 0.2, 0.03, a); p.use(Mat.Plain, L.wood); for (let i = 0, n = Math.max(2, Math.round(long / 1.8)); i <= n; i++) { const u = (i / n - 0.5) * (long - 0.2); p.box(x + u * c, y + 0.24, z + u * s, 0.05, 0.24, 0.24, a); }
}
/** Shelves against something, with whatever `fill` puts on them; -z in its own axes is the wall. */
export function shelves(d: Hall, p: Piece, x: number, z: number, long: number, h: number, a = 0, deep = 0.5, fill?: (put: (u: number, y: number, hx: number, hy: number, hz: number) => void, row: number, y: number) => void) {
  const s = Math.sin(a), c = Math.cos(a), at = (u: number, v: number): [number, number] => [x + u * c - v * s, z + u * s + v * c], rows = Math.max(2, Math.round(h / 0.62)); d.solid(x, z, long / 2, deep / 2, h, 0, a);
  p.use(Mat.Plain, d.look.wood); for (let i = 0; i <= rows; i++) p.box(x, 0.06 + (i * (h - 0.1)) / rows, z, long / 2, 0.03, deep / 2, a); const n = Math.max(1, Math.round(long / 1.6)); for (let i = 0; i <= n; i++) { const [px, pz] = at((i / n - 0.5) * long, 0); p.box(px, h / 2, pz, 0.035, h / 2, deep / 2, a); } { const [bx, bz] = at(0, -deep / 2 + 0.02); p.use(Mat.Plain, dim(d.look.wood, 0.6)); p.box(bx, h / 2, bz, long / 2, h / 2, 0.02, a); }
  if (fill) for (let i = 0; i < rows; i++) { const y = 0.09 + (i * (h - 0.1)) / rows; fill((u, dy, hx, hy, hz) => { const [px, pz] = at(u, 0.02); p.box(px, y + dy + hy, pz, hx, hy, hz, a); }, i, y); }
}
/** Books, ledgers, boxes of plates: rows of narrow things in dull colours. */
export const spines = (d: Hall, p: Piece, long: number, k = 1) => (put: (u: number, y: number, hx: number, hy: number, hz: number) => void, row: number) => { for (let u = -long / 2 + 0.1, i = 0; u < long / 2 - 0.1; i++) { const h = hash32(d.of.seed, row, i, Math.round(long * 10)), w = (0.03 + (h & 15) * 0.004) * k, C = [d.look.cloth, d.look.dado, d.look.cloth2, d.look.wood, PAPER][(h >>> 5) % 5]!; if ((h >>> 9) % 9) { p.use(Mat.Plain, dim(C, 0.8 + ((h >>> 12) & 7) * 0.05)); put(u + w, 0, w * 0.92, 0.14 + ((h >>> 16) & 7) * 0.012, 0.13 + ((h >>> 19) & 3) * 0.02); } u += w * 2.05; } };
/** A crate with battens; and a drum. */
export function crate(d: Hall, p: Piece, x: number, z: number, r: number, a = 0, y = 0, c: Rgb = d.look.wood, solid = true) { if (solid) d.solid(x, z, r, r, y + r * 2, y, a); p.use(Mat.Plain, dim(c, 1.35)); p.box(x, y + r, z, r * 0.94, r * 0.94, r * 0.94, a); p.use(Mat.Plain, c); const s = Math.sin(a), k = Math.cos(a); for (const i of [-1, 1]) { p.box(x, y + r + i * r * 0.88, z, r, r * 0.12, r, a); for (const j of [-1, 1]) p.box(x + (i * k - j * s) * r * 0.9, y + r, z + (i * s + j * k) * r * 0.9, r * 0.12, r, r * 0.12, a); } }
export function barrel(d: Hall, p: Piece, x: number, z: number, r = 0.36, c: Rgb = d.pal.paint, y = 0, solid = true) { const h = r * 2.5; if (solid) d.post(x, z, r, y + h, y); p.use(Mat.Plate, c, dim(c, 0.6), 0.8); p.lathe(x, y, z, [[r * 0.94, 0], [r, h * 0.05], [r, h * 0.95], [r * 0.94, h], [0.01, h * 0.98]], 14); p.use(Mat.Metal, dim(c, 0.6)); for (const k of [0.33, 0.66]) p.ring(x, y + h * k, z, r, 0.02, 14); }
/** Something to walk on that is not the floor. */
export function rug(d: Hall, p: Piece, x: number, z: number, hx: number, hz: number, c = d.look.cloth, c2 = d.look.cloth2, y = 0) { for (const [k, q, h] of [[1, c, 0.012], [0.86, c2, 0.018], [0.8, c, 0.024], [0.34, c2, 0.03], [0.28, dim(c, 0.6), 0.036]] as const) { const e = Math.min(hx, hz) * (1 - k); p.use(Mat.Cloth, q, dim(q, 0.8), 0.14); p.face([x - hx + e, y + h, z - hz + e], [x + hx - e, y + h, z - hz + e], [x + hx - e, y + h, z + hz - e], [x - hx + e, y + h, z + hz - e]); } }
/** A lamp hung from the roof on a long rod: a wheel of lights, a slab, a cage or a pod, by how the town builds. Lights the room too when `r` is given. */
export function hang(d: Hall, p: Piece, x: number, y: number, z: number, top: number, size = 1.3, r = 0, power = 0) {
  const L = d.look, M = d.pal.metal; p.use(Mat.Metal, d.style === 'patched' ? L.steel : M); p.rod([x, y, z], [x, top, z], 0.045, 5);
  if (d.style === 'brass') { p.use(Mat.Metal, GOLD); p.ring(x, y, z, size, 0.06, 24); for (let i = 0; i < 4; i++) { const a = i * 1.5708; p.rod([x + Math.cos(a) * size, y, z + Math.sin(a) * size], [x, y + size * 0.9, z], 0.03, 4); } p.use(Mat.Lamp, L.lamp, L.lamp, 6); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; p.g.egg(x + Math.cos(a) * size, y + 0.2, z + Math.sin(a) * size, 0.11, 0.15, 0.11, 7, 5); } }
  else if (d.style === 'clean') { p.use(Mat.Plain, d.pal.trim); p.lathe(x, y, z, [[size * 1.15, 0.12], [size * 1.15, 0.2], [0.1, 0.24]], 28); p.use(Mat.Lamp, L.lamp, L.lamp, 3.4); p.lathe(x, y + 0.1, z, [[size * 1.1, 0], [0.02, 0.01]], 28); }
  else if (d.style === 'patched') { p.use(Mat.Plate, d.pal.paint, L.steel, 0.7); p.lathe(x, y, z, [[size * 0.62, 0], [size * 0.5, 0.25], [size * 0.16, 0.5], [size * 0.1, 0.75]], 14); p.use(Mat.Lamp, L.lamp, L.lamp, 8); p.g.egg(x, y + 0.12, z, size * 0.24, size * 0.24, size * 0.24, 9, 6); }
  else if (d.style === 'crystal') { p.use(Mat.Lamp, L.lamp, L.lamp, 3.6); p.lathe(x, y - size * 0.7, z, [[0.02, 0], [size * 0.3, size * 0.55], [size * 0.22, size * 0.9], [0.02, size * 1.5]], 6); for (let i = 0; i < 6; i++) { const a = i * 1.0472 + 0.5; p.lathe(x + Math.cos(a) * size * 0.62, y - size * 0.25, z + Math.sin(a) * size * 0.62, [[0.02, 0], [size * 0.13, size * 0.25], [0.02, size * 0.7]], 5); } }
  else { p.use(Mat.Lamp, L.lamp, L.lamp, 3); for (let i = 0; i < 5; i++) { const a = i * 1.2566, k = i ? size * 0.55 : 0; p.g.egg(x + Math.cos(a) * k, y - 0.1 * i, z + Math.sin(a) * k, size * 0.24, size * 0.34, size * 0.24, 10, 7); } p.use(Mat.Leaf, d.pal.roof2, d.pal.roof, 1); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.4; p.g.egg(x + Math.cos(a) * size * 0.4, y + size * 0.42, z + Math.sin(a) * size * 0.4, size * 0.4, 0.14, size * 0.4, 7, 4); } }
  if (r) d.lamps.push({ x, y: y - 0.25, z, r, p: power });
}
/** A lamp on a wall, facing `out`. */
export function sconce(d: Hall, p: Piece, turned: boolean, at: number, out: 1 | -1, u: number, y: number) { const X = (t: number): P3 => (turned ? [at + out * t, y, u] : [u, y, at + out * t]), a = X(0.18), b = X(0.32); p.use(Mat.Metal, d.pal.metal); p.box(a[0], a[1] - 0.1, a[2], turned ? 0.18 : 0.07, 0.05, turned ? 0.07 : 0.18); p.use(Mat.Lamp, d.look.lamp, d.look.lamp, 4); p.g.egg(b[0], b[1] + 0.12, b[2], 0.13, 0.2, 0.13, 8, 6); }
/** The way back out: two tall leaves, a light over them and a mat in front. At z, seen from -z. */
export function wayOut(d: Hall, p: Piece, x: number, z: number, w = 1.7, h = 3.6) {
  const L = d.look, st = d.style; d.door.pos.set(x, 0, z - 1.5); d.door.face.set(0, 0, -1); p.use(st === 'brass' || st === 'organic' ? Mat.Plain : Mat.Plate, st === 'patched' ? d.pal.paint : st === 'clean' ? d.pal.trim : dim(L.wood, 1.3), L.steel, 1.1); for (const e of [-1, 1]) p.box(x + e * w * 0.5, h / 2, z - 0.1, w * 0.49, h / 2, 0.09);
  p.use(Mat.Plain, d.pal.trim); for (const e of [-1, 1]) p.box(x + e * (w + 0.22), h / 2 + 0.1, z - 0.18, 0.22, h / 2 + 0.1, 0.24); p.box(x, h + 0.32, z - 0.2, w + 0.7, 0.26, 0.34); p.use(Mat.Metal, d.pal.metal); for (const e of [-1, 1]) { p.box(x + e * 0.16, 1.15, z - 0.26, 0.035, 0.35, 0.05); p.box(x + e * w * 0.5, 0.25, z - 0.2, w * 0.42, 0.18, 0.02); }
  for (const e of [-1, 1]) d.glass([x + e * w * 0.2, 1.7, z - 0.21], [x + e * w * 0.8, 1.7, z - 0.21], [x + e * w * 0.8, h - 0.4, z - 0.21], [x + e * w * 0.2, h - 0.4, z - 0.21]); p.use(Mat.Lamp, L.lamp, L.lamp, 4); p.box(x, h + 0.02, z - 0.42, w * 0.7, 0.05, 0.08); p.emblem(x, h + 1.15, z - 0.12, 0.75, d.pal.trim, d.pal.metal, Math.PI); rug(d, p, x, z - 1.6, w * 0.9, 1);
}
/** Something green in a pot. */
export function plant(d: Hall, p: Piece, x: number, z: number, h = 1.6, y = 0) { d.post(x, z, 0.36, y + 0.7, y); p.use(Mat.Plain, d.pal.trim); p.lathe(x, y, z, [[0.26, 0], [0.38, 0.55], [0.4, 0.62], [0.33, 0.6]], 12); p.use(Mat.Leaf, [0.09, 0.2, 0.05], [0.05, 0.12, 0.03], 1); for (let i = 0; i < 5; i++) { const a = i * 1.26 + x; p.g.egg(x + Math.cos(a) * 0.28, y + 0.7 + h * (0.35 + 0.12 * (i % 3)), z + Math.sin(a) * 0.28, 0.34, h * 0.36, 0.34, 6, 5); } }
export { arch, blend };
