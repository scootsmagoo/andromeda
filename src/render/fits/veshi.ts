import type { Rgb } from '../../core/math';
import { hex } from '../../core/math';
import { Mat } from '../streetkit';
import type { Draw } from '../citystreet';
import { fits } from './index';
import { CREAM, INKY, board, drape, each, fire, k3, lan, lit, pane, plain, stone } from './folkkit';

/** What stands about in a Veshi quarter. Reed, tarred timber, paper lamps: everything floats, or could be made to. */
const AMBER = hex('#ff9a4a'), PALE = hex('#ffd48a'), TIDE = hex('#58e0c8'), TAR = k3(hex('#3d2a22'), 0.8), RED = k3(hex('#7a2a22'), 0.9), REED = k3(hex('#c9b48a'), 0.7), FISH: Rgb[] = [[0.42, 0.45, 0.46], [0.5, 0.22, 0.12], [0.2, 0.34, 0.36], [0.55, 0.45, 0.25]];
const PITCH = 1.12;
const fish = (d: Draw, x: number, y: number, z: number, l: number, a = 0, c = d.r.pick(FISH)) => { const { g } = d, u = Math.cos(a) * l, w = Math.sin(a) * l; d.metal(c); g.rod(x - u * 0.5, y - w * 0.5, z, x + u * 0.12, y + w * 0.12, z, 0.02, l * 0.17, 4); g.rod(x + u * 0.12, y + w * 0.12, z, x + u * 0.5, y + w * 0.5, z, l * 0.17, 0.01, 4); const p = g.v(x - u * 0.45, y - w * 0.45, z, 0, 0, 1), q = g.v(x - u * 0.66 - w * 0.16, y - w * 0.66 + u * 0.16, z, 0, 0, 1), s = g.v(x - u * 0.66 + w * 0.16, y - w * 0.66 - u * 0.16, z, 0, 0, 1); g.tri(p, q, s); };
/** Awning like half a boat: ribs and reed, or cloth. */
function keel(d: Draw, w: number, y: number, z0: number, z1: number, rise: number, c: Rgb, two = c) {
  const { g } = d, n = 5; g.use(Mat.Cloth, c, two, 0.34); for (let i = 0; i < n; i++) { const P = (t: number) => [y + rise * Math.sin(t * 2.2) - 0.18 * t, z0 + (z1 - z0) * t] as const, [ya, za] = P(i / n), [yb, zb] = P((i + 1) / n); g.quad(-w, ya, za, w, ya, za, w + 0.1, yb, zb, -w - 0.1, yb, zb); }
  plain(d, TAR); const ye = y + rise * Math.sin(2.2) - 0.18; g.rod(-w - 0.35, ye + 0.12, z1, w + 0.35, ye + 0.12, z1, 0.035, 0.035, 4);
}
/** Trays of the catch on wet stone. */
function slab(d: Draw, w: number, dep: number, z = 0) {
  const { g, r } = d; board(d, 0, z, w * 0.96, dep, -0.1, 0.78, k3(TAR, 1.3)); stone(d, 0, z, w, dep + 0.06, 0.78, 0.86, [0.34, 0.37, 0.36]);
  const n = Math.round(w * 3); for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * 1.8 * w; if (r.chance(0.7)) for (let j = 0; j < 3; j++) { d.metal(r.pick(FISH)); const zz = z + (j - 1) * dep * 0.6; g.rod(x - 0.16, 0.9, zz + r.range(-0.03, 0.03), x + 0.17, 0.9, zz, 0.015, 0.05, 4); } else { plain(d, r.pick([[0.55, 0.12, 0.05], [0.12, 0.2, 0.05], [0.5, 0.42, 0.2]] as Rgb[])); g.turned(x, 0.86, z, [[0.15, 0], [0.17, 0.1], [0.08, 0.2], [0, 0.22]], 6); } }
}
fits({
  /** Bent reed with a paper bell on it, and a small green one that says which way the water runs. */
  'lamp.veshi': (d, f) => {
    const { g } = d, h = f.t, y = h - 1; stone(d, 0, 0, 0.17, 0.17, -0.3, 0.42, [0.2, 0.2, 0.18], 6, 0.8); plain(d, TAR); g.bend([[0, 0.3, 0], [0, y * 0.7, -0.06], [0, y, 0.12], [0, y + 0.5, 0.5], [0, y + 0.45, 1.05]], 0.07, 0.03, 5);
    for (const s of f.hx ? [1, -1] : [1]) { if (s < 0) g.bend([[0, y * 0.86, 0], [0, y + 0.1, -0.5], [0, y + 0.05, -0.95]], 0.045, 0.025, 4); lan(d, 0, s > 0 ? y - 0.15 : y - 0.5, s * 1.03, 0.3, AMBER, 1.35, 3.6, 0.22); }
    lan(d, 0, y - 1.25, 0.24, 0.12, TIDE, 1.3, 3, 0.1); drape(d, 0.02, y - 0.9, 0.62, 0.16, 1.5, hex('#d9482f'), CREAM, 8, 0.08, Math.PI / 2, 3);
  },
  /** Prows crossed over both gables, a pole along the keel, a lamp at each end. */
  'veshi.trim': (d, f) => {
    const { g, r } = d, L = f.hx, w = f.hz, y = f.t, top = y + w * PITCH; plain(d, TAR);
    g.rod(-L - 0.5, top + 0.12, 0, L + 0.5, top + 0.12, 0, 0.11, 0.11, 5);
    const n = Math.max(2, Math.round(L / 1.5)); each(n, (t) => { for (const s of [-1, 1]) g.rod(t * L * 0.86, top - 0.5, s * 0.52, t * L * 0.86, top + 0.42, -s * 0.24, 0.05, 0.04, 3); });
    for (const e of [-1, 1]) {
      const x = e * (L + 0.06), o = 0.55 + 0.2 * w; plain(d, k3(RED, 1.25));
      for (const s of [-1, 1]) g.bend([[x, y - 0.12, s * (w + 0.12)], [x, y + w * PITCH * 0.5, s * w * 0.5], [x, top + 0.02, 0], [x + e * 0.16, top + o * 0.75, -s * o * 0.62], [x + e * 0.4, top + o * 1.7, -s * o * 0.85]], 0.12, 0.05, 4);
      // Slats in the gable, so that smoke gets out and light does too.
      lit(d, AMBER, 0.55); const gx = e * (L + 0.02), a = g.v(gx, top - w * 0.34, 0, e, 0, 0), b = g.v(gx, y + w * 0.32, w * 0.42, e, 0, 0), c = g.v(gx, y + w * 0.32, -w * 0.42, e, 0, 0); g.tri(a, b, c); plain(d, TAR); for (let i = 0; i < 4; i++) { const q = y + w * 0.32 + i * w * 0.12; g.rod(gx + e * 0.03, q, -w * 0.44, gx + e * 0.03, q, w * 0.44, 0.035, 0.035, 3); }
      if (r.chance(0.8)) lan(d, e * (L + 0.35), y - 1.15, r.pick([0, w * 0.5, -w * 0.5]), 0.26, r.chance(0.8) ? AMBER : TIDE, 1.3, 2.8, 0.9);
    }
  },
  'veshi.door': (d) => {
    const { g, r } = d, c = d.r.pick(d.look.cloth); board(d, 0, 0.35, 1.15, 0.4, -0.3, 0.14, k3(TAR, 1.6)); for (const s of [-1, 1]) board(d, s * 1.02, 0.09, 0.09, 0.1, 0, 2.6, RED); board(d, 0, 0.1, 1.3, 0.13, 2.5, 2.68, RED);
    lit(d, PALE, 0.95); pane(d, 0, 1.3, 0.05, 0.92, 1.18); plain(d, TAR); for (const x of [-0.92, -0.46, 0, 0.46, 0.92]) g.rod(x, 0.1, 0.07, x, 2.5, 0.07, 0.022, 0.022, 3); for (const y of [0.75, 1.4, 2]) g.rod(-0.92, y, 0.07, 0.92, y, 0.07, 0.016, 0.016, 3); plain(d, k3(TAR, 1.4)); pane(d, 0, 0.42, 0.062, 0.92, 0.33);
    for (const s of [-0.62, 0, 0.62]) drape(d, s, 2.5, 0.16, 0.3, r.range(0.55, 0.8), c, c, 8, 0.05, 0, 2); lan(d, r.chance(0.5) ? 1.45 : -1.45, 2.15, 0.35, 0.17, AMBER, 1.3, 3, 0.25); g.glow(0, 2, 1.2, AMBER, 5, 6);
  },
  /** A shop is the whole front of a boat shed let down on two chains. */
  'veshi.counter': (d, f, S) => {
    const { g, r } = d, w = f.hx, c = r.pick(d.look.cloth), z0 = -f.hz + 0.02; lit(d, AMBER, 0.42); pane(d, 0, 1.75, z0, w * 0.96, 0.85); plain(d, TAR); for (const y of [1.4, 1.95]) { board(d, 0, z0 + 0.14, w * 0.92, 0.13, y - 0.03, y, k3(TAR, 1.5)); d.goods(0, y + 0.1, z0 + 0.15, w * 0.86, 0.04, 6); }
    for (const s of [-1, 1]) board(d, s * w, z0 + 0.06, 0.08, 0.09, -0.2, 2.8, RED); slab(d, w * 0.95, f.hz * 0.62, 0.08); keel(d, w, 2.62, z0, 1.35, 0.5, c, r.chance(0.6) ? CREAM : c);
    g.use(Mat.Painted, k3(c, 0.35), CREAM, 1.5); board(d, 0, z0 + 0.05, 1.5, 0.05, 2.98, 3.42, TAR); g.sign(0, 3.2, z0 + 0.12, 1.45, 0.18, r.pick(S.shops).cell); lan(d, -w * 0.72, 2.05, 0.75, 0.15, AMBER, 1.3, 3.2, 0.35); lan(d, w * 0.72, 2.05, 0.75, 0.15, r.chance(0.3) ? TIDE : AMBER, 1.3, 3.2, 0.35); g.glow(0, 2, 1, AMBER, 9, 8);
  },
  'veshi.shopface': (d, f, S) => { const { g, r } = d, w = f.hx, c = r.pick(d.look.cloth); lit(d, AMBER, 0.5); pane(d, 0, 1.65, 0.05, w * 0.94, 0.8); plain(d, TAR); board(d, 0, 0.1, w, 0.1, -0.2, 0.85, k3(TAR, 1.4)); d.goods(0, 1, 0.13, w * 0.85, 0.05, 9); board(d, 0, 0.12, w * 0.92, 0.09, 1.55, 1.6, TAR); d.goods(0, 1.7, 0.13, w * 0.85, 0.04, 8); for (const s of [-1, 0, 1]) board(d, s * w, 0.06, 0.07, 0.07, 0, 2.6, RED); keel(d, w, 2.58, 0.04, 1.1, 0.42, c, CREAM); g.use(Mat.Painted, k3(c, 0.35), CREAM, 1.5); g.sign(0, 3.18, 0.12, 1.45, 0.18, r.pick(S.shops).cell); lan(d, w * 0.8, 2.05, 0.6, 0.14, AMBER, 1.3, 3, 0.3); g.glow(0, 2, 1, AMBER, 8, 8); },
  'veshi.stall': (d, f, S) => {
    const { g, r } = d, w = f.hx, z = Math.min(f.hz, 0.6), c = r.pick(d.look.cloth); slab(d, w * 0.92, z * 0.62, z * 0.25); plain(d, TAR); for (const s of [-1, 1]) { g.bend([[s * w * 0.96, 0, -z * 0.8], [s * w * 0.96, 2, -z * 0.8], [s * w * 0.96, 2.55, -z * 0.2], [s * w * 0.96, 2.6, z + 0.25]], 0.045, 0.03, 4); }
    keel(d, w, 2.45, -z * 0.95, z + 0.35, 0.42, c, r.chance(0.7) ? CREAM : c); if (r.chance(0.6)) { g.rod(-w * 0.9, 2.1, 0, w * 0.9, 2.1, 0, 0.02, 0.02, 3); for (let i = 0; i < 6; i++) fish(d, ((i + 0.5) / 6 - 0.5) * 1.7 * w, 1.78, 0, 0.42, 1.57); }
    lan(d, r.range(-0.6, 0.6) * w, 2.05, z * 0.75, 0.17, AMBER, 1.3, 3.4, 0.3); if (r.chance(0.5)) { g.use(Mat.Painted, k3(c, 0.4), CREAM, 1.3); g.sign(0, 0.45, z * 0.87 + 0.05, w * 0.75, w * 0.094, r.pick(S.shops).cell); } g.glow(0, 2, 0.6, AMBER, 8, 8);
  },
  /** River fish over a long fire. */
  'veshi.grill': (d, f) => {
    const { g, r } = d, w = f.hx; stone(d, 0, 0, w * 0.9, 0.36, -0.1, 0.72, [0.2, 0.17, 0.15]); lit(d, [1, 0.26, 0.05], 5); g.quad(-w * 0.82, 0.735, -0.26, w * 0.82, 0.735, -0.26, w * 0.82, 0.735, 0.26, -w * 0.82, 0.735, 0.26); d.metal(INKY); for (let i = 0; i < 9; i++) { const x = ((i + 0.5) / 9 - 0.5) * 1.6 * w; g.rod(x, 0.86, -0.34, x, 0.86, 0.36, 0.012, 0.012, 3); } for (let i = 0; i < 5; i++) { const x = ((i + 0.5) / 5 - 0.5) * 1.5 * w; d.metal(r.pick([[0.45, 0.2, 0.06], [0.35, 0.14, 0.05], [0.5, 0.3, 0.1]] as Rgb[])); g.rod(x - 0.2, 0.92, r.range(-0.1, 0.1), x + 0.2, 0.92, r.range(-0.1, 0.1), 0.02, 0.07, 4); }
    plain(d, TAR); for (const s of [-1, 1]) g.rod(s * w * 0.94, 0, -0.3, s * w * 0.94, 2.3, -0.3, 0.04, 0.03, 4); keel(d, w, 2.25, -0.4, 0.75, 0.35, r.pick(d.look.cloth), CREAM); lan(d, w * 0.6, 1.95, 0.35, 0.14, AMBER, 1.3, 3, 0.25); g.glow(0, 1.1, 0.4, [1, 0.45, 0.15], 9, 7);
  },
  'veshi.seat': (d) => { board(d, 0, 0, 0.95, 0.26, 0.36, 0.43, k3(TAR, 2)); plain(d, TAR); for (const s of [-0.75, 0.75]) d.g.bend([[s, 0.38, -0.2], [s * 0.94, 0.02, 0], [s, 0.38, 0.2]], 0.04, 0.04, 4); d.g.use(Mat.Cloth, d.r.pick(d.look.cloth), CREAM, 0.2); d.g.quad(-0.5, 0.445, -0.22, 0.5, 0.445, -0.22, 0.5, 0.445, 0.22, -0.5, 0.445, 0.22); },
  /** Eel baskets. */
  'veshi.creels': (d, f) => { const { g, r } = d; for (let i = 0; i < 4; i++) { const q = r.range(0.2, 0.3), x = ((i + 0.5) / 4 - 0.5) * 1.8 * Math.min(f.hx, 0.9), y = i % 2 && r.chance(0.4) ? 0.45 : 0; g.use(Mat.Plain, k3(REED, r.range(0.6, 1.1))); g.turned(x, y, r.range(-0.08, 0.08), [[q * 0.8, 0], [q * 1.1, 0.18], [q * 0.8, 0.44], [q * 0.4, 0.55], [q * 0.5, 0.62]], 7); } },
  'veshi.tub': (d, f) => { const { g, r } = d; for (const s of f.hx > 1 ? [-0.75, 0.55] : [0]) { board(d, s, 0, 0.52, 0.4, -0.1, 0.5, k3(TAR, 1.5), 8, 1.08); plain(d, [0.02, 0.05, 0.05]); g.turned(s, 0.48, 0, [[0.48, 0], [0, 0.01]], 8, 1, 0.78); for (let i = 0; i < 6; i++) { const a = i * 1.05 + r.next(), x = s + Math.cos(a) * 0.25, z = Math.sin(a) * 0.2, h = r.range(0.7, 1.7); plain(d, k3([0.1, 0.16, 0.05], r.range(0.7, 1.3))); g.rod(x, 0.45, z, x + r.range(-0.15, 0.15), 0.5 + h, z, 0.02, 0.008, 3); if (r.chance(0.5)) { plain(d, r.pick([[0.7, 0.3, 0.4], [0.8, 0.75, 0.6]] as Rgb[])); g.turned(x, 0.5 + h * 0.6, z, [[0.02, 0], [0.12, 0.12], [0.04, 0.2]], 6); } else { plain(d, k3(WOODY, 1)); g.rod(x, 0.5 + h * 0.9, z, x, 0.72 + h * 0.9, z, 0.035, 0.035, 4); } } } },
  'veshi.rack': (d, f) => { const { g, r } = d, w = f.hx; plain(d, TAR); for (const s of [-1, 1]) { g.rod(s * w, 0, -0.2, s * w, 1.9, 0, 0.035, 0.03, 3); g.rod(s * w, 0, 0.2, s * w, 1.9, 0, 0.035, 0.03, 3); } if (r.chance(0.6)) for (const y of [1.85, 1.25]) { plain(d, TAR); g.rod(-w - 0.1, y, 0, w + 0.1, y, 0, 0.025, 0.025, 3); for (let i = 0; i < 7; i++) fish(d, ((i + 0.5) / 7 - 0.5) * 1.8 * w, y - 0.26, 0, 0.4, 1.57); } else { g.rod(-w - 0.1, 1.85, 0, w + 0.1, 1.85, 0, 0.025, 0.025, 3); g.use(Mat.Rail, k3(REED, 0.8), REED, 0.8); g.quad(-w, 1.85, 0.02, w, 1.85, 0.02, w * 0.9, 0.35, 0.14, -w * 0.95, 0.5, 0.1); } },
  /** Punt, double-ended, with whatever it carries. */
  'veshi.boat': (d) => {
    const { g, r } = d, L = 2.6, c = r.pick([TAR, RED, k3(hex('#2f4f4c'), 1)]), n = 8, sec = (t: number) => { const k = 1 - Math.pow(Math.abs(t), 2.6); return { x: t * L, w: 0.16 + 0.58 * k, lo: 0.04 + 0.5 * Math.pow(Math.abs(t), 3), hi: 0.5 + 0.55 * Math.pow(Math.abs(t), 3) }; };
    for (let i = 0; i < n; i++) { const a = sec((i / n) * 2 - 1), b = sec(((i + 1) / n) * 2 - 1); plain(d, c); for (const s of [-1, 1]) g.quad(a.x, a.hi, s * a.w, b.x, b.hi, s * b.w, b.x, b.lo, s * b.w * 0.6, a.x, a.lo, s * a.w * 0.6); plain(d, k3(TAR, 1.7)); g.quad(a.x, a.lo + 0.08, -a.w * 0.7, b.x, b.lo + 0.08, -b.w * 0.7, b.x, b.lo + 0.08, b.w * 0.7, a.x, a.lo + 0.08, a.w * 0.7); }
    const k = r.next(); if (k < 0.4) { g.use(Mat.Cloth, r.pick(d.look.cloth), CREAM, 0.4); const m = 5; for (let i = 0; i < m; i++) { const A = (i / m) * 3.1416, B = ((i + 1) / m) * 3.1416; g.quad(-0.9, 0.5 + Math.sin(A) * 0.95, Math.cos(A) * 0.72, 0.9, 0.5 + Math.sin(A) * 0.95, Math.cos(A) * 0.72, 0.9, 0.5 + Math.sin(B) * 0.95, Math.cos(B) * 0.72, -0.9, 0.5 + Math.sin(B) * 0.95, Math.cos(B) * 0.72); } } else if (k < 0.8) { d.goods(0, 0.45, 0, 1, 0.3, 12); d.goods(0.2, 0.6, 0, 0.6, 0.2, 7); }
    plain(d, TAR); g.rod(L * 0.93, 0.8, 0, L * 0.93, 2, 0, 0.03, 0.02, 3); lan(d, L * 0.93, 1.75, 0.2, 0.13, r.chance(0.6) ? AMBER : TIDE, 1.3, 3.4, 0.1); g.rod(-L * 0.6, 0.6, 0.4, L * 0.5, 0.72, 0.5, 0.025, 0.02, 3);
  },
  'veshi.lily.flat': (d) => { const { g, r } = d; for (let i = 0; i < 4; i++) { const a = i * 2.4, k = 0.3 + 0.16 * i, q = r.range(0.24, 0.46), x = Math.cos(a) * k, z = Math.sin(a) * k; plain(d, k3([0.06, 0.13, 0.05], r.range(0.8, 1.5))); g.turned(x, 0.12 + i * 0.004, z, [[q, 0], [q * 0.9, 0.012], [0, 0.008]], 8); if (i % 3 === 0) { if (r.chance(0.35)) { lit(d, TIDE, 1.6); } else plain(d, [0.75, 0.35, 0.45]); g.turned(x, 0.13, z, [[0.03, 0], [0.13, 0.12], [0.07, 0.2], [0, 0.1]], 7); } } },
  'veshi.reeds': (d, f) => { const { g, r } = d; for (let i = 0; i < 13; i++) { const a = r.range(0, 6.28), k = r.range(0, 0.7), x = Math.cos(a) * k, z = Math.sin(a) * k, h = r.range(0.9, 1.25) * f.t; plain(d, k3([0.13, 0.17, 0.05], r.range(0.7, 1.3))); g.rod(x, 0, z, x + r.range(-0.3, 0.3), h, z + r.range(-0.3, 0.3), 0.025, 0.006, 3); } },
  /** Lantern post at the water's edge, leaning out over it. */
  'veshi.pole': (d, f) => { const { g, r } = d, h = f.t, two = r.chance(0.35); plain(d, TAR); g.bend([[0, -0.4, 0], [0, h * 0.75, 0], [0, h, 0.25], [0, h - 0.05, 0.75]], 0.07, 0.035, 5); lan(d, 0, h - 0.62, 0.74, 0.24, r.chance(0.78) ? AMBER : TIDE, 1.35, 3.4, 0.2); if (two) lan(d, 0, h - 1.35, 0.74, 0.15, TIDE, 1.2, 3, 0.35); plain(d, REED); g.turned(0, 0.9, 0, [[0.09, 0], [0.09, 0.22]], 6); g.glow(0, h - 0.6, 0.8, AMBER, 9, 9); },
  'veshi.tide.shrine': (d) => { const { g } = d; stone(d, 0, 0, 0.32, 0.32, -0.1, 0.25, [0.26, 0.28, 0.26]); stone(d, 0, 0, 0.2, 0.2, 0.25, 0.95, [0.3, 0.32, 0.3], 6, 0.8); plain(d, [0.2, 0.24, 0.22]); g.turned(0, 0.95, 0, [[0.1, 0], [0.3, 0.16], [0.34, 0.24], [0.26, 0.22]], 8); lit(d, TIDE, 3.5); g.turned(0, 1.12, 0, [[0.24, 0], [0.12, 0.14], [0.05, 0.4], [0, 0.55]], 6); g.glow(0, 1.3, 0.3, TIDE, 7, 7); },
  /** Lamps on a line from bank to bank. */
  'veshi.line.over': (d, f) => { const { g, r } = d, w = f.hx, n = Math.max(3, Math.round(w * 1.1)), at: number[][] = []; plain(d, TAR); for (const s of [-1, 1]) g.rod(s * w, 0, 0, s * w, f.t, 0, 0.06, 0.045, 4); g.use(Mat.Metal, INKY); g.sag(-w, f.t - 0.08, 0, w, f.t - 0.08, 0, Math.min(1, w * 0.12), 0.012, n, (x, y, z) => at.push([x, y, z])); at.forEach(([x, y, z], i) => lan(d, x!, y! - 0.42, z!, i % 3 === 1 ? 0.2 : 0.27, i % 5 === 3 ? TIDE : r.chance(0.7) ? AMBER : PALE, i % 3 === 1 ? 1.8 : 1.05, 2.8, 0.1)); g.glow(0, f.t - 1, 0, AMBER, 15, 13); },
  /** The same across a street of the town's, from one pavement to the other. */
  'veshi.street.over': (d, f) => { const { g, r } = d, far = f.t * 2 + 1.2, n = 7, at: number[][] = []; plain(d, TAR); for (const z of [0, -far]) { g.rod(0, -0.2, z, 0, 6.2, z, 0.08, 0.06, 5); g.rod(-0.4, 5.9, z, 0.4, 5.9, z, 0.04, 0.04, 3); } g.use(Mat.Metal, INKY); g.sag(0, 6, 0, 0, 6, -far, 0.8, 0.014, n, (x, y, z) => at.push([x, y, z])); at.forEach(([x, y, z], i) => { if (i % 2) lan(d, x!, y! - 0.5, z!, 0.34, i === 3 ? TIDE : AMBER, 1.2, 2.8, 0.12); else { const c = r.pick(d.look.cloth); drape(d, x!, y!, z!, 0.5, 0.9, c, c, 8, 0.1, Math.PI / 2, 2); } }); g.glow(0, 5, -far / 2, AMBER, 13, 14, 0); },
  /** Half of the way in: a mast and half a keel, which its fellow over the road finishes. */
  'veshi.gate': (d, f) => {
    const { g } = d, meet = f.t > 0.5, H = 9.5, reach = 7 + 0.6 + 0.02; stone(d, 0, 0, 0.42, 0.42, -0.4, 0.9, [0.27, 0.28, 0.26], 8, 0.85); board(d, 0, 0, 0.26, 0.26, 0.8, H, RED, 8, 0.7); board(d, 0, 0, 0.36, 0.36, H * 0.55, H * 0.55 + 0.25, TAR, 8);
    const out = meet ? reach : 3.2, n = 8, P = (t: number) => [out * t - (1 - t) * 0.2, H - 1.4 + 2.1 * Math.sin(t * 1.5708) + (t < 0 ? 0 : 0)] as const;
    // Ribs and planks of the keel, open to the sky underneath.
    for (let i = 0; i < n; i++) { const [xa, ya] = P(i / n), [xb, yb] = P((i + 1) / n), wa = 0.35 + 1.15 * Math.sin((i / n) * 1.5708), wb = 0.35 + 1.15 * Math.sin(((i + 1) / n) * 1.5708); for (const s of [-1, 1]) { plain(d, i % 2 ? k3(REED, 0.9) : k3(REED, 0.72)); g.quad(xa, ya + 0.75, 0, xb, yb + 0.75, 0, xb, yb, s * wb, xa, ya, s * wa); plain(d, RED); g.rod(xa, ya, s * wa, xb, yb, s * wb, 0.07, 0.07, 4); } plain(d, TAR); g.rod(xa, ya + 0.78, 0, xb, yb + 0.78, 0, 0.1, 0.1, 4); if (i > 1 && i % 2 === 0) lan(d, xa, ya - 0.75, 0, 0.36, i % 4 ? TIDE : AMBER, 1.25, 3, 0.7); }
    plain(d, RED); g.bend([[-0.1, H - 1.5, 0], [-0.9, H - 0.7, 0], [-1.5, H + 0.9, 0], [-1.6, H + 2.2, 0]], 0.15, 0.05, 5); g.rod(0, H * 0.6, 0, out * 0.35, H - 0.75, 0, 0.09, 0.07, 4);
    for (const z of [-0.5, 0.5]) drape(d, 0.05, H * 0.56, z, 0.34, 3.1, hex(z > 0 ? '#d9482f' : '#1f5f6a'), CREAM, 8, 0.12, Math.PI / 2); lan(d, 0.75, H * 0.45, 0, 0.32, AMBER, 1.35, 3.4, 0.5); g.rod(0, H * 0.55, 0, 0.8, H * 0.55, 0, 0.05, 0.04, 4); g.glow(1, 4, 0, AMBER, 15, 14); if (meet) g.glow(reach * 0.8, 6, 0, AMBER, 10, 13, 0);
  },
});
const WOODY: Rgb = [0.12, 0.06, 0.03]; void fire;
