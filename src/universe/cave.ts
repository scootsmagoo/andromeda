import { TAU, lerp, saturate, smoothstep } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { Hollow, finish, type Shape } from './hollow';
import type { PlanetType } from './types';

/**
 * Where a cave goes: halls strung along a way down, with pockets off to the side, all from one seed. Its own metres, +Y up,
 * the way in at the origin and everything else further along -Z, more or less. No drawing in here.
 */

export type Theme = 'crystal' | 'ice' | 'lava' | 'fungal' | 'flooded' | 'bone';
export type P3 = [number, number, number];
export type HallKind = 'entry' | 'hall' | 'pocket' | 'end';
export interface Hall {
  id: number; kind: HallKind;
  /** Middle of its floor. */ x: number; y: number; z: number;
  rx: number; rz: number; yaw: number; high: number;
  /** Water, or something worse: middle, half width, metres deep. */
  pool: { x: number; z: number; r: number; deep: number; level: number } | null;
}
export interface Way { a: number; b: number; /** Along its floor, about two metres apart. */ pts: P3[]; r: number[]; main: boolean; /** Metres down at the far end, where there is no more floor. */ drop: number }
export interface Post { x: number; z: number; y0: number; y1: number; r: number; kind: 'column' | 'mite' | 'boulder' }
export interface Node { pos: P3; to: number[]; hall: number; /** Metres on foot from the way in. */ door: number; /** Reached by a drop on this side: going back up takes a jetpack or eight legs. */ hop?: number[] }
export interface CavePlan { seed: number; tier: 1 | 2 | 3; theme: Theme; halls: Hall[]; ways: Way[]; posts: Post[]; min: P3; max: P3; mouth: number }

const WORLDS: Record<PlanetType, readonly (readonly [Theme, number])[]> = {
  terran: [['fungal', 3], ['flooded', 3], ['bone', 1.5], ['crystal', 1.5]], ocean: [['flooded', 5], ['fungal', 2], ['crystal', 1]], desert: [['bone', 4], ['crystal', 2], ['lava', 0.7], ['flooded', 0.7]],
  ice: [['ice', 6], ['crystal', 1], ['flooded', 0.6]], barren: [['crystal', 3], ['bone', 2.5], ['ice', 1.2], ['lava', 1.2]], molten: [['lava', 6], ['crystal', 1]],
  toxic: [['fungal', 4], ['bone', 1.5], ['lava', 1], ['flooded', 1.5]], exotic: [['crystal', 4], ['fungal', 3], ['ice', 1]], gas: [['crystal', 1]], icegiant: [['ice', 1]], city: [['bone', 1]],
};
export const themeOf = (type: PlanetType, seed: number): Theme => new Rng(hash32(seed, 0xca7e)).weighted(WORLDS[type]);
/** Feet need this much over them. */
export const ROOMY = 2.35;

