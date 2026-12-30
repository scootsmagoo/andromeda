import { hex, type Rgb } from '../../core/math';
import { PEOPLES } from '../../universe/peoples';
import { Skin } from '../../universe/cityvol';
import type { Draw } from '../citystreet';
import { Mat } from '../streetkit';
import { fits } from './index';
import { CREAM, INKY, WOOD, board, drape, fire, k3, lan, lit, plain, sail, stone } from './folkkit';
import { plate, wares } from './kit';

/** What enclave/homeware.ts puts out: cheap things in strong colours, at the height of an eye, for the quarters that were all wall. */
const DYE = ['#c23a26', '#e8dcc0', '#1f6f78', '#27406e', '#d98a2b', '#8f2f4a'].map(hex), HIDE = ['#b5562a', '#c98a3a', '#8a2f22', '#d2b48a'].map(hex), BRASS: Rgb = [0.55, 0.32, 0.08], PALE: Rgb = [0.17, 0.135, 0.1], ROCK: Rgb = [0.075, 0.068, 0.062], HOT: Rgb = [1, 0.27, 0.04];
const AMBER: Rgb = [1, 0.56, 0.16], TIDE: Rgb = [0.24, 0.85, 0.75], WAX: Rgb = [0.6, 0.38, 0.13], DEEP: Rgb = [0.3, 0.13, 0.03], VEIL = ['#e8a838', '#f2dfae', '#b0502a', '#6d5aa8', '#d8c04a'].map(hex), COATS = ['#d8d4c8', '#c8602c', '#3f7f8c', '#d0a83a', '#5a6f8c', '#8c4a5a'].map(hex);
const HONEY = PEOPLES.kyth.light[0]!, SIGNAL = PEOPLES.unowned.light;
/** Bowls and what is in them, with a light among them. */
function supper(d: Draw, w: number, y: number, deep: number, c: Rgb, n = 5) { const { g, r } = d; for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * 2 * w, z = (i % 2 ? 1 : -1) * deep * 0.45; plain(d, i % 3 ? CREAM : c); g.turned(x, y, z, [[0.05, 0], [0.13, 0.07]], 6); plain(d, r.pick([[0.35, 0.16, 0.05], [0.14, 0.22, 0.06], [0.4, 0.28, 0.1]] as Rgb[])); g.turned(x, y + 0.055, z, [[0.115, 0], [0, 0.03]], 6); } }

/** What hangs over a wide way in: their colours, their lamps, and the biggest lamp in the middle. */
function line(d: Draw, f: { hx: number; t: number }, who: 'veshi' | 'korrum' | 'ithiri' | 'tessar') {
  const { g } = d, P = PEOPLES[who], w = f.hx, n = Math.max(6, Math.round(w * 0.75)), at: [number, number, number][] = []; d.metal(INKY); for (const q of [0, 0.5]) g.sag(-w, f.t + q, 0, w, f.t + q, 0, 1.15, 0.045, n, q ? undefined : (x, y, z) => at.push([x, y, z]));
  const m = at.length >> 1; at.forEach(([x, y, z], i) => { if (i === m) { lan(d, x, y - 1.35, z, 0.8, P.light[0]!, 1.15, 2.8, 0.5); lan(d, x, y - 2.75, z, 0.4, P.light[1]!, 1.1, 2.8, 0); } else if (i % 2) lan(d, x, y - 0.6, z, 0.3, P.light[i % P.light.length]!, 1.3, 2.8, 0.3); else drape(d, x, y + 0.1, z, 0.48, 1.9 + ((i * 5) % 3) * 0.35, P.cloth[(i >> 1) % P.cloth.length]!, CREAM, i % 4 ? 30 : 4, 0.14, 0, 3); });
  g.glow(0, f.t - 1, 0, P.light[0]!, 26, 16, 0);
}

