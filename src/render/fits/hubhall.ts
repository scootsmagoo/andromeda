import type { Rgb } from '../../core/math';
import { mixRgb } from '../../core/math';
import type { HullStyle } from '../../universe/civ';
import { tones } from '../../universe/civic/hubtaste';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';
import { fits } from './index';

/**
 * What holds up the naves of the exchange, as each builder would: iron arches, white portals, trusses out of whatever there was,
 * blades of glass, trees. Glass between them, a great window over each way in, and lamps down the columns. x is across the nave.
 */
const DARK: Rgb = [0.03, 0.03, 0.032], LEAF: Rgb = [0.06, 0.15, 0.04], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
type P = readonly [number, number];
/** The line of a vault from one side to the other, `n` pieces, springing at `h` and crowning at `t`. */
function vault(style: HullStyle, N: number, h: number, t: number): P[] {
  const out: P[] = [];
  if (style === 'crystal') { for (const [u, v] of [[-1, 0], [-0.9, 0.38], [-0.62, 0.72], [0, 1], [0.62, 0.72], [0.9, 0.38], [1, 0]] as const) out.push([u * N, h + (t - h) * v]); return out; }
  if (style === 'clean') { for (const [u, v] of [[-1, 0], [-1, 0.5], [-0.93, 0.76], [-0.76, 0.9], [-0.4, 0.97], [0.4, 0.97], [0.76, 0.9], [0.93, 0.76], [1, 0.5], [1, 0]] as const) out.push([u * N, h + (t - h) * v]); return out; }
  if (style === 'patched') return [[-N, h + 1.2], [-N * 0.5, h + (t - h) * 0.62], [0, t], [N * 0.5, h + (t - h) * 0.62], [N, h + 1.2]];
  const n = 12; for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n); out.push([Math.cos(a) * N, h + Math.sin(a) ** (style === 'organic' ? 0.8 : 1) * (t - h)]); }
  return out;
}
const inward = (l: readonly P[], h: number, by: number): P[] => l.map(([x, y]) => { const m = Math.hypot(x, y - h) || 1; return [x - (x / m) * by, y - ((y - h) / m) * by] as const; });
/** Panes between two lines of a vault, `z` either way from the middle, leaving a gap at each edge for the bars. */
const panes = (d: Draw, l: readonly P[], z: number, c: Rgb, bars: Rgb, k: number) => { const { g } = d; g.use(Mat.Skylight, c, bars, k); for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1]!, [bx, by] = l[i]!; g.quad(ax, ay, z, ax, ay, -z, bx, by, -z, bx, by, z); } };
const chain = (d: Draw, l: readonly P[], z: number, r: number, n = 4) => { for (let i = 1; i < l.length; i++) d.g.rod(l[i - 1]![0], l[i - 1]![1], z, l[i]![0], l[i]![1], z, r, r, n); };
const sky = (d: Draw): Rgb => ({ brass: [0.52, 0.42, 0.24], clean: [0.42, 0.52, 0.6], patched: [0.4, 0.36, 0.26], crystal: [0.36, 0.34, 0.66], organic: [0.36, 0.44, 0.2], iron: [0.5, 0.16, 0.12] } as const)[d.style] as unknown as Rgb;

