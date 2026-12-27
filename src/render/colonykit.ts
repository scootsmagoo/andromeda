import { TAU, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { HouseKind } from '../universe/colony';
import { SHAPE, type Seat, type Shape } from '../universe/colonyplan';
import { stall } from './bazaar';
import { CARGO } from './hulls';
import { plantTree } from './stationdeck';
import { K, Kit, type Livery, type Signs } from './stationkit';

/** What settlers build with: pressed panels, orange paint, too many lamps. Everything is drawn over the plan in universe/colonyplan.ts. */

export interface Lamp { x: number; y: number; z: number; c: Rgb; p: number; r: number; /** Lights the ground and people as well, not only the walls. */ far?: boolean }
export interface Spark { x: number; y: number; z: number; s: number; c: Rgb; /** `Glints` blinking code. */ k: number }
export interface Draft { k: Kit; /** Panes, drawn see-through. */ glass: Kit; lamps: Lamp[]; sparks: Spark[]; /** Where a turning part turns about, if there is one. */ spin?: { kit: Kit; x: number; y: number; z: number } }
export interface Fit { seat: Seat; seed: number; /** What the mine digs. */ yields: string; name: string; /** What sort of shop. */ v?: string; signs: Signs; L: Livery; /** Ground height at a point, in the building's metres above its own floor. */ under: (x: number, z: number) => number }

export const COLONY: Livery = { style: 'clean', main: [0.5, 0.48, 0.44], alt: [0.13, 0.16, 0.18], trim: [0.56, 0.17, 0.03], dark: [0.05, 0.052, 0.058], steel: [0.3, 0.3, 0.31], light: [1, 0.78, 0.5], patch: 0.12 };
const WARM: Rgb = [1, 0.76, 0.48], COOL: Rgb = [0.78, 0.9, 1], WOOD: Rgb = [0.22, 0.13, 0.07], CLOTH: readonly Rgb[] = [[0.3, 0.07, 0.04], [0.06, 0.16, 0.22], [0.32, 0.24, 0.08], [0.1, 0.18, 0.08]], CONCRETE: Rgb = [0.27, 0.26, 0.245];
export const ORE: Record<string, Rgb> = { ore: [0.2, 0.08, 0.045], ice: [0.55, 0.68, 0.76], he3: [0.35, 0.36, 0.4], glass: [0.4, 0.22, 0.6] };

export function draft(kind: HouseKind, f: Fit | null, signs: Signs, L: Livery = COLONY): Draft {
  const s = SHAPE[kind], d: Draft = { k: new Kit(), glass: new Kit(), lamps: [], sparks: [] }, rng = new Rng(hash32(f?.seed ?? 1, kind.length, 0xb111));
  const c: Ctx = { ...d, d, s, rng, signs, L, f };
  if (s.base) base(c, kind);
  MAKE[kind](c);
  return d;
}
interface Ctx extends Draft { d: Draft; s: Shape; rng: Rng; signs: Signs; L: Livery; f: Fit | null }

/** The slab it stands on, legs down to wherever the ground is, and a ramp to the door. */
function base({ k, s, f, L }: Ctx, kind: HouseKind) {
  const lo = f ? Math.min(-0.3, f.seat.lo - f.seat.y - 0.6) : -0.3, m = 0.12;
  k.mat(CONCRETE, K.wall, 3);
  if (s.round) {
    const n = kind === 'pad' ? 48 : 28;
    k.mat(kind === 'pad' ? [0.17, 0.175, 0.18] : CONCRETE, kind === 'pad' ? K.deck : K.tile).at(0, 0, 0, () => k.lathe([[s.hw, -0.02], [0, 0]], n));
    k.mat(CONCRETE, K.wall, 3).lathe([[s.hw, lo], [s.hw, -0.02]], n);
  } else {
    k.box(0, lo, 0, s.hw * 2, -lo - 0.02, s.hd * 2, 0.02);
    k.mat(kind === 'garden' ? [0.3, 0.27, 0.22] : [0.24, 0.23, 0.22], K.tile).sheet([-s.hw + m, 0, s.hd - m], [s.hw * 2 - m * 2, 0, 0], [0, 0, -s.hd * 2 + m * 2], 1.2);
  }
  if (!f || !f.seat.run) return;
  const { run, drop } = f.seat, w = s.ramp / 2, z = s.hd - (s.round ? 0.6 : 0);
  // Ribbed plate, with edges somebody painted once.
  k.mat([0.2, 0.2, 0.21], K.deck).quad([-w, -drop - 0.03, s.hd + run], [w, -drop - 0.03, s.hd + run], [w, 0.005, z], [-w, 0.005, z]);
  for (const e of [-1, 1]) {
    const x = e * w, low = -drop - 1.2;
    k.mat(CONCRETE, K.wall, 4);
    if (e > 0) k.quad([x, low, s.hd + run], [x, lo, z], [x, 0, z], [x, -drop, s.hd + run]); else k.quad([x, lo, z], [x, low, s.hd + run], [x, -drop, s.hd + run], [x, 0, z]);
    k.mat(L.trim, K.metal, 2).bar([x, 0.03, z], [x, -drop + 0.02, s.hd + run], 0.09);
    if (drop > 0.9 && kind !== 'pad') { k.mat(L.steel, K.metal); for (const t of [0.04, 0.5, 0.96]) k.rod([x, -drop * t, s.hd + run * t], [x, -drop * t + 1, s.hd + run * t], 0.03, 6); k.rod([x, 1, s.hd], [x, 1 - drop, s.hd + run], 0.035, 6); }
  }
}

/** Walls, roof, door and windows of anything with an indoors. */
function hut(c: Ctx, o: { skin: Rgb; inside: Rgb; sign?: string; light?: Rgb; windows?: [side: 'l' | 'r' | 'f' | 'b', at: number, w: number][]; roof?: Rgb }) {
  const { k, s, signs, L, lamps, sparks } = c, R = s.room!, T = 0.3, light = o.light ?? WARM, W = s.hw, D = s.hd, door = s.ramp - 0.4;
  // Outer skin with a chamfered top, inner lining a hand's width in.
  for (const [i, b] of s.walls.slice(0, 6).entries()) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    k.mat(o.skin, K.wall, i).box(cx, b.y0, cz, b.x1 - b.x0 + (i === 0 ? 0 : 0.001), b.y1 - b.y0, b.z1 - b.z0);
  }
  k.mat(o.inside, K.wall, 7);
  k.quad([-R.x1, 0, R.z0 + 0.012], [R.x1, 0, R.z0 + 0.012], [R.x1, R.lid, R.z0 + 0.012], [-R.x1, R.lid, R.z0 + 0.012]);
  k.quad([-R.x1 + 0.012, 0, R.z1], [-R.x1 + 0.012, 0, R.z0], [-R.x1 + 0.012, R.lid, R.z0], [-R.x1 + 0.012, R.lid, R.z1]);
  k.quad([R.x1 - 0.012, 0, R.z0], [R.x1 - 0.012, 0, R.z1], [R.x1 - 0.012, R.lid, R.z1], [R.x1 - 0.012, R.lid, R.z0]);
  // Ribs at the corners and along the eaves, in the colour somebody had too much of.
  k.mat(L.trim, K.metal, 1);
  for (const x of [-W, W]) for (const z of [-D, D]) k.box(x, -0.02, z, 0.24, s.h + 0.06, 0.24, 0.05);
  k.mat(o.roof ?? L.alt, K.metal, 3).box(0, s.h - 0.16, 0, W * 2 + 0.5, 0.3, D * 2 + 0.5, 0.1);
  k.mat([0.36, 0.36, 0.35], K.wall, 2).quad([-W, R.lid, -D], [W, R.lid, -D], [W, R.lid, D], [-W, R.lid, D]);
  k.mat(L.dark, K.metal).box(0, 0.05, D + 0.02, W * 2 + 0.06, 0.16, 0.06);
  // Door frame, a lamp over it, and a name.
  k.mat(L.alt, K.metal, 5);
  for (const x of [-door / 2 - 0.09, door / 2 + 0.09]) k.box(x, 0, D - 0.12, 0.18, 2.6, 0.5, 0.03);
  k.box(0, 2.45, D - 0.12, door + 0.36, 0.18, 0.5, 0.03);
  k.mat(L.trim, K.hazard).box(0, 0.004, D - 0.1, door, 0.012, 0.34);
  k.mat(L.alt, K.metal, 6).box(0, 2.72, D + 0.5, door + 1, 0.08, 1.1, 0.03);
  k.glow(light, 12).box(0, 2.66, D + 0.5, door * 0.7, 0.05, 0.12);
  lamps.push({ x: 0, y: 2.5, z: D + 0.7, c: light, p: 16, r: 9, far: true });
  if (o.sign) k.at(0, 3.14, D + 0.06, () => k.text(signs, o.sign!, 0, 0, 0, 0.42, light, 6, W * 1.7));
  // Strip lights inside.
  for (const z of D > 6 ? [-D * 0.6, 0, D * 0.6] : [0]) { k.glow(light, 9).box(0, R.lid - 0.07, z, Math.min(3.4, W), 0.05, 0.22); lamps.push({ x: 0, y: R.lid - 0.35, z, c: light, p: 26, r: 10, far: z === 0 }); }
  for (const [side, at, w] of o.windows ?? []) {
    const y = 1.15, h = 1.05, put = () => {
      for (const t of [0.17, -0.19]) { k.mat(L.dark, K.metal).box(0, y - 0.09, t, w + 0.18, h + 0.18, 0.05, 0.02); k.glow(light, 2.2).box(0, y, t * 1.25, w, h, 0.03); k.mat(L.dark, K.metal).box(0, y, t * 1.42, 0.05, h, 0.03); }
      lamps.push({ x: 0, y: 0, z: 0, c: light, p: 0, r: 0 });
      lamps.pop();
    };
    if (side === 'f') k.at(at, 0, D - T / 2, put); else if (side === 'b') k.at(at, 0, -D + T / 2, put, Math.PI); else k.at((side === 'l' ? -1 : 1) * (W - T / 2), 0, at, put, side === 'l' ? -Math.PI / 2 : Math.PI / 2);
  }
  sparks.push({ x: W - 0.3, y: s.h + 0.75, z: -D + 0.3, s: 0.5, c: [3, 0.4, 0.2], k: 1.2 + (c.f?.seed ?? 0) % 7 / 10 });
  k.mat(L.steel, K.metal).rod([W - 0.3, s.h, -D + 0.3], [W - 0.3, s.h + 0.7, -D + 0.3], 0.025, 5);
}
/** Air plant and pipes, so that roofs are not only roofs. */
function clutter({ k, s, rng, L }: Ctx, n: number, y = s.h + 0.13) {
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * s.hw * 1.5 + rng.range(-0.3, 0.3), z = rng.range(-0.55, 0.45) * s.hd;
    if (rng.chance(0.5)) { k.mat(L.steel, K.metal, i).box(x, y, z, rng.range(0.9, 1.5), rng.range(0.4, 0.8), rng.range(0.8, 1.2), 0.06); k.mat(L.dark, K.radiator).box(x, y + 0.1, z, 0.7, 0.82, 0.7); }
    else k.mat(L.main, K.metal, i).at(x, y, z, () => k.lathe([[0.42, 0], [0.42, 0.5], [0.3, 0.72], [0, 0.76]], 14));
  }
  k.mat(L.steel, K.metal).rod([-s.hw * 0.8, y + 0.12, s.hd * 0.62], [s.hw * 0.8, y + 0.12, s.hd * 0.62], 0.07, 7);
}
function chair(k: Kit, x: number, z: number, a: number, col: Rgb) { k.at(x, 0, z, () => { k.mat(col, K.metal).box(0, 0.44, 0, 0.46, 0.06, 0.46, 0.02); k.box(0, 0.5, -0.22, 0.46, 0.48, 0.05, 0.02); k.mat(COLONY.steel); for (const s of [-0.19, 0.19]) for (const t of [-0.19, 0.19]) k.rod([s, 0, t], [s, 0.45, t], 0.018, 5); }, a); }
function crate(k: Kit, rng: Rng, x: number, y: number, z: number, w: number) { k.at(x, y, z, () => k.mat(rng.pick(CARGO), K.box, x).box(0, 0, 0, w, w * 0.8, w, 0.03), rng.range(-0.15, 0.15)); }

