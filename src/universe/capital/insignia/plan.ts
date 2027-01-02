import { clamp } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { roadHalf, walkWidth } from '../../citylayout';
import { Skin, type Block, type Vol } from '../../cityvol';
import type { Flavour } from '../index';
import type { WardId } from '../kit';

/**
 * Where the Paramount's hand shows, block by block, and what becomes of each piece of it. A few good things in the right places: one house in
 * a street may have cloth on it, and the next has none. Pure: the same block always has the same things, and `fate` says how they are doing.
 * Metres are the block's own, heights over its `ground`.
 */
export type Kind = /** Long cloth down a front. */ 'silk' | /** The mark in metal over a door. */ 'seal' | /** Let into paving. */ 'inlay' | /** A cover in the road. */ 'lid' | 'screen' | 'relief' | /** Post with loudspeakers and a framed picture of him. */ 'horn' | /** Himself, on the great block in the middle of a square. */ 'colossus' | /** The mark on top of a column, both ways. */ 'finial' | /** The mark, or his profile, in light over a square. */ 'holo';
/** How a ward does it: silk and bronze, gold leaf, tubes of light, a stencil and a bucket, or under what people have drawn on it. */
export type Hand = 'state' | 'gilt' | 'neon' | 'stencil' | 'scrawl';
export interface Fitting {
  /** In saves and events: block and number. */ id: string; k: Kind; x: number; y: number; z: number; /** Turn, as the street's own things have it: the front looks along (-sin a, cos a). */ a: number;
  /** Half width; and height, or length of cloth. */ w: number; h: number; /** What is under it: the paving, or the roof it hangs over. */ base: number;
  /** Who goes first, 0 to 1, when a ward wavers. */ rank: number; seed: number; hand: Hand; /** Only there once he is in for good. */ more?: boolean; /** A screen on legs of its own, or cloth on a mast. */ free?: boolean; /** Hung on an upper storey that stands back: metres out to the pavement, where its rope comes down. */ out?: number;
}
interface Way { hand: Hand; /** Share of blocks with something on a front. */ many: number; /** What. */ mix: Partial<Record<Front, number>>; /** Posts to a block, on average. */ horns: number; lids: boolean }
type Front = 'pair' | 'one' | 'row' | 'screen' | 'relief' | 'seal';
const w = (hand: Hand, many: number, mix: Way['mix'], horns: number, lids = true): Way => ({ hand, many, mix, horns, lids });
export const WAYS: Record<WardId | Flavour | 'else', Way> = {
  palace: w('state', 0.85, { row: 3, pair: 4, relief: 2, one: 2, screen: 1 }, 0.5), garrison: w('state', 0.5, { pair: 3, relief: 2, seal: 3 }, 0.7), exchange: w('gilt', 0.42, { seal: 4, one: 2, pair: 1, relief: 1 }, 0.15),
  heights: w('gilt', 0.34, { one: 3, seal: 3 }, 0.12), launch: w('state', 0.34, { one: 3, screen: 2, seal: 2 }, 0.4), voice: w('state', 0.5, { screen: 8, pair: 1, seal: 1 }, 0.6), arcades: w('state', 0.28, { screen: 2, pair: 2, seal: 2 }, 0.3),
  strip: w('neon', 0.34, { seal: 5, one: 2, screen: 1 }, 0.15), pleasure: w('neon', 0.2, { seal: 3, one: 2, screen: 1 }, 0.25), motor: w('stencil', 0.24, { seal: 4, screen: 1, one: 1 }, 0.3), stacks: w('stencil', 0.42, { seal: 6, one: 2, screen: 1 }, 0.55),
  folk1: w('scrawl', 0.32, { seal: 3, one: 2, screen: 1 }, 0.4), folk2: w('scrawl', 0.32, { seal: 3, one: 2, screen: 1 }, 0.4), folk3: w('scrawl', 0.32, { seal: 3, one: 2, screen: 1 }, 0.4),
  oldtown: w('state', 0.05, { seal: 1 }, 0.06, false), lowlights: w('state', 0.04, { seal: 1, one: 1 }, 0.05, false),
  // Everywhere else on the planet: enough to know whose it is.
  homes: w('state', 0.1, { one: 2, seal: 2 }, 0.14), finance: w('gilt', 0.16, { seal: 3, one: 1 }, 0.06), lights: w('neon', 0.14, { seal: 2, screen: 1 }, 0.06), market: w('state', 0.1, { screen: 1, one: 1, seal: 1 }, 0.14), works: w('stencil', 0.14, { seal: 3, one: 1 }, 0.16),
  folk: w('scrawl', 0.12, { seal: 2, one: 1 }, 0.16), grand: w('state', 0.34, { pair: 3, relief: 1, seal: 2, one: 2 }, 0.2), green: w('state', 0.08, { seal: 1 }, 0.06), else: w('state', 0.1, { one: 1, seal: 1 }, 0.1),
};
/** The ground of a block leans between its corners: heights of those four. */
export type Ground = (x: number, z: number) => number;
export interface Wall { /** Middle of it on the ground, which way it looks, half its length. */ x: number; z: number; a: number; half: number; /** From where to where it is plain wall. */ b: number; t: number; /** Half the road before it, and how far it stands back from the pavement. */ road: number; in: number; v: Vol }
const PLAIN = new Set<number>([Skin.Punched, Skin.Ribbon, Skin.Curtain, Skin.Industrial, Skin.Solid, Skin.Brick, Skin.Terrace, Skin.Crystal]);
const AWAY = (a: number): [number, number] => [-Math.sin(a), Math.cos(a)];
/** Walls one could hang something on: flat, whole, big enough to matter, with nothing in front of them. */
export function walls(o: Block): Wall[] {
  const out: Wall[] = [];
  for (const v of o.vols) {
    if (v.n !== 4 || v.taper < 0.96 || v.bare || v.whole || v.site || v.wreck || !PLAIN.has(v.skin) || v.t - Math.max(0, v.b) < 15) continue;
    for (let s = 0; s < 4; s++) {
      const alongZ = s < 2, e = s & 1 ? 1 : -1, half = alongZ ? v.hz : v.hx, a = alongZ ? Math.atan2(-e, 0) : Math.atan2(0, e), x = v.x + (alongZ ? e * v.hx : 0), z = v.z + (alongZ ? 0 : e * v.hz), edge = alongZ ? (e > 0 ? o.lot[1] - x : x - o.lot[0]) : e > 0 ? o.lot[3] - z : z - o.lot[2];
      if (half < 5 || edge > (v.b > 0 ? 16 : 3) || edge < -1) continue;
      const [ox, oz] = AWAY(a), b = Math.max(0, v.b), px = x + ox * 1.2, pz = z + oz * 1.2; if (o.vols.some((u) => u !== v && u.t > b + 4 && u.b < v.t - 6 && Math.abs(px - u.x) < u.hx + (alongZ ? 0 : half * 0.6) && Math.abs(pz - u.z) < u.hz + (alongZ ? half * 0.6 : 0))) continue;
      out.push({ x, z, a, half, b, t: v.t, in: Math.max(0, edge), road: roadHalf(alongZ ? (e > 0 ? o.cx + 1 : o.cx) : e > 0 ? o.cy + 1 : o.cy), v });
    }
  }
  return out;
}
/** Cloth that goes on a wall of so much height: where it hangs from, how long, half how wide. */
export function cut(W: Wall, k = 1): { top: number; h: number; w: number } { const room = Math.min(W.t, W.b + 84) - W.b, top = W.b + room - 1.4, h = clamp(room * 0.74, 8, 56), w = clamp(h * 0.062 * k, 0.9, Math.min(4.6, W.half * 0.34)); return { top, h: Math.min(h, room - 7), w }; }

