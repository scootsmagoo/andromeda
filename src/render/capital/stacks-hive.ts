import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { CRANE, DOORS, FOOT, LEDGES, LID, LIFT, PEAKS, PIECES, PITCH, RISE, RISER, RUST, STAIR, TAU, TURNS, WIDE, bridgeOf, floorAt, gangway, gapAt, high, inner, outer, peakOf, spot, stepsUp, type Cabin } from '../../universe/capital/stacks/hive';
import type { Lamp } from '../colonykit';
import { K, type Kit, type Signs } from '../stationkit';

/** Stack Forty from close by: what the skyline's drums and boxes cannot show. Each piece goes into whatever kit it is given, in patch metres. */
type P3 = [number, number, number];
export interface Art { /** What is always there. */ k: Kit; /** Lights of homes that are empty again once there is room elsewhere. */ b: Kit; signs: Signs; lamps: Lamp[] }
export const STEEL: Rgb = [0.13, 0.12, 0.115], PLANK: Rgb = [0.23, 0.14, 0.075], CONCRETE: Rgb = [0.3, 0.285, 0.26], BRASS: Rgb = [0.42, 0.27, 0.08], LEAF: Rgb = [0.1, 0.24, 0.05], CREAM: Rgb = [0.62, 0.54, 0.4];
const GLOW: readonly Rgb[] = [[1, 0.62, 0.26], [1, 0.72, 0.38], [1, 0.5, 0.18], [1, 0.8, 0.52], [0.45, 0.72, 1], [1, 0.42, 0.34], [0.72, 1, 0.5], [1, 0.66, 0.3]];
const NEON: readonly Rgb[] = [[1, 0.2, 0.3], [0.15, 0.8, 1], [1, 0.65, 0.1], [0.4, 1, 0.35], [0.9, 0.3, 1]];
export const CLOTHS: readonly Rgb[] = [[0.7, 0.66, 0.56], [0.62, 0.12, 0.09], [0.12, 0.3, 0.46], [0.7, 0.46, 0.1], [0.2, 0.4, 0.22], [0.55, 0.22, 0.42]];
const dull = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k], flat = (k: Kit, x0: number, y0: number, x1: number, y1: number, z: number) => k.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
const both = (k: Kit, a: P3, b: P3, c: P3, d: P3) => { k.quad(a, b, c, d); k.quad(d, c, b, a); };

/** One home's outside: a box out of a wall, with somebody in it. */
export function cabin(A: Art, c: Cabin, plain: boolean) {
  const { k } = A, r = new Rng(c.seed), p = spot(c.t, 1), W = c.w / 2, H = c.h, D = c.out, hue = RUST[c.c]!, g = r.pick(GLOW);
  k.at(p.x, c.y, p.z, () => {
    k.mat(dull(hue, r.range(0.55, 1.1)), c.kind % 3 === 0 ? K.hull : c.kind % 3 === 1 ? K.metal : K.wall, c.seed % 31);
    flat(k, -W, 0, W, H, D); k.quad([W, 0, D], [W, 0, -0.6], [W, H, -0.6], [W, H, D]); k.quad([-W, 0, -0.6], [-W, 0, D], [-W, H, D], [-W, H, -0.6]); k.quad([-W, H, D], [W, H, D], [W, H, -0.6], [-W, H, -0.6]); if (D > 0.5) k.quad([-W, 0, -0.6], [W, 0, -0.6], [W, 0, D], [-W, 0, D]);
    const ww = W * r.range(0.3, 0.62), wx = r.range(-1, 1) * (W - ww - 0.25), y0 = 0.85, y1 = Math.min(H - 0.3, r.range(1.75, 2.1)), z = D + 0.03;
    const q = c.lit === 2 ? A.b : k; if (c.lit) { q.glow(g, c.lit === 2 ? 0.95 : 1.15); if (q === k) flat(k, wx - ww, y0, wx + ww, y1, z); else q.at(p.x, c.y, p.z, () => flat(q, wx - ww, y0, wx + ww, y1, z), p.r); }
    if (c.lit !== 1) { k.mat([0.02, 0.025, 0.03], K.glass); flat(k, wx - ww, y0, wx + ww, y1, z - 0.012); }
    if (plain) return; k.mat(dull(CREAM, 0.5)); k.box(wx, y0 - 0.1, D + 0.07, ww * 2 + 0.2, 0.08, 0.2); flat(k, wx - 0.035, y0, wx + 0.035, y1, z + 0.02);
    switch (c.kind) {
      case 0: case 6: { // A balcony, and a garden in tins.
        const bw = Math.min(W - 0.1, ww + 0.5); k.mat(STEEL).box(wx, 0.02, D + 0.5, bw * 2, 0.07, 1); for (const y of [0.5, 0.95]) k.box(wx, y, D + 0.98, bw * 2, 0.04, 0.04); for (const s of [-1, 1]) { k.box(wx + s * bw, 0.5, D + 0.5, 0.04, 0.5, 1); } for (let i = 0; i < 4; i++) { const x = wx + (i - 1.5) * bw * 0.45; k.mat(r.pick(RUST)).box(x, 0.09, D + 0.84, 0.24, 0.24, 0.2); k.mat(dull(LEAF, r.range(0.7, 1.9)), K.leaf).ball(x, 0.48, D + 0.84, r.range(0.18, 0.34), 5); } break; }
      case 1: k.mat([0.55, 0.55, 0.52]); k.at(W * 0.6, H - 0.5, D + 0.5, () => k.lathe([[0.02, 0], [0.3, 0.06], [0.46, 0.2], [0.44, 0.2], [0.02, 0.03]], 8), 0, 1 + r.range(-0.4, 0.4), 0); k.mat(STEEL).box(W * 0.6, H - 0.62, D + 0.22, 0.05, 0.05, 0.5); break;
      case 2: k.mat([0.5, 0.49, 0.45], K.radiator).box(-wx * 0.9, 0.3, D + 0.22, 0.8, 0.5, 0.42); k.mat(STEEL).box(-wx * 0.9 + 0.3, -1.3, D + 0.1, 0.05, 1.6, 0.05); break;
      case 3: for (const s of [-1, 1]) { k.mat(dull(r.pick(CLOTHS), 0.6)); k.box(wx + s * (ww + 0.22), y0 - 0.02, D + 0.05, 0.4, y1 - y0 + 0.04, 0.05); } break;
      case 4: case 9: k.mat(dull(r.pick(CLOTHS), 0.8), K.leaf); k.quad([wx - ww - 0.15, y1 + 0.02, D + 0.75], [wx + ww + 0.15, y1 + 0.02, D + 0.75], [wx + ww + 0.15, y1 + 0.36, D + 0.02], [wx - ww - 0.15, y1 + 0.36, D + 0.02]); break;
      case 5: k.mat(r.pick([STEEL, BRASS, [0.1, 0.2, 0.26]])).box(W - 0.22, -0.3, D + 0.1, 0.14, H + 0.5, 0.14); k.box(W - 0.7, H * 0.4, D + 0.1, 1, 0.12, 0.12); break;
      case 7: { const a = A.lamps; k.glow(g, 3).box(-W * 0.7, H - 0.5, D + 0.25, 0.16, 0.16, 0.16); void a; break; }
      case 8: { const n = r.pick(NEON); k.glow(n, 1.6); const x = W * 0.72, h = r.range(0.7, 1.5); k.box(x, 0.5, D + 0.14, 0.08, h, 0.1); k.box(x - 0.2, 0.5 + h, D + 0.14, 0.48, 0.08, 0.1); break; }
      default: if (r.chance(0.5)) { k.mat(dull(LEAF, 1.2), K.leaf); for (let i = 0; i < 3; i++) k.ball(wx + (i - 1) * ww * 0.8, y0 + 0.04 - i * 0.05, D + 0.2, 0.16, 5); }
    }
  }, p.r);
}

