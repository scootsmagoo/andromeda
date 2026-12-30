import type { Rgb } from '../../core/math';
import type { HullStyle } from '../../universe/civ';
import { Skin } from '../../universe/cityvol';
import type { CitySigns } from '../citysigns';
import { Mat } from '../streetkit';
import { LIVERY } from '../uniforms';
import { fits } from './index';

/** What stands about a precinct: the door, a lamp each side of it, colours on a pole, and room for whatever they drive. */
const BLUE: Rgb = [0.28, 0.55, 1], PALE: Rgb = [0.55, 0.53, 0.47], DARK: Rgb = [0.025, 0.026, 0.03];
const of = (S: CitySigns) => LIVERY[S['style'] as HullStyle], k = (c: Rgb, n: number): Rgb => [c[0] * n, c[1] * n, c[2] * n];
/** Their badge: a ring with an open eye in it. Flat, looking along +z. */
function badge(g: import('../streetkit').Soup, y: number, z: number, r: number, c: Rgb) {
  g.use(Mat.Metal, c);
  const n = 14, at = (i: number, q: number): [number, number, number] => [Math.cos((i / n) * 6.2832) * q, y + Math.sin((i / n) * 6.2832) * q, z];
  for (let i = 0; i < n; i++) { const a = at(i, r * 0.8), b = at(i, r), e = at(i + 1, r), f = at(i + 1, r * 0.8); g.quad(...a, ...b, ...e, ...f); }
  g.quad(-r * 0.62, y, z, 0, y - r * 0.34, z, r * 0.62, y, z, 0, y + r * 0.34, z);
  g.use(Mat.Lamp, BLUE, BLUE, 3); g.egg(0, y, z, r * 0.17, r * 0.17, 0.05, 8, 4);
}
fits({
  beatdoor(d, f, S) {
    const { g } = d, L = of(S), b = 0.6, t = f.t;
    d['box'](0, -0.1, 2.5, 0.22, b, t, Skin.Solid, k(PALE, 0.8));
    for (const s of [-1, 1]) {
      d['box'](s * 0.92, 0.1, 0.88, 0.07, b, 3.5, Skin.Solid, k(L.cloth, 1.4));
      g.use(Mat.Metal, L.trim); g.rod(s * 0.2, b + 1, 0.24, s * 0.2, b + 1.6, 0.24, 0.03); g.quad(s * 0.92 - 0.7, b + 0.12, 0.18, s * 0.92 + 0.7, b + 0.12, 0.18, s * 0.92 + 0.7, b + 0.42, 0.18, s * 0.92 - 0.7, b + 0.42, 0.18);
      g.use(Mat.Lamp, d.warm, d.warm, 1.6); g.quad(s * 0.92 - 0.45, 2.1, 0.18, s * 0.92 + 0.45, 2.1, 0.18, s * 0.92 + 0.45, 3.2, 0.18, s * 0.92 - 0.45, 3.2, 0.18);
    }
    g.use(Mat.Lamp, d.warm, d.warm, 2.2); g.quad(-1.7, 3.6, 0.14, 1.7, 3.6, 0.14, 1.7, 4.1, 0.14, -1.7, 4.1, 0.14);
    // On the front of the porch, where it can be read from over the road.
    badge(g, 5.62, 2.62, 0.52, L.trim);
  },
  beatlamp(d, f, S) {
    const { g } = d, h = f.t, L = of(S);
    d['box'](0, 0, 0.3, 0.3, -0.3, 0.5, Skin.Solid, PALE); g.use(Mat.Metal, DARK); g.turned(0, 0.5, 0, [[0.14, 0], [0.08, 0.2], [0.06, h - 1], [0.2, h - 0.9]], 8);
    g.use(Mat.Lamp, BLUE, BLUE, 5); g.egg(0, h - 0.1, 0, 0.3, 0.36, 0.3, 10, 6); g.use(Mat.Metal, L.trim); g.turned(0, h + 0.2, 0, [[0.24, 0], [0.1, 0.14], [0, 0.34]], 8);
    g.glow(0, h - 0.1, 0, BLUE, 12, 14);
  },
  beatflag(d, f, S) {
    const { g } = d, L = of(S), h = f.t;
    g.use(Mat.Metal, d.steel); g.turned(0, -0.2, 0, [[0.12, 0], [0.07, 0.4], [0.035, h]], 6); g.use(Mat.Metal, L.trim); g.egg(0, h - 0.1, 0, 0.09, 0.09, 0.09, 6, 4);
    // Hung from a bar, so that it can be seen on a day with no wind.
    g.rod(-0.75, h - 0.5, 0.06, 0.75, h - 0.5, 0.06, 0.03);
    g.use(Mat.Cloth, k(L.cloth, 1.6)); g.quad(-0.7, h - 4.2, 0.07, 0.7, h - 4.2, 0.07, 0.7, h - 0.55, 0.07, -0.7, h - 0.55, 0.07);
    g.use(Mat.Cloth, L.trim); g.quad(-0.7, h - 3.9, 0.09, 0.7, h - 3.9, 0.09, 0.7, h - 3.65, 0.09, -0.7, h - 3.65, 0.09); badge(g, h - 1.7, 0.1, 0.5, L.trim);
  },
  /** Lines on the ground for one vehicle, and a number of studs at the end. */
  beatbay(d, f) {
    const { g } = d; g.use(Mat.Plain, [0.5, 0.49, 0.44]);
    for (const s of [-1, 1]) g.quad(s * f.hx - 0.07, 0.03, f.hz, s * f.hx + 0.07, 0.03, f.hz, s * f.hx + 0.07, 0.03, -f.hz, s * f.hx - 0.07, 0.03, -f.hz);
    g.use(Mat.Lamp, BLUE, BLUE, 1.6); for (const s of [-1, 0, 1]) g.quad(s * 1.4 - 0.2, 0.035, -f.hz + 0.35, s * 1.4 + 0.2, 0.035, -f.hz + 0.35, s * 1.4 + 0.2, 0.035, -f.hz + 0.22, s * 1.4 - 0.2, 0.035, -f.hz + 0.22);
  },
  /** The barrier at the yard gate, up. */
  beatbar(d, f, S) {
    const { g } = d, L = of(S), h = f.hz;
    d['box'](0, h, 0.2, 0.2, -0.2, 1.15, Skin.Solid, k(L.cloth, 1.3)); g.use(Mat.Plain, PALE); g.rod(0, 1.05, h - 0.1, 0, 1.05 + h * 1.5, h * 0.2, 0.07, 0.04, 6);
    g.use(Mat.Lamp, [1, 0.25, 0.08], [1, 0.25, 0.08], 3); g.egg(0, 1.05 + h * 1.5, h * 0.2, 0.09, 0.09, 0.09, 6, 4);
  },
  /** Shields, batons and helmets, on hooks. */
  beatrack(d, f, S) {
    const { g } = d, L = of(S);
    g.use(Mat.Metal, d.steel); for (const s of [-1, 1]) g.rod(s * f.hx, 0, 0, s * f.hx, f.t, 0, 0.05); for (const y of [0.4, 1.95]) g.rod(-f.hx, y, 0, f.hx, y, 0, 0.035);
    for (let i = 0; i < 4; i++) { const x = -f.hx + 0.6 + i * 1.05; g.use(Mat.Plain, k(L.plate, 2)); g.quad(x - 0.32, 0.55, 0.12, x + 0.32, 0.55, 0.12, x + 0.32, 1.8, 0.16, x - 0.32, 1.8, 0.16); g.use(Mat.Metal, L.trim); g.quad(x - 0.32, 1.5, 0.17, x + 0.32, 1.5, 0.17, x + 0.32, 1.58, 0.17, x - 0.32, 1.58, 0.17); g.use(Mat.Plain, L.plate); g.egg(x, 2.1, 0, 0.17, 0.15, 0.2, 8, 5); }
  },
});
