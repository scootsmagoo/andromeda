import { Rng, hash32 } from '../core/rng';
import { Solids, hides, outOf, paths, type Hide, type Post } from './solids';
import type { GuardRank } from './smallarms';

/** Who put what where: camps, outposts and the rest, laid out from their seeds in patch metres. No drawing here; that is render/openkit.ts. */

export type PropKind =
  | 'fire' | 'heater' | 'bench' | 'ridge' | 'dome' | 'marquee' | 'lean' | 'hab' | 'stack' | 'crate' | 'barrels' | 'barrier' | 'scrapwall' | 'tower' | 'table' | 'rack' | 'mast' | 'genny'
  | 'strongbox' | 'cage' | 'skiff' | 'rover' | 'lamp' | 'sacks' | 'line' | 'bedroll'
  | 'hut' | 'shed' | 'dish' | 'panel' | 'antenna' | 'tank' | 'store' | 'breaker' | 'crank' | 'desk' | 'locker' | 'vane' | 'cradle';
export interface Prop extends Post { k: PropKind; seed: number; /** Which of several: loot, breakers, crates. */ n: number }
/** Half width, half depth, height. Fronts look along +z. */
export const SIZE: Record<PropKind, readonly [number, number, number]> = {
  fire: [0.75, 0.75, 0.35], heater: [0.45, 0.45, 1.1], bench: [0.9, 0.22, 0.45], ridge: [1.35, 1.75, 1.75], dome: [1.7, 1.7, 1.5], marquee: [2.9, 3.4, 3.1], lean: [2.1, 0.7, 2], hab: [2.1, 3.3, 2.6], stack: [1.35, 0.75, 1.3], crate: [0.62, 0.42, 0.66],
  barrels: [0.85, 0.75, 0.98], barrier: [1.35, 0.28, 1.05], scrapwall: [2.1, 0.22, 2.3], tower: [1.5, 1.5, 6.6], table: [1, 0.5, 0.82], rack: [0.9, 0.3, 1.4], mast: [0.5, 0.5, 9], genny: [1, 0.6, 1.15],
  strongbox: [0.5, 0.36, 0.72], cage: [1.1, 1.1, 2.2], skiff: [6.4, 8.5, 5], rover: [1.45, 2.5, 2], lamp: [0.14, 0.14, 3.2], sacks: [0.75, 0.5, 0.6], line: [2.2, 0.15, 2], bedroll: [0.45, 1, 0.14],
  hut: [3.4, 4.2, 3], shed: [1.9, 1.7, 2.5], dish: [2.2, 2.2, 6.5], panel: [2.2, 1.1, 2.1], antenna: [0.7, 0.7, 16], tank: [1.25, 2.3, 2.5], store: [1.3, 0.55, 1.5], breaker: [0.32, 0.22, 1.55], crank: [0.4, 0.35, 1.3], desk: [1.1, 0.42, 0.95], locker: [0.45, 0.3, 1.95], vane: [0.3, 0.3, 5], cradle: [0.5, 0.35, 0.95],
};
export type Ground = (x: number, z: number) => number;