/** Ground floors: what stands along the wall of the street at `t`, `w` metres of it. Returns what it is. */
export function front(A: Art, t: number, w: number, seed: number, door: string | null): string {
  const { k } = A, r = new Rng(seed), p = spot(t, 0), W = w / 2, H = 3.45, hue = r.pick(RUST), q = r.next(), sort = door ? 'home' : q < 0.3 ? 'home' : q < 0.66 ? 'shop' : q < 0.82 ? 'shutter' : 'works', g = r.pick(GLOW);
  k.at(p.x, p.y, p.z, () => {
    // Each keeps to its own level, as a house on a hill does, with a plinth to take up the slope.
    k.mat(dull(hue, 0.8), r.chance(0.5) ? K.wall : K.metal, seed % 29); flat(k, -W, -0.6, W, H, 0.02); k.mat(STEEL).box(0, H - 0.1, 0.1, w, 0.16, 0.3);
    if (sort === 'home') {
      const c: Rgb = door ? [0.06, 0.3, 0.33] : r.pick([[0.34, 0.07, 0.05], [0.08, 0.2, 0.28], [0.3, 0.2, 0.05], [0.1, 0.22, 0.1]] as Rgb[]), x = -W * 0.35; k.mat(CREAM).box(x, -0.1, 0.05, 1.2, 2.3, 0.12); k.mat(c).box(x, -0.05, 0.1, 0.96, 2.1, 0.1); k.mat(BRASS).box(x + 0.34, 0.95, 0.17, 0.07, 0.07, 0.06); k.glow([1, 0.7, 0.34], door ? 6 : 2.4).box(x, 2.28, 0.2, door ? 0.4 : 0.22, 0.14, 0.16);
      k.glow(g, 1.1); flat(k, W * 0.16, 0.95, W * 0.8, 2.05, 0.05); k.mat(CREAM); flat(k, W * 0.46, 0.95, W * 0.5, 2.05, 0.07); k.mat(dull(r.pick(CLOTHS), 0.7), K.leaf); both(k, [W * 0.16, 1.2, 0.08], [W * 0.34, 1.2, 0.08], [W * 0.34, 2.05, 0.08], [W * 0.16, 2.05, 0.08]);
      for (let i = 0; i < 3; i++) { k.mat(r.pick(RUST)).box(W * (0.2 + i * 0.27), 0, 0.28, 0.3, 0.28, 0.3); k.mat(dull(LEAF, r.range(0.8, 2)), K.leaf).ball(W * (0.2 + i * 0.27), 0.5, 0.28, r.range(0.2, 0.36), 6); }
      if (door) A.lamps.push({ ...at(p, x, 2.2, 0.7), c: [1, 0.7, 0.36], p: 5, r: 9, far: true });
    } else if (sort === 'shop') {
      const n = r.pick(NEON), c = dull(r.pick(CLOTHS), 0.85), c2 = CLOTHS[0]!; k.glow([1, 0.76, 0.46], 1.5); flat(k, -W + 0.25, 0.9, W - 0.25, 2.5, 0.04); k.mat(PLANK).box(0, 0, 0.45, w - 0.4, 0.95, 0.75, 0.02); k.mat(dull(PLANK, 0.7)); for (const y of [1.5, 2.05]) k.box(0, y, 0.2, w - 0.6, 0.05, 0.28);
      for (let i = 0; i < 9; i++) { const x = -W + 0.5 + ((w - 1) * i) / 8; k.mat(r.pick(RUST), K.leaf).box(x, 0.95, 0.5 + r.range(-0.1, 0.1), 0.34, r.range(0.12, 0.34), 0.34); if (i % 2) k.mat(r.pick(CLOTHS)).box(x, i % 4 === 1 ? 1.55 : 2.1, 0.2, 0.22, 0.26, 0.2); }
      for (let i = 0; i < 6; i++) { k.mat(i % 2 ? c : c2, K.leaf); const a = -W + (w * i) / 6, b = a + w / 6; both(k, [a, 2.45, 1.45], [b, 2.45, 1.45], [b, 3.05, 0.05], [a, 3.05, 0.05]); both(k, [a, 2.24, 1.47], [b, 2.24, 1.47], [b, 2.45, 1.45], [a, 2.45, 1.45]); }
      k.at(0, 3.42, 0.25, () => { k.mat([0.03, 0.03, 0.035]).box(0, 0, 0, w * 0.8, 0.62, 0.16); k.text(A.signs, r.pick(SHOPS), 0, 0.31, 0.1, 0.42, n, 3, w * 0.74); }); A.lamps.push({ ...at(p, 0, 2.2, 0.9), c: [1, 0.72, 0.4], p: 4.5, r: 8, far: r.chance(0.5) }, { ...at(p, 0, 3.7, 0.9), c: n, p: 2.5, r: 6 });
    } else if (sort === 'shutter') { k.mat([0.24, 0.25, 0.26], K.radiator); flat(k, -W + 0.3, 0, W - 0.3, 2.6, 0.06); k.mat(STEEL).box(0, 2.6, 0.2, w - 0.4, 0.4, 0.34); k.mat(PLANK).box(W * 0.5, 0, 0.5, 0.7, 0.6, 0.6, 0.02); k.box(W * 0.42, 0.6, 0.45, 0.5, 0.44, 0.5, 0.02); }
    else { k.mat([0.05, 0.05, 0.055]); flat(k, -W + 0.3, 0, W - 0.3, 2.7, 0.04); k.glow([1, 0.5, 0.16], 1.6).box(0, 2.45, 0.1, w * 0.5, 0.07, 0.07); k.mat(BRASS); for (let i = 0; i < 4; i++) k.at(-W + 0.6 + i * 0.55, 0, 0.35, () => k.lathe([[0.2, 0], [0.2, 0.8 + 0.3 * (i % 2)], [0.06, 1.1 + 0.3 * (i % 2)]], 8)); k.mat(STEEL).box(W * 0.45, 0, 0.5, 1.1, 0.9, 0.6, 0.02); A.lamps.push({ ...at(p, 0, 2.3, 0.5), c: [1, 0.5, 0.2], p: 3, r: 6 }); }
  }, p.r);
  return sort;
}
const SHOPS = ['Noodles', 'Keys cut', 'Teeth', 'Lamps', 'Hats', 'Third hand', 'Buttons', 'Soup', 'Radios', 'Shoes', 'Bread', 'Hens', 'Batteries', 'Haircuts', 'Dumplings', 'Ladders', 'Beds by the hour', 'Tea', 'String', 'Fish, mostly', 'Knives', 'Kettles'];
const at = (p: { x: number; y: number; z: number; r: number }, u: number, y: number, v: number) => ({ x: p.x + Math.cos(p.r) * u + Math.sin(p.r) * v, y: p.y + y, z: p.z - Math.sin(p.r) * u + Math.cos(p.r) * v });

