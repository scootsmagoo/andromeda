import { TAU, clamp, hsl, lerp, mixRgb, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { Clay, K, wobble } from './clay';
import { HOLE, SPOT, WORMHOLES, off, v, within, type Ball, type Nature, type V3, type WorldId } from './plan';

/** What stands on each of the small worlds. Everything is in a world's own axes, from its middle; a thing's own axes are y up and -z the way it faces. */
export interface Dress {
  /** Colour of the ground, and what sort it is. */ paint(u: V3, h: number, steep: number): [Rgb, number];
  /** Grass: how likely a blade is there (0 none), how tall, what colour; flowers are blades with a negative height. */ grass?(u: V3, h: number, r: Rng): [number, Rgb] | null;
  blades?: number;
  /** Seen from anywhere; and only worth drawing from near by. */ far(p: Put): void; near?(p: Put): void;
}
/** Puts things down on a ball. */
export class Put {
  constructor(readonly c: Clay, readonly b: Ball, readonly r: Rng, private inside = false) {}
  on(d: V3, lift = 0): V3 { const u = d.clone().normalize(); return this.inside ? u.multiplyScalar(this.b.def.R - 1.6 - within(u) - lift) : u.multiplyScalar(this.b.def.R + this.b.ground(u) + lift); }
  up(d: V3): V3 { const u = d.clone().normalize(); return this.inside ? u.negate() : u; }
  put(d: V3, fn: () => void, o: { to?: V3; lift?: number; s?: number; spin?: number } = {}) { const u = this.up(d), f = o.to ? o.to.clone().normalize().multiplyScalar(this.b.def.R).sub(d.clone().normalize().multiplyScalar(this.b.def.R)) : v(this.r.next() - 0.5, this.r.next() - 0.5, this.r.next() - 0.5); if (o.spin) f.applyAxisAngle(u, o.spin); this.c.stand(this.on(d, o.lift ?? 0), u, f, fn, o.s ?? 1); }
  /** Something to walk into: a post `r` thick and `h` high. */
  post(d: V3, r: number, h: number, eye = false) { const a = this.on(d), u = this.up(d); this.b.solids.push({ a: a.clone().addScaledVector(u, r * 0.5), b: a.clone().addScaledVector(u, Math.max(r, h - r)), r, eye }); }
  /** Directions scattered evenly, less those `no` turns down. */
  scatter(n: number, no: (u: V3) => boolean, fn: (u: V3, i: number) => void) { let k = 0; for (let i = 0; i < n * 5 && k < n; i++) { const y = 2 * this.r.next() - 1, a = this.r.next() * TAU, s = Math.sqrt(1 - y * y), u = v(Math.cos(a) * s, y, Math.sin(a) * s); if (!no(u)) { fn(u, k); k++; } } }
}
const nearTo = (u: V3, d: V3, a: number) => u.angleTo(d) < a, POLE = v(0, 1, 0), WOOD: Rgb = [0.3, 0.17, 0.09], WHITE: Rgb = [0.72, 0.7, 0.64], LAMP: Rgb = [1, 0.66, 0.28], n3 = (u: V3, f: number, o = 0) => wobble.get(u.x * f + o, u.y * f - o, u.z * f + o * 0.5);

// ---- Things there are more than one of

/** A small round-headed tree, `h` high. */
export function tree(p: Put, h: number, a: Rgb, b: Rgb, o: { flat?: number; fruit?: Rgb; leaves?: number; trunk?: Rgb; lean?: number } = {}) {
  const { c, r } = p, lean = (o.lean ?? 0.12) * h, th = h * 0.52, top = v(lean * (r.next() - 0.3), th, lean * (r.next() - 0.5)), f = o.flat ?? 1; c.mat('bark', o.trunk ?? WOOD); c.tube([v(0, -0.15, 0), v(top.x * 0.1, th * 0.4, top.z * 0.6), top], [h * 0.055, h * 0.036, h * 0.026], 7, 0.1);
  const n = 4 + r.int(0, 2), R = h * 0.27; for (let i = 0; i < n; i++) { const w = (i / n) * TAU + r.next(), q = v(top.x + Math.cos(w) * R * (0.9 + 0.5 * (1 - f)), th + h * (0.1 + 0.16 * r.next()) * f, top.z + Math.sin(w) * R * (0.9 + 0.5 * (1 - f))); c.mat('bark', o.trunk ?? WOOD); c.rod([top.x * 0.8, th * 0.75, top.z * 0.8], [q.x, q.y, q.z], h * 0.016, h * 0.008, 5); c.tuft(q, R * 0.72, Math.round((o.leaves ?? 60) * 0.8), h * 0.15, () => r.next(), a, b, 0.5); }
  c.tuft(v(top.x, th + h * 0.3 * f, top.z), R * 0.92, o.leaves ?? 60, h * 0.15, () => r.next(), a, b, 0.5);
  if (o.fruit) for (let i = 0; i < 9; i++) { const w = r.next() * TAU, y = th + h * (r.next() * 0.3 - 0.02), q = R * (1.1 + 0.3 * r.next()); c.mat('gloss', o.fruit, 0.4); c.ball(top.x + Math.cos(w) * q, y, top.z + Math.sin(w) * q, h * 0.026, 7); }
}
/** A fir, `h` high, with `snow` on it. */
function fir(p: Put, h: number, snow: number, a: Rgb = [0.03, 0.085, 0.06]) { const { c, r } = p; c.mat('bark', [0.14, 0.08, 0.05]); c.rod([0, -0.1, 0], [0, h * 0.3, 0], h * 0.035, h * 0.03, 6); for (let k = 0; k < 5; k++) { const y = h * (0.16 + k * 0.165), R = h * 0.27 * (1 - k * 0.17), n = 11 - k; for (let i = 0; i < n; i++) { const w = (i / n) * TAU + k + r.next() * 0.2; c.at(0, y + h * 0.13, 0, () => { c.mat('leaf', mixRgb(a, [0.08, 0.17, 0.1], r.next() * 0.6), 0.2); c.leaf(R * 1.12, R * 0.62, -0.1, -0.2, 2, mixRgb(a, [0.85, 0.9, 1], snow * 0.9)); }, w, 1.95 + r.next() * 0.12); } } }
function rock(p: Put, s: number, col: Rgb, kind: 'stone' | 'snow' = 'stone') { const { c, r } = p; c.mat(kind, col); c.ball(0, s * 0.18, 0, [s * r.range(0.8, 1.2), s * r.range(0.5, 0.95), s * r.range(0.8, 1.2)], 9, 0.55, r.next() * 40); }
function lantern(c: Clay, y: number, k = 9) { c.mat('gloss', [0.1, 0.08, 0.06], 0.5); c.box(0, y, 0, 0.2, 0.03, 0.2); c.box(0, y + 0.27, 0, 0.24, 0.03, 0.24); c.at(0, y + 0.3, 0, () => c.lathe([[0.13, 0], [0.02, 0.1]], 4)); for (const x of [-0.08, 0.08]) for (const z of [-0.08, 0.08]) c.box(x, y + 0.03, z, 0.015, 0.24, 0.015); c.mat('glow', LAMP, k); c.ball(0, y + 0.14, 0, [0.05, 0.08, 0.05], 7); }
function bench(c: Clay, col: Rgb) { c.mat('bark', col); for (let i = 0; i < 3; i++) c.box(0, 0.42, -0.14 + i * 0.14, 1.3, 0.035, 0.11); for (let i = 0; i < 2; i++) c.at(0, 0.6 + i * 0.16, 0.22 + i * 0.03, () => c.box(0, 0, 0, 1.3, 0.11, 0.03)); for (const x of [-0.55, 0.55]) { c.box(x, 0, -0.14, 0.06, 0.42, 0.06); c.rod([x, 0, 0.16], [x, 0.9, 0.26], 0.03); } }
/** Two walls and a slope of sleepers: a small house. */
function cottage(p: Put, w: number, h: number, l: number, wall: Rgb, roof: Rgb, snow: number) {
  const { c } = p, a = w / 2, b = l / 2, H = h + w * 0.62; c.mat('plain', wall); c.box(0, -0.4, 0, w, h + 0.4, l);
  for (const z of [b, -b]) { const s = Math.sign(z); const i = [c.vert(-a, h, z, 0, 0, s), c.vert(a, h, z, 0, 0, s), c.vert(0, H, z, 0, 0, s)]; s > 0 ? c.tri(i[0]!, i[1]!, i[2]!) : c.tri(i[1]!, i[0]!, i[2]!); }
  // Beams.
  c.mat('bark', [0.13, 0.075, 0.045]); for (const x of [-a, a]) for (const z of [-b, b]) c.box(x, -0.3, z, 0.12, h + 0.3, 0.12); for (const z of [-b - 0.01, b + 0.01]) { c.box(0, h - 0.06, z, w, 0.1, 0.05); c.rod([-a, h, z], [0, H, z], 0.045); c.rod([a, h, z], [0, H, z], 0.045); }
  const n = 9, sl = Math.hypot(a + 0.28, H - h + 0.17), an = Math.atan2(H - h, a); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = s * (a + 0.28) * (1 - t), y = lerp(h - 0.17, H, t) + 0.05; c.mat(snow ? 'snow' : 'bark', mixRgb(mixRgb(roof, [0.03, 0.03, 0.03], (i * 7 % 3) * 0.12), [0.85, 0.89, 0.97], snow)); c.at(x, y, 0, () => c.box(0, -0.03, 0, sl / n + 0.05, 0.06 + snow * 0.09, l + 0.5), 0, 0, -s * an); }
  c.mat('stone', [0.3, 0.26, 0.24]); c.box(a * 0.5, h + 0.2, -b * 0.4, 0.42, H - h + 0.35, 0.42); c.mat('snow', [0.85, 0.89, 0.97]); if (snow) c.box(a * 0.5, H + 0.55, -b * 0.4, 0.5, 0.09, 0.5);
}
const pane = (c: Clay, x: number, y: number, z: number, w: number, h: number, k: number, ry = 0) => c.at(x, y, z, () => { c.mat('glow', LAMP, k); c.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]); c.mat('bark', [0.16, 0.09, 0.05]); c.box(0, 0, 0.012, 0.035, h, 0.03); c.box(0, h / 2, 0.012, w, 0.03, 0.03); for (const q of [-1, 1]) c.box(q * w / 2, -0.03, 0.012, 0.05, h + 0.06, 0.05); c.box(0, -0.05, 0.03, w + 0.12, 0.05, 0.1); c.box(0, h, 0.02, w + 0.08, 0.05, 0.06); }, ry);