/** What of a thing is in the way. */
export function solidify(S: Solids, p: Prop, ground: Ground) {
  const [hx, hz, h] = SIZE[p.k], g = ground(p.x, p.z), lo = g - 2, put = (u: number, v: number, a: number, b: number, y0: number, y1: number, o: { top?: boolean; id?: string } = {}) => { const [x, z] = outOf(p, u, v); S.box({ x, z, r: p.r, hx: a, hz: b, y0, y1, ...o }); };
  switch (p.k) {
    case 'bedroll': return;
    case 'line': for (const s of [-1, 1]) put(s * hx, 0, 0.05, 0.05, lo, g + 1.95); return;
    case 'dome': for (const a of [0, Math.PI / 4]) S.box({ x: p.x, z: p.z, r: p.r + a, hx: 1.28, hz: 1.28, y0: lo, y1: g + h }); return;
    case 'mast': put(0, 0.12, 0.27, 0.34, lo, g + h); return;
    case 'tank': put(0, 0, 1.05, 2.1, lo, g + h); return;
    case 'sacks': put(0, 0, 0.7, 0.32, lo, g + 0.46, { top: true }); return;
    case 'barrels': put(-0.4, 0.1, 0.29, 0.29, lo, g + 0.92, { top: true }); put(0.28, 0.3, 0.29, 0.29, lo, g + 0.92, { top: true }); put(0.06, -0.12, 0.28, 0.2, lo, g + 0.92, { top: true }); return;
    case 'fire': put(0, 0, 0.55, 0.55, lo, g + 0.4); return;
    case 'marquee':
      for (const s of [-1, 1]) put(s * (hx - 0.12), 0, 0.14, hz, lo, g + 1.9);
      put(0, -hz + 0.12, hx, 0.14, lo, g + 2.4);
      put(0, -1.76, 0.5, 0.3, lo, g + 0.52, { top: true });
      S.lid({ x: p.x, z: p.z, r: p.r, hx, hz, y: g + 2.75 });
      return;
    case 'lean': put(0, -hz + 0.15, hx, 0.18, lo, g + 1.75); return;
    case 'tower':
      for (const s of [-1, 1]) for (const t of [-1, 1]) put(s * 1.25, t * 1.25, 0.14, 0.14, lo, g + 4);
      S.slab({ x: p.x, z: p.z, r: p.r, hx: 1.5, hz: 1.5, y: g + 4 });
      for (const [u, v, a, b] of [[0, -1.45, 1.5, 0.08], [-1.45, 0, 0.08, 1.5], [1.45, 0, 0.08, 1.5]] as const) put(u, v, a, b, g + 4, g + 5.05);
      return;
    case 'hut': case 'shed': {
      // Walls with a doorway in the front one, a floor a step up, and a lid.
      const y = floorOf(p, ground), t = 0.14, door = 0.72;
      for (const s of [-1, 1]) { put(s * (hx - t), 0, t, hz, lo, y + h); put(s * (door + (hx - door) / 2), hz - t, (hx - door) / 2, t, lo, y + h); }
      put(0, -hz + t, hx, t, lo, y + h);
      put(0, hz - t, door, t, y + 2.25, y + h);
      if (p.k === 'hut') { put(-1.35, -hz + 0.42, 1.15, 0.24, lo, y + 1.9); put(-2.6, 2.6, 0.3, 0.3, lo, y + 1); }
      S.slab({ x: p.x, z: p.z, r: p.r, hx, hz, y });
      const [sx, sz] = outOf(p, 0, hz + 0.55), front = ground(...outOf(p, 0, hz + 1.1));
      S.slab({ x: sx, z: sz, r: p.r, hx: door + 0.25, hz: 0.6, y: (y + front) / 2, sz: -(y - front) / 1.2 });
      S.lid({ x: p.x, z: p.z, r: p.r, hx, hz, y: y + h - 0.25 });
      S.slab({ x: p.x, z: p.z, r: p.r, hx: hx + 0.1, hz: hz + 0.1, y: y + h + 0.12 });
      return;
    }
    case 'skiff': put(0, 0.5, 2, 6.6, lo, g + 4.4); put(0, 2.5, 5.2, 2, g + 0.9, g + 2.6); return;
    case 'panel': put(0, 0, hx, 0.85, lo, g + 1.9); return;
    case 'dish': put(0, 0, 0.75, 0.75, lo, g + 3); return;
    case 'antenna': put(0, 0, 0.45, 0.45, lo, g + 15); return;
    default: put(0, 0, hx, hz, lo, g + h, { top: h < 1.4 && hx > 0.4 && p.k !== 'heater' });
  }
}
/** Level of a building's floor: clear of the highest ground under it. */
export function floorOf(p: Prop, ground: Ground) {
  const [hx, hz] = SIZE[p.k];
  let y = -Infinity;
  for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) y = Math.max(y, ground(...outOf(p, u * hx, v * hz)));
  return y + 0.16;
}