/** Ten degrees of street: deck, kerb, rail, a lamp now and then, and the underside that those below look up at. */
export function street(A: Art, k0: number, i: number, r: Rng) {
  const { k } = A, t0 = k0 + i / PIECES, t1 = t0 + 1 / PIECES, c = (t: number, u: number, y: number): P3 => { const p = spot(t, u); return [p.x, p.y + y, p.z]; };
  for (let j = 0; j < 2; j++) { const a = t0 + (j / 2) / PIECES, b = a + 0.5 / PIECES; k.mat(dull(r.chance(0.3) ? PLANK : CONCRETE, r.range(0.75, 1.1)), r.chance(0.4) ? K.tile : K.deck, i); k.quad(c(b, -0.05, 0), c(a, -0.05, 0), c(a, 1.06, 0), c(b, 1.06, 0)); }
  k.mat(dull(STEEL, 1.3), K.hull, 3); k.quad(c(t0, 1.06, -0.55), c(t1, 1.06, -0.55), c(t1, 1.06, 0.02), c(t0, 1.06, 0.02)); k.quad(c(t0, 0.9, -0.55), c(t1, 0.9, -0.55), c(t1, 1.06, -0.55), c(t0, 1.06, -0.55));
  for (let j = 0; j < 4; j++) { const a = t0 + j / 4 / PIECES, b = a + 0.25 / PIECES; if (gapAt((a + b) / 2, outer(a))) continue; k.mat(j % 2 ? STEEL : dull(STEEL, 0.8)); for (const y of [1, 0.55]) { const h = 0.06; k.quad(c(a, 1, y), c(b, 1, y), c(b, 1, y + h), c(a, 1, y + h)); k.quad(c(b, 0.99, y), c(a, 0.99, y), c(a, 0.99, y + h), c(b, 0.99, y + h)); } const p = spot(a, 1); k.at(p.x, p.y, p.z, () => k.box(0, -0.1, 0, 0.07, 1.14, 0.07), p.r);
    if (r.chance(0.3)) { const q = spot((a + b) / 2, 0.95); k.at(q.x, q.y, q.z, () => { k.mat(r.pick(RUST)).box(0, -0.06, 0, 1.1, 0.4, 0.36); k.mat(dull(LEAF, r.range(0.7, 2)), K.leaf); for (let n = -1; n < 2; n++) k.ball(n * 0.36, 0.5, 0, r.range(0.2, 0.34), 5); }, q.r); } }
  if (i % 3 === 1) { // A lamp on a pole, and bulbs on a wire from it to the wall.
    const t = t0 + 0.5 / PIECES, p = spot(t, 0.97), w = spot(t, 0.02); if (!gapAt(t, outer(t))) { k.mat(STEEL); k.rod([p.x, p.y, p.z], [p.x, p.y + 3.6, p.z], 0.06, 5); k.glow([1, 0.7, 0.36], 4); k.ball(p.x, p.y + 3.55, p.z, 0.17, 6); A.lamps.push({ x: p.x, y: p.y + 3.3, z: p.z, c: [1, 0.66, 0.34], p: 7, r: 13, far: true }); const col = r.pick([[1, 0.7, 0.4], [1, 0.35, 0.2], [0.5, 0.9, 1], [1, 0.85, 0.5]] as Rgb[]); for (let n = 1; n < 7; n++) { const f = n / 7, y = p.y + 3.5 - Math.sin(f * Math.PI) * 0.5; k.glow(n % 2 ? col : [1, 0.75, 0.45], 2).box(p.x + (w.x - p.x) * f, y, p.z + (w.z - p.z) * f, 0.1, 0.13, 0.1); } } }
  // A bracket underneath, for those who look up.
  if (i % 2 === 0) { const t = t0, a = spot(t, 1), y = a.y; k.mat(dull(STEEL, 0.9)); const q = spot(t, 1.0); k.at(q.x, y, q.z, () => { k.box(0, -0.7, -0.25, 0.16, 0.5, 0.5); }, q.r); }
}
/** Planks on two cables, with bulbs along it. */
export function bridge(A: Art, b: { x: number; z: number; r: number; hx: number }, y: number, half: number, r: Rng) {
  const { k } = A; k.at(b.x, y, b.z, () => {
    const L = b.hx, n = Math.round(L / 0.45); for (let i = 0; i < n; i++) { k.mat(dull(PLANK, r.range(0.7, 1.5))).box(-L + ((i + 0.5) * 2 * L) / n, -0.1, r.range(-0.04, 0.04), (2 * L) / n - 0.05, 0.09, half * 2 + r.range(-0.1, 0.2)); }
    k.mat(STEEL); for (const s of [-1, 1]) { k.box(0, -0.3, s * half * 0.8, L * 2, 0.2, 0.12); for (const h of [0.5, 1]) k.box(0, h, s * half, L * 2, 0.05, 0.05); const m = Math.max(2, Math.round(L / 1.6)); for (let i = 0; i <= m; i++) k.box(-L + (2 * L * i) / m, -0.1, s * half, 0.06, 1.14, 0.06); }
    const m = Math.max(2, Math.round(L / 1.3)); for (let i = 0; i <= m; i++) k.glow(i % 3 ? [1, 0.72, 0.4] : [1, 0.4, 0.22], 2.2).box(-L + (2 * L * i) / m, 1.08, half, 0.1, 0.13, 0.1);
  }, b.r); for (let s = -1; s <= 1; s += 2 / Math.max(1, Math.round(b.hx / 6))) { const c = Math.cos(b.r), d = -Math.sin(b.r); A.lamps.push({ x: b.x + c * s * b.hx * 0.9, y: y + 1.6, z: b.z + d * s * b.hx * 0.9, c: [1, 0.65, 0.34], p: 4, r: 9, far: s === -1 }); }
}