fits({
  'veshi.gateline.over': (d, f) => line(d, f, 'veshi'), 'korrum.gateline.over': (d, f) => line(d, f, 'korrum'), 'ithiri.gateline.over': (d, f) => line(d, f, 'ithiri'), 'tessar.gateline.over': (d, f) => line(d, f, 'tessar'),
  /** The week's dyeing, hung out over the walk. */
  'veshi.dyeline': (d, f) => {
    const { g, r } = d, w = f.hx, h = f.t; plain(d, WOOD); for (const s of [-1, 1]) { g.rod(s * w, 0, -0.25, s * w * 0.98, h, 0, 0.07, 0.05, 4); g.rod(s * w, 0, 0.25, s * w * 0.98, h, 0, 0.05, 0.04, 4); } g.rod(-w * 1.08, h - 0.05, 0, w * 1.08, h - 0.05, 0, 0.05, 0.05, 4);
    const n = 3, one = r.pick(DYE); for (let i = 0; i < n; i++) drape(d, ((i + 0.5) / n - 0.5) * 2 * w * 0.92, h - 0.08, 0, w / n * 0.82, r.range(1.7, 2.5), r.chance(0.55) ? one : r.pick(DYE), CREAM, r.chance(0.35) ? 5 : 40, 0.1, 0, 4);
  },
  /** Low table, a lamp over it, somebody's supper. */
  'veshi.table': (d) => { const { g } = d; board(d, 0, 0, 0.9, 0.45, 0.5, 0.58, k3(WOOD, 1.4)); for (const s of [-1, 1]) board(d, s * 0.7, 0, 0.05, 0.36, 0, 0.5, WOOD); supper(d, 0.8, 0.58, 0.45, DYE[0]!); plain(d, WOOD); g.bend([[0.85, 0, 0.4], [0.9, 1.7, 0.42], [0.5, 2.15, 0.2]], 0.035, 0.025, 3); lan(d, 0.5, 1.7, 0.2, 0.2, AMBER, 1.3, 3.2, 0.2); g.glow(0, 1.2, 0, AMBER, 9, 6); },
  /** Cloth let down from the wall on two poles. */
  'veshi.awn.trim': (d, f) => { const { g, r } = d, w = f.hx, y = f.t, c = r.pick(DYE); plain(d, WOOD); for (const s of [-1, 1]) g.rod(s * w, y, 0, s * w, y - 0.5, 1.35, 0.03, 0.03, 3); sail(d, [-w, y, 0.03], [w, y, 0.03], [w, y - 0.5, 1.35], [-w, y - 0.5, 1.35], 0.1, c, CREAM, 1.2, 3); lan(d, w * 0.5, y - 0.75, 1.1, 0.15, r.chance(0.8) ? AMBER : TIDE, 1.3, 3, 0.15); },
  'veshi.raft.flat': (d) => { const { g, r } = d; for (let i = 0; i < 4; i++) { const a = i * 2.4, k = 0.2 + 0.25 * i, x = Math.cos(a) * k, z = Math.sin(a) * k; plain(d, i % 2 ? CREAM : r.pick(DYE)); g.turned(x, 0.1, z, [[0.1, 0], [0.24, 0.1]], 5, 1.5, 0.8); lit(d, r.chance(0.7) ? AMBER : TIDE, 3.4); g.turned(x, 0.14, z, [[0.09, 0], [0.11, 0.16], [0.04, 0.24]], 5); } g.glow(0, 0.4, 0, AMBER, 5, 4); },

  /** A bell of theirs, on its frame. It is rung for a birth and for a fire. */
  'korrum.bell': (d, f) => {
    const { g } = d, h = f.t; for (const s of [-1, 1]) stone(d, s * 0.95, 0, 0.2, 0.42, -0.2, h - 0.3, PALE, 4, 0.8); stone(d, 0, 0, 1.25, 0.36, h - 0.3, h + 0.1, ROCK); d.metal(BRASS); g.turned(0, 0.75, 0, [[0.68, 0], [0.62, 0.1], [0.5, 0.55], [0.42, 1.2], [0.28, 1.6], [0, 1.72]], 10); d.metal(k3(BRASS, 0.5)); g.turned(0, 1.35, 0, [[0.56, 0], [0.56, 0.08]], 10); d.metal(INKY); g.rod(0, 2.4, 0, 0, h - 0.25, 0, 0.06, 0.06, 4);
    lit(d, HOT, 2.2); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.quad(s * 0.95 - 0.07, 0.95 + i * 0.42, 0.4 - i * 0.02, s * 0.95 + 0.07, 0.95 + i * 0.42, 0.4 - i * 0.02, s * 0.95 + 0.07, 0.75 + i * 0.42, 0.42 - i * 0.02, s * 0.95 - 0.07, 0.75 + i * 0.42, 0.42 - i * 0.02);
  },
  /** One slab, and a fire let into the middle of it to keep the bread warm. */
  'korrum.table': (d) => { const { g } = d; for (const s of [-1, 1]) stone(d, s * 0.95, 0, 0.26, 0.34, -0.1, 0.56, ROCK); stone(d, 0, 0, 1.5, 0.5, 0.56, 0.72, PALE); d.metal(INKY); g.turned(0, 0.7, 0, [[0.24, 0], [0.3, 0.1]], 6); fire(d, 0, 0.74, 0, 0.17, 0.36); supper(d, 1.35, 0.72, 0.5, HIDE[0]!, 6); g.glow(0, 1.1, 0, HOT, 10, 7); },
  /** Hot metal let into the wall, one for each house that has stood there. */
  'korrum.boss.trim': (d, f) => { const { g, r } = d, y = f.t - 0.5; d.metal(BRASS); plate(g, 0, y, 0.06, 0.95, 10); d.metal(k3(BRASS, 0.35)); plate(g, 0, y, 0.09, 0.74, 10); d.metal(r.chance(0.5) ? BRASS : [0.34, 0.13, 0.06]); for (let i = 0; i < 8; i++) { const a = i * 0.7854, c = Math.cos(a), s = Math.sin(a); g.quad(c * 0.68 - s * 0.03, y + s * 0.68 + c * 0.03, 0.12, c * 0.68 + s * 0.03, y + s * 0.68 - c * 0.03, 0.12, c * 0.3 + s * 0.09, y + s * 0.3 - c * 0.09, 0.12, c * 0.3 - s * 0.09, y + s * 0.3 + c * 0.09, 0.12); } lit(d, HOT, 3.4); plate(g, 0, y, 0.13, 0.2, 8); },
  /** Dyed hides on an iron bar: the only soft thing in the street. */
  'korrum.hide.trim': (d, f) => { const { g, r } = d, w = f.hx, y = f.t, c = r.pick(HIDE); d.metal(INKY); for (const s of [-1, 1]) g.rod(s * w * 0.94, y, 0, s * w * 0.94, y - 0.35, 1.5, 0.045, 0.045, 4); sail(d, [-w, y + 0.05, 0.02], [w, y + 0.05, 0.02], [w, y - 0.38, 1.6], [-w, y - 0.38, 1.6], 0.16, c, r.pick(HIDE), 0.8, 3); g.use(Mat.Cloth, k3(c, 0.8), HIDE[3]!, 3); for (let i = 0; i < 6; i++) { const x = ((i + 0.5) / 6 - 0.5) * 2 * w, q = w / 6; g.quad(x - q, y - 0.38, 1.6, x + q, y - 0.38, 1.6, x + q * 0.35, y - 0.68, 1.6, x - q * 0.35, y - 0.68, 1.6); } },

  /** Strips of dyed gauze from a ring on a post, with a light up inside. */
  'kyth-veil'(d, f) { const { g, r } = d, h = f.t, one = r.pick(VEIL); d.box(0, 0, 0.3, 0.3, -0.1, 0.4, Skin.Comb, WAX, 6); plain(d, DEEP); g.rod(0, 0.3, 0, 0, h, 0, 0.08, 0.06, 5); g.turned(0, h - 0.45, 0, [[0.95, 0], [0.98, 0.07]], 6); for (let i = 0; i < 6; i++) { const a = i * 1.0472; g.rod(0, h, 0, Math.cos(a) * 0.95, h - 0.4, Math.sin(a) * 0.95, 0.02, 0.02, 3); drape(d, Math.cos(a + 0.52) * 0.84, h - 0.42, Math.sin(a + 0.52) * 0.84, 0.34, 1.7 + (i % 3) * 0.35, i % 2 ? one : VEIL[1]!, one, 30, 0.1, a + 0.52 + 1.5708, 3); } lit(d, HONEY, 3); g.turned(0, h - 1.1, 0, [[0.12, 0], [0.2, 0.2], [0.12, 0.42]], 6); g.glow(0, h - 1.1, 0, HONEY, 10, 8); },
  /** Six sides, so that nobody is at the end of it. */
  'kyth-table'(d) { const { g, r } = d; d.box(0, 0, 0.34, 0.34, -0.1, 0.6, Skin.Comb, WAX, 6); d.box(0, 0, 0.78, 0.78, 0.6, 0.7, Skin.Solid, r.pick(VEIL), 6); supper(d, 0.5, 0.7, 0.6, VEIL[2]!, 4); lit(d, HONEY, 3); g.turned(0, 0.7, 0, [[0.09, 0], [0.13, 0.16], [0.05, 0.32]], 6); g.glow(0, 1.1, 0, HONEY, 8, 6); },
  /** A light for each of the house, all burning down together. */
  'kyth-tapers'(d) { const { g, r } = d; d.box(0, 0, 0.55, 0.55, -0.1, 0.14, Skin.Comb, WAX, 6); for (let i = 0; i < 7; i++) { const a = i * 1.0472, k = i === 6 ? 0 : 0.36, x = Math.cos(a) * k, z = Math.sin(a) * k, h = r.range(0.25, 0.75) + (k ? 0 : 0.3); plain(d, i % 2 ? VEIL[1]! : VEIL[0]!); g.turned(x, 0.12, z, [[0.1, 0], [0.085, h]], 5); lit(d, [1, 0.7, 0.3], 6); g.turned(x, 0.13 + h, z, [[0.035, 0], [0, 0.13]], 4); } g.glow(0, 0.9, 0, HONEY, 9, 6); },

  /** The blind side of somebody's cabin, seen to: a coat of paint, a round window, a shelf of things that grow. */
  'unowned-face'(d, f) {
    const { g, r } = d, w = f.hx, y = f.t, c = r.pick(COATS), e = r.pick(COATS), l = r.pick(SIGNAL); plain(d, c); g.quad(-w, y, 0.04, w, y, 0.04, w, 0.55, 0.04, -w, 0.55, 0.04); plain(d, e); const q = r.range(0.9, 1.5); g.quad(-w, q + 0.32, 0.05, w, q + 0.75, 0.05, w, q + 0.35, 0.05, -w, q - 0.08, 0.05);
    const x = (r.chance(0.5) ? 1 : -1) * w * 0.45; d.metal([0.3, 0.3, 0.32]); plate(g, x, 1.72, 0.07, 0.46, 10); lit(d, [1, 0.72, 0.4], 1.5); plate(g, x, 1.72, 0.09, 0.36, 10); d.metal([0.2, 0.2, 0.22]); g.quad(x - 0.025, 2.08, 0.1, x + 0.025, 2.08, 0.1, x + 0.025, 1.36, 0.1, x - 0.025, 1.36, 0.1);
    d.box(-x, 0.17, 0.62, 0.15, 1, 1.18, Skin.Solid, e); for (let i = 0; i < 4; i++) { g.use(Mat.Leaf, k3([0.07, 0.15, 0.05], r.range(0.8, 1.6))); g.turned(-x + (i - 1.5) * 0.3, 1.16, 0.2, [[0.12, 0], [0.19, 0.16], [0, r.range(0.28, 0.6)]], 4); } lit(d, l, 3); g.quad(-w * 0.9, y - 0.08, 0.06, w * 0.9, y - 0.08, 0.06, w * 0.9, y - 0.14, 0.06, -w * 0.9, y - 0.14, 0.06);
  },
  /** A board game with a lit top. Both sides say they are winning, and one of them can prove it. */
  'unowned-table'(d) { const { g, r } = d, l = r.pick(SIGNAL); d.box(0, 0, 0.22, 0.22, 0, 0.7, Skin.Metal, [0.2, 0.2, 0.22]); d.box(0, 0, 0.78, 0.78, 0.7, 0.8, Skin.Solid, r.pick(COATS)); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) & 1) { const x = (i - 2) * 0.3, z = (j - 2) * 0.3; lit(d, l, 1.6); g.quad(x, 0.81, z + 0.3, x + 0.3, 0.81, z + 0.3, x + 0.3, 0.81, z, x, 0.81, z); } wares(d, 0, 0.88, 0, 0.5, 0.45, 7, COATS, 0.07); g.glow(0, 1.1, 0, l, 7, 5); },
});