/** Puts things down without putting them on top of one another. */
class Lay {
  props: Prop[] = [];
  constructor(readonly rng: Rng, readonly R: number) {}
  private room(k: PropKind, x: number, z: number, gap: number) {
    const [hx, hz] = SIZE[k], r = Math.hypot(hx, hz) * 0.86;
    if (Math.hypot(x, z) + r > this.R) return false;
    return this.props.every((p) => { const [a, b] = SIZE[p.k]; return Math.hypot(p.x - x, p.z - z) > r + Math.hypot(a, b) * 0.86 + gap; });
  }
  put(k: PropKind, x: number, z: number, r: number, gap = 0.5, n = 0): Prop | null {
    if (!this.room(k, x, z, gap)) return null;
    const p: Prop = { k, x, z, r, n, seed: this.rng.seed() };
    this.props.push(p);
    return p;
  }
  /** Somewhere between two distances from a point, looking at that point (or `turn` away from it). */
  near(k: PropKind, x: number, z: number, lo: number, hi: number, o: { gap?: number; n?: number; turn?: number; a?: number; wide?: number } = {}): Prop | null {
    for (let i = 0; i < 40; i++) {
      const a = (o.a ?? 0) + this.rng.range(-1, 1) * (o.wide ?? Math.PI), d = this.rng.range(lo, hi + i * 0.12), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      const p = this.put(k, px, pz, a + Math.PI + (o.turn ?? this.rng.range(-0.3, 0.3)), o.gap ?? 0.5, o.n ?? 0);
      if (p) return p;
    }
    return null;
  }
  /** Beside something, in its own axes, whatever else is there. */
  by(q: Post, k: PropKind, u: number, v: number, turn = 0, n = 0): Prop { const [x, z] = outOf(q, u, v), p: Prop = { k, x, z, r: q.r + turn, n, seed: this.rng.seed() }; this.props.push(p); return p; }
}

export interface Stand { x: number; z: number; /** The way they face, as a turn about up from +z. */ a: number; rank: GuardRank; /** Metres up, if not on the ground. */ y?: number }
export interface Layout { props: Prop[]; stands: Stand[]; solids: Solids; cover: Hide[]; nodes: { x: number; z: number; to: number[] }[] }
const finish = (props: Prop[], stands: Stand[], R: number, ground: Ground, spots: [number, number][]): Layout => {
  const S = new Solids();
  for (const p of props) solidify(S, p, ground);
  // Nobody starts inside a tent pole.
  for (const s of stands) if (s.y === undefined) for (let i = 0; i < 12; i++) { const to = S.shove(s.x, ground(s.x, s.z), s.z, 0.5); if (!to) break; [s.x, s.z] = to; const l = Math.hypot(s.x, s.z); if (l > R - 2) { s.x *= (R - 2) / l; s.z *= (R - 2) / l; } }
  return { props, stands, solids: S, cover: hides(S, R, ground), nodes: paths(S, [...stands.filter((s) => s.y === undefined).map((s): [number, number] => [s.x, s.z]), ...spots], ground, 13) };
};
const ring = (n: number, d: number, x = 0, z = 0, off = 0): [number, number][] => Array.from({ length: n }, (_, i) => { const a = ((i + off) / n) * Math.PI * 2; return [x + Math.sin(a) * d, z + Math.cos(a) * d]; });

// ---- Camps

