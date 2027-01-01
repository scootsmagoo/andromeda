/** What stands about on a patch of ground, as far as feet and bullets care: turned boxes and tilted floors, in the patch's metres. Pure. */

export interface Post { x: number; z: number; /** Turn about up, as three has it. */ r: number }
export interface Box extends Post { hx: number; hz: number; y0: number; y1: number; /** Can be stood on. */ top?: boolean; /** So that it can be taken away again: a door. */ id?: string }
/** A floor to walk on, sloping by `sx` and `sz` metres a metre along its own axes. */
export interface Slab extends Post { hx: number; hz: number; y: number; sx?: number; sz?: number; id?: string; /** An oval and not a box: the floor of a round room. */ round?: boolean }
/** The underside of something. */
export type Lid = Slab;

/** From a thing's own axes to the patch's, and back. */
export const outOf = (p: Post, u: number, v: number): [number, number] => { const c = Math.cos(p.r), s = Math.sin(p.r); return [p.x + c * u + s * v, p.z - s * u + c * v]; };
export const inTo = (p: Post, x: number, z: number): [number, number] => { const c = Math.cos(p.r), s = Math.sin(p.r), a = x - p.x, b = z - p.z; return [c * a - s * b, s * a + c * b]; };

/** How much of a step feet take without being asked, and how tall whoever owns them is. */
const STEP = 0.55, TALL = 1.75;

export class Solids {
  boxes: Box[] = []; slabs: Slab[] = []; lids: Lid[] = [];
  /** Everything is within this of the middle. */
  reach = 0;
  box(b: Box) { this.boxes.push(b); this.far(b); return b; }
  slab(s: Slab) { this.slabs.push(s); this.far(s); return s; }
  lid(s: Lid) { this.lids.push(s); this.far(s); return s; }
  private far(b: Post & { hx: number; hz: number }) { this.reach = Math.max(this.reach, Math.hypot(b.x, b.z) + Math.hypot(b.hx, b.hz) + 1); }
  drop(id: string) { this.boxes = this.boxes.filter((b) => b.id !== id); this.slabs = this.slabs.filter((b) => b.id !== id); this.lids = this.lids.filter((b) => b.id !== id); }

  floor(x: number, y: number, z: number): number {
    let f = -Infinity;
    if (Math.hypot(x, z) > this.reach) return f;
    for (const s of this.slabs) { const h = over(s, x, z); if (h !== null && h > f && y > h - STEP - 0.25) f = h; }
    for (const b of this.boxes) if (b.top && b.y1 > f && y > b.y1 - STEP && !far(b, x, z, 0)) { const [u, v] = inTo(b, x, z); if (Math.abs(u) < b.hx && Math.abs(v) < b.hz) f = b.y1; }
    return f;
  }
  ceiling(x: number, y: number, z: number): number {
    let f = Infinity;
    if (Math.hypot(x, z) > this.reach) return f;
    for (const s of this.lids) { const h = over(s, x, z); if (h !== null && h < f && h > y + 0.9) f = h; }
    return f;
  }
  /** Where a body of radius `r` with its feet at `y` ends up instead, or null if it is fine where it is. */
  shove(x: number, y: number, z: number, r: number): [number, number] | null {
    if (Math.hypot(x, z) > this.reach + r) return null;
    let moved = false;
    for (let turn = 0; turn < 3; turn++) {
      let any = false;
      for (const b of this.boxes) {
        if (y > b.y1 - (b.top ? STEP : 0.12) || y + TALL < b.y0 || far(b, x, z, r)) continue;
        const [u, v] = inTo(b, x, z), du = Math.abs(u) - b.hx, dv = Math.abs(v) - b.hz;
        if (du >= r || dv >= r) continue;
        let nu = u, nv = v;
        if (du > 0 && dv > 0) { const d = Math.hypot(du, dv); if (d >= r) continue; nu += Math.sign(u) * du * (r / d - 1); nv += Math.sign(v) * dv * (r / d - 1); }
        else if (du > dv) nu = Math.sign(u || 1) * (b.hx + r + 1e-3); else nv = Math.sign(v || 1) * (b.hz + r + 1e-3);
        [x, z] = outOf(b, nu, nv);
        any = moved = true;
      }
      if (!any) break;
    }
    return moved ? [x, z] : null;
  }
  /** A board counts as a hand thick: whoever asks does it in strides of a foot, and an eye would be through it. */
  inside(x: number, y: number, z: number): boolean {
    if (Math.hypot(x, z) > this.reach) return false;
    for (const b of this.boxes) if (y > b.y0 && y < b.y1 && !far(b, x, z, 0.16)) { const [u, v] = inTo(b, x, z); if (Math.abs(u) < Math.max(b.hx, 0.16) && Math.abs(v) < Math.max(b.hz, 0.16)) return true; }
    for (const s of this.slabs) { const h = over(s, x, z); if (h !== null && y < h && y > h - 0.3) return true; }
    for (const s of this.lids) { const h = over(s, x, z); if (h !== null && y > h && y < h + 0.3) return true; }
    return false;
  }
  /** Whether a straight walk from one spot to another is free, give or take `r`. */
  clear(x0: number, z0: number, x1: number, z1: number, r: number, ground: (x: number, z: number) => number): boolean {
    for (const b of this.boxes) {
      const y = ground(b.x, b.z) + 0.3;
      if (y > b.y1 || y + TALL < b.y0) continue;
      const [a, c] = inTo(b, x0, z0), [d, e] = inTo(b, x1, z1);
      let t0 = 0, t1 = 1;
      for (const [p, q, h] of [[a, d, b.hx + r], [c, e, b.hz + r]] as const) {
        const k = q - p;
        if (Math.abs(k) < 1e-6) { if (Math.abs(p) > h) t1 = -1; continue; }
        const m = (-h - p) / k, n = (h - p) / k;
        t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n));
      }
      if (t0 < t1) return false;
    }
    return true;
  }
}
/** Nowhere near it, whichever way it is turned: cheaper to ask than a sine. */
const far = (b: Post & { hx: number; hz: number }, x: number, z: number, r: number) => { const e = b.hx + b.hz + r; return Math.abs(b.x - x) > e || Math.abs(b.z - z) > e; };
const over = (s: Slab, x: number, z: number): number | null => { if (far(s, x, z, 0)) return null; const [u, v] = inTo(s, x, z); return (s.round ? (u / s.hx) ** 2 + (v / s.hz) ** 2 <= 1 : Math.abs(u) <= s.hx && Math.abs(v) <= s.hz) ? s.y + (s.sx ?? 0) * u + (s.sz ?? 0) * v : null; };