const flat = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
function toSeg(x: number, z: number, a: P3, b: P3) { const ux = b[0] - a[0], uz = b[2] - a[2], t = saturate(((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz || 1)); return flat(x, z, a[0] + ux * t, a[2] + uz * t); }

export function planCave(seed: number, tier: 1 | 2 | 3, theme: Theme): CavePlan {
  for (let go = 0; ; go++) { const p = attempt(hash32(seed, go), tier, theme, go > 40); if (p) return { ...p, seed }; }
}

function attempt(seed: number, tier: 1 | 2 | 3, theme: Theme, easy: boolean): CavePlan | null {
  const rng = new Rng(seed), halls: Hall[] = [], ways: Way[] = [], posts: Post[] = [];
  const grand = theme === 'ice' || theme === 'flooded' ? 1.12 : theme === 'lava' ? 0.95 : 1;
  const hall = (kind: HallKind, x: number, y: number, z: number, r: number, high: number): Hall => { const h: Hall = { id: halls.length, kind, x, y, z, rx: r * rng.range(0.92, 1.12), rz: r * rng.range(0.85, 1.05), yaw: rng.range(0, TAU), high, pool: null }; halls.push(h); return h; };
  const wide = (h: Hall) => Math.max(h.rx, h.rz);
  /** Nothing else within reach on the map: nothing ever passes over anything, which also keeps the display honest. */
  const clear = (x: number, z: number, r: number, but: readonly number[] = []) => halls.every((h) => but.includes(h.id) || flat(x, z, h.x, h.z) > r + wide(h) + 4) && ways.every((w) => (but.includes(w.a) || but.includes(w.b)) || w.pts.every((p, i) => i === 0 || toSeg(x, z, w.pts[i - 1]!, p) > r + 6));
  /** A tunnel from the edge of one hall to the edge of the next. */
  const dig = (A: Hall, B: Hall, r0: number, drop: number, main: boolean): boolean => {
    const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, s = wide(A) * 0.5, e = l - wide(B) * (drop ? 0.78 : 0.5), n = Math.max(3, Math.round((e - s) / 2.1)), bend = rng.range(-1, 1) * Math.min(5, (e - s) * 0.17), two = rng.chance(0.5) ? 1 : 2, ph = rng.range(0, 1), y1 = B.y + drop;
    const pts: P3[] = [], r: number[] = [], squeeze = rng.range(0.3, 0.7);
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = s + (e - s) * t, k = Math.sin(t * Math.PI * two) * bend + Math.sin(t * Math.PI) * Math.sin((t * 3 + ph) * TAU) * 0.5;
      pts.push([A.x + ux * q - uz * k, lerp(A.y, y1, smoothstep(0.12, 0.88, t)), A.z + uz * q + ux * k]);
      r.push(r0 * (1 + 0.22 * Math.sin((t * 1.7 + ph) * TAU)) * (1 - 0.14 * Math.exp(-(((t - squeeze) / 0.09) ** 2))));
    }
    for (let i = 2; i < n - 1; i++) if (!clear(pts[i]![0], pts[i]![2], r0, [A.id, B.id])) return false;
    ways.push({ a: A.id, b: B.id, pts, r, main, drop });
    return true;
  };

  // The way down.
  const count = (tier === 1 ? 4 : tier === 2 ? 5 : 6) + (rng.chance(0.4) ? 1 : 0);
  let at = hall('entry', 0, 0, -9, 4.6, 5.2), dir = -Math.PI / 2 + rng.range(-0.3, 0.3), fell = false;
  ways.push({ a: 0, b: 0, pts: [[0, 0, 1.2], [0, 0, -1], [0.1, 0, -3.2], [0, 0, -5.5], [0, 0, -7.5]], r: [1.95, 1.95, 2.05, 2.2, 2.3], main: true, drop: 0 });
  for (let i = 1; i < count; i++) {
    const last = i === count - 1, r = (last ? rng.range(12, 14) + tier * 0.9 : rng.range(6.6, 10.6)) * grand, long = rng.range(8, last ? 13 : 17), wantDrop: boolean = !fell && !easy && i > 1 && rng.chance(tier === 1 ? 0.3 : 0.6), drop: number = wantDrop ? rng.range(4.2, 6) : 0;
    let made = false;
    for (let go = 0; go < 14 && !made; go++) {
      const a = dir + rng.range(-1, 1) * (0.5 + go * 0.09), l = wide(at) + long + r, x = at.x + Math.cos(a) * l, z = at.z + Math.sin(a) * l, y = at.y - drop - rng.range(0.3, Math.min(4.8, long * 0.3));
      if (z > -r - 6 || !clear(x, z, r)) continue;
      const h = hall(last ? 'end' : 'hall', x, y, z, r, last ? rng.range(10.5, 13.5) : Math.max(drop ? drop + 5.6 : 0, rng.range(5.4, 9)));
      if (!dig(at, h, rng.range(1.85, 2.6), drop, true)) { halls.pop(); continue; }
      at = h; dir = lerp(a, -Math.PI / 2, 0.25); made = true; fell ||= !!drop;
    }
    if (!made) return null;
  }
  // Pockets: somewhere to have put something.
  const main = halls.length, want = 1 + tier + (rng.chance(0.5) ? 1 : 0);
  for (let i = 0, got = 0; i < 26 && got < want; i++) {
    const h = halls[rng.int(1, main - 1)]!, a = rng.range(0, TAU), r = rng.range(3.6, 5.4), l = wide(h) + rng.range(5.5, 10) + r, x = h.x + Math.cos(a) * l, z = h.z + Math.sin(a) * l, loft = h.high > 8.4 && rng.chance(0.45);
    if (z > -r - 5 || !clear(x, z, r)) continue;
    // One way leads along the floor. The other is a hole halfway up the wall.
    const p = hall('pocket', x, h.y + (loft ? rng.range(3.6, 4.6) : rng.range(-1.6, 1.2)), z, r, rng.range(3.6, 5));
    const ok = loft ? dig(p, h, rng.range(1.6, 1.9), p.y - h.y, false) : dig(h, p, rng.range(1.55, 1.95), 0, false);
    if (!ok) { halls.pop(); continue; }
    got++;
  }
  if (halls.length === main && !easy) return null;

  // Water lies where nobody has to go through it, and lava certainly does.
  const wet = theme === 'flooded' ? 1 : theme === 'lava' ? 0.85 : theme === 'ice' || theme === 'fungal' ? 0.6 : theme === 'crystal' ? 0.35 : 0;
  /** How far a spot is from anywhere people walk. */
  const off = (x: number, z: number, h: Hall) => { let d = 1e9; for (const w of ways) if (w.a === h.id || w.b === h.id) { const c: P3 = [h.x, h.y, h.z]; const e = w.a === h.id ? w.pts[0]! : w.pts[w.pts.length - 1]!; d = Math.min(d, toSeg(x, z, c, e)); for (let i = 1; i < w.pts.length; i++) d = Math.min(d, toSeg(x, z, w.pts[i - 1]!, w.pts[i]!)); if (w.drop && w.b === h.id) { const [p, q] = [w.pts[w.pts.length - 2]!, w.pts[w.pts.length - 1]!]; d = Math.min(d, toSeg(x, z, q, [q[0] + (q[0] - p[0]) * 3, 0, q[2] + (q[2] - p[2]) * 3])); } } return d; };
  for (const h of halls) {
    if (h.kind === 'entry' || h.kind === 'pocket' || !rng.chance(wet)) continue;
    let best = 0, p: Hall['pool'] = null;
    for (let i = 0; i < 24; i++) {
      const a = rng.range(0, TAU), q = rng.range(0.3, 0.72) * Math.min(h.rx, h.rz), x = h.x + Math.cos(a) * q, z = h.z + Math.sin(a) * q, r = Math.min(off(x, z, h) - 1.5, theme === 'flooded' ? 8 : 5.4);
      if (r > best) { best = r; p = { x, z, r, deep: theme === 'lava' ? 0.7 : theme === 'flooded' ? 1.25 : 0.95, level: h.y - 0.2 }; }
    }
    if (best > 1.8) h.pool = p;
  }
  // What holds the roof up, and what has dripped off it.
  for (const h of halls) {
    if (h.kind === 'entry') continue;
    const area = h.rx * h.rz, n = Math.round(area * (theme === 'lava' ? 0.02 : theme === 'bone' ? 0.045 : 0.055) * rng.range(0.6, 1.3));
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * 0.86, x = h.x + Math.cos(a) * q * h.rx, z = h.z + Math.sin(a) * q * h.rz, k = rng.next(), kind = k < 0.24 && h.high > 5 ? 'column' : k < 0.68 && theme !== 'lava' ? 'mite' : 'boulder';
      const r = kind === 'column' ? rng.range(0.5, 1.15) : kind === 'mite' ? rng.range(0.45, 0.95) : rng.range(0.6, 1.7);
      if (off(x, z, h) < r + 1.7 || posts.some((p) => flat(p.x, p.z, x, z) < p.r + r + 1.5) || (h.pool && kind === 'boulder' && flat(x, z, h.pool.x, h.pool.z) < h.pool.r)) continue;
      posts.push({ x, z, y0: h.y, y1: kind === 'column' ? h.y + h.high * 1.1 : h.y + (kind === 'mite' ? r * rng.range(1.6, 3.6) : r * 0.7), r, kind });
    }
  }
  const min: P3 = [1e9, 1e9, 1e9], max: P3 = [-1e9, -1e9, -1e9];
  const grow = (x: number, y0: number, y1: number, z: number, r: number) => { min[0] = Math.min(min[0], x - r); min[2] = Math.min(min[2], z - r); max[0] = Math.max(max[0], x + r); max[2] = Math.max(max[2], z + r); min[1] = Math.min(min[1], y0); max[1] = Math.max(max[1], y1); };
  for (const h of halls) grow(h.x, h.y - 3.2, h.y + h.high + 2.6, h.z, wide(h) + 3);
  for (const w of ways) w.pts.forEach((p, i) => grow(p[0], p[1] - 3, p[1] + w.r[i]! * 1.7 + 2.5, p[2], w.r[i]! + 3));
  return { seed, tier, theme, halls, ways, posts, min, max, mouth: 0 };
}