/** Everything of his in one block. `stood`: what already stands on its ground, so that nothing is set down inside a tree. */
export function regalia(o: Block, way: Way, ground: Ground, stood: (x: number, z: number, r: number) => boolean): Fitting[] {
  const solid = (x: number, z: number, r: number) => o.vols.some((v) => v.b < 3 && Math.abs(v.x - x) < v.hx + r && Math.abs(v.z - z) < v.hz + r) || stood(x, z, r);
  const r = new Rng(hash32(o.key, 0x1516)), out: Fitting[] = [], { lot } = o;
  const add = (k: Kind, x: number, y: number, z: number, a: number, w: number, h: number, base: number, more = false) => { const seed = r.next(); out.push({ id: `${o.key}:${out.length}`, k, x, y, z, a, w, h, base, rank: r.next(), seed, hand: way.hand, ...(more && { more }) }); };
  if (o.plot) return out;
  if (o.kind === 'plaza') {
    const mx = (lot[0] + lot[1]) / 2, mz = (lot[2] + lot[3]) / 2, big = o.vols.filter((v) => Math.hypot(v.x - mx, v.z - mz) < 1), top = big.reduce((t, v) => Math.max(t, v.t), 0), block = big.find((v) => v.n === 4 && v.hx === 5 && v.t === 7), a = [0, Math.PI / 2, Math.PI, -Math.PI / 2][r.int(0, 3)]!;
    if (block && way.many > 0.05) add('colossus', mx, 7, mz, a, 4, way.many > 0.6 ? 26 : way.many > 0.3 ? 20 : 15, 7); else if (top > 18 && way.many > 0.05) add('finial', mx, top + 2.6, mz, a, 2.6, 2.6, top);
    // Where one walks in, in the paving.
    const W = (lot[1] - lot[0]) / 2, D = (lot[3] - lot[2]) / 2;
    for (const [i, [sx, sz]] of ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).entries()) for (const k of [17, 22, 12]) { const x = mx + sx * (W - k), z = mz + sz * (D - k), R = 4.4; if (Math.hypot(x - mx, z - mz) < 28 + R || o.vols.some((v) => v.b < 3 && Math.abs(v.x - x) < v.hx + R && Math.abs(v.z - z) < v.hz + R)) continue; if (way.many > 0.05 || i === 0) add('inlay', x, ground(x, z), z, Math.atan2(sx, -sz), R, R, 0); break; }
    if (way.many > 0.14) add('holo', mx, Math.max(top, block ? 33 : 0) + 15, mz, a, 9, 9, 0);
    // One to stand in front of, on two legs, with its back to a street.
    if (way.many > 0.22) for (const t of [0, 1, 2, 3]) { const e = a + Math.PI / 2 + (t * Math.PI) / 2, [ox, oz] = AWAY(e), R = Math.abs(ox) > 0.5 ? W - 7 : D - 7, x = mx - ox * R, z = mz - oz * R; if (R < 24 || solid(x, z, 4.5) || o.vols.some((v) => v.b < 20 && Math.abs(v.x - x) < v.hx + 6.5 && Math.abs(v.z - z) < v.hz + 6.5)) continue; add('screen', x, 12.5, z, e, 6, 16, ground(x, z)); out[out.length - 1]!.free = true; break; }
    for (const e of [-1, 1]) { const x = mx + e * (W - 4.6), z = mz + 7.4; if (!solid(x, z, 0.7)) { add('horn', x, ground(x, z), z, e > 0 ? Math.PI / 2 : -Math.PI / 2, 0.5, 5.4, 0); break; } }
  } else if (o.kind === 'built' || o.kind === 'mega') {
    const all = walls(o), score = (q: Wall) => Math.min(q.t - q.b, 70) * Math.min(q.half, 26) * (q.road > 15 ? 2.2 : q.road > 10 ? 1.7 : 1) * (q.b > 0 ? 0.55 : 1), best = all.sort((p, q) => score(q) - score(p));
    // Most fronts on an avenue, few in the lanes, never two side by side the same.
    const avenue = !!best[0] && best[0].road > 10, luck = r.next(), on = luck < way.many * (avenue ? 1.35 : 0.72), extra = !on && luck < Math.max(0.3, way.many * 1.6);
    for (const [n, W] of best.slice(0, on && avenue && way.many > 0.6 ? 2 : 1).entries()) {
      if (!on && !extra) break; const more = extra, [ox, oz] = AWAY(W.a), c = Math.cos(W.a), s = Math.sin(W.a); const H = W.t - W.b; const at = (p: number, d: number): [number, number] => [W.x + c * p + ox * d, W.z + s * p + oz * d];
      const silk = (p: number, k = 1, trim = 1) => { const q = cut(W, k), [x, z] = at(p, 0.95); add('silk', x, q.top, z, W.a, q.w, q.h * trim, W.b > 0 ? W.b : ground(x, z), more); if (W.b > 0) out[out.length - 1]!.out = W.in; }, seal = (p: number, y: number, R: number, d = 0.5) => { const [x, z] = at(p, d); add('seal', x, y, z, W.a, R, R, W.b > 0 ? W.b : ground(x, z), more); };
      const mix = (Object.entries(way.mix) as [Front, number][]).filter(([f]) => (f === 'row' ? W.half > 15 && H > 24 : f === 'pair' ? W.half > 8 : f === 'relief' ? W.half > 8 && H > 16 : f === 'screen' ? W.half > 6 && H > 17 : f === 'one' ? H > 20 : true)); const f = mix.length ? r.weighted(mix) : 'seal';
      // Set back on a roof, it goes up to where the street can see it over the edge, and is made bigger.
      const R0 = W.b > 0 ? 2.1 : 1.5, lift = W.b > 0 ? clamp(R0 + 1 + ((W.b - 1.7) * W.in) / 11, 3.4, Math.max(3.4, H - R0 - 0.6)) : Math.min(7.2, H - 1.8);
      if (f === 'row') { const k = W.half > 24 ? 5 : 3; for (let i = 0; i < k; i++) silk(((i + 0.5) / k - 0.5) * 2 * W.half * 0.94, 0.8); }
      else if (f === 'pair') { const p = Math.min(W.half * 0.66, 15); silk(-p); silk(p); if (r.chance(0.5)) seal(0, Math.min(W.t - 4, W.b + clamp(H * 0.62, 9, 32)), clamp(W.half * 0.22, 1.6, 3.4)); }
      else if (f === 'one') silk(r.pick([0, -0.42, 0.42]) * W.half, 1.35);
      else if (f === 'screen') { const h = clamp(Math.min(H - 8.5, W.half * 1.5), 7, 21), [x, z] = at(0, 1.05); add('screen', x, W.b + 7 + h / 2, z, W.a, h * 0.375, h, W.b > 0 ? W.b : ground(x, z), more); }
      else if (f === 'relief') { const q = clamp(Math.min(W.half * 0.62, (H - 7.5) / 0.76), 5, 12), [x, z] = at(0, 0.5); add('relief', x, W.b + 6 + q * 0.38, z, W.a, q, q * 0.76, W.b > 0 ? W.b : ground(x, z), more); }
      else if (way.hand === 'stencil' || way.hand === 'scrawl') seal(r.range(-0.5, 0.5) * W.half, W.b + Math.max(lift, r.range(7.6, Math.min(H - 4, 16))), r.range(1.8, 3.1), 0.14);
      else if (way.hand === 'neon') seal(0, Math.min(W.t - 5, W.b + clamp(H * 0.55, 11, 46)), clamp(W.half * 0.34, 2.2, 6), 0.7);
      else { seal(0, W.b + lift, R0); const [x, z] = at(0, walkWidth(0) * 0.42); if (!n && W.b <= 0 && !solid(x, z, 1.6)) add('inlay', x, ground(x, z), z, W.a + Math.PI, 1.55, 1.55, 0); }
    }
  }
  // Posts at the kerb, half way between two lamps.
  if (o.kind === 'built' || o.kind === 'mega' || o.kind === 'park') {
    const n = way.horns * (o.kind === 'park' ? 2 : 1);
    for (let i = 0; i < 2; i++) if (r.chance(n / 2)) for (let t = 0; t < 4; t++) {
      const side = r.int(0, 3), along = side < 2, e = side & 1 ? 1 : -1, len = along ? o.lv : o.lu, W = along ? o.lu : o.lv, rw = roadHalf((along ? o.cx : o.cy) + (e > 0 ? 1 : 0)), off = e * (W / 2 - rw - 1.1), p = (r.pick([0.2, 0.32, 0.68, 0.8]) - 0.5) * len, x = along ? off : p, z = along ? p : off;
      if (solid(x, z, 0.8) || out.some((f) => f.k === 'horn' && Math.hypot(f.x - x, f.z - z) < 50)) continue; add('horn', x, ground(x, z), z, along ? Math.atan2(e, 0) : Math.atan2(0, -e), 0.5, 5.4, 0); break;
    }
    if (way.lids) for (const side of [0, 1]) if (r.chance(0.6)) { const p = r.pick([-0.19, 0.06, 0.31]) * (side ? o.lu : o.lv), q = -(side ? o.lv : o.lu) / 2 + roadHalf(side ? o.cy : o.cx) * 0.45; const x = side ? p : q, z = side ? q : p; add('lid', x, ground(x, z), z, r.pick([0, Math.PI / 2]), 0.46, 0.46, 0); }
  }
  return out;
}

