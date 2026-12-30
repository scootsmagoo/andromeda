import type { Rgb, Vec3 } from '../core/math';
import { MAKES, floorOf, gridOf, type Line, type Net } from '../universe/transit';
import type { CityLayout } from '../universe/citylayout';
import { dirToFace } from '../universe/cubesphere';
import { Mat, Soup } from './streetkit';
import { slabBox } from './transitcar';
import type { Taste } from './transitsheet';

/** Something in the middle of the road that holds a line up: planet axes, from the ground to `up` metres over it. */
export interface Mast { p: Vec3; /** Along the road. */ f: Vec3; h: number; hx: number }
/** Metres of line drawn as one piece. */
export const PIECE = 440;
const len = (v: readonly number[]) => Math.hypot(v[0]!, v[1]!, v[2]!), dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const WHERE: Partial<Record<Line['mode'], readonly number[]>> = { rail: [0.14, 0.32, 0.5, 0.68, 0.86], cable: [0.5] };

/** Where the masts of a line go: at the same places in every block, so that both ways share them. */
export function masts(L: CityLayout, net: Net, l: Line): Mast[] {
  const at = WHERE[l.mode], out: Mast[] = [], seen = new Set<string>(), p = l.path, n = p.length / 5, off = MAKES[l.mode].off; if (!at) return out;
  const halts = new Set(net.stations.filter((s) => s.line === l.id).map((s) => { const [x, y] = gridOf(s); return `${x * 2},${y * 2}`; }));
  const uv = (i: number): [number, number] => { const d = len([p[i * 5]!, p[i * 5 + 1]!, p[i * 5 + 2]!]), c = dirToFace(p[i * 5]! / d, p[i * 5 + 1]! / d, p[i * 5 + 2]! / d); return [((c.u + 1) * L.N) / 2, ((c.v + 1) * L.N) / 2]; };
  let a = uv(0);
  for (let i = 1; i < n; i++) {
    const b = uv(i), du = b[0] - a[0], dv = b[1] - a[1], along = Math.abs(du) > Math.abs(dv) ? 0 : 1, d = along ? dv : du, e = along ? du : dv;
    if (Math.abs(e) < Math.abs(d) * 0.04) for (const q of at) {
      const base = Math.floor(Math.min(a[along]!, b[along]!)), lo = Math.min(a[along]!, b[along]!);
      for (const t of [base + q, base + 1 + q]) {
        if (t < lo || t >= Math.max(a[along]!, b[along]!)) continue;
        const line = Math.round(along ? a[0] : a[1]), key = `${along}:${line}:${t.toFixed(2)}`; if (seen.has(key)) continue; seen.add(key);
        if (l.mode === 'cable' && halts.has(along ? `${line * 2},${t * 2}` : `${t * 2},${line * 2}`)) continue;
        const u = (t - a[along]!) / (b[along]! - a[along]!), j = (i - 1) * 5, c: Vec3 = [0, 1, 2].map((k) => p[j + k]! + (p[j + 5 + k]! - p[j + k]!) * u) as Vec3, r = len(c), f = [0, 1, 2].map((k) => p[j + 5 + k]! - p[j + k]!) as Vec3, fl = len(f); for (let k = 0; k < 3; k++) f[k]! /= fl;
        // Left of the course is the middle of the road.
        const s: Vec3 = [f[1] * c[2] - f[2] * c[1], f[2] * c[0] - f[0] * c[2], f[0] * c[1] - f[1] * c[0]], sl = len(s), g = p[j + 4]! + (p[j + 9]! - p[j + 4]!) * u, k = (L.R + g) / r;
        out.push({ p: [(c[0] - (s[0] / sl) * off) * k, (c[1] - (s[1] / sl) * off) * k, (c[2] - (s[2] / sl) * off) * k], f, h: r - L.R - g, hx: l.mode === 'rail' ? 0.62 : 0.5 });
      }
    }
    a = b;
  }
  return out;
}

