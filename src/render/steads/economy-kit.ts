import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Cls } from '../../universe/economy';
import { cloth, drawBarrel, drawBox, drawSack, lookOf, type Look } from '../openkit';
import { K, Kit } from '../stationkit';

/** What goes along the tracks of a world, and what stands beside them: carts, a flying freighter, waymarks, and the yard at each end where things are loaded. Nose towards +z, ground at nought. */
export interface Paint { a: Rgb; b: Rgb; c: Rgb }
const WOOD: Rgb = [0.25, 0.155, 0.085], PALE: Rgb = [0.42, 0.3, 0.18], IRON: Rgb = [0.13, 0.125, 0.12], ROPE: Rgb = [0.42, 0.33, 0.2], SKIN: Rgb = [0.52, 0.45, 0.33];
export const rgb = (hex: string): Rgb => { const n = parseInt(hex.slice(1), 16); return [16, 8, 0].map((s) => (((n >> s) & 255) / 255) ** 2.2) as Rgb; };
const plain = (seed: number): Look => lookOf(seed, [0.3, 0.24, 0.17], [0.3, 0.29, 0.27]);

/** What is on the back of it, so that one can see from a hill what is coming to market. */
function load(k: Kit, cls: Cls, r: Rng, P: Paint, w: number, l: number, y: number) {
  const L = plain(3), bale = (x: number, h: number, z: number, c: Rgb) => { k.mat(c, K.leaf, r.int(0, 9)).box(x, h, z, 0.62, 0.42, 0.5, 0.09); k.mat(ROPE, K.leaf).box(x, h - 0.005, z, 0.64, 0.44, 0.04, 0.02); };
  for (let z = -l / 2 + 0.34; z < l / 2 - 0.25; z += 0.62) for (const s of [-1, 1]) {
    const x = s * (w / 4 + 0.02);
    if (cls === 'drink' || cls === 'water') drawBarrel(k, x, y, z, cls === 'water' ? [0.1, 0.19, 0.22] : [0.3, 0.16, 0.08], r.int(0, 9));
    else if (cls === 'food') { drawSack(k, x, y, z, r.chance(0.5) ? SKIN : [0.4, 0.3, 0.18], 0.27, r.range(0, 3)); drawSack(k, x * 0.8, y + 0.3, z + 0.1, SKIN, 0.24, r.range(0, 3)); }
    else if (cls === 'cloth') { bale(x, y, z, r.pick([P.a, P.b, [0.5, 0.45, 0.36] as Rgb])); bale(x * 0.9, y + 0.42, z, r.pick([P.b, P.c, [0.3, 0.2, 0.14] as Rgb])); }
    else if (cls === 'fuel') { k.mat([0.06, 0.05, 0.045], K.wall, r.int(0, 9)).box(x, y, z, 0.66, 0.34, 0.56, 0.04); k.box(x * 0.8, y + 0.34, z + 0.05, 0.5, 0.26, 0.44, 0.04); }
    else if (cls === 'stuff') { if (s > 0) for (let i = 0; i < 2; i++) k.mat(i ? PALE : WOOD, K.leaf, r.int(0, 9)).box(0, y + i * 0.24, z, w * 0.92 - i * 0.2, 0.22, 0.5, 0.03); }
    else { drawBox(k, x, y, z, 0.6, 0.5, 0.52, r.pick([P.a, PALE, WOOD]), L, r.int(0, 9)); if (r.chance(0.6)) drawBox(k, x, y + 0.5, z, 0.44, 0.34, 0.42, r.pick([P.b, PALE]), L, r.int(0, 9)); }
  }
}
export const CART = { hw: 0.85, hl: 1.55, wheel: 0.68, axle: 0.98, /** Of the one seat, and the top of the hitch. */ seat: [0, 1.28, 1.28] as const, hitch: 2.9 };
/** A cart without its wheels. Canvas over the top for what must be kept dry, slats for the rest. */
export function cartKit(cls: Cls, seed: number, P: Paint): Kit {
  const k = new Kit(), r = new Rng(seed), { hw, hl } = CART, y = 0.86; k.mat(WOOD, K.leaf, 1).box(0, y - 0.1, 0, hw * 2, 0.1, hl * 2, 0.02); for (const s of [-1, 1]) k.mat(IRON, K.metal).bar([s * 0.5, y - 0.16, -hl], [s * 0.5, y - 0.16, hl], 0.1, 0.1);
  k.mat(IRON, K.metal, 1).rod([-0.95, CART.wheel, 0], [0.95, CART.wheel, 0], 0.05, 8);
  for (const s of [-1, 1]) { k.mat(P.a, K.leaf, 2); for (const h of [0.06, 0.3]) k.box(s * hw, y + h, -0.15, 0.05, 0.17, hl * 2 - 0.3, 0.015); k.mat(WOOD, K.leaf, 2); for (const z of [-hl + 0.08, -0.5, 0.5, hl - 0.38]) k.box(s * (hw + 0.02), y - 0.05, z, 0.07, 0.56, 0.07, 0.01); k.mat(P.c, K.leaf).ball(s * hw, y + 0.56, -hl + 0.08, 0.055, 7); }
  k.mat(P.a, K.leaf, 2).box(0, y + 0.06, -hl + 0.03, hw * 1.9, 0.42, 0.05, 0.015);
  // The seat across the front, with a rug on it, and two shafts to whatever is pulling.
  k.mat(WOOD, K.leaf, 4).box(0, y + 0.02, hl - 0.25, hw * 2, 0.34, 0.42, 0.02); k.mat(P.b, K.leaf).box(0, y + 0.36, hl - 0.25, 1.0, 0.06, 0.46, 0.03); k.mat(WOOD, K.leaf, 5).box(0, y - 0.2, hl + 0.16, hw * 1.7, 0.05, 0.36, 0.01);
  for (const s of [-1, 1]) k.mat(PALE, K.leaf, 3).rod([s * 0.5, y - 0.12, hl - 0.1], [s * 0.48, 1.06, hl + CART.hitch], 0.04, 7, 0.03, true);
  load(k, cls, r, P, hw * 2 - 0.15, hl * 2 - 0.75, y);
  if (cls === 'cloth' || cls === 'cure' || cls === 'fine' || cls === 'food' || cls === 'tool') {
    const w = hw + 0.03, z0 = -hl + 0.06, z1 = hl - 0.55, top = 1.05, at = (u: number, v: number): [number, number, number] => { const a = (u - 0.5) * 3.1, sag = Math.sin(v * Math.PI * 3) ** 2 * 0.05; return [Math.sin(a) * w, y + 0.46 + Math.max(0, Math.cos(a)) * (top - sag), z0 + (z1 - z0) * v]; };
    for (let i = 0; i < 6; i++) { k.mat(i % 2 ? SKIN : P.a, K.leaf, 6); cloth(k, 9, 2, (u, v) => at(u, (i + v) / 6)); k.mat(i % 2 ? SKIN : P.a, K.leaf, 6); cloth(k, 9, 2, (u, v) => { const q = at(1 - u, (i + v) / 6); q[1] -= 0.012; return q; }); }
    k.mat(WOOD, K.leaf); for (const v of [0, 0.34, 0.67, 1]) { let p = at(0, v); for (let i = 1; i <= 8; i++) { const q = at(i / 8, v); k.rod(p, q, 0.022, 5); p = q; } }
  }
  // A lamp on a hook, for the last part of the day.
  k.mat(IRON).rod([-hw, y + 0.4, hl - 0.1], [-hw - 0.06, y + 1.0, hl - 0.02], 0.02, 5); k.glow([1, 0.62, 0.26], 2.2).box(-hw - 0.06, y + 0.78, hl - 0.02, 0.1, 0.15, 0.1, 0.02); return k;
}
export function wheelKit(P: Paint): Kit { const k = new Kit(), R = CART.wheel; k.at(0, 0, 0, () => { k.mat(WOOD, K.leaf, 1).lathe([[R - 0.09, -0.045], [R - 0.01, -0.045], [R - 0.01, 0.045], [R - 0.09, 0.045], [R - 0.09, -0.045]], 20, { crease: 0.3 }); k.mat(IRON, K.metal).lathe([[R - 0.01, -0.05], [R, -0.05], [R, 0.05], [R - 0.01, 0.05]], 20, { crease: 0.3 }); k.mat(P.c, K.leaf, 1).lathe([[0, -0.1], [0.11, -0.08], [0.11, 0.08], [0, 0.1]], 10, { crease: 0.3 }); k.mat(P.a, K.leaf, 2); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.rod([Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], [Math.cos(a) * (R - 0.07), 0, Math.sin(a) * (R - 0.07)], 0.026, 5); } }, 0, 0, Math.PI / 2); return k; }