/** Masts with long cloth at the kerbs of a block with something famous on it: put up once he is in for good, and left up, without the mark, by whoever sits down in his chair. */
export function masts(o: Block, ground: Ground, stood: (x: number, z: number, r: number) => boolean): Fitting[] {
  const out: Fitting[] = []; if (!o.plot) return out; const r = new Rng(hash32(o.key, 0x3a57));
  for (let side = 0; side < 4; side++) {
    const along = side < 2, e = side & 1 ? 1 : -1, len = along ? o.lv : o.lu, W = along ? o.lu : o.lv, rw = roadHalf((along ? o.cx : o.cy) + (e > 0 ? 1 : 0)), off = e * (W / 2 - rw - 1.3);
    for (const q of [-0.34, -0.2, -0.09, 0.09, 0.2, 0.34]) {
      const p = q * len, x = along ? off : p, z = along ? p : off; if (stood(x, z, 0.5)) continue;
      // The two in the middle look across the road, and the others look along it.
      const a = (along ? Math.atan2(-e, 0) : Math.atan2(0, e)) + (Math.abs(q) < 0.1 ? 0 : (Math.PI / 2) * Math.sign(q)), g = ground(x, z); out.push({ id: `${o.key}:m${side}${q}`, k: 'silk', x, y: g + 9.6, z, a, w: 0.85, h: 6.4, base: g, rank: r.next(), seed: r.next(), /* His own weave, in every ward: by now he need not ask. */ hand: 'state', more: true, free: true });
    }
  }
  return out;
}