/** The top: a yard like any other, with the whole planet round it. */
export function summit(A: Art, r: Rng) {
  const { k } = A, Y = high(TURNS), R = inner(TURNS); k.at(0, Y, 0, () => { k.mat(CONCRETE, K.tile); const n = 28; k.lathe([[R + 0.4, 0], [R * 0.5, 0.005], [0, 0.01]], n); });
  for (let i = 0; i < Math.floor(PIECES * LID); i++) { const a = (i / PIECES) * TAU, b = ((i + 1) / PIECES) * TAU, q = (w: number, a: number, y: number): P3 => [Math.cos(a) * w, Y + y, Math.sin(a) * w], R1 = outer(TURNS) + 0.1; k.mat(dull(PLANK, r.range(0.8, 1.4)), K.deck).quad(q(R, b, 0.004), q(R, a, 0.004), q(R1, a, 0.004), q(R1, b, 0.004)); k.mat(STEEL); k.quad(q(R1, a, -0.4), q(R1, b, -0.4), q(R1, b, 0), q(R1, a, 0)); k.quad(q(R, a, -0.4), q(R, b, -0.4), q(R1, b, -0.4), q(R1, a, -0.4)); for (const y of [0.55, 1]) { k.quad(q(R1, a, y), q(R1, b, y), q(R1, b, y + 0.06), q(R1, a, y + 0.06)); k.quad(q(R1, b, y), q(R1, a, y), q(R1, a, y + 0.06), q(R1, b, y + 0.06)); } k.rod(q(R1, a, 0), q(R1, a, 1.05), 0.04, 4); if (i % 3 === 0) k.rod(q(R1 - 0.4, a, -0.3), q(R - 1, a, -4.2), 0.1, 4); if (i % 2 === 0) k.glow([1, 0.7, 0.4], 4).box(...q(R1, a, 1.1), 0.12, 0.15, 0.12); }
  // The tank the whole floor drinks from, with its lid and its ladder; tables; the bell; the crane's foot.
  k.at(5.4, Y, 4.6, () => { k.mat([0.07, 0.2, 0.24], K.hull, 5).lathe([[3.05, 0], [3.05, 9], [2.4, 9.8], [0.3, 10.4]], 18); k.mat(BRASS); for (const y of [0.6, 3.4, 6.2, 8.7]) k.lathe([[3.1, y], [3.16, y + 0.05], [3.16, y + 0.22], [3.1, y + 0.28]], 18); k.at(0, 4.9, 0, () => { for (const a of [0, Math.PI / 2, Math.PI, 4.71]) k.at(Math.sin(a) * 3.2, 0, Math.cos(a) * 3.2, () => { k.text(A.signs, '80', 0, 0, 0, 2, CREAM, 0.7); }, a); }); });
  for (const [x, z] of [[-6.5, 5.5], [-3.2, 7.6], [0.6, 8.4]] as const) k.at(x, Y, z, () => { k.mat(PLANK).box(0, 0.7, 0, 1.7, 0.07, 0.9, 0.02); for (const s of [-1, 1]) { k.box(s * 0.7, 0, 0, 0.08, 0.7, 0.7); k.box(0, 0.4, s * 0.85, 1.7, 0.06, 0.3, 0.02); } k.mat([0.7, 0.66, 0.58]); for (let i = 0; i < 4; i++) k.at(-0.6 + i * 0.4, 0.77, (i % 2) * 0.3 - 0.15, () => k.lathe([[0.05, 0], [0.07, 0.11], [0.06, 0.11]], 7)); k.glow([1, 0.6, 0.25], 7).box(0, 0.78, 0, 0.1, 0.16, 0.1); }, r.range(-0.4, 0.4)); A.lamps.push({ x: -3, y: Y + 2.6, z: 6.5, c: [1, 0.62, 0.3], p: 9, r: 14, far: true }, { x: 6, y: Y + 3, z: -6, c: [1, 0.7, 0.4], p: 8, r: 14, far: true });
  k.at(0, Y, -9.4, () => { k.mat(PLANK); for (const s of [-1, 1]) k.box(s * 0.8, 0, 0, 0.16, 2.9, 0.16); k.box(0, 2.9, 0, 2, 0.16, 0.24); k.mat(BRASS); k.at(0, 1.75, 0, () => k.lathe([[0.48, 0], [0.42, 0.12], [0.3, 0.5], [0.24, 0.85], [0, 1]], 12)); });
  for (const s of [-1, 1]) k.at(-8.6, Y, -3.4 + s * 2.2, () => { const c = r.pick(RUST); k.mat(c, K.hull, 8).box(0, 0, 0, 3.6, 2.7, 3.4, 0.05); k.glow([1, 0.7, 0.36], 2); k.quad([1.83, 0.9, 1], [1.83, 0.9, -0.3], [1.83, 2, -0.3], [1.83, 2, 1]); k.mat(CREAM).box(1.8, 0, -0.95, 0.1, 2, 0.8); k.mat(STEEL).box(-0.6, 2.7, 0, 0.9, 0.6, 0.9); });
  // Crane: lattice where the far view has a stick.
  k.mat([0.5, 0.29, 0.05]); k.truss([CRANE.x, Y, CRANE.z], [CRANE.x, CRANE.y + 6, CRANE.z], 1.9, 0.16); k.truss([CRANE.x - 9, CRANE.y + 0.6, CRANE.z], [CRANE.x + CRANE.jib, CRANE.y + 0.6, CRANE.z], 1.5, 0.13); k.mat(CONCRETE).box(CRANE.x - 8, CRANE.y - 1.4, CRANE.z, 2.4, 2.2, 1.8); k.mat(STEEL); for (const x of [-8, CRANE.jib * 0.8]) k.rod([CRANE.x, CRANE.y + 6.4, CRANE.z], [CRANE.x + x, CRANE.y + 1.2, CRANE.z], 0.05, 4); k.mat(CREAM, K.hull).box(CRANE.x + 1.6, CRANE.y - 2.2, CRANE.z, 1.8, 2.1, 1.7, 0.05); k.glow([1, 0.1, 0.05], 12).box(CRANE.x, CRANE.y + 6.5, CRANE.z, 0.4, 0.4, 0.4);
}