/** What a hauler runs on: a fat tyre with lugs, a dished rim and a cap. The same size as the cart's, as both are scaled from it. */
export function tyreKit(): Kit { const k = new Kit(), R = CART.wheel; k.at(0, 0, 0, () => { k.mat([0.035, 0.034, 0.032], K.radiator, 1).lathe([[R * 0.56, -0.1], [R * 0.9, -0.11], [R * 0.985, -0.07], [R * 0.985, 0.07], [R * 0.9, 0.11], [R * 0.56, 0.1]], 22, { crease: 0.5 }); k.mat([0.32, 0.31, 0.29], K.metal, 1).lathe([[0, -0.1], [R * 0.2, -0.1], [R * 0.3, -0.05], [R * 0.57, -0.08], [R * 0.57, 0.08], [R * 0.3, 0.05], [R * 0.2, 0.1], [0, 0.1]], 16, { crease: 0.4 }); k.mat([0.03, 0.03, 0.028], K.radiator); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, s = i % 2 ? 0.05 : -0.05; k.rod([Math.cos(a) * R * 0.97, s - 0.045, Math.sin(a) * R * 0.97], [Math.cos(a + 0.1) * R * 0.97, s + 0.045, Math.sin(a + 0.1) * R * 0.97], 0.035, 4); } }, 0, 0, Math.PI / 2); return k; }

