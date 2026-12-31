import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { B0, B1, DECK, F, GAP0, GAP1, H, HOLE, LAND, RISE, ROSE, S0, S1, STEPS, TALL, WIDE } from '../../game/strange/house/plan';
import { Joiner, type Look } from './house-kit';

/** One floor of the hall and what is built on it: the same drawing serves all six. y 0 is the floor; `floorOfHouse` lowers it to where it belongs. */
const STONE: Rgb = [0.62, 0.57, 0.5], PALE: Rgb = [0.78, 0.74, 0.66], OAK: Rgb = [0.3, 0.17, 0.085], DARK: Rgb = [0.13, 0.07, 0.04], GOLD: Rgb = [0.72, 0.47, 0.17];
export const LOOKS: readonly Look[] = [
  { pal: [[0.44, 0.28, 0.15], [0.13, 0.28, 0.17], [0.5, 0.6, 0.46], [0.08, 0.26, 0.15], [0.66, 0.7, 0.58], [0.13, 0.33, 0.07]], second: [[0.2, 0.11, 0.05], [0.42, 0.54, 0.31], [0.3, 0.36, 0.26], [0.5, 0.5, 0.24], [0.1, 0.27, 0.19], [0.4, 0.5, 0.15]] },
  { pal: [[0.48, 0.3, 0.2], [0.5, 0.15, 0.19], [0.8, 0.56, 0.52], [0.5, 0.07, 0.13], [0.78, 0.6, 0.54], [0.2, 0.32, 0.12]], second: [[0.23, 0.11, 0.07], [0.82, 0.48, 0.44], [0.5, 0.28, 0.27], [0.8, 0.45, 0.35], [0.45, 0.12, 0.14], [0.9, 0.45, 0.5]] },
  { pal: [[0.58, 0.4, 0.19], [0.72, 0.47, 0.1], [0.86, 0.79, 0.58], [0.74, 0.4, 0.04], [0.86, 0.82, 0.68], [0.26, 0.4, 0.06]], second: [[0.3, 0.17, 0.06], [0.92, 0.8, 0.45], [0.55, 0.48, 0.3], [0.9, 0.75, 0.35], [0.12, 0.34, 0.46], [0.7, 0.7, 0.1]] },
  { pal: [[0.2, 0.16, 0.16], [0.05, 0.09, 0.28], [0.15, 0.22, 0.42], [0.05, 0.08, 0.32], [0.36, 0.43, 0.6], [0.08, 0.22, 0.17]], second: [[0.08, 0.06, 0.07], [0.36, 0.44, 0.66], [0.07, 0.1, 0.22], [0.6, 0.55, 0.35], [0.04, 0.06, 0.18], [0.3, 0.5, 0.6]] },
  { pal: [[0.38, 0.17, 0.07], [0.46, 0.14, 0.035], [0.44, 0.2, 0.08], [0.5, 0.14, 0.02], [0.74, 0.42, 0.2], [0.36, 0.24, 0.04]], second: [[0.16, 0.06, 0.02], [0.86, 0.47, 0.13], [0.2, 0.08, 0.03], [0.85, 0.5, 0.15], [0.24, 0.07, 0.03], [0.8, 0.4, 0.05]] },
  { pal: [[0.32, 0.24, 0.28], [0.22, 0.12, 0.37], [0.46, 0.4, 0.6], [0.28, 0.1, 0.44], [0.56, 0.5, 0.68], [0.12, 0.26, 0.2]], second: [[0.14, 0.1, 0.13], [0.54, 0.43, 0.72], [0.26, 0.2, 0.38], [0.6, 0.45, 0.75], [0.17, 0.09, 0.31], [0.5, 0.3, 0.7]] },
];