// ---- World by world

const step: Dress = {
  paint: (u, _h, st) => { const path = smoothstep(0.05, 0.02, Math.abs(n3(u, 1.6, 3)) + 0.02) * 0.4, k = clamp(0.5 + n3(u, 3, 1) * 0.7, 0, 1), g = mixRgb([0.085, 0.17, 0.035], [0.2, 0.27, 0.055], k); return [mixRgb(mixRgb(g, [0.3, 0.2, 0.11], clamp(path + st * 5, 0, 1)), [0.32, 0.24, 0.15], nearTo(u, SPOT.door, 0.1) || nearTo(u, SPOT.gardener, 0.13) ? 0.75 : 0), K.ground]; },
  blades: 30000,
  grass: (u, _h, r) => { if (nearTo(u, SPOT.door, 0.09) || nearTo(u, SPOT.gardener, 0.12) || nearTo(u, POLE, 0.09)) return null; const f = n3(u, 4.2, 7), hh = 0.2 + 0.26 * r.next() + 0.14 * n3(u, 2, 5); if (f > 0.12 && r.chance(0.3 * f)) return [-(0.26 + 0.2 * r.next()), r.pick([[0.85, 0.78, 0.7], [0.9, 0.55, 0.08], [0.75, 0.16, 0.2], [0.5, 0.35, 0.85]] as Rgb[])]; return [hh, mixRgb([0.13, 0.27, 0.035], [0.4, 0.46, 0.09], r.next() * 0.55 + 0.25 + f * 0.4)]; },
  far(p) {
    const { c, r } = p, no = (u: V3) => nearTo(u, SPOT.door, 0.34) || nearTo(u, SPOT.gardener, 0.42) || nearTo(u, POLE, 0.22) || nearTo(u, SPOT.goat, 0.12);
    p.scatter(11, no, (u) => { const h = r.range(2.3, 3.8); p.put(u, () => tree(p, h, [0.045, 0.12, 0.025], [0.3, 0.42, 0.08], { fruit: r.chance(0.5) ? [0.7, 0.09, 0.05] : undefined, leaves: 70 })); p.post(u, 0.2, h * 0.6); });
    // The way out: a garden gate with nothing on either side of it.
    p.put(SPOT.door, () => { for (const x of [-0.95, 0.95]) { c.mat('plain', WHITE); c.box(x, -0.2, 0, 0.15, 2.25, 0.15); c.box(x, 2.05, 0, 0.23, 0.07, 0.23); } c.mat('plain', WHITE); c.tube(Array.from({ length: 9 }, (_, i) => v(-0.95 + (i / 8) * 1.9, 2.1 + 0.42 * Math.sin((i / 8) * Math.PI), 0)), new Array(9).fill(0.055), 6); for (let i = 0; i < 6; i++) c.at(0.86, 0, 0, () => c.box(-0.13 - i * 0.26 * 1, 0.14, 0, 0.1, 0.9 + 0.18 * Math.sin((i / 5) * Math.PI), 0.035), -1.15); c.at(0.86, 0, 0, () => { c.box(-0.78, 0.34, 0.03, 1.55, 0.08, 0.035); c.box(-0.78, 0.82, 0.03, 1.55, 0.08, 0.035); }, -1.15); c.at(0, 0, 0, () => { c.mat('gloss', [0.1, 0.08, 0.06], 0.5); c.rod([0, 2.5, 0], [0, 2.25, 0], 0.012); lantern(c, 1.95); }); }, { to: POLE, lift: 0 });
    for (const s of [-1, 1]) { const d = SPOT.door.clone().normalize(), x = v(0, 1, 0).cross(d).normalize().multiplyScalar(s * 0.95 / 13); p.post(d.add(x), 0.12, 2.2); }
    // Stepping stones, from the gate to the table.
    for (let i = 1; i < 8; i++) { const u = SPOT.door.clone().normalize().lerp(SPOT.gardener.clone().normalize(), i / 8).normalize().addScaledVector(v(1, 0, 0), 0.02 * Math.sin(i * 2)); p.put(u, () => { c.mat('stone', [0.4, 0.38, 0.35]); c.ball(0, -0.01, 0, [0.34, 0.06, 0.28], 9, 0.3, i); }); }
    // Her table: seedlings in pots, each of them round and each with weather.
    p.put(SPOT.table, () => {
      c.mat('bark', [0.34, 0.21, 0.12]); for (let i = 0; i < 4; i++) c.box(0, 0.84, -0.36 + i * 0.24, 2.3, 0.05, 0.22); for (const x of [-1, 1]) for (const z of [-0.36, 0.36]) c.box(x, -0.2, z, 0.09, 1.05, 0.09); c.box(0, 0.24, 0, 2, 0.04, 0.7);
      for (let i = 0; i < 6; i++) c.at(-0.9 + i * 0.35, 0.89, 0.1 * (i % 2 ? 1 : -1), () => { c.mat('plain', [0.42, 0.17, 0.09]); c.lathe([[0.001, 0], [0.075, 0], [0.105, 0.17], [0.125, 0.17], [0.125, 0.21], [0.1, 0.21], [0.09, 0.16], [0.001, 0.16]], 12); c.mat('leaf', [0.16, 0.34, 0.07], 0.15); c.rod([0, 0.16, 0], [0.01, 0.36, 0], 0.008); for (let k = 0; k < 3; k++) c.at(0, 0.22 + k * 0.03, 0, () => c.leaf(0.12, 0.06, 0.4), k * 2.1, 1); const R = 0.05 + 0.014 * (i * 5 % 4), a = [[0.12, 0.3, 0.6], [0.6, 0.35, 0.15], [0.7, 0.75, 0.8], [0.2, 0.5, 0.25], [0.55, 0.25, 0.5], [0.12, 0.45, 0.5]][i] as Rgb; c.mat('gloss', a, 0.5); c.ball(0.01, 0.36 + R, 0, R, 12, 0, 0, (x, y, z) => mixRgb(a, [0.8, 0.8, 0.75], smoothstep(0.1, 0.3, wobble.get(x * 2 + i, y * 3, z * 2)))); });
      for (let i = 0; i < 4; i++) c.at(-0.6 + i * 0.32, 0.28, 0.1, () => { c.mat('plain', [0.38, 0.16, 0.09]); c.lathe([[0.08, 0], [0.13, 0.2], [0.11, 0.2], [0.07, 0.02]], 10); });
    }, { to: SPOT.gardener }); { const d = SPOT.table.clone().normalize(); for (const s of [-0.05, 0.05]) p.post(d.clone().addScaledVector(v(0, 0.2, 1).cross(d).normalize(), s), 0.5, 0.9); }
    // The ladder, up against the stalk.
    p.put(off(POLE, 0.15, 2.2), () => c.at(0, 0, 0, () => { c.mat('bark', [0.42, 0.29, 0.16]); for (const x of [-0.24, 0.24]) c.rod([x * 1.25, -0.1, 0], [x * 0.8, 6.6, 0], 0.035, 0.03, 6); for (let i = 0; i < 18; i++) c.rod([-0.29 + i * 0.005, 0.25 + i * 0.355, 0], [0.29 - i * 0.005, 0.25 + i * 0.355, 0], 0.018, 0.018, 5); }, 0, -0.27), { to: POLE });
    // A can, a barrow and a hive.
    p.put(off(SPOT.gardener.clone().normalize(), 0.11, 0.6), () => { c.mat('gloss', [0.16, 0.3, 0.32], 0.4); c.lathe([[0.001, 0], [0.15, 0], [0.16, 0.26], [0.11, 0.3], [0.001, 0.3]], 14); c.rod([0.1, 0.08, 0], [0.4, 0.32, 0], 0.025, 0.018); c.at(0.4, 0.32, 0, () => c.lathe([[0.018, 0], [0.055, 0.05], [0.001, 0.055]], 10), 0, 0, -0.9); c.tube(Array.from({ length: 8 }, (_, i) => v(-0.12 - 0.16 * Math.sin((i / 7) * Math.PI), 0.06 + 0.24 * (i / 7), 0)), new Array(8).fill(0.012), 5); });
    p.put(off(SPOT.gardener.clone().normalize(), 0.24, 3.4), () => { c.mat('plain', [0.2, 0.34, 0.2]); c.box(0, 0.32, 0, 0.55, 0.24, 0.75, 1.25); c.mat('bark', [0.34, 0.21, 0.12]); for (const x of [-0.22, 0.22]) c.rod([x, 0.36, -0.5], [x * 1.3, 0.5, 0.95], 0.025); for (const x of [-0.2, 0.2]) c.rod([x, 0.4, 0.3], [x, 0, 0.36], 0.022); c.mat('gloss', [0.08, 0.08, 0.08], 0.6); c.at(0.03, 0.17, -0.5, () => c.lathe([[0.17, -0.03], [0.17, 0.03], [0.12, 0.03], [0.12, -0.03], [0.17, -0.03]], 16), 0, 0, Math.PI / 2); c.mat('ground', [0.12, 0.075, 0.045]); c.ball(0, 0.54, 0, [0.28, 0.14, 0.36], 9, 0.3); });
  },
  near(p) { const { c, r } = p; p.scatter(26, (u) => nearTo(u, SPOT.door, 0.16) || nearTo(u, SPOT.gardener, 0.24) || nearTo(u, POLE, 0.1), (u, i) => p.put(u, () => { if (i % 3) c.tuft(v(0, 0.16, 0), r.range(0.18, 0.36), 34, 0.15, () => r.next(), [0.05, 0.12, 0.03], [0.24, 0.36, 0.08], 0.4); else rock(p, r.range(0.14, 0.34), [0.36, 0.34, 0.31]); })); },
};
const pond: Dress = {
  paint: (_u, h) => [h > 0.02 ? mixRgb([0.62, 0.5, 0.32], [0.14, 0.24, 0.05], smoothstep(0.25, 0.6, h)) : mixRgb([0.45, 0.42, 0.3], [0.05, 0.16, 0.18], smoothstep(-0.1, -1, h)), K.ground], blades: 9000,
  grass: (_u, h, r) => (h > 0.42 ? [0.2 + 0.25 * r.next(), mixRgb([0.13, 0.27, 0.05], [0.42, 0.46, 0.12], r.next())] : null),
  far(p) {
    const { c, r } = p, I = SPOT.island.clone().normalize();
    // Palms on the island, leaning out for the view.
    for (const [a, w, h] of [[0.09, 0.4, 4.2], [0.12, 2.6, 3.4], [0.07, 4.6, 2.7]] as const) { const u = off(I, a, w); p.put(u, () => { const pts = Array.from({ length: 8 }, (_, i) => v(0, (i / 7) * h, -0.9 * (i / 7) ** 2 * h * 0.35)), t = pts[7]!; c.mat('bark', [0.32, 0.23, 0.15]); c.tube(pts, pts.map((_, i) => 0.13 - i * 0.008), 8, 0.05); for (let k = 0; k < 11; k++) c.at(t.x, t.y, t.z, () => { c.mat('leaf', [0.07, 0.19, 0.04], 1.2); c.leaf(h * 0.46, h * 0.12, -0.85, -0.35, 6, [0.32, 0.42, 0.1]); }, k * 0.571 + r.next() * 0.2, 0.75 + 0.45 * (k % 3) * 0.5); c.mat('gloss', [0.2, 0.1, 0.05], 0.8); for (let k = 0; k < 3; k++) c.ball(t.x + 0.12 * Math.cos(k * 2), t.y - 0.1, t.z + 0.12 * Math.sin(k * 2), 0.09, 7); }, { to: I, spin: Math.PI }); p.post(u, 0.18, h * 0.6); }
    // A jetty, and a boat on a string.
    const J = off(I, 0.3, 1.2), out = off(I, 0.6, 1.2); p.put(J, () => { c.mat('bark', [0.36, 0.25, 0.16]); for (let i = 0; i < 12; i++) c.box(0.01 * (i % 3), 0.3 + 0.004 * (i % 2), -i * 0.3 + 1, 1.1, 0.05, 0.26); for (let i = 0; i < 4; i++) for (const x of [-0.5, 0.5]) c.rod([x, -1.5, 0.9 - i * 1.05], [x, i === 3 ? 0.85 : 0.42, 0.9 - i * 1.05], 0.055); }, { to: out, lift: 1.42 }); for (let i = 0; i < 10; i++) { const q = p.on(J).normalize().multiplyScalar(16).addScaledVector(out.clone().sub(J).addScaledVector(J, -out.clone().sub(J).dot(J)).normalize(), -0.9 + i * 0.35).normalize(); p.b.pads.push({ at: q, r: 0.62, h: 0.47 }); }
    p.put(off(I, 0.42, 0.95), () => { c.mat('plain', [0.55, 0.14, 0.08]); const n = 10, rows: V3[][] = []; for (let i = 0; i <= n; i++) { const z = -1.3 + (2.6 * i) / n, w = 0.52 * Math.sqrt(Math.max(0, 1 - ((z + 0.15) / (z < -0.15 ? 1.15 : 1.75)) ** 2)), y = 0.32 + 0.12 * ((z / 1.3) ** 2); rows.push([v(-w, y, z), v(-w * 0.7, 0.05, z), v(0, -0.1, z), v(w * 0.7, 0.05, z), v(w, y, z)]); } for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const q = [rows[i]![j]!, rows[i]![j + 1]!, rows[i + 1]![j + 1]!, rows[i + 1]![j]!].map((a) => [a.x, a.y, a.z] as const); c.quad(q[0]!, q[1]!, q[2]!, q[3]!); } c.mat('bark', [0.4, 0.28, 0.17]); for (const z of [-0.45, 0.35]) c.box(0, 0.2, z, 0.86, 0.04, 0.2); c.rod([-0.7, 0.36, 0.5], [0.6, 0.38, -0.4], 0.02); }, { to: out, lift: 1.36 });
    // Lily pads, one with a flower.
    p.scatter(34, (u) => { const a = u.angleTo(I); return a < 0.4 || a > 1.5; }, (u, i) => { const s = r.range(0.2, 0.42); c.stand(u.clone().multiplyScalar(16.03), u, null, () => { c.mat('leaf', mixRgb([0.05, 0.2, 0.06], [0.22, 0.36, 0.08], r.next()), 0.05); const at = c.vert(0, 0.03, 0, 0, 1, 0), n = 12; for (let k = 0; k <= n; k++) { const a = 0.25 + (k / n) * (TAU - 0.5); c.vert(Math.cos(a) * s, 0.045, Math.sin(a) * s, 0, 1, 0); if (k) c.tri(at, at + k + 1, at + k); } if (i % 4 === 0) for (let k = 0; k < 14; k++) { c.mat('leaf', k < 8 ? [0.85, 0.42, 0.55] : [0.95, 0.75, 0.6], 0.03); c.at(0, 0.05, 0, () => c.leaf(s * 0.5, s * 0.22, -0.7, -0.3, 2), k * 0.785 + (k > 7 ? 0.4 : 0), k < 8 ? 1.05 : 0.5); } }); });
  },
};
const winder: Dress = {
  paint: (u) => { const a = Math.atan2(u.z, u.x), pl = Math.floor((a / TAU + 0.5) * 12) + Math.floor((u.y + 1) * 5) * 13, t = (hash32(pl) % 100) / 100, seam = Math.min(Math.abs(((a / TAU + 0.5) * 12) % 1 - 0.5), 1) > 0.48 || Math.abs(((u.y + 1) * 5) % 1 - 0.5) > 0.475 ? 0.35 : 1; const b = mixRgb([0.5, 0.29, 0.1], [0.34, 0.16, 0.08], t); return [[b[0] * seam, b[1] * seam, b[2] * seam], K.gloss]; },
  far(p) {
    const { c } = p;
    // Cogs, half sunk in the ground, and a dial round the middle.
    for (const [d, R, n, w] of [[v(0.9, 0.1, 0.42), 1.5, 14, 0], [v(-0.8, -0.2, 0.55), 1.9, 18, 0.4], [v(0.25, -0.75, 0.6), 1.3, 12, 0.2], [v(-0.35, -0.2, -0.9), 2.1, 20, 0.1], [v(0.8, 0.25, -0.55), 1.2, 11, 0.7]] as const) p.put(d, () => { c.mat('gloss', [0.62, 0.4, 0.14], 0.25); c.lathe([[0.18, 0], [0.18, 0.2], [0.3, 0.2], [0.34, 0.09], [R * 0.72, 0.09], [R * 0.76, 0.16], [R, 0.16], [R, -0.1]], n * 2); for (let i = 0; i < n; i++) c.at(0, 0, 0, () => c.box(0, -0.06, -R - 0.09, (R * 3) / n, 0.2, 0.24, 0.85), (i / n) * TAU + w); c.mat('gloss', [0.7, 0.12, 0.07], 0.1); c.ball(0, 0.18, 0, 0.14, 10); }, { lift: 0.02 });
    // The track the handle runs over, worn bright.
    c.mat('gloss', [0.85, 0.62, 0.28], 0.05); const y = SPOT.key.y / SPOT.key.length(), n = 72, R = 6.04; for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU, a1 = ((i + 0.86) / n) * TAU, q = (a: number, dy: number): readonly [number, number, number] => { const Y = y + dy, s = Math.sqrt(1 - Y * Y); return [Math.cos(a) * s * R, Y * R, Math.sin(a) * s * R]; }; c.quad(q(a0, -0.05), q(a0, 0.05), q(a1, 0.05), q(a1, -0.05)); }
    // The drum round the stalk that all the spring is in.
    c.at(0, 5.9, 0, () => { c.mat('gloss', [0.5, 0.29, 0.1], 0.2); c.lathe([[1.5, -0.3], [1.5, 0.12], [1.2, 0.2], [1.2, 1.3], [1.42, 1.38], [1.42, 1.55], [0.6, 1.7], [0.5, 2.4]], 32); c.mat('gloss', [0.8, 0.56, 0.22], 0.1); for (let i = 0; i < 9; i++) c.lathe([[1.21, 0.3 + i * 0.11], [1.29, 0.34 + i * 0.11], [1.21, 0.38 + i * 0.11]], 32); }); p.b.solids.push({ a: v(0, 5.8, 0), b: v(0, 8, 0), r: 1.45, eye: true });
  },
};
const HOUSE = SPOT.house.clone().normalize();
const snow: Dress = {
  paint: (_u, _h, st) => [mixRgb([0.8, 0.85, 0.95], [0.3, 0.32, 0.38], smoothstep(0.05, 0.12, st)), K.snow],
  far(p) {
    const { c, r } = p;
    p.put(HOUSE, () => { cottage(p, 3, 1.75, 3.6, [0.55, 0.44, 0.33], [0.3, 0.1, 0.08], 0.92); for (const x of [-0.95, 0.95]) pane(c, x, 0.65, -1.82, 0.5, 0.62, 3.2, Math.PI); pane(c, 0, 2.15, -1.82, 0.42, 0.42, 2.4, Math.PI); for (const z of [-0.7, 0.8]) { pane(c, 1.52, 0.65, z, 0.6, 0.62, 3.2, Math.PI / 2); pane(c, -1.52, 0.65, z, 0.6, 0.62, 3.2, -Math.PI / 2); }
      c.mat('bark', [0.32, 0.08, 0.05]); c.box(0, 0, -1.83, 0.78, 1.55, 0.08); c.mat('gloss', [0.7, 0.5, 0.2], 0.1); c.ball(0.28, 0.75, -1.9, 0.035, 7); c.mat('bark', WOOD); c.box(0, -0.08, -2.35, 1.7, 0.12, 0.95); for (const x of [-0.75, 0.75]) c.box(x, 0, -2.7, 0.08, 1.9, 0.08); c.mat('snow', [0.82, 0.87, 0.96]); c.at(0, 1.92, -2.3, () => c.box(0, 0, 0, 1.95, 0.14, 1.1), 0, 0.12); c.at(0.55, 0, -2.62, () => { c.mat('gloss', [0.1, 0.08, 0.06], 0.5); c.rod([0, 1.9, 0], [0, 1.75, 0], 0.01); lantern(c, 1.45, 11); });
      for (let i = 0; i < 14; i++) c.at(2.05 + 0.02 * (i % 3), 0.1 + 0.17 * Math.floor(i / 5), -0.5 + (i % 5) * 0.2 + 0.1 * (Math.floor(i / 5) % 2), () => { c.mat('bark', [0.34, 0.2, 0.11]); c.rod([-0.3, 0, 0], [0.3, 0, 0], 0.085, 0.08, 7); }); }, { to: v(0, -0.05, 1) });
    for (const x of [-0.09, 0, 0.09]) for (const z of [-0.11, 0, 0.11]) { const s = v(1, 0, 0), t = HOUSE.clone().cross(s); p.post(HOUSE.clone().addScaledVector(s, x).addScaledVector(t, z), 0.62, 2.6, true); }
    p.scatter(15, (u) => nearTo(u, HOUSE, 0.52) || nearTo(u, POLE, 0.2) || nearTo(u, v(0, -0.05, 1).normalize(), 0.24), (u) => { const h = r.range(1.6, 3.6); p.put(u, () => fir(p, h, 0.75)); p.post(u, 0.22, h * 0.5); });
    // A fence that goes all the way round the world and meets itself.
    let was: V3 | null = null; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, u = v(Math.cos(a), -0.34 + 0.05 * Math.sin(a * 3), Math.sin(a)).normalize(), t = p.on(u, 0.62); if (i < 40) p.put(u, () => { c.mat('bark', [0.24, 0.16, 0.11]); c.box(0, -0.2, 0, 0.09, 0.98, 0.09); c.mat('snow', [0.85, 0.89, 0.97]); c.box(0, 0.78, 0, 0.13, 0.07, 0.13); }); if (was) { c.mat('bark', [0.24, 0.16, 0.11]); c.rod([was.x, was.y, was.z], [t.x, t.y, t.z], 0.03, 0.03, 5); const k = 9.6 / 10.6; c.rod([was.x * k, was.y * k, was.z * k].map((q, j) => q + [was!.x, was!.y, was!.z][j]! * 0.065) as unknown as readonly [number, number, number], [t.x, t.y, t.z].map((q) => q * (k + 0.065)) as unknown as readonly [number, number, number], 0.03, 0.03, 5); } was = t; }
  },
  near(p) { const { c, r } = p; // Footprints: out to the fence and back, a great many times.
    for (let k = 0; k < 3; k++) for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU, e = 0.02 * Math.sin(i * 2 + k), u = v(Math.cos(a) * 0.98, 0.12 + 0.03 * k + (i % 2 ? 0.012 : -0.012) + e, Math.sin(a)).normalize(); if (nearTo(u, HOUSE, 0.3)) continue; p.put(u, () => { c.mat('snow', [0.5, 0.56, 0.72]); c.ball(0, -0.02, 0, [0.055, 0.03, 0.13], 7); }, { to: off(u, 0.1, 0).setY(u.y).applyAxisAngle(POLE, 0), lift: 0 }); }
    p.scatter(16, (u) => nearTo(u, HOUSE, 0.3), (u) => p.put(u, () => rock(p, r.range(0.15, 0.4), [0.75, 0.8, 0.9], 'snow'))); },
};
const storm: Dress = {
  paint: (_u, h, st) => [mixRgb(mixRgb([0.06, 0.065, 0.08], [0.13, 0.135, 0.15], clamp(h * 0.6 + 0.4, 0, 1)), [0.07, 0.11, 0.06], smoothstep(0.1, 0.02, st) * 0.7), K.stone], blades: 14000,
  grass: (u, h, r) => (h < 0.45 && n3(u, 3) > -0.1 ? [0.14 + 0.2 * r.next(), mixRgb([0.05, 0.1, 0.05], [0.18, 0.22, 0.12], r.next())] : null),
  far(p) {
    const { c, r } = p, B = SPOT.beacon.clone().normalize();
    // The beacon, which is for warning people about the beacon's world.
    p.put(B, () => { c.mat('stone', [0.5, 0.48, 0.46]); c.lathe([[1.05, -0.4], [0.95, 0.4], [0.62, 3.4], [0.8, 3.55], [0.8, 3.68], [0.001, 3.68]], 20); c.mat('plain', [0.5, 0.07, 0.05]); for (const y of [1, 2.2]) c.lathe([[0.9 - y * 0.1, y], [0.905 - (y + 0.55) * 0.1, y + 0.55]], 20); c.mat('gloss', [0.07, 0.07, 0.08], 0.4); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; c.rod([Math.cos(a) * 0.5, 3.66, Math.sin(a) * 0.5], [Math.cos(a) * 0.5, 4.4, Math.sin(a) * 0.5], 0.02); c.rod([Math.cos(a) * 0.76, 3.66, Math.sin(a) * 0.76], [Math.cos(a) * 0.76, 4, Math.sin(a) * 0.76], 0.014); } c.lathe([[0.77, 4], [0.79, 4.02], [0.77, 4.04]], 20); c.lathe([[0.62, 4.4], [0.4, 4.72], [0.06, 4.86], [0.05, 5.6]], 16); c.mat('glow', LAMP, 16); c.ball(0, 4.02, 0, 0.2, 10); c.mat('bark', [0.1, 0.07, 0.05]); c.box(0, 0, -0.98, 0.7, 1.3, 0.12); }, { to: SPOT.catcher }); p.post(B, 0.95, 4.4, true);
    // Trees that have given in.
    p.scatter(9, (u) => nearTo(u, B, 0.32) || nearTo(u, SPOT.catcher, 0.3) || nearTo(u, POLE, 0.2), (u) => { const h = r.range(1.6, 2.6); p.put(u, () => { c.mat('bark', [0.09, 0.075, 0.075]); const a = v(0, h * 0.4, -0.2), b = v(0.1, h * 0.66, -h * 0.4), e = v(0, h * 0.7, -h * 0.85); c.tube([v(0, -0.2, 0), a, b, e], [0.13, 0.1, 0.07, 0.02], 7, 0.15); for (let i = 0; i < 5; i++) { const q = a.clone().lerp(b, i / 5); c.rod([q.x, q.y, q.z], [q.x + r.range(-0.3, 0.3), q.y + 0.2 * r.next(), q.z - r.range(0.5, 0.9)], 0.03, 0.008, 5); } c.tuft(e, 0.28, 18, 0.24, () => r.next(), [0.03, 0.06, 0.04], [0.12, 0.17, 0.09], 1.6); }, { to: off(u, 0.4, 0.9) }); p.post(u, 0.16, h * 0.4); });
    p.scatter(20, (u) => nearTo(u, B, 0.2) || nearTo(u, SPOT.catcher, 0.16) || nearTo(u, POLE, 0.14), (u) => { const s = r.range(0.35, 0.95); p.put(u, () => rock(p, s, [0.1, 0.105, 0.12])); if (s > 0.6) p.post(u, s * 0.8, s); });
    // A rail and a hook, for whoever fishes for clouds.
    p.put(SPOT.catcher, () => { c.mat('bark', [0.24, 0.17, 0.12]); c.box(0, -0.3, 0, 0.14, 1.5, 0.14); c.box(0, 1.1, 0, 0.9, 0.08, 0.1); c.mat('gloss', [0.5, 0.42, 0.3], 0.3); for (const x of [-0.35, 0, 0.35]) { c.rod([x, 1.1, 0], [x, 0.85, -0.02], 0.012); c.ball(x, 0.8, -0.02, [0.07, 0.09, 0.07], 8); } c.mat('plain', [0.75, 0.7, 0.6]); for (let i = 0; i < 5; i++) c.at(0, 0.5 + i * 0.035, 0, () => c.lathe([[0.11, 0], [0.135, 0.017], [0.11, 0.034]], 12)); }, { to: off(SPOT.catcher.clone().normalize(), 0.2, 2) }); p.post(SPOT.catcher, 0.14, 1.3);
  },
};
const SPH = SPOT.sphinx.clone().normalize(), PYR = SPOT.pyramid.clone().normalize();
const desert: Dress = {
  paint: (u, h) => { const s = clamp(0.5 + h * 0.9 + 0.3 * n3(u, 3), 0, 1), dry = nearTo(u, SPOT.twig, 0.42) ? smoothstep(0.42, 0.3, u.angleTo(SPOT.twig)) : 0; return [mixRgb(mixRgb([0.5, 0.25, 0.1], [0.78, 0.5, 0.24], s), [0.3, 0.17, 0.1], dry), K.ground]; },
  far(p) {
    const { c, r } = p; p.put(PYR, () => { for (let i = 0; i < 11; i++) { c.mat('stone', mixRgb([0.62, 0.43, 0.24], [0.5, 0.33, 0.19], (i * 5 % 4) / 4)); c.box(0, i * 0.21 - 0.1, 0, 2.7 - i * 0.235, 0.215, 2.7 - i * 0.235); } c.mat('gloss', [0.9, 0.66, 0.24], 0.1); c.at(0, 2.2, 0, () => c.lathe([[0.17, 0], [0.001, 0.22]], 4), Math.PI / 4); c.mat('plain', [0.03, 0.02, 0.02]); c.box(0, -0.05, -1.37, 0.34, 0.5, 0.05); }, { to: SPH }); p.post(PYR, 1.35, 1.7);
    p.scatter(10, (u) => nearTo(u, SPH, 0.26) || nearTo(u, PYR, 0.32) || nearTo(u, POLE, 0.18) || nearTo(u, SPOT.twig, 0.4), (u) => { const h = r.range(0.7, 1.9); p.put(u, () => { c.mat('plain', [0.11, 0.24, 0.1]); const arm = (x: number, y: number, R: number, H: number) => { c.at(x, y, 0, () => { c.lathe([[R * 0.8, -0.1], [R, H * 0.2], [R, H * 0.85], [R * 0.7, H * 0.96], [0.001, H]], 9); }); }; arm(0, 0, h * 0.12, h); for (const s of [-1, 1]) if (r.chance(0.7)) { const y = h * r.range(0.35, 0.55); c.rod([0, y, 0], [s * h * 0.26, y + h * 0.05, 0], h * 0.07, h * 0.07); arm(s * h * 0.26, y, h * 0.075, h * r.range(0.25, 0.42)); } if (r.chance(0.6)) { c.mat('leaf', [0.85, 0.2, 0.35], 0); for (let i = 0; i < 6; i++) c.at(0, h, 0, () => c.leaf(0.13, 0.07, -0.4), i, 0.7); } }); p.post(u, h * 0.13, h); });
    // What is left of something that did not have a riddle about it.
    p.put(v(0.75, 0.42, 0.5), () => { c.mat('stone', [0.66, 0.5, 0.32]); for (const [x, h, l] of [[-0.9, 1.7, 0.02], [0, 1.2, -0.1], [0.95, 0.6, 0.16]] as const) c.at(x, -0.2, 0, () => { c.box(0, 0, 0, 0.5, 0.25, 0.5); c.lathe([[0.18, 0.25], [0.155, h]], 12); c.box(0, h, 0, 0.42, 0.13, 0.42); }, 0, 0, l); }); p.post(v(0.75, 0.42, 0.5), 0.3, 1);
    // The bed where something was planted, a long time since.
    p.put(SPOT.twig, () => { c.mat('stone', [0.45, 0.32, 0.2]); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; c.at(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35, () => rock(p, 0.2 + 0.06 * r.next(), [0.5, 0.36, 0.23])); } c.mat('bark', [0.3, 0.2, 0.13]); c.tube([v(0, -0.1, 0), v(0.03, 0.4, 0.02), v(-0.03, 0.75, 0.05)], [0.05, 0.035, 0.015], 6); });
  },
};
const mountain: Dress = {
  paint: (u, h, st) => { const sn = smoothstep(4.2, 6.2, h + 1.6 * n3(u, 4) - st * 5), g = smoothstep(1.6, 0.4, h) * smoothstep(0.3, 0.08, st); return [mixRgb(mixRgb(mixRgb([0.2, 0.17, 0.17], [0.36, 0.3, 0.27], clamp(0.5 + n3(u, 6), 0, 1)), [0.12, 0.2, 0.06], g), [0.86, 0.9, 0.98], sn), K.stone]; }, blades: 9000,
  grass: (u, h, r) => (h < 0.9 && n3(u, 3) > -0.15 ? [0.12 + 0.16 * r.next(), mixRgb([0.12, 0.22, 0.05], [0.36, 0.38, 0.1], r.next())] : null),
  far(p) {
    const { c, r } = p, C = SPOT.climber.clone().normalize();
    p.scatter(46, (u) => p.b.ground(u) > 2.6 || nearTo(u, C, 0.26), (u) => { const h = r.range(0.5, 1.25); p.put(u, () => fir(p, h, 0.2)); });
    p.put(off(C, 0.2, 0.2), () => { c.mat('plain', [0.7, 0.24, 0.06]); c.quad([-0.7, 0, -1], [-0.7, 0, 1], [0, 1.15, 0.85], [0, 1.15, -0.85]); c.quad([0.7, 0, 1], [0.7, 0, -1], [0, 1.15, -0.85], [0, 1.15, 0.85]); c.mat('bark', WOOD); c.rod([0, 0, -0.95], [0, 1.3, -0.86], 0.02); c.mat('glow', LAMP, 1.3); c.quad([0.3, 0.02, -0.96], [-0.3, 0.02, -0.96], [-0.02, 0.8, -0.9], [0.02, 0.8, -0.9]); }, { to: C }); p.post(off(C, 0.2, 0.2), 0.75, 1);
    // Flags on a line, from the camp to as far as he got.
    const F: Rgb[] = [[0.7, 0.1, 0.07], [0.85, 0.62, 0.1], [0.1, 0.35, 0.6], [0.15, 0.45, 0.2], [0.8, 0.78, 0.7]], A = off(C, 0.12, 1.3), Z = v(-0.16, 0.86, 0.32), a = p.on(A, 1.7), b = p.on(Z, 1.5); for (const u of [A, Z]) p.put(u, () => { c.mat('bark', WOOD); c.rod([0, -0.3, 0], [0, 1.75, 0], 0.035); }); let q = a; for (let i = 1; i <= 30; i++) { const t = i / 30, w = a.clone().lerp(b, t).setLength(lerp(a.length(), b.length(), t) + 0.25 * Math.sin(t * Math.PI)); c.mat('plain', [0.5, 0.45, 0.4]); c.rod([q.x, q.y, q.z], [w.x, w.y, w.z], 0.008, 0.008, 3); const d = q.clone().normalize(), m = q.clone().lerp(w, 0.8), l = m.clone().addScaledVector(d, -0.3); c.mat('leaf', F[i % 5]!, 1.2); const n = m.clone().sub(q).cross(d).normalize(); c.i.push(c.vert(q.x, q.y, q.z, n.x, n.y, n.z), c.vert(m.x, m.y, m.z, n.x, n.y, n.z), c.vert(l.x, l.y, l.z, n.x, n.y, n.z)); const k = c.count; c.i.push(k - 3, k - 1, c.vert(q.x - d.x * 0.3, q.y - d.y * 0.3, q.z - d.z * 0.3, n.x, n.y, n.z)); q = w; }
  },
};
/** The streets of the city: rings round it, and how many blocks are in each. */
export const CITY = { rows: Array.from({ length: 9 }, (_, i) => 0.36 + i * 0.3), blocks: (t: number) => Math.max(3, Math.round((TAU * Math.sin(t) * 9.5) / 2.85)) };
const city: Dress = {
  paint: (u) => { const t = Math.acos(clamp(u.y, -1, 1)), k = Math.round((t - 0.36) / 0.3), park = t < 0.3 || t > 2.86; return [park ? [0.1, 0.17, 0.05] : mixRgb([0.13, 0.12, 0.13], [0.19, 0.175, 0.17], (k & 1) * 0.5 + 0.2), K.stone]; },
  far(p) {
    const { c, r } = p, W: Rgb[] = [[0.6, 0.42, 0.32], [0.68, 0.58, 0.45], [0.5, 0.25, 0.2], [0.42, 0.45, 0.48], [0.7, 0.5, 0.42], [0.55, 0.53, 0.44]], Rf: Rgb[] = [[0.4, 0.13, 0.08], [0.17, 0.2, 0.26], [0.3, 0.16, 0.1], [0.12, 0.24, 0.22]], M = SPOT.mayor.clone().normalize();
    const block = (h: number, w: number, l: number) => { c.mat('plain', r.pick(W)); c.box(0, -0.1, 0, w, h + 0.1, l); const lit = r.range(0.2, 0.85), n = Math.max(1, Math.floor(h / 0.3)); for (let y = 0; y < n; y++) for (const [s, ww, dd] of [[0, w, l], [1, l, w], [2, w, l], [3, l, w]] as const) { const m = Math.max(1, Math.floor(ww / 0.22)); for (let i = 0; i < m; i++) { c.at(0, 0, 0, () => { const on = r.next() < lit; c.mat(on ? 'glow' : 'gloss', on ? mixRgb(LAMP, [1, 0.85, 0.65], r.next()) : [0.04, 0.05, 0.07], on ? 2.2 : 0); const x = ((i + 0.5) / m - 0.5) * ww * 0.92, y0 = 0.09 + y * 0.3; c.quad([x - 0.05, y0, dd / 2 + 0.006], [x + 0.05, y0, dd / 2 + 0.006], [x + 0.05, y0 + 0.13, dd / 2 + 0.006], [x - 0.05, y0 + 0.13, dd / 2 + 0.006]); }, s * Math.PI / 2); } }
      const f = r.next(), R = r.pick(Rf); c.mat('plain', R); if (f < 0.6) { const a = w / 2 + 0.03, b = l / 2 + 0.03, H = h + w * 0.42; c.quad([-a, h, b], [0, H, b], [0, H, -b], [-a, h, -b]); c.quad([a, h, -b], [0, H, -b], [0, H, b], [a, h, b]); c.mat('plain', W[1]!); for (const z of [b - 0.03, -b + 0.03]) c.tri(c.vert(-a, h, z, 0, 0, Math.sign(z)), c.vert(a, h, z, 0, 0, Math.sign(z)), c.vert(0, H, z, 0, 0, Math.sign(z))); } else if (f < 0.85) { c.box(0, h, 0, w + 0.05, 0.05, l + 0.05); c.box(w * 0.2, h + 0.05, 0, w * 0.3, 0.12, l * 0.3); } else { c.at(0, h, 0, () => c.lathe([[w * 0.42, 0], [w * 0.4, 0.14], [w * 0.28, 0.32], [0.04, 0.42], [0.012, 0.6]], 12)); } };
    CITY.rows.forEach((t, k) => { const n = CITY.blocks(t); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU + k * 0.3, u = v(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)); if (nearTo(u, M, 0.19) || (k > 7 && i % 2)) continue; const tall = 0.45 + 1.7 * Math.exp(-((u.angleTo(v(0.75, 0.5, 0.45).normalize()) / 0.5) ** 2)); if (r.chance(0.1)) { p.put(u, () => { for (let j = 0; j < 5; j++) c.at(r.range(-0.5, 0.5), 0, r.range(-0.5, 0.5), () => tree(p, r.range(0.35, 0.6), [0.05, 0.13, 0.04], [0.25, 0.36, 0.1], { leaves: 16 })); }, { to: u.clone().setY(u.y + 0.2) }); continue; }
      p.put(u, () => { c.mat('stone', [0.36, 0.34, 0.33]); c.box(0, -0.12, 0, 1.52, 0.16, 1.52); for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]] as const) c.at(x, 0.04, z, () => block(tall * r.range(0.6, 1.25), r.range(0.5, 0.68), r.range(0.5, 0.68))); }, { to: v(u.x, u.y + 0.3, u.z) }); p.post(u, 0.72, tall + 0.3); } });
    // One that means business.
    const T = v(0.62, 0.62, 0.48).normalize(); p.put(T, () => { c.mat('stone', [0.62, 0.53, 0.42]); c.box(0, 0, 0, 0.8, 3, 0.8, 0.9); c.box(0, 3, 0, 0.9, 0.12, 0.9); c.box(0, 3.1, 0, 0.66, 0.7, 0.66); c.mat('plain', [0.13, 0.3, 0.27]); c.at(0, 3.8, 0, () => c.lathe([[0.52, 0], [0.3, 0.35], [0.05, 1.3], [0.01, 1.7]], 4), Math.PI / 4); c.mat('glow', [1, 0.93, 0.75], 2.4); for (let i = 0; i < 4; i++) c.at(0, 2.62, 0, () => c.at(0, 0, 0.41, () => c.lathe([[0.001, 0], [0.24, 0]], 20), 0, Math.PI / 2), i * Math.PI / 2); }, { to: M }); p.post(T, 0.62, 4.2);
    // The square, where big visitors are asked to stand.
    p.put(M, () => { c.mat('stone', [0.5, 0.46, 0.42]); c.lathe([[0.001, 0.02], [1.5, 0.02], [1.6, -0.1]], 28); c.mat('plain', [0.42, 0.33, 0.25]); c.at(0, 0, -1.15, () => { c.box(0, 0, 0, 0.8, 0.5, 0.45); c.box(0, 0.5, 0, 0.9, 0.05, 0.55); c.mat('plain', [0.55, 0.08, 0.06]); c.box(0, 0.1, 0.23, 0.5, 0.42, 0.01); }); for (let i = 0; i < 9; i++) { const a = 0.8 + (i / 9) * TAU; c.at(Math.cos(a) * 1.42, 0, Math.sin(a) * 1.42, () => { c.mat('gloss', [0.05, 0.05, 0.05], 0.4); c.rod([0, 0, 0], [0, 0.42, 0], 0.014); c.mat('glow', LAMP, 8); c.ball(0, 0.45, 0, 0.035, 6); }); } }, { to: v(0, 1, 0) });
  },
};
const ring: Dress = {
  paint: (u) => { const s = 0.5 + 0.5 * Math.sin(u.y * 15 + 2.4 * n3(u, 1.8)), k = clamp(0.5 + n3(u, 5), 0, 1); return [mixRgb(mixRgb([0.62, 0.36, 0.13], [0.42, 0.2, 0.09], s), [0.68, 0.5, 0.22], k * 0.6), K.ground]; }, blades: 16000,
  grass: (u, _h, r) => (n3(u, 2.6, 4) > -0.1 ? [0.22 + 0.36 * r.next(), mixRgb([0.42, 0.29, 0.08], [0.72, 0.55, 0.2], r.next())] : null),
  far(p) { const { r } = p; p.scatter(9, (u) => nearTo(u, POLE, 0.3), (u) => { const h = r.range(2.2, 3.4); p.put(u, () => tree(p, h, [0.1, 0.12, 0.03], [0.42, 0.36, 0.09], { flat: 0.35, leaves: 60, lean: 0.4 })); p.post(u, 0.18, h * 0.5); }); p.scatter(12, () => false, (u) => p.put(u, () => rock(p, r.range(0.2, 0.7), [0.5, 0.3, 0.16]))); },
};
const hollow: Dress = {
  paint: (u, h) => { const rim = smoothstep(HOLE + 0.25, HOLE + 0.03, u.angleTo(SPOT.hole)); return [mixRgb(mixRgb([0.12, 0.1, 0.17], [0.26, 0.22, 0.34], clamp(0.5 + h * 0.6, 0, 1)), [0.62, 0.45, 0.85], rim * 0.8), K.stone]; }, blades: 9000,
  grass: (u, h, r) => (u.angleTo(SPOT.hole) > HOLE + 0.14 && h < 0.1 ? [0.12 + 0.16 * r.next(), mixRgb([0.12, 0.13, 0.22], [0.32, 0.3, 0.5], r.next())] : null),
  far(p) { const { r } = p; const cr = (s: number) => crystal(p, s); for (let i = 0; i < 26; i++) { const u = off(SPOT.hole, HOLE + r.range(0.05, 0.2), i * 2.4), s = r.range(0.4, 1.5); if (u.angleTo(v(0.1, 0.8, 0.6).normalize()) < 0.16) continue; p.put(u, () => cr(s), { to: SPOT.hole, spin: Math.PI }); if (s > 0.9) p.post(u, 0.3, s); } p.scatter(30, (u) => u.angleTo(SPOT.hole) < HOLE + 0.3 || nearTo(u, POLE, 0.15), (u) => p.put(u, () => (r.chance(0.4) ? cr(r.range(0.3, 1)) : rock(p, r.range(0.3, 0.9), [0.2, 0.17, 0.27])))); },
};
function crystal(p: Put, s: number) { const { c, r } = p; for (let i = 0; i < 4; i++) { const h = s * r.range(0.45, 1), w = h * 0.16, col = mixRgb([0.4, 0.2, 0.85], [0.85, 0.5, 0.95], r.next()); c.at(r.range(-0.2, 0.2) * s, -0.1, r.range(-0.2, 0.2) * s, () => { c.mat('gloss', col, 0); c.lathe([[w * 0.8, 0], [w, h * 0.7], [0.001, h]], 6); c.mat('glow', col, 0.35); c.lathe([[w * 0.5, 0.02], [w * 0.55, h * 0.6], [0.001, h * 0.86]], 6); }, r.next() * 6, r.range(-0.4, 0.4), r.range(-0.4, 0.4)); } }
const unripe: Dress = {
  paint: (u) => { const s = Math.abs(Math.sin(Math.atan2(u.z, u.x) * 5 + 1.2 * n3(u, 1.4))), k = smoothstep(0.02, 0.2, s); return [mixRgb([0.36, 0.52, 0.16], mixRgb([0.16, 0.38, 0.1], [0.24, 0.46, 0.13], clamp(0.5 + n3(u, 3), 0, 1)), k), K.ground]; }, blades: 14000,
  grass: (u, _h, r) => (nearTo(u, SPOT.stump, 0.1) ? null : n3(u, 3, 2) > 0 ? [0.08 + 0.12 * r.next(), mixRgb([0.2, 0.44, 0.12], [0.5, 0.66, 0.24], r.next())] : null),
  far(p) {
    const { c, r } = p, G: Rgb = [0.24, 0.46, 0.14], no = (u: V3) => nearTo(u, SPOT.stump, 0.3) || nearTo(u, POLE, 0.2);
    // Trees that have only got as far as the idea.
    p.scatter(12, no, (u) => { const h = r.range(1.2, 2.4); p.put(u, () => { c.mat('plain', G); c.tube([v(0, -0.1, 0), v(0, h * 0.6, 0)], [0.16, 0.13], 10); c.ball(0, h * 0.8, 0, [h * 0.3, h * 0.34, h * 0.3], 16, 0.06, h, (_x, y) => mixRgb(G, [0.5, 0.7, 0.3], clamp(y, 0, 1) * 0.6)); }); p.post(u, 0.3, h); });
    // Cows, in outline.
    p.scatter(4, no, (u) => { p.put(u, () => { c.mat('plain', [0.32, 0.54, 0.22]); c.ball(0, 0.75, 0, [0.42, 0.42, 0.75], 14, 0.05); c.ball(0, 1.02, -0.85, [0.2, 0.22, 0.3], 10, 0.04); for (const x of [-0.24, 0.24]) for (const z of [-0.45, 0.45]) c.rod([x, 0, z], [x, 0.6, z], 0.11, 0.12, 8); }); p.post(u, 0.55, 1); });
    p.scatter(22, no, (u) => p.put(u, () => { const h = r.range(0.25, 0.7); c.mat('plain', [0.3, 0.52, 0.18]); c.rod([0, 0, 0], [0.05, h, 0], 0.03, 0.025); c.mat('plain', [0.55, 0.7, 0.34]); c.ball(0.05, h + 0.09, 0, [0.08, 0.13, 0.08], 9); }));
  },
};
const bruise: Dress = {
  paint: (u, h, st) => { let d = 9; for (const w of WORMHOLES) d = Math.min(d, u.angleTo(w) * 17); const k = clamp(0.5 + n3(u, 2.4, 3) * 0.9, 0, 1), b = mixRgb(mixRgb([0.2, 0.1, 0.06], [0.33, 0.2, 0.08], k), [0.2, 0.08, 0.17], smoothstep(0.55, 0.85, 0.5 + n3(u, 1.6, 8))); void h; void st; return [mixRgb([0.018, 0.01, 0.012], b, smoothstep(0.9, 2.1, d)), K.rot]; }, blades: 12000,
  grass: (u, _h, r) => { for (const w of WORMHOLES) if (u.angleTo(w) * 17 < 2.4) return null; return n3(u, 3, 3) > 0.05 ? [0.16 + 0.26 * r.next(), mixRgb([0.2, 0.15, 0.05], [0.36, 0.3, 0.13], r.next())] : null; },
  far(p) {
    const { c, r } = p, hole = (u: V3, a: number) => WORMHOLES.some((w) => u.angleTo(w) < a), no = (u: V3) => hole(u, 0.17) || nearTo(u, POLE, 0.15) || nearTo(u, SPOT.pip, 0.12);
    p.scatter(34, no, (u, i) => { const h = r.range(0.35, i < 7 ? 2.4 : 1); p.put(u, () => { const a = r.range(-0.2, 0.2); c.mat('plain', [0.5, 0.42, 0.3]); c.at(0, 0, 0, () => { c.lathe([[h * 0.12, -0.1], [h * 0.08, h * 0.4], [h * 0.1, h * 0.72]], 9); const cap = r.pick([[0.42, 0.1, 0.1], [0.36, 0.2, 0.36], [0.5, 0.33, 0.12]] as Rgb[]); c.mat('gloss', cap, 0.7); c.lathe([[0.001, h * 0.98], [h * 0.2, h * 0.93], [h * 0.36, h * 0.77], [h * 0.38, h * 0.68]], 14); c.mat('plain', [0.35, 0.28, 0.22]); c.lathe([[h * 0.38, h * 0.68], [h * 0.09, h * 0.72]], 14); c.mat('glow', [0.6, 0.95, 0.4], 1.1); for (let k = 0; k < 5; k++) { const w = k * 2.4, q = 0.12 + 0.2 * r.next(); c.ball(Math.cos(w) * h * q, h * (0.94 - q * 0.42), Math.sin(w) * h * q, h * 0.028, 5); } }, 0, a, a); }); if (h > 1.3) p.post(u, h * 0.13, h * 0.8); });
    // It was a nice one, once.
    const B = off(SPOT.pip.clone().normalize(), 0.24, 1.9); p.put(B, () => c.at(0, 0, 0, () => bench(c, [0.17, 0.12, 0.1]), 0, 0, 0.13), { to: SPOT.pip }); p.post(B, 0.45, 0.6);
    p.scatter(8, no, (u) => { const h = r.range(1.6, 2.8); p.put(u, () => { c.mat('bark', [0.1, 0.075, 0.07]); const pts = [v(0, -0.2, 0), v(0.1, h * 0.4, 0), v(0.05, h * 0.8, 0.2), v(0.3, h, 0.4)]; c.tube(pts, [0.16, 0.12, 0.07, 0.015], 7, 0.15); for (let i = 0; i < 6; i++) { const y = h * r.range(0.4, 0.9), a = r.next() * TAU, l = h * r.range(0.2, 0.4); c.rod([0.07, y, 0.05], [0.07 + Math.cos(a) * l, y + l * 0.3, Math.sin(a) * l], 0.035, 0.006, 5); } }); p.post(u, 0.18, h * 0.7); });
    p.put(off(B, 0.16, 0.4), () => { c.mat('bark', [0.16, 0.12, 0.1]); for (let i = 0; i < 7; i++) c.at(-1.5 + i * 0.5, -0.1, 0, () => c.box(0, 0, 0, 0.09, 0.8, 0.05), 0, 0, 0.35 * Math.sin(i * 2.3)); c.at(0, 0.45, 0.03, () => c.box(0, 0, 0, 3.2, 0.07, 0.04), 0, 0, -0.06); });
  },
};
const fresh = (n: Nature): Dress => ({
  paint: n === 'sea' ? (_u, h) => [h > 0.03 ? mixRgb([0.72, 0.6, 0.42], [0.16, 0.3, 0.07], smoothstep(0.2, 0.5, h)) : mixRgb([0.5, 0.5, 0.36], [0.04, 0.2, 0.22], smoothstep(-0.1, -0.9, h)), K.ground] : n === 'wild' ? (u, h) => [mixRgb(mixRgb([0.07, 0.05, 0.13], [0.16, 0.1, 0.26], clamp(0.5 + n3(u, 3), 0, 1)), [0.1, 0.32, 0.34], smoothstep(0.1, 0.9, h)), K.stone] : (u, h, st) => [mixRgb(mixRgb([0.1, 0.2, 0.04], [0.24, 0.32, 0.07], clamp(0.5 + n3(u, 3), 0, 1)), [0.34, 0.24, 0.14], smoothstep(0.02, 0.08, st) * 0.6 + (h > 0.5 ? 0.1 : 0)), K.ground],
  blades: 24000,
  grass: (u, h, r) => { if (nearTo(u, POLE, 0.08) || (n === 'sea' && h < 0.4)) return null; if (n === 'wild') return n3(u, 3) > -0.1 ? [r.chance(0.12) ? -(0.3 + 0.3 * r.next()) : 0.16 + 0.3 * r.next(), r.chance(0.12) ? [0.4, 0.95, 1] : mixRgb([0.1, 0.16, 0.34], [0.24, 0.5, 0.55], r.next())] : null; return r.chance(0.1) ? [-(0.24 + 0.2 * r.next()), r.pick([[0.9, 0.6, 0.65], [0.95, 0.85, 0.5], [0.9, 0.88, 0.85]] as Rgb[])] : [0.2 + 0.28 * r.next(), mixRgb([0.14, 0.32, 0.04], [0.46, 0.56, 0.12], r.next())]; },
  far(p) {
    const { c, r } = p, B = SPOT.seedbed.clone().normalize(), no = (u: V3) => nearTo(u, B, 0.34) || nearTo(u, POLE, 0.18) || (n === 'sea' && p.b.ground(u) < 0.3);
    // Everything is new, so everything is small.
    p.scatter(n === 'sea' ? 9 : 13, no, (u) => { const h = r.range(1, 1.9); p.put(u, () => (n === 'wild' ? (r.chance(0.5) ? crystal(p, h) : tree(p, h, [0.12, 0.08, 0.35], [0.35, 0.75, 0.9], { leaves: 44, trunk: [0.12, 0.09, 0.16] })) : tree(p, h, [0.08, 0.2, 0.03], [0.5, 0.6, 0.14], { leaves: 50, fruit: n === 'warm' ? [0.95, 0.6, 0.15] : undefined }))); p.post(u, 0.15, h * 0.6); });
    p.put(B, () => bench(c, [0.45, 0.3, 0.17]), { to: v(-0.3, 0.3, 0.9) }); p.post(B, 0.45, 0.6);
  },
});
export const dressOf = (id: WorldId, n: Nature = 'warm'): Dress => (id === 'fresh' ? fresh(n) : { step, pond, winder, snow, storm, desert, mountain, city, ring, hollow, unripe, bruise }[id]);

