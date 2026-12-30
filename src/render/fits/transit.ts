import type { Rgb } from '../../core/math';
import { mixRgb } from '../../core/math';
import { Mat } from '../streetkit';
import { fits } from './index';

/** Under the roof of the exchange: lights on long rods, and somewhere to sit while deciding. */
const DARK: Rgb = [0.03, 0.03, 0.032], LEAF: Rgb = [0.05, 0.13, 0.035];
fits({
  'chandelier': (d, f) => {
    const { g, warm } = d, y = f.t - 4.6, n = 16, r = f.hx * 0.8;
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
});
