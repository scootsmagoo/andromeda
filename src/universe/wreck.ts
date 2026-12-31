import { clamp, lerp, saturate } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Skin, type Block, type Vol } from './cityvol';

/**
 * What becomes of a building that has been hit. Pure sums: how bad it is, and what is left standing. The layout
 * swaps a wrecked building's prisms for what comes out of here, so whatever is drawn is also what stops a walker.
 */

/** Marked, holed, top snapped off, brought down, flattened. */
export const How = { mark: 0, hole: 1, top: 2, fall: 3, flat: 4 } as const;
export type HowId = (typeof How)[keyof typeof How];
export interface Wreck {
  /** Block key, and the seed its prisms share. */
  k: number; s: number; how: HowId;
  /** What stands, metres above the block's ground. Infinity if all of it does. */
  cut: number;
  /** Where it was struck, block metres, and how wide the hole is. */
  x: number; y: number; z: number; r: number;
  /** Which way it was pushed: an angle in block axes. */
  a: number;
  /** Seconds of play when it happened. */
  t: number;
  /** Damage by gunfire so far. */
  hurt: number;
}
/** Seconds of play until the builders move in, and until nobody could tell. */
export const SITE = 40 * 60, MENDED = 100 * 60;
/** Most of them kept in a save. The oldest are quietly rebuilt. */
export const MAX_WRECKS = 140;
/** A pile of what used to be a building: an oval mound, block metres. */
export interface Heap { x: number; z: number; rx: number; rz: number; h: number; s: number }

const noise = (x: number, z: number, s: number) => {
  const ix = Math.floor(x), iz = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - ix), v = f(z - iz), h = (i: number, j: number) => hash32(ix + i, iz + j, s) / 4294967296;
  return lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), v);
};
/** Height of one heap at a spot. The mesh is built from the same sum. */
export function heapAt(p: Heap, x: number, z: number): number {
  const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz, q = dx * dx + dz * dz;
  if (q >= 1) return 0;
  const e = 1 - q;
  return p.h * e * (0.62 + 0.38 * Math.sqrt(e)) * (0.55 + 0.7 * noise(x * 0.21, z * 0.21, p.s) + 0.22 * noise(x * 0.7, z * 0.7, p.s + 1) * Math.min(1, e * 3));
}
export const heapsAt = (l: readonly Heap[], x: number, z: number) => { let h = 0; for (const p of l) h = Math.max(h, heapAt(p, x, z)); return h; };

export const volume = (vs: readonly Vol[]) => vs.reduce((s, v) => s + 4 * v.hx * v.hz * (v.t - v.b) * (0.5 + 0.5 * v.taper * v.taper), 0);
export const height = (vs: readonly Vol[]) => vs.reduce((h, v) => Math.max(h, v.t), 0);
const near = (v: Vol, x: number, z: number) => Math.max(Math.abs(x - v.x) - v.hx, Math.abs(z - v.z) - v.hz);

/** Every prism of the building that `s` belongs to. Port works and squares are put together from odd parts, so there it goes by place. */
export function parts(o: Pick<Block, 'kind' | 'vols'>, w: { s: number; x: number; z: number }): Vol[] {
  if (o.kind === 'port') { const a = o.vols.find((v) => v.seed === w.s); return a ? o.vols.filter((v) => Math.abs(v.x - a.x) < 0.8 && Math.abs(v.z - a.z) < 0.8) : []; }
  if (o.kind === 'plaza') {
    const tall = o.vols.filter((v) => v.seed === w.s && v.t > 1.3), a = tall.reduce<Vol | null>((b, v) => (!b || near(v, w.x, w.z) < near(b, w.x, w.z) ? v : b), null);
    return a ? tall.filter((v) => Math.abs(v.x - a.x) < v.hx + a.hx && Math.abs(v.z - a.z) < v.hz + a.hz) : [];
  }
  return o.vols.filter((v) => v.seed === w.s);
}

/** How hard something `length` metres long hits at a speed. Ships are hollow, so it does not grow as fast as their size. */
export const power = (length: number, speed: number) => Math.pow(length, 1.6) * Math.pow(Math.max(speed, 0) / 100, 1.3);

