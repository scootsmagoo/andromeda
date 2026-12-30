import type { Rgb } from '../../core/math';
import { Skin } from '../../universe/cityvol';
import { PULSE } from '../../universe/civic/signal';
import { dressOf } from '../civic/dress';
import { rail } from '../civic/parts';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';
import { fits } from './index';

const INK: Rgb = [0.02, 0.022, 0.027];
const k_ = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** A round reflector on its back: rim, bowl both ways, three struts to the horn. Faces up from `y`. */
const pan = (d: Draw, x: number, y: number, z: number, r: number, c: Rgb) => { const { g } = d, a = PULSE[d.style][0]; g.use(Mat.Plain, c); g.turned(x, y, z, [[r * 0.12, 0], [r * 0.6, r * 0.12], [r, r * 0.36], [r * 0.97, r * 0.38], [r * 0.6, r * 0.16], [0, r * 0.04]], 14); g.use(Mat.Metal, [0.3, 0.31, 0.33]); for (let i = 0; i < 3; i++) { const t = i * 2.094; g.rod(x + Math.cos(t) * r * 0.9, y + r * 0.33, z + Math.sin(t) * r * 0.9, x, y + r * 0.85, z, 0.02 * Math.max(1, r), undefined, 3); } g.use(Mat.Lamp, a, a, 6); g.egg(x, y + r * 0.85, z, r * 0.07, r * 0.1, r * 0.07, 6, 4); };
fits({
  'signal.door': (d, f) => {
    // A tall slot with a line of light all round it, inside another, inside another.
    const { g } = d, [A, B] = PULSE[d.style], w = f.hx, h = f.t; g.use(Mat.Metal, INK); for (const s of [-1, 1]) { g.quad(s * w, 0, 0, s * w, 0, 1.6, s * w, h, 1.6, s * w, h, 0); g.quad(s * w, 0, 1.6, s * (w + 0.9), 0, 1.6, s * (w + 0.9), h + 0.9, 1.6, s * w, h + 0.9, 1.6); g.quad(s * (w + 0.9), 0, 1.6, s * (w + 0.9), 0, -1, s * (w + 0.9), h + 0.9, -1, s * (w + 0.9), h + 0.9, 1.6); } g.quad(-w, h, 0, w, h, 0, w, h, 1.6, -w, h, 1.6); g.quad(-w, h + 0.9, 1.6, w, h + 0.9, 1.6, w, h, 1.6, -w, h, 1.6); g.quad(-w - 0.9, h + 0.9, -1, w + 0.9, h + 0.9, -1, w + 0.9, h + 0.9, 1.6, -w - 0.9, h + 0.9, 1.6);
    g.use(Mat.Metal, [0.05, 0.055, 0.065]); g.quad(-w, h, 0.05, w, h, 0.05, w, 0, 0.05, -w, 0, 0.05); for (let i = 0; i < 3; i++) { const e = 0.16 + i * 0.5, z = 1.62 - i * 0.55, q = i === 1 ? B : A; g.use(Mat.Neon, q, q, 8 - i * 2); g.bend([[-w - 0.7 + e, 0, z], [-w - 0.7 + e, h + 0.7 - e, z], [w + 0.7 - e, h + 0.7 - e, z], [w + 0.7 - e, 0, z]], 0.045, undefined, 4); } g.use(Mat.Lamp, A, A, 3); g.quad(-0.03, h, 0.08, 0.03, h, 0.08, 0.03, 0, 0.08, -0.03, 0, 0.08); g.glow(0, 2.6, 3, A, 28, 15, 2.6);
  },
  'signal.rail': (d, f) => { const [A] = PULSE[d.style]; rail(d.g, -f.hx, 0, 0, f.hx, 0, 0, 1, dressOf(d).metal, 1); d.g.use(Mat.Lamp, A, A, 5); d.g.bulb(0, 0.9, 0.08, 0.05); },
  'signal.console': (d) => { const { g } = d, [A, B] = PULSE[d.style]; d.box(0, 0, 0.9, 0.35, 0, 0.8, Skin.Metal, INK); g.use(Mat.Metal, INK); g.quad(-0.9, 1.15, -0.3, 0.9, 1.15, -0.3, 0.9, 0.8, 0.35, -0.9, 0.8, 0.35); g.use(Mat.Lamp, A, B, 0.9); for (let i = 0; i < 3; i++) g.quad(-0.8 + i * 0.55, 1.12, -0.24, -0.35 + i * 0.55, 1.12, -0.24, -0.35 + i * 0.55, 0.86, 0.25, -0.8 + i * 0.55, 0.86, 0.25); g.glow(0, 1.2, 0.5, A, 6, 6, 1.2); },
  'signal.bench': (d, f) => { const [A] = PULSE[d.style]; d.box(0, 0, f.hx, 0.28, 0.12, 0.47, Skin.Stone, [0.12, 0.125, 0.135]); d.g.use(Mat.Lamp, A, A, 4); for (const s of [-1, 1]) d.g.rod(-f.hx + 0.1, 0.09, s * 0.22, f.hx - 0.1, 0.09, s * 0.22, 0.03, undefined, 3); d.g.glow(0, 0.3, 0, A, 5, 5, 0.3); },
  'signal.case': (d, f) => {
    // Things worth keeping under glass: a reel, a bent plate, a ball of wire.
    const { g } = d, [A, B] = PULSE[d.style], i = f.p![0]!; d.box(0, 0, f.hx, f.hz, 0, 0.7, Skin.Stone, [0.12, 0.125, 0.135]); g.use(Mat.Lamp, B, B, 2.4); g.quad(-f.hx + 0.1, 0.71, -f.hz + 0.1, f.hx - 0.1, 0.71, -f.hz + 0.1, f.hx - 0.1, 0.71, f.hz - 0.1, -f.hx + 0.1, 0.71, f.hz - 0.1); g.use(Mat.Metal, dressOf(d).metal);
    if (i === 0) for (const x of [-0.5, 0.5]) { g.turned(x, 0.75, 0, [[0.32, 0], [0.32, 0.05], [0.08, 0.06], [0.08, 0.26], [0.32, 0.27], [0.32, 0.32], [0, 0.33]], 12); } else if (i === 1) g.bend([[-0.7, 0.8, 0], [-0.3, 1.2, 0.1], [0.1, 0.95, -0.1], [0.6, 1.35, 0]], 0.09, 0.03, 6); else for (let k = 0; k < 7; k++) { const a = k * 0.9; g.bend(Array.from({ length: 9 }, (_, j) => { const t = (j / 8) * 6.2832; return [Math.cos(t) * 0.36 * Math.cos(a), 1.15 + Math.sin(t) * 0.36, Math.cos(t) * 0.36 * Math.sin(a)] as const; }), 0.018); }
    g.use(Mat.Metal, INK); for (const x of [-1, 1]) for (const z of [-1, 1]) g.rod(x * f.hx * 0.97, 0.7, z * f.hz * 0.94, x * f.hx * 0.97, 1.75, z * f.hz * 0.94, 0.025); d.box(0, 0, f.hx, f.hz, 1.75, 1.8, Skin.Metal, INK); g.glow(0, 1.2, 0.6, A, 7, 6, 1.2);
  },
  // ---- For the streets
  'signal.junction': (d, f) => {
    const { g, r } = d, c = dressOf(d), [A, B] = PULSE[d.style], h = f.t; d.box(0, 0, 0.3, 0.3, -0.2, 0.35, Skin.Stone, c.dark, 8); g.use(Mat.Metal, c.metal); g.rod(0, 0.3, 0, 0, h, 0, 0.09, 0.06, 7); for (let i = 0; i < 3; i++) { const y = h - 0.4 - i * 0.7, w = 0.75 - i * 0.12; g.use(Mat.Metal, c.metal); g.rod(-w, y, 0, w, y, 0, 0.035, undefined, 4); for (const s of [-1, -0.45, 0.45, 1]) { g.use(Mat.Plain, [0.5, 0.52, 0.5]); g.turned(s * w, y, 0, [[0.05, 0], [0.06, 0.05], [0.035, 0.08], [0.055, 0.12], [0, 0.17]], 6); } }
    d.box(0.2, 0, 0.2, 0.16, 1.2, 2.1, Skin.Metal, c.metal); g.use(Mat.Lamp, A, A, 7); for (let i = 0; i < 5; i++) { if (i === 2) g.use(Mat.Lamp, B, B, 7); g.bulb(0.2 + (i % 2 ? 0.07 : -0.07), 1.35 + i * 0.14, 0.18, 0.025); } g.use(Mat.Plain, [0.03, 0.03, 0.03]); for (let i = 0; i < 4; i++) { const x = r.range(-0.7, 0.7); g.bend([[x, h - 0.4 - (i % 3) * 0.7, 0], [x * 0.6, h * 0.55, 0.12], [0.12 + i * 0.05, 2.1, 0.05]], 0.014); } if (r.chance(0.6)) pan(d, 0, h - 0.05, 0, 0.42, [0.6, 0.62, 0.62]); g.use(Mat.Lamp, [1, 0.12, 0.06], [1, 0.12, 0.06], 8); g.bulb(0.1, h + 0.45, 0, 0.05); g.glow(0.2, 1.6, 0.5, A, 5, 5, 1.6);
  },
  'signal.cabinet': (d, f) => { const { g } = d, c = dressOf(d), [A, B] = PULSE[d.style]; d.box(0, 0, f.hx, 0.32, -0.1, f.t, Skin.Metal, k_(c.metal, 0.6)); d.box(0, 0, f.hx + 0.06, 0.38, f.t, f.t + 0.06, Skin.Metal, c.dark); for (let i = 0; i < 3; i++) { const x = (i - 1) * f.hx * 0.64; g.use(Mat.Metal, INK); g.quad(x - 0.23, f.t - 0.1, 0.33, x + 0.23, f.t - 0.1, 0.33, x + 0.23, 0.15, 0.33, x - 0.23, 0.15, 0.33); for (let j = 0; j < 6; j++) { const k = (i * 5 + j * 3) % 4 ? A : B; g.use(Mat.Lamp, k, k, 5); g.quad(x - 0.17, f.t - 0.24 - j * 0.16, 0.34, x - 0.17 + ((i + j * 2) % 5) * 0.08 + 0.04, f.t - 0.24 - j * 0.16, 0.34, x - 0.17 + ((i + j * 2) % 5) * 0.08 + 0.04, f.t - 0.27 - j * 0.16, 0.34, x - 0.17, f.t - 0.27 - j * 0.16, 0.34); } } g.glow(0, 0.9, 0.7, A, 6, 6, 0.9); },
  'signal.duct': (d, f) => { const { g } = d, c = dressOf(d), [A, B] = PULSE[d.style]; d.box(0, 0, f.hx, 0.17, 0, 0.05, Skin.Metal, k_(c.metal, 0.5)); for (let i = 0; i < 7; i++) { g.use(Mat.Lamp, i % 3 ? A : B, A, 5); const x = -f.hx + 0.3 + i * 0.56; g.quad(x, 0.056, -0.05, x + 0.34, 0.056, -0.05, x + 0.34, 0.056, 0.05, x, 0.056, 0.05); } },
  'signal.dish': (d, f) => { const { g } = d, c = dressOf(d); d.box(0, 0, 0.4, 0.4, -0.2, 0.4, Skin.Stone, c.dark, 8); g.use(Mat.Metal, c.metal); g.rod(0, 0.4, 0, 0, f.t - 0.7, 0, 0.09, 0.07, 6); pan(d, 0, f.t - 0.75, 0, 0.72, [0.62, 0.64, 0.64]); },
  'signal.post': (d) => { const { g } = d, [A, B] = PULSE[d.style]; g.use(Mat.Metal, INK); g.turned(0, -0.1, 0, [[0.3, 0], [0.26, 0.15], [0.08, 0.25], [0.08, 1.1]], 8); d.box(0, 0, 0.32, 0.09, 1, 1.65, Skin.Metal, INK); g.use(Mat.Lamp, A, B, 0.85); g.quad(-0.27, 1.6, 0.1, 0.27, 1.6, 0.1, 0.27, 1.06, 0.1, -0.27, 1.06, 0.1); g.glow(0, 1.4, 0.4, A, 5, 5, 1.4); },
});
