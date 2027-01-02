import { clamp } from '../../../core/math';
import { Rng } from '../../../core/rng';

/**
 * Old Crook Street as it lies: lanes that bend, a canal, courts, and the houses that grew along them, in the patch metres of each of its five
 * blocks (+Z is south). Worked out once from the lines drawn in plots.ts, so that the city that draws the houses, the feet that walk between
 * them and the lanterns that hang on them all go by the same ones. Nothing here stands square to anything.
 */
export type P2 = readonly [number, number];
export interface Lane { pts: readonly P2[]; half: number; /** What it is underfoot, if not cobbles. */ water?: boolean; /** Only a gap between walls: no fronts on it. */ snicket?: boolean; /** Not a lane of ours but the road outside: only what looks on it. */ road?: boolean; /** Fronts on one side only: -1 left of the way it runs, 1 right. */ side?: -1 | 1 }
export interface Court { x: number; z: number; r: number; /** Not paved by us. */ bare?: boolean }
/** Somebody's house, known by name: where along which lane, and how big. Its front looks on the lane. `h` to the eaves. */
export interface Known { id: string; lane: number; at: number; side: -1 | 1; w: number; d: number; h: number; tone?: number; roof?: Roof; /** Or exactly here. */ x?: number; z?: number; r?: number }
export type Roof = 'gable' | 'cross' | 'flat' | 'hip' | 'cone';
/** `r` turns it as Kit.at does: its front looks along (sin r, cos r). `f` floors over the shop, each a little further out than the last and not quite over it. */
export interface House { id: string; x: number; z: number; r: number; hx: number; hz: number; h: number; lean: P2; tone: number; tile: number; roof: Roof; shop: boolean; seed: number; /** On a lane, with a front one can see. */ front: boolean }
export interface Draft { lanes: readonly Lane[]; courts: readonly Court[]; known: readonly Known[]; /** Ground nobody may build on: x0, x1, z0, z1. */ keep?: readonly (readonly [number, number, number, number])[]; seed: number; /** How high they go, and how many back houses there are room for. */ lo: number; hi: number; fill: number }
export interface Town { lanes: readonly Lane[]; courts: readonly Court[]; houses: readonly House[]; known: Record<string, House>; /** Where nobody has built: a pear tree, a bean row, somebody's chair. */ gardens: readonly Court[] }

/** A line drawn by hand through a few points, every metre and a half of it. */
export function wind(p: readonly P2[], step = 1.5): P2[] {
  const out: P2[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!, n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let j = 0; j < n; j++) { const t = j / n, q = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); out.push([q(0), q(1)]); } } out.push([...p[p.length - 1]!]); return out;
}
/** Where one is `at` of the way along (0 to 1), and which way it runs there. */
export function along(l: Lane, at: number): { x: number; z: number; dx: number; dz: number } { const n = l.pts.length - 1, f = clamp(at, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, a = l.pts[i]!, b = l.pts[i + 1]!, p = l.pts[Math.max(0, i - 1)]!, q = l.pts[Math.min(n, i + 2)]!, dx = q[0] - p[0], dz = q[1] - p[1], d = Math.hypot(dx, dz) || 1; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: dx / d, dz: dz / d }; }
export const longOf = (l: Lane) => { let s = 0; for (let i = 1; i < l.pts.length; i++) s += Math.hypot(l.pts[i]![0] - l.pts[i - 1]![0], l.pts[i]![1] - l.pts[i - 1]![1]); return s; };
export const nearest = (l: Lane, x: number, z: number) => { let best = 0, d = 1e9; l.pts.forEach((p, i) => { const e = Math.hypot(p[0] - x, p[1] - z); if (e < d) { d = e; best = i; } }); return { at: best / (l.pts.length - 1), d }; };