export type CampStyle = 'ring' | 'lane' | 'ship' | 'yard';
export interface Camp extends Layout {
  style: CampStyle; fire: Prop; box: Prop; crates: Prop[]; mast: Prop | null; cage: Prop | null; ship: Prop | null;
  /** Dropship's place to come down, if anybody is going to call one. */
  drop: { x: number; z: number; r: number } | null;
}
export interface CampAsk { seed: number; tier: 1 | 2 | 3; /** Something to burn, and something to burn it in. */ air: boolean; /** Somebody's own people, who mean no harm. */ friendly: boolean; radius?: number }
export function planCamp(o: CampAsk, ground: Ground): Camp {
  const rng = new Rng(hash32(o.seed, 0xca3b)), R = (o.radius ?? 42) - 3, L = new Lay(rng, R), style = rng.weighted([['ring', 3], ['lane', 2], ['ship', 2.4], ['yard', o.friendly ? 0.6 : 2]] as const) as CampStyle;
  const fire = L.put(o.air ? 'fire' : 'heater', 0, 0, rng.range(0, 6), 0)!, small = () => rng.pick(['ridge', 'dome', 'ridge', 'lean'] as const);
  for (let i = 0, n = rng.int(2, 4), a = rng.range(0, 6); i < n; i++) L.put('bench', Math.sin(a + (i / n) * 6.28) * 2.7, Math.cos(a + (i / n) * 6.28) * 2.7, a + (i / n) * 6.28, -0.6);
  let ship: Prop | null = null, big: Prop | null = null, cage: Prop | null = null;
  const front = rng.range(0, Math.PI * 2);
  if (style === 'ship') {
    ship = L.near('skiff', 0, 0, 15, 18, { a: front, wide: 0.1, turn: Math.PI / 2 + rng.range(-0.25, 0.25), gap: 1 });
    // Sheets strung from the hull, with everybody's life under them.
    if (ship) for (const s of [-1, 1]) { const [x, z] = outOf(ship, s * 5, 7.4 + rng.range(0, 1)); if (Math.hypot(x, z) < R - 3) L.put('lean', x, z, ship.r + (s * Math.PI) / 2, -0.5); }
    big = L.near('marquee', 0, 0, 9.5, 12, { a: front + Math.PI, wide: 0.7, gap: 0.8 });
    for (let i = 0; i < 2 + o.tier; i++) L.near(small(), 0, 0, 8, 15, { a: front + Math.PI, wide: 1.9 });
  } else if (style === 'lane') {
    big = L.put('marquee', Math.sin(front) * 13.5, Math.cos(front) * 13.5, front + Math.PI, 0.6);
    const side = front + Math.PI / 2, n = 2 + o.tier;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = 5.6 + i * 5.2, v = s * rng.range(5.6, 6.6); L.put(rng.pick(['ridge', 'ridge', 'hab', 'dome'] as const), -Math.sin(front) * (u - 7) + Math.sin(side) * v, -Math.cos(front) * (u - 7) + Math.cos(side) * v, side + (s > 0 ? Math.PI : 0) + rng.range(-0.15, 0.15), 0.25); }
  } else {
    big = L.near('marquee', 0, 0, 10, 12.5, { a: front, wide: 0.5, gap: 0.8 });
    for (let i = 0; i < 3 + o.tier; i++) L.near(i === 0 && rng.chance(0.4) ? 'hab' : small(), 0, 0, 7.5, 13.5, {});
    if (style === 'yard') for (let i = 0, n = 13; i < n; i++) {
      // A wall of whatever was to hand, with gaps where it ran out and one on purpose.
      const a = front + Math.PI + ((i + 0.5) / n - 0.5) * 5.5 + Math.PI; if (rng.chance(0.18)) continue;
      L.put('scrapwall', Math.sin(a) * 20.5, Math.cos(a) * 20.5, a + rng.range(-0.12, 0.12), -1.1);
    }
  }
  big ??= L.near('marquee', 0, 0, 10, 20, {}) ?? L.by({ x: 0, z: 0, r: front }, 'marquee', 0, 15);
  const box = L.by(big, 'strongbox', rng.range(-1.6, 1.6), -2.7, rng.range(-0.1, 0.1));
  L.by(big, 'table', rng.pick([-1.7, 1.7]), -0.4, Math.PI / 2 + rng.range(-0.1, 0.1));
  L.by(big, 'bedroll', rng.chance(0.5) ? 0.2 : -0.3, 0.4, rng.range(-0.3, 0.3));
  const crates: Prop[] = [];
  for (let i = 0; i < 2 + o.tier; i++) { const p = L.near('crate', 0, 0, 5, 17, { n: i, turn: rng.range(-3, 3), gap: 0.35 }); if (p) crates.push(p); }
  const tower = o.tier > 1 || rng.chance(0.35) ? L.near('tower', 0, 0, 14, 19, { gap: 0.8, turn: Math.PI }) : null;
  const mast = o.tier > 1 || rng.chance(0.4) ? L.near('mast', 0, 0, 9, 17, { gap: 0.6 }) : null;
  if (mast) L.near('genny', mast.x, mast.z, 1.8, 3.4, { gap: 0.1 });
  if (!o.friendly && rng.chance(o.tier === 1 ? 0.3 : 0.55)) cage = L.near('cage', 0, 0, 8, 16, { gap: 0.6 });
  if (style !== 'ship' && rng.chance(0.65)) L.near('rover', 0, 0, 14, 21, { gap: 1, turn: rng.range(-3, 3) });
  for (const [k, n, lo, hi] of [['stack', 3 + o.tier, 5.5, 18], ['barrels', 2 + rng.int(0, 2), 5, 18], ['sacks', rng.int(1, 3), 4.5, 14], ['barrier', o.friendly ? 1 : 2 + o.tier, 11, 24], ['rack', 1, 5, 12], ['line', rng.int(0, 2), 6, 14], ['lamp', 3, 6, 18], ['bedroll', rng.int(1, 3), 3.4, 5.5]] as const)
    for (let i = 0; i < n; i++) L.near(k, 0, 0, lo, hi, { gap: k === 'stack' ? 0.6 : 0.3, turn: k === 'barrier' ? Math.PI : k === 'stack' ? rng.range(-3, 3) : undefined });
  // People: some at the fire, one or two on their rounds, one who thinks they are in charge.
  const stands: Stand[] = [], n = o.friendly ? 3 + o.tier : 3 + o.tier * 2, at = (x: number, z: number, a: number, rank: GuardRank, y?: number) => void stands.push({ x, z, a, rank, ...(y === undefined ? {} : { y }) });
  const [bx, bz] = outOf(big, 0, 1.6);
  at(bx, bz, big.r, 'captain');
  if (tower) at(tower.x, tower.z, Math.atan2(tower.x, tower.z), 'guard', 4);
  for (let i = 0, a = rng.range(0, 6); stands.length < n; i++) {
    const by = i < 2 + (o.tier > 2 ? 1 : 0), w = a + i * 2.1, d = by ? 2.2 : rng.range(10, 22), x = Math.sin(w) * d, z = Math.cos(w) * d;
    at(x, z, by ? w + Math.PI : w + rng.range(-0.8, 0.8), by ? (i ? 'hand' : 'guard') : o.tier > 1 && i === 3 ? 'heavy' : rng.pick(['guard', 'hand', 'guard'] as const));
  }
  const da = front + Math.PI * 0.75;
  return { ...finish(L.props, stands, R + 3, ground, [...ring(8, 3.6), ...ring(10, 9), ...ring(12, 16.5, 0, 0, 0.5), ...ring(12, 25)]), style, fire, box, crates, mast, cage, ship, drop: o.tier === 3 && !o.friendly ? { x: Math.sin(da) * 33, z: Math.cos(da) * 33, r: da + Math.PI } : null };
}

