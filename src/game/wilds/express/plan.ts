import { TAU, clamp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';

/** Where the Night Express goes, and what it is made up of. Metres round the middle of its loop; no drawing in here. */

/** A place on the line: where, which way it goes, right and up. */
export interface Spot { px: number; py: number; pz: number; tx: number; ty: number; tz: number; rx: number; ry: number; rz: number; ux: number; uy: number; uz: number }
export const spot = (): Spot => ({ px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 });
export interface P3 { x: number; y: number; z: number }

// ------------------------------------------------------------ the train

/** Half the distance between the rails; half a carriage's width; its floor and the ridge of its roof over the rails. */
export const GAUGE = 15, HALF = 22, FLOOR = 14, ROOF = 66;
export type CarKind = 'engine' | 'tender' | 'diner' | 'sleeper' | 'dome' | 'garden' | 'mail' | 'van' | 'box' | 'hopper' | 'tank';
export interface Car { kind: CarKind; /** End to end. */ len: number; /** From the very front of the train to its middle. */ back: number; seed: number }
export const LONG: Record<CarKind, number> = { engine: 560, tender: 230, diner: 222, sleeper: 222, dome: 222, garden: 222, mail: 222, van: 222, box: 222, hopper: 222, tank: 222 };
/** Room between two of them: a ship can go through, if somebody means it to. */
export const GAP = 48;
const FREIGHT: readonly CarKind[] = ['box', 'hopper', 'tank', 'box', 'hopper', 'tank', 'hopper', 'box'];
const PEOPLE: readonly CarKind[] = ['mail', 'sleeper', 'sleeper', 'garden', 'diner', 'dome', 'sleeper', 'diner', 'sleeper', 'garden', 'dome', 'diner', 'sleeper', 'sleeper', 'diner', 'dome', 'garden', 'sleeper', 'diner', 'sleeper', 'mail', 'dome', 'sleeper', 'diner', 'garden', 'sleeper', 'diner', 'dome'];
export function consist(freight = true): Car[] {
  const out: Car[] = []; let z = 0; for (const [i, kind] of (['engine', 'tender', ...PEOPLE, 'van', ...(freight ? FREIGHT : [])] as CarKind[]).entries()) { const len = LONG[kind]; out.push({ kind, len, back: z + len / 2, seed: ((i * 0.618034) % 1) }); z += len + GAP; }
  return out;
}
export const TRAIN = consist(), VAN = TRAIN.findIndex((c) => c.kind === 'van');
/** From the front of the engine to the end of the last carriage, and of the last wagon while there are any. */
export const TAIL = TRAIN[VAN]!.back + LONG.van / 2, WHOLE = TRAIN[TRAIN.length - 1]!.back + LONG.box / 2;

/** Half the width, the bottom and the top of a carriage at z along it (the front of it is at -len/2). */
export function girth(kind: CarKind, z: number): [half: number, low: number, high: number] {
  if (kind === 'engine') return z < -262 ? [26, 2, 74] : z < 130 ? [38, 2, 92] : [33, 2, 104];
  if (kind === 'tender') return [30, 3, 72];
  if (kind === 'hopper') return [24, 6, 56]; if (kind === 'tank') return [22, 6, 58];
  return [24, 3, kind === 'dome' && Math.abs(z) < 72 ? 86 : ROOF + 2];
}
/** From a point in a carriage's own axes to the outside of it; less than nothing in it. */
export function carGap(kind: CarKind, len: number, x: number, y: number, z: number) {
  const [w, lo, hi] = girth(kind, z), dx = Math.abs(x) - w, dy = Math.abs(y - (lo + hi) / 2) - (hi - lo) / 2, dz = Math.abs(z) - len / 2;
  const ox = Math.max(dx, 0), oy = Math.max(dy, 0), oz = Math.max(dz, 0); return Math.hypot(ox, oy, oz) + Math.min(0, Math.max(dx, dy, dz));
}

// ------------------------------------------------------------ the line

const DS = 60, EACH = 16;
/** A piece of line that may be somewhere else: `k` of `x` metres to the right, from `s0` to `s1`, easing over `ease`. */
export interface Side { s0: number; s1: number; ease: number; x: number; k: number }
export interface Tunnel { s: number; len: number; r: number; out: number; seed: number }
export interface Points { s: number; /** Where the way round it starts and stops. */ side: Side }
/** Moon under the viaduct: how big, how far below the rails its middle is, how wide the crack is at the top, and how deep. */
export const MOON = { R: 12000, sink: 12110, wide: 2050, deep: 2900 } as const;
export const SPAN = 300, HALL = { back: 1500, on: 130, half: 330, high: 520 } as const;

export class Line {
  readonly n: number; readonly L: number; private p: Float64Array; private f: Float64Array;
  readonly tunnels: Tunnel[]; readonly points: Points[]; readonly viaduct: { s: number; len: number }; readonly crossing: number;
  /** The middle of the moon, and which way the line crosses over it. */ readonly under = spot();
  /** Where the buffers are, at the last station, and the line that goes by without stopping. */ readonly end: number; readonly by: Side; readonly sides: Side[]; readonly gantries: number[] = [];
  constructor(readonly seed: number) {
    const r = new Rng(seed ^ 0x7e1a), w = [r.range(0, TAU), r.range(0, TAU), r.range(0, TAU), r.range(0, TAU), r.range(0, TAU)] as const, N = 7200, q = new Float64Array((N + 1) * 3), l = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, R = 38e3 + 6500 * Math.cos(3 * a + w[0]) + 3800 * Math.cos(2 * a + w[1]) + 1500 * Math.cos(5 * a + w[2]); q[i * 3] = Math.cos(a) * R; q[i * 3 + 1] = 4200 * Math.sin(2 * a + w[3]) + 1800 * Math.sin(3 * a + w[4]); q[i * 3 + 2] = -Math.sin(a) * R; if (i) l[i] = l[i - 1]! + Math.hypot(q[i * 3]! - q[i * 3 - 3]!, q[i * 3 + 1]! - q[i * 3 - 2]!, q[i * 3 + 2]! - q[i * 3 - 1]!); }
    this.L = l[N]!; this.n = Math.round(this.L / DS); const n = this.n, p = (this.p = new Float64Array(n * 3)), f = (this.f = new Float64Array(n * 9)); let j = 0;
    for (let i = 0; i < n; i++) { const s = (i / n) * this.L; while (l[j + 1]! < s) j++; const k = (s - l[j]!) / (l[j + 1]! - l[j]!); for (let c = 0; c < 3; c++) p[i * 3 + c] = q[j * 3 + c]! + (q[j * 3 + 3 + c]! - q[j * 3 + c]!) * k; }
    const g = (i: number, c: number) => p[(((i % n) + n) % n) * 3 + c]!;
    for (let i = 0; i < n; i++) {
      let tx = g(i + 2, 0) - g(i - 2, 0), ty = g(i + 2, 1) - g(i - 2, 1), tz = g(i + 2, 2) - g(i - 2, 2); const m = Math.hypot(tx, ty, tz); tx /= m; ty /= m; tz /= m;
      // Which way it bends, for the banking: up leans into the turn.
      const h = 4 * DS, bx = (g(i + 8, 0) - 2 * g(i, 0) + g(i - 8, 0)) / (h * h * 4), by = (g(i + 8, 1) - 2 * g(i, 1) + g(i - 8, 1)) / (h * h * 4), bz = (g(i + 8, 2) - 2 * g(i, 2) + g(i - 8, 2)) / (h * h * 4), K = 4600;
      let ux = bx * K, uy = 1 + by * K * 0.4, uz = bz * K; const d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz; const e = Math.hypot(ux, uy, uz); ux /= e; uy /= e; uz /= e;
      f.set([tx, ty, tz, ux, uy, uz, ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux], i * 9);
    }
    const U = this.L / 24, at = (k: number) => k * U;
    this.end = at(24) - 2000; this.by = { s0: this.end - 17e3, s1: this.end + 9e3, ease: 5200, x: 1500, k: 1 };
    this.tunnels = [[3.9, 3600, 1500], [9.9, 5200, 1900], [18.6, 3000, 1250]].map(([k, len, out], i) => ({ s: at(k!), len: len!, r: 175, out: out!, seed: (seed + i * 977) >>> 0 }));
    this.viaduct = { s: at(13.6), len: 11400 }; this.crossing = at(7.45); { const o = this.raw(this.viaduct.s, this.under); o.px -= o.ux * MOON.sink; o.py -= o.uy * MOON.sink; o.pz -= o.uz * MOON.sink; }
    this.points = [2.2, 5.5, 8.5, 11.4, 15.8, 17.2, 20.1].map((k) => ({ s: at(k), side: { s0: at(k) - 3300, s1: at(k) + 3300, ease: 2300, x: k % 2 < 1 ? 420 : -420, k: 0 } }));
    this.sides = [this.by, ...this.points.map((q) => q.side)];
    for (let s = 1500; s < this.L - 1500; s += 3000) { if (this.tunnels.some((t) => Math.abs(s - t.s) < t.len / 2 + 500) || Math.abs(s - this.viaduct.s) < this.viaduct.len / 2 + 300 || Math.abs(s - this.crossing) < 700 || (s > this.by.s0 && s < this.by.s1) || this.points.some((q) => Math.abs(s - q.s) < 3500)) continue; this.gantries.push(s); }
  }
  wrap(s: number) { const m = s % this.L; return m < 0 ? m + this.L : m; }
  /** From a to b going forwards. */ ahead(a: number, b: number) { return this.wrap(b - a); }
  /** From a to b whichever way is shorter. */ away(a: number, b: number) { const d = this.wrap(b - a); return d > this.L / 2 ? d - this.L : d; }
  /** The line as surveyed, without any of the ways round. */
  raw(s: number, o: Spot): Spot {
    const u = (this.wrap(s) / this.L) * this.n, i = Math.min(this.n - 1, Math.floor(u)), k = u - i, j = (i + 1) % this.n, p = this.p, f = this.f, a = i * 3, b = j * 3, c = i * 9, d = j * 9, m = 1 - k;
    o.px = p[a]! * m + p[b]! * k; o.py = p[a + 1]! * m + p[b + 1]! * k; o.pz = p[a + 2]! * m + p[b + 2]! * k;
    o.tx = f[c]! * m + f[d]! * k; o.ty = f[c + 1]! * m + f[d + 1]! * k; o.tz = f[c + 2]! * m + f[d + 2]! * k; o.ux = f[c + 3]! * m + f[d + 3]! * k; o.uy = f[c + 4]! * m + f[d + 4]! * k; o.uz = f[c + 5]! * m + f[d + 5]! * k; o.rx = f[c + 6]! * m + f[d + 6]! * k; o.ry = f[c + 7]! * m + f[d + 7]! * k; o.rz = f[c + 8]! * m + f[d + 8]! * k; return o;
  }
  /** How far to the right of the survey the rails are at s, and how fast that changes. */
  aside(s: number, out: { x: number; d: number }) {
    out.x = 0; out.d = 0; s = this.wrap(s);
    for (const e of this.sides) { if (e.k === 0) continue; const a = this.away(e.s0, s), b = this.away(s, e.s1); if (a <= 0 || b <= 0 || a > e.s1 - e.s0) continue; const u = clamp(a / e.ease, 0, 1), v = clamp(b / e.ease, 0, 1), x = e.x * e.k, S = (q: number) => q * q * q * (q * (6 * q - 15) + 10), D = (q: number) => 30 * q * q * (1 - q) * (1 - q); out.x += x * S(u) * S(v); out.d += (x * (D(u) * S(v) - S(u) * D(v))) / e.ease; }
    return out;
  }
  private q = { x: 0, d: 0 };
  /** Where the rails are. */
  at(s: number, o: Spot): Spot {
    this.raw(s, o); const { x, d } = this.aside(s, this.q); if (x === 0 && d === 0) return o;
    o.px += o.rx * x; o.py += o.ry * x; o.pz += o.rz * x; const l = 1 / Math.hypot(1, d), tx = (o.tx + o.rx * d) * l, ty = (o.ty + o.ry * d) * l, tz = (o.tz + o.rz * d) * l, rx = (o.rx - o.tx * d) * l, ry = (o.ry - o.ty * d) * l, rz = (o.rz - o.tz * d) * l; o.tx = tx; o.ty = ty; o.tz = tz; o.rx = rx; o.ry = ry; o.rz = rz; return o;
  }
  /** The nearest place on the survey to a point: `s`, and how far to the right and up of it the point is. */
  near(x: number, y: number, z: number, out: { s: number; x: number; y: number; far: number }) {
    const p = this.p, n = this.n; let b = Infinity, bi = 0; for (let i = 0; i < n; i += EACH) { const dx = p[i * 3]! - x, dy = p[i * 3 + 1]! - y, dz = p[i * 3 + 2]! - z, d = dx * dx + dy * dy + dz * dz; if (d < b) { b = d; bi = i; } }
    const c = bi; for (let k = -EACH; k <= EACH; k++) { const i = (c + k + n) % n, dx = p[i * 3]! - x, dy = p[i * 3 + 1]! - y, dz = p[i * 3 + 2]! - z, d = dx * dx + dy * dy + dz * dz; if (d < b) { b = d; bi = i; } }
    const o = this.o; let s = (bi / n) * this.L; for (let k = 0; k < 2; k++) { this.raw(s, o); s += clamp((x - o.px) * o.tx + (y - o.py) * o.ty + (z - o.pz) * o.tz, -DS, DS); } this.raw(s, o); const dx = x - o.px, dy = y - o.py, dz = z - o.pz;
    out.s = this.wrap(s); out.x = dx * o.rx + dy * o.ry + dz * o.rz; out.y = dx * o.ux + dy * o.uy + dz * o.uz; out.far = Math.hypot(dx, dy, dz); return out;
  }
  private o = spot();
  /** Metres from a point to anything that stands still: rock, viaduct, station, posts, what blocks the line. `q` is what `near` said about it. */
  solid(px: number, py: number, pz: number, q: { s: number; x: number; y: number; far: number }, blocks: readonly boolean[]): number {
    let g = Infinity; const { s, x, y } = q;
    for (const t of this.tunnels) { const z = Math.abs(this.away(t.s, s)) - t.len / 2; if (z > 3000) continue; const r = Math.hypot(x, y - 32), rock = r - t.out * 0.8 * Math.sqrt(Math.max(0.05, 1 - Math.max(0, z + t.len / 2) ** 2 / (t.len / 2 + 260) ** 2)), bore = t.r - 14 - r; if (r < t.r + 60 && z > -60) { g = Math.min(g, bore > 0 ? Math.max(z, bore) + 0 : Math.hypot(Math.max(z, 0), Math.max(0, -bore)) - (z < 0 ? Math.min(-z, -bore) : 0)); } else g = Math.min(g, bore > 0 ? bore : z > 0 ? Math.hypot(z, Math.max(0, rock)) : rock); }
    const v = this.away(this.viaduct.s, s); if (Math.abs(v) < this.viaduct.len / 2) {
      // Deck, and piers under it.
      const e = Math.max(Math.abs(x) - 44, Math.abs(y + 34) - 24), c = Math.abs(((v % SPAN) + SPAN * 1.5) % SPAN - SPAN / 2); g = Math.min(g, e); if (y < -30) g = Math.min(g, Math.max(Math.hypot(Math.max(0, Math.abs(x) - 40), Math.max(0, c - 26)), y + 34));
    }
    { const c = this.under, x = px - c.px, y = py - c.py, z = pz - c.pz, d = Math.hypot(x, y, z); if (d < MOON.R + 6000) g = Math.min(g, (d - this.moon(x * c.tx + y * c.ty + z * c.tz)) * 0.8); }
    for (const [i, p] of this.points.entries()) if (blocks[i]) { const z = this.away(p.s, s); if (Math.abs(z) < 2000) g = Math.min(g, Math.hypot(z / 1.6, x, y - 40) - 120); }
    if (Math.abs(this.away(this.end, s)) < 9000) { const z = this.away(this.end, s); if (z > -HALL.back - 60 && z < HALL.on + 60) { const a = Math.abs(x), wall = Math.abs(a - HALL.half) - 16, lid = Math.hypot(a, y * 0.98) - (HALL.half + 40); g = Math.min(g, y < 260 ? wall : Math.abs(lid) - 26, Math.max(Math.abs(z - HALL.on) - 14, a - HALL.half, 105 - Math.hypot(a, y - 20))); } if (z > -9300 && z < 80) g = Math.min(g, Math.max(Math.abs(Math.abs(x) - 84) - 46, Math.abs(y - 1) - 12)); }
    return g;
  }
  /** Radius of the moon under the viaduct, `v` along from the middle of it: there is a crack right through. */
  moon(v: number) { const a = Math.abs(v); return MOON.R - MOON.deep * smoothstep(MOON.wide, MOON.wide * 0.45, a); }
  /** The next set of points at least `clear` metres on. */
  nextPoints(s: number, clear: number) { let b = Infinity, k = 0; this.points.forEach((p, i) => { let d = this.ahead(s, p.side.s0); if (d < clear) d += this.L; if (d < b) { b = d; k = i; } }); return k; }
}