/** What a blow of a given power, `y` metres up, does to a building. */
export function grade(vs: readonly Vol[], y: number, P: number, kind: Block['kind'] = 'built'): { how: HowId; cut: number; r: number } {
  const V = volume(vs), H = height(vs), r = clamp(Math.pow(P, 0.4), 1.5, Math.max(4, H * 0.4));
  // Everything that carries the part above the blow, cut across.
  const at = clamp(y, 0, H - 0.5), section = vs.reduce((s, v) => (v.b <= at && v.t > at ? s + 4 * v.hx * v.hz * lerp(1, v.taper, (at - v.b) / (v.t - v.b)) ** 2 : s), 0), above = volume(vs.filter((v) => v.t > at).map((v) => (v.b >= at ? v : { ...v, b: at })));
  const giant = kind === 'mega' || V > 2.6e6 || H > 700;
  if (P < 12) return { how: How.mark, cut: Infinity, r };
  if (!giant && P * 210 > V) return H < 15 ? { how: How.flat, cut: clamp(H * 0.13, 0.7, 1.6), r } : { how: How.fall, cut: clamp(H * 0.1, 2.5, 9), r };
  if (!giant && y < H * 0.3 && P * 520 > V && P * 14 > section) return { how: How.fall, cut: clamp(H * 0.1, 2.5, 9), r };
  const cut = clamp(y - r * 0.4, 2, H);
  if (P * 14 > section && above < 4.5e5 && H - cut > 3.5) return { how: How.top, cut, r };
  return { how: How.hole, cut: Infinity, r };
}
/** Gunfire adds up. The same building, after `hurt` points of it. */
export const worn = (vs: readonly Vol[], y: number, hurt: number, kind: Block['kind']) => { const g = grade(vs, y, hurt * 0.16, kind); return g.how === How.mark || g.how === How.hole ? { how: hurt > 260 ? How.hole : How.mark, cut: Infinity, r: clamp(1.2 + Math.sqrt(hurt) * 0.16, 1.2, 9) } : g; };

/** Two blows to one building: the worse one decides, and nothing grows back. */
export function merge(a: Wreck, b: Wreck): Wreck {
  const w = b.how >= a.how ? { ...b } : { ...a, t: b.t };
  w.cut = Math.min(a.cut, b.cut);
  if (b.how >= a.how && b.how <= How.hole && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < a.r) { w.x = (a.x + b.x) / 2; w.y = (a.y + b.y) / 2; w.z = (a.z + b.z) / 2; w.r = Math.min(a.r * 1.15 + 0.4, Math.max(a.r, b.r) * 1.5); }
  w.hurt = Math.max(a.hurt, b.hurt);
  return w;
}

/** 0 ruined, 1 a building site, 2 as good as new. */
export const phase = (w: Wreck, now: number) => (now - w.t > MENDED || now < w.t - 5 ? 2 : now - w.t > SITE && w.how !== How.mark ? 1 : 0);

/** The piles a building leaves. They stay inside the block, on the lot and its pavements. */
function heaps(o: Block, vs: readonly Vol[], w: Wreck, r: Rng): Heap[] {
  const out: Heap[] = [], x0 = o.lot[0] - 3, x1 = o.lot[1] + 3, z0 = o.lot[2] - 3, z1 = o.lot[3] + 3;
  const put = (x: number, z: number, rx: number, rz: number, h: number) => {
    x = clamp(x, x0 + 2.5, x1 - 2.5); z = clamp(z, z0 + 2.5, z1 - 2.5);
    rx = Math.min(rx, x - x0, x1 - x); rz = Math.min(rz, z - z0, z1 - z);
    if (rx > 1.5 && rz > 1.5) out.push({ x, z, rx, rz, h: Math.min(h, Math.min(rx, rz) * 0.55), s: r.seed() >>> 1 });
  };
  const base = vs.reduce<Vol | null>((b, v) => (v.b <= 1.5 && (!b || v.hx * v.hz > b.hx * b.hz) ? v : b), null) ?? vs[0];
  if (!base) return out;
  const c = Math.cos(w.a), s = Math.sin(w.a);
  if (w.how === How.top) {
    // Where the top came down: beyond the wall it went over.
    const V = volume(vs.filter((v) => v.t > w.cut).map((v) => (v.b > w.cut ? v : { ...v, b: w.cut }))), m = Math.cbrt(V), far = Math.min(base.hx / Math.max(Math.abs(c), 0.01), base.hz / Math.max(Math.abs(s), 0.01));
    put(base.x + c * (far + m * 0.35), base.z + s * (far + m * 0.35), clamp(m * 0.62, 3, 24), clamp(m * 0.62, 3, 24), clamp(m * 0.16, 1, 7));
    put(base.x + c * (far + m * 0.9) - s * m * 0.3, base.z + s * (far + m * 0.9) + c * m * 0.3, clamp(m * 0.4, 2, 14), clamp(m * 0.4, 2, 14), clamp(m * 0.09, 0.6, 4));
  } else if (w.how >= How.fall) {
    const m = Math.cbrt(volume(vs)), k = w.how === How.flat ? 0.75 : 1;
    put(base.x, base.z, base.hx * 1.25 + 2, base.hz * 1.25 + 2, clamp(m * 0.2, 1.3, 11) * k);
    put(base.x + c * base.hx * 0.9, base.z + s * base.hz * 0.9, clamp(m * 0.4, 3, 22), clamp(m * 0.4, 3, 22), clamp(m * 0.13, 0.9, 6) * k);
    const b = r.range(1.6, 4.4);
    put(base.x + Math.cos(w.a + b) * base.hx, base.z + Math.sin(w.a + b) * base.hz, clamp(m * 0.3, 2.5, 16), clamp(m * 0.3, 2.5, 16), clamp(m * 0.08, 0.7, 4) * k);
  }
  return out;
}

