import type { Rgb } from '../../core/math';
import { mixRgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';

/** Under the roof of the exchange: lights on long rods, and somewhere to sit while deciding. */
const DARK: Rgb = [0.03, 0.03, 0.032], LEAF: Rgb = [0.05, 0.13, 0.035];
fits({
  'chandelier': (d, f) => {
    const { g, warm } = d, y = Math.min(f.t - 4.6, 13.5), n = 16, r = f.hx * 0.8;
    d.metal(); g.rod(0, f.t, 0, 0, y, 0, 0.09, 0.09, 6);
    for (const [q, h] of [[r, y], [r * 0.6, y - 1.1]] as const) {
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; d.metal(d.brass); g.rod(Math.cos(a) * q, h, Math.sin(a) * q, Math.cos(b) * q, h, Math.sin(b) * q, 0.09, 0.09, 4); g.use(Mat.Lamp, warm, warm, 6); g.egg(Math.cos(a) * q, h - 0.28, Math.sin(a) * q, 0.19, 0.24, 0.19, 6, 4); }
      d.metal(DARK); for (let i = 0; i < 4; i++) { const a = i * 1.571; g.rod(0, y + 1.9, 0, Math.cos(a) * q, h, Math.sin(a) * q, 0.03, 0.03, 3); }
    }
    g.glow(0, y - 1, 0, warm, 60, 34);
  },
  'lampring': (d, f) => {
    const { g, warm } = d, y = f.t - 6.2;
    d.metal(DARK); g.rod(0, f.t, 0, 0, y, 0, 0.035, 0.035, 4);
    g.use(Mat.Lamp, mixRgb(warm, [1, 1, 1], 0.2), warm, 5); g.turned(0, y - 0.5, 0, [[0.05, 0], [0.62, 0.06], [0.7, 0.2]], 12);
    d.metal(d.brass); g.turned(0, y - 0.3, 0, [[0.78, 0], [0.5, 0.2], [0.06, 0.5]], 12);
    g.glow(0, y - 0.8, 0, warm, 22, 20);
  },
  'island': (d, f) => {
    const { g } = d, r = f.hx;
    // A round seat with something green in the middle, which is where everybody says they will meet.
    d.metal(d.steel); g.turned(0, 0, 0, [[r * 0.82, 0], [r * 0.82, 0.4]], 20);
    g.use(Mat.Cloth, d.r.pick(d.look.cloth)); g.turned(0, 0.4, 0, [[r * 0.82, 0], [r, 0.02], [r, 0.12], [r * 0.6, 0.15]], 20);
    g.use(Mat.Plain, [0.2, 0.19, 0.17]); g.turned(0, 0.5, 0, [[r * 0.6, 0], [r * 0.58, 0.42], [r * 0.48, 0.44], [0, 0.4]], 16);
    g.use(Mat.Leaf, LEAF); g.egg(0, 1.65, 0, r * 0.5, 0.85, r * 0.5, 8, 5); g.egg(0.3, 2.5, 0.2, r * 0.3, 0.6, r * 0.3, 7, 4);
  },
  /** A star set into the floor under the lights, eight points for eight ways out. */
  'inlay': (d, f) => {
    const { g } = d, r = f.hx, ring = (q: number, w: number, c: Rgb) => { d.metal(c); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832, b = ((i + 1) / 40) * 6.2832, x = Math.cos(a), z = Math.sin(a), X = Math.cos(b), Z = Math.sin(b); g.quad(X * q, 0.022, Z * q, x * q, 0.022, z * q, x * (q - w), 0.022, z * (q - w), X * (q - w), 0.022, Z * (q - w)); } };
    // Town floors are never quite level, so it is let in as a disc of its own.
    g.use(Mat.Plain, [0.16, 0.15, 0.14]); g.turned(0, -0.4, 0, [[r, 0], [r, 0.41], [0, 0.415]], 40);
    ring(r, 0.35, d.brass); ring(r * 0.93, 0.12, d.brass); ring(r * 0.42, 0.18, d.brass);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854, q = i % 2 ? r * 0.62 : r * 0.9, x = Math.cos(a), z = Math.sin(a), w = r * (i % 2 ? 0.075 : 0.11), b = r * 0.2;
      // Half of each point catches the light and half does not, as they have always been cut.
      for (const e of [-1, 1]) { g.use(Mat.Metal, e > 0 ? d.brass : DARK); const l = [x * b - z * w * e, z * b + x * w * e] as const; const P = [x * q, z * q] as const, [m, n] = e > 0 ? [l, P] : [P, l]; g.quad(0, 0.026, 0, m[0], 0.026, m[1], n[0], 0.026, n[1], n[0], 0.026, n[1]); }
    }
  },
  /** Somewhere to ask: a round counter, lit from inside, with a hat on. */
  'booth': (d, f) => {
    const { g, warm } = d, r = f.hx, c = d.r.pick(d.look.cloth);
    g.use(Mat.Plain, mixRgb(c, DARK, 0.35)); g.turned(0, 0, 0, [[r * 0.92, 0], [r * 0.92, 1.02]], 16);
    d.metal(d.brass); g.turned(0, 1.02, 0, [[r * 0.92, 0], [r * 1.08, 0.02], [r * 1.08, 0.09], [r * 0.7, 0.1]], 16); g.turned(0, 0.02, 0, [[r, 0], [r, 0.14], [r * 0.92, 0.16]], 16);
    g.use(Mat.Lamp, mixRgb(warm, [1, 1, 1], 0.3), warm, 1.6); g.turned(0, 1.12, 0, [[r * 0.6, 0], [r * 0.6, 1.4]], 16);
    d.metal(DARK); for (let i = 0; i < 8; i++) { const a = i * 0.7854 + 0.39; g.rod(Math.cos(a) * r * 0.9, 1.1, Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9, 2.6, Math.sin(a) * r * 0.9, 0.035, 0.035, 4); }
    g.use(Mat.Cloth, c); g.turned(0, 2.55, 0, [[r * 1.25, 0], [r * 1.27, 0.22], [r * 0.75, 0.7], [r * 0.2, 1.05], [0, 1.1]], 16);
    d.metal(d.brass); g.rod(0, 3.6, 0, 0, 4.3, 0, 0.05, 0.02, 5); g.egg(0, 4.3, 0, 0.13, 0.13, 0.13, 6, 4);
    g.glow(0, 2.2, 0, warm, 9, 9);
  },
});