// ---------------------------------------------------------------------------------------------
// How far it is to the rock.

/** Of two, the larger, with the corner between them filled in. */
const smax = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const smin = (a: number, b: number, k: number) => -smax(-a, -b, k);
interface Prim { x: number; y: number; z: number; R: number; /** Metres of open space at a point, and the floor there. */ open(x: number, y: number, z: number): number; low: number }

/** What the walls are like. `wide`: metres of wander, and over how far; `rough`: the same again, smaller; `flute`: grooves along. */
const WALL: Record<Theme, { wide: number; over: number; rough: number; fine: number; flute: number; floor: number }> = {
  crystal: { wide: 0.95, over: 5.5, rough: 0.42, fine: 1.7, flute: 0, floor: 0.2 }, ice: { wide: 1.1, over: 7.5, rough: 0.14, fine: 2.4, flute: 0.16, floor: 0.14 }, lava: { wide: 0.6, over: 8, rough: 0.2, fine: 2, flute: 0.3, floor: 0.16 },
  fungal: { wide: 1.1, over: 5, rough: 0.34, fine: 1.9, flute: 0, floor: 0.26 }, flooded: { wide: 1.05, over: 6, rough: 0.3, fine: 1.8, flute: 0.12, floor: 0.17 }, bone: { wide: 1, over: 6, rough: 0.4, fine: 2.1, flute: 0.24, floor: 0.2 },
};