/** From a house's own axes to the patch's. */
export const out = (h: { x: number; z: number; r: number }, u: number, v: number): [number, number] => { const c = Math.cos(h.r), s = Math.sin(h.r); return [h.x + c * u + s * v, h.z - s * u + c * v]; };
type Box = Pick<House, 'x' | 'z' | 'r' | 'hx' | 'hz'>;
/** How far two turned boxes are into one another: less than nothing if they are apart. */
export function into(a: Box, b: Box): number {
  const dx = b.x - a.x, dz = b.z - a.z; if (Math.hypot(dx, dz) > a.hx + a.hz + b.hx + b.hz) return -1; let best = 1e9;
  for (const q of [a, b]) for (const k of [0, 1]) { const t = q.r + k * Math.PI / 2, nx = Math.cos(t), nz = -Math.sin(t), ext = (o: Box) => o.hx * Math.abs(Math.cos(o.r) * nx - Math.sin(o.r) * nz) + o.hz * Math.abs(Math.sin(o.r) * nx + Math.cos(o.r) * nz), e = ext(a) + ext(b) - Math.abs(dx * nx + dz * nz); if (e < best) best = e; if (best < 0) return best; }
  return best;
}

/** Half the side of a block's lot. */
export const LOT = 83.6;
const N = 168, OFF = 84;
/** Metres of room there are at every spot before one is in a lane or a court. */
class Room {
  private f = new Float32Array(N * N).fill(14);
  private stamp(x: number, z: number, r: number) { const R = r + 14, i0 = Math.max(0, Math.floor(x + OFF - R)), i1 = Math.min(N - 1, Math.ceil(x + OFF + R)), j0 = Math.max(0, Math.floor(z + OFF - R)), j1 = Math.min(N - 1, Math.ceil(z + OFF + R)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i + 0.5 - OFF - x, j + 0.5 - OFF - z) - r, k = j * N + i; if (d < this.f[k]!) this.f[k] = d; } }
  constructor(d: Draft) { for (const l of d.lanes) for (const [x, z] of l.pts) this.stamp(x, z, l.half); for (const c of d.courts) this.stamp(c.x, c.z, c.r); for (const [a, b, c, e] of d.keep ?? []) for (let x = a; x <= b; x += 2) for (let z = c; z <= e; z += 2) this.stamp(x, z, 1); }
  at(x: number, z: number) { const i = Math.floor(x + OFF), j = Math.floor(z + OFF); return i < 0 || j < 0 || i >= N || j >= N ? 14 : this.f[j * N + i]!; }
  /** Whether a box is clear of every lane by `gap`, and within the block. */
  fits(b: Box, gap: number): boolean {
    const c = Math.cos(b.r), s = Math.sin(b.r), ex = Math.abs(c) * b.hx + Math.abs(s) * b.hz, ez = Math.abs(s) * b.hx + Math.abs(c) * b.hz; if (Math.abs(b.x) + ex > LOT || Math.abs(b.z) + ez > LOT || this.at(b.x, b.z) < Math.min(b.hx, b.hz) * 0.9) return false;
    const nu = Math.ceil(b.hx * 1.7), nv = Math.ceil(b.hz * 1.7); for (let j = 0; j <= nv; j++) { const v = ((j / nv) * 2 - 1) * b.hz, edge = j === 0 || j === nv; for (let i = 0; i <= nu; i += edge ? 1 : nu) { const u = ((i / nu) * 2 - 1) * b.hx; if (this.at(b.x + c * u + s * v, b.z - s * u + c * v) < gap) return false; } } return true;
  }
}
const ROOFS: readonly (readonly [Roof, number])[] = [['gable', 6], ['cross', 2.2], ['hip', 1.6], ['flat', 0.8], ['cone', 0.5]];
/** Everything that stands along the lanes, in the order people came: those known by name, then whoever found a gap, then the backs. */
export function settle(d: Draft): Town {
  const r = new Rng(d.seed), room = new Room(d), houses: House[] = [], known: Record<string, House> = {}, free = (b: Box, slack: number) => houses.every((h) => into(h, b) < slack);
  const put = (b: Box, h: number, o: Partial<House>): House => { const q: House = { id: '', ...b, h, lean: [r.range(-0.045, 0.045), r.range(-0.045, 0.045)], tone: r.int(0, 99), tile: r.int(0, 99), roof: r.weighted(ROOFS), shop: false, seed: r.seed(), front: true, ...o }; houses.push(q); return q; };
  for (const k of d.known) {
    let b: Box; if (k.x !== undefined) b = { x: k.x, z: k.z!, r: k.r ?? 0, hx: k.w / 2, hz: k.d / 2 }; else { const l = d.lanes[k.lane]!, p = along(l, k.at), nx = -p.dz * k.side, nz = p.dx * k.side; b = { x: p.x + nx * (l.half + 0.25 + k.d / 2), z: p.z + nz * (l.half + 0.25 + k.d / 2), r: Math.atan2(-nx, -nz), hx: k.w / 2, hz: k.d / 2 }; for (let i = 0; i < 14 && !room.fits(b, 0.05); i++) { b.x += nx * 0.3; b.z += nz * 0.3; } }
    known[k.id] = put(b, k.h, { id: k.id, lean: [r.range(-0.025, 0.025), r.range(-0.025, 0.025)], ...(k.tone !== undefined ? { tone: k.tone } : {}), roof: k.roof ?? 'gable', shop: false });
  }
  for (const l of d.lanes) { if (l.water || l.snicket) continue; const long = longOf(l); for (const s of [-1, 1] as const) { if (l.side && l.side !== s) continue; for (let t = r.range(1, 3); t < long - 2;) {
    const want = r.range(6.2, 10.6), p = along(l, t / long); let done = 0;
    for (const [w, e] of [[want, r.range(9, 13)], [want * 0.8, 8], [5, 6.4], [4.2, 4.6]] as const) {
      const nx = -p.dz * s, nz = p.dx * s, b: Box = { x: p.x + nx * (l.half + 0.2 + e / 2), z: p.z + nz * (l.half + 0.2 + e / 2), r: Math.atan2(-nx, -nz) + r.range(-0.07, 0.07), hx: w / 2, hz: e / 2 }; for (let i = 0; i < 5 && !room.fits(b, 0.02); i++) { b.x += nx * 0.35; b.z += nz * 0.35; }
      if (!room.fits(b, 0.02) || !free(b, 1.1)) continue; put(b, r.range(d.lo, d.hi) * (w < 5.5 ? 0.85 : 1), { shop: r.chance(0.55) }); done = w; break;
    }
    t += done ? done * 0.93 : 1.3;
  } } }
  const most = houses.length + d.fill * 0.9; for (let i = 0; i < d.fill * 9 && houses.length < most; i++) { const big = i < d.fill * 5, b: Box = { x: r.range(-78, 78), z: r.range(-78, 78), r: r.range(0, 6.28), hx: big ? r.range(4.6, 7.6) : r.range(2.4, 4), hz: big ? r.range(4, 6) : r.range(2.4, 3.6) }; if (room.at(b.x, b.z) < 3 || !room.fits(b, 0.9) || !free(b, 0.7)) continue; put(b, r.range(d.lo + 2, d.hi + 4), { front: false }); }
  const gardens: Court[] = []; for (let i = 0; i < 700 && gardens.length < 34; i++) { const x = r.range(-80, 80), z = r.range(-80, 80), e = Math.min(6.5, room.at(x, z) - 0.6, 82 - Math.max(Math.abs(x), Math.abs(z)), ...houses.map((h) => Math.hypot(Math.max(0, Math.abs(Math.cos(h.r) * (x - h.x) - Math.sin(h.r) * (z - h.z)) - h.hx), Math.max(0, Math.abs(Math.sin(h.r) * (x - h.x) + Math.cos(h.r) * (z - h.z)) - h.hz)) - 0.2)); if (e > 1.7 && gardens.every((g) => Math.hypot(g.x - x, g.z - z) > (g.r + e) * 0.86)) gardens.push({ x, z, r: e }); }
  return { lanes: d.lanes, courts: d.courts, houses, known, gardens };
}
