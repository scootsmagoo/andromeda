import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import type { Works } from './office-kit';

/** Lost things, in metres, standing on the ground at the origin unless they never stood on anything. */
type P3 = readonly [number, number, number];
const BRASS: Rgb = [0.62, 0.42, 0.15], DARK: Rgb = [0.035, 0.03, 0.032], WOOD: Rgb = [0.2, 0.09, 0.035], CREAM: Rgb = [0.62, 0.55, 0.42], RED: Rgb = [0.46, 0.05, 0.035], WARM: Rgb = [1, 0.72, 0.36], IRON: Rgb = [0.06, 0.065, 0.07];

export type Prop = 'umbrella' | 'shoe' | 'key' | 'teapot' | 'watch' | 'case' | 'piano' | 'lighthouse' | 'carousel' | 'moon' | 'ship' | 'engine' | 'coach' | 'chair' | 'lamp' | 'hat' | 'horn' | 'bear' | 'book' | 'bell';
/** About how far each reaches, metres, so that they can all be made the same size. */
export const REACH: Record<Prop, number> = { umbrella: 1.1, shoe: 0.32, key: 0.2, teapot: 0.34, watch: 0.13, case: 0.8, piano: 2.4, lighthouse: 34, carousel: 14, moon: 2, ship: 30, engine: 11, coach: 13, chair: 1, lamp: 1.8, hat: 0.36, horn: 0.9, bear: 0.6, book: 0.3, bell: 0.5 };