export class CaveShape implements Shape {
  private prims: Prim[] = [];
  private live: Prim[];
  private near: Post[];
  private noise: Noise;
  private pools: NonNullable<Hall['pool']>[];
  private core: { a: P3; b: P3 }[] = [];
  private cores: { a: P3; b: P3 }[];
  constructor(readonly plan: CavePlan) {
    this.noise = new Noise(hash32(plan.seed, 0xf1e1d));
    for (const h of plan.halls) {
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), up = h.high * 0.74, cy = h.y + h.high * 0.26;
      this.prims.push({ x: h.x, y: cy, z: h.z, R: Math.max(h.rx, h.rz, up), low: h.y, open: (x, y, z) => { x -= h.x; y -= cy; z -= h.z; const u = (x * c + z * s) / h.rx, w = (z * c - x * s) / h.rz, v = y / up, k = Math.hypot(u, v, w); if (k < 0.05) return Math.min(h.rx, h.rz, up); return (k * (1 - k)) / Math.hypot(u / h.rx, v / up, w / h.rz); } });
      if (h.kind !== 'pocket') this.core.push(...plan.ways.filter((w) => w.a === h.id || w.b === h.id).map((w) => ({ a: [h.x, h.y, h.z] as P3, b: [w.a === h.id ? w.pts[0]! : w.pts[w.pts.length - 1]!][0]! })).map(({ a, b }) => ({ a, b: [b[0], a[1], b[2]] as P3 })));
    }
    for (const w of plan.ways) for (let i = 1; i < w.pts.length; i++) {
      const a = w.pts[i - 1]!, b = w.pts[i]!, ra = w.r[i - 1]!, rb = w.r[i]!, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], l2 = ux * ux + uy * uy + uz * uz, low = (a[1] + b[1]) / 2;
      const P: Prim = { x: (a[0] + b[0]) / 2, y: low + 1.4, z: (a[2] + b[2]) / 2, R: Math.sqrt(l2) / 2 + Math.max(ra, rb) + 0.4, low, open: (x, y, z) => {
        const px = x - a[0], pz = z - a[2], t = saturate((px * ux + (y - a[1]) * uy * 0.3 + pz * uz) / l2), r = lerp(ra, rb, t); P.low = a[1] + uy * t;
        return r - Math.hypot(px - ux * t, (y - P.low - r * 0.66) * 0.95, pz - uz * t);
      } };
      this.prims.push(P); this.core.push({ a, b });
    }
    // Out over the edge, so that the lip is a doorway and not a slot.
    for (const w of plan.ways) if (w.drop) { const [a, b] = [w.pts[w.pts.length - 2]!, w.pts[w.pts.length - 1]!], l = flat(a[0], a[2], b[0], b[2]) || 1; this.core.push({ a: b, b: [b[0] + ((b[0] - a[0]) / l) * 3.4, b[1], b[2] + ((b[2] - a[2]) / l) * 3.4] }); }
    this.live = this.prims; this.near = plan.posts; this.cores = this.core;
    this.pools = plan.halls.flatMap((h) => (h.pool ? [h.pool] : []));
  }
  focus(x: number, y: number, z: number, r: number): boolean {
    this.live = this.prims.filter((p) => Math.hypot(x - p.x, y - p.y, z - p.z) < p.R + r + 3);
    if (!this.live.length) return false;
    this.near = this.plan.posts.filter((p) => flat(x, z, p.x, p.z) < p.r * 2.2 + r + 2 && y > p.y0 - r - 4 && y < p.y1 + r + 4);
    this.cores = this.core.filter((c) => Math.hypot(x - (c.a[0] + c.b[0]) / 2, z - (c.a[2] + c.b[2]) / 2) < flat(c.a[0], c.a[2], c.b[0], c.b[2]) / 2 + r + 3);
    return true;
  }
  at(x: number, y: number, z: number): number {
    const W = WALL[this.plan.theme], N = this.noise;
    let open = -9, sum = 0, low = 0;
    for (const p of this.live) { const d = p.open(x, y, z); open = smax(open, d, 1.3); const w = Math.exp(Math.min(8, d * 2.6)); sum += w; low += w * p.low; }
    if (open < -5) return open;
    low = sum > 0 ? low / sum : y;
    // The floor: nearly level, with a dip here and there.
    const f0 = N.get(x * 0.21, 7.3, z * 0.21) * W.floor + N.get(x * 0.62, 3.1, z * 0.62) * 0.07;
    let floor = low + f0;
    for (const p of this.pools) { const q = flat(x, z, p.x, p.z) / p.r; if (q < 1.6 && Math.abs(low - p.level) < 2.5) floor -= p.deep * smoothstep(1.25, 0.45, q + N.get(x * 0.5, 1, z * 0.5) * 0.14); }
    const up = y - floor, free = smoothstep(0.2, 2.4, up);
    // Walls wander; the ground under your feet does so less.
    let rough = N.get(x / W.over, y / (W.over * 0.8), z / W.over) * W.wide * (0.3 + 0.7 * free) + N.get(x / W.fine, y / W.fine + 9, z / W.fine) * W.rough * (0.25 + 0.75 * free);
    if (W.flute) rough += Math.sin(y * (this.plan.theme === 'lava' ? 3.6 : 2.3) + N.get(x * 0.12, 0, z * 0.12) * 5) * W.flute * 0.35 * free;
    if (this.plan.theme === 'crystal') rough -= Math.abs(N.get(x / 3.1 + 5, y / 3.1, z / 3.1)) * 0.5 * free;
    let a = smin(open + rough, up, 0.7);
    for (const p of this.near) {
      const d = flat(x, z, p.x + N.get(y * 0.4, p.x, 0) * 0.35, p.z + N.get(y * 0.4, p.z, 4) * 0.35), h = p.y1 - p.y0;
      let s: number;
      if (p.kind === 'column') { const t = saturate((y - p.y0) / h); s = d - p.r * (0.72 + 1.5 * Math.pow(Math.abs(t * 2 - 1), 4)) + N.get(x * 1.1, y * 1.6, z * 1.1) * 0.16; }
      else if (p.kind === 'mite') { const t = (y - p.y0) / h; s = Math.max((d - p.r * Math.pow(saturate(1 - t), 0.62)) * 0.86, y - p.y1) + Math.sin(y * 7 + p.x * 9) * 0.04; }
      else s = (Math.hypot(d / p.r, (y - p.y0 - p.r * 0.12) / (p.r * 0.75)) - 1) * p.r * 0.72 + N.get(x * 0.9, y * 0.9, z * 0.9) * 0.28;
      a = smin(a, s, p.kind === 'boulder' ? 0.3 : 0.7);
    }
    // Whatever the rock would rather do, there is always room to walk through.
    if (up > -2 && up < 5) for (const c of this.cores) {
      const ux = c.b[0] - c.a[0], uz = c.b[2] - c.a[2], px = x - c.a[0], pz = z - c.a[2], t = saturate((px * ux + pz * uz) / (ux * ux + uz * uz || 1)), base = lerp(c.a[1], c.b[1], t) + f0, h = y - base;
      const d = 1.42 - Math.hypot(px - ux * t, Math.max(0, Math.abs(h - 1.32) - 0.2), pz - uz * t);
      if (d > -1) a = smax(a, smin(d, h, 0.4), 0.5);
    }
    return a;
  }
}