const MAKE: Record<HouseKind, (c: Ctx) => void> = {
  post(c) {
    const { k, s, L, rng, signs, lamps, sparks, f } = c;
    hut(c, { skin: L.main, inside: [0.42, 0.39, 0.34], sign: f?.name ?? 'Charter house', windows: [['f', -2.8, 1.5], ['f', 2.8, 1.5], ['l', 1.6, 1.6], ['r', 0.6, 2.2], ['b', 0.4, 1.4]] });
    clutter(c, 2);
    // A mast with the flag, and a dish that listens for freighters.
    k.mat(L.steel, K.metal).rod([-s.hw + 0.7, s.h, -s.hd + 0.8], [-s.hw + 0.7, s.h + 6.2, -s.hd + 0.8], 0.07, 8, 0.04);
    k.mat(L.trim, K.metal, 1);
    for (let i = 0; i < 6; i++) for (const back of [0, 1]) {
      const p = (n: number): [number, number] => [-s.hw + 0.76 + n * 0.42, -s.hd + 0.8 + Math.sin(n * 1.15) * 0.17], [x0, z0] = p(i), [x1, z1] = p(i + 1), y0 = s.h + 4.6, y1 = s.h + 6;
      k.mat(i < 2 ? [0.5, 0.48, 0.42] : L.trim, K.metal, 1);
      if (back) k.quad([x1, y0, z1 - 0.01], [x0, y0, z0 - 0.01], [x0, y1, z0 - 0.01], [x1, y1, z1 - 0.01]); else k.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]);
    }
    sparks.push({ x: -s.hw + 0.7, y: s.h + 6.3, z: -s.hd + 0.8, s: 1.1, c: [4, 1.2, 0.4], k: 0.3 });
    k.at(2.4, s.h + 0.1, 0.8, () => { k.mat(L.steel, K.metal).rod([0, 0, 0], [0, 0.8, 0], 0.09, 8); k.at(0, 0.95, 0, () => { k.mat([0.55, 0.55, 0.53], K.metal); const p = [[0.1, 0], [0.55, 0.12], [0.95, 0.42]] as [number, number][]; k.lathe(p, 20); k.lathe([...p].reverse().map(([r, h]) => [r, h + 0.02] as [number, number]), 20); k.rod([0, 0, 0], [0, 0.6, 0], 0.025, 5); }, 0.5, 0.75); });
    // Bunks, desk with a map on it, kettle.
    for (const y of [0.35, 1.25]) for (const z of [-2.55, -1.1]) { k.mat(L.steel, K.metal).box(-3.5, y, z, 1.15, 0.08, 1.4); k.mat(rng.pick(CLOTH), K.metal, y).box(-3.5, y + 0.08, z, 1.05, 0.14, 1.3, 0.05); k.mat([0.5, 0.48, 0.44]).box(-3.75, y + 0.2, z - 0.4, 0.5, 0.12, 0.35, 0.05); }
    for (const z of [-3.27, -1.83, -0.4]) k.mat(L.steel).box(-2.93, 0, z, 0.06, 1.9, 0.06);
    k.mat(WOOD, K.metal).box(2.65, 0.95, -2.9, 2.9, 0.08, 0.85, 0.02); k.mat(L.alt, K.metal).box(2.65, 0, -2.95, 2.7, 0.95, 0.6);
    k.glow([0.5, 0.85, 1], 1.6).box(2.5, 1.034, -2.9, 1.3, 0.006, 0.6);
    k.mat(L.steel, K.metal).at(3.7, 1.03, -2.9, () => k.lathe([[0.11, 0], [0.12, 0.12], [0.06, 0.2], [0, 0.21]], 12));
    lamps.push({ x: 2.5, y: 1.3, z: -2.6, c: [0.5, 0.85, 1], p: 3, r: 2.6 });
    k.at(-1.2, 1.9, -s.hd + 0.33, () => k.text(signs, 'Do not feed the android', 0, 0, 0, 0.17, WARM, 2.4, 2.4));
  },
  pad(c) {
    const { k, s, L, lamps, sparks, signs, rng } = c, R = s.hw;
    const band = (r0: number, r1: number, col: Rgb, kind: number, n = 48, a0 = 0, a1 = TAU) => k.mat(col, kind).at(0, 0.02, 0, () => k.lathe([[r1, 0], [r0, 0.002]], n, { a0, a1 }));
    band(R - 1.1, R - 0.55, L.trim, K.metal);
    band(R * 0.52, R * 0.55, [0.55, 0.53, 0.48], K.metal);
    for (let i = 0; i < 4; i++) band(R * 0.55, R - 1.1, [0.55, 0.53, 0.48], K.metal, 2, (i * TAU) / 4 + 0.77, (i * TAU) / 4 + 0.8);
    k.mat([0.55, 0.53, 0.48], K.metal); for (const x of [-1.5, 1.5]) k.box(x, 0.01, 0, 0.55, 0.015, 4.4); k.box(0, 0.01, 0, 2.6, 0.015, 0.55);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, x = Math.cos(a) * (R - 0.3), z = Math.sin(a) * (R - 0.3); if (z > R * 0.93) continue; k.mat(L.dark, K.metal).box(x, 0, z, 0.24, 0.12, 0.24, 0.03); k.glow([0.35, 0.8, 1], 9).box(x, 0.12, z, 0.14, 0.05, 0.14); sparks.push({ x, y: 0.25, z, s: 0.55, c: [0.5, 1.5, 2.2], k: 2 + i / 16 }); }
    // Two floodlight masts and a windsock.
    for (const e of [-1, 1]) {
      const x = e * R * 0.72, z = -R * 0.72;
      k.mat(L.alt, K.metal).truss([x, -0.1, z], [x, 6.4, z], 0.42, 0.05);
      k.at(x, 6.5, z, () => { k.mat(L.dark, K.metal).box(0, 0, 0, 1.5, 0.5, 0.3, 0.05); for (const q of [-0.45, 0, 0.45]) k.glow(COOL, 20).box(q, 0.08, 0.17, 0.34, 0.34, 0.03); }, -e * 0.78, 0.5);
      lamps.push({ x: x * 0.9, y: 6.2, z: z * 0.9, c: COOL, p: 60, r: 22, far: true });
      sparks.push({ x, y: 6.7, z: z + 0.2, s: 1.6, c: [2.4, 2.7, 3], k: 0 });
    }
    k.mat(L.steel, K.metal).rod([R * 0.9, 0, -2.5], [R * 0.9, 3.4, -2.5], 0.05, 7);
    k.at(R * 0.9, 3.3, -2.5, () => { for (let i = 0; i < 4; i++) k.mat(i % 2 ? [0.5, 0.48, 0.42] : L.trim, K.metal).rod([0, -i * 0.05, i * 0.42], [0, -(i + 1) * 0.05, (i + 1) * 0.42], 0.22 - i * 0.035, 10, 0.185 - i * 0.035); }, 0.6);
    for (let i = 0; i < 5; i++) { const a = 2.55 + i * 0.11; crate(k, rng, Math.cos(a) * (R - 1.7), 0.02, Math.sin(a) * (R - 1.7), rng.range(0.7, 1.1)); }
    k.mat(L.dark, K.metal).box(-R * 0.55, 0, R * 0.72, 2.6, 0.9, 0.14, 0.03);
    k.at(-R * 0.55, 0.47, R * 0.72 + 0.08, () => k.text(signs, 'Arrivals', 0, 0, 0, 0.5, WARM, 7, 2.3));
  },
  home(c) {
    const { k, s, L, rng, lamps } = c, skin = rng.pick([L.main, [0.42, 0.33, 0.24], [0.33, 0.38, 0.36], [0.46, 0.4, 0.3]] as Rgb[]);
    hut(c, { skin, inside: [0.46, 0.42, 0.35], windows: [['f', -3.2, 1.6], ['f', 3.2, 1.6], ['l', 1.5, 1.5], ['r', 1.5, 1.5], ['l', -1.6, 1], ['r', -1.6, 1], ['b', -3.4, 1.3], ['b', 3.4, 1.3]] });
    clutter(c, 3);
    for (const e of [-1, 1]) {
      for (const y of [0.35, 1.2]) for (const z of [-2.7, -1.35]) { k.mat(L.steel, K.metal).box(e * 4.05, y, z, 2.05, 0.08, 1.2); k.mat(rng.pick(CLOTH), K.metal, y + z).box(e * 4.05, y + 0.08, z, 1.95, 0.15, 1.1, 0.05); k.mat([0.5, 0.48, 0.44]).box(e * 4.75, y + 0.21, z, 0.4, 0.12, 0.7, 0.05); }
      for (const z of [-3.35, -0.65]) k.mat(L.steel).box(e * 3.04, 0, z, 0.06, 1.8, 0.06);
    }
    // Kitchen shelf, rug, and somebody's plant.
    k.mat(WOOD, K.metal).box(0, 0.92, -3, 2.2, 0.08, 0.75, 0.02); k.mat(skin, K.wall).box(0, 0, -3, 2.1, 0.92, 0.7);
    for (let i = 0; i < 6; i++) k.mat(rng.pick(CLOTH), K.metal, i).at(-0.8 + i * 0.32, 1, -3.05, () => k.lathe([[0.06, 0], [0.07, 0.16], [0, 0.17]], 9));
    k.mat(rng.pick(CLOTH), K.leaf).sheet([-1.5, 0.012, 1.7], [3, 0, 0], [0, 0, -2.2], 0.5);
    k.mat([0.3, 0.13, 0.07]).at(2.2, 0, -2.9, () => k.lathe([[0.2, 0], [0.27, 0.4], [0.2, 0.36]], 12)); plantTree(k, rng, 2.2, 0.35, -2.9, 1.5, undefined, 14, 0.7);
    // Out in front, whatever would not fit inside.
    k.mat([0.3, 0.13, 0.07]).box(-4.2, 0, s.hd - 0.02, 0.01, 0.01, 0.01);
    for (const x of [-3.2, 3.2]) { k.mat(WOOD, K.metal).box(x, 0.86, s.hd + 0.16, 1.6, 0.24, 0.26, 0.02); for (let i = 0; i < 9; i++) k.mat(rng.pick([[0.5, 0.1, 0.05], [0.5, 0.35, 0.04], [0.35, 0.1, 0.35], [0.1, 0.24, 0.05]] as Rgb[]), K.leaf, i).ball(x - 0.7 + i * 0.17, 1.13 + rng.range(0, 0.08), s.hd + 0.17, 0.1, 6); }
    lamps.push({ x: 0, y: 1.6, z: -2.6, c: WARM, p: 4, r: 3 });
  },
  solar(c) {
    const { k, L, f, sparks } = c;
    for (const x of [-4, 0, 4]) {
      const g = f ? f.under(x, 0) : 0;
      k.mat(CONCRETE, K.wall).box(x, g - 0.6, 0, 0.9, 0.75, 0.9, 0.04);
      k.mat(L.steel, K.metal).rod([x, g, 0], [x, g + 1.9, 0], 0.13, 10, 0.09);
      k.at(x, g + 1.9, 0, () => {
        k.mat(L.alt, K.metal).box(0, -0.1, 0, 3.5, 0.08, 7, 0.02);
        for (const z of [-1.76, 1.76]) k.mat([0.02, 0.03, 0.08], K.solar, x + z).box(0, -0.02, z, 3.4, 0.07, 3.4);
        k.mat(L.steel, K.metal).bar([0, -0.3, -2.6], [0, -0.3, 2.6], 0.12);
      }, 0, 0.42);
    }
    k.mat(L.main, K.metal).box(5.6, (f ? f.under(5.6, 3) : 0) - 0.3, 3, 0.7, 1.5, 0.5, 0.05);
    sparks.push({ x: 5.6, y: (f ? f.under(5.6, 3) : 0) + 1.3, z: 3, s: 0.3, c: [0.4, 2.4, 0.7], k: 1.5 });
  },
  farm(c) {
    const { k, glass, s, L, rng, lamps, signs, f } = c, W = s.hw, D = s.hd, H = 2.2, n = 9, R = s.room!;
    // Low walls, hoops, and panes between them. The plan's upper walls are the panes.
    k.mat(L.main, K.wall, 2);
    for (const e of [-1, 1]) k.box(e * (W - 0.12), 0, 0, 0.24, 0.9, D * 2);
    k.box(0, 0, -D + 0.12, W * 2, 0.9, 0.24); for (const e of [-1, 1]) k.box(e * (W + 1) / 2, 0, D - 0.12, W - 1, 0.9, 0.24);
    const hoop = (t: number): [number, number] => { const a = Math.PI * t; return [-Math.cos(a) * W, H + Math.sin(a) * (s.h - H)]; }, N = 8;
    for (let i = 0; i <= n; i++) {
      const z = -D + (i / n) * D * 2;
      k.mat(i % 3 ? L.steel : L.trim, K.metal, i);
      for (const e of [-1, 1]) k.box(e * W, 0, z, 0.1, H, 0.1);
      for (let t = 0; t < N; t++) { const [x0, y0] = hoop(t / N), [x1, y1] = hoop((t + 1) / N); k.bar([x0, y0, z], [x1, y1, z], 0.08); if (i < n) { k.mat(L.steel, K.metal).rod([x0, y0, z], [x0, y0, z + (D * 2) / n], 0.022, 4); k.mat(i % 3 ? L.steel : L.trim, K.metal, i); } }
    }
    glass.mat([0.5, 0.62, 0.6]);
    for (let t = 0; t < N; t++) { const [x0, y0] = hoop(t / N), [x1, y1] = hoop((t + 1) / N); glass.quad([x0, y0, D], [x0, y0, -D], [x1, y1, -D], [x1, y1, D]); }
    for (const e of [-1, 1]) glass.quad([e * W, 0.9, e * D], [e * W, 0.9, -e * D], [e * W, H, -e * D], [e * W, H, e * D]);
    for (const z of [-D, D]) for (let t = 0; t < N; t++) { const [x0, y0] = hoop(t / N), [x1, y1] = hoop((t + 1) / N), low = z > 0 && Math.abs((x0 + x1) / 2) < 1 ? 2.5 : 0.9; glass.quad([x0, low, z], [x1, low, z], [x1, y1, z], [x0, y0, z]); }
    k.mat(L.alt, K.metal); for (const x of [-1.09, 1.09]) k.box(x, 0, D - 0.1, 0.18, 2.6, 0.36, 0.03); k.box(0, 2.45, D - 0.1, 2.36, 0.18, 0.36, 0.03);
    k.at(0, 2.95, D + 0.06, () => k.text(signs, 'Mind the marrows', 0, 0, 0, 0.3, [0.75, 1, 0.6], 5, 3));
    // Beds either side of the aisle, and violet lamps over them for the dark months.
    const crops: [Rgb, number, Rgb | null][] = [[[0.09, 0.26, 0.05], 0.5, [0.55, 0.07, 0.03]], [[0.2, 0.32, 0.06], 0.75, null], [[0.05, 0.18, 0.06], 0.35, [0.45, 0.33, 0.05]], [[0.25, 0.1, 0.22], 0.42, null], [[0.14, 0.3, 0.1], 0.6, [0.5, 0.25, 0.02]]];
    for (const e of [-1, 1]) {
      const x = e * 2.8;
      k.mat(WOOD, K.metal, e).box(x, 0, -0.5, 2.6, 0.86, 15.4, 0.03); k.mat([0.035, 0.024, 0.016], K.leaf).box(x, 0.86, -0.5, 2.44, 0.03, 15.2);
      for (let q = 0; q < 5; q++) {
        const [leaf, h, fruit] = crops[(q + (e > 0 ? 2 : 0) + (f?.seed ?? 0)) % 5]!, z0 = -8 + q * 3.05;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
          const px = x - 0.95 + i * 0.63 + rng.range(-0.1, 0.1), pz = z0 + 0.3 + j * 0.46 + rng.range(-0.08, 0.08), m = rng.range(0.8, 1.25), H1 = h * rng.range(0.7, 1.15);
          k.mat([leaf[0] * m, leaf[1] * m, leaf[2] * m], K.leaf, i + j);
          for (let t = 0; t < 5; t++) { const a = t * 1.257 + i, r = 0.2 + H1 * 0.22, tip: [number, number, number] = [px + Math.cos(a) * r, 0.89 + H1 * (t % 2 ? 1 : 0.7), pz + Math.sin(a) * r], w = 0.075; const l: [number, number, number] = [px + Math.cos(a) * r * 0.55 - Math.sin(a) * w, 0.89 + H1 * 0.55, pz + Math.sin(a) * r * 0.55 + Math.cos(a) * w], o: [number, number, number] = [px + Math.cos(a) * r * 0.55 + Math.sin(a) * w, 0.89 + H1 * 0.55, pz + Math.sin(a) * r * 0.55 - Math.cos(a) * w]; for (const [p, q1] of [[l, o], [o, l]] as const) { k.tri([px, 0.88, pz], p, q1); k.tri(p, tip, q1); } }
          if (fruit && (i + j) % 2) k.mat(fruit, K.metal, j).ball(px + 0.1, 0.92 + H1 * 0.55, pz, 0.06, 6);
        }
      }
      for (const z of [-6, -1.5, 3]) { k.mat(L.dark, K.metal).box(x, 2.7, z, 0.24, 0.09, 3.4, 0.02); k.glow([0.95, 0.5, 1], 5).box(x, 2.67, z, 0.16, 0.03, 3.3); k.mat(L.dark).rod([x, 2.78, z], [x, 3.8, z], 0.012, 4); lamps.push({ x, y: 2.5, z, c: [0.95, 0.55, 1], p: 11, r: 5.5, far: z === -1.5 && e > 0 }); }
    }
    lamps.push({ x: 0, y: R.lid - 0.3, z: 6, c: WARM, p: 12, r: 8, far: true });
  },
  mine(c) {
    const { k, L, rng, lamps, sparks, f } = c, col = ORE[f?.yields ?? 'ore'] ?? ORE.ore!;
    k.mat(L.main, K.hull, 2).box(0, 0, -1.2, 9.2, 3.2, 6.8, 0.15);
    k.mat(L.trim, K.metal, 1).box(0, 3.05, -1.2, 9.4, 0.22, 7, 0.05);
    k.mat(L.dark, K.radiator).box(-2.6, 0.5, 2.22, 2.6, 2, 0.1);
    k.mat(L.alt, K.hazard).box(0.9, 0, 2.24, 2.2, 2.6, 0.08); k.mat(L.dark, K.metal).box(0.9, 0.05, 2.27, 1.9, 2.4, 0.08);
    // The headframe, its wheel, and the string that goes down.
    for (const x of [-1.6, 1.6]) { k.mat(L.trim, K.metal, 2).bar([x, 3.2, 0.6], [x * 0.35, 9.2, -1.2], 0.26); k.bar([x, 3.2, -3.4], [x * 0.35, 9.2, -1.2], 0.26); k.mat(L.steel).bar([x, 5.2, -2.7], [x, 5.2, -0.05], 0.12); }
    k.mat(L.steel, K.metal).bar([-1.25, 6.4, -1.2], [1.25, 6.4, -1.2], 0.14);
    k.rod([0, 3.2, -1.2], [0, 8.2, -1.2], 0.17, 10);
    const w = (c.d.spin = { kit: new Kit(), x: 0, y: 8.9, z: -1.2 }).kit;
    w.mat(L.dark, K.metal).at(0, 0, 0, () => { w.lathe([[0.95, -0.12], [1.1, -0.12], [1.1, 0.12], [0.95, 0.12], [0.95, -0.12]], 24); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; w.bar([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], 0.07); } w.mat(L.trim).lathe([[0, -0.16], [0.18, -0.16], [0.18, 0.16], [0, 0.16]], 10); }, 0, 0, Math.PI / 2);
    // Belt out of the side, and what comes off it.
    k.mat(L.steel, K.metal).truss([2.4, 2.5, 1], [3.5, 2.3, 3.4], 0.5, 0.05); k.mat(L.dark).box(3.4, 0, 3.4, 2.1, 1.05, 2.1, 0.04);
    for (let i = 0; i < 26; i++) k.mat([col[0] * rng.range(0.7, 1.3), col[1] * rng.range(0.7, 1.3), col[2] * rng.range(0.7, 1.3)], K.metal, i).at(3.4 + rng.range(-0.8, 0.8), 1 + rng.range(0, 0.35), 3.4 + rng.range(-0.8, 0.8), () => k.ball(0, 0, 0, rng.range(0.14, 0.32), 5), rng.range(0, 6), rng.range(0, 6));
    for (const x of [-3.9, 2.1]) { k.glow(WARM, 16).box(x, 2.75, 2.3, 0.5, 0.16, 0.12); lamps.push({ x, y: 2.5, z: 3.2, c: WARM, p: 20, r: 9, far: x < 0 }); }
    sparks.push({ x: 0, y: 10.2, z: -1.2, s: 1.2, c: [4, 0.5, 0.25], k: 1.1 });
  },
  store(c) {
    const { k, L, rng, lamps, signs, s } = c;
    k.mat(L.main, K.box, 4).box(0, 0, -0.9, 10, 4.1, 11);
    // A barrel roof in long sheets.
    const N = 10, arc = (t: number): [number, number] => { const a = Math.PI * t; return [-Math.cos(a) * 5.15, 4 + Math.sin(a) * 1.25]; };
    for (let i = 0; i < N; i++) { const [x0, y0] = arc(i / N), [x1, y1] = arc((i + 1) / N); k.mat(L.alt, K.box, i % 2).quad([x0, y0, 4.8], [x1, y1, 4.8], [x1, y1, -6.6], [x0, y0, -6.6]); for (const [z, e] of [[4.6, 1], [-6.4, -1]] as const) { k.mat(L.main, K.box, 4); if (e > 0) k.quad([x0, 4, z], [x1, 4, z], [x1, y1, z], [x0, y0, z]); else k.quad([x1, 4, z], [x0, 4, z], [x0, y0, z], [x1, y1, z]); } }
    k.mat(L.trim, K.hazard).box(0, 0, 4.64, 5.6, 3.6, 0.1); k.mat(L.steel, K.box, 1).box(0, 0, 4.68, 5.1, 3.3, 0.1);
    k.at(0, 4.35, 4.72, () => k.text(signs, 'Warehouse', 0, 0, 0, 0.55, WARM, 6, 5));
    for (let i = 0; i < 8; i++) { const x = rng.range(3.1, 4.4) * (i % 2 ? 1 : -1); if (x < 0) continue; crate(k, rng, x, 0, 5.4 + (i % 3) * 0.1, rng.range(0.6, 0.95)); }
    k.glow(WARM, 16).box(0, 3.75, 4.8, 1.2, 0.12, 0.14); lamps.push({ x: 0, y: 3.4, z: 6, c: WARM, p: 26, r: 11, far: true });
    void s;
  },
  canteen(c) {
    const { k, s, L, rng, lamps, signs } = c;
    hut(c, { skin: [0.3, 0.14, 0.07], inside: [0.4, 0.3, 0.2], sign: c.f?.v ? c.f.name : rng.pick(['The Second Kettle', 'Soup', 'The Lucky Bolt', 'Low Gravity']), windows: [['f', -4, 2.6], ['f', 4, 2.6], ['l', 1.4, 2.8], ['r', 1.4, 2.8]], roof: [0.12, 0.08, 0.06] });
    k.mat(L.steel, K.metal).rod([-4.6, s.h, -3.6], [-4.6, s.h + 1.7, -3.6], 0.24, 12); k.at(-4.6, s.h + 1.7, -3.6, () => k.lathe([[0.42, 0], [0, 0.26]], 12));
    // The counter, shelves behind it, and stools nobody can agree on the height of.
    k.mat(WOOD, K.metal, 3).box(-0.7, 0, -2.5, 8.5, 0.98, 0.66, 0.03); k.mat([0.33, 0.22, 0.12], K.metal).box(-0.7, 0.98, -2.5, 8.7, 0.07, 0.84, 0.02);
    k.glow(WARM, 3.5).box(-0.7, 0.9, -2.07, 8.3, 0.03, 0.03);
    for (const y of [0.6, 1.2, 1.8]) { k.mat(WOOD, K.metal, y).box(0, y, -4.4, 12, 0.05, 0.5); for (let i = 0; i < 30; i++) if (rng.chance(0.8)) k.mat(rng.pick([[0.08, 0.25, 0.1], [0.35, 0.18, 0.03], [0.4, 0.38, 0.33], [0.25, 0.04, 0.05]] as Rgb[]), K.metal, i).at(-5.8 + i * 0.4, y + 0.05, -4.4, () => k.lathe([[0.06, 0], [0.065, 0.2], [0.025, 0.28], [0.025, 0.36], [0, 0.36]], 8)); }
    k.mat(L.steel, K.metal).at(2.4, 1.05, -2.6, () => { k.lathe([[0.28, 0], [0.32, 0.08], [0.32, 0.42], [0.3, 0.44], [0, 0.4]], 18); });
    for (const x of [-3.6, 3.6]) {
      k.mat(WOOD, K.metal, x).at(x, 0, 1.25, () => { k.lathe([[0.4, 0], [0.06, 0.06], [0.06, 0.7]], 14); k.lathe([[0.75, 0.7], [0.75, 0.76], [0, 0.765]], 22); });
      k.glow([1, 0.6, 0.25], 10).at(x, 0.76, 1.25, () => k.lathe([[0.05, 0], [0.05, 0.1], [0, 0.13]], 8));
      for (const e of [-1, 1]) chair(k, x + e * 1.4, 1.3, e < 0 ? Math.PI / 2 : -Math.PI / 2, rng.pick(CLOTH));
      k.mat(L.dark).rod([x, 3.3, 1.25], [x, 2.35, 1.25], 0.012, 4); k.mat(L.trim, K.metal).at(x, 2.12, 1.25, () => k.lathe([[0.3, 0], [0.1, 0.22], [0.03, 0.26]], 16)); k.glow(WARM, 13).ball(x, 2.16, 1.25, 0.08, 8);
      lamps.push({ x, y: 2, z: 1.25, c: [1, 0.68, 0.36], p: 14, r: 5 });
    }
    for (let x = -4.2; x < 3.4; x += 1.05) k.mat(L.steel, K.metal).at(x, 0, -1.75, () => { k.lathe([[0.17, 0], [0.03, 0.03], [0.03, 0.62]], 10); k.mat(CLOTH[0]!).lathe([[0.18, 0.62], [0.18, 0.7], [0, 0.71]], 12); });
    k.at(0, 2.75, -4.62, () => k.text(signs, 'Yes, there is soup', 0, 0, 0, 0.36, [1, 0.6, 0.25], 6, 5));
    lamps.push({ x: -0.7, y: 2.2, z: -3.3, c: WARM, p: 14, r: 7 });
    // Strings of lamps over the terrace.
    for (let i = 0; i < 12; i++) { const u = (i + 0.5) / 12; k.glow(WARM, 12).ball(-6 + u * 12, 3.75 - Math.sin(u * Math.PI * 3) ** 2 * 0.25, s.hd + 0.35, 0.055, 6); }
  },
  market(c) {
    const { k, signs, L, lamps, f, rng } = c, z = -1;
    const fit = { hw: 2.72, back: 1.45, shell: true, faction: 0, seed: f?.seed ?? 3 };
    k.at(0, 0, z, () => { for (const l of stall(k, signs, L, 'market', fit).lamps) lamps.push({ ...l, z: l.z + z }); });
    k.mat([0.3, 0.1, 0.05], K.leaf).sheet([-2.4, 0.014, 2.8], [4.8, 0, 0], [0, 0, -2], 0.8);
    lamps.push({ x: 0, y: 2.8, z: 1.6, c: WARM, p: 14, r: 8, far: true });
    for (const x of [-2.75, 2.75]) crate(k, rng, x, 0, 2.6, 0.6);
  },
  garden(c) {
    const { k, rng, L, lamps, s } = c;
    k.mat([0.07, 0.13, 0.03], K.leaf).at(0, 0.03, 0, () => k.lathe([[2.3, 0], [0, 0.02]], 24));
    for (const [x, z] of [[-2.9, -2.9], [2.9, -2.9], [-2.9, 2.9]] as const) {
      k.mat(CONCRETE, K.wall, x).box(x, 0, z, 1.6, 0.42, 1.6, 0.06); k.mat([0.035, 0.024, 0.016], K.leaf).box(x, 0.42, z, 1.36, 0.02, 1.36);
      plantTree(k, rng, x, 0.42, z, rng.range(3, 4.2), undefined, 34, 1);
    }
    for (let i = 0; i < 70; i++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 2.2, x = Math.cos(a) * r, z = Math.sin(a) * r, h = rng.range(0.12, 0.34); k.mat([0.1, 0.24, 0.05]).rod([x, 0.04, z], [x, h, z], 0.012, 3); k.mat(rng.pick([[0.6, 0.12, 0.08], [0.6, 0.42, 0.06], [0.42, 0.16, 0.5], [0.6, 0.55, 0.5]] as Rgb[]), K.leaf, i).ball(x, h, z, 0.06, 5); }
    k.mat(WOOD, K.metal); for (const [y, z] of [[0.42, -3.9], [0.42, -3.72], [0.42, -3.54]] as const) k.box(0, y, z, 2, 0.05, 0.14); k.box(0, 0.62, -4.06, 2, 0.12, 0.05); k.box(0, 0.8, -4.08, 2, 0.12, 0.05);
    k.mat(L.dark); for (const x of [-0.85, 0.85]) { k.box(x, 0, -3.75, 0.08, 0.42, 0.5); k.box(x, 0.4, -4.05, 0.08, 0.55, 0.06); }
    k.glow(WARM, 10).box(3.6, 0.5, 3.6, 0.16, 0.12, 0.16); k.mat(L.dark).box(3.6, 0, 3.6, 0.12, 0.5, 0.12);
    lamps.push({ x: 3, y: 0.9, z: 3, c: WARM, p: 14, r: 8, far: true }); void s;
  },
  lamp(c) {
    const { k, L, lamps, sparks } = c;
    k.mat(CONCRETE, K.wall).box(0, -0.6, 0, 0.5, 0.72, 0.5, 0.05);
    k.mat(L.alt, K.metal).rod([0, 0.1, 0], [0, 4.2, 0], 0.075, 9, 0.05); k.rod([0, 4.15, 0], [0, 4.5, 0.75], 0.045, 7);
    k.mat(L.trim, K.metal).at(0, 4.36, 0.85, () => k.lathe([[0.34, 0], [0.16, 0.18], [0, 0.22]], 14)); k.glow(WARM, 24).at(0, 4.34, 0.85, () => k.lathe([[0, -0.06], [0.2, -0.03], [0.28, 0.02]], 12));
    lamps.push({ x: 0, y: 4.1, z: 0.85, c: WARM, p: 34, r: 13, far: true }); sparks.push({ x: 0, y: 4.3, z: 0.85, s: 0.9, c: [2.4, 1.7, 1], k: 0 });
  },
  turret(c) {
    const { k, L, sparks } = c;
    k.mat(L.alt, K.hull, 5).lathe([[2.1, 0], [1.9, 1.1], [1.15, 1.5], [1.15, 2.3], [1.35, 2.4], [0, 2.42]], 8, { flat: true });
    k.mat(L.trim, K.hazard).lathe([[2.13, 0.3], [2.08, 0.62]], 8, { flat: true });
    const t = (c.d.spin = { kit: new Kit(), x: 0, y: 2.42, z: 0 }).kit;
    t.mat(L.main, K.metal, 1).box(0, 0.12, 0, 1.7, 0.95, 1.9, 0.18); t.mat(L.trim, K.metal).box(0, 0.2, 0, 1.76, 0.12, 1.5, 0.02);
    for (const x of [-0.62, 0.62]) { t.mat(L.dark, K.metal).rod([x, 0.62, 0.6], [x, 0.72, 3.1], 0.13, 10, 0.1); t.mat(L.steel).rod([x, 0.71, 2.8], [x, 0.735, 3.3], 0.16, 10, 0.16, true); }
    t.glow([1, 0.3, 0.12], 8).box(0, 0.62, 0.97, 0.3, 0.12, 0.04);
    sparks.push({ x: 0, y: 3.7, z: -0.6, s: 0.6, c: [3.4, 0.5, 0.2], k: 1.7 });
  },
  works(c) {
    const { k, L, lamps, signs, sparks, rng } = c;
    k.mat(L.main, K.hull, 6).box(0, 0, -0.9, 12, 4.6, 8.2, 0.1);
    // Saw-tooth roof with windows that face the light.
    for (let i = 0; i < 4; i++) { const x = -6 + i * 3; k.mat(L.alt, K.metal, i).quad([x, 5.8, 3.1], [x + 3, 4.6, 3.1], [x + 3, 4.6, -4.9], [x, 5.8, -4.9]); k.glow(WARM, 2.6).quad([x, 4.7, -4.8], [x, 4.7, 3], [x, 5.7, 3], [x, 5.7, -4.8]); k.mat(L.main, K.metal, i); k.tri([x, 4.6, 3.1], [x + 3, 4.6, 3.1], [x, 5.8, 3.1]); k.tri([x + 3, 4.6, -4.9], [x, 4.6, -4.9], [x, 5.8, -4.9]); }
    for (const x of [-3.4, 1.6]) { k.mat(L.trim, K.hazard).box(x, 0, 3.22, 3.8, 3.4, 0.08); k.mat(L.dark, K.box, 2).box(x, 0, 3.26, 3.4, 3.15, 0.08); }
    k.glow([1, 0.5, 0.18], 5).box(-3.4, 0.05, 3.32, 3.2, 0.1, 0.04); lamps.push({ x: -3.4, y: 0.5, z: 4, c: [1, 0.5, 0.2], p: 10, r: 5 });
    k.at(4.7, 2.6, 3.24, () => k.text(signs, 'Workshop', 0, 0, 0, 0.42, COOL, 6, 2.3));
    for (const x of [-4.8, -3.6]) k.mat(L.steel, K.metal, x).rod([x, 4.6, -3.6], [x, 9, -3.6], 0.36, 14, 0.3);
    sparks.push({ x: -4.8, y: 9.3, z: -3.6, s: 1.2, c: [4, 0.5, 0.25], k: 1.4 });
    for (let i = 0; i < 5; i++) crate(k, rng, 4 + (i % 2) * 1, i > 2 ? 0.7 : 0, 4.1, 0.9);
    k.glow(COOL, 16).box(-0.9, 3.8, 3.34, 1.4, 0.14, 0.16); lamps.push({ x: -0.9, y: 3.5, z: 4.6, c: COOL, p: 26, r: 11, far: true });
  },
  reactor(c) {
    const { k, L, lamps, sparks } = c;
    k.mat(L.main, K.hull, 8).lathe([[4.1, 0], [3.3, 2.8], [2.9, 4.6], [3.2, 6.6], [3.5, 7.4], [3.2, 7.4], [2.7, 6.4]], 32);
    k.mat(L.dark, K.metal).at(0, 6.3, 0, () => k.lathe([[2.75, 0], [0, 0.05]], 28));
    k.glow([0.35, 0.85, 1], 7).at(0, 6.38, 0, () => k.lathe([[1.6, 0], [0, 0.03]], 24));
    k.mat(L.trim, K.metal).lathe([[4.02, 0.4], [3.95, 0.75]], 32);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; k.at(Math.cos(a) * 3.9, 0, Math.sin(a) * 3.9, () => { k.mat(L.alt, K.metal, i).box(0, 0, 0, 0.7, 2.1, 1.2, 0.08); k.glow([0.35, 0.85, 1], 6).box(0.36, 0.5, 0, 0.02, 1.2, 0.18); }, -a); }
    lamps.push({ x: 0, y: 7.2, z: 0, c: [0.4, 0.85, 1], p: 30, r: 12, far: true }, { x: 0, y: 1.2, z: 5.2, c: [0.4, 0.85, 1], p: 12, r: 7 });
    for (const e of [-1, 1]) sparks.push({ x: e * 3.3, y: 7.7, z: 0, s: 1, c: [0.6, 2, 2.8], k: 1.3 + e * 0.2 });
  },
  lab(c) {
    const { k, glass, s, L, rng, lamps, signs, f } = c;
    hut(c, { skin: [0.52, 0.53, 0.53], inside: [0.5, 0.51, 0.51], sign: 'Laboratory', light: COOL, windows: [['f', -3.4, 2.2], ['f', 3.4, 2.2], ['l', 0.6, 2.4], ['r', 0.6, 2.4]] });
    // A dome on the roof with something growing, or glowing, in it.
    k.mat(L.steel, K.metal).at(-2.4, s.h, 0, () => k.lathe([[2.1, 0], [2.1, 0.35], [1.95, 0.35]], 28));
    glass.mat([0.5, 0.62, 0.66]).at(-2.4, s.h + 0.3, 0, () => glass.lathe(Array.from({ length: 8 }, (_, i) => [Math.cos((i / 7) * 1.5708) * 1.95, Math.sin((i / 7) * 1.5708) * 1.95] as [number, number]), 24, { crease: 1 }));
    const col = ORE[f?.yields ?? 'glass'] ?? ORE.glass!;
    for (let i = 0; i < 5; i++) k.glow([col[0] + 0.2, col[1] + 0.3, col[2] + 0.4], 1.6).at(-2.4 + rng.range(-0.8, 0.8), s.h + 0.2, rng.range(-0.8, 0.8), () => k.lathe([[0.16, 0], [0.2, 0.5], [0, rng.range(0.8, 1.4)]], 5, { flat: true }), 0, rng.range(-0.3, 0.3), rng.range(-0.3, 0.3));
    clutter({ ...c, s: { ...s, hw: 2 } }, 1);
    k.mat([0.5, 0.51, 0.52], K.metal).box(0, 0, -3.85, 10.6, 0.92, 0.8, 0.02); k.mat(L.dark, K.metal).box(0, 0.92, -3.85, 10.6, 0.05, 0.86);
    k.mat([0.5, 0.51, 0.52], K.metal, 2).box(0, 0, -0.3, 4.3, 0.88, 1.3, 0.03); k.mat(L.dark, K.metal).box(0, 0.88, -0.3, 4.4, 0.05, 1.4);
    for (let i = 0; i < 16; i++) { const x = -5 + i * 0.66; if (rng.chance(0.75)) k.glow(rng.pick([[0.3, 1, 0.6], [0.4, 0.7, 1], [1, 0.5, 0.8]] as Rgb[]), 1.8).at(x, 0.97, -3.85, () => k.lathe([[0.09, 0], [0.09, 0.05], [0.03, 0.2], [0.03, 0.3]], 9)); }
    for (const x of [-3, 0, 3]) { k.mat(L.dark, K.metal).box(x, 1.5, -4.22, 1.7, 0.95, 0.08, 0.02); k.glow([0.35, 0.8, 1], 2.4).box(x, 1.55, -4.17, 1.56, 0.82, 0.02); lamps.push({ x, y: 1.8, z: -3.5, c: [0.45, 0.8, 1], p: 4, r: 3 }); }
    k.at(0, 1.35, -0.3, () => { k.mat(L.steel, K.metal).lathe([[0.5, -0.42], [0.42, -0.36], [0.42, -0.3], [0, -0.3]], 18); k.glow([col[0] + 0.3, col[1] + 0.4, col[2] + 0.5], 5).ball(0, 0.12, 0, 0.26, 10); }); lamps.push({ x: 0, y: 1.6, z: 0.2, c: [0.6, 0.85, 1], p: 6, r: 3.4 });
    void signs;
  },
  statue(c) {
    const { k, L, lamps, signs, f } = c, bronze: Rgb = [0.3, 0.19, 0.07];
    k.mat(CONCRETE, K.wall, 9).box(0, 0, 0, 2.6, 0.4, 2.6, 0.06); k.box(0, 0.4, 0, 2, 1.5, 2, 0.05);
    k.at(0, 1.1, 1.02, () => k.text(signs, f?.name ?? 'Claude', 0, 0, 0, 0.2, WARM, 3, 1.8));
    k.mat(bronze, K.metal, 1).at(0, 1.9, 0, () => {
      // Twice life size, and rather more sure of itself.
      for (const x of [-0.24, 0.24]) { k.rod([x * 1.2, 0.1, 0], [x, 0.95, 0.03], 0.14, 10, 0.17); k.rod([x, 0.95, 0.03], [x * 0.9, 1.85, 0], 0.17, 10, 0.21); k.box(x * 1.2, 0, 0.09, 0.26, 0.17, 0.5, 0.05); }
      k.at(0, 1.75, 0, () => k.lathe([[0.36, 0], [0.32, 0.3], [0.44, 0.95], [0.4, 1.15], [0.14, 1.25]], 14), 0, 0, 0, 1);
      k.rod([0, 2.9, 0], [0, 3.15, 0], 0.1, 8); k.ball(0, 3.38, 0.02, 0.27, 16, 0.31);
      k.rod([-0.46, 2.78, 0], [-0.6, 2.15, 0.05], 0.12, 9, 0.1); k.rod([-0.6, 2.15, 0.05], [-0.46, 1.62, 0.22], 0.1, 9, 0.08); k.ball(-0.45, 1.55, 0.23, 0.11, 8);
      k.rod([0.46, 2.78, 0], [0.86, 3.1, 0.12], 0.12, 9, 0.1); k.rod([0.86, 3.1, 0.12], [0.98, 3.72, 0.3], 0.1, 9, 0.08); k.ball(1, 3.83, 0.33, 0.12, 8);
    });
    k.glow([1, 0.8, 0.5], 5).box(0, 5.29, 0.27, 0.3, 0.05, 0.05);
    for (const x of [-1.5, 1.5]) { k.mat(L.dark, K.metal).box(x, 0, 1.5, 0.24, 0.16, 0.24, 0.03); k.glow(WARM, 14).box(x, 0.16, 1.5, 0.16, 0.03, 0.16); lamps.push({ x, y: 0.5, z: 1.9, c: WARM, p: 24, r: 8, far: x > 0 }); }
  },
  shop(c) {
    const { k, s, L, rng, lamps, f } = c, v = f?.v ?? 'books';
    const look: Record<string, [skin: Rgb, inside: Rgb, light: Rgb, cloth: Rgb]> = {
      grocer: [[0.11, 0.15, 0.085], [0.44, 0.4, 0.3], WARM, [0.12, 0.22, 0.09]], clinic: [[0.5, 0.52, 0.52], [0.5, 0.53, 0.52], COOL, [0.06, 0.3, 0.28]], tailor: [[0.17, 0.075, 0.1], [0.4, 0.31, 0.28], WARM, [0.36, 0.08, 0.16]],
      plants: [[0.2, 0.26, 0.2], [0.34, 0.38, 0.28], [0.95, 0.95, 0.8], [0.08, 0.24, 0.1]], books: [[0.09, 0.12, 0.2], [0.38, 0.29, 0.19], [1, 0.72, 0.42], [0.1, 0.14, 0.32]], pets: [[0.34, 0.24, 0.12], [0.45, 0.38, 0.26], WARM, [0.4, 0.24, 0.05]], garage: [[0.26, 0.25, 0.24], [0.3, 0.3, 0.3], COOL, [0.5, 0.17, 0.03]],
    };
    const [skin, inside, light, cloth] = look[v] ?? look.books!;
    hut(c, { skin, inside, light, sign: f?.name ?? 'Shop', windows: [['f', -3.1, 2.2], ['f', 3.1, 2.2], ['b', 0, 0.8]], roof: [skin[0] * 0.5, skin[1] * 0.5, skin[2] * 0.5] });
    clutter(c, 2);
    // A striped awning over each window.
    for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const x = e * 3.1 - 1.35 + i * 0.45; k.mat(i % 2 ? [0.52, 0.49, 0.42] : cloth, K.leaf).quad([x, 2.32, s.hd + 1.25], [x + 0.45, 2.32, s.hd + 1.25], [x + 0.45, 2.85, s.hd + 0.02], [x, 2.85, s.hd + 0.02]); k.quad([x + 0.45, 2.31, s.hd + 1.25], [x, 2.31, s.hd + 1.25], [x, 2.84, s.hd + 0.02], [x + 0.45, 2.84, s.hd + 0.02]); }
    // Counter, till, and the shelf behind.
    k.mat(WOOD, K.metal, 2).box(0, 0, -1.42, 4.5, 0.96, 0.6, 0.03); k.mat(cloth, K.metal, 1).box(0, 0.12, -1.1, 4.2, 0.7, 0.04); k.mat([0.33, 0.22, 0.12], K.metal).box(0, 0.96, -1.42, 4.7, 0.07, 0.78, 0.02);
    k.mat(L.dark, K.metal).at(1.7, 1.03, -1.42, () => { k.box(0, 0, 0, 0.44, 0.2, 0.36, 0.03); k.glow([0.6, 0.9, 1], 2).box(0, 0.2, -0.05, 0.32, 0.18, 0.03); });
    k.mat(WOOD, K.metal, 5).box(0, 0, -3.95, 9.3, 0.1, 0.5); for (const y of [0.7, 1.3, 1.9]) k.mat(WOOD, K.metal, y).box(0, y, -3.85, 9.3, 0.05, 0.55);
    for (const e of [-1, 1]) for (const y of [0.35, 1, 1.65]) { k.mat(WOOD, K.metal, y + e).box(e * 4.38, y, -0.45, 0.6, 0.05, 6); if (y < 1) for (const z of [-3.4, -0.45, 2.5]) k.box(e * 4.38, 0, z, 0.6, 1.9, 0.05); }
    k.mat(cloth, K.leaf).sheet([-1.5, 0.012, 3.6], [3, 0, 0], [0, 0, -3.3], 0.5);
    lamps.push({ x: 0, y: 2, z: -2.4, c: light, p: 9, r: 5 });
    // Every ledge in the place: [x, y, z] with how it lies.
    const ledge = (n: number, fn: (x: number, y: number, z: number, side: boolean) => void) => {
      for (const y of [0.75, 1.35, 1.95]) for (let i = 0; i < n * 1.5; i++) fn(-4.4 + ((i + 0.5) / (n * 1.5)) * 8.8, y, -3.85, false);
      for (const e of [-1, 1]) for (const y of [0.4, 1.05, 1.7]) for (let i = 0; i < n; i++) fn(e * 4.38, y, -3.2 + ((i + 0.5) / n) * 5.5, true);
    };
    const pot = (x: number, y: number, z: number, h: number, r = 0.1) => { k.mat([0.3, 0.13, 0.07], K.metal, x).at(x, y, z, () => k.lathe([[r * 0.7, 0], [r, r * 1.5], [0, r * 1.45]], 10)); const g = rng.range(0.14, 0.3); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = h * rng.range(0.5, 1), t: [number, number, number] = [x + Math.cos(a) * h * 0.4, y + r * 1.4 + q, z + Math.sin(a) * h * 0.4], w = 0.03 + h * 0.05; k.mat([g * 0.4, g, g * 0.25], K.leaf, i).tri([x - w, y + r * 1.4, z], [x + w, y + r * 1.4, z], t); k.tri([x + w, y + r * 1.4, z], [x - w, y + r * 1.4, z], t); } };
    if (v === 'grocer') {
      const fruit: Rgb[] = [[0.5, 0.07, 0.03], [0.52, 0.27, 0.03], [0.2, 0.36, 0.05], [0.12, 0.16, 0.5], [0.34, 0.07, 0.3], [0.55, 0.45, 0.08]];
      ledge(6, (x, y, z, side) => { const col = rng.pick(fruit), a = side ? 0.24 : 0.36, b = side ? 0.36 : 0.22; k.mat(WOOD, K.metal, y).box(x, y, z, a * 2, 0.1, b * 2, 0.01); for (let i = 0; i < 9; i++) k.mat([col[0] * rng.range(0.8, 1.2), col[1] * rng.range(0.8, 1.2), col[2]], K.metal, i).ball(x + ((i % 3) - 1) * a * 0.6, y + 0.15 + rng.range(0, 0.04), z + (Math.floor(i / 3) - 1) * b * 0.6, 0.085, 6); });
      for (const e of [-1, 1]) for (let q = 0; q < 2; q++) { const x = e * (2.2 + q * 1.7), z = s.hd + 0.55, col = rng.pick(fruit); k.mat(WOOD, K.metal, q).box(x, 0, z, 1.5, 0.62, 0.7, 0.03); for (let i = 0; i < 24; i++) k.mat([col[0] * rng.range(0.8, 1.2), col[1] * rng.range(0.8, 1.2), col[2]], K.metal, i).ball(x - 0.6 + (i % 8) * 0.17, 0.68 + (i > 15 ? 0.1 : 0), z - 0.22 + (Math.floor(i / 8) % 3) * 0.2, 0.09, 6); }
    } else if (v === 'clinic') {
      ledge(7, (x, y, z) => { if (rng.chance(0.75)) k.mat(rng.pick([[0.5, 0.52, 0.53], [0.06, 0.3, 0.28], [0.1, 0.2, 0.42], [0.42, 0.12, 0.08]] as Rgb[]), K.metal, x).box(x, y, z, 0.24, rng.range(0.14, 0.34), 0.24, 0.03); });
      k.mat([0.5, 0.52, 0.52], K.metal).box(2.6, 0.5, 1.5, 0.8, 0.14, 1.9, 0.05); k.mat(L.steel).box(2.6, 0, 1.5, 0.4, 0.5, 1.2, 0.02);
      k.glow([0.2, 1, 0.75], 8).box(0, 2.55, -4.07, 0.62, 0.2, 0.02); k.box(0, 2.34, -4.07, 0.2, 0.62, 0.02);
      k.mat(L.steel, K.metal).rod([-2.9, 0, 1.8], [-2.9, 1.9, 1.8], 0.03, 6); k.glow(COOL, 12).box(-2.75, 1.85, 1.8, 0.5, 0.05, 0.3);
    } else if (v === 'tailor') {
      ledge(8, (x, y, z, side) => k.mat([rng.range(0.03, 0.45), rng.range(0.03, 0.35), rng.range(0.03, 0.4)], K.leaf, x + z).rod(side ? [x - 0.2, y + 0.14, z] : [x, y + 0.14, z - 0.2], side ? [x + 0.24, y + 0.14, z] : [x, y + 0.14, z + 0.24], 0.13, 9, 0.13, true));
      for (const [x, z, col] of [[-3.1, 2.9, [0.34, 0.06, 0.1]], [3.1, 2.9, [0.05, 0.1, 0.24]], [2.8, -0.2, [0.3, 0.24, 0.1]]] as [number, number, Rgb][]) k.at(x, 0, z, () => { k.mat(WOOD, K.metal).lathe([[0.26, 0], [0.05, 0.05], [0.05, 0.8]], 12); k.mat(col, K.leaf).lathe([[0.36, 0.55], [0.2, 1.05], [0.25, 1.4], [0.1, 1.55]], 14); k.mat(WOOD).lathe([[0.06, 1.55], [0.07, 1.65], [0, 1.7]], 8); });
    } else if (v === 'plants') {
      ledge(7, (x, y, z) => pot(x, y, z, rng.range(0.22, 0.42), 0.1));
      for (const [x, z] of [[-3.2, 3.1], [3.2, 3.1], [-3.2, -2.9], [2.9, 0.6]] as const) { k.mat([0.3, 0.13, 0.07], K.metal).at(x, 0, z, () => k.lathe([[0.26, 0], [0.36, 0.5], [0.28, 0.46]], 14)); plantTree(k, rng, x, 0.45, z, rng.range(1.5, 2.2), undefined, 16, 0.75); }
      for (let i = 0; i < 6; i++) pot(-4 + i * 1.6 + (i > 2 ? 0.2 : -0.2), 0.02, s.hd + 0.5, rng.range(0.5, 0.9), 0.18);
      for (const x of [-1.6, 0, 1.6]) { k.mat(L.dark).rod([x, 3.3, 0.8], [x, 2.6, 0.8], 0.012, 4); pot(x, 2.35, 0.8, 0.4, 0.15); }
    } else if (v === 'books') {
      ledge(5, (x, y, z, side) => { for (let i = 0; i < 9; i++) { const o = (i - 4) * 0.095, h = rng.range(0.26, 0.44), col = rng.pick([[0.24, 0.05, 0.04], [0.05, 0.1, 0.2], [0.1, 0.17, 0.08], [0.36, 0.27, 0.1], [0.42, 0.38, 0.3], [0.14, 0.06, 0.16]] as Rgb[]); if (rng.chance(0.92)) k.mat(col, K.metal, i).box(side ? x : x + o, y, side ? z + o : z, side ? 0.34 : 0.08, h, side ? 0.08 : 0.34); } });
      for (const [x, z] of [[-2.6, 2.3], [2.6, -0.2]] as const) for (let i = 0; i < 7; i++) k.mat([rng.range(0.08, 0.4), rng.range(0.05, 0.2), rng.range(0.04, 0.2)], K.metal, i).at(x, i * 0.09, z, () => k.box(0, 0, 0, 0.5, 0.085, 0.36, 0.01), rng.range(-0.4, 0.4));
      chair(k, 2.9, 2.5, -2.4, [0.3, 0.07, 0.04]);
    } else if (v === 'pets') {
      ledge(5, (x, y, z) => { if (rng.chance(0.55)) { k.mat(L.steel, K.metal).box(x, y, z, 0.42, 0.03, 0.42); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, q = 0.19; k.rod([x + Math.cos(a) * q, y, z + Math.sin(a) * q], [x + Math.cos(a) * q * 0.9, y + 0.42, z + Math.sin(a) * q * 0.9], 0.007, 3); } const col: Rgb = [rng.range(0.2, 0.5), rng.range(0.1, 0.4), rng.range(0.05, 0.3)]; k.mat(col, K.leaf).ball(x, y + 0.13, z, 0.1, 8); k.ball(x + 0.06, y + 0.23, z + 0.05, 0.06, 7); } else { k.glow([0.2, 0.55, 0.7], 0.8).box(x, y + 0.02, z, 0.44, 0.3, 0.4); k.mat([0.5, 0.2, 0.05]).ball(x, y + 0.2, z + 0.21, 0.04, 6); } });
      for (const x of [-2.9, 2.9]) k.mat(WOOD, K.metal, x).at(x, 0, 2.6, () => k.lathe([[0.42, 0], [0.5, 0.2], [0.42, 0.22], [0.38, 0.1], [0, 0.1]], 16));
    } else if (v === 'garage') {
      ledge(6, (x, y, z) => { if (rng.chance(0.8)) k.mat(rng.pick([[0.3, 0.3, 0.31], [0.5, 0.17, 0.03], [0.05, 0.05, 0.06], [0.32, 0.24, 0.08]] as Rgb[]), K.metal, x).box(x, y, z, rng.range(0.2, 0.45), rng.range(0.12, 0.3), rng.range(0.2, 0.4), 0.02); });
      for (const x of [-3, 3]) for (let i = 0; i < 3; i++) k.mat([0.045, 0.045, 0.05], K.metal, i).at(x, i * 0.27, 2.6, () => k.lathe([[0.28, 0.02], [0.45, 0], [0.48, 0.13], [0.45, 0.26], [0.28, 0.24], [0.28, 0.02]], 20));
      k.mat(L.trim, K.hazard).box(0, 0.01, s.hd + 1.8, 7, 0.012, 0.3);
    }
  },
  club(c) {
    const { k, s, L, rng, lamps, signs, f, sparks } = c, ROSE: Rgb = [1, 0.32, 0.38], GOLD: Rgb = [1, 0.66, 0.34], VELVET: Rgb = [0.24, 0.016, 0.05];
    hut(c, { skin: [0.075, 0.034, 0.046], inside: [0.2, 0.055, 0.075], light: GOLD, sign: f?.name ?? 'The Velvet Airlock', windows: [], roof: [0.05, 0.02, 0.035] });
    clutter(c, 3);
    // Outside: curtained windows with a glow behind, and a line of rose light round the eaves.
    for (const x of [-6.6, -3.6, 3.6, 6.6]) { k.mat(L.dark, K.metal).box(x, 0.8, s.hd + 0.01, 1.7, 2.1, 0.08, 0.03); k.glow(ROSE, 1.5).box(x, 0.92, s.hd + 0.04, 1.46, 1.86, 0.04); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) k.mat(VELVET, K.leaf, i).box(x + e * (0.7 - i * 0.16), 0.92, s.hd + 0.075, 0.13, 1.86, 0.03, 0.01); }
    k.glow(ROSE, 7); k.box(0, s.h - 0.28, s.hd + 0.27, s.hw * 2 + 0.4, 0.06, 0.05); for (const e of [-1, 1]) k.box(e * (s.hw + 0.27), s.h - 0.28, 0, 0.05, 0.06, s.hd * 2 + 0.4);
    lamps.push({ x: -5, y: 3.5, z: s.hd + 1.6, c: ROSE, p: 16, r: 9, far: true }, { x: 5, y: 3.5, z: s.hd + 1.6, c: ROSE, p: 16, r: 9 });
    k.mat(VELVET, K.leaf).sheet([-1.1, 0.013, s.hd - 0.2], [2.2, 0, 0], [0, 0, -7.4], 0.6);
    // Upstairs, which has windows and keeps them to itself.
    k.mat([0.075, 0.034, 0.046], K.wall, 3).box(0, 5.4, -1.6, 13.2, 3.3, 8.4, 0.05); k.mat([0.05, 0.02, 0.035], K.metal, 3).box(0, 8.66, -1.6, 13.8, 0.24, 9, 0.08); k.mat(L.trim, K.metal).box(0, 5.42, -1.6, 13.4, 0.14, 8.6);
    for (const [e, z0] of [[1, 2.6], [-1, -5.8]] as const) for (let i = 0; i < 5; i++) k.at(-5 + i * 2.5, 6.2, z0, () => { k.mat(L.dark, K.metal).box(0, 0, 0.02, 1.25, 1.75, 0.08, 0.03); k.glow(i === 3 ? GOLD : ROSE, i === 1 ? 0.25 : 1.1).box(0, 0.1, 0.05, 1.05, 1.55, 0.04); for (const q of [-1, 1]) k.mat(VELVET, K.leaf, q).box(q * 0.36, 0.1, 0.085, 0.32, 1.55, 0.03, 0.01); }, e > 0 ? 0 : Math.PI);
    // The long bar down one side.
    k.mat(WOOD, K.metal, 1).box(-6.25, 0, -0.6, 0.6, 1.02, 8, 0.03); k.mat([0.26, 0.17, 0.05], K.metal).box(-6.25, 1.02, -0.6, 0.82, 0.07, 8.2, 0.02); k.glow(ROSE, 4).box(-5.92, 0.12, -0.6, 0.03, 0.03, 7.8);
    k.glow(GOLD, 1.1).box(-8.95, 0.7, -0.6, 0.04, 1.7, 7.8);
    for (const y of [0.7, 1.25, 1.8]) { k.mat(WOOD, K.metal, y).box(-8.75, y, -0.6, 0.45, 0.05, 8); for (let i = 0; i < 26; i++) if (rng.chance(0.85)) k.mat(rng.pick([[0.08, 0.25, 0.1], [0.4, 0.2, 0.03], [0.4, 0.38, 0.33], [0.3, 0.03, 0.06], [0.08, 0.12, 0.3]] as Rgb[]), K.metal, i).at(-8.72, y + 0.05, -4.4 + i * 0.3, () => k.lathe([[0.055, 0], [0.055, 0.2], [0.02, 0.28], [0.02, 0.36], [0, 0.36]], 8)); }
    for (let z = -4; z < 3.2; z += 1.1) k.mat(L.steel, K.metal).at(-5.2, 0, z, () => { k.lathe([[0.17, 0], [0.03, 0.03], [0.03, 0.66]], 10); k.mat(VELVET).lathe([[0.19, 0.66], [0.19, 0.75], [0, 0.77]], 12); });
    for (const z of [-3.4, -0.6, 2.2]) { k.mat(L.dark).rod([-6.2, 4.2, z], [-6.2, 2.7, z], 0.012, 4); k.glow(GOLD, 9).ball(-6.2, 2.6, z, 0.11, 10); lamps.push({ x: -6.6, y: 2.5, z, c: GOLD, p: 9, r: 5 }); }
    // A stage with a curtain, a low piano and something to sing into.
    k.mat(WOOD, K.metal, 4).box(0.4, 0, -5.2, 6, 0.45, 2.2, 0.03); for (let i = 0; i < 24; i++) k.mat([VELVET[0] * (i % 2 ? 1.2 : 0.75), VELVET[1], VELVET[2]], K.leaf, i).box(-2.6 + i * 0.26, 0.45, -6.16, 0.26, 3.3, i % 2 ? 0.16 : 0.08, 0.03);
    k.at(2, 0.45, -5.3, () => { k.mat([0.02, 0.018, 0.02], K.metal).box(0, 0.4, 0, 1.5, 0.35, 1.1, 0.06); for (const [x, z] of [[-0.6, -0.4], [0.6, -0.4], [0, 0.4]] as const) k.rod([x, 0, z], [x, 0.42, z], 0.035, 6); k.mat([0.55, 0.53, 0.48]).box(-0.82, 0.55, 0, 0.2, 0.04, 0.96); });
    k.mat(L.steel, K.metal).rod([-0.2, 0.45, -4.6], [-0.2, 1.85, -4.6], 0.015, 5); k.mat(L.dark).ball(-0.2, 1.9, -4.6, 0.05, 8);
    for (let i = 0; i < 9; i++) k.glow(GOLD, 9).ball(-2.3 + i * 0.68, 0.5, -4.16, 0.05, 6);
    lamps.push({ x: 0.2, y: 3.4, z: -4.4, c: [1, 0.72, 0.6], p: 26, r: 7 });
    // Booths and small tables, each with a lamp of its own.
    k.mat(VELVET, K.leaf).box(8.5, 0, 0, 1.2, 0.48, 8.8, 0.06); k.box(9, 0.48, 0, 0.24, 0.7, 8.8, 0.06);
    const table = (x: number, z: number, r: number) => { k.mat([0.03, 0.025, 0.028], K.metal, z).at(x, 0, z, () => { k.lathe([[0.3, 0], [0.05, 0.05], [0.05, 0.68]], 14); k.lathe([[r, 0.68], [r, 0.74], [0, 0.745]], 22); }); k.glow(ROSE, 7).at(x, 0.75, z, () => k.lathe([[0.06, 0], [0.08, 0.1], [0, 0.18]], 10)); lamps.push({ x, y: 1.3, z, c: ROSE, p: 6, r: 3.6 }); };
    for (const z of [-3, 0, 3]) table(6.7, z, 0.5); table(0.9, 1, 0.62);
    // A door that is nobody's business.
    k.mat(WOOD, K.metal, 7).box(6.2, 0, -6.26, 1.15, 2.3, 0.08, 0.02); k.mat([0.5, 0.33, 0.08], K.metal).ball(5.75, 1.1, -6.18, 0.05, 8); k.at(6.2, 2.55, -6.24, () => k.text(signs, 'Residents', 0, 0, 0, 0.2, ROSE, 4, 2));
    for (let i = 0; i < 14; i++) k.glow(i % 2 ? ROSE : GOLD, 8).ball(-8.6 + i * 1.32, 3.95 - Math.sin((i / 13) * Math.PI * 4) ** 2 * 0.3, 4.6, 0.05, 6);
    sparks.push({ x: -s.hw + 0.3, y: s.h + 0.4, z: s.hd, s: 1, c: [4, 0.8, 1], k: 1.6 });
  },
  tree(c) {
    const { k, rng, f } = c, g = f ? f.under(0, 0) : 0;
    k.mat(CONCRETE, K.wall, rng.next()).at(0, g, 0, () => k.lathe([[0.9, -0.5], [0.9, 0.4], [0.76, 0.44], [0.7, 0.36], [0, 0.36]], 20));
    k.mat([0.035, 0.024, 0.016], K.leaf).at(0, g + 0.365, 0, () => k.lathe([[0.7, 0], [0, 0.03]], 16));
    plantTree(k, rng, 0, g + 0.36, 0, rng.range(3.6, 5.4), undefined, 40, 1.15);
    for (let i = 0; i < 14; i++) { const a = i * 0.45, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55, h = rng.range(0.14, 0.26); k.mat([0.1, 0.22, 0.05]).rod([x, g + 0.36, z], [x, g + 0.36 + h, z], 0.01, 3); k.mat(rng.pick([[0.5, 0.36, 0.06], [0.46, 0.1, 0.08], [0.4, 0.2, 0.42], [0.55, 0.52, 0.44]] as Rgb[]), K.leaf).ball(x, g + 0.38 + h, z, 0.05, 5); }
  },
  den(c) {
    const { k, L, rng, lamps, signs, f } = c, SICK: Rgb = [0.5, 1, 0.55];
    hut(c, { skin: [0.12, 0.115, 0.11], inside: [0.13, 0.13, 0.12], light: [0.8, 0.85, 0.6], sign: f?.name ?? 'Laundry', windows: [], roof: [0.06, 0.06, 0.06] });
    clutter(c, 3);
    // One honest washing machine, for the look of it. It is where they keep the kettle.
    k.mat([0.5, 0.5, 0.48], K.metal).box(3.2, 0, 1.2, 0.9, 1.05, 1.9, 0.05); for (const z of [0.7, 1.7]) k.mat(L.dark, K.metal).at(2.74, 0.55, z, () => k.lathe([[0.3, 0], [0.24, 0.05], [0, 0.03]], 18), 0, 0, Math.PI / 2);
    k.mat([0.09, 0.09, 0.09], K.box, 2).box(0, 0, -1.02, 5.1, 0.98, 0.6, 0.03); k.mat(L.steel, K.metal).box(0, 0.98, -1.02, 5.3, 0.05, 0.74, 0.01);
    for (const y of [0.6, 1.2, 1.8]) { k.mat(L.steel, K.metal, y).box(0, y, -2.87, 7.3, 0.04, 0.45); for (let i = 0; i < 10; i++) if (rng.chance(0.75)) { const x = -3.3 + i * 0.73; if (rng.chance(0.3)) k.glow(rng.pick([[0.6, 0.3, 1], SICK, [0.3, 0.8, 1]] as Rgb[]), 3).at(x, y + 0.04, -2.87, () => k.lathe([[0.1, 0], [0.12, 0.15], [0, 0.3]], 5, { flat: true })); else crate(k, rng, x, y + 0.04, -2.87, rng.range(0.25, 0.42)); } }
    for (let i = 0; i < 5; i++) crate(k, rng, -3 + (i % 2) * 0.7, i > 2 ? 0.55 : 0, 0.4 + (i % 3) * 0.75, 0.68);
    lamps.push({ x: 0, y: 2.2, z: -2, c: SICK, p: 6, r: 4 });
    k.at(0, 2.35, -3.08, () => k.text(signs, 'No refunds. No names.', 0, 0, 0, 0.17, SICK, 3, 3));
  },
};