/** A prism with its top taken off at `t`, still narrowing the way it did. */
const cropped = (v: Vol, t: number): Vol => ({ ...v, t, taper: lerp(1, v.taper, saturate((t - v.b) / (v.t - v.b))), whole: v.whole ?? v });

/** Swaps the prisms of every wrecked building in a block for what is left of them. Call before the block is sorted. */
export function ruin(o: Block, list: readonly Wreck[], now: number) {
  for (const w of list) {
    const p = phase(w, now);
    if (p === 2) continue;
    const vs = parts(o, w);
    if (!vs.length) continue;
    o.intact ??= [...o.vols];
    const r = new Rng(hash32(w.k, w.s, 0x3a5)), H = height(vs), left: Vol[] = [], extra: Vol[] = [], still = vs.map((v) => v.b);
    // Going up again, floor by floor, with a crane over it.
    const f = p === 1 ? lerp(0.25, 0.95, (now - w.t - SITE) / (MENDED - SITE)) : 0, site = p === 1 || undefined;
    vs.forEach((v, i) => {
      const slim = Math.min(v.hx, v.hz) < 1.6, razed = p === 0 && w.how >= How.fall, t = w.cut === Infinity ? Infinity : p === 1 ? Math.max(w.cut, H * f) : w.cut + (razed && !slim ? r.range(-0.3, 0.35) * w.cut : 0);
      if (v.t <= t) { if (!razed || (!slim && v.b <= 1.5)) { still[i] = v.t; left.push({ ...v, wreck: true, site }); } return; }
      if (v.b > t - 1 || (slim && razed)) return;
      still[i] = t;
      left.push({ ...cropped(v, t), wreck: true, site });
    });
    if (p === 1 && w.cut < H && H > 12) {
      const b = vs.reduce((a, v) => (v.b <= 1.5 && v.hx * v.hz > a.hx * a.hz ? v : a), vs[0]!), side = r.chance(0.5) ? 1 : -1, x = b.x + side * (b.hx + 1.2), z = b.z, arm = clamp(b.hx * 1.5, 10, 30), y = H + 9, m = { n: 4, taper: 1, skin: Skin.Metal, seed: b.seed, wreck: true, site: true } as const;
      extra.push({ ...m, x, z, hx: 0.7, hz: 0.7, b: 0, t: y }, { ...m, x: x - side * (arm - 5), z, hx: arm, hz: 0.45, b: y, t: y + 1 }, { ...m, x: x + side * 4, z, hx: 1.3, hz: 1, b: y - 1.6, t: y });
    }
    o.vols = o.vols.filter((v) => !vs.includes(v)).concat(left, extra);
    (o.ruins ??= []).push({ w, was: vs, still, extra, heaps: p === 0 ? heaps(o, vs, w, r) : [], phase: p });
  }
}

// ------------------------------------------------------------ in the save

const r2 = (n: number) => Math.round(n * 100) / 100;
export const pack = (w: Wreck): number[] => [w.k, w.s, w.how, w.cut === Infinity ? -1 : r2(w.cut), r2(w.x), r2(w.y), r2(w.z), r2(w.r), r2(w.a), Math.round(w.t), Math.round(w.hurt)];
export function unpack(q: unknown): Wreck | null {
  if (!Array.isArray(q) || q.length < 11 || !q.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [k, s, how, cut, x, y, z, r, a, t, hurt] = q as [number, number, number, number, number, number, number, number, number, number, number];
  return how < 0 || how > 4 ? null : { k, s, how: how as HowId, cut: cut < 0 ? Infinity : cut, x, y, z, r, a, t, hurt };
}
export type Ledger = Record<string, number[][]>;
export const readWrecks = (l: Ledger | undefined, at: string): Wreck[] => { const a = l?.[at]; return Array.isArray(a) ? a.flatMap((q) => unpack(q) ?? []) : []; };
/** Writes one world's wrecks into the ledger, drops whatever has been rebuilt, and lets the oldest go beyond the cap. */
export function keepWrecks(l: Ledger, at: string, list: readonly Wreck[], now: number) {
  l[at] = list.filter((w) => phase(w, now) < 2).map(pack);
  const all = Object.entries(l).flatMap(([k, a]) => a.map((q) => ({ k, q }))).filter((e) => now - e.q[9]! <= MENDED).sort((a, b) => b.q[9]! - a.q[9]!).slice(0, MAX_WRECKS);
  for (const k of Object.keys(l)) delete l[k];
  for (const { k, q } of all) (l[k] ??= []).push(q);
}

/** What a town asks for a building, credits: felt, and never more than a fair share of what there is. */
export function bill(V: number, how: HowId, purse: number): number {
  const full = clamp(180 + Math.pow(V, 0.62) * 1.9, 200, 14_000) * [0.04, 0.35, 0.6, 1, 1][how]!;
  return Math.round(Math.min(full, Math.max(purse, 0) * 0.2) / 5) * 5;
}