// ---------------------------------------------------------------------------------------------
// Dug, and ready to be walked in.

export interface Cave { plan: CavePlan; rock: Hollow; nodes: Node[]; door: { pos: P3; face: P3 }; /** Node numbers from the way in to the end. */ path: number[]; /** The middle node of each hall. */ hub: number[] }

/** Digs it. Slowly, if asked to: take a slice a frame. */
export function* digCave(plan: CavePlan, cell = 0.5): Generator<void, Cave> {
  const rock = new Hollow(plan.min, plan.max, cell);
  yield* rock.fill(new CaveShape(plan));
  yield;
  const nodes: Node[] = [], hub: number[] = [], onto = (x: number, y: number, z: number): P3 | null => { const f = rock.floor(x, y + 0.5, z, 8); return f === null ? null : [x, f, z]; };
  const node = (p: P3, hall: number) => nodes.push({ pos: p, to: [], hall, door: Infinity }) - 1, tie = (a: number, b: number, hop = false) => { if (a === b || nodes[a]!.to.includes(b)) return; const p = nodes[a]!.pos, q = nodes[b]!.pos, up = Math.abs(p[1] - q[1]); nodes[a]!.to.push(b); nodes[b]!.to.push(a); if (hop || up > 1.1 && up > 0.8 * flat(p[0], p[2], q[0], q[2])) { (nodes[a]!.hop ??= []).push(b); (nodes[b]!.hop ??= []).push(a); } };
  for (const h of plan.halls) hub.push(node(onto(h.x, h.y, h.z) ?? [h.x, h.y, h.z], h.id));
  const v = { x: 0, y: 0, z: 0 }, sees = (a: number, b: number) => { const p = nodes[a]!.pos, q = nodes[b]!.pos, d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1; v.x = (q[0] - p[0]) / d; v.y = (q[1] - p[1]) / d; v.z = (q[2] - p[2]) / d; for (let t = 0; t <= d; t += 0.4) if (rock.at(p[0] + v.x * t, p[1] + v.y * t + 1.15, p[2] + v.z * t) < 0.55 || rock.at(p[0] + v.x * t, p[1] + v.y * t + 1.9, p[2] + v.z * t) < 0.15) return false; return true; };
  for (const h of plan.halls) {
    const n = h.kind === 'entry' ? 0 : Math.max(5, Math.round(Math.max(h.rx, h.rz) * 0.9)), ring: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + h.yaw, p = onto(h.x + Math.cos(a) * h.rx * 0.62, h.y, h.z + Math.sin(a) * h.rz * 0.62);
      if (p && Math.abs(p[1] - h.y) < 0.8 && rock.at(p[0], p[1] + 1, p[2]) > 0.8 && rock.ceiling(...p) - p[1] > 2.6 && !plan.posts.some((q) => flat(q.x, q.z, p[0], p[2]) < q.r + 0.7)) ring.push(node(p, h.id));
    }
    for (const r of ring) if (sees(r, hub[h.id]!)) tie(r, hub[h.id]!);
    ring.forEach((r, i) => { const q = ring[(i + 1) % ring.length]!; if (q !== r && sees(r, q)) tie(r, q); });
  }
  for (const w of plan.ways) {
    let was = w.a === w.b ? -1 : hub[w.a]!;
    // Past the lip there is a point or two hanging over nothing.
    const real = w.pts.filter((p) => { const f = onto(...p); return !w.drop || (!!f && f[1] > p[1] - 0.7); });
    real.forEach((p, i) => { const q = onto(...p) ?? p, k = node(q, i < w.pts.length / 2 ? w.a : w.b); if (was >= 0) tie(was, k); was = k; });
    if (w.drop) {
      // Straight out from the lip and down.
      const [a, b] = [real[real.length - 2]!, real[real.length - 1]!], l = flat(a[0], a[2], b[0], b[2]) || 1, B = plan.halls[w.b]!;
      let foot: P3 | null = null;
      for (let s = 1.8; s < 8 && !foot; s += 0.4) { const q = onto(b[0] + ((b[0] - a[0]) / l) * s, B.y + 1, b[2] + ((b[2] - a[2]) / l) * s); if (q && q[1] < B.y + 0.7 && rock.at(q[0], q[1] + 1, q[2]) > 0.85 && rock.ceiling(...q) > b[1] + 2.3) foot = q; }
      const k = node(foot ?? [B.x, B.y, B.z], w.b); tie(was, k, true); tie(k, hub[w.b]!);
    } else tie(was, hub[w.b]!);
  }
  yield;
  // Out from the door.
  const first = nodes.findIndex((_, i) => i >= 0 && nodes[i]!.pos[2] > 0.5), start = first < 0 ? hub[0]! : first, open = new Set([start]);
  nodes[start]!.door = 0;
  while (open.size) {
    let k = -1; for (const i of open) if (k < 0 || nodes[i]!.door < nodes[k]!.door) k = i;
    open.delete(k);
    for (const j of nodes[k]!.to) { const p = nodes[k]!.pos, q = nodes[j]!.pos, d = nodes[k]!.door + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < nodes[j]!.door - 1e-6) { nodes[j]!.door = d; open.add(j); } }
  }
  for (const n of nodes) if (n.door === Infinity) n.to = [];
  const end = plan.halls.findIndex((h) => h.kind === 'end');
  return { plan, rock, nodes, hub, door: { pos: onto(0, 0, -0.6) ?? [0, 0, -0.6], face: [0, 0, -1] }, path: route(nodes, start, hub[end]!) };
}
/** Shortest way along the nodes, or nothing. */
export function route(nodes: readonly Node[], a: number, b: number, climbs = true): number[] {
  const from = new Map<number, number>(), cost = new Map([[a, 0]]), open = new Set([a]), B = nodes[b]?.pos;
  if (!B || a < 0) return [];
  while (open.size) {
    let k = -1, best = Infinity;
    for (const i of open) { const p = nodes[i]!.pos, c = cost.get(i)! + Math.hypot(p[0] - B[0], p[1] - B[1], p[2] - B[2]); if (c < best) { best = c; k = i; } }
    if (k === b) { const out = [b]; while (out[0] !== a) out.unshift(from.get(out[0]!)!); return out; }
    open.delete(k);
    for (const j of nodes[k]!.to) {
      const p = nodes[k]!.pos, q = nodes[j]!.pos;
      if (!climbs && nodes[k]!.hop?.includes(j) && q[1] > p[1] + 1) continue;
      const c = cost.get(k)! + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (c < (cost.get(j) ?? Infinity) - 1e-6) { cost.set(j, c); from.set(j, k); open.add(j); }
    }
  }
  return [];
}
export const cutCave = (seed: number, tier: 1 | 2 | 3, theme: Theme): Cave => finish(digCave(planCave(seed, tier, theme)));