fits({
  /** One bay of a nave: an arch in the middle of it and the vault as far as the next. `f.hz` is half a bay, `f.t` the crown. */
  'hub.arch': (d, f) => {
    const { g, warm, style } = d, N = f.hx, h = tones(style).high + 0.6, t = f.t - 0.35, z = f.hz, line = vault(style, N, h, t), glass = sky(d);
    panes(d, line, z, glass, d.steel, style === 'clean' ? 2.2 : 1.5);
    const cols = (r: number, y: number) => { for (const e of [-1, 1]) { g.use(Mat.Lamp, warm, warm, 5); g.egg(e * (N - r), y, 0, 0.34, 0.42, 0.34, 8, 5); } };
    if (style === 'brass') {
      const low = inward(line, h, 1.25); d.metal(d.steel); chain(d, line, 0, 0.17); chain(d, low, 0, 0.13); d.metal(d.brass);
      for (let i = 0; i < line.length; i++) { const [a, b] = line[i]!, [p, q] = low[i]!; g.rod(a, b, 0, p, q, 0, 0.06); if (i) g.rod(a, b, 0, low[i - 1]![0], low[i - 1]![1], 0, 0.045); if (i % 2 === 0 && i && i < line.length - 1) { g.use(Mat.Lamp, warm, warm, 6); g.bulb(p, q - 0.16, 0, 0.17); d.metal(d.brass); } }
      // Long bars from arch to arch, and brackets with a globe on each pillar.
      d.metal(d.steel); for (const i of [2, 4, 6, 8, 10]) g.rod(line[i]![0], line[i]![1] - 0.12, -z, line[i]![0], line[i]![1] - 0.12, z, 0.09, 0.09, 4);
      d.metal(d.brass); for (const e of [-1, 1]) { g.turned(e * (N + 0.1), 0, 0, [[0.62, 0], [0.62, 0.5], [0.36, 0.8], [0.3, h - 2.2], [0.75, h - 0.6], [0.75, h]], 10); g.bend([[e * (N - 0.2), 5.2, 0], [e * (N - 0.8), 5.7, 0], [e * (N - 1.2), 5.2, 0]], 0.05, 0.04, 4); } cols(1.2, 4.9);
    } else if (style === 'clean') {
      const low = inward(line, h, 0.55), white: Rgb = [0.7, 0.72, 0.74]; g.use(Mat.Plain, white);
      // Portals like folded paper, with a line of light let into the under side.
      for (const e of [-1, 1]) { g.quad(e * N, 0, e * 0.5, e * N, 0, -e * 0.5, e * N, h, -e * 0.5, e * N, h, e * 0.5); g.quad(e * (N - 0.55), 0, 0.12, e * N, 0, 0.5, e * N, h, 0.5, e * (N - 0.55), h, 0.12); g.quad(e * (N - 0.55), 0, -0.12, e * N, 0, -0.5, e * N, h, -0.5, e * (N - 0.55), h, -0.12); }
      for (let i = 1; i < line.length; i++) for (const e of [-1, 1]) { const [ax, ay] = line[i - 1]!, [bx, by] = line[i]!, [cx, cy] = low[i]!, [dx, dy] = low[i - 1]!; g.quad(ax, ay, e * 0.5, bx, by, e * 0.5, cx, cy, e * 0.12, dx, dy, e * 0.12); }
      g.use(Mat.Lamp, mixRgb(warm, [1, 1, 1], 0.5), warm, 5); for (const e of [-1, 1]) g.quad(e * (N - 0.56), 2.4, -0.1, e * (N - 0.56), 2.4, 0.1, e * (N - 0.56), h, 0.1, e * (N - 0.56), h, -0.1);
      for (let i = 1; i < low.length; i++) g.quad(low[i - 1]![0], low[i - 1]![1] - 0.01, -0.1, low[i - 1]![0], low[i - 1]![1] - 0.01, 0.1, low[i]![0], low[i]![1] - 0.01, 0.1, low[i]![0], low[i]![1] - 0.01, -0.1);
    } else if (style === 'patched') {
      const coat = d.r.pick([[0.34, 0.1, 0.05], [0.07, 0.19, 0.19], [0.36, 0.25, 0.05]] as Rgb[]), low = line.map(([x]) => [x, h - 0.4] as const); d.metal(coat); chain(d, line, 0, 0.2); g.rod(-N, h - 0.4, 0, N, h - 0.4, 0, 0.18);
      const n = 8; d.metal(dim(coat, 0.7)); for (let i = 0; i < n; i++) { const x0 = -N + (2 * N * i) / n, x1 = x0 + N / n, x2 = x0 + (2 * N) / n, top = (x: number) => { let k = 1; while (k < line.length - 1 && line[k]![0] < x) k++; const [a, b] = line[k - 1]!, [c, e] = line[k]!; return b + ((e - b) * (x - a)) / (c - a); }; g.rod(x0, h - 0.4, 0, x1, top(x1), 0, 0.075); g.rod(x1, top(x1), 0, x2, h - 0.4, 0, 0.075); }
      void low; for (const e of [-1, 1]) { d.metal(coat); g.rod(e * N, 0, 0, e * N, h, 0, 0.26, 0.22, 4); g.rod(e * N, h * 0.6, 0, e * (N - 3.4), h - 0.4, 0, 0.12); d.metal(d.steel); for (const y of [0.3, 2.2, h * 0.6]) g.turned(e * N, y, 0, [[0.4, 0], [0.4, 0.16]], 4); }
      // Bulbs on a wire, looped across, and a banner's worth of cloth in every other bay.
      const W = 14; for (let i = 0; i < W; i++) { const u = (i + 0.5) / W, x = -N + 2 * N * u, y = h - 1 - Math.sin(u * Math.PI) * 1.8; d.metal(DARK); g.rod(x - N / W, h - 1 - Math.sin((i / W) * Math.PI) * 1.8, z * 0.5, x + N / W, h - 1 - Math.sin(((i + 1) / W) * Math.PI) * 1.8, z * 0.5, 0.02, 0.02, 3); g.use(Mat.Lamp, warm, warm, 7); g.bulb(x, y - 0.12, z * 0.5, 0.13); } cols(0.5, 4.2);
    } else if (style === 'crystal') {
      const low = inward(line, h, 0.9), neon = d.look.neon[0] ?? warm, seam = mixRgb(warm, neon, 0.5); d.metal([0.16, 0.15, 0.28]);
      for (let i = 1; i < line.length; i++) for (const e of [-1, 1]) { const [ax, ay] = line[i - 1]!, [bx, by] = line[i]!, [cx, cy] = low[i]!, [dx, dy] = low[i - 1]!; g.quad(ax, ay, e * 0.55, bx, by, e * 0.55, cx, cy, 0, dx, dy, 0); }
      g.use(Mat.Lamp, seam, seam, 5); chain(d, low, 0, 0.05, 3);
      // Shards standing at the foot of each, and one hung in the crown like a drop.
      for (const e of [-1, 1]) { d.metal([0.2, 0.19, 0.34]); g.turned(e * (N - 0.1), 0, 0, [[1.0, 0], [0.8, 3], [0.3, h * 0.55], [0.5, h]], 5); g.use(Mat.Lamp, seam, seam, 3.5); g.turned(e * (N - 1.1), 0, 0.5, [[0.26, 0], [0.32, 1.8], [0, 4.4]], 4); g.turned(e * (N - 0.9), 0, -0.6, [[0.2, 0], [0.22, 1], [0, 2.6]], 4); }
      d.metal(DARK); g.rod(0, t - 0.9, 0, 0, t - 5, 0, 0.03, 0.03, 3); g.use(Mat.Lamp, seam, seam, 4.5); g.turned(0, t - 9, 0, [[0, 0], [0.75, 2.4], [0.4, 3.4], [0, 4.2]], 6);
    } else {
      // Two trees leaning together over the way through.
      const bark: Rgb = [0.17, 0.11, 0.06]; g.use(Mat.Plain, bark);
      for (const e of [-1, 1]) {
        g.turned(e * N, 0, 0, [[1.15, 0], [0.7, 1], [0.5, h * 0.55]], 9);
        g.bend([[e * N, h * 0.55, 0], [e * (N - 0.3), h, 0], [e * N * 0.72, h + (t - h) * 0.62, 0], [e * N * 0.3, t - 1.1, 0], [0, t - 0.7, 0]], 0.5, 0.16, 6);
        for (const s of [-1, 1]) { g.bend([[e * (N - 0.1), h * 0.75, 0], [e * N * 0.86, h + (t - h) * 0.42, s * z * 0.4], [e * N * 0.55, h + (t - h) * 0.76, s * z * 0.85]], 0.26, 0.09, 5); g.bend([[e * N * 0.86, h + (t - h) * 0.42, s * z * 0.4], [e * N * 0.9, h + (t - h) * 0.6, s * z * 0.9]], 0.14, 0.06, 4); }
      }
      g.use(Mat.Leaf, LEAF); for (const [x, y, q] of [[-0.86, 0.5, 1.5], [0.86, 0.5, 1.5], [-0.5, 0.86, 1.8], [0.5, 0.86, 1.8], [0, 0.98, 1.6]] as const) for (const s of [-1, 1]) g.egg(x * N, h + (t - h) * y, s * z * 0.62, q * 1.25, q * 0.5, q, 8, 4);
      for (const [x, l] of [[-0.55, 2.6], [0.55, 2.2], [0.12, 3.4]] as const) { const y = h + (t - h) * (x > 0.3 || x < -0.3 ? 0.76 : 0.92); d.metal([0.1, 0.08, 0.05]); g.rod(x * N, y, z * 0.3, x * N, y - l, z * 0.3, 0.03, 0.03, 3); g.use(Mat.Lamp, warm, warm, 5); g.egg(x * N, y - l - 0.4, z * 0.3, 0.32, 0.46, 0.32, 8, 5); }
    }
    g.glow(-N * 0.8, 5, 0, warm, 14, 13); g.glow(N * 0.8, 5, 0, warm, 14, 13);
  },
  /** The window over a way in: bars out from the middle of the sill, and panes in the colours of the town. */
  'hub.gate': (d, f) => {
    const { g, warm, style } = d, N = f.hx - 0.2, h = tones(style).high + 0.8, t = f.t - 0.3, line = vault(style, N, h, t), n = line.length - 1, own = d.look.cloth, neon = d.look.neon[0] ?? warm;
    d.metal(style === 'clean' ? [0.6, 0.62, 0.64] : style === 'crystal' ? [0.2, 0.19, 0.34] : d.brass); g.rod(-N, h, 0, N, h, 0, 0.34, 0.34, 4); chain(d, line, 0, 0.26);
    const at = (i: number, k: number): P => [line[i]![0] * k, h + (line[i]![1] - h) * k], rows = style === 'clean' ? [0.02, 0.98] : [0.22, 0.52, 0.76, 0.97];
    for (let r = 1; r < rows.length; r++) for (let i = 1; i <= n; i++) {
      const [a, b] = [rows[r - 1]!, rows[r]!], p = at(i - 1, a), q = at(i, a), u = at(i, b), v = at(i - 1, b), c = own[(i * 3 + r * 2) % own.length] ?? warm, tint = style === 'clean' ? sky(d) : mixRgb(c, style === 'crystal' ? neon : [0.9, 0.7, 0.35], r === 2 ? 0.35 : 0.6);
      g.use(Mat.Skylight, tint, d.steel, style === 'patched' ? 0.9 : 1.6); g.quad(v[0], v[1], 0, u[0], u[1], 0, q[0], q[1], 0, p[0], p[1], 0);
    }
    d.metal(d.steel); for (let i = 1; i < n; i++) { const p = at(i, rows[0]!), q = at(i, 1); g.rod(p[0], p[1], 0, q[0], q[1], 0, 0.1, 0.1, 4); }
    for (const k of rows.slice(0, -1)) for (let i = 1; i <= n; i++) { const p = at(i - 1, k), q = at(i, k); g.rod(p[0], p[1], 0, q[0], q[1], 0, 0.09, 0.09, 4); }
    if (style !== 'clean') { g.use(Mat.Lamp, style === 'crystal' ? neon : warm, warm, 2.4); const l: P[] = line.map((_, i) => at(i, rows[0]! * 0.92)); for (let i = 1; i < l.length; i++) for (const e of [0.03, -0.03]) g.quad(l[i - 1]![0], l[i - 1]![1], e, l[i]![0], l[i]![1], e, 0.02, h, e, -0.02, h, e); }
    // Cloth down either side of the way in, long enough to move.
    if (style === 'brass' || style === 'patched' || style === 'organic') for (const e of [-1, 1]) { const c = own[e < 0 ? 0 : own.length - 1] ?? warm; g.use(Mat.Cloth, c, mixRgb(c, [1, 0.9, 0.7], 0.5), 0.7); g.quad(e * (N - 2.6) - 0.9, h - 0.6, 0.5, e * (N - 2.6) + 0.9, h - 0.6, 0.5, e * (N - 2.6) + 0.9, h - 7, 0.5, e * (N - 2.6) - 0.9, h - 7, 0.5); }
    g.glow(0, h - 1, 0, warm, 26, 24);
  },
  /** Up inside the tower: galleries of light round the four walls, one over another. */
  'hub.tower': (d, f) => {
    const { g, warm, style } = d, N = f.hx - 0.15, t = f.t, low = t - tones(style).tower + 1.4, c = style === 'crystal' ? d.look.neon[0] ?? warm : warm;
    for (let y = low; y < t - 0.5; y += 3.4) { d.metal(d.brass); for (const e of [-1, 1]) { g.rod(-N, y, e * N, N, y, e * N, 0.13, 0.13, 4); g.rod(e * N, y, -N, e * N, y, N, 0.13, 0.13, 4); } g.use(Mat.Lamp, c, c, 4); for (let i = 0; i < 7; i++) for (const e of [-1, 1]) { const x = -N + ((i + 0.5) / 7) * 2 * N; g.bulb(x, y - 0.25, e * (N - 0.2), 0.14); g.bulb(e * (N - 0.2), y - 0.25, x, 0.14); } }
    d.metal(d.steel); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { g.rod(x * N, 0, z * N, x * N, t, z * N, 0.34, 0.26, 6); g.rod(x * N, t - 0.4, z * N, 0, t - 0.4, 0, 0.16, 0.16, 4); }
    g.glow(0, low, 0, warm, 50, 34);
  },
});