/** Something to pull a load where nothing that walks will do it: a low engine on tracks, with a stack and a lamp. */
export function muleKit(P: Paint): Kit {
  const k = new Kit(); for (const s of [-1, 1]) { k.mat([0.05, 0.05, 0.05], K.radiator, 1).loft([0, 1].map((i): [number, number, number][] => Array.from({ length: 14 }, (_, j) => { const a = (j / 14) * TAU, c = Math.cos(a), q = Math.sin(a); return [s * (0.42 + i * 0.3), 0.33 + q * 0.31, (Math.abs(c) < 0.3 ? c * 1.9 : Math.sign(c) * 0.52 + c * 0.3) * 1.1]; })), { crease: 0.6, caps: true }); for (const z of [-0.55, 0, 0.55]) k.mat(IRON, K.metal).at(s * 0.74, 0.33, z, () => k.lathe([[0, -0.03], [0.2, -0.02], [0.2, 0.02], [0, 0.04]], 9), 0, 0, Math.PI / 2); }
  k.mat(P.a, K.hull, 2).box(0, 0.42, 0.05, 0.8, 0.52, 1.5, 0.08); k.mat(P.b, K.hull).box(0, 0.94, -0.35, 0.66, 0.26, 0.7, 0.06); k.mat([0.05, 0.05, 0.05], K.radiator).box(0, 0.5, 0.79, 0.62, 0.36, 0.05); k.mat(IRON, K.metal).rod([0.24, 0.9, 0.4], [0.24, 1.55, 0.34], 0.06, 8); k.mat(IRON, K.metal).rod([0, 0.5, -0.7], [0, 0.72, -1.5], 0.04, 6); k.glow([1, 0.85, 0.6], 4).box(-0.2, 1.0, 0.75, 0.2, 0.16, 0.06, 0.02); k.glow([1, 0.1, 0.05], 2).box(0.2, 1.2, -0.68, 0.08, 0.06, 0.04); return k;
}