export const PROPS: Record<Prop, (w: Works, c?: Rgb) => void> = {
  umbrella(w, c = [0.05, 0.12, 0.09]) {
    // Eight ribs, and cloth that sags between them.
    const N = 48, R = 0.56; w.ink('cloth', c).sheet(N, 7, (i, j) => { const a = (i / N) * TAU, u = j / 7, sag = 1 - 0.13 * u * Math.abs(Math.sin(a * 4)), r = R * Math.sin(u * 1.35) / Math.sin(1.35) * sag; return [Math.cos(a) * r, 0.92 - 0.3 * u * u - 0.05 * u * Math.abs(Math.sin(a * 4)), Math.sin(a) * r]; }, () => false, true);
    w.ink('brass', BRASS).rod([0, 0.9, 0], [0, 1.02, 0], 0.012, 0.003, 6); w.ink('wood', WOOD).rod([0, 0.1, 0], [0, 0.92, 0], 0.011, 0.011, 6);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI, b = ((i + 1) / 9) * Math.PI; w.rod([0.06 - Math.cos(a) * 0.06, 0.1 - Math.sin(a) * 0.075, 0], [0.06 - Math.cos(b) * 0.06, 0.1 - Math.sin(b) * 0.075, 0], 0.016, 0.016, 6); }
    w.ink('brass', BRASS); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; w.rod([0, 0.62, 0], [Math.cos(a) * 0.3, 0.8, Math.sin(a) * 0.3], 0.004, 0.004, 4, false); }
  },
  shoe(w, c = [0.16, 0.055, 0.025]) {
    // Heel at -z.
    const N = 20; w.ink('wood', c).sheet(N, 6, (i, j) => { const a = (i / N) * TAU, z = Math.sin(a), x = Math.cos(a), u = j / 6, toe = Math.max(0, z), top = 0.035 + u * (toe > 0.05 ? 0.085 - 0.05 * toe : 0.12), in2 = 1 - (u ** 3) * (toe > 0.05 ? 0.55 * toe + 0.35 : 0.3); return [x * (0.05 - 0.012 * (z < 0 ? 1 : 0) + 0.006 * toe) * in2, top, z * 0.15 * (z > 0 ? 1 - 0.62 * u * u : 1 - 0.12 * u)]; });
    w.ink('cloth', DARK).at(0, 0, 0, () => w.lathe([[0.001, 0.034], [0.052, 0.034], [0.054, 0.018], [0.05, 0.016]], 18), 0, 0, 0); w.box(0, 0, -0.105, 0.075, 0.03, 0.07); w.box(0, 0.012, 0.03, 0.09, 0.02, 0.2);
    w.ink('cloth', CREAM); for (let i = 0; i < 4; i++) w.bar([-0.022, 0.135 - i * 0.011, 0.0 + i * 0.022], [0.022, 0.135 - i * 0.011, 0.004 + i * 0.022], 0.006); w.rod([0.02, 0.137, 0], [0.055, 0.08, 0.03], 0.003, 0.003, 4); w.rod([-0.02, 0.137, 0], [-0.058, 0.09, 0.025], 0.003, 0.003, 4);
  },
  key(w, c = BRASS) {
    w.ink('brass', c); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, b = ((i + 1) / 18) * TAU, r = (q: number) => 0.032 + 0.006 * Math.cos(q * 3); w.rod([Math.cos(a) * r(a), 0.155 + Math.sin(a) * r(a), 0], [Math.cos(b) * r(b), 0.155 + Math.sin(b) * r(b), 0], 0.006, 0.006, 6); }
    w.rod([0, 0.0, 0], [0, 0.124, 0], 0.007, 0.007, 8); w.lathe([[0.007, 0.112], [0.013, 0.116], [0.007, 0.121]], 10); w.lathe([[0.007, 0.102], [0.011, 0.105], [0.007, 0.108]], 10);
    w.box(0.022, 0.004, 0, 0.032, 0.012, 0.008); w.box(0.018, 0.02, 0, 0.024, 0.012, 0.008); w.box(0.024, 0.034, 0, 0.036, 0.008, 0.008); w.box(0.034, 0.004, 0, 0.007, 0.036, 0.008);
  },
  teapot(w, c = [0.12, 0.22, 0.28]) {
    w.ink('paper', c).lathe([[0.001, 0], [0.07, 0], [0.075, 0.012], [0.11, 0.05], [0.122, 0.095], [0.108, 0.14], [0.07, 0.168], [0.062, 0.172], [0.066, 0.178], [0.05, 0.19], [0.014, 0.202], [0.012, 0.21], [0.02, 0.222], [0.001, 0.234]], 24);
    for (let i = 0; i < 6; i++) { const f = (t: number): P3 => [0.1 + t * 0.11, 0.07 + t * t * 0.12, 0]; w.rod(f(i / 6), f((i + 1) / 6), 0.026 - i * 0.0028, 0.024 - i * 0.0028, 8); }
    for (let i = 0; i < 8; i++) { const f = (t: number): P3 => [-0.1 - Math.sin(t * Math.PI) * 0.075, 0.055 + t * 0.09, 0]; w.rod(f(i / 8), f((i + 1) / 8), 0.01, 0.01, 6); }
    w.ink('brass', BRASS).lathe([[0.1235, 0.088], [0.1245, 0.095], [0.1235, 0.102]], 24);
  },
  watch(w, c = BRASS) {
    w.at(0, 0.05, 0, () => { w.ink('brass', c).lathe([[0.001, -0.008], [0.04, -0.007], [0.047, 0], [0.043, 0.007], [0.04, 0.007]], 28); w.ink('paper', [0.75, 0.7, 0.58]).lathe([[0.001, 0.005], [0.041, 0.005]], 28); w.ink('paper', DARK); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; w.at(Math.cos(a) * 0.034, 0.0055, Math.sin(a) * 0.034, () => w.box(0, 0, 0, i % 3 ? 0.004 : 0.008, 0.0008, 0.002), -a); } w.bar([0, 0.0062, 0], [0.018, 0.0062, -0.012], 0.002, 0.0008); w.bar([0, 0.0068, 0], [-0.006, 0.0068, -0.031], 0.0015, 0.0008); }, 0, Math.PI / 2);
    w.ink('brass', c).rod([0, 0.097, 0], [0, 0.106, 0], 0.006, 0.006, 8); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU; w.rod([Math.cos(a) * 0.011, 0.115 + Math.sin(a) * 0.011, 0], [Math.cos(b) * 0.011, 0.115 + Math.sin(b) * 0.011, 0], 0.002, 0.002, 5); }
  },
  case(w, c = [0.24, 0.11, 0.045]) {
    w.ink('cloth', c).box(0, 0, 0, 0.72, 0.46, 0.2); w.ink('wood', [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5]); for (const x of [-0.24, 0.24]) w.box(x, -0.004, 0, 0.045, 0.468, 0.212); w.ink('brass', BRASS); for (const x of [-1, 1]) for (const y of [0, 0.4]) for (const z of [-1, 1]) w.box(x * 0.335, y - 0.003, z * 0.082, 0.06, 0.066, 0.044); w.box(-0.24, 0.3, 0.108, 0.06, 0.04, 0.01); w.box(0.24, 0.3, 0.108, 0.06, 0.04, 0.01);
    w.ink('wood', DARK).bar([-0.09, 0.46, 0], [-0.07, 0.505, 0], 0.02); w.bar([0.09, 0.46, 0], [0.07, 0.505, 0], 0.02); w.bar([-0.075, 0.505, 0], [0.075, 0.505, 0], 0.024); w.ink('paper', CREAM).box(0.05, 0.2, 0.102, 0.13, 0.08, 0.004); w.ink('paper', RED).box(-0.08, 0.12, 0.102, 0.08, 0.08, 0.004);
  },
  piano(w, c = [0.022, 0.018, 0.018]) {
    // A grand one, lid up. Keys at +z.
    const edge = (t: number): [number, number] => { const a = t * TAU; if (t < 0.25) return [0.75, 0.72 - t * 4 * 1.0]; if (t < 0.5) { const u = (t - 0.25) * 4; return [0.75 - u * 1.05, -0.28 - Math.sin(u * 1.7) * 0.95]; } if (t < 0.75) { const u = (t - 0.5) * 4; return [-0.3 - Math.sin(u * 1.57) * 0.45, -1.22 + u * u * 0.6]; } void a; return [-0.75, -0.62 + (t - 0.75) * 4 * 1.34]; }, N = 32;
    w.ink('wood', c).sheet(N, 1, (i, j) => { const [x, z] = edge(i / N); return [x, 0.62 + j * 0.3, z]; }, () => false, true); const flat = (y: number, lift = 0) => w.sheet(N, 1, (i, j) => { const [x, z] = edge(i / N), k = 1 - j; return [x * k, y + lift * (0.75 - x * k), z * k - 0.2 * (1 - k)]; }); flat(0.64); flat(0.86); w.at(0, 0, 0, () => flat(0.95, 0.85)); w.box(0, 0.62, 0.72, 1.5, 0.12, 0.3);
    w.ink('paper', [0.82, 0.78, 0.66]).box(0, 0.74, 0.76, 1.3, 0.02, 0.17); w.ink('paper', DARK); for (let i = 0; i < 26; i++) if (i % 7 !== 2 && i % 7 !== 6) w.box(-0.6 + i * 0.048, 0.76, 0.72, 0.02, 0.014, 0.1); w.ink('brass', BRASS).box(-0.15, 0.862, -0.2, 0.9, 0.01, 1.1);
    w.ink('wood', c); for (const [x, z] of [[-0.6, 0.6], [0.6, 0.6], [0, -1]] as const) { w.rod([x, 0.06, z], [x, 0.62, z], 0.045, 0.07, 10); w.ink('brass', BRASS).ball(x, 0.035, z, 0.035, 8); w.ink('wood', c); } w.bar([-0.72, 0.92, -0.1], [-0.35, 1.8, -0.15], 0.03);
  },
  lighthouse(w, c = [0.66, 0.6, 0.5]) {
    w.ink('floor', [0.09, 0.085, 0.08]).lathe([[7.5, -4.5], [6.5, -1.5], [5.2, 0], [0.01, 0.1]], 11); for (let i = 0; i < 6; i++) { const y = i * 3.6, r = (h: number) => 3.6 - h * 0.075; w.ink('plaster', i % 2 ? RED : c).lathe([[r(y), y], [r(y + 1.8), y + 1.8], [r(y + 3.6), y + 3.6]], 28); }
    w.ink('wood', IRON).lathe([[2, 21.6], [3.1, 21.9], [3.1, 22.2], [0.1, 22.2]], 28); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; w.rod([Math.cos(a) * 3, 22.2, Math.sin(a) * 3], [Math.cos(a) * 3, 23.3, Math.sin(a) * 3], 0.05, 0.05, 5, false); } w.lathe([[2.95, 23.25], [3.05, 23.3], [2.95, 23.36]], 28);
    w.ink('lamp', [1.2, 0.85, 0.42]).lathe([[1.55, 22.3], [1.65, 23.7], [1.55, 25.1]], 20); w.ink('brass', BRASS); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; w.rod([Math.cos(a) * 1.72, 22.2, Math.sin(a) * 1.72], [Math.cos(a) * 1.72, 25.2, Math.sin(a) * 1.72], 0.07, 0.07, 5, false); } w.ink('wood', [0.08, 0.16, 0.12]).lathe([[2.1, 25.1], [1.9, 25.4], [0.9, 26.5], [0.16, 27], [0.14, 28.4], [0.01, 28.6]], 20);
    w.ink('lamp', [0.7, 0.45, 0.18]); for (const [y, a] of [[5, 0.2], [9.5, 1.9], [13.6, 3.6], [17.4, 5]] as const) w.at(Math.cos(a) * (3.55 - y * 0.075), y, Math.sin(a) * (3.55 - y * 0.075), () => w.box(0, 0, 0, 0.18, 1.1, 0.65), -a); w.ink('wood', WOOD).at(3.5, 0, 0, () => w.box(0, 0, 0, 0.3, 2.3, 1.3));
  },
  carousel(w) {
    w.ink('wood', [0.28, 0.05, 0.045]).lathe([[6.2, 0], [6.3, 0.35], [6, 0.5], [0.1, 0.5]], 36); const N = 48; w.ink('cloth', [0.5, 0.07, 0.05]);
    for (let i = 0; i < 16; i++) { w.ink('cloth', i % 2 ? [0.62, 0.55, 0.4] : [0.42, 0.045, 0.04]).lathe([[6.4, 4.6], [3.4, 6.1], [0.5, 7.6], [0.05, 8]], 3, (i / 16) * TAU, ((i + 1) / 16) * TAU); w.sheet(3, 1, (a, b) => { const q = ((i + a / 3) / 16) * TAU; return [Math.cos(q) * 6.42, 4.62 - b * (0.55 + 0.25 * Math.sin((a / 3) * Math.PI)), Math.sin(q) * 6.42]; }); } void N;
    w.ink('brass', BRASS).lathe([[0.9, 0.5], [0.7, 1], [0.7, 4.4], [1.1, 4.7]], 16); w.ball(0, 8.2, 0, 0.3); w.ink('lamp', [1, 0.7, 0.34]); for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; w.ball(Math.cos(a) * 6.5, 4.72, Math.sin(a) * 6.5, 0.12, 6); }
    const coats: Rgb[] = [[0.62, 0.56, 0.45], [0.16, 0.08, 0.05], [0.09, 0.1, 0.13], [0.5, 0.35, 0.16]];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = i % 2 ? 5 : 3.5, y = 1.2 + 0.5 * Math.sin(i * 2.3); w.ink('brass', BRASS).rod([Math.cos(a) * r, 0.5, Math.sin(a) * r], [Math.cos(a) * r, 4.9, Math.sin(a) * r], 0.045, 0.045, 6, false); w.at(Math.cos(a) * r, y, Math.sin(a) * r, () => horse(w, coats[i % 4]!), -a - Math.PI / 2 + Math.PI); }
  },
  moon(w, c = [0.46, 0.47, 0.5]) {
    const r = new Rng(4), pits = Array.from({ length: 26 }, () => { const y = r.range(-1, 1), a = r.range(0, TAU), q = Math.sqrt(1 - y * y); return { d: [Math.cos(a) * q, y, Math.sin(a) * q] as P3, s: r.range(0.08, 0.34) }; }), N = 64, M = 32;
    w.ink('plaster', c).sheet(N, M, (i, j) => { const a = -(i / N) * TAU, b = (j / M) * Math.PI - Math.PI / 2, d: P3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; let h = 1; for (const p of pits) { const k = Math.acos(Math.min(1, d[0] * p.d[0] + d[1] * p.d[1] + d[2] * p.d[2])) / p.s; h += k < 1 ? -0.055 * p.s * 3 * (1 - k * k) + 0.02 * k : k < 1.4 ? 0.02 * (1.4 - k) * 2.5 : 0; } return [d[0] * h, d[1] * h, d[2] * h]; });
  },
  ship(w) {
    // Three masts. Bow at +z.
    const N = 18, M = 7, wide = (u: number) => Math.sin(Math.min(1, (1 - u) * 1.5 + 0.12) * 1.57) * (0.72 + 0.28 * Math.min(1, u * 5)); for (const s of [-1, 1]) w.ink('wood', [0.15, 0.07, 0.03]).sheet(N, M, (i, j) => { const u = i / N, v = j / M, sheer = 1.6 * (2 * u - 0.9) ** 2; return [s * 3.4 * wide(u) * Math.sin(v * 1.57) ** 0.7, -2.6 + v * (3.6 + sheer) + (u > 0.9 ? (u - 0.9) * 9 * (1 - v) : 0), -11 + u * 23]; }, () => false, s < 0);
    w.ink('wood', [0.24, 0.13, 0.06]).sheet(N, 2, (i, j) => { const u = i / N; return [(j - 1) * 3.3 * wide(u), 0.7 + 1.2 * (2 * u - 0.9) ** 2, -11 + u * 23]; }, () => false, true); w.ink('brass', BRASS).box(0, 1.6, -11.1, 5, 0.3, 0.2); w.ink('lamp', [0.9, 0.55, 0.22]); for (const x of [-1.5, 0, 1.5]) w.box(x, 0.3, -11.15, 0.8, 0.8, 0.12); w.ball(0, 4.3, -11, 0.35, 8);
    w.ink('wood', WOOD); for (const [z, h] of [[6, 15], [0, 18], [-6.5, 13]] as const) { w.rod([0, 0, z], [0, h, z], 0.28, 0.12, 8); for (let k = 0; k < 3; k++) { const y = h * (0.36 + k * 0.24), l = 5.4 - k * 1.3, hh = h * 0.21; w.ink('wood', WOOD).rod([-l, y + hh, z], [l, y + hh, z], 0.1, 0.1, 6); w.ink('cloth', [0.56, 0.48, 0.34]).sheet(8, 5, (i, j) => { const u = i / 4 - 1, v = j / 5; return [u * l * (0.92 + 0.1 * v), y + hh - v * hh * 0.95, z + 0.2 + 1.5 * Math.sin(v * 2.6) * (1 - u * u * 0.6)]; }); w.ink('wood', WOOD); } } w.rod([0, 2, 11], [0, 4.6, 16.5], 0.2, 0.08, 6);
    w.ink('cloth', [0.5, 0.42, 0.3]).sheet(4, 4, (i, j) => { const u = i / 4, v = j / 4; return [0.4 * Math.sin(u * 3) * v, 4 + (1 - v) * (9 * (1 - u)) - 0.4 * v + u * 0.4, 6.4 + u * 9.6 * (0.4 + 0.6 * v) ]; }); w.ink('cloth', RED).sheet(6, 1, (i, j) => [Math.sin(i) * 0.15, 18 - j * 0.7, -i * 0.5]);
  },
  engine(w, c = [0.035, 0.13, 0.085]) {
    // Chimney at +z. Rails at y 0, gauge 1.44.
    const by = (x: number, y: number, z: number, r: number) => { w.at(x, y, z, () => { w.ink('wood', IRON).lathe([[r, -0.07], [r + 0.02, 0], [r, 0.07], [r - 0.12, 0.07], [r - 0.12, -0.07], [r, -0.07]], 24); w.ink('wood', [0.3, 0.04, 0.03]); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; w.bar([0, 0, 0], [Math.cos(a) * (r - 0.1), 0, Math.sin(a) * (r - 0.1)], 0.07); } w.ink('brass', BRASS).lathe([[0.001, 0.1], [0.13, 0.1], [0.14, -0.1], [0.001, -0.1]], 10); }, 0, 0, Math.PI / 2); };
    for (const s of [-1, 1]) { for (const z of [-1.9, -0.1, 1.7]) by(s * 0.78, 0.86, z, 0.86); for (const z of [3.5, 4.6]) by(s * 0.76, 0.46, z, 0.46); w.ink('brass', BRASS).box(s * 0.92, 0.72, -0.1, 0.06, 0.13, 3.8); w.ink('wood', IRON).rod([s * 1, 0.8, 3], [s * 1, 0.8, 4.4], 0.32, 0.32, 12); w.ink('wood', c).box(s * 1.05, 1.55, 0.6, 0.55, 0.06, 8.2); for (const z of [-1.9, -0.1, 1.7]) w.at(s * 0.8, 0.86, z, () => w.sheet(10, 1, (i, j) => { const a = (i / 10) * Math.PI; return [j * 0.3 * s, Math.sin(a) * 0.98, Math.cos(a) * 0.98]; })); }
    w.ink('wood', c); w.at(0, 2.3, -0.7, () => w.lathe([[0.82, 0], [0.82, 1.7], [0.82, 3.4], [0.82, 4.9]], 28), 0, Math.PI / 2); w.ink('brass', BRASS); for (const z of [0, 1.5, 3, 4.2]) w.at(0, 2.3, z, () => w.lathe([[0.83, 0], [0.85, 0.04], [0.83, 0.09]], 28), 0, Math.PI / 2);
    w.ink('wood', IRON).at(0, 2.3, 4.2, () => w.lathe([[0.86, 0], [0.86, 0.75], [0.6, 0.85], [0.001, 0.9]], 28), 0, Math.PI / 2); w.lathe([[0.001, 0]], 3); w.at(0, 3.05, 4.7, () => w.lathe([[0.3, 0], [0.24, 0.3], [0.22, 1], [0.34, 1.12], [0.3, 1.2], [0.2, 1.15]], 18)); w.ink('brass', BRASS).at(0, 3.05, 1.6, () => w.lathe([[0.42, 0], [0.32, 0.12], [0.32, 0.4], [0.2, 0.62], [0.001, 0.68]], 18)); w.at(0, 3.05, 3.2, () => w.lathe([[0.2, 0], [0.13, 0.4], [0.2, 0.5], [0.001, 0.56]], 12));
    w.ink('wood', c); w.box(0, 1.5, -2.2, 2.4, 1.35, 0.12); w.box(0, 1.5, -0.8, 2.4, 1.3, 0.12); for (const s of [-1, 1]) { w.box(s * 1.18, 1.5, -1.5, 0.08, 1.15, 1.5); w.box(s * 1.18, 2.6, -2.15, 0.08, 1.3, 0.18); w.box(s * 1.18, 2.6, -0.86, 0.08, 1.3, 0.18); } w.box(0, 2.85, -0.8, 2.4, 0.95, 0.08); w.sheet(8, 1, (i, j) => { const u = i / 4 - 1; return [u * 1.42, 3.98 - u * u * 0.22, -2.7 + j * 2.2]; }, () => false, true);
    w.box(0, 1.15, 0.7, 1.4, 0.4, 8.4); w.ink('wood', [0.4, 0.05, 0.035]).box(0, 0.95, 5.1, 2.6, 0.45, 0.16); for (const s of [-1, 1]) w.ink('wood', IRON).at(s * 0.85, 1.18, 5.2, () => w.lathe([[0.1, 0], [0.1, 0.35], [0.26, 0.38], [0.26, 0.45], [0.001, 0.46]], 14), 0, Math.PI / 2); w.ink('brass', BRASS).at(0, 3.3, 5, () => w.lathe([[0.2, 0], [0.22, 0.3], [0.17, 0.32]], 14), 0, Math.PI / 2); w.ink('lamp', [1.6, 1.15, 0.6]).at(0, 3.3, 5.27, () => w.lathe([[0.18, 0], [0.001, 0.04]], 14), 0, Math.PI / 2);
    w.ink('wood', c).box(0, 1, -4.4, 2.3, 1.55, 2.9); w.ink('floor', [0.02, 0.02, 0.022]).box(0, 2.5, -4.4, 2, 0.25, 2.5); for (const s of [-1, 1]) for (const z of [-3.6, -5.2]) by(s * 0.76, 0.5, z, 0.5);
  },
  coach(w, c = [0.23, 0.04, 0.035]) {
    // Compartments, lit, with an open platform at -z to stand on.
    w.ink('wood', IRON).box(0, 0.85, 0, 2.2, 0.3, 12.4); for (const s of [-1, 1]) for (const z of [-4.6, -3, 3, 4.6]) w.at(s * 0.74, 0.46, z, () => w.lathe([[0.46, -0.06], [0.46, 0.06], [0.001, 0.07]], 18), 0, 0, Math.PI / 2 * s);
    w.ink('floor', [0.1, 0.055, 0.03]).box(0, 1.13, 0, 2.5, 0.06, 12.4); w.ink('wood', c); const Z0 = -3.2, Z1 = 6.1; for (const s of [-1, 1]) { w.box(s * 1.24, 1.15, (Z0 + Z1) / 2, 0.07, 0.95, Z1 - Z0); w.box(s * 1.24, 3, (Z0 + Z1) / 2, 0.07, 0.4, Z1 - Z0); for (let i = 0; i <= 6; i++) w.box(s * 1.24, 2.1, Z0 + (i * (Z1 - Z0)) / 6, 0.07, 0.92, 0.32); w.ink('brass', BRASS).box(s * 1.285, 2.02, (Z0 + Z1) / 2, 0.02, 0.05, Z1 - Z0); w.box(s * 1.285, 1.3, (Z0 + Z1) / 2, 0.02, 0.03, Z1 - Z0); w.ink('lamp', [0.55, 0.36, 0.15]); for (let i = 0; i < 6; i++) w.box(s * 1.2, 2.1, Z0 + ((i + 0.5) * (Z1 - Z0)) / 6, 0.03, 0.9, (Z1 - Z0) / 6 - 0.32); w.ink('wood', c); }
    w.box(0, 1.15, Z1, 2.5, 2.25, 0.08); for (const s of [-1, 1]) w.box(s * 0.85, 1.15, Z0, 0.8, 2.25, 0.08); w.box(0, 3, Z0, 1, 0.4, 0.08); w.ink('lamp', [0.5, 0.32, 0.13]).box(0, 1.18, Z0 + 0.12, 0.9, 1.8, 0.02);
    w.ink('wood', [0.1, 0.095, 0.085]).sheet(8, 6, (i, j) => { const u = i / 4 - 1; return [u * 1.38, 3.72 - u * u * 0.32, -6.2 + (j / 6) * 12.5]; }, () => false, true); w.ink('brass', BRASS); for (const s of [-1, 1]) { w.rod([s * 1.18, 1.15, -6.1], [s * 1.18, 3.42, -6.1], 0.04, 0.04, 6); w.rod([s * 1.18, 2.1, -6.1], [s * 1.18, 2.1, Z0], 0.03, 0.03, 6); for (let i = 0; i < 6; i++) w.rod([s * 1.18, 1.15, -5.8 + i * 0.5], [s * 1.18, 2.1, -5.8 + i * 0.5], 0.015, 0.015, 4, false); } w.rod([-1.18, 2.1, -6.1], [1.18, 2.1, -6.1], 0.03, 0.03, 6); for (let i = 0; i < 7; i++) w.rod([-0.9 + i * 0.3, 1.15, -6.1], [-0.9 + i * 0.3, 2.1, -6.1], 0.015, 0.015, 4, false); w.ink('lamp', [1.3, 0.15, 0.06]).ball(0, 3.2, -6.15, 0.1, 8);
  },
  chair(w, c = WOOD) {
    w.ink('wood', c); w.box(0, 0.44, 0, 0.42, 0.035, 0.42); for (const x of [-1, 1]) { w.rod([x * 0.17, 0, 0.17], [x * 0.17, 0.44, 0.16], 0.014, 0.02, 8); w.rod([x * 0.18, 0, -0.2], [x * 0.17, 0.44, -0.17], 0.016, 0.018, 8); w.rod([x * 0.17, 0.44, -0.17], [x * 0.16, 0.92, -0.25], 0.018, 0.014, 8); w.rod([x * 0.17, 0.2, 0.17], [x * 0.175, 0.2, -0.18], 0.009, 0.009, 6); } w.box(0, 0.8, -0.24, 0.34, 0.13, 0.022); for (let i = 0; i < 4; i++) w.rod([-0.1 + i * 0.066, 0.46, -0.175], [-0.1 + i * 0.066, 0.82, -0.235], 0.008, 0.008, 6);
  },
  lamp(w, c = [0.04, 0.2, 0.1]) {
    w.ink('brass', BRASS).lathe([[0.001, 0], [0.16, 0], [0.17, 0.02], [0.05, 0.05], [0.016, 0.09], [0.016, 0.7], [0.03, 0.74], [0.016, 0.78], [0.016, 1.42], [0.001, 1.44]], 16); w.ink('glass', c).lathe([[0.26, 1.36], [0.24, 1.44], [0.15, 1.58], [0.06, 1.64], [0.03, 1.66]], 24); w.ink('lamp', WARM).lathe([[0.001, 1.36], [0.24, 1.37]], 20); w.ink('brass', BRASS).ball(0, 1.68, 0, 0.022, 8);
  },
  hat(w, c = [0.03, 0.028, 0.03]) { w.ink('cloth', c).lathe([[0.09, 0.018], [0.13, 0.008], [0.165, 0.016], [0.172, 0.03], [0.166, 0.03], [0.13, 0.016], [0.103, 0.022], [0.104, 0.07], [0.095, 0.11], [0.06, 0.142], [0.001, 0.15]], 26); w.ink('cloth', RED).lathe([[0.1055, 0.024], [0.107, 0.034], [0.1055, 0.046]], 26); },
  horn(w, c = BRASS) {
    w.ink('wood', WOOD).box(0, 0, 0, 0.36, 0.16, 0.36); w.box(0, 0, 0, 0.4, 0.03, 0.4); w.ink('floor', DARK).at(0, 0.165, 0, () => w.lathe([[0.001, 0.012], [0.15, 0.012], [0.15, 0]], 24)); w.ink('brass', c); w.rod([-0.14, 0.16, -0.14], [-0.14, 0.4, -0.14], 0.016, 0.016, 8); w.at(-0.14, 0.4, -0.14, () => w.sheet(24, 9, (i, j) => { const a = (i / 24) * TAU, u = j / 9, r = 0.018 + 0.3 * u ** 2.6 * (1 + 0.06 * Math.cos(a * 8) * u); return [Math.cos(a) * r, u * 0.55, Math.sin(a) * r]; }), 0.8, 0.75, 0); w.rod([0.2, 0.09, 0], [0.27, 0.09, 0], 0.008, 0.008, 6); w.rod([0.27, 0.09, 0], [0.27, 0.03, 0], 0.008, 0.008, 6);
  },
  bear(w, c = [0.33, 0.18, 0.07]) {
    // Sitting down, one eye.
    w.ink('cloth', c); w.ball(0, 0.16, 0, 0.13, 16, 1.15); w.ball(0, 0.37, 0.01, 0.1, 16, 0.95); for (const x of [-1, 1]) { w.ball(x * 0.075, 0.455, 0, 0.036, 10); w.rod([x * 0.1, 0.24, 0.02], [x * 0.18, 0.12, 0.09], 0.042, 0.038, 10); w.ball(x * 0.185, 0.11, 0.095, 0.04, 8); w.rod([x * 0.07, 0.06, 0.06], [x * 0.11, 0.05, 0.24], 0.055, 0.05, 10); w.ball(x * 0.11, 0.055, 0.25, 0.054, 10); } w.ink('cloth', [0.5, 0.34, 0.18]).ball(0, 0.345, 0.085, 0.045, 10); w.ink('paper', DARK).ball(0, 0.362, 0.125, 0.014, 8); w.ball(0.035, 0.4, 0.09, 0.012, 8); w.ink('cloth', CREAM).bar([-0.048, 0.39, 0.094], [-0.022, 0.41, 0.098], 0.005); w.bar([-0.048, 0.41, 0.094], [-0.022, 0.39, 0.098], 0.005);
  },
  book(w, c = RED) { w.ink('cloth', c).box(0, 0, 0, 0.2, 0.008, 0.28); w.box(0, 0.042, 0, 0.2, 0.008, 0.28); w.box(-0.097, 0, 0, 0.008, 0.05, 0.28); w.ink('paper', CREAM).box(0.002, 0.008, 0, 0.186, 0.034, 0.266); w.ink('brass', BRASS).box(0, 0.05, 0.06, 0.1, 0.001, 0.02); },
  bell(w, c = BRASS) { w.ink('brass', c).lathe([[0.001, 0.0], [0.03, 0.01]], 8); w.lathe([[0.24, 0], [0.25, 0.02], [0.2, 0.08], [0.15, 0.2], [0.13, 0.3], [0.08, 0.36], [0.03, 0.39], [0.001, 0.4]], 28); w.ball(0, 0, 0, 0.045, 10); w.lathe([[0.03, 0.39], [0.05, 0.43], [0.03, 0.47], [0.001, 0.48]], 12); },
};

