import type { Rgb } from '../../core/math';
import { Mat, type Soup } from '../streetkit';

/** Pieces that public buildings are finished with, for a soup of triangles: arches, columns, ribs, railings. Same frame as the soup's own: x along, y up, z to the front. */

type P2 = readonly [number, number];
/** The curve of a glasshouse from one knee to the other, as (z, height): 0 round, 1 gable, 2 pointed, 3 low. */
export function profile(kind: number, hw: number, h: number, n = 10): P2[] {
  const out: P2[] = [];
  if (kind === 1) return [[-hw, 0], [-hw, h * 0.42], [-hw * 0.5, h * 0.71], [0, h], [hw * 0.5, h * 0.71], [hw, h * 0.42], [hw, 0]];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 - 1, a = Math.abs(t), s = Math.sign(t);
    if (kind === 2) out.push([s * hw * (1 - Math.pow(1 - a, 1.75)), h * (1 - Math.pow(a, 1.55))]);
    else { const q = kind === 3 ? 0.62 : 0.94, b = a * 1.5708; out.push([s * hw * Math.pow(Math.sin(b), q), h * Math.pow(Math.max(0, Math.cos(b)), q)]); }
  }
  return out;
}
/** A thin flat bar through points, edge to the weather: two triangles a stretch. */
export function strap(g: Soup, p: readonly (readonly [number, number, number])[], wx: number, wy = 0, wz = 0) {
  for (let i = 1; i < p.length; i++) { const a = p[i - 1]!, b = p[i]!; g.quad(a[0] - wx, a[1] - wy, a[2] - wz, a[0] + wx, a[1] + wy, a[2] + wz, b[0] + wx, b[1] + wy, b[2] + wz, b[0] - wx, b[1] - wy, b[2] - wz); }
}
/** A column with a foot and a head. */
export function column(g: Soup, x: number, y: number, z: number, r: number, h: number, n = 10, slim = 0.84) {
  g.turned(x, y, z, [[r * 1.45, 0], [r * 1.45, r * 0.5], [r * 1.15, r * 0.75], [r, r * 1], [r * 1.02, h * 0.35], [r * slim, h - r * 1.6], [r * 1.05, h - r * 1.35], [r * 1.05, h - r * 1.1], [r * 1.5, h - r * 0.5], [r * 1.5, h], [0, h]], n);
}
/**
 * A wall of round arches standing on columns: `n` bays from x0 to x1 at depth z, `th` thick. Springs at `s`, tops out at `h`.
 * `open` is the half breadth of an opening against half a bay.
 */