export const AIRSHIP = { /** Under the keel of the gondola to where one stands. */ deck: 0.35, keel: -0.5, half: 5, rail: 1.55, lift: 9.4, R: 5.6, L: 21 };
/** A bag of something light with a boat hung under it. The deck is at nought, or near it. Stripes say whose. */
export function airshipKit(seed: number, P: Paint, cls: Cls): Kit {
  const k = new Kit(), r = new Rng(seed), A = AIRSHIP, N = 16, M = 13, fat = (t: number) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.8))), 0.62); k.fine = 1.6;
  const at = (i: number, j: number): [number, number, number] => { const t = i / M, a = ((j + 0.5) / N) * TAU, R = A.R * fat(Math.min(0.985, Math.max(0.012, t))) * (1 + 0.018 * Math.cos(a * N)); return [Math.sin(a) * R, A.lift + Math.cos(a) * R * 0.94, A.L * (0.5 - t) * 2 * 0.98]; };
  // Gores, alternately painted, with a broad band round the middle.
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const band = i === 4 || i === 8; k.mat(band ? P.b : j % 4 < 2 ? P.a : SKIN, K.leaf, 7); const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); k.quad(a, b, c, d); }
  k.fine = 1; for (let j = 0; j < N; j += 2) { let p = at(1, j + 0); for (let i = 2; i < M; i++) { const q = at(i, j); k.mat(ROPE, K.leaf).rod(p, q, 0.05, 4); p = q; } } k.mat(IRON, K.metal).at(0, A.lift, A.L * 0.97, () => k.ball(0, 0, 0, 0.7, 12)); 
  for (const [x, y, rz] of [[0, 1, 0], [1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2], [0, -1, Math.PI]] as const) { void y; void x; k.at(0, A.lift, -A.L * 0.78, () => { k.mat(P.b, K.leaf, 3); k.box(0, 1.6, 0, 0.14, 4.1, 5.2, 0.05); k.mat(P.c, K.leaf, 3).box(0, 2, -3.1, 0.12, 3.5, 1.1, 0.04); }, 0, 0, rz); }
  // The boat. Clinker-built by people who had only ever built boats.
  const hull = (z: number) => 1.55 * Math.pow(Math.max(0.02, 1 - Math.pow(Math.abs(z) / (A.half + 0.35), 3)), 0.6), rings = Array.from({ length: 13 }, (_, i) => { const z = -A.half - 0.2 + (i / 12) * (A.half * 2 + 0.6), w = hull(z), up = Math.max(0, Math.abs(z) - 3) * 0.16; return [[-w, 1.3 + up, z], [-w * 1.04, 0.5 + up * 0.6, z], [-w * 0.72, -0.35 + up, z], [0, A.keel + up * 1.5, z], [w * 0.72, -0.35 + up, z], [w * 1.04, 0.5 + up * 0.6, z], [w, 1.3 + up, z], [w - 0.1, 1.3 + up, z], [w * 0.9, 0.3, z], [-w * 0.9, 0.3, z], [-w + 0.1, 1.3 + up, z]] as [number, number, number][]; });
  k.mat(WOOD, K.leaf, 5).loft(rings, { crease: 0.5, caps: true }); k.mat(P.a, K.leaf, 2); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const a = rings[i]![s < 0 ? 0 : 6]!, b = rings[i + 1]![s < 0 ? 0 : 6]!; k.bar([a[0], a[1] + 0.03, a[2]], [b[0], b[1] + 0.03, b[2]], 0.15, 0.12); }
  k.mat(PALE, K.deck, 2).box(0, 0.27, 0, 2.6, 0.08, A.half * 1.7, 0.01); k.at(0, 0.35, -1.9, () => load(k, cls, r, P, 2.1, 3.2, 0));
  k.mat(WOOD, K.leaf, 1).box(0, 0.35, 3.3, 0.7, 0.8, 0.4, 0.03); k.mat(IRON, K.metal).at(0, 1.45, 3.05, () => k.lathe([[0.3, -0.03], [0.34, 0], [0.3, 0.03]], 14), 0, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; k.rod([Math.cos(a) * 0.4, 1.45 + Math.sin(a) * 0.4, 3.05], [-Math.cos(a) * 0.4, 1.45 - Math.sin(a) * 0.4, 3.05], 0.022, 5); }
  for (const s of [-1, 1]) { for (const z of [-4.2, -1.4, 1.4, 4.2]) k.mat(ROPE, K.leaf).rod([s * hull(z) * 0.98, 1.4, z], [s * 2.6, A.lift - A.R * 0.84 * fat(0.5 - z / A.L / 2), z * 1.25], 0.035, 4); k.mat(IRON, K.metal, 1).rod([s * 1.4, 0.9, -3.6], [s * 2.9, 1.2, -3.7], 0.09, 7); k.mat(P.b, K.hull, 2).at(s * 3.1, 1.2, -3.7, () => k.lathe([[0, -0.9], [0.3, -0.7], [0.38, 0], [0.25, 0.7], [0, 0.85]], 12), 0, Math.PI / 2); k.mat(PALE, K.leaf).at(s * 3.1, 1.2, -4.7, () => { for (let i = 0; i < 3; i++) k.at(0, 0, 0, () => k.box(0, 0.1, 0, 0.2, 1.25, 0.05, 0.02), 0, 0, (i / 3) * TAU); }); k.glow([1, 0.66, 0.3], 3).box(s * 1.35, 1.75, 4.1, 0.16, 0.24, 0.16, 0.03); k.mat(IRON).rod([s * 1.35, 1.35, 4.1], [s * 1.35, 1.75, 4.1], 0.025, 5); }
  // Pennants, and the ladder nobody rolls up.
  k.mat(P.c, K.leaf, 1); cloth(k, 5, 2, (u, v) => [0.02 + Math.sin(u * 5) * 0.16, 2.9 - v * 0.45 * (1 - u), -5.3 - u * 2.1]); cloth(k, 5, 2, (u, v) => [0.0 + Math.sin(u * 5) * 0.16, 2.45 + v * 0.45 * (1 - u), -5.3 - u * 2.1]); k.mat(IRON).rod([0, 1.2, -5.2], [0, 3, -5.3], 0.03, 5); return k;
}

