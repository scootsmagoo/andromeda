import { TAU, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { PEOPLES, type PeopleId } from '../../universe/peoples';
import type { Lamp } from '../colonykit';
import { cloth } from '../openkit';
import { K, Kit, type Ring } from '../stationkit';

/** What the peoples' wards are dressed with: lanterns and cloth over the street, their writing, their stalls and what is on them, in patch metres. */
export type P3 = Ring[0];
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const WOOD: Rgb = [0.17, 0.095, 0.05], IRON: Rgb = [0.08, 0.075, 0.07], CREAM: Rgb = [0.72, 0.66, 0.54], BRASS: Rgb = [0.55, 0.34, 0.1], STONE: Rgb = [0.2, 0.19, 0.17], LEAF: Rgb = [0.06, 0.13, 0.035], EMBER: Rgb = [1, 0.3, 0.06];
/** What a people's posts and boards are made of. */
export const POST: Record<PeopleId, Rgb> = { veshi: [0.24, 0.05, 0.03], korrum: [0.1, 0.09, 0.085], ithiri: [0.45, 0.32, 0.18], tessar: [0.06, 0.24, 0.36], nuumi: [0.1, 0.08, 0.17], thessil: [0.14, 0.09, 0.05], kyth: [0.42, 0.22, 0.05], unowned: [0.5, 0.52, 0.54] };
export const lightOf = (w: PeopleId, i = 0) => PEOPLES[w].light[Math.abs(Math.round(i)) % PEOPLES[w].light.length]!;
export const clothOf = (w: PeopleId, i = 0) => PEOPLES[w].cloth[Math.abs(Math.round(i)) % PEOPLES[w].cloth.length]!;

/** A lantern hanging from `y`, in the way of whoever made it. `r` is about half its width. */
export function lantern(k: Kit, w: PeopleId, x: number, y: number, z: number, r: number, i = 0, power = 3.4) {
  const c = lightOf(w, i), n = 7; k.mat(IRON).rod([x, y, z], [x, y - r * 0.6, z], 0.014, 3);
  k.at(x, y - r * 0.6, z, () => {
    if (w === 'veshi') { k.glow(c, power).lathe([[r * 0.45, -r * 1.9], [r, -r * 1.35], [r, -r * 0.6], [r * 0.45, -r * 0.1]], n); k.mat(POST.veshi).lathe([[r * 0.5, -r * 0.14], [r * 0.5, 0], [0, 0.02]], n); k.lathe([[0, -r * 2.05], [r * 0.5, -r * 1.95], [r * 0.48, -r * 1.85]], n); k.mat(c, K.leaf).box(0, -r * 3, 0, 0.05, r, 0.05); }
    else if (w === 'korrum') { k.mat(IRON).box(0, -r * 1.9, 0, r * 1.3, r * 0.2, r * 1.3, 0.02); k.box(0, -r * 0.3, 0, r * 1.5, r * 0.25, r * 1.5, 0.03); k.glow(c, power * 1.3).box(0, -r * 1.72, 0, r * 0.95, r * 1.42, r * 0.95); k.mat(IRON); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * r * 0.55, -r * 1.8, t * r * 0.55, r * 0.14, r * 1.6, r * 0.14); }
    else if (w === 'ithiri') { k.glow(c, power).lathe([[0.01, -r * 2.5], [r * 0.9, -r * 1.1], [0.01, 0]], 4, { flat: true }); k.mat(clothOf(w, i), K.leaf); for (const s of [-1, 1]) k.tri([s * r * 0.1, -r * 2.4, 0], [s * r * 0.5, -r * 3.6, 0], [s * r * 0.25, -r * 2.2, 0]); }
    else if (w === 'tessar') { k.mat(BRASS).lathe([[0, 0], [r * 0.5, -r * 0.3]], 8); k.glow(c, power * 0.9).lathe([[r * 0.3, -r * 2], [r * 0.95, -r * 1.3], [r * 0.5, -r * 0.3]], 8, { flat: true }); k.glow(lightOf(w, i + 1), power).lathe([[0, -r * 2.5], [r * 0.3, -r * 2]], 8, { flat: true }); k.mat(BRASS); for (let j = 0; j < 8; j += 2) { const a = j * TAU / 8; k.rod([Math.cos(a) * r, -r * 1.3, Math.sin(a) * r], [Math.cos(a) * r * 0.52, -r * 0.3, Math.sin(a) * r * 0.52], 0.016, 3); } }
    else if (w === 'nuumi') { k.mat([0.2, 0.15, 0.34], K.leaf).lathe([[r * 1.25, -r * 1.1], [r * 1.05, -r * 0.5], [0, -r * 0.05]], n); k.glow(c, power * 0.8).lathe([[r * 0.25, -r * 1.35], [r * 1.2, -r * 1.12]], n); k.glow(c, power).ball(0, -r * 1.5, 0, r * 0.28, 6); }
    else if (w === 'thessil') { k.glow(c, power * 0.9).ball(0, -r * 1, 0, r * 0.7, 7, r); k.mat(LEAF, K.leaf); for (let j = 0; j < 3; j++) { const a = j * 2.1 + i; k.tri([0, 0, 0], [Math.cos(a) * r * 1.3, -r * 0.5, Math.sin(a) * r * 1.3], [Math.cos(a + 0.7) * r * 0.9, -r * 0.1, Math.sin(a + 0.7) * r * 0.9]); } }
    else if (w === 'kyth') { k.glow(c, power).lathe([[r * 0.5, -r * 1.8], [r * 0.95, -r * 1.3], [r * 0.95, -r * 0.5], [r * 0.5, 0]], 6, { flat: true }); k.mat(POST.kyth).lathe([[r * 0.55, -r * 0.05], [0, r * 0.15]], 6, { flat: true }); }
    else { k.mat([0.6, 0.62, 0.64]).box(0, -r * 0.3, 0, r * 1.5, r * 0.3, r * 1.5, 0.02); k.glow(c, power).box(0, -r * 1.5, 0, r * 1.1, r * 1.2, r * 1.1, r * 0.12); k.mat([0.6, 0.62, 0.64]).box(0, -r * 1.65, 0, r * 1.3, r * 0.15, r * 1.3, 0.02); }
  });
}
/** A line between two points that sags by `drop`, and something at every one of `n` places along it. */
export function swag(k: Kit, a: P3, b: P3, drop: number, n: number, put?: (p: P3, i: number) => void, col: Rgb = IRON, r = 0.022) {
  const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], m = Math.max(4, Math.min(12, n)); k.mat(col);
  for (let i = 0; i < m; i++) k.rod(at(i / m), at((i + 1) / m), r, 3); if (put) for (let i = 1; i <= n; i++) put(at(i / (n + 1)), i);
}
/** A long cloth hanging from a bar, turned `a`, with a bit of wind in it. */
export function drape(k: Kit, x: number, y: number, z: number, w: number, len: number, c: Rgb, a = 0, two?: Rgb, sway = 0.12) {
  const ca = Math.cos(a), sa = Math.sin(a), f = x * 1.7 + z * 2.3; k.mat(c, K.leaf);
  cloth(k, 2, 5, (u, v) => { const s = (u - 0.5) * w, q = Math.sin(v * 4 + f + u) * sway * v; return [x + s * ca + q * sa, y - v * len, z - s * sa + q * ca]; });
  if (two) { k.mat(two, K.leaf); for (const v of [0.12, 0.84]) { const q = Math.sin(v * 4 + f + 0.5) * sway * v; for (const e of [-0.02, 0.02]) cloth(k, 1, 1, (u, t) => { const s = (u - 0.5) * w * 1.01; return [x + s * ca + (q + e) * sa, y - v * len - t * 0.09 * len, z - s * sa + (q + e) * ca]; }); } }
}
/** Shade: cloth between four corners, sagging. */
export function sail(k: Kit, a: P3, b: P3, c: P3, d: P3, drop: number, col: Rgb, stripe?: Rgb) {
  const L = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], at = (u: number, v: number): P3 => { const p = L(L(a, b, u), L(d, c, u), v); return [p[0], p[1] - drop * 16 * u * (1 - u) * v * (1 - v) * 0.5 - drop * 0.5 * 4 * u * (1 - u), p[2]]; }, n = stripe ? 5 : 1;
  for (let i = 0; i < n; i++) { k.mat(i % 2 && stripe ? stripe : col, K.leaf); cloth(k, 4 / n < 1 ? 1 : 4, 4, (u, v) => at((i + u) / n, v)); }
}
/** Their writing, such as it is: `n` signs of their own, lit, facing +z, middle at x, y. Nobody has to be able to read it. */
export function glyphs(k: Kit, w: PeopleId, seed: number, x: number, y: number, z: number, h: number, n: number, c: Rgb = lightOf(w), power = 3, down = false) {
  const r = new Rng(hash32(seed, w.length * 7 + w.charCodeAt(0))), g = h * 1.12, t = h * 0.11;
  for (let i = 0; i < n; i++) k.at(down ? x : x + (i - (n - 1) / 2) * g, down ? y - (i - (n - 1) / 2) * g : y, z, () => {
    k.glow(c, power); const bar = (x0: number, y0: number, x1: number, y1: number, q = t) => k.bar([x0 * h, y0 * h, 0], [x1 * h, y1 * h, 0], q, 0.03), ring = (cx: number, cy: number, q: number, m: number, a0 = 0, a1 = TAU) => { for (let j = 0; j < m; j++) { const a = a0 + ((a1 - a0) * j) / m, b = a0 + ((a1 - a0) * (j + 1)) / m; bar(cx + Math.cos(a) * q, cy + Math.sin(a) * q, cx + Math.cos(b) * q, cy + Math.sin(b) * q); } };
    if (w === 'veshi') { const a = r.range(0.1, 0.35); for (const q of [-0.25, 0.05, 0.35].slice(r.int(0, 1))) { bar(-0.4, q - a * 0.3, 0, q + a * 0.3); bar(0, q + a * 0.3, 0.4, q - a * 0.3); } if (r.chance(0.5)) bar(r.range(-0.2, 0.2), -0.45, r.range(-0.1, 0.1), 0.45); }
    else if (w === 'korrum') { const m = r.int(1, 3); k.box(0, -0.45 * h, 0, 0.85 * h, t * 1.4, 0.04); for (let j = 0; j < m; j++) k.box((j - (m - 1) / 2) * 0.32 * h, -0.34 * h, 0, t * 1.5, r.range(0.35, 0.8) * h, 0.04); if (r.chance(0.5)) k.box(0, 0.3 * h, 0, 0.6 * h, t * 1.4, 0.04); }
    else if (w === 'ithiri') { const e = r.range(-0.3, 0.3); bar(-0.35, 0.45, e, -0.45, t * 0.7); bar(0.35, 0.45, e, -0.45, t * 0.7); if (r.chance(0.6)) bar(-0.25, r.range(0, 0.3), 0.3, r.range(0, 0.3), t * 0.7); ring(e, -0.48, 0.07, 4); }
    else if (w === 'tessar') { const m = r.pick([4, 4, 6, 8]), q = r.range(0.32, 0.45); ring(0, 0, q, m, TAU / m / 2, TAU + TAU / m / 2); if (r.chance(0.6)) ring(0, 0, q * 0.45, 4); else bar(-q, 0, q, 0); }
    else if (w === 'nuumi') { ring(0, 0, 0.42, 7, r.range(0, 6), r.range(7, 10)); k.ball(r.range(-0.15, 0.15) * h, r.range(-0.15, 0.15) * h, 0, t * 0.9, 6); }
    else if (w === 'thessil') { bar(0, -0.48, r.range(-0.1, 0.1), 0.48); for (let j = 0; j < 3; j++) { const s = j % 2 ? 1 : -1, q = -0.25 + j * 0.27; bar(0, q, s * r.range(0.2, 0.42), q + r.range(0.12, 0.28)); } }
    else if (w === 'kyth') { const P = [[-0.24, 0.24], [0.24, 0.24], [0, -0.14], [-0.47, -0.14], [0.47, -0.14]]; for (const p of P) if (r.chance(0.66)) ring(p[0]!, p[1]!, 0.24, 6, TAU / 12, TAU + TAU / 12); ring(0, -0.14, 0.24, 6, TAU / 12, TAU + TAU / 12); }
    else for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (r.chance(0.5) || (!a && !b)) k.box((a - 1.5) * 0.24 * h, (b - 2) * 0.24 * h, 0, 0.2 * h, 0.2 * h, 0.03);
  });
}
/** Two posts of theirs at the kerb and what is hung between, across the way from `a` to `b`. */
export function over(k: Kit, w: PeopleId, a: P3, b: P3, h: number, seed: number, lamps?: Lamp[]) {
  const r = new Rng(seed), long = Math.hypot(b[0] - a[0], b[2] - a[2]), turn = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), c = POST[w];
  for (const p of [a, b]) k.at(p[0], p[1], p[2], () => { if (w === 'korrum') { k.mat(c, K.wall).box(0, 0, 0, 0.7, 1.4, 0.7, 0.08); k.mat(IRON).box(0, 1.4, 0, 0.26, h - 1.4, 0.26, 0.03); } else if (w === 'thessil') { k.mat(c, K.leaf); let q: P3 = [0, 0, 0]; for (let i = 1; i < 5; i++) { const n: P3 = [Math.sin(i * 1.9 + seed) * 0.18, (h * i) / 4, Math.cos(i * 1.3 + seed) * 0.18]; k.rod(q, n, 0.2 - i * 0.025, 6, 0.175 - i * 0.025); q = n; } } else if (w === 'kyth') { k.mat(c, K.leaf).lathe([[0.42, 0], [0.36, 0.5], [0.15, 0.9], [0.13, h]], 6, { flat: true }); } else { k.mat(c, w === 'unowned' ? K.metal : K.leaf).lathe([[0.3, 0], [0.26, 0.35], [0.12, 0.5], [0.1, h], [0.2, h + 0.1], [0, h + 0.35]], 8); } });
  const A: P3 = [a[0], a[1] + h - 0.1, a[2]], B: P3 = [b[0], b[1] + h - 0.1, b[2]], n = Math.max(3, Math.round(long / 1.7)), kind = r.next();
  const M: P3 = [(A[0] + B[0]) / 2, A[1] - long * 0.05 - 1, (A[2] + B[2]) / 2]; lamps?.push({ x: M[0], y: M[1], z: M[2], c: lightOf(w), p: 7, r: 15, far: true });
  if (kind < 0.55) swag(k, A, B, long * 0.055, n, (p, i) => lantern(k, w, p[0], p[1], p[2], i % 3 === 1 ? 0.34 : 0.23, i));
  else if (kind < 0.85) { swag(k, A, B, long * 0.045, n, (p, i) => { if (i % 2) drape(k, p[0], p[1], p[2], 1.15, r.range(1.3, 2.4), clothOf(w, i >> 1), turn, clothOf(w, (i >> 1) + 1)); else lantern(k, w, p[0], p[1], p[2], 0.22, i); }); }
  else { swag(k, A, B, long * 0.03, n * 2, (p, i) => { k.mat(clothOf(w, i), K.leaf); const s = 0.32, cx = Math.cos(turn) * s, sz = -Math.sin(turn) * s; k.tri([p[0] - cx, p[1], p[2] - sz], [p[0] + cx, p[1], p[2] + sz], [p[0], p[1] - 0.7, p[2]]); }); swag(k, [A[0], A[1] - 1, A[2]], [B[0], B[1] - 1, B[2]], long * 0.05, n >> 1, (p, i) => lantern(k, w, p[0], p[1], p[2], 0.26, i)); }
}
/** The way into a court: something of theirs to walk under, `w` wide and `h` high, facing +z. */
export function gate(k: Kit, who: PeopleId, w: number, h: number, seed: number, lamps: Lamp[], put: (x: number, y: number, z: number) => P3) {
  const c = POST[who], H = w / 2;
  if (who === 'kyth') { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6, b = ((i + 1) * TAU) / 6, R = H * 1.16; if (Math.sin(a) < -0.5 && Math.sin(b) < -0.5) continue; k.mat(c, K.leaf).bar([Math.cos(a) * R, h * 0.45 + Math.sin(a) * h * 0.62, 0], [Math.cos(b) * R, h * 0.45 + Math.sin(b) * h * 0.62, 0], 0.9, 1.2); } }
  else if (who === 'nuumi') { for (const s of [-1, 1]) { k.at(s * H, 0, 0, () => { k.mat([0.22, 0.18, 0.3], K.leaf).lathe([[0.7, 0], [0.42, h * 0.5], [0.5, h * 0.8]], 10); k.mat([0.18, 0.13, 0.34], K.leaf).lathe([[3.2, h * 0.76], [2.9, h * 0.9], [1.4, h * 1.06], [0, h * 1.12]], 14); k.glow(lightOf(who, s + 1), 1.4).lathe([[0.5, h * 0.79], [3.1, h * 0.765]], 14); }); } }
  else if (who === 'thessil') { for (const s of [-1, 1]) { k.mat(c, K.leaf); let q: P3 = [s * H, 0, 0]; for (let i = 1; i <= 7; i++) { const t = i / 7, n: P3 = [s * H * Math.cos(t * 1.5), h * (1 - (1 - t) ** 1.8), Math.sin(t * 5 + s) * 0.4]; k.rod(q, n, 0.62 - t * 0.42, 7, 0.56 - t * 0.42); if (i > 2) { k.mat(LEAF, K.leaf).ball(n[0], n[1] + 0.5, n[2], 1.1 + (i % 2) * 0.5, 7, 0.7); k.mat(c, K.leaf); } q = n; } } }
  else {
    for (const s of [-1, 1]) { if (who === 'korrum') { k.mat([0.16, 0.14, 0.13], K.wall).box(s * H, 0, 0, 2.2, h * 0.8, 2.2, 0.2); k.glow(EMBER, 3).box(s * H, h * 0.3, 1.12, 0.4, h * 0.3, 0.04); } else if (who === 'tessar') { k.mat([0.6, 0.5, 0.34], K.wall).box(s * H, 0, 0, 1.6, h * 0.84, 1.6, 0.05); k.mat(c, K.tile).box(s * H, h * 0.55, 0, 1.66, h * 0.2, 1.66); } else if (who === 'unowned') { k.mat([0.55, 0.57, 0.6]).truss([s * H, 0, 0], [s * H, h, 0], 1, 0.12); } else { k.at(s * H, 0, 0, () => k.mat(c, K.leaf).lathe([[0.55, 0], [0.5, 0.6], [0.3, 0.9], [0.27, h]], 10)); } if (who === 'korrum') {} }
    if (who === 'veshi') { k.mat(c, K.leaf).box(0, h * 0.78, 0, w + 1.6, 0.34, 0.5, 0.05); for (let i = -4; i < 4; i++) { const f = (q: number) => h + 0.15 * (q * q) * 0.35; k.bar([(i / 4) * (H + 1.5), f(i), 0], [((i + 1) / 4) * (H + 1.5), f(i + 1), 0], 0.8, 0.45); } k.mat([0.34, 0.27, 0.14], K.leaf); }
    else if (who === 'korrum') { k.mat([0.18, 0.16, 0.14], K.wall).box(0, h * 0.8, 0, w + 3, h * 0.24, 2.4, 0.25); }
    else if (who === 'ithiri') { for (let i = 0; i < 3; i++) swag(k, [-H, h - i * 0.5, 0], [H, h - i * 0.5, 0], 1.2, 9, (p, j) => { if ((i + j) % 3 === 0) drape(k, p[0], p[1], p[2], 0.6, 2.2, clothOf(who, j), 0, undefined, 0.3); }); }
    else if (who === 'tessar') { k.mat([0.6, 0.5, 0.34], K.wall); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI, b = ((i + 1) / 8) * Math.PI; k.bar([Math.cos(a) * H, h * 0.84 + Math.sin(a) * h * 0.24, 0], [Math.cos(b) * H, h * 0.84 + Math.sin(b) * h * 0.24, 0], 1, 1.4); } }
    else k.mat([0.9, 0.42, 0.08], K.paint).truss([-H, h, 0], [H, h, 0], 1, 0.12);
  }
  if (who === 'korrum' || who === 'veshi' || who === 'unowned') { const y = who === 'korrum' ? h * 0.92 : who === 'veshi' ? h * 0.9 : h; for (const s of [1, -1]) k.at(0, y, 0, () => glyphs(k, who, seed, 0, 0, who === 'korrum' ? 1.24 : 0.5, who === 'korrum' ? 1 : 0.8, 5), s > 0 ? 0 : Math.PI); }
  for (const s of [-0.6, 0, 0.6]) lantern(k, who, s * H, h * (who === 'nuumi' ? 0.95 : 0.8), 0.1, s ? 0.34 : 0.52, s ? 1 : 0); const q = put(0, h * 0.62, 0); lamps.push({ x: q[0], y: q[1], z: q[2], c: lightOf(who), p: 9, r: 17, far: true });
}
/** A picture on a wall `w` by `h`, facing +z: their own country, from memory. */
export function mural(k: Kit, who: PeopleId, seed: number, w: number, h: number) {
  const r = new Rng(hash32(seed, 0x3a1)), P = PEOPLES[who], C = (i: number) => dim(P.cloth[i % P.cloth.length]!, 0.8), ground = dim(P.walls[seed % P.walls.length]!, 0.8); let z = 0; const lay = () => (z += 0.012); k.mat(ground, K.wall).box(0, 0, -0.1, w, h, 0.18, 0.02);
  const disc = (x: number, y: number, q: number, n = 18) => { const d = lay(); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; k.tri([x, y, d], [x + Math.cos(a) * q, y + Math.sin(a) * q, d], [x + Math.cos(b) * q, y + Math.sin(b) * q, d]); } };
  const band = (f: (u: number) => number, t: number) => { const d = lay(), n = 20; for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n, cl = (q: number) => Math.max(0.02, Math.min(h - 0.02, q)); k.quad([(u - 0.5) * w, cl(f(u)), d], [(v - 0.5) * w, cl(f(v)), d], [(v - 0.5) * w, cl(f(v) + t), d], [(u - 0.5) * w, cl(f(u) + t), d]); } };
  k.mat(C(1), K.leaf); disc(w * r.range(-0.25, 0.25), h * 0.64, h * 0.24);
  if (who === 'veshi') for (let i = 0; i < 6; i++) { k.mat(C(i), K.leaf); const f = r.range(1.5, 3), q = r.range(0, 6); band((u) => h * (0.06 + i * 0.1) + Math.sin(u * TAU * f + q) * h * 0.05, h * 0.075); }
  else if (who === 'korrum') for (let i = 0; i < 9; i++) { k.mat(i % 3 ? dim(P.walls[i % 4]!, 0.5 + 0.1 * i) : C(0), K.leaf); const x = (i / 9 - 0.44) * w, d = lay(), t = r.range(0.25, 0.75) * h; k.quad([x - w * 0.09, 0.02, d], [x + w * 0.09, 0.02, d], [x + w * 0.04, t, d], [x - w * 0.04, t, d]); }
  else if (who === 'ithiri') { k.mat(C(4), K.leaf); band((u) => h * (0.1 + 0.25 * Math.abs(Math.sin(u * 7))), h * 0.04); for (let i = 0; i < 11; i++) { k.mat(C(i), K.leaf); const x = r.range(-0.45, 0.45) * w, y = r.range(0.35, 0.92) * h, q = r.range(0.04, 0.1) * h, d = lay(); k.tri([x, y - q * 1.6, d], [x + q, y, d], [x - q, y, d]); k.tri([x - q, y, d], [x + q, y, d], [x, y + q * 0.8, d]); } }
  else if (who === 'tessar') for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { const x = ((i + 0.5) / 7 - 0.5) * w, y = ((j + 0.5) / 3) * h, q = Math.min(w / 16, h / 7); k.mat(C(i + j), K.tile); disc(x, y, q, 8); k.mat(C(i + j + 1), K.tile); disc(x, y, q * 0.55, 4); }
  else if (who === 'nuumi') for (let i = 0; i < 9; i++) { const x = r.range(-0.44, 0.44) * w, y = r.range(0.2, 0.7) * h, q = r.range(0.07, 0.17) * h, d = lay(); k.mat(C(i), K.leaf).quad([x - q * 0.18, 0.02, d], [x + q * 0.18, 0.02, d], [x + q * 0.18, y, d], [x - q * 0.18, y, d]); for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI, b = ((j + 1) / 8) * Math.PI; k.tri([x, y, d + 0.004], [x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q, d + 0.004], [x + Math.cos(b) * q * 1.3, y + Math.sin(b) * q, d + 0.004]); } }
  else if (who === 'kyth') for (let i = 0; i < 22; i++) { k.mat(C(i), K.leaf); disc(r.range(-0.45, 0.45) * w, r.range(0.1, 0.9) * h, h * 0.09, 6); }
  else if (who === 'thessil') for (let i = 0; i < 7; i++) { const x = ((i + 0.5) / 7 - 0.5) * w, d = lay(), t = r.range(0.4, 0.75) * h; k.mat(dim(POST.thessil, 1.6), K.leaf).quad([x - 0.1, 0.02, d], [x + 0.1, 0.02, d], [x + 0.05, t, d], [x - 0.05, t, d]); k.mat(C(i), K.leaf); disc(x, t, h * 0.13, 7); }
  else for (let i = 0; i < 12; i++) { k.mat(C(i), K.paint); const d = lay(), x = r.range(-0.42, 0.42) * w, y = r.range(0.05, 0.8) * h, a = r.range(0.05, 0.16) * w, b = r.range(0.06, 0.16) * h; k.quad([x - a / 2, y, d], [x + a / 2, y, d], [x + a / 2, y + b, d], [x - a / 2, y + b, d]); }
}
/** Bowls, loaves, fruit, folded cloth: what is on a counter, `w` long. */
export function goods(k: Kit, who: PeopleId, r: Rng, w: number, y: number, deep: number) {
  const C = PEOPLES[who], n = Math.round(w / 0.42); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = ((i + 0.5) / n - 0.5) * w, z = s * deep * 0.28, q = r.int(0, 4), c = r.pick(C.cloth);
    if (q === 0) { k.mat(c, K.leaf).at(x, y, z, () => k.lathe([[0.06, 0], [0.16, 0.09]], 8)); k.mat(r.pick([[0.5, 0.2, 0.05], [0.2, 0.32, 0.08], [0.6, 0.45, 0.16]] as Rgb[]), K.leaf).ball(x, y + 0.06, z, 0.13, 7, 0.06); }
    else if (q === 1) { k.mat(r.pick([[0.45, 0.24, 0.1], [0.3, 0.15, 0.07]] as Rgb[]), K.leaf); for (let j = 0; j < 3; j++) k.ball(x + (j - 1) * 0.1, y + 0.06, z + (j % 2) * 0.08, 0.085, 6, 0.06); }
    else if (q === 2) { for (let j = 0; j < 3; j++) k.mat(r.pick(C.cloth), K.leaf).box(x, y + j * 0.07, z, 0.3, 0.065, 0.24, 0.02); }
    else if (q === 3) { k.mat(dim(c, 0.9), K.glass).at(x, y, z, () => k.lathe([[0.07, 0], [0.09, 0.12], [0.03, 0.22], [0.035, 0.28]], 7)); }
    else { k.mat(dim(WOOD, 1.5), K.leaf).box(x, y, z, 0.34, 0.12, 0.28, 0.01); k.mat(c, K.leaf); for (let j = 0; j < 5; j++) k.ball(x - 0.1 + (j % 3) * 0.1, y + 0.13, z - 0.05 + (j > 2 ? 0.1 : 0), 0.055, 5); } }
}
/** A kitchen open to the street, `w` wide, facing +z; the cook stands at z -0.9 and whatever is over the fire is at z -2. Returns nothing: its lamp, and its fire, go in the lists. */
export function kitchen(k: Kit, who: PeopleId, w: number, seed: number, put: (x: number, y: number, z: number) => P3, lamps: Lamp[], fires: { x: number; y: number; z: number; size: number; smoke: number; steam?: boolean }[]) {
  const r = new Rng(seed), H = w / 2, c = POST[who], h = 3; k.mat(c, K.leaf); for (const s of [-1, 1]) for (const z of [0.2, -3]) k.rod([s * H, 0, z], [s * H, h + (z < 0 ? 0.5 : 0), z], who === 'korrum' ? 0.2 : 0.09, who === 'korrum' ? 4 : 6);
  k.mat(who === 'korrum' ? [0.14, 0.13, 0.12] : dim(WOOD, 1.2), who === 'korrum' ? K.wall : K.leaf).box(0, 0, 0, w, 0.9, 0.7, 0.03); k.mat(dim(c, 1.3), K.leaf).box(0, 0.9, 0, w + 0.2, 0.08, 0.95, 0.02); goods(k, who, r, w * 0.9, 0.98, 0.8); k.mat(clothOf(who, 1), K.leaf).box(0, 0.25, 0.37, w * 0.96, 0.5, 0.03);
  if (who === 'korrum') { k.mat([0.17, 0.15, 0.14], K.wall).box(0, h, -1.3, w + 1, 0.55, 4.2, 0.1); } else if (who === 'nuumi') { k.mat([0.2, 0.14, 0.36], K.leaf).at(0, h - 0.1, -1.3, () => k.lathe([[H * 1.35, 0], [H * 1.15, 0.7], [H * 0.5, 1.3], [0, 1.4]], 14)); } else if (who === 'kyth') { k.mat(c, K.leaf).at(0, h, -1.3, () => k.lathe([[H * 1.3, 0], [H * 1.2, 0.3], [0, 0.9]], 6, { flat: true })); } else for (const s of [0, 1]) sail(k, [-H - 0.3, h + 0.2 + s * 0.02, 1.5], [H + 0.3, h + 0.2 + s * 0.02, 1.5], [H + 0.3, h + 0.9, -3.3], [-H - 0.3, h + 0.9, -3.3], 0.25, clothOf(who, s), clothOf(who, 3));
  // Over the fire, each in their own way.
  const f = (x: number, y: number, z: number, size: number, smoke: number, steam = false) => { const p = put(x, y, z); fires.push({ x: p[0], y: p[1], z: p[2], size, smoke, steam }); };
  if (who === 'korrum' || who === 'unowned') { k.mat(IRON).box(0, 0, -2.2, w * 0.7, 0.8, 0.9, 0.04); k.glow(EMBER, 6).box(0, 0.8, -2.2, w * 0.62, 0.05, 0.7); k.mat(IRON); for (let i = 0; i < 9; i++) k.box((i / 8 - 0.5) * w * 0.62, 0.88, -2.2, 0.04, 0.03, 0.85); f(0, 0.9, -2.2, who === 'korrum' ? 0.55 : 0.2, 0.4); }
  else { for (const s of [-0.28, 0.28]) { k.mat([0.24, 0.13, 0.08], K.wall).at(s * w, 0, -2.1, () => k.lathe([[0.55, 0], [0.5, 0.7], [0.4, 0.75]], 10)); k.mat(s < 0 ? BRASS : IRON).at(s * w, 0.72, -2.1, () => k.lathe([[0.16, 0], [0.44, 0.22], [0.5, 0.32], [0.46, 0.32], [0.3, 0.16], [0, 0.14]], 12)); k.glow(EMBER, 5).box(s * w, 0.28, -1.58, 0.3, 0.24, 0.03); } f(-0.28 * w, 1.1, -2.1, 0, 0.55, true); f(0.28 * w, 1.05, -2.1, 0.22, 0.15); }
  for (let i = 0; i < 4; i++) { const x = (i / 3 - 0.5) * w * 0.8; if (who === 'veshi' || who === 'ithiri') { k.mat([0.3, 0.16, 0.07], K.leaf).rod([x, h - 0.1, -1.2], [x, h - 0.3, -1.2], 0.01, 3); k.ball(x, h - 0.55, -1.2, 0.09, 6, 0.28); } else { k.mat(who === 'kyth' ? [0.7, 0.4, 0.06] : [0.4, 0.12, 0.06], K.leaf).ball(x, h - 0.5, -1.2, 0.14, 7); } }
  k.at(0, h + 0.55, 1.5, () => glyphs(k, who, seed, 0, 0, 0, 0.5, 4, undefined, 3.6)); for (const s of [-1, 1]) lantern(k, who, s * (H - 0.2), h + 0.05, 1, 0.26, s > 0 ? 0 : 1); const q = put(0, 2.5, 0.2); lamps.push({ x: q[0], y: q[1], z: q[2], c: mix(lightOf(who), [1, 0.75, 0.45], 0.35), p: 6.5, r: 9, far: true });
}
/** A counter with a cloth over it, `w` wide, facing +z: where somebody sells things that are not hot. */
export function stand(k: Kit, who: PeopleId, w: number, seed: number) {
  const r = new Rng(seed), c = POST[who], H = w / 2; k.mat(dim(WOOD, 1.3), K.leaf).box(0, 0, 0, w, 0.86, 0.66, 0.03); k.mat(clothOf(who, r.int(0, 3)), K.leaf).box(0, 0.3, 0.34, w * 1.01, 0.58, 0.03); k.box(0, 0.86, 0, w * 1.02, 0.03, 0.74); goods(k, who, r, w * 0.92, 0.9, 0.66); k.mat(c, K.leaf); for (const s of [-1, 1]) for (const z of [0.5, -1.7]) k.rod([s * H, 0, z], [s * H, z > 0 ? 2.7 : 3.1, z], 0.07, 5); sail(k, [-H - 0.3, 2.7, 1.2], [H + 0.3, 2.7, 1.2], [H + 0.3, 3.2, -2], [-H - 0.3, 3.2, -2], 0.3, clothOf(who, r.int(0, 2)), clothOf(who, 3));
  k.mat(dim(WOOD, 0.9), K.leaf); for (const y of [1, 1.7]) k.box(0, y, -1.75, w * 0.94, 0.05, 0.4); for (const y of [1.05, 1.75]) k.at(0, 0, -1.75, () => goods(k, who, r, w * 0.85, y, 0.3)); for (const s of [-1, 0, 1]) lantern(k, who, s * (H - 0.25), 2.72, 0.6, 0.2, s + 1); k.at(0, 2.95, 1.25, () => glyphs(k, who, seed, 0, 0, 0, 0.36, 4, undefined, 3.2));
}
/** A table with benches, a light and somebody's supper, `l` long along x. */
export function table(k: Kit, who: PeopleId, l: number, seed: number) {
  const r = new Rng(seed), c = POST[who]; k.mat(who === 'korrum' ? [0.17, 0.15, 0.14] : dim(WOOD, 1.5), who === 'korrum' ? K.wall : K.leaf).box(0, 0.66, 0, l, 0.08, 0.9, 0.02); for (const s of [-1, 1]) { k.mat(c, K.leaf).box(s * (l / 2 - 0.3), 0, 0, 0.14, 0.66, 0.7, 0.02); k.mat(dim(WOOD, 1.1), K.leaf).box(0, 0.38, s * 0.85, l, 0.07, 0.34, 0.02); for (const t of [-1, 1]) k.box(t * (l / 2 - 0.3), 0, s * 0.85, 0.1, 0.38, 0.28); }
  k.mat(clothOf(who, r.int(0, 3)), K.leaf).box(0, 0.742, 0, l * 0.98, 0.012, 0.34); goods(k, who, r, l * 0.8, 0.75, 0.6); k.mat(c); k.at(0, 0.75, 0, () => k.lathe([[0.1, 0], [0.03, 0.05], [0.03, 0.3]], 6)); k.glow(lightOf(who), 4).ball(0, 1.14, 0, 0.1, 7, 0.13);
}
/** One joint of a festival beast: a hoop, cloth, and the lit things along its back. Its front looks along +z. `i` counts from the head. */
export function joint(k: Kit, who: PeopleId, i: number, r = 0.95) {
  const c = clothOf(who, i), two = clothOf(who, i + 1), R = r * (1 - i * 0.035); k.mat(c, K.leaf); cloth(k, 9, 3, (u, v) => { const a = -0.45 + u * (Math.PI + 0.9), q = R * (1 - 0.06 * Math.sin(v * Math.PI)); return [Math.cos(a) * q, 1.55 + Math.sin(a) * q * 0.85, 0.62 - v * 1.3]; }); k.mat(two, K.leaf); for (const s of [-1, 1]) cloth(k, 6, 1, (u, v) => [s * (R * 0.92 + v * 0.1), 1.2 - v * (0.55 + 0.12 * Math.sin(u * 19)), 0.62 - u * 1.3]);
  k.glow(lightOf(who, i), 3.6); for (const z of [0.3, -0.3]) k.at(0, 1.55 + R * 0.85, z, () => k.lathe([[0.16, 0], [0.1, 0.3], [0, 0.62]], 4, { flat: true })); k.glow(lightOf(who, i + 1), 3); for (const s of [-1, 1]) k.ball(s * R * 0.72, 2.05, 0.1, 0.1, 6);
}
/** Its head, which has a mouth that somebody is working with a string: returned as two kits, hinged at 0, 1.5, 0.4. */
export function head(who: PeopleId): [Kit, Kit] {
  const k = new Kit(), j = new Kit(), c = clothOf(who, 0), two = clothOf(who, 1), three = clothOf(who, 2); k.mat(c, K.leaf).ball(0, 1.95, 0.4, 1.05, 14, 0.8); k.mat(two, K.leaf).at(0, 1.72, 1.35, () => k.ball(0, 0, 0, 0.72, 12, 0.42)); for (const s of [-1, 1]) { k.glow([1, 0.95, 0.8], 2.6).ball(s * 0.55, 2.35, 1.12, 0.27, 10); k.mat([0.02, 0.02, 0.02]).ball(s * 0.57, 2.36, 1.33, 0.13, 8); k.mat(three, K.leaf); for (let i = 0; i < 4; i++) k.at(s * (0.6 + i * 0.16), 2.45, 0.2 - i * 0.25, () => k.lathe([[0.15, 0], [0.1, 0.5], [0, 1.15 - i * 0.16]], 6), 0, -0.5, -s * (0.3 + i * 0.22)); k.glow(lightOf(who), 4).ball(s * 0.32, 1.86, 2.0, 0.07, 6); }
  for (let i = 0; i < 9; i++) { k.mat(CREAM, K.leaf).at(-0.56 + i * 0.14, 1.5, 1.35 + 0.55 * Math.sqrt(Math.max(0, 1 - ((i - 4) / 4.4) ** 2)), () => k.lathe([[0, -0.17], [0.05, 0]], 4)); } j.mat(two, K.leaf).ball(0, -0.15, 0.95, 0.68, 12, 0.2); j.mat([0.5, 0.06, 0.06], K.leaf).ball(0, -0.05, 1, 0.5, 8, 0.1); k.mat(three, K.leaf); cloth(k, 14, 2, (u, v) => { const a = u * TAU; return [Math.cos(a) * (1.05 + v * 0.25 * (1 + Math.sin(u * 57))), 1.95 + Math.sin(a) * (0.85 + v * 0.25), 0.1 - v * 0.55]; }); return [k, j];
}
/** The Dominion's own mark, as the game draws it: chevrons in a diamond, facing +z. */
export function mark(k: Kit, x: number, y: number, z: number, s: number, c: Rgb = [0.55, 0.42, 0.16]) { k.mat(c); const P: [number, number][] = [[0, 1], [0.72, 0], [0, -1], [-0.72, 0]]; for (let i = 0; i < 4; i++) { const a = P[i]!, b = P[(i + 1) % 4]!; k.bar([x + a[0] * s, y + a[1] * s, z], [x + b[0] * s, y + b[1] * s, z], s * 0.11, 0.05); } for (const q of [0.28, -0.08, -0.44]) for (const e of [-1, 1]) k.bar([x, y + (q + 0.14) * s, z], [x + e * s * (0.44 - Math.abs(q) * 0.45), y + (q - 0.14) * s, z], s * 0.1, 0.05); }
/** Where his officer sits at a gate, and the bar that comes down. */
export function booth(k: Kit, x: number, z: number) { const G: Rgb = [0.3, 0.31, 0.33]; k.at(x, 0, z, () => { k.mat(G, K.wall).box(0, 0, 0, 2.4, 1.1, 2.4, 0.03); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * 1.1, 1.1, t * 1.1, 0.18, 1.4, 0.18); k.box(0, 2.5, 0, 2.7, 0.16, 2.7, 0.03); k.mat([0.06, 0.07, 0.08], K.glass); for (const t of [-1, 1]) k.box(0, 1.1, t * 1.1, 2, 1.4, 0.03); k.mat([0.05, 0.05, 0.055]).rod([0, 2.6, 0], [0, 6.5, 0], 0.06, 6); k.box(0, 6.2, 0.2, 0.3, 0.22, 0.6, 0.03); k.glow([1, 0.1, 0.05], 5).ball(0, 6.31, 0.52, 0.06, 6); mark(k, 0, 0.56, 1.24, 0.4); mark(k, 0, 3.3, 0.02, 0.55); k.mat([0.7, 0.7, 0.72], K.hazard).box(-5.6, 1, 0.6, 8, 0.14, 0.1); k.mat(G).box(-1.5, 0, 0.6, 0.3, 1.2, 0.3); }); }
/** Every flag they have, all at once: long cloths from tall poles along both ways through a court. */
export function freely(k: Kit, who: readonly PeopleId[], seed: number) { const r = new Rng(hash32(seed, 0xf4ee)); for (let i = 0; i < 16; i++) { const w = who[Math.abs(i) % who.length]!, side = i >> 2, q = [-34, -20, 20, 34][i % 4]!, at = 58, x = side === 0 ? -at : side === 1 ? at : q, z = side === 2 ? -at : side === 3 ? at : q, h = r.range(11, 15); k.mat(POST[w], K.leaf).rod([x, 0, z], [x, h, z], 0.14, 6, 0.07); drape(k, x + 0.75, h - 0.2, z, 1.4, h * 0.55, clothOf(w, i), 0, clothOf(w, i + 1), 0.5); lantern(k, w, x, h + 0.2, z + 0.5, 0.45, i, 4); } }
/** Coloured paving laid in rings, from `r0` to `r1` metres out from the middle of a court. Thin enough to walk over. */
export function mosaic(k: Kit, who: readonly PeopleId[], r0: number, r1: number, seed: number, y = 0.04, n = 40) {
  if (y > 0.02 && y < 0.12) y = 0.12; const r = new Rng(hash32(seed, 0x305a)), pale: Rgb = [0.34, 0.3, 0.25]; if (r0 < 3) k.mat(mix(dim(clothOf(who[0]!, seed), 0.7), pale, 0.1), K.leaf).lathe([[r0 + 0.02, y], [r0 * 0.5, y + 0.03], [0, y + 0.03]], 24); for (let q = r0, ring = 0; q < r1; ring++) { const w = Math.min(r1 - q, r.pick([1.1, 1.8, 2.6])), a = who[ring % who.length]!, A = mix(dim(PEOPLES[a].walls[ring % 4]!, 0.62), pale, 0.16), B = mix(dim(clothOf(a, ring), 0.75), pale, 0.1), kind = ring % 3; for (let i = 0; i < n; i++) { const t0 = (i / n) * TAU, t1 = ((i + 1) / n) * TAU, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1), m = (t0 + t1) / 2; k.mat(i % 2 ? A : mix(A, pale, 0.5), K.leaf).quad([c0 * q, y, s0 * q], [c1 * q, y, s1 * q], [c1 * (q + w), y, s1 * (q + w)], [c0 * (q + w), y, s0 * (q + w)]); if (kind) { const e = w * 0.34, cx = Math.cos(m) * (q + w / 2), cz = Math.sin(m) * (q + w / 2), h = y + 0.012; k.mat(B, K.leaf); const P = (u: number, v: number): P3 => [cx + Math.cos(m) * u - Math.sin(m) * v, h, cz + Math.sin(m) * u + Math.cos(m) * v]; if (kind === 1) k.quad(P(0, e), P(e, 0), P(0, -e), P(-e, 0)); else k.tri(P(-e, e), P(e, 0), P(-e, -e)); } } q += w; }
}
/** A row of posts and lines across a court from side to side, at height `h`, with lamps and cloth of everybody in `who`. */
export function canopy(k: Kit, who: readonly PeopleId[], r: number, h: number, n: number, seed: number, lamps: Lamp[], mid: P3 = [0, h + 7, 0]) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2, w = who[Math.abs(i) % who.length]!, x = Math.cos(a) * r, z = Math.sin(a) * r; k.at(x, 0, z, () => k.mat(POST[w], K.leaf).lathe([[0.34, 0], [0.3, 0.5], [0.15, 0.8], [0.12, h], [0.24, h + 0.12], [0, h + 0.5]], 7)); const turn = -a; swag(k, [x, h, z], mid, 2.2, 9, (p, j) => { if ((j + i) % 4 === 0) drape(k, p[0], p[1], p[2], 0.9, 1.7, clothOf(w, j), turn, clothOf(w, j + 1)); else lantern(k, w, p[0], p[1], p[2], 0.24 + (j % 3) * 0.06, j + i); }); if (i % 2 === 0) { lamps.push({ x: x * 0.62, y: h + 0.2, z: z * 0.62, c: lightOf(w), p: 26, r: 24, far: true }); } void seed; } }

