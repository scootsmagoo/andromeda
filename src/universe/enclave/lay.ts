import type { Rgb } from '../../core/math';
import { hex } from '../../core/math';
import type { Rng } from '../../core/rng';
import { roadHalf, walkWidth } from '../citylayout';
import { Skin, type Block, type SkinId, type Vol } from '../cityvol';
import type { Fit, FitKind, Plan } from '../streetplan';
import { inside, type Enclave } from '../zoning';

/** Tools the quarters are laid out with: plots, walls that face something, gates where the streets come in. */

export type Rect = readonly [x0: number, x1: number, z0: number, z1: number];
export const mid = ([x0, x1, z0, z1]: Rect) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 });
export const inset = ([x0, x1, z0, z1]: Rect, d: number, e = d): Rect => [x0 + d, x1 - d, z0 + e, z1 - e];
export const tint = (c: string | Rgb, k = 1): Rgb => { const [r, g, b] = typeof c === 'string' ? hex(c) : c; return [r * k, g * k, b * k]; };
/** Angle whose front looks along a direction, and the one whose own x runs along it. */
export const facing = (dx: number, dz: number) => Math.atan2(-dx, dz);
export const along = (dx: number, dz: number) => Math.atan2(dz, dx);
/** The two ways round a plan: `u` runs along x, or along z when turned. */
export const turn = (sw: boolean) => (u: number, v: number): [number, number] => (sw ? [v, u] : [u, v]);

/** Cuts a length into pieces of about `want`, uneven, `gap` apart. Middles and halves. */
export function pieces(a: number, b: number, want: readonly [number, number], gap: number, r: Rng): [mid: number, half: number][] {
  const out: [number, number][] = [], n = Math.max(1, Math.round((b - a + gap) / ((want[0] + want[1]) / 2 + gap))), w = Array.from({ length: n }, () => r.range(want[0], want[1])), k = (b - a - gap * (n - 1)) / w.reduce((s, v) => s + v, 0);
  let at = a;
  for (const v of w) { const l = v * k; out.push([at + l / 2, l / 2]); at += l + gap; }
  return out;
}

export interface Wall { x: number; z: number; a: number; half: number; v: Vol; /** Metres to the edge of the plot in front of it. */ edge: number }
/** Sides of the houses that stand on the ground, by what they are built of. */
export function walls(o: Block, skins: readonly SkinId[], least = 1.6): Wall[] {
  const out: Wall[] = [], [x0, x1, z0, z1] = o.lot;
  for (const v of o.intact ?? o.vols) {
    if (v.n !== 4 || v.b > 0.8 || v.t - v.b < 2.4 || !skins.includes(v.skin)) continue;
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const half = dx ? v.hz : v.hx; if (half < least) continue;
      const x = v.x + dx * v.hx, z = v.z + dz * v.hz;
      out.push({ x, z, a: facing(dx, dz), half, v, edge: dx < 0 ? x - x0 : dx > 0 ? x1 - x : dz < 0 ? z - z0 : z1 - z });
    }
  }
  return out;
}
/** A spot `p` along a wall and `d` out from it. */
export const on = (w: Wall, p: number, d: number): [number, number] => [w.x + p * Math.cos(w.a) - d * Math.sin(w.a), w.z + p * Math.sin(w.a) + d * Math.cos(w.a)];
/** Too high to step onto, and not a bridge. */
export const bars = (v: Vol) => v.t > 1.8 || (v.t > 0.7 && v.skin !== Skin.Wood && v.skin !== Skin.Flags);
const LOW = new WeakMap<readonly Vol[], Vol[]>();
/** What stands in one's way on the ground, picked out once. */
export function low(o: Block): Vol[] { const all = o.intact ?? o.vols; let l = LOW.get(all); if (!l) LOW.set(all, (l = all.filter((v) => v.b < 2.6 && bars(v)))); return l; }
/** Whether so much ground in front of a stretch of wall is open: `h` half wide, `d` deep. */
export function open(p: Plan, w: Wall, at: number, h: number, d: number, mind = true): boolean {
  const [x, z] = on(w, at, d / 2 + 0.06), c = Math.abs(Math.cos(w.a)), s = Math.abs(Math.sin(w.a)), hx = c * h + s * d / 2, hz = s * h + c * d / 2, { lot } = p.o, e = 0.4;
  if (x - hx < lot[0] - e || x + hx > lot[1] + e || z - hz < lot[2] - e || z + hz > lot[3] + e) return false;
  for (const v of low(p.o)) if (v !== w.v && Math.abs(x - v.x) < v.hx + hx && Math.abs(z - v.z) < v.hz + hz) return false;
  return !mind || !crowded(p, x, z, hx, hz);
}
/** Something already stands there. */
export const crowded = (p: Plan, x: number, z: number, hx: number, hz: number, gap = 0) => {
  for (const f of p.out) { const dx = Math.abs(x - f.x), dz = Math.abs(z - f.z), far = f.hx + f.hz + gap; if (dx >= far + hx || dz >= far + hz) continue; const [a, b] = size(f); if (dx < a + hx + gap && dz < b + hz + gap && !AIR.test(f.k)) return true; }
  return false;
};
/** Overhead, or underfoot. */
const AIR = /\.(over|trim|flat|gate)\w*$|^(inlay|string)$/;
export const size = (f: Fit): [number, number] => { const c = Math.abs(Math.cos(f.a)), s = Math.abs(Math.sin(f.a)); return [c * f.hx + s * f.hz, s * f.hx + c * f.hz]; };
/** Puts a thing down if its spot is inside the plot, off the houses and not taken; `on` limits what it may stand on. */
export function set(p: Plan, k: FitKind, x: number, z: number, hx: number, hz: number, t: number, solid = false, a = 0, gap = 0.15): boolean {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), ex = c * hx + s * hz, ez = s * hx + c * hz, { lot } = p.o;
  if (x - ex < lot[0] || x + ex > lot[1] || z - ez < lot[2] || z + ez > lot[3]) return false;
  for (const v of t > 2.6 ? p.o.intact ?? p.o.vols : low(p.o)) if (v.b < Math.max(2.4, t) && bars(v) && Math.abs(x - v.x) < v.hx + ex + gap && Math.abs(z - v.z) < v.hz + ez + gap) return false;
  if (crowded(p, x, z, ex, ez, gap)) return false;
  p.put(k, x, z, hx, hz, t, solid, a);
  return true;
}