/** What tells one the way: three sorts, and a world has one of them. */
export function markKit(sort: number, P: Paint, rock: Rgb): Kit {
  const k = new Kit(), r = new Rng(77 + sort); const flag = (x: number, y: number, z: number, c: Rgb, l: number, h: number) => { k.mat(c, K.leaf, 2); cloth(k, 5, 2, (u, v) => [x + u * l, y - v * h * (1 - u * 0.5) - u * 0.1, z + Math.sin(u * 4.5) * 0.09]); cloth(k, 5, 2, (u, v) => [x + (1 - u) * l, y - v * h * (1 - (1 - u) * 0.5) - (1 - u) * 0.1, z + Math.sin((1 - u) * 4.5) * 0.09 - 0.008]); };
  if (sort === 0) { let y = -0.2; for (let i = 0; i < 6; i++) { const w = 0.62 - i * 0.085; k.mat([rock[0] * r.range(0.8, 1.2), rock[1] * r.range(0.8, 1.15), rock[2] * r.range(0.8, 1.15)], K.leaf, i).at(r.range(-0.05, 0.05), y + w * 0.28, r.range(-0.05, 0.05), () => k.ball(0, 0, 0, w, 9, w * 0.42), r.range(0, 6), r.range(-0.1, 0.1)); y += w * 0.6; } k.mat(WOOD, K.leaf).rod([0, 0.8, 0], [0.1, 3, 0], 0.045, 6, 0.03, true); flag(0.1, 2.95, 0, P.a, 0.95, 0.42); flag(0.09, 2.55, 0, P.b, 0.75, 0.32); }
  if (sort === 1) { k.mat(rock, K.leaf, 3).loft([[-0.4, 0.42, 0.28], [0.4, 0.4, 0.26], [1.3, 0.32, 0.2], [2, 0.16, 0.12], [2.2, 0.03, 0.03]].map(([y, w, d]) => Array.from({ length: 9 }, (_, j): [number, number, number] => { const a = -(j / 9) * TAU; return [Math.cos(a) * w! * (1 + 0.1 * Math.sin(j * 5)) + y! * 0.06, y!, Math.sin(a) * d!]; })), { crease: 0.5, caps: true }); k.mat(P.a, K.leaf, 1).box(0.05, 1.02, 0, 0.72, 0.16, 0.5, 0.05); k.mat(P.c, K.leaf, 1).box(0.07, 1.24, 0, 0.66, 0.07, 0.45, 0.03); flag(0.35, 1.3, 0.1, P.b, 0.6, 0.3); }
  if (sort === 2) { for (const s of [-1, 1]) { k.mat([0.5, 0.46, 0.38], K.leaf, 2); let p: [number, number, number] = [s * 0.62, -0.3, 0]; for (let i = 1; i <= 6; i++) { const a = (i / 6) * 1.35, q: [number, number, number] = [s * 0.62 * Math.cos(a) + s * 0.1 * Math.sin(a * 2), -0.3 + 2.7 * Math.sin(a), 0]; k.rod(p, q, 0.1 - i * 0.011, 7); p = q; } } k.mat(ROPE, K.leaf).rod([-0.34, 1.9, 0], [0.34, 1.9, 0], 0.015, 4); for (let i = 0; i < 4; i++) { k.mat([P.a, P.b, P.c, P.a][i]!, K.leaf, 2); const x = -0.26 + i * 0.17; cloth(k, 2, 4, (u, v) => [x + u * 0.13, 1.88 - v * 0.55, Math.sin(v * 3 + i) * 0.06]); cloth(k, 2, 4, (u, v) => [x + (1 - u) * 0.13, 1.88 - v * 0.55, Math.sin(v * 3 + i) * 0.06 - 0.008]); } }
  k.mat(IRON).rod([sort === 0 ? 0.03 : 0, sort === 2 ? 2.0 : 1.55, -0.1], [0, sort === 2 ? 2.28 : 1.85, -0.28], 0.015, 4); k.glow([1, 0.64, 0.28], 2.5).box(0, sort === 2 ? 2.02 : 1.6, -0.3, 0.11, 0.17, 0.11, 0.02); return k;
}
/** Where its lamp is, over the ground. */
export const MARK_LAMP = [1.68, 1.68, 2.1] as const;

