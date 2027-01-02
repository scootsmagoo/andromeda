import type { Rgb } from '../../../core/math';
import { K, type Kit } from '../../../render/stationkit';
import type { Solids } from '../../../universe/solids';

/** Small things that stand about in the Launch Fields, each something to bump into as well as to see. */
interface Yard { readonly S: Solids; readonly ground: (x: number, z: number) => number }
const IRON: Rgb = [0.05, 0.052, 0.06], LEAF: Rgb = [0.045, 0.11, 0.03], WARM: Rgb = [1, 0.72, 0.38], WOOD: Rgb = [0.22, 0.12, 0.055];
/** Posts and bars from here to there, over the ground or on a floor at `y`. */
export function railing(p: Yard, k: Kit, x0: number, z0: number, x1: number, z1: number, h: number, y?: number) {
  const l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.3) return; const n = Math.max(1, Math.round(l / 2.6)), at = (i: number): [number, number, number] => { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; return [x, y ?? p.ground(x, z), z]; }; k.mat(IRON, K.metal);
  for (let i = 0; i <= n; i++) { const a = at(i); k.bar(a, [a[0], a[1] + h, a[2]], 0.09); if (!i) continue; const b = at(i - 1); for (const q of h > 1.6 ? [0.12, 0.5, 0.97] : [0.5, 0.97]) k.bar([b[0], b[1] + h * q, b[2]], [a[0], a[1] + h * q, a[2]], 0.06); if (h > 1.6) for (let j = 1; j < 6; j++) { const f = j / 6, x = b[0] + (a[0] - b[0]) * f, z = b[2] + (a[2] - b[2]) * f, g = b[1] + (a[1] - b[1]) * f; k.bar([x, g + 0.2, z], [x, g + h + 0.12, z], 0.035); } p.S.box({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, r: Math.atan2(-(a[2] - b[2]), a[0] - b[0]), hx: l / n / 2, hz: 0.08, y0: Math.min(a[1], b[1]) - 0.5, y1: Math.max(a[1], b[1]) + h }); }
}
/** A stone trough with something green in it, and now and then a small tree. */
export function planter(p: Yard, k: Kit, x: number, y: number, z: number, w = 2, d = 1.1, tree = true) {
  k.mat([0.42, 0.4, 0.37], K.wall).box(x, y - 0.3, z, w, 0.95, d, 0.06); k.mat([0.05, 0.035, 0.025]).box(x, y + 0.62, z, w - 0.2, 0.05, d - 0.2); p.S.box({ x, z, r: 0, hx: w / 2, hz: d / 2, y0: y - 1, y1: y + 0.65, top: true }); const r = (n: number) => { const q = Math.sin((x * 3.1 + z * 1.7 + n) * 91.7) * 4375.5; return q - Math.floor(q); };
  for (let i = 0; i < 6; i++) { const s = 0.28 + r(i) * 0.22; k.mat([LEAF[0] * (0.7 + r(i + 9)), LEAF[1] * (0.7 + r(i + 9) * 0.8), LEAF[2]], K.leaf).ball(x + (r(i + 20) - 0.5) * (w - 0.5), y + 0.75 + r(i + 30) * 0.15, z + (r(i + 40) - 0.5) * (d - 0.4), s, 7, s * 0.85); }
  if (tree) { k.mat(WOOD, K.leaf); k.rod([x, y + 0.6, z], [x + (r(1) - 0.5) * 0.5, y + 3, z], 0.09, 6, 0.05); for (let i = 0; i < 9; i++) { const s = 0.55 + r(i + 50) * 0.5, a = i * 2.4, q = 0.3 + r(i + 60) * 0.7; k.mat([LEAF[0] * (0.8 + r(i + 70) * 0.9), LEAF[1] * (0.8 + r(i + 70) * 0.7), LEAF[2]], K.leaf).ball(x + Math.cos(a) * q, y + 3.1 + r(i + 80) * 1.3, z + Math.sin(a) * q, s, 7, s * 0.8); } }
}
/** A stall with a striped awning, a counter, and a lamp under it. Its front looks along -z turned by `r`. */
export function kiosk(p: Yard & { lampAt?(x: number, y: number, z: number, c: Rgb, n: number, r: number): void }, k: Kit, x: number, y: number, z: number, r: number, name: string, tint: Rgb, o: { goods?: readonly Rgb[]; text?: (s: string, y: number) => void } = {}) {
  k.at(x, y, z, () => {
    k.mat(WOOD, K.leaf); k.box(0, -0.3, 1, 3, 1.3, 0.62, 0.03); k.mat([tint[0] * 0.7, tint[1] * 0.7, tint[2] * 0.7], K.paint).box(0, 0, 1.33, 2.9, 0.85, 0.05, 0.01); for (const s of [-1, 1]) { k.mat(WOOD, K.leaf); k.bar([s * 1.45, -0.3, 1.25], [s * 1.45, 2.5, 1.25], 0.09); k.bar([s * 1.45, -0.3, -1], [s * 1.45, 2.9, -1], 0.09); } k.mat(WOOD, K.leaf).box(0, -0.3, -1, 3, 3.1, 0.07);
    for (let i = 0; i < 8; i++) { const a = -1.7 + i * 0.425; k.mat(i % 2 ? [0.62, 0.57, 0.47] : tint, K.leaf); k.quad([a, 2.95, -1.05], [a, 2.35, 1.95], [a + 0.425, 2.35, 1.95], [a + 0.425, 2.95, -1.05]); k.quad([a + 0.425, 2.35, 1.95], [a + 0.425, 2.12, 1.97], [a, 2.12, 1.97], [a, 2.35, 1.95]); k.quad([a, 2.35, 1.95], [a, 2.12, 1.97], [a + 0.425, 2.12, 1.97], [a + 0.425, 2.35, 1.95]); k.quad([a + 0.425, 2.95, -1.05], [a + 0.425, 2.33, 1.95], [a, 2.33, 1.95], [a, 2.95, -1.05]); }
    const G = o.goods ?? [[0.5, 0.3, 0.1], [0.5, 0.45, 0.35], [0.3, 0.06, 0.05]]; for (let i = 0; i < 9; i++) { k.mat(G[i % G.length]!, K.paint, i); k.at(-1.2 + i * 0.3, 1.0, 0.95 + (i % 2) * 0.14, () => (i % 3 === 0 ? k.lathe([[0.07, 0], [0.09, 0.16], [0.05, 0.2]], 8) : k.box(0, 0, 0, 0.18, 0.1 + (i % 4) * 0.05, 0.16, 0.02)), i); } for (let i = 0; i < 6; i++) { k.mat(G[(i + 1) % G.length]!, K.paint, i); k.box(-1.15 + i * 0.46, 1.5, -0.85, 0.3, 0.3 + (i % 3) * 0.1, 0.12, 0.02); } k.glow(WARM, 4).ball(0, 2.35, 0.5, 0.09, 8);
  }, r + Math.PI); p.S.box({ x, z, r: r + Math.PI, hx: 1.5, hz: 1.35, y0: y - 1, y1: y + 2.2 }); void name;
}