/** The inside of the hollow one: what she has kept. */
export function inside(p: Put) {
  const { c, r } = p, H = SPOT.hole, desk = DESK;
  p.put(desk, () => { c.mat('bark', [0.3, 0.16, 0.1]); c.box(0, 0.78, 0, 1.9, 0.07, 0.85); for (const x of [-0.8, 0.8]) c.box(x, -0.4, 0, 0.12, 1.2, 0.7); c.mat('plain', [0.7, 0.63, 0.5]); c.box(-0.45, 0.85, 0.05, 0.5, 0.05, 0.36); c.box(0.02, 0.85, 0.12, 0.3, 0.14, 0.24); c.mat('plain', [0.35, 0.1, 0.09]); c.box(0.02, 0.99, 0.12, 0.32, 0.05, 0.25); c.at(0.68, 0.85, 0.15, () => lantern(c, 0, 10)); }, { to: H }); p.post(desk, 0.75, 1);
  // Shelves of jars, and in each jar a world that is over.
  for (let k = 0; k < 9; k++) { const u = off(H, 1.05 + 0.5 * (k % 3), k * 0.698 + 0.4); if (u.angleTo(desk) < 0.3) continue; p.put(u, () => { c.mat('bark', [0.24, 0.13, 0.085]); for (const x of [-1.05, 1.05]) c.box(x, -0.5, 0, 0.08, 2.75, 0.4); for (let y = 0; y < 4; y++) c.box(0, 0.12 + y * 0.62, 0, 2.1, 0.05, 0.4); for (let y = 0; y < 3; y++) for (let i = 0; i < 6; i++) { if (r.chance(0.12)) continue; const R = r.range(0.07, 0.13), a: Rgb = hsl(r.next(), 0.5, 0.35), b: Rgb = hsl(r.next(), 0.3, 0.6), s = r.next() * 30; c.at(-0.85 + i * 0.34, 0.17 + y * 0.62, 0, () => { c.mat('gloss', a, 0.5); c.ball(0, 0.19, 0, R, 10, 0, 0, (x, yy, z) => mixRgb(a, b, smoothstep(0, 0.25, wobble.get(x * 2 + s, yy * 2.5, z * 2)))); c.mat('glow', b, 0.25); c.lathe([[R * 0.7, 0.003], [R * 0.7, 0.02]], 12); c.mat('gloss', [0.55, 0.5, 0.4], 0.1); c.lathe([[0.14, 0], [0.145, 0.03]], 12); c.lathe([[0.09, 0.37], [0.09, 0.42], [0.001, 0.43]], 10); }); } }, { to: desk }); p.post(u, 0.6, 2, true); }
  for (let i = 0; i < 16; i++) { const u = off(H, HOLE + r.range(0.1, 0.24), i * 0.41); p.put(u, () => crystal(p, r.range(0.4, 1.1))); }
  p.scatter(18, (u) => u.angleTo(H) < HOLE + 0.4 || u.angleTo(desk) < 0.4 || p.b.solids.some((s) => s.a.clone().normalize().angleTo(u) < 0.13), (u) => p.put(u, () => { const h = r.range(0.7, 1.9); tree(p, h, [0.09, 0.05, 0.2], [0.42, 0.3, 0.62], { leaves: 36, trunk: [0.16, 0.12, 0.17] }); }));
}
/** What comes up in the desert once somebody has seen to it. */
export const afterRain = (u: V3, r: Rng): [number, Rgb] | null => { const f = n3(u, 2.4, 6); if (nearTo(u, SPH, 0.07) || nearTo(u, PYR, 0.14) || f < -0.25) return null; return r.chance(0.34) ? [-(0.2 + 0.24 * r.next()), r.pick([[0.95, 0.45, 0.1], [0.85, 0.12, 0.3], [0.95, 0.75, 0.2], [0.75, 0.4, 0.85]] as Rgb[])] : [0.1 + 0.16 * r.next(), mixRgb([0.22, 0.32, 0.06], [0.5, 0.52, 0.14], r.next())]; };
/** The tree that was waiting in the dry bed. */
export function late(p: Put) { const { c, r } = p; tree(p, 3.1, [0.4, 0.1, 0.16], [0.95, 0.5, 0.5], { leaves: 90, trunk: [0.32, 0.2, 0.14], lean: 0.3 }); c.mat('glow', [1, 0.7, 0.4], 3); for (let i = 0; i < 12; i++) { const a = r.next() * TAU; c.ball(Math.cos(a) * r.range(0.5, 1.1), r.range(1.6, 2.7), Math.sin(a) * r.range(0.5, 1.1), 0.035, 6); } }
export const DESK = off(SPOT.hole, 1.75, 2.1);