/** The yard at the end of a track, seen from it with the track along z and the yard at +x: a rail to tie things to, water, a roof on poles, a board, and somebody’s crates. Boxes to bump into come back. */
export function yardKit(seed: number, P: Paint, air: boolean, mast: boolean, cls: Cls): { k: Kit; boxes: { x: number; z: number; hx: number; hz: number; h: number }[]; lamps: [number, number, number][]; board: [number, number, number] } {
  const k = new Kit(), r = new Rng(seed), L = plain(seed), boxes: { x: number; z: number; hx: number; hz: number; h: number }[] = [], lamps: [number, number, number][] = [], lamp = (x: number, y: number, z: number) => { k.glow([1, 0.66, 0.3], 3).box(x, y, z, 0.16, 0.22, 0.16, 0.03); k.mat(IRON).box(x, y + 0.22, z, 0.22, 0.04, 0.22, 0.02); lamps.push([x, y + 0.1, z]); };
  // The rail and the trough.
  for (const z of [-3, 0, 3]) { k.mat(WOOD, K.leaf, 2).box(4.2, -0.3, z - 4.5, 0.16, 1.45, 0.16, 0.02); k.mat(P.c, K.leaf).ball(4.2, 1.2, z - 4.5, 0.1, 8); } k.mat(WOOD, K.leaf, 3).rod([4.2, 0.98, -7.8], [4.2, 0.98, -1.2], 0.06, 7, 0.06, true); boxes.push({ x: 4.2, z: -4.5, hx: 0.15, hz: 3.3, h: 1.1 });
  if (air) { k.mat(L.rock, K.wall, 2).box(5.3, -0.2, -4.5, 0.9, 0.24, 3.2, 0.04); for (const [x, w, z, d] of [[4.9, 0.12, -4.5, 3.2], [5.7, 0.12, -4.5, 3.2], [5.3, 0.9, -6.05, 0.12], [5.3, 0.9, -2.95, 0.12]] as const) k.box(x, 0, z, w, 0.62, d, 0.03); k.mat([0.03, 0.07, 0.08], K.glass).box(5.3, 0.46, -4.5, 0.72, 0.03, 3); boxes.push({ x: 5.3, z: -4.5, hx: 0.5, hz: 1.65, h: 0.62 }); }
  // A roof, for those waiting, and their goods.
  const X = 7.4, Z = 3, w = 2.3, d = 2.1; for (const s of [-1, 1]) for (const t of [-1, 1]) { k.mat(WOOD, K.leaf, 4).rod([X + s * w, -0.3, Z + t * d], [X + s * w, s < 0 ? 2.5 : 3.1, Z + t * d], 0.08, 7, 0.07); boxes.push({ x: X + s * w, z: Z + t * d, hx: 0.1, hz: 0.1, h: 2.5 }); }
  for (let i = 0; i < 6; i++) { const at = (u: number, v: number, o: number): [number, number, number] => { const q = (i + v) / 6; return [X - w - 0.5 + u * (w * 2 + 0.9), 2.5 + u * 0.68 - Math.sin(u * Math.PI) * 0.16 + o, Z - d - 0.35 + q * (d * 2 + 0.7)]; }; k.mat(i % 2 ? P.b : P.a, K.leaf, 5); cloth(k, 5, 2, (u, v) => at(u, 1 - v, 0)); cloth(k, 5, 2, (u, v) => at(u, v, -0.02)); cloth(k, 2, 2, (u, v) => { const p = at(0, u, 0); p[1] -= v * (0.22 + 0.08 * Math.sin(u * Math.PI)); return p; }); cloth(k, 2, 2, (u, v) => { const p = at(0, 1 - u, 0); p[1] -= v * (0.22 + 0.08 * Math.sin(u * Math.PI)); p[0] += 0.015; return p; }); }
  k.at(X + 0.9, 0, Z, () => load(k, cls, r, P, 1.9, 3.4, 0), 0); boxes.push({ x: X + 0.9, z: Z, hx: 0.95, hz: 1.6, h: 0.9 }); k.mat(PALE, K.leaf, 1).box(X - 1.5, 0.42, Z + 0.3, 0.5, 0.07, 2.2, 0.02); for (const z of [-0.7, 1.3]) k.box(X - 1.5, -0.1, Z + z, 0.4, 0.52, 0.08, 0.01); boxes.push({ x: X - 1.5, z: Z + 0.3, hx: 0.28, hz: 1.1, h: 0.46 }); lamp(X - w, 2.2, Z - d + 0.2);
  // The board: what is due, in chalk, and a post with the colours of the place.
  const bx = 3.9, bz = 1.1; for (const t of [-0.75, 0.75]) k.mat(WOOD, K.leaf, 5).box(bx, -0.3, bz + t, 0.1, 2.4, 0.1, 0.02); k.mat([0.025, 0.035, 0.03], K.leaf).box(bx, 0.95, bz, 0.06, 0.95, 1.42, 0.01); k.mat(P.a, K.leaf, 1).box(bx, 1.92, bz, 0.34, 0.09, 1.8, 0.03); k.mat([0.5, 0.48, 0.42]); for (let i = 0; i < 5; i++) k.box(bx - 0.034, 1.72 - i * 0.16, bz - 0.5 + r.range(0.1, 0.3), 0.004, 0.035, r.range(0.3, 0.75)); for (let i = 0; i < 4; i++) k.box(bx - 0.034, 1.72 - i * 0.16, bz + 0.52, 0.004, 0.035, 0.16); boxes.push({ x: bx, z: bz, hx: 0.1, hz: 0.82, h: 2 });
  k.mat(WOOD, K.leaf, 6).rod([3.9, -0.3, -9.2], [3.9, 5.4, -9.2], 0.1, 8, 0.06, true); boxes.push({ x: 3.9, z: -9.2, hx: 0.12, hz: 0.12, h: 5 }); for (let i = 0; i < 3; i++) { const c = [P.a, P.b, P.c][i]!; for (const o of [0, -0.01]) { k.mat(c, K.leaf, 3); cloth(k, 6, 2, (u, v) => { const q = o ? 1 - u : u; return [3.95 + q * 1.7, 5.3 - i * 0.42 - v * 0.38 * (1 - q * 0.45) - q * 0.15, -9.2 + Math.sin(q * 5 + i) * 0.14 + o]; }); } } lamp(3.9, 2.5, -9.02);
  drawBarrel(k, 9.2, 0, -0.9, [0.3, 0.16, 0.08], 1); drawBarrel(k, 9.5, 0, -1.6, [0.1, 0.17, 0.2], 2); boxes.push({ x: 9.35, z: -1.25, hx: 0.5, hz: 0.7, h: 0.9 });
  // Where the flying ones tie up.
  if (mast) { const H = 15; for (const s of [0, 1, 2]) { const a = (s / 3) * TAU, a2 = ((s + 1) / 3) * TAU, p = (y: number, q: number): [number, number, number] => { const R = 1.9 * (1 - y / H) + 0.35; return [13 + Math.cos(q) * R, y, -3 + Math.sin(q) * R]; }; k.mat(IRON, K.metal, 1).rod([p(0, a)[0], -0.5, p(0, a)[2]], p(H, a), 0.1, 6); for (let y = 0; y < H - 1; y += 2.4) { k.rod(p(y, a), p(y + 2.4, a2), 0.045, 5); k.rod(p(y, a), p(y, a2), 0.045, 5); } } k.mat(PALE, K.deck).box(13, H - 0.1, -3, 2.4, 0.12, 2.4, 0.03); k.mat(P.a, K.metal).box(13, H, -3, 0.5, 0.9, 0.5, 0.05); k.glow([1, 0.3, 0.15], 6).ball(13, H + 1.05, -3, 0.16, 8); lamps.push([13, H + 1.05, -3]); boxes.push({ x: 13, z: -3, hx: 1.5, hz: 1.5, h: 2.2 }); }
  return { k, boxes, lamps, board: [bx - 0.2, 1.3, bz] };
}