/** A turned post, with somewhere for the hand at the top. */
const baluster = (J: Joiner, x: number, y: number, z: number, h = 0.86) => J.at(x, y, z, () => J.lathe([[0.075, 0], [0.075, 0.07], [0.035, 0.1], [0.085, 0.3 * h], [0.04, 0.62 * h], [0.062, 0.86 * h], [0.062, h]], 6));
export const newel = (J: Joiner, x: number, y: number, z: number, h = 1.35) => { J.mat('wood', OAK, { gloss: 0.6 }); J.box(x, y, z, 0.26, h, 0.26, 0.03); J.mat('gilt', GOLD); J.box(x, y + h, z, 0.34, 0.06, 0.34, 0.02); J.ball(x, y + h + 0.2, z, 0.15, 10); };
/** A balustrade along z, at `x`. */
export function rail(J: Joiner, x: number, y: number, z0: number, z1: number, ends = true) {
  if (z1 - z0 < 0.3) return; const n = Math.max(1, Math.round((z1 - z0) / 0.46)); J.mat('stone', PALE, { gloss: 0.3 }); for (let i = 0; i < n; i++) baluster(J, x, y + 0.08, z0 + ((i + 0.5) / n) * (z1 - z0), 0.82);
  J.box(x, y, (z0 + z1) / 2, 0.2, 0.08, z1 - z0, 0.02, 'y'); J.mat('wood', OAK, { gloss: 0.7 }); J.box(x, y + 0.9, (z0 + z1) / 2, 0.2, 0.12, z1 - z0, 0.035); if (ends) for (const z of [z0 + 0.13, z1 - 0.13]) newel(J, x, y, z, 1.08);
}
/** A flat patch of floor with a pattern measured from the middle of the house. */
function patch(J: Joiner, x0: number, z0: number, x1: number, z1: number, y = 0, step = 2) { const nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step)); J.sheet(nx, nz, (a, b) => { const x = x0 + (x1 - x0) * a, z = z1 + (z0 - z1) * b; return { p: [x, y, z], n: [0, 1, 0], u: x, v: z }; }); }

function boards(J: Joiner) {
  const xs = [-H, -20.6, -HOLE, -HOLE + TALL, -8, 8, 20.6, H], zs = [-H, -20.6, -8, 8, B0 + 0.1, B1 - 0.1, 20.6, H];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const x0 = xs[i]!, x1 = xs[i + 1]!, z0 = zs[j]!, z1 = zs[j + 1]!, x = (x0 + x1) / 2, z = (z0 + z1) / 2; if (Math.abs(x) < 8 && Math.abs(z) < 8) continue; if (x0 === -HOLE && x1 === -HOLE + TALL && z0 > 13 && z1 < 16) continue;
    if (Math.abs(x) > 20.6 || Math.abs(z) > 20.6) J.mat('mosaic', [1, 1, 1], { pal: 5 }); else if (x < -8 && z < -8) J.mat('marble', [0.9, 0.9, 0.9], { pal: 5 }); else J.mat('parquet', [1, 1, 1], { pal: 1 }); patch(J, x0, z0, x1, z1);
  }
  // Round the window: a square made into a circle, and then the stone it is set in.
  J.mat('marble', [1, 1, 1], { pal: 5 }); const rim = ROSE + 0.75, n = 48; J.sheet(n, 3, (a, b) => { const t = a * TAU, c = Math.cos(t), s = Math.sin(t), k = 8 / Math.max(Math.abs(c), Math.abs(s)), r = k + (rim - k) * b; return { p: [c * r, 0, -s * r], n: [0, 1, 0], u: c * r, v: -s * r }; });
  J.mat('stone', PALE, { gloss: 0.35 }); J.lathe([[rim, 0], [rim, 0.07], [rim - 0.08, 0.11], [ROSE + 0.12, 0.11], [ROSE, 0.05], [ROSE, 0.05], [ROSE, -1.5]], 64); J.mat('gilt', GOLD); J.lathe([[rim + 0.2, 0], [rim + 0.2, 0.02], [rim, 0.02]], 64);
}
/** The stone in the round window, a hand's breadth under the glass that is walked on. */
function tracery(J: Joiner) {
  J.mat('stone', PALE); const y = -0.34, d = 0.26, arc = (cx: number, cz: number, r: number, a0: number, a1: number, n: number, w = 0.13) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n; for (const [r0, r1, h] of [[r - w / 2, r + w / 2, 0]] as const) { const P = (R: number, t: number, q: number): [number, number, number] => [cx + Math.cos(t) * R, y - q + h, cz - Math.sin(t) * R]; J.quad(P(r0, a, 0), P(r1, a, 0), P(r1, b, 0), P(r0, b, 0), 9); J.quad(P(r0, b, d), P(r1, b, d), P(r1, a, d), P(r0, a, d), 9); J.quad(P(r1, a, d), P(r1, b, d), P(r1, b, 0), P(r1, a, 0), 9); J.quad(P(r0, b, d), P(r0, a, d), P(r0, a, 0), P(r0, b, 0), 9); } } };
  arc(0, 0, 1.5, 0, TAU, 24, 0.2); arc(0, 0, 3.5, 0, TAU, 48, 0.2); arc(0, 0, ROSE - 0.08, 0, TAU, 48, 0.2);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; J.at(0, 0, 0, () => J.box((1.5 + ROSE) / 2, y - d, 0, ROSE - 1.5, d, 0.16, 0, 'xX', 9), a); const m = a + TAU / 24; arc(Math.cos(m) * 4.2, -Math.sin(m) * 4.2, 0.9, 0, TAU, 12, 0.09); }
  J.mat('gilt', GOLD); J.at(0, y - d, 0, () => J.lathe([[0, 0], [0.5, 0], [0.5, d + 0.06], [0.3, d + 0.1], [0, d + 0.1]], 12));
}
/** Skirting along the walls, which is a cornice to somebody else. */
function skirting(J: Joiner) {
  for (let e = 0; e < 4; e++) J.at(0, 0, 0, () => { const gap = e === 1 || e === 2, spans: [number, number][] = gap ? [[-H, -WIDE - 0.3], [WIDE + 0.3, H]] : [[-H, H]]; for (const [a, b] of spans) { const c = (a + b) / 2, w = b - a; J.mat('wood', [1, 1, 1], { pal: 3, gloss: 0.4 }); J.box(c, 0, -H + 0.11, w, 0.42, 0.22, 0, 'yzxX', 3, true); J.box(c, 0.42, -H + 0.07, w, 0.12, 0.14, 0.03, 'yzxX', 3, true); J.mat('gilt', GOLD); J.box(c, 0.54, -H + 0.04, w, 0.05, 0.08, 0, 'yzxX', 3); } }, [0, Math.PI / 2, Math.PI, -Math.PI / 2][e]!);
}