export interface Hide { x: number; z: number; /** Towards what shields it. */ ax: number; az: number; low: boolean }
/** Places to get behind: along the long sides of anything about the right size. */
export function hides(S: Solids, R: number, ground: (x: number, z: number) => number): Hide[] {
  const out: Hide[] = [];
  for (const b of S.boxes) {
    const g = ground(b.x, b.z), tall = b.y1 - g;
    if (tall < 0.75 || b.y0 - g > 0.4 || Math.max(b.hx, b.hz) < 0.45) continue;
    const sides: [number, number, number][] = [[0, 1, b.hx], [0, -1, b.hx], [1, 0, b.hz], [-1, 0, b.hz]];
    for (const [u, v, long] of sides) {
      if (long < 0.45) continue;
      // Behind a tall thing one stands at the corner, to look round it. Behind a low one, in the middle.
      const low = tall < 1.45;
      for (const k of low ? (long > 1.6 ? [-0.5, 0.5] : [0]) : [-1, 1]) {
        const along = low ? k * long : k * (long - 0.25), [x, z] = outOf(b, u * (b.hx + 0.62) + v * along, v * (b.hz + 0.62) + u * along), [ax, az] = outOf({ x: 0, z: 0, r: b.r }, -u, -v);
        const y = ground(x, z);
        if (Math.hypot(x, z) > R || S.shove(x, y, z, 0.36) || S.inside(x, y + 0.8, z) || S.floor(x, y + 0.6, z) > y + 0.35) continue;
        out.push({ x, z, ax, az, low });
      }
    }
  }
  return out;
}
/** Spots to walk between, and which can be walked between directly. Of several lots that cannot reach one another, the biggest. */
export function paths(S: Solids, spots: readonly (readonly [number, number])[], ground: (x: number, z: number) => number, reach = 16): { x: number; z: number; to: number[] }[] {
  const free = spots.filter(([x, z]) => !S.shove(x, ground(x, z), z, 0.5)), to = free.map(([x, z], i) => free.flatMap(([a, b], j) => (i !== j && Math.hypot(a - x, b - z) < reach && S.clear(x, z, a, b, 0.42, ground) ? [j] : [])));
  let seen = new Set<number>();
  for (let k = 0; k < free.length; k++) { if (seen.has(k)) continue; const all = new Set([k]); for (const i of all) for (const j of to[i]!) all.add(j); if (all.size > seen.size) seen = all; }
  const keep = [...seen].sort((a, b) => a - b), at = new Map(keep.map((k, i) => [k, i]));
  return keep.map((k) => ({ x: free[k]![0], z: free[k]![1], to: to[k]!.map((j) => at.get(j)!) }));
}