/** One that goes up and down. Nose at +z. */
function horse(w: Works, c: Rgb) {
  w.ink('paper', c); const B = (a: P3, b: P3, r: number, s = r) => { w.rod(a, b, r, s, 9); w.ball(...b, s, 8); };
  B([0, 0.95, -0.5], [0, 1, 0.45], 0.3, 0.29); w.ball(0, 0.96, -0.5, 0.31, 10); B([0, 1.05, 0.5], [0, 1.6, 0.85], 0.2, 0.14); B([0, 1.62, 0.84], [0, 1.4, 1.2], 0.15, 0.09); for (const s of [-1, 1]) { B([s * 0.15, 0.85, 0.5], [s * 0.15, 0.62, 0.9], 0.09, 0.06); B([s * 0.15, 0.62, 0.9], [s * 0.15, 0.3, 0.72], 0.055, 0.05); B([s * 0.15, 0.85, -0.55], [s * 0.15, 0.55, -0.8], 0.12, 0.07); B([s * 0.15, 0.55, -0.8], [s * 0.15, 0.2, -1.05], 0.06, 0.05); w.rod([s * 0.07, 1.7, 0.8], [s * 0.08, 1.85, 0.8], 0.04, 0.01, 5); }
  w.ink('cloth', RED).at(0, 0.99, 0, () => w.lathe([[0.32, -0.25], [0.33, 0], [0.32, 0.25]], 14, -2.6, -0.5), 0, Math.PI / 2); w.ink('brass', BRASS).box(0, 1.27, 0, 0.36, 0.05, 0.5); w.ink('cloth', [c[0] * 0.35, c[1] * 0.35, c[2] * 0.3]); for (let i = 0; i < 6; i++) w.ball(0, 1.18 + i * 0.095, 0.38 + i * 0.065, 0.11, 6); B([0, 1.05, -0.78], [0, 0.55, -1.15], 0.1, 0.05);
}