function stairs(J: Joiner) {
  const w = S1 - S0, x = (S0 + S1) / 2, W: Rgb = [1, 1, 1];
  for (let i = 0; i < STEPS; i++) {
    const h = (i + 1) * RISE, z = -10 - i * RISE, y = h - RISE;
    // Tread and riser are the same stone, because to somebody they are the other way about.
    J.mat('stone', i % 2 ? PALE : [0.74, 0.69, 0.6], { gloss: 0.3 }); J.quad([S0, y, z], [S1, y, z], [S1, h - 0.03, z], [S0, h - 0.03, z], 1.6); J.quad([S0, h, z - 0.02], [S1, h, z - 0.02], [S1, h, z - RISE], [S0, h, z - RISE], 1.6); J.quad([S0, h - 0.03, z], [S1, h - 0.03, z], [S1, h, z - 0.02], [S0, h, z - 0.02], 1.6);
    J.mat('gilt', GOLD); J.box(x, h, z - RISE / 2 + 0.09, w - 0.5, 0.012, 0.03, 0, 'y', 9);
  }
  // Panelled sides, following the slope, and a soffit underneath with a rib down it.
  const T = 1.5, top = STEPS * RISE;
  for (const s of [0, 1]) { const X = s ? S1 : S0, o = s ? 0.03 : -0.03, P = (h: number, z: number, e = o): [number, number, number] => [X + e, h, z], q = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], st = 1.6) => (s ? J.quad(a, b, c, d, st) : J.quad(b, a, d, c, st));
    J.mat('wood', [0.85, 0.85, 0.85], { pal: 3, gloss: 0.35 }); q(P(0, -10 + 0.05), P(0, -10 - T), P(T + 0.32, -10 - T), P(0.27, -10 + 0.05)); for (let i = 0; i < 7; i++) { const z0 = -10 - T - (i * (12 - T)) / 7, z1 = -10 - T - ((i + 1) * (12 - T)) / 7; q(P(-10 - z0 - T, z0), P(-10 - z1 - T, z1), P(-10 - z1 + 0.32, z1), P(-10 - z0 + 0.32, z0));
      // A panel in each length.
      J.mat('paper', W, { pal: 2 }); const m = 0.2, e = o * 2; q(P(-10 - z0 - T + 0.28 + m, z0 - m, e), P(-10 - z1 - T + 0.28 - m, z1 + m, e), P(-10 - z1 - 0.02 - m, z1 + m, e), P(-10 - z0 - 0.02 + m, z0 - m, e)); J.mat('wood', [0.85, 0.85, 0.85], { pal: 3, gloss: 0.35 }); }
    J.mat('gilt', GOLD); J.rod(P(0.3, -10, o * 1.6), P(top + 0.28, -H, o * 1.6), 0.03, 0.03, 5, false); }
  J.mat('plain', [0.92, 0.92, 0.92], { pal: 3 }); J.quad([S0, 0, -10 - T], [S0, top - T, -H], [S1, top - T, -H], [S1, 0, -10 - T], 1.8); J.mat('wood', OAK); J.rod([x, -0.02, -10 - T], [x, top - T - 0.02, -H], 0.09, 0.09, 6, false);
  // Banisters.
  for (const X of [S0 + 0.1, S1 - 0.1]) { const cut = X > 8 ? [[-10, -18.1], [-20.1, -H]] : [[-10, -H]]; for (const [a, b] of cut as [number, number][]) { J.mat('stone', PALE, { gloss: 0.3 }); const n = Math.round((a - b) / RISE); for (let i = 0; i < n; i++) { const z = a - (i + 0.5) * RISE; baluster(J, X, Math.ceil((-10 - z) / RISE) * RISE, z, 0.9); } J.mat('wood', OAK, { gloss: 0.7 }); J.toward([X, -10 - a + 1.06, a], [X, -10 - b + 1.06, b], (l) => J.box(0, 0, 0, 0.17, l, 0.13, 0.03)); newel(J, X, Math.max(0, -10 - a), a - 0.05, 1.5); } }
}

