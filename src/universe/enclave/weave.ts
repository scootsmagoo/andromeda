import type { Rng } from '../../core/rng';
import { LAMPS, roadHalf, walkWidth, type Block } from '../citylayout';
import { Pen, type SkinId } from '../cityvol';
import type { FitKind, Plan } from '../streetplan';
import type { Enclave } from '../zoning';

/** What the peoples' quarters have in common: houses set along the pavement, doors that know which wall they are in, gates at the edge. */

export type Kind = `x:${string}`;
export type Rect = readonly [number, number, number, number];
interface Note { k: Kind; x: number; z: number; a: number; hx: number; hz: number; t: number; solid: boolean; of: number }
/** Doors, signs and bridges belong to houses, and houses are laid out first: whoever builds leaves word here for whoever dresses. */
const NOTES = new WeakMap<Block, Note[]>();

/** Direction of a fit's front, and the angle that gives it. */
export const ahead = (a: number): [number, number] => [-Math.sin(a), Math.cos(a)];
export const facing = (dx: number, dz: number) => Math.atan2(-dx, dz);

export class Kin extends Pen {
  constructor(readonly block: Block, r: Rng) { super(block, r); NOTES.set(block, []); }
  get mark() { return this.block.vols[this.block.vols.length - 1]?.seed ?? 0; }
  /** A shape turned on a lathe, as cones cut short: pairs of radius and height, bottom up. `sz` stretches it along z. */
  spun(x: number, z: number, p: readonly (readonly [number, number])[], skin: SkinId, n = 20, sz = 1) {
    for (let i = 1; i < p.length; i++) { const [r0, y0] = p[i - 1]!, [r1, y1] = p[i]!; if (y1 > y0 + 0.01) this.add(x, z, r0, r0 * sz, y0, y1, n, Math.max(0.02, r1 / r0), skin); }
  }
  /** Something belonging to the house last built, or to nobody if `free`. */
  note(k: Kind, x: number, z: number, a: number, hx: number, hz: number, t: number, solid = false, free = false) { NOTES.get(this.block)!.push({ k, x, z, a, hx, hz, t, solid, of: free ? 0 : this.mark }); }
  /** Room for something `r` across that nobody has a claim on: no wall within it, no door or bridge foot. */
  free(x: number, z: number, r: number) {
    const { vols, lot } = this.block; if (x - r < lot[0] || x + r > lot[1] || z - r < lot[2] || z + r > lot[3]) return false;
    for (const v of vols) if (v.b < 3 && (v.n > 4 ? Math.hypot(v.x - x, v.z - z) < v.hx * Math.max(1, v.taper) + r : Math.abs(v.x - x) < v.hx + r && Math.abs(v.z - z) < v.hz + r)) return false;
    for (const n of NOTES.get(this.block)!) if (n.t > 0.2 && (n.solid || n.k.endsWith('door')) && Math.hypot(n.x - x, n.z - z) < Math.max(n.hx, n.hz) + r + 1.6) return false;
    return true;
  }
  /** On the wall of something round or square: `r` out from its middle. */
  wall(k: Kind, x: number, z: number, r: number, a: number, hx: number, hz: number, t: number, solid = false) { const [dx, dz] = ahead(a); this.note(k, x + dx * r, z + dz * r, a, hx, hz, t, solid); }
}
/** Puts out what the builders asked for. What hung on a house that has come down is gone with it, but keeps its place in the list. */
export function noted(p: Plan) {
  for (const n of NOTES.get(p.o) ?? []) { const up = !n.of || p.o.vols.some((v) => v.seed === n.of && !v.whole && !v.wreck); p.put(up ? n.k : 'x:gone', n.x, n.z, n.hx, n.hz, n.t, up && n.solid, n.a); }
}

