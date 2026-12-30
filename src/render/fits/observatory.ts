import type { Rgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';
import { LAMP_DRESS } from './lamps';
import { cube } from './shapes';

const STONE: Rgb = [0.4, 0.4, 0.41], BRASS: Rgb = [0.55, 0.36, 0.12], NIGHT: Rgb = [0.02, 0.03, 0.07], PALE: Rgb = [0.66, 0.66, 0.64], dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** Worlds as they look from here: sea and land, bands, or rust. */
export const WORLDS: readonly (readonly Rgb[])[] = [[[0.03, 0.12, 0.26], [0.1, 0.2, 0.06], [0.7, 0.7, 0.68]], [[0.5, 0.34, 0.18], [0.34, 0.2, 0.1], [0.62, 0.5, 0.34]], [[0.42, 0.14, 0.05], [0.28, 0.09, 0.04], [0.6, 0.56, 0.5]], [[0.12, 0.34, 0.4], [0.22, 0.46, 0.5], [0.5, 0.62, 0.62]], [[0.3, 0.3, 0.32], [0.18, 0.18, 0.2], [0.42, 0.42, 0.42]]];
/** Everybody in town has an opinion on where to put the tripod. */
fits({
  /** A world on a stone, in bands. */
  globe(d) {
    const { g, r } = d, w = r.pick(WORLDS), R = r.range(0.42, 0.55), y = 1.3, ring = r.chance(0.3), n = 7; g.use(Mat.Plain, STONE); g.turned(0, 0, 0, [[0.42, 0], [0.42, 0.14], [0.26, 0.22], [0.18, 0.55], [0.26, 0.7], [0, 0.72]], 10);
    for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI, b = ((j + 1) / n) * Math.PI; g.use(j === 0 || j === n - 1 ? Mat.Plain : Mat.Metal, w[j === 0 || j === n - 1 ? 2 : r.chance(0.5) ? 0 : 1]!); g.turned(0, y, 0, [[Math.sin(a) * R, -Math.cos(a) * R], [Math.sin((a + b) / 2) * R, -Math.cos((a + b) / 2) * R], [Math.sin(b) * R, -Math.cos(b) * R]], 14); }
    d.metal(BRASS); for (let i = 0; i < 12; i++) { const a = -1.2 + (i / 12) * 3.9, b = a + 0.325; g.rod(Math.sin(a) * R * 1.12, y - Math.cos(a) * R * 1.12, 0, Math.sin(b) * R * 1.12, y - Math.cos(b) * R * 1.12, 0, 0.022, 0.022, 4); } if (ring) g.turned(0, y, 0, [[R * 1.3, 0], [R * 1.75, 0.01], [R * 1.3, 0.012]], 20);
  },
  /** For anybody. It takes no coins. */
  spyglass(d) { const { g, r } = d, a = r.range(-0.6, 0.6), e = r.range(0.4, 0.8), D = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)] as const, p = (t: number) => [D[0] * t, 1.35 + D[1] * t, D[2] * t] as const; d.metal(d.steel); for (let i = 0; i < 3; i++) { const q = i * 2.094 + 0.4; g.rod(Math.cos(q) * 0.42, 0, Math.sin(q) * 0.42, 0, 1.25, 0, 0.03, 0.022, 5); } g.egg(0, 1.3, 0, 0.09, 0.1, 0.09, 7, 4); d.metal(BRASS); g.rod(...p(-0.42), ...p(0.1), 0.055, 0.065, 9); g.rod(...p(0.1), ...p(0.66), 0.08, 0.1, 9); g.rod(...p(0.64), ...p(0.7), 0.125, 0.125, 9); g.use(Mat.Glaze, [0.4, 0.55, 0.8], NIGHT, 4); g.rod(...p(0.7), ...p(0.71), 0.1, 0.001, 9); d.metal(NIGHT); g.rod(...p(-0.42), ...p(-0.52), 0.045, 0.06, 7); },
  /** Tells the hour by day. By night there are other ways. */
  sundial(d) { const { g } = d; g.use(Mat.Plain, STONE); g.turned(0, 0, 0, [[0.48, 0], [0.48, 0.12], [0.24, 0.2], [0.2, 0.75], [0.46, 0.88], [0.46, 0.96], [0, 0.96]], 12); d.metal(BRASS); g.turned(0, 0.965, 0, [[0.4, 0], [0.38, 0.012], [0, 0.012]], 16); const a = g.v(0, 0.98, -0.26, 1, 0, 0), b = g.v(0, 0.98, 0.28, 1, 0, 0), c = g.v(0, 1.36, -0.26, 1, 0, 0); g.tri(a, b, c); g.use(Mat.Plain, NIGHT); for (let i = 0; i < 9; i++) { const t = -0.2 + i * 0.44; cube(g, Math.cos(t) * 0.32, 0.982, Math.sin(t) * 0.32, 0.03, 0.002, 0.008, t); } },
  /** A bench that leans so far back that there is only one thing to look at. */
  starseat(d, f) { const { g } = d, w = f.hx; g.use(Mat.Plain, STONE); for (const s of [-0.8, 0.8]) cube(g, s * w, 0.14, 0, 0.07, 0.14, 0.36); g.use(Mat.Plain, [0.17, 0.1, 0.055]); for (let i = 0; i < 6; i++) { const z = 0.42 - i * 0.17, y = 0.3 + (i > 2 ? (i - 2) * 0.11 : 0); g.quad(-w, y, z, w, y, z, w, y + (i > 2 ? 0.09 : 0), z - 0.14, -w, y + (i > 2 ? 0.09 : 0), z - 0.14); } },
  /** One's own dome, at the bottom of the garden. */
  smalldome(d, f) { const { g, r } = d, R = f.hx * 0.94, a0 = r.range(0, 6.28); g.use(Mat.Plain, dim(PALE, 0.8)); g.turned(0, 0, 0, [[R, 0], [R, 1.9]], 20); g.use(Mat.Plain, STONE); g.turned(0, 1.86, 0, [[R * 1.06, 0], [R * 1.06, 0.14], [R, 0.18]], 20); const n = 20, m = 5; for (let i = 0; i < n; i++) { const slit = i === 0; for (let j = 0; j < m; j++) { const a = a0 + (i / n) * 6.2832, b = a0 + ((i + 1) / n) * 6.2832, u = (j / m) * 1.5, v = ((j + 1) / m) * 1.5, P = (t: number, h: number) => [Math.cos(t) * Math.cos(h) * R, 2 + Math.sin(h) * R, Math.sin(t) * Math.cos(h) * R] as const; if (slit) g.use(Mat.Plain, NIGHT); else g.use(Mat.Metal, dim(PALE, i & 1 ? 0.95 : 0.8)); g.quad(...P(a, u), ...P(b, u), ...P(b, v), ...P(a, v)); } } d.metal(BRASS); const D = [Math.cos(a0 + 0.157) * 0.75, 0.66, Math.sin(a0 + 0.157) * 0.75]; g.rod(D[0]! * R * 0.6, 2.2 + D[1]! * R * 0.6, D[2]! * R * 0.6, D[0]! * R * 1.35, 2.2 + D[1]! * R * 1.35, D[2]! * R * 1.35, 0.17, 0.2, 9); g.use(Mat.Plain, NIGHT); g.quad(-0.42, 1.75, R + 0.02, 0.42, 1.75, R + 0.02, 0.42, 0, R + 0.02, -0.42, 0, R + 0.02); g.use(Mat.Lamp, [0.9, 0.12, 0.05], [0.9, 0.12, 0.05], 2.5); g.bulb(0.65, 1.7, R + 0.02, 0.07); },
});
/** A hood on every lamp, so that what light there is goes down. */
LAMP_DRESS.observatory = (d, h, wide, style) => {
  const { g } = d, z = style === 'brass' ? 1.05 : style === 'clean' ? 1.35 : style === 'patched' ? 1.1 : style === 'crystal' ? 0 : 1.25, y = style === 'crystal' ? h * 1.02 : h - 0.1; d.metal(dim(d.steel, 0.9)); for (const s of wide && style === 'brass' ? [-1, 1] : [1]) { g.turned(0, y - 0.52, s * z, [[0.5, 0], [0.47, 0.2], [0.28, 0.48], [0.05, 0.6], [0, 0.72]], 9); }
};