function bridge(J: Joiner) {
  const x = (B0 + B1) / 2, len = H - LAND, y = DECK - 0.4;
  J.mat('mosaic', [1, 1, 1], { pal: 5 }); J.quad([B0 + 0.2, DECK, H], [B1 - 0.2, DECK, H], [B1 - 0.2, DECK, LAND], [B0 + 0.2, DECK, LAND], 1.6); J.quad([S1, DECK, LAND], [B1 - 0.2, DECK, LAND], [B1 - 0.2, DECK, -H], [S1, DECK, -H], 1.6);
  J.mat('stone', PALE, { gloss: 0.3 }); J.box(B0 + 0.1, y - 0.06, (H + LAND) / 2, 0.36, 0.45, len, 0.05, '', 2); J.box(B1 - 0.1, y - 0.06, 0, 0.36, 0.45, H * 2, 0.05, '', 2); J.box((S1 + B0) / 2, y - 0.06, LAND - 0.02, B0 - S1 + 0.4, 0.45, 0.36, 0.05, '', 2);
  J.mat('plain', [0.9, 0.9, 0.9], { pal: 3 }); J.quad([B0, y, LAND], [B1, y, LAND], [B1, y, H], [B0, y, H], 2); J.quad([S1, y, -H], [B1, y, -H], [B1, y, LAND], [S1, y, LAND], 2); J.quad([S1, y, -H], [S1, y, LAND], [S1, DECK, LAND], [S1, DECK, -H], 2);
  // Arches: from the wall to a pier, pier to pier, and pier to the far wall.
  const legs = [-H, -5, 4.6, H];
  for (const z of [-5, 4.6]) { J.mat('stone', STONE); J.box(x, 0.5, z, 1.3, 4.3, 1.3, 0.09, 'yY'); J.mat('stone', PALE); J.box(x, 0, z, 1.7, 0.5, 1.7, 0.1, 'y'); J.box(x, 4.8, z, 1.75, 0.3, 1.75, 0.08); J.mat('gilt', GOLD); J.box(x, 4.68, z, 1.42, 0.08, 1.42, 0.02); }
  for (let i = 0; i < 3; i++) { const a = legs[i]! + (i ? 0.62 : 0), b = legs[i + 1]! - (i < 2 ? 0.62 : 0), m = (a + b) / 2, r = (b - a) / 2, n = 18, at = (k: number): [number, number] => { const t = Math.PI * (1 - k / n); return [m + Math.cos(t) * r, 5.05 + Math.sin(t) * (y - 5.35)]; };
    for (let k = 0; k < n; k++) { const [z0, h0] = at(k), [z1, h1] = at(k + 1), X0 = B0 + 0.42, X1 = B1 - 0.42; J.mat('stone', STONE); J.quad([X1, h1, z1], [X1, h0, z0], [X1, y, z0], [X1, y, z1], 3); J.quad([X0, h0, z0], [X0, h1, z1], [X0, y, z1], [X0, y, z0], 3); J.mat('stone', PALE); J.quad([X0, h1, z1], [X0, h0, z0], [X1, h0, z0], [X1, h1, z1], 3); for (const [X, s] of [[X1, 1], [X0, -1]] as const) { const e = 0.24, P = (h: number, z: number, o: number): [number, number, number] => { const dz = (z - m) / r, dh = (h - 5.05) / (y - 5.35), l = Math.hypot(dz, dh) || 1; return [X + s * 0.05, h + (dh / l) * o, z + (dz / l) * o]; }; if (s > 0) J.quad(P(h1, z1, 0), P(h0, z0, 0), P(h0, z0, e), P(h1, z1, e), 3); else J.quad(P(h0, z0, 0), P(h1, z1, 0), P(h1, z1, e), P(h0, z0, e), 3); } } }
  rail(J, B1 - 0.09, DECK, -H, H, false); rail(J, B0 + 0.09, DECK, LAND, GAP0); rail(J, B0 + 0.09, DECK, GAP1, H); J.at((S1 + B0) / 2, 0, LAND - 0.09, () => rail(J, 0, DECK, -(B0 - S1) / 2 + 0.05, (B0 - S1) / 2), Math.PI / 2);
  // Lamps on it, for the look of the thing.
  for (const z of [-11, -0.2, 8.6, 18.6]) { J.mat('gilt', GOLD); J.at(B1 - 0.09, DECK + 1.02, z, () => { J.lathe([[0.09, 0], [0.03, 0.08], [0.03, 0.5], [0.12, 0.56], [0.13, 0.6]], 8); J.mat('plain', [1, 0.72, 0.4], { glow: 3.2 }); J.ball(0, 0.76, 0, 0.17, 10); }); }
  // What the piano went through.
}