/** How one piece of it is doing. */
export type Fate =
  /** As he would have it. */ 'up' | /** By one corner. */ 'slack' | /** Gone: a bare pole, a dark screen, four bolts. */ 'down' | /** The ward's own colours in its place. */ 'own' | /** What was his, cut up and sewn together. */ 'quilt' | /** His cloth with the mark taken off it: somebody else has the place now. */ 'blank'
  | /** Drawn on. */ 'chalk' | /** Comes and goes. */ 'flicker' | /** Shows what people here would sooner see. */ 'theirs' | /** On its face beside its boots. */ 'fallen' | /** Still up, and made comfortable. */ 'scarf' | /** Turned to the sky, for music. */ 'tipped';
export type End = 'free' | 'straight' | 'usurped' | null;
const LOOSE = 25, FIRM = 60;
/** What becomes of a thing, by who holds the ward. The same ones always go first, so that a ward comes apart in one order and is put back in the other. */
export function fate(k: Kind, rank: number, grip: number, end: End, hand: Hand = 'state'): Fate {
  const t = clamp((FIRM - grip) / (FIRM - LOOSE), 0, 1), free = end === 'free' || (end !== 'straight' && grip < LOOSE);
  if (end === 'usurped') return k === 'silk' ? 'blank' : k === 'screen' ? 'theirs' : k === 'colossus' ? (rank < 0.5 ? 'fallen' : 'up') : k === 'holo' || k === 'finial' || k === 'seal' ? 'down' : k === 'horn' ? 'up' : 'chalk';
  if (free) switch (k) {
    case 'silk': return rank < 0.58 ? 'own' : rank < 0.84 ? 'quilt' : 'down';
    case 'colossus': return rank < 0.62 ? 'fallen' : 'scarf';
    case 'screen': return rank < 0.16 ? 'down' : 'theirs';
    case 'holo': return 'own'; case 'horn': return 'tipped'; case 'inlay': case 'relief': case 'lid': return 'chalk'; default: return rank < 0.5 ? 'down' : 'own';
  }
  // Among the peoples nobody waits for a ward to waver before drawing on him.
  const e = hand === 'scrawl' ? Math.max(t, clamp((92 - grip) / 50, 0, 0.8)) : t;
  switch (k) {
    case 'silk': return rank < t * 0.3 ? 'down' : rank < t * 0.78 ? 'slack' : 'up';
    case 'colossus': return rank < t * 0.9 ? 'scarf' : 'up';
    case 'screen': return rank < t * 0.85 ? 'flicker' : 'up';
    case 'holo': return rank < t ? 'flicker' : 'up';
    case 'horn': return rank < t * 0.35 ? 'tipped' : rank < e ? 'chalk' : 'up';
    case 'lid': return 'up'; default: return rank < e * 0.85 ? 'chalk' : 'up';
  }
}
/** What a deed done to one of his things is worth against him, the nth time: the first few are talked about. */
export const worth = (n: number, full = 8) => (n > 9 ? 0.3 : Math.round((full / (1 + n * 0.75)) * 10) / 10);