export function arcade(g: Soup, x0: number, x1: number, z: number, n: number, s: number, h: number, th: number, open: number, c: Rgb, post: Rgb, r = 0.3, point = 1, y0 = 0, posts = true) {
  const B = (x1 - x0) / n, w = (B / 2) * open, K = 8;
  for (let i = 0; i < n; i++) {
    const m = x0 + (i + 0.5) * B, xs: P2[] = [[-B / 2, s], [-w, s]];
    for (let k = 1; k < K; k++) { const a = (k / K) * Math.PI; xs.push([-Math.cos(a) * w, s + Math.pow(Math.sin(a), 1 / point) * w * point]); }
    xs.push([w, s], [B / 2, s]);
    g.use(Mat.Plain, c);
    for (let k = 1; k < xs.length; k++) {
      const [ax, ay] = xs[k - 1]!, [bx, by] = xs[k]!;
      for (const f of [1, -1]) { const q = z + (f * th) / 2; g.quad(m + ax, y0 + h, q, m + bx, y0 + h, q, m + bx, y0 + by, q, m + ax, y0 + ay, q); }
      g.quad(m + ax, y0 + ay, z - th / 2, m + bx, y0 + by, z - th / 2, m + bx, y0 + by, z + th / 2, m + ax, y0 + ay, z + th / 2);
    }
    // A moulding round each arch.
    g.use(Mat.Plain, [c[0] * 1.15, c[1] * 1.15, c[2] * 1.15]); g.bend(xs.slice(1, -1).map(([x, y]) => [m + x, y0 + y, z + th / 2] as const), Math.min(0.09, w * 0.06), undefined, 3);
  }
  if (posts) { g.use(Mat.Plain, post); for (let i = 0; i <= n; i++) column(g, x0 + i * B, y0, z, r, s, 8); }
}
/** Balusters between two points, and what the hand goes on. */
export function rail(g: Soup, ax: number, ay: number, az: number, bx: number, by: number, bz: number, h: number, c: Rgb, k = 1.4) {
  g.use(Mat.Rail, c, c, k); g.quad(ax, ay + h, az, bx, by + h, bz, bx, by, bz, ax, ay, az); g.use(Mat.Metal, c); g.rod(ax, ay + h, az, bx, by + h, bz, 0.035, 0.035, 4);
}
/** Ribs over a dome of radius `r` from height `y`, `squash` as Pen.dome's, and rings between them. */
export function ribs(g: Soup, r: number, y: number, squash: number, n: number, thick: number, rings = 3, off = 0.12) {
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, p: [number, number, number][] = []; for (let j = 0; j <= 7; j++) { const t = (j / 7) * 1.42, q = r * Math.cos(t) + off; p.push([Math.cos(a) * q, y + r * squash * Math.sin(t) + off * 0.5, Math.sin(a) * q]); } g.bend(p, thick, thick * 0.6, 4); }
  for (let j = 1; j <= rings; j++) { const t = (j / (rings + 1)) * 1.42, q = r * Math.cos(t) + off; for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832, b = ((i + 1) / 24) * 6.2832, h = y + r * squash * Math.sin(t) + off * 0.5; g.rod(Math.cos(a) * q, h, Math.sin(a) * q, Math.cos(b) * q, h, Math.sin(b) * q, thick * 0.6, undefined, 3); } }
}
/** A ring of anything: calls back round a circle with the place and which way is out. */
export const round = (n: number, f: (c: number, s: number, i: number, a: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * 6.2832; f(Math.cos(a), Math.sin(a), i, a); } };
/** Straight pilasters, a moulded top and a deep round-headed recess: a door for giants. Its leaves are at z 0 and it stands `out` from the wall. */
export function portal(g: Soup, w: number, h: number, out: number, stone: Rgb, leaf: Rgb, metal: Rgb, lamp: Rgb, kind: 'arch' | 'square' | 'point' = 'arch') {
  const K = 10, top = kind === 'square' ? h : h - w, pts: P2[] = kind === 'square' ? [[-w, 0], [-w, h], [w, h], [w, 0]] : [[-w, 0], ...Array.from({ length: K + 1 }, (_, k): P2 => { const a = (k / K) * Math.PI; return [-Math.cos(a) * w, top + Math.sin(a) * w * (kind === 'point' ? 1.35 - 0.35 * Math.abs(Math.cos(a)) : 1)]; }), [w, 0]];
  // Three orders of moulding, each inside the last.
  for (const [e, z, k] of [[0.62, out, 1], [0.32, out * 0.66, 0.86], [0.06, out * 0.33, 0.74]] as const) {
    g.use(Mat.Plain, [stone[0] * k, stone[1] * k, stone[2] * k]);
    const q = pts.map(([x, y]) => [x * (1 + e / w), y <= 0 ? 0 : y + e] as P2), r = pts.map(([x, y]) => [x * (1 + (e - 0.3) / w), y <= 0 ? 0 : y + e - 0.3] as P2);
    for (let i = 1; i < q.length; i++) { const [ax, ay] = q[i - 1]!, [bx, by] = q[i]!, [cx, cy] = r[i]!, [dx, dy] = r[i - 1]!; g.quad(ax, ay, z, bx, by, z, cx, cy, z, dx, dy, z); g.quad(ax, ay, 0, bx, by, 0, bx, by, z, ax, ay, z); g.quad(dx, dy, z, cx, cy, z, cx, cy, 0, dx, dy, 0); }
  }
  g.use(Mat.Plain, leaf); const m = g.v(0, h * 0.45, 0.06, 0, 0, 1); let was = -1, first = -1;
  for (const [x, y] of pts) { const v = g.v(x, y, 0.06, 0, 0, 1); if (was >= 0) g.tri(m, was, v); else first = v; was = v; } g.tri(m, was, first);
  g.use(Mat.Metal, metal);
  for (const s of [-1, 1]) { for (let y = 0.7; y < top; y += 1.1) g.quad(s * 0.08, y + 0.07, 0.1, s * w * 0.95, y + 0.07, 0.1, s * w * 0.95, y - 0.07, 0.1, s * 0.08, y - 0.07, 0.1); g.rod(s * 0.32, 1, 0.18, s * 0.32, Math.min(1.9, top), 0.18, 0.035, undefined, 5); }
  g.quad(-0.05, top, 0.11, 0.05, top, 0.11, 0.05, 0, 0.11, -0.05, 0, 0.11);
  // Light in the head of it, and a lamp on either hand.
  g.use(Mat.Lamp, lamp, lamp, 1.3); if (kind !== 'square') { const c = g.v(0, top + 0.1, 0.13, 0, 0, 1); let p = -1; for (let k = 0; k <= K; k++) { const [x, y] = pts[k + 1]!, v = g.v(x * 0.86, top + 0.1 + (y - top) * 0.86, 0.13, 0, 0, 1); if (p >= 0 && k % 2) g.tri(c, p, v); p = v; } }
  g.use(Mat.Lamp, lamp, lamp, 7); for (const s of [-1, 1]) g.egg(s * (w + 1.15), Math.min(3.1, h * 0.55), out + 0.25, 0.2, 0.32, 0.2, 7, 4);
  g.use(Mat.Metal, metal); for (const s of [-1, 1]) g.bend([[s * (w + 1.15), Math.min(2.5, h * 0.4), out * 0.4], [s * (w + 1.15), Math.min(2.55, h * 0.42), out + 0.25], [s * (w + 1.15), Math.min(2.8, h * 0.5), out + 0.25]], 0.035);
  g.glow(0, 3, out + 2.5, lamp, 24, 15, 3);
}