/** The cradle of a corner: curved boards with a cheek at each side. It stands on this floor's low-x edge and leans on the next. */
function cradle(J: Joiner) {
  const n = 14, w = WIDE; J.mat('wood', [0.5, 0.3, 0.15], { gloss: 0.85 }); const P = (t: number, r: number): [number, number] => [-H + F - Math.sin(t) * r, F - Math.cos(t) * r];
  J.sheet(3, n, (a, b) => { const t = (b * Math.PI) / 2, [x, y] = P(t, F); return { p: [x, y, w - a * 2 * w], n: [Math.sin(t), Math.cos(t), 0], u: a * 2 * w, v: t * F }; });
  for (const s of [-1, 1]) {
    const z0 = s * w, z1 = s * (w + 0.3); for (let i = 0; i < n; i++) { const a = (i / n) * (Math.PI / 2), b = ((i + 1) / n) * (Math.PI / 2), r = F - 0.85, [ax, ay] = P(a, r), [bx, by] = P(b, r), k = (t: number): [number, number] => { const c = Math.cos(t), q = Math.sin(t), m = F / Math.max(c, q); return [-H + F - q * m, F - c * m]; }, [cx, cy] = k(a), [dx, dy] = k(b), q = (A: [number, number, number], B: [number, number, number], C: [number, number, number], D: [number, number, number]) => (s > 0 ? J.quad(A, B, C, D, 3) : J.quad(B, A, D, C, 3)); J.mat('wood', [0.9, 0.9, 0.9], { pal: 3, gloss: 0.35 }); q([dx, dy, z1], [cx, cy, z1], [ax, ay, z1], [bx, by, z1]); q([cx, cy, z0], [dx, dy, z0], [bx, by, z0], [ax, ay, z0]); J.mat('wood', OAK, { gloss: 0.7 }); const e = 0.05; q([ax, ay, z1 + s * e], [ax, ay, z0 - s * e], [bx, by, z0 - s * e], [bx, by, z1 + s * e]); }
    J.mat('gilt', GOLD); for (const t of [0.12, 0.5, 0.88]) { const [x, y] = P((t * Math.PI) / 2, F - 0.3); J.ball(x, y, z1, 0.1, 8); } for (const t of [0, 1]) { const [x, y] = P((t * Math.PI) / 2, F - 0.85); J.ball(x + (t ? 0 : 0.05), y + (t ? 0.05 : 0), s * (w + 0.15), 0.17, 10); }
  }
}