/** A way in, laid from the gate towards the middle: strips of whoever lives behind it, as they would lay a rug for a guest. Along +z from `z0` to `z1`, `w` half wide. */
export function runner(k: Kit, w: PeopleId, z0: number, z1: number, wide: number, y = 0.11) {
  const n = Math.max(2, Math.round((z1 - z0) / 2.6)), d = (z1 - z0) / n, pale: Rgb = [0.34, 0.3, 0.25], A = mix(dim(PEOPLES[w].walls[0]!, 0.6), pale, 0.15), B = mix(dim(clothOf(w, 0), 0.75), pale, 0.1), C = mix(dim(clothOf(w, 1), 0.75), pale, 0.1);
  for (let i = 0; i < n; i++) { const a = z0 + i * d, b = a + d, m = (a + b) / 2; k.mat(i % 2 ? A : mix(A, pale, 0.5), K.leaf).quad([-wide, y, b], [wide, y, b], [wide, y, a], [-wide, y, a]); for (let j = -1; j <= 1; j++) { const x = j * wide * 0.62, e = wide * 0.24; k.mat((i + j) % 2 ? B : C, K.leaf).quad([x - e, y + 0.012, m], [x, y + 0.012, m + d * 0.38], [x + e, y + 0.012, m], [x, y + 0.012, m - d * 0.38]); } for (const s of [-1, 1]) k.mat(B, K.leaf).quad([s * wide - 0.22, y + 0.014, b], [s * wide + 0.22, y + 0.014, b], [s * wide + 0.22, y + 0.014, a], [s * wide - 0.22, y + 0.014, a]); }
}