/** A house plot on the street: its middle, half its width along the street and half its depth, and which way the street is. */
export interface Plot { x: number; z: number; w: number; d: number; a: number; /** How far along its side, -1 to 1, and which side. */ at: number; side: number }
/** Plots all round a block, `deep` from the lot line inwards, with lanes `gap` wide between groups of `run`. Leaves the middle: `yard`. */
export function front(lot: Rect, g: Rng, deep: number, wide: readonly [number, number], run: number, gap: number): { plots: Plot[]; yard: Rect } {
  const [x0, x1, z0, z1] = lot, plots: Plot[] = [];
  for (let side = 0; side < 4; side++) {
    // The sides along x take the corners; the others stop a lane short of them.
    const along = side < 2, s = side & 1 ? 1 : -1, from = along ? x0 : z0 + deep + gap, to = along ? x1 : z1 - deep - gap, len = to - from, n = Math.max(1, Math.round(len / ((wide[0] + wide[1]) / 2 + gap / run))), lanes = Math.floor((n - 1) / run), w = (len - lanes * gap) / n;
    const cut = Array.from({ length: n }, () => g.range(-0.5, 0.5) * (wide[1] - wide[0]) * 0.8); let at = from;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, own = last ? to - at : w + (cut[i]! - (i ? cut[i - 1]! : 0)) * 0.5, c = at + own / 2, q = along ? (s > 0 ? z1 - deep / 2 : z0 + deep / 2) : s > 0 ? x1 - deep / 2 : x0 + deep / 2;
      plots.push({ x: along ? c : q, z: along ? q : c, w: own / 2, d: deep / 2, a: along ? facing(0, s) : facing(s, 0), at: ((c - from) / len) * 2 - 1, side });
      at += own; if ((i + 1) % run === 0 && !last) at += gap;
    }
  }
  return { plots, yard: [x0 + deep + gap, x1 - deep - gap, z0 + deep + gap, z1 - deep - gap] };
}
/** Half extents of a plot along x and z. */
export const spanOf = (p: Plot): [number, number] => (p.side < 2 ? [p.w, p.d] : [p.d, p.w]);
/** Which plan a block gets: neighbours never have the same one. */
export const pick4 = (o: Block, e: Enclave) => (((o.cx - e.cx + 32) + 2 * (o.cy - e.cy + 32) + (e.key & 3)) & 3) as 0 | 1 | 2 | 3;
export const middle = ([x0, x1, z0, z1]: Rect) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 });

/** Same rule as zoning.ts: a square with its corners cut. */
const within = (e: Enclave, cx: number, cy: number) => { const a = Math.abs(cx - e.cx), b = Math.abs(cy - e.cy); return Math.max(a, b) <= e.r && a + b <= e.r * 1.6; };

/** Turns the town's own kerb things into theirs, in place: they stand clear of each other already. */
export function swap(p: Plan, to: Partial<Record<FitKind, FitKind>>, tree = 0.22) {
  for (const f of p.out) { const k = to[f.k]; if (!k) continue; const was = f.k; f.k = k; if (k === 'x:gone') f.solid = false; else if (was === 'tree') { f.hx = f.hz = tree; f.t = 2.5; f.solid = true; } }
}
const across = (cy: number) => roadHalf(cy) + 10.2;
/**
 * A gate over every street that leaves the quarter, just before the crossing: a post on each pavement at the kerb, and what joins them.
 * Each block sees to its own posts; the one on the low side hangs the rest.
 */
export function gates(p: Plan, e: Enclave, post: Kind, span: Kind, h: number, r = 0.5) {
  const { o } = p;
  for (let side = 0; side < 4; side++) for (const end of [0, 1]) {
    const along = side < 2, s = side & 1, x1 = along ? (s ? 1 : -1) : 0, y1 = along ? 0 : s ? 1 : -1, ex = along ? 0 : end ? 1 : -1, ey = along ? (end ? 1 : -1) : 0;
    if (!within(e, o.cx + x1, o.cy + y1) || (within(e, o.cx + ex, o.cy + ey) && within(e, o.cx + x1 + ex, o.cy + y1 + ey))) continue;
    const L = along ? o.lv : o.lu, W = along ? o.lu : o.lv, rh = roadHalf(along ? o.cx + s : o.cy + s), t = (end ? 1 : -1) * (L / 2 - across((along ? o.cy : o.cx) + end)), q = (s ? 1 : -1) * (W / 2 - rh - 0.2 - r), a = along ? 0 : Math.PI / 2;
    const x = along ? q : t, z = along ? t : q;
    for (const f of p.out) if (Math.abs(f.x - x) < f.hx + r + 0.8 && Math.abs(f.z - z) < f.hz + r + 0.8) { f.k = 'x:gone'; f.solid = false; }
    // Turned so that its local x points out over the road.
    p.put(post, x, z, r, r, h, true, a + (s ? 0 : Math.PI));
    if (s) p.put(span, along ? W / 2 : t, along ? t : W / 2, rh + 0.2 + r, 0.4, h, false, a);
  }
}
/** Lines strung from lamp post to lamp post over the narrower streets, by the block on the low side. */
export function strung(p: Plan, k: Kind, h: number, share: number, widest = 13) {
  const { o, r } = p;
  for (const along of [true, false]) {
    const line = along ? o.cx + 1 : o.cy + 1, cross = along ? o.cy : o.cx, L = along ? o.lv : o.lu, W = along ? o.lu : o.lv, rh = roadHalf(line);
    if (rh > widest) continue;
    for (const f of LAMPS) {
      if (!r.chance(share) || f * L < roadHalf(cross) + 16 || (1 - f) * L < roadHalf(cross + 1) + 16) continue;
      const t = (f + 0.045 - 0.5) * L; p.put(k, along ? W / 2 : t, along ? t : W / 2, rh + 0.8, 0.1, h, false, along ? 0 : Math.PI / 2);
    }
  }
}
/** Spots along the front of the lot, a little in from the pavement, where a quarter puts things of its own. */
export const paved = (o: Block) => [walkWidth(o.cx), walkWidth(o.cx + 1), walkWidth(o.cy), walkWidth(o.cy + 1)] as const;