/** The room in the corner under the bridge: two papered walls, a fire, and somewhere to sit. */
export const NOOK = { wall: 17.2, back: 17.4, high: 4.3 };
function nook(J: Joiner) {
  const X = NOOK.wall, Z = NOOK.back, T = 0.3, h = NOOK.high, wall = (a: number, b: number) => {
    // Built along +x and seen from +z; dado, paper, picture rail, cornice.
    const w = b - a, c = (a + b) / 2; J.mat('wood', [1, 1, 1], { pal: 3, gloss: 0.35 }); J.box(c, 0, -T / 2, w, 1.15, T, 0, 'yY', 1.6, true); J.mat('paper', [1, 1, 1], { pal: 2 }); J.box(c, 1.15, -T / 2, w, h - 1.15, T, 0, 'yY', 1.5); const n = Math.max(1, Math.round(w / 1.05)); for (const f of [1, -1]) for (let i = 0; i < n; i++) { const m = a + ((i + 0.5) / n) * w, q = w / n - 0.26, z = f > 0 ? 0 : -T; J.mat('wood', [0.72, 0.72, 0.72], { pal: 3 }); J.at(m, 0, z, () => { J.box(0, 0.32, 0.015, q, 0.62, 0.03, 0.012, 'yz', 9); J.mat('wood', [1.0, 1.0, 1.0], { pal: 3, gloss: 0.4 }); J.box(0, 0.42, 0.04, q - 0.2, 0.42, 0.03, 0.02, 'z', 9, true); }, f > 0 ? 0 : Math.PI); }
    J.mat('wood', [1, 1, 1], { pal: 3, gloss: 0.4 }); J.box(c, 0, -T / 2, w + 0.06, 0.24, T + 0.1, 0.03, 'y', 3, true); J.box(c, 1.12, -T / 2, w + 0.04, 0.1, T + 0.12, 0.035, '', 3, true); J.box(c, h, -T / 2, w + 0.3, 0.14, T + 0.42, 0.05, '', 3, true); J.box(c, h - 0.12, -T / 2, w + 0.12, 0.12, T + 0.2, 0.04, '', 3, true); J.mat('gilt', GOLD); J.box(c, h - 0.36, -T / 2, w + 0.02, 0.04, T + 0.05, 0, '', 3);
  };
  J.at(X, 0, 11.6, () => wall(-5.8, 5.8), -Math.PI / 2); J.at(12.6, 0, Z, () => wall(-4.6, 4.6), Math.PI);
  // The hearth, with a flue that goes on past the bridge and smokes into everybody's sky.
  J.at(X, 0, 10.4, () => {
    J.mat('brick', [0.36, 0.14, 0.09]); J.box(0, 0, -0.55, 2.3, 12.4, 0.9, 0.04, 'y', 2); J.mat('stone', PALE); J.box(0, 12.4, -0.55, 2.6, 0.25, 1.2, 0.06); for (const x of [-0.6, 0.6]) { J.mat('brick', [0.42, 0.17, 0.1]); J.at(x, 12.65, -0.55, () => J.lathe([[0.3, 0], [0.24, 0.12], [0.2, 0.7], [0.27, 0.78], [0.27, 0.86], [0.17, 0.86], [0.16, 0.3]], 10)); }
    J.mat('stone', PALE, { gloss: 0.4 }); for (const x of [-1.05, 1.05]) { J.box(x, 0, 0.14, 0.42, 1.5, 0.46, 0.04); J.box(x, 0, 0.18, 0.52, 0.2, 0.6, 0.03); } J.box(0, 1.5, 0.16, 2.6, 0.3, 0.56, 0.05); J.box(0, 1.8, 0.2, 2.95, 0.1, 0.72, 0.04); J.box(0, 0, 0.62, 3.0, 0.09, 1.3, 0.03);
    J.mat('plain', [0.015, 0.012, 0.01]); J.quad([-0.84, 0.05, -0.02], [0.84, 0.05, -0.02], [0.84, 1.5, -0.02], [-0.84, 1.5, -0.02]); J.mat('wood', DARK); for (const [x, y, r] of [[-0.2, 0.2, 0.1], [0.22, 0.2, 0.09], [0.02, 0.36, 0.09]] as const) J.rod([x - 0.45, y, 0.18], [x + 0.45, y + 0.04, 0.24], r, r * 0.9, 7); J.mat('plain', [1, 0.33, 0.06], { glow: 5 }); J.box(0, 0.1, 0.2, 1.1, 0.07, 0.3); for (let i = 0; i < 7; i++) J.at(-0.42 + i * 0.14, 0.16, 0.2 + (i % 2) * 0.05, () => J.lathe([[0.001, 0], [0.09, 0.12], [0.05, 0.34 + (i % 3) * 0.12], [0.001, 0.56 + (i % 3) * 0.16]], 5));
    J.mat('gilt', GOLD); for (const x of [-1.2, 1.2]) J.at(x, 1.9, 0.2, () => { J.lathe([[0.1, 0], [0.03, 0.05], [0.03, 0.3], [0.07, 0.33], [0.07, 0.36], [0, 0.36]], 8); J.mat('plain', PALE); J.rod([0, 0.36, 0], [0, 0.56, 0], 0.025, 0.02, 6); J.mat('plain', [1, 0.7, 0.3], { glow: 7 }); J.ball(0, 0.61, 0, 0.028, 6, 1.8); J.mat('gilt', GOLD); });
    // Over the mantel.
    J.box(0, 2.2, 0.05, 1.7, 1.5, 0.1, 0.04); J.mat('picture'); J.quad([-0.74, 2.31, 0.105], [0.74, 2.31, 0.105], [0.74, 3.59, 0.105], [-0.74, 3.59, 0.105], 9, [0.01, 0.01, 0.49, 0.49]);
  }, -Math.PI / 2);
  // Pictures on the other wall, and a case of books at the end of it.
  J.at(12.6, 0, Z - 0.3, () => { for (const [x, y, w, k] of [[2.9, 2.0, 1.1, 1], [1.35, 1.9, 0.95, 2], [2.1, 3.12, 0.8, 3]] as const) { const q: Rgb = GOLD; J.mat('gilt', q); J.box(-x, y, 0.04, w + 0.16, w * 0.86 + 0.16, 0.08, 0.03, 'z'); J.mat('picture'); const u = k & 1 ? 0.5 : 0, t = k & 2 ? 0.5 : 0; J.quad([-x - w / 2, y + 0.08, 0.085], [-x + w / 2, y + 0.08, 0.085], [-x + w / 2, y + 0.08 + w * 0.86, 0.085], [-x - w / 2, y + 0.08 + w * 0.86, 0.085], 9, [u + 0.01, t + 0.01, u + 0.49, t + 0.49]); } bookcase(J, 3.0, 0, 0.22, 2.4, 3.2); }, Math.PI);
  // Somewhere to sit.
  J.mat('rug', [1, 1, 1], { pal: 4 }); J.quad([9.4, 0.022, 14.0], [15.4, 0.022, 14.0], [15.4, 0.022, 7.6], [9.4, 0.022, 7.6], 2, [0, 0, 1, 1]);
  armchair(J, 14.9, 8.2, 2.35); lampstand(J, 16.4, 13.2);
}
export function bookcase(J: Joiner, x: number, y: number, z: number, w: number, h: number) { J.mat('wood', OAK, { gloss: 0.5 }); J.box(x - w / 2 + 0.05, y, z, 0.1, h, 0.44, 0.02); J.box(x + w / 2 - 0.05, y, z, 0.1, h, 0.44, 0.02); J.box(x, y + h, z, w + 0.16, 0.12, 0.54, 0.04); J.box(x, y, z, w, 0.14, 0.44); J.mat('books', [1.25, 0.72, 0.5]); J.quad([x - w / 2 + 0.1, y + 0.14, z + 0.16], [x + w / 2 - 0.1, y + 0.14, z + 0.16], [x + w / 2 - 0.1, y + h, z + 0.16], [x - w / 2 + 0.1, y + h, z + 0.16], 1.5, [0, 0, w / 1.5, Math.max(1, Math.round(h / 1.6))]); }
export function armchair(J: Joiner, x: number, z: number, turn: number) { J.at(x, 0, z, () => { const c: Rgb = [1, 1, 1], q = { pal: 4 }; J.mat('wood', DARK, { gloss: 0.6 }); for (const a of [-1, 1]) for (const b of [-1, 1]) J.rod([a * 0.36, 0, b * 0.34], [a * 0.34, 0.18, b * 0.32], 0.03, 0.05, 6); J.mat('cloth', c, q); J.box(0, 0.16, 0, 0.94, 0.2, 0.86, 0.06); J.box(0, 0.34, 0.05, 0.62, 0.16, 0.7, 0.07); J.at(0, 0.34, -0.32, () => J.box(0, 0, 0, 0.9, 0.86, 0.2, 0.09), 0, -0.16); for (const a of [-1, 1]) { J.box(a * 0.4, 0.3, 0.05, 0.18, 0.34, 0.74, 0.07); J.at(a * 0.33, 0.62, -0.34, () => J.box(0, 0, 0, 0.17, 0.5, 0.3, 0.07), a * 0.4, -0.16); } }, turn); }
export function lampstand(J: Joiner, x: number, z: number) { J.at(x, 0, z, () => { J.mat('gilt', GOLD); J.lathe([[0.2, 0], [0.2, 0.04], [0.05, 0.1], [0.025, 0.3], [0.025, 1.45], [0.05, 1.5]], 10); J.mat('cloth', [1, 0.78, 0.5], { glow: 1.5 }); J.lathe([[0.32, 1.4], [0.18, 1.78]], 14); J.lathe([[0.17, 1.78], [0.31, 1.4]], 14); }); }