/** Roofs with a life of their own. */
export function peakTop(A: Art, id: (typeof PEAKS)[number]['id'], r: Rng) {
  const p = peakOf(id), { k } = A, h = p.half, ix = -Math.sign(p.x), iz = -Math.sign(p.z); if (id === 'pitch') { pitch(A); return; }
  k.at(p.x, p.y, p.z, () => {
    k.mat(id === 'school' ? [0.16, 0.25, 0.27] : id === 'farm' ? [0.16, 0.1, 0.055] : dull(CONCRETE, 0.8), id === 'farm' ? K.leaf : K.tile).sheet([-h, 0.01, h], [2 * h, 0, 0], [0, 0, -2 * h], 3);
    k.mat(STEEL); const rail = (x: number, z: number, w: number, d: number) => { for (const y of [0.1, 0.5, 1]) k.box(x, y, z, Math.max(w, 0.07), 0.06, Math.max(d, 0.07)); }; rail(-ix * h, 0, 0, h * 2); rail(0, -iz * h, h * 2, 0); rail(ix * h, -iz * 2.2, 0, h * 2 - 4.4); rail(-ix * 2.2, iz * h, h * 2 - 4.4, 0);
    const lamp = (x: number, z: number, c: Rgb, q = 9) => { k.mat(STEEL).box(x, 0, z, 0.12, 4.6, 0.12); k.glow(c, 7).box(x, 4.5, z, 0.5, 0.16, 0.5); A.lamps.push({ x: p.x + x, y: p.y + 4.2, z: p.z + z, c, p: q, r: 17, far: true }); }; lamp(-ix * (h - 1), -iz * (h - 1), [1, 0.8, 0.5]); lamp(ix * (h - 1.2), -iz * (h - 1.2), [1, 0.72, 0.4]);
    if (id === 'school') { // Three shifts of forty. Lines on the ground for games, desks under an awning, a blackboard.
      k.mat([0.75, 0.72, 0.6]); for (let i = 0; i < 8; i++) { const x = ix * (h - 7.5), z = iz * (h - 9 + i * 1.05) - iz * 6; for (const q of [[0, 0.5, 1, 0.07], [0, -0.5, 1, 0.07], [0.5, 0, 0.07, 1], [-0.5, 0, 0.07, 1]] as const) k.box(x + q[0], 0.01, z + q[1], q[2], 0.015, q[3]); }
      k.at(-ix * 4.5, 0, -iz * 8.5, () => { k.mat(CREAM, K.hull, 4).box(0, 0, -3.8, 15, 3, 1.6, 0.04); k.mat([0.02, 0.05, 0.035]); k.quad([-4.4, 0.9, -2.97], [1.4, 0.9, -2.97], [1.4, 2.5, -2.97], [-4.4, 2.5, -2.97]); k.mat(PLANK).box(-1.5, 0.8, -2.9, 6.2, 0.08, 0.2); k.glow([0.9, 0.9, 0.8], 0.5); k.text(A.signs, 'Count what you can see', -1.5, 2.2, -2.94, 0.34, [0.9, 0.9, 0.82], 0.55); for (let i = 0; i < 24; i++) k.glow([0.9, 0.9, 0.82], 0.4).box(-4 + (i % 12) * 0.42, 1.2 + Math.floor(i / 12) * 0.4, -2.95, 0.04, 0.24, 0.02); for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { k.mat(PLANK).box(-4 + i * 1.5, 0.5, -0.9 + j * 1.5, 1, 0.06, 0.5); k.box(-4 + i * 1.5, 0, -0.9 + j * 1.5, 0.08, 0.5, 0.4); k.box(-4 + i * 1.5, 0.3, -0.3 + j * 1.5, 0.9, 0.05, 0.26); } k.mat([0.5, 0.16, 0.1], K.leaf); both(k, [-5.5, 3.1, 3.6], [3.5, 3.1, 3.6], [3.5, 3.4, -3], [-5.5, 3.4, -3]); k.mat(STEEL); for (const x of [-5.4, 3.4]) k.box(x, 0, 3.5, 0.1, 3.1, 0.1); k.glow([1, 0.75, 0.44], 1.6); for (let i = 0; i < 4; i++) k.quad([2.3 + i * 1.3, 1, -2.96], [3.3 + i * 1.3, 1, -2.96], [3.3 + i * 1.3, 2.1, -2.96], [2.3 + i * 1.3, 2.1, -2.96]); A.lamps.push({ x: p.x - ix * 4.5, y: p.y + 2.8, z: p.z - iz * 8.5, c: [1, 0.78, 0.5], p: 7, r: 12 }); }, iz > 0 ? 0 : Math.PI);
    } else if (id === 'farm') { // Everything that will grow in a tin, a bath or a boot.
      for (let j = 0; j < 7; j++) for (let i = 0; i < 2; i++) { const z = -h + 2.4 + j * 3.5, x = (i ? 1 : -1) * 6, L = 8.6; if (Math.sign(x) === ix && Math.sign(z) === iz && Math.abs(z) > 5) continue; k.mat(r.pick(RUST), K.metal).box(x, 0, z, L, 0.55, 1.3, 0.04); const c = dull(LEAF, r.range(0.7, 2)), f = r.pick([[0.8, 0.12, 0.05], [0.9, 0.55, 0.06], [0.75, 0.72, 0.6], [0.5, 0.16, 0.5]] as Rgb[]); for (let n = 0; n < 15; n++) { const u = x - L / 2 + 0.4 + (n * (L - 0.8)) / 14, s = r.range(0.24, 0.5); k.mat(dull(c, r.range(0.7, 1.3)), K.leaf).ball(u, 0.5 + s * 0.7, z + r.range(-0.25, 0.25), s, 5, s * r.range(0.8, 1.7)); if (n % 2) k.mat(f).ball(u + 0.1, 0.7 + s, z + 0.3, 0.09, 4); } }
      k.at(0, 0, -iz * (h - 3), () => { k.mat(PLANK).box(0, 0, 0, 3, 1.5, 2); k.mat(dull(RUST[0]!, 0.8)); k.quad([-1.7, 1.5, 1.2], [1.7, 1.5, 1.2], [1.7, 2.3, 0], [-1.7, 2.3, 0]); k.quad([1.7, 1.5, -1.2], [-1.7, 1.5, -1.2], [-1.7, 2.3, 0], [1.7, 2.3, 0]); });
      k.mat(STEEL); k.truss([-ix * (h - 2), 0, iz * 4], [-ix * (h - 2), 8, iz * 4], 0.9, 0.08);
    } else { // Forty kitchens on one roof, and one long table.
      for (let i = 0; i < 9; i++) { const a = i < 5, x = a ? -ix * (h - 1.4) : -ix * (h - 4.6) + (i - 5) * ix * 4.6, z = a ? -iz * (h - 3) + iz * i * 4.6 : -iz * (h - 1.4); k.at(x, 0, z, () => { const c = dull(r.pick(CLOTHS), 0.8); k.mat(r.pick(RUST), K.metal).box(0, 0, 0, 3.4, 0.95, 1.1, 0.03); k.mat(STEEL); for (const s of [-1, 1]) k.box(s * 1.7, 0, 0.4, 0.07, 2.6, 0.07); for (let j = 0; j < 3; j++) { k.mat([0.1, 0.1, 0.11]); k.at(-1 + j, 0.95, 0, () => k.lathe([[0.2, 0], [0.34, 0.22], [0.36, 0.34], [0.3, 0.3]], 9)); } k.glow([1, 0.36, 0.08], 5).box(0, 0.8, 0.57, 2.6, 0.08, 0.03); k.mat(c, K.leaf); both(k, [-1.9, 2.4, 1], [1.9, 2.4, 1], [1.9, 2.9, -0.7], [-1.9, 2.9, -0.7]); k.glow([1, 0.7, 0.4], 5).box(0, 2.25, 0.3, 0.16, 0.2, 0.16); k.mat([0.03, 0.03, 0.03]).box(0, 2.95, 0.1, 2.6, 0.5, 0.1); k.text(A.signs, r.pick(['Dumplings', 'Soup', 'Broth', 'Buns', 'Skewers', 'Porridge', 'Pickles', 'Pancakes', 'Hot noodles']), 0, 3.2, 0.17, 0.34, r.pick(NEON), 3.5, 2.4); A.lamps.push({ x: p.x + x, y: p.y + 2.2, z: p.z + z, c: [1, 0.55, 0.24], p: 4, r: 8 }); }, a ? (ix > 0 ? Math.PI / 2 : -Math.PI / 2) : iz > 0 ? 0 : Math.PI); }
      k.mat(PLANK).box(0, 0.7, 0, 13, 0.09, 1.2, 0.03); for (const s of [-1, 1]) k.box(0, 0.42, s * 1.15, 13, 0.07, 0.4, 0.02); for (let i = 0; i < 7; i++) k.box(-6 + i * 2, 0, 0, 0.12, 0.7, 0.9); for (let i = 0; i < 16; i++) { k.mat(r.pick([[0.7, 0.66, 0.56], [0.2, 0.34, 0.5], [0.6, 0.2, 0.12]] as Rgb[])); k.at(-6 + i * 0.8, 0.79, (i % 2 ? 1 : -1) * 0.34, () => k.lathe([[0.06, 0], [0.15, 0.09], [0.13, 0.09]], 8)); } k.glow([1, 0.6, 0.28], 5); for (let i = 0; i < 4; i++) k.box(-4.5 + i * 3, 0.8, 0, 0.12, 0.2, 0.12); A.lamps.push({ x: p.x, y: p.y + 2.2, z: p.z, c: [1, 0.62, 0.3], p: 7, r: 12, far: true });
    }
  });
}
function pitch(A: Art) {
  const q = peakOf('pitch'), { k } = A, P = PITCH, iz = -Math.sign(q.z), X = P.hx, Z = P.hz; k.at(q.x, P.y, q.z, () => {
    k.mat([0.06, 0.2, 0.05], K.leaf); for (let i = 0; i < 8; i++) { k.mat(i % 2 ? [0.055, 0.19, 0.045] : [0.08, 0.25, 0.06], K.leaf).quad([-X + (i * X) / 4, 0.01, Z], [-X + ((i + 1) * X) / 4, 0.01, Z], [-X + ((i + 1) * X) / 4, 0.01, -Z], [-X + (i * X) / 4, 0.01, -Z]); }
    k.mat(STEEL, K.hull, 3).box(0, -0.7, 0, X * 2 + 0.3, 0.68, Z * 2 + 0.3); for (let i = -3; i <= 3; i++) k.box(i * 5.4, -1.5, 0, 0.3, 0.8, Z * 2); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod([sx * X * 0.95, -1, sz * Z * 0.9], [sx * q.half * 0.9, -15, sz * q.half * 0.9], 0.3, 6);
    k.glow([0.9, 0.92, 0.85], 0.55); const line = (x: number, z: number, w: number, d: number) => k.box(x, 0.012, z, w, 0.012, d); line(0, Z - 0.6, X * 2 - 1.2, 0.12); line(0, -Z + 0.6, X * 2 - 1.2, 0.12); for (const x of [-X + 0.6, 0, X - 0.6]) line(x, 0, 0.12, Z * 2 - 1.2); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.at(Math.cos(a) * 3, 0.012, Math.sin(a) * 3, () => k.box(0, 0, 0, 0.12, 0.012, 0.8), -a); }
    for (const s of [-1, 1]) { k.mat([0.75, 0.74, 0.7]); k.box(s * (X - 0.7), 0, -2, 0.12, 2.1, 0.12); k.box(s * (X - 0.7), 0, 2, 0.12, 2.1, 0.12); k.box(s * (X - 0.7), 2.1, 0, 0.12, 0.12, 4.12); }
    // The net, which is why floor fifty-nine still has windows.
    k.mat([0.3, 0.3, 0.28]); const N = P.net, post = (x: number, z: number) => k.box(x, 0, z, 0.14, N, 0.14), door = stepsUp().door - q.x; for (let i = 0; i <= 8; i++) { const x = -X + (i * X) / 4; post(x, Z); post(x, -Z); } for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) post(s * X, -Z + (i * Z * 2) / 5);
    const wire = 0.018; for (let y = 0.5; y <= N; y += 0.55) { for (const s of [-1, 1]) { k.box(s * X, y, 0, wire, wire, Z * 2); if (s === iz && y < 2.4) { const a = door - 1.1 + X, b = X - door - 1.1; k.box(-X + a / 2, y, s * Z, a, wire, wire); k.box(X - b / 2, y, s * Z, b, wire, wire); } else k.box(0, y, s * Z, X * 2, wire, wire); } } for (let x = -X; x <= X; x += 0.75) for (const s of [-1, 1]) { const low = s === iz && Math.abs(x - door) < 1.1 ? 2.4 : 0; k.box(x, low, s * Z, wire, N - low, wire); } for (let z = -Z; z <= Z; z += 0.75) for (const s of [-1, 1]) k.box(s * X, 0, z, wire, N, wire);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.mat(STEEL).box(sx * X, N, sz * Z, 0.2, 3.5, 0.2); k.glow([0.95, 0.98, 1], 15); k.at(sx * (X - 0.3), N + 3.1, sz * (Z - 0.3), () => k.box(0, 0, 0, 1.4, 0.7, 0.2), Math.atan2(-sx, -sz)); A.lamps.push({ x: q.x + sx * (X - 2), y: P.y + N + 2, z: q.z + sz * (Z - 2), c: [0.95, 0.98, 1], p: 16, r: 34, far: true }); }
    k.at(0, N + 0.7, -iz * Z, () => { k.mat([0.03, 0.03, 0.035]).box(0, -0.7, 0, 9, 1.5, 0.2); for (const s of [0, Math.PI]) k.at(0, 0, 0, () => k.text(A.signs, 'Floor 60', 0, 0.06, 0.13, 1, [1, 0.8, 0.4], 3.5), s); });
  });
  const e = stepsUp(), n = 15; for (let i = 0; i < n; i++) { const f = (i + 1) / n; k.mat(dull(STEEL, 1.6), K.deck).box(e.x + e.up * (-e.run / 2 + ((i + 0.5) * e.run) / n), q.y + (P.y - q.y) * f - 0.22, e.z, e.run / n + 0.04, 0.22, 2.8); } k.mat(STEEL, K.deck).box(e.door, P.y - 0.14, q.z + iz * (Z + 0.6), 3.8, 0.13, 4); for (const y of [0.5, 1]) k.box(e.door, P.y + y, q.z + iz * (Z + 2.5), 3.8, 0.06, 0.06);
}

