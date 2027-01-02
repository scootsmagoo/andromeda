import { mixRgb, type Rgb } from '../core/math';
import { Skin, type Vol } from '../universe/citylayout';
import { purposeBy } from '../universe/civic/streets';
import type { Fit } from '../universe/streetplan';
import type { Draw } from './citystreet';
import { Mat, WHOLE } from './streetkit';

/**
 * What stands on the flat roofs of ordinary houses, over what the city shader paints there (`ROOF_GLSL` in frontage.ts): the head of the stairs with
 * its lamp, washing, dishes, panels, fans, chimneys that smoke, beds of something to eat. Which of them says who lives below.
 */
const DARK: Rgb = [0.025, 0.026, 0.028], CREAM: Rgb = [0.72, 0.67, 0.55], WOOD: Rgb = [0.16, 0.09, 0.045], SOIL: Rgb = [0.045, 0.032, 0.022], LEAF: Rgb = [0.05, 0.09, 0.025];
const k3 = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
type Clear = (px: number, pz: number, w: number, e: number) => boolean;

/** Lays things out on one roof. `to` moves the frame to a place on it, turned. Costs a few hundred triangles at the most. */
export function rooftop(d: Draw, v: Vol, style: string, clear: Clear, to: (x: number, z: number, a: number) => void) {
  const { r, look, g, box, warm } = d, P = purposeBy(look), home = v.skin === Skin.Punched || v.skin === Skin.Brick || v.skin === Skin.Shop, hx = v.hx - 1.6, hz = v.hz - 1.6; if (hx < 2 || hz < 2) return;
  const spot = (w: number, e: number): boolean => { for (let i = 0; i < 4; i++) { const x = r.range(-1, 1) * Math.max(0, hx - w), z = r.range(-1, 1) * Math.max(0, hz - e); if (clear(v.x + x, v.z + z, w, e)) { to(v.x + x, v.z + z, r.int(0, 3) * 1.5707963); return true; } } return false; };
  // Somebody has to get up here.
  if (spot(1.6, 1.8)) {
    const c = k3(look.walls[r.int(0, look.walls.length - 1)]!, 0.7); box(0, 0, 1.25, 1.5, 0, 2.5, Skin.Solid, c); box(0, 0, 1.4, 1.65, 2.5, 2.62, Skin.Metal, d.steel); box(0, 1.5, 0.46, 0.05, 0.05, 2.05, Skin.Wood, mixRgb(WOOD, d.cloth(), 0.5));
    g.use(Mat.Lamp, warm, warm, 6); g.bulb(0.7, 2.2, 1.6, 0.08); g.glow(0.4, 2.1, 2, warm, 7, 8);
  }
  const green = look.green + (P === 'granary' ? 0.6 : 0), n = Math.min(3, 1 + Math.floor((hx * hz) / 90));
  for (let i = 0; i < n; i++) {
    const what = r.weighted([['wash', home && style !== 'clean' && look.temper !== 'grand' ? 2.2 : 0], ['dish', P === 'signal' ? 5 : P === 'observatory' ? 2.4 : 0.8], ['sun', style === 'clean' || style === 'crystal' ? 2.4 : 1], ['fans', home ? 0.8 : 2.4], ['beds', 2 * green], ['stack', style === 'brass' || P === 'forge' ? 1.6 : 0.3], ['sit', 0.4 + look.lively]] as const);
    if (what === 'wash' && spot(3, 1.2)) {
      d.metal(); for (const s of [-2.8, 2.8]) { g.rod(s, 0, 0, s, 2.1, 0, 0.035, 0.03, 4); g.rod(s, 2.05, -0.8, s, 2.05, 0.8, 0.025, 0.025, 3); } for (const z of r.chance(0.5) ? [-0.7, 0.7] : [0]) d.laundry(-2.8, 2.8, 2.05, z, 9);
    } else if (what === 'dish' && spot(1.5, 1.5)) {
      const R = r.range(0.7, 1.5), h = R + 0.7; d.metal(); g.rod(0, 0, 0, 0, h, 0, 0.07, 0.05, 4); d.plain(P === 'signal' ? [0.62, 0.64, 0.66] : [0.42, 0.42, 0.4]);
      // Tilted by hand: a bowl whose rim leans back.
      const N = 10, at = Array.from({ length: N }, (_, j) => { const a = (j / N) * 6.2832, x = Math.cos(a) * R, y = Math.sin(a) * R; return g.v(x, h + y * 0.72, 0.35 + 0.35 * R - y * 0.69, 0, 0.69, 0.72); }), m = g.v(0, h - 0.1, 0.12, 0, 0.69, 0.72); for (let j = 0; j < N; j++) g.tri(m, at[j]!, at[(j + 1) % N]!);
      d.metal(); g.rod(0, h, 0.15, 0, h + 0.55 * R, 0.35 + 0.95 * R, 0.02, 0.02, 3); if (P === 'signal') { g.use(Mat.Lamp, [1, 0.12, 0.08], DARK, 5); g.bulb(0, h + 0.55 * R, 0.35 + 0.95 * R, 0.06); }
    } else if (what === 'sun' && spot(2.6, 2)) {
      for (const z of [-1.3, 0, 1.3]) { g.use(Mat.Tile, [0.012, 0.022, 0.06], [0.02, 0.035, 0.09], 0.55); g.quad(-2.4, 1, z - 0.45, 2.4, 1, z - 0.45, 2.4, 0.25, z + 0.45, -2.4, 0.25, z + 0.45); d.metal(); for (const s of [-2, 2]) g.rod(s, 0, z - 0.42, s, 0.98, z - 0.42, 0.025, 0.025, 3); }
    } else if (what === 'fans' && spot(1.9, 1)) {
      box(0, 0, 1.8, 0.85, 0.12, 1.1, Skin.Metal, [0.3, 0.3, 0.29]); g.use(Mat.Fan, [0.28, 0.28, 0.27], DARK, r.range(1, 15)); for (const s of [-0.9, 0.9]) { const q = 0.72, a = g.v(s - q, 1.12, q, 0, 1, 0, 0, 0), b = g.v(s + q, 1.12, q, 0, 1, 0, 1, 0), c = g.v(s + q, 1.12, -q, 0, 1, 0, 1, 1), e = g.v(s - q, 1.12, -q, 0, 1, 0, 0, 1); g.tri(a, b, c); g.tri(a, c, e); }
      if (r.chance(0.5)) { g.use(Mat.Steam, [0.8, 0.82, 0.85], CREAM, r.range(0, 15)); for (const t of [0, 1.57]) g.sign(0.9, 2.5, 0, 1, 1.5, WHOLE, t); }
    } else if (what === 'beds' && spot(2.4, 1.8)) {
      for (const z of [-1, 1]) { box(0, z, 2.2, 0.5, 0, 0.42, Skin.Wood, WOOD); box(0, z, 2.1, 0.42, 0.4, 0.45, Skin.Solid, SOIL); g.use(r.chance(0.5) ? Mat.Flower : Mat.Leaf, k3(LEAF, r.range(0.9, 1.6)), r.pick(look.cloth)); for (const x of [-1.5, -0.5, 0.5, 1.5]) g.egg(x, 0.62, z, 0.5, r.range(0.25, 0.5), 0.36, 6, 3); }
      if (P === 'granary') { d.metal(); g.use(Mat.Rail, [0.5, 0.52, 0.5], DARK, 5); for (const s of [-1, 1]) g.quad(-2.4, 2.5, 0, 2.4, 2.5, 0, 2.4, 0.6, s * 1.7, -2.4, 0.6, s * 1.7); const c: Rgb = [1, 0.62, 0.85]; g.use(Mat.Lamp, c, c, 3); g.rod(-2.2, 2.3, 0, 2.2, 2.3, 0, 0.03, 0.03, 3); g.glow(0, 2.2, 0, c, 9, 9); }
    } else if (what === 'stack' && spot(0.9, 0.7)) {
      const h = r.range(1.4, 2.4); box(0, 0, 0.8, 0.45, 0, h, Skin.Brick, [0.3, 0.14, 0.09]); d.plain([0.32, 0.16, 0.09]); for (const s of [-0.4, 0.4]) g.turned(s, h, 0, [[0.17, 0], [0.13, 0.5], [0.16, 0.55]], 6); g.use(Mat.Steam, P === 'forge' ? [0.5, 0.42, 0.36] : [0.6, 0.6, 0.62], CREAM, r.range(0, 15)); for (const t of [0, 1.57]) g.sign(0.3, h + 2.2, 0, 0.9, 1.8, WHOLE, t);
    } else if (what === 'sit' && v.t < 45 && spot(2, 2)) {
      box(0, 0, 2, 2, 0, 0.1, Skin.Wood, WOOD); box(-1.5, 0, 0.35, 1.5, 0.1, 0.5, Skin.Wood, k3(WOOD, 1.3)); d.metal(); for (const [a, b] of [[-1.9, -1.9], [1.9, -1.9], [1.9, 1.9], [-1.9, 1.9]] as const) g.rod(a, 0, b, a, 2.4, b, 0.035, 0.035, 4);
      const c = look.temper === 'neon' ? d.neon() : warm; for (const [a, b, e, f] of [[-1.9, -1.9, 1.9, 1.9], [1.9, -1.9, -1.9, 1.9]] as const) { const at: Rgb[] = []; d.metal(DARK); g.sag(a, 2.4, b, e, 2.4, f, 0.3, 0.01, 6, (x, y, z) => at.push([x, y, z])); g.use(Mat.Lamp, c, c, 6); for (const [x, y, z] of at) g.bulb(x, y - 0.08, z, 0.06); }
      g.glow(0, 2, 0, c, 14, 9); d.chair(0.8, 0.6, 2.4); d.planter({ hx: 0.8, hz: 0.3 } as Fit);
    }
  }
}