// ---- Outposts

/** Dead and wanting a repair, lived in, or not itself. */
export type OutpostMood = 'dead' | 'kept' | 'wrong';
export interface Outpost extends Layout {
  mood: OutpostMood; hut: Prop; dish: Prop; crank: Prop; store: Prop; cradle: Prop; breakers: Prop[]; desk: Prop; lockers: Prop[]; crates: Prop[];
  /** Which breaker goes first, second and third. */
  order: number[]; /** Where the dish hears best, as a turn. */ peak: number;
  drones: { x: number; z: number }[];
}
export function planOutpost(o: { seed: number; tier: 1 | 2 | 3; radius?: number }, ground: Ground): Outpost {
  const rng = new Rng(hash32(o.seed, 0x0b75)), R = (o.radius ?? 38) - 3, L = new Lay(rng, R), mood = rng.weighted([['dead', 4], ['kept', 3], ['wrong', 1.2 + o.tier]] as const) as OutpostMood;
  const a = rng.range(0, Math.PI * 2), hut = L.put('hut', 0, 0, a, 0)!;
  const shed = L.near('shed', 0, 0, 9, 12, { a: a + rng.pick([1.4, -1.4, 2.4, -2.4]), wide: 0.4, gap: 1.2 })!;
  const dish = L.near('dish', 0, 0, 10, 15, { a: a + rng.range(-0.9, 0.9), wide: 0.3, gap: 1.4 }) ?? L.by(hut, 'dish', 0, 14);
  const crank = L.by(dish, 'crank', 0, 2.3), cradle = L.by(shed, 'cradle', -0.9, -0.95), store = L.near('store', 0, 0, 13, 22, { gap: 0.8 }) ?? L.by(hut, 'store', 12, 6);
  const breakers = [-0.85, 0, 0.85].map((u, i) => L.by(hut, 'breaker', -2.75, u - 0.4, Math.PI / 2, i));
  const desk = L.by(hut, 'desk', 1.4, -3.4), lockers = [L.by(hut, 'locker', 2.75, 0.4, -Math.PI / 2, 0), L.by(hut, 'locker', 2.75, 1.4, -Math.PI / 2, 1)];
  L.by(hut, 'bedroll', 2.4, 2.9, 0.03);
  L.near('antenna', 0, 0, 8, 17, { gap: 1.2 });
  // Panels in rows, all the same way, because somebody was proud of them.
  const pa = rng.range(0, 6), rows = 1 + rng.int(1, 2), far = a + Math.PI + rng.range(-0.6, 0.6), cx = Math.sin(far) * 17, cz = Math.cos(far) * 17;
  for (let i = 0; i < rows; i++) for (let j = -1; j <= 1; j++) { const [x, z] = outOf({ x: cx, z: cz, r: pa }, j * 5, (i - (rows - 1) / 2) * 4.4); L.put('panel', x, z, pa, -0.4); }
  if (rng.chance(0.7)) L.near('tank', 0, 0, 9, 18, { gap: 0.8 });
  L.near('vane', 0, 0, 7, 14, { gap: 0.4 });
  if (rng.chance(0.4)) L.near('rover', 0, 0, 12, 20, { gap: 1, turn: rng.range(-3, 3) });
  const crates: Prop[] = [];
  for (let i = 0; i < 1 + o.tier; i++) { const p = L.near('crate', 0, 0, 7, 18, { n: i, turn: rng.range(-3, 3), gap: 0.4 }); if (p) crates.push(p); }
  for (const [k, n] of [['stack', 2], ['barrels', 1 + rng.int(0, 1)], ['lamp', 3], ['barrier', 2]] as const) for (let i = 0; i < n; i++) L.near(k, 0, 0, 6, 20, { gap: 0.5 });
  const order = [0, 1, 2]; for (let i = 2; i > 0; i--) { const j = rng.int(0, i); [order[i], order[j]] = [order[j]!, order[i]!]; }
  const [hx, hz] = outOf(hut, 0.4, 0.6);
  return { ...finish(L.props, [], R + 3, ground, [[hx, hz], ...ring(8, 8), ...ring(10, 15)]), mood, hut, dish, crank, store, cradle, breakers, desk, lockers, crates, order, peak: rng.range(0.9, 5.2), drones: ring(1 + o.tier, 7, 0, 0, rng.next()).map(([x, z]) => ({ x, z })) };
}