/** The stretch of track from `s0` on: beams, ropes, rails. `at` is the middle of the piece. */
export function* way(s: Soup, l: Line, s0: number, at: Vec3, T: Taste, near: readonly Mast[]): Generator<void, void> {
  const p = l.path, n = p.length / 5, up = at.map((v) => v / len(at)), O = [0, 0, 0], m = MAKES[l.mode];
  let k = 0;
  const step = (i: number) => {
    const a = i * 5, b = a + 5, mx = [0, 1, 2].map((c) => (p[a + c]! + p[b + c]!) / 2), f = [0, 1, 2].map((c) => p[b + c]! - p[a + c]!), fl = len(f); if (fl < 1e-3) return;
    const r = len(mx), u = mx.map((v) => v / r), F = f.map((v) => v / fl), x = [F[1]! * u[2]! - F[2]! * u[1]!, F[2]! * u[0]! - F[0]! * u[2]!, F[0]! * u[1]! - F[1]! * u[0]!], xl = len(x), X = x.map((v) => v / xl), Y = [X[1]! * F[2]! - X[2]! * F[1]!, X[2]! * F[0]! - X[0]! * F[2]!, X[0]! * F[1]! - X[1]! * F[0]!], h = fl / 2 + 0.04;
    s.block(mx[0]! - at[0], mx[1]! - at[1], mx[2]! - at[2], X, F.map((v) => -v), Y);
    if (l.mode === 'rail') {
      s.use(Mat.Plain, dim(T.stone, 0.8)); slabBox(s, -0.62, 0.62, -1.75, -0.98, -h, h, 'fk'); s.use(Mat.Plain, dim(T.stone, 0.6)); slabBox(s, -1.15, 1.15, -0.98, -0.88, -h, h, 'fk');
      s.use(Mat.Metal, T.metal); for (const e of [-0.72, 0.72]) slabBox(s, e - 0.05, e + 0.05, -0.88, -0.76, -h, h, 'fkb');
      s.use(Mat.Metal, dim(l.colour, 0.7)); for (const e of [-1, 1]) s.quad(e * 1.16, -1.02, -h, e * 1.16, -1.02, h, e * 1.16, -0.8, h, e * 1.16, -0.8, -h);
    } else if (l.mode === 'tram') {
      // Set in the road, in a strip of setts of its own.
      const y = -m.floor; s.use(Mat.Plain, dim(T.stone, 0.42)); s.quad(-1.05, y + 0.035, h, 1.05, y + 0.035, h, 1.05, y + 0.035, -h, -1.05, y + 0.035, -h);
      for (const e of [-0.72, 0.72]) { s.use(Mat.Metal, [0.5, 0.5, 0.52]); s.quad(e - 0.05, y + 0.055, h, e + 0.05, y + 0.055, h, e + 0.05, y + 0.055, -h, e - 0.05, y + 0.055, -h); s.use(Mat.Plain, [0.015, 0.015, 0.016]); const q = e - Math.sign(e) * 0.085; s.quad(q - 0.035, y + 0.05, h, q + 0.035, y + 0.05, h, q + 0.035, y + 0.05, -h, q - 0.035, y + 0.05, -h); }
      s.use(Mat.Metal, [0.03, 0.03, 0.03]); s.rod(0, 3.75, -h, 0, 3.75, h, 0.014, 0.014, 3);
    } else if (l.mode === 'cable') { s.use(Mat.Metal, [0.05, 0.05, 0.055]); s.rod(0, 3, -h, 0, 3, h, 0.08, 0.08, 4); }
  };
  if (l.mode !== 'ferry' && l.mode !== 'express') for (let i = 0; i < n - 1; i++) { const d = p[i * 5 + 3]!; if (d >= s0 && d < s0 + PIECE) { step(i); if (++k % 6 === 0) yield; } }
  for (const q of near) {
    const F = q.f, r = len(q.p), u = q.p.map((v) => v / r), X = [F[1] * u[2]! - F[2] * u[1]!, F[2] * u[0]! - F[0] * u[2]!, F[0] * u[1]! - F[1] * u[0]!], H = q.h;
    s.block(q.p[0] - at[0], q.p[1] - at[1], q.p[2] - at[2], X, F.map((v) => -v), u);
    if (l.mode === 'rail') {
      s.use(Mat.Plain, dim(T.stone, 0.85)); s.turned(0, -2, 0, [[1.0, 0], [1.0, 2.7], [0.62, 3.1], [0.55, H - 1.6], [0.9, H - 0.4]], 10); slabBox(s, -m.off - 1, m.off + 1, H - 2.25, H - 1.7, -0.5, 0.5);
      s.use(Mat.Metal, dim(l.colour, 0.7)); s.turned(0, 1.3, 0, [[0.64, 0], [0.66, 0.02], [0.66, 0.3], [0.64, 0.32]], 10);
    } else { s.use(Mat.Metal, T.steel); s.turned(0, -2, 0, [[1.1, 0], [1.1, 2.6], [0.5, 3.2], [0.26, H + 3.5], [0.001, H + 4]], 8); slabBox(s, -m.off - 0.3, m.off + 0.3, H + 3.05, H + 3.3, -0.18, 0.18); for (const e of [-1, 1]) { s.rod(0, H + 1, 0, e * m.off, H + 3.1, 0, 0.09, 0.06, 5); s.use(Mat.Lamp, l.colour, l.colour, 5); s.bulb(e * (m.off + 0.3), H + 3.45, 0, 0.1); s.use(Mat.Metal, T.steel); } }
    yield;
  }
  void up; void O;
}
export { floorOf };