/** Everything else that hangs on it: lift mast, riser, steps, ledges, the words on the walls. */
export function* fittings(A: Art, r: Rng): Generator<void> {
  const { k } = A; k.mat(dull(STEEL, 1.5)); k.truss([LIFT.x - 3.1, 0, 0], [LIFT.x - 3.1, high(7.5) + 8, 0], 1.6, 0.16); yield; for (const s of [-1, 1]) k.box(LIFT.x - 2.1, 0, s * 1.5, 0.12, high(7.5) + 6, 0.16); k.mat([0.4, 0.26, 0.05], K.hazard).box(LIFT.x - 1.4, high(7.5) + 7, 0, 4.4, 0.9, 2.6, 0.06);
  for (const t of LIFT.stops.slice(1)) { const g = gangway(t); bridge(A, g, high(t), 1.3, r); yield; k.at(LIFT.x + LIFT.half + 0.3, high(t), 1.9, () => { k.mat(STEEL).box(0, 0, 0, 0.1, 3, 0.1); k.mat([0.03, 0.03, 0.035]).box(0, 2.4, 0, 0.12, 0.8, 1.5); k.at(0.08, 2.8, 0, () => k.text(A.signs, `Floor ${floorAt(high(t))}`, 0, 0, 0, 0.5, [1, 0.75, 0.35], 3.5, 1.4), Math.PI / 2); }); }
  for (const p of PEAKS) { bridge(A, bridgeOf(p.t, Math.hypot(p.x, p.z) - p.half * Math.SQRT2 + 3.4), p.y, 1.5, r); yield; }
  // The riser, blue, from the main under the pavement to the tank.
  const a = RISER.a * TAU, c = Math.cos(a), s = Math.sin(a), pipe: Rgb = [0.05, 0.28, 0.42]; k.mat(pipe, K.metal); let was: P3 | null = null; for (let j = 0; j <= TURNS; j++) { const t = j + RISER.a, R = outer(Math.min(t, TURNS)) + 0.28; for (const y of [Math.max(0, high(t - 1)), high(t)]) { if (y > high(TURNS) + 0.1) break; const q: P3 = [c * R, y, s * R]; if (was) k.rod(was, q, 0.24, 8); was = q; } } yield;
  for (const t of RISER.cocks) { const p = spot(t, 0.13); k.at(p.x, p.y, p.z, () => { k.mat(pipe).box(0, 0.5, 0, 0.9, 1.1, 0.5, 0.06); k.rod([0, 1.1, 0], [0, 1.1, -0.9], 0.2, 8); k.mat([0.6, 0.08, 0.04]); k.at(0, 1.05, 0.34, () => { for (let i = 0; i < 12; i++) { const e = (i / 12) * TAU, f = ((i + 1) / 12) * TAU; k.rod([Math.cos(e) * 0.42, Math.sin(e) * 0.42, 0], [Math.cos(f) * 0.42, Math.sin(f) * 0.42, 0], 0.045, 5); } for (const e of [0, TAU / 3, (TAU * 2) / 3]) k.rod([0, 0, 0], [Math.cos(e) * 0.42, Math.sin(e) * 0.42, 0], 0.035, 4); }); k.mat([0.7, 0.7, 0.66]); k.at(0, 1.95, 0.1, () => k.box(0, 0, 0, 0.5, 0.5, 0.1, 0.04)); }, p.r); }
  // Steps from the pavement, and the name of the place over the foot of them.
  const n = 24; for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; k.mat(dull(CONCRETE, r.range(0.8, 1.1)), K.tile).box(0, 0, STAIR.z + STAIR.run / 2 - f * STAIR.run, 3.4, STAIR.y * ((i + 1) / n), STAIR.run / n + 0.03); } k.mat(STEEL); for (const q of [-1, 1]) { k.rod([q * 1.75, 1.05, STAIR.z + STAIR.run / 2], [q * 1.75, STAIR.y + 1.05, STAIR.z - STAIR.run / 2], 0.05, 5); k.box(q * 2.3, 0, STAIR.z + STAIR.run / 2 + 0.6, 0.35, 5, 0.35); } k.box(0, 4.6, STAIR.z + STAIR.run / 2 + 0.6, 7, 1.5, 0.3); k.text(A.signs, 'Stack Forty', 0, 5.35, STAIR.z + STAIR.run / 2 + 0.77, 1, [1, 0.62, 0.22], 5, 6.4); A.lamps.push({ x: 0, y: 4, z: STAIR.z + STAIR.run / 2 + 1.6, c: [1, 0.62, 0.3], p: 9, r: 13, far: true }); yield;
  for (const l of LEDGES) { const e = l.a * TAU; k.at(Math.cos(e) * l.r, l.y, Math.sin(e) * l.r, () => { k.mat(PLANK, K.deck).box(0, -0.12, 0, 3.4, 0.12, 2.4); k.mat(STEEL); for (const q of [-1, 1]) k.rod([q * 1.4, -0.1, 0.9], [q * 1.4, -1.9, -1.2], 0.06, 4); k.mat(r.pick(RUST)).box(1.2, 0, 0.6, 0.5, 0.4, 0.5); k.mat(dull(LEAF, 1.5), K.leaf).ball(1.2, 0.62, 0.6, 0.35, 6); k.glow([0.3, 1, 0.75], 5).box(-1.5, 0.02, 1.1, 0.2, 0.3, 0.2); }, Math.PI / 2 - e); A.lamps.push({ x: Math.cos(e) * (l.r + 0.6), y: l.y + 1, z: Math.sin(e) * (l.r + 0.6), c: [0.3, 1, 0.75], p: 3, r: 7 }); } yield;
  // What floor one is on, where one would look for it.
  for (let f = 5; f < 80; f += 5) { const t = (f * 3) / RISE + 0.02, p = spot(Math.min(t, TURNS - 0.02), 0); k.at(p.x, p.y + 4.3, p.z, () => { k.mat([0.03, 0.03, 0.035]).box(0, -0.7, 1.55, 3.6, 1.4, 0.1); k.text(A.signs, `Floor ${f}`, 0, 0, 1.63, 0.95, CREAM, 1.6, 3.2); }, p.r); } void DOORS; void FOOT; void WIDE;
}