/** The garden, across the window from the fire. */
function garden(J: Joiner, r: Rng) {
  const box1 = (x: number, z: number, w: number, l: number) => { J.mat('stone', STONE); J.box(x, 0, z, w, 0.5, l, 0.05, 'y'); J.mat('stone', PALE); J.box(x, 0.5, z, w + 0.14, 0.1, l + 0.14, 0.03); J.mat('plain', [0.06, 0.04, 0.03]); J.box(x, 0.56, z, w - 0.2, 0.06, l - 0.2); };
  box1(-19.3, -14.8, 2, 8.4); box1(-14.4, -20.2, 5, 1.7);
  const P = { pal: 6 }; for (let i = 0; i < 9; i++) { const z = -11.2 - i * 0.9; J.mat('leaf', [0.9, 0.9, 0.9], P); J.leaves(-19.3 + r.range(-0.4, 0.4), 0.95, z, r.range(0.4, 0.75), 66, 0.34, r); } for (let i = 0; i < 6; i++) { J.mat('leaf', [0.9, 0.9, 0.9], P); J.leaves(-16.6 + i * 0.85, 0.9, -20.2, 0.5, 57, 0.30, r); }
  for (const [x, z, h, s] of [[-19.3, -17.2, 4.6, 1.7], [-19.3, -11.9, 3.7, 1.35]] as const) { J.mat('wood', [0.2, 0.13, 0.09]); J.rod([x, 0.5, z], [x + 0.15, h * 0.55, z + 0.1], 0.16, 0.11, 7); for (let i = 0; i < 5; i++) { const a = i * 1.26, q: [number, number, number] = [x + Math.cos(a) * s * 0.6, h * (0.75 + 0.1 * (i % 2)), z + Math.sin(a) * s * 0.6]; J.rod([x + 0.15, h * 0.52, z + 0.1], q, 0.07, 0.03, 5); J.mat('leaf', [1, 1, 1], P); J.leaves(...q, s * 0.72, 154, 0.42, r); J.mat('wood', [0.2, 0.13, 0.09]); } J.mat('leaf', [1, 1, 1], P); J.leaves(x, h + 0.2, z, s * 0.85, 198, 0.42, r); }
  // A ring in the paving, a bench, and pots.
  J.mat('stone', PALE); J.at(-14.8, 0, -14.8, () => { J.lathe([[1.62, 0], [1.62, 0.03], [1.4, 0.03], [1.4, 0]], 32); }); J.mat('stone', STONE); J.box(-11.4, 0, -19.7, 0.3, 0.42, 0.5); J.box(-9.4, 0, -19.7, 0.3, 0.42, 0.5); J.box(-10.4, 0.42, -19.7, 2.6, 0.1, 0.62, 0.03);
  for (const [x, z] of [[-9.2, -10], [-9.2, -16.8], [5.4, -20.4], [20.2, 5], [3.6, 20.2]] as const) { J.mat('brick', [0.42, 0.19, 0.1], { size: 40 }); J.at(x, 0, z, () => { J.lathe([[0.26, 0], [0.3, 0.05], [0.42, 0.55], [0.47, 0.56], [0.47, 0.66], [0.38, 0.66], [0.36, 0.55], [0, 0.55]], 14); J.mat('leaf', [1, 1, 1], P); J.leaves(0, 1.25, 0, 0.55, 198, 0.26, r, 1); J.mat('wood', [0.2, 0.13, 0.09]); J.rod([0, 0.5, 0], [0, 1, 0], 0.04, 0.03, 5); }); }
}
/** Double doors in a wall of this floor, at the end of its bridge, in their case. The leaves are apart, because they open. */
function doorcase(J: Joiner) { const x = (B0 + B1) / 2; J.at(x, DECK, H, () => { J.mat('wood', OAK, { gloss: 0.6 }); for (const s of [-1, 1]) J.box(s * 1.28, 0, -0.1, 0.34, 3.3, 0.34, 0.04, 'y'); J.box(0, 3.2, -0.1, 3.1, 0.36, 0.4, 0.05); J.box(0, 3.56, -0.14, 3.4, 0.14, 0.52, 0.05); J.mat('gilt', GOLD); J.at(0, 3.7, -0.12, () => J.lathe([[0, 0], [0.5, 0], [0.42, 0.18], [0.2, 0.3], [0.08, 0.5], [0, 0.55]], 10)); }); }

/** Everything, in slices. */
export function* floorOfHouse(): Generator<void, THREE.BufferGeometry> {
  const J = new Joiner(), r = new Rng(0x51d0), parts = [boards, tracery, skirting, stairs, bridge, cradle, nook, doorcase]; for (const f of parts) { J.at(0, -H, 0, () => f(J)); yield; } J.at(0, -H, 0, () => garden(J, r)); yield; const g = J.build(); yield; return g;
}
export { DARK, GOLD, OAK, PALE, STONE };