// ---- Pods

export type PodCase = 'alive' | 'empty' | 'drop' | 'trap';
export interface Pod extends Layout { what: PodCase; pod: Post; lean: number; /** Which way it came in. */ from: number; /** Where the footprints go, if there are any. */ trail: { x: number; z: number }[]; camp: { x: number; z: number; r: number } | null; drop: { x: number; z: number; r: number } }
export function planPod(o: { seed: number; tier: 1 | 2 | 3; name?: string }, ground: Ground): Pod {
  const rng = new Rng(hash32(o.seed, 0x90d5)), what = (o.name === 'Supply drop' ? rng.weighted([['drop', 4], ['trap', 1]] as const) : rng.weighted([['alive', 3.2], ['empty', 3], ['trap', 1.6]] as const)) as PodCase, from = rng.range(0, Math.PI * 2);
  const pod = { x: 0, z: 0, r: from }, S = new Solids(), g = ground(0, 0), props: Prop[] = [];
  S.box({ x: 0, z: 0, r: from, hx: 1.15, hz: 1.15, y0: g - 2, y1: g + 2.7 });
  const trail: Pod['trail'] = [];
  let camp: Pod['camp'] = null;
  if (what === 'empty') {
    // Somebody walked away from this, not quite in a straight line, and got as far as they got.
    let a = from + rng.range(1.6, 4.6), x = Math.sin(a) * 1.6, z = Math.cos(a) * 1.6;
    for (let i = 0, n = rng.int(58, 84); i < n; i++) { a += rng.range(-0.09, 0.09); x += Math.sin(a) * 0.72; z += Math.cos(a) * 0.72; trail.push({ x, z }); }
    camp = { x: x + Math.sin(a) * 2.4, z: z + Math.cos(a) * 2.4, r: a + Math.PI };
    for (const [k, u, v] of [['lean', 0, -0.6], ['bedroll', 0.3, 0.9], ['crate', 1.6, 0.7]] as const) { const [px, pz] = outOf(camp, u, v), p: Prop = { k, x: px, z: pz, r: camp.r, n: 0, seed: rng.seed() }; props.push(p); solidify(S, p, ground); }
  }
  const da = rng.range(0, 6.28);
  return { props, stands: [], solids: S, cover: hides(S, 100, ground), nodes: [], what, pod, lean: rng.range(0.08, 0.34), from, trail, camp, drop: { x: Math.sin(da) * 34, z: Math.cos(da) * 34, r: da + Math.PI } };
}