/** Ways in: each street between two blocks of a quarter, where it leaves the quarter, gets a gate, half from either side. Wide avenues get a pylon on each pavement. `t` is 1 where the halves meet overhead. */
export function gates(p: Plan, e: Enclave, kind: `x:${string}`, leg = 0.42) {
  const { o } = p;
  for (const s of [-1, 1]) for (const q of [-1, 1]) for (const alongZ of [true, false]) {
    // The street on side `s`, and the end of it on side `q`.
    const nb: [number, number] = alongZ ? [o.cx + s, o.cy] : [o.cx, o.cy + s], past: [number, number] = alongZ ? [o.cx, o.cy + q] : [o.cx + q, o.cy];
    // One leaves where the quarter ends on either side of the street ahead, and there has to be something across it to hold up the other half.
    const beyond: [number, number] = alongZ ? [nb[0], past[1]] : [past[0], nb[1]];
    if (!inside(e, ...nb) || (inside(e, ...past) && inside(e, ...beyond)) || !o.kin?.[(alongZ ? 0 : 2) + (s > 0 ? 1 : 0)]) continue;
    const line = (alongZ ? o.cx : o.cy) + (s > 0 ? 1 : 0), cross = (alongZ ? o.cy : o.cx) + (q > 0 ? 1 : 0), rh = roadHalf(line), W = alongZ ? o.lu : o.lv, D = alongZ ? o.lv : o.lu;
    const side = s * (W / 2 - rh - 0.18 - leg), end = q * (D / 2 - roadHalf(cross) - walkWidth(cross) - 2.2), x = alongZ ? side : end, z = alongZ ? end : side;
    p.out = p.out.filter((f) => f.k === 'signal' || Math.abs(f.x - x) > size(f)[0] + 1.6 || Math.abs(f.z - z) > size(f)[1] + 1.6);
    p.put(kind, x, z, leg, leg, rh < 10 ? 1 : 0, true, alongZ ? along(s, 0) : along(0, s));
    // Too wide for a beam: colours and lamps on a line from one pylon to the other, hung by the block on the low side.
    if (rh >= 10 && s > 0) p.put(`${kind}line.over`, alongZ ? W / 2 : end, alongZ ? end : W / 2, rh + 0.2 + leg, 0.3, 8.7, false, alongZ ? 0 : Math.PI / 2);
  }
}
/** Keeps from the usual kerb things only what will do for a quarter. */
export const thin = (p: Plan, r: Rng, keep: Partial<Record<FitKind, number>>, rest = 0.5) => { p.out = p.out.filter((f) => f.k === 'signal' || r.chance(keep[f.k] ?? rest)); };
/** Spots along the pavements, by the kerb, clear of crossings and of what stands there: calls back with a facing to the houses and one to the road. */
export function kerbs(p: Plan, step: number, h: number, d: number, f: (x: number, z: number, inward: number, i: number, narrow: boolean, len: number) => void) {
  const { o } = p; let i = 0;
  for (let side = 0; side < 4; side++) {
    const alongZ = side < 2, s = side & 1 ? 1 : -1, line = (alongZ ? o.cx : o.cy) + (s > 0 ? 1 : 0), cross = alongZ ? o.cy : o.cx, W = alongZ ? o.lu : o.lv, L = alongZ ? o.lv : o.lu, rh = roadHalf(line), q = s * (W / 2 - rh - 0.3 - d);
    for (let a = -L / 2 + roadHalf(cross) + 12 + step / 2; a < L / 2 - roadHalf(cross + 1) - 12; a += step) {
      const x = alongZ ? q : a, z = alongZ ? a : q, hx = alongZ ? d : h, hz = alongZ ? h : d;
      // Lamps have their places already.
      const fr = (a / L + 0.5 - 0.14) / 0.12; if (Math.abs(fr - Math.round(fr)) * 0.12 * L < h + 0.35) continue;
      if (crowded(p, x, z, hx, hz, 0.3)) continue;
      f(x, z, alongZ ? facing(-s, 0) : facing(0, -s), i++, rh < 10, rh);
    }
  }
}
