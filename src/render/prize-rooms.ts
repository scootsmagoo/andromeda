import * as THREE from 'three';
import { RAIL, UPPER, type Piece, type Plan, type Room, type RoomKind, type Side } from './prize-plan';

/** What stands in each sort of room. Everything asks for its place and goes without if there is none, so doors and lanes stay clear. */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SIDES: readonly Side[] = ['n', 's', 'e', 'w'];
type Opt = NonNullable<Parameters<Plan['put']>[8]>;

export class Fit {
  readonly cx: number;
  readonly cz: number;
  readonly W: number;
  readonly D: number;
  constructor(readonly p: Plan, readonly r: Room) { this.cx = (r.x0 + r.x1) / 2; this.cz = (r.z0 + r.z1) / 2; this.W = r.x1 - r.x0; this.D = r.z1 - r.z0; }
  get rng() { return this.p.rng; }
  span(s: Side): [number, number] { return s === 'e' || s === 'w' ? [this.r.z0, this.r.z1] : [this.r.x0, this.r.x1]; }
  /** Against a wall, wherever there is room, sides tried in the order given. */
  along(t: string, w: number, d: number, h: number, sides: readonly Side[] = SIDES, o: Opt = {}): Piece | null {
    for (const s of sides) {
      const [a, b] = this.span(s), n = Math.max(1, Math.floor((b - a - w) / 0.35)), at = this.rng.int(0, n);
      for (let i = 0; i <= n; i++) { const u = a + w / 2 + 0.03 + ((b - a - w - 0.06) * ((at + i) % (n + 1))) / n, q = this.p.wall(this.r, s, u, t, w, d, h, o); if (q) return q; }
    }
    return null;
  }
  crate(kind: 'cargo' | 'locker' | 'safe' | 'arms', sides: readonly Side[] = SIDES): boolean {
    const w = { cargo: 1.3, locker: 0.8, safe: 0.75, arms: 1.5 }[kind];
    for (const s of sides) {
      const [a, b] = this.span(s), n = Math.max(1, Math.floor((b - a - w) / 0.4)), at = this.rng.int(0, n);
      for (let i = 0; i <= n; i++) { const u = a + w / 2 + 0.03 + ((b - a - w - 0.06) * ((at + i) % (n + 1))) / n; if (this.p.crate(this.r, kind, u, u, 0, s)) return true; }
    }
    return false;
  }
  put(t: string, x: number, z: number, w: number, d: number, h: number, q = 0, o: Opt = {}) { return this.p.put(this.r, t, x, z, w, d, h, q, o); }
  table(x: number, z: number, w: number, q = 0) { return this.put('table', x, z, w, 1.7, 0.78, q, { boxes: [[-w / 2, w / 2, 0, 0.78, -0.38, 0.38], [-w / 2 + 0.1, w / 2 - 0.1, 0, 0.46, -0.83, -0.52], [-w / 2 + 0.1, w / 2 - 0.1, 0, 0.46, 0.52, 0.83]] }); }
  shuffled<T>(a: readonly T[]): T[] { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = this.rng.int(0, i); [o[i], o[j]] = [o[j]!, o[i]!]; } return o; }
}

function cockpit(f: Fit) {
  const { p, r, cx, W } = f, z = r.z0;
  f.put('dash', cx, z + 0.42, W - 0.04, 0.8, 0.95, 0, { must: true });
  f.put('seat', cx, z + 1.72, 0.72, 0.75, 1.35, 2, { must: true, see: false });
  p.seat = { pos: V(cx, r.y, z + 2.62), face: V(0, 0, -1), eye: V(cx, r.y + 1.3, z + 1.55) };
  p.keep(cx - 0.6, cx + 0.6, z + 2.1, z + 3.2, r.y);
  for (const [s, k] of [['w', -1], ['e', 1]] as const) {
    p.wall(r, s, z + 1.95, 'console', 1.7, 0.62, 0.92);
    if (W > 5) f.put('seat', cx + k * (W / 2 - 1.3), z + 2, 0.66, 0.7, 1.3, k > 0 ? 1 : 3, { see: false });
  }
  if (f.D > 5.5) for (const k of f.shuffled([-1, 1])) if (f.put('counter', cx + k * (W / 2 - 1.05), z + 4.1, 1.5, 0.5, 1.12, 0)) break;
  f.crate(p.cls === 'shuttle' ? 'locker' : 'safe', f.rng.chance(0.5) ? ['w', 'e', 's'] : ['e', 'w', 's']);
  f.along('locker', 0.8, 0.5, 1.95, ['s', 'e', 'w']);
}

function bridge(f: Fit) {
  const { p, r, cx } = f, z = r.z0;
  f.put('dais', cx, z + 6.9, 5.6, 5, 0.4, 0, { must: true, boxes: [[-2.8, 2.8, 0, 0.2, -2.5, 2.5], [-2.4, 2.4, 0, 0.4, -2.1, 2.1]] });
  f.put('seat', cx, z + 6.1, 0.9, 0.85, 1.45, 2, { must: true, see: false, y: 0.4 });
  p.seat = { pos: V(cx, 0.4, z + 7.1), face: V(0, 0, -1), eye: V(cx, 1.78, z + 5.9) };
  p.keep(cx - 0.7, cx + 0.7, z + 6.5, z + 9.4, 0.4);
  for (const k of [-1, 1]) f.put('stand', cx + k * 1.45, z + 5.3, 0.7, 0.5, 0.95, k > 0 ? 3 : 1, { y: 0.4, must: true });
  for (const x of [-6.6, -2.3, 2.3, 6.6]) f.put('desk', cx + x, z + 1.75, 2.7, 0.75, 1.15, 0, { front: 0.9 });
  for (const x of [-6, 6]) f.put('desk', cx + x, z + 5.2, 3, 0.75, 1.15, 0, { front: 0.9 });
  for (const s of ['w', 'e'] as const) { p.wall(r, s, z + 8.8, 'desk', 2.6, 0.75, 1.15, { front: 0.9 }); p.wall(r, s, z + 11.6, 'bank', 2.2, 0.6, 2.1); }
  f.put('holo', cx + 5.9, z + 9.8, 1.9, 1.9, 0.95); f.put('planter', cx - 5.7, z + 9.9, 2.2, 0.7, 0.95);
  f.crate('safe', ['s', 'e', 'w']); f.crate('locker', ['s', 'w']); f.along('bank', 2, 0.6, 2.1, ['s']);
}

/** Two galleries, a crossing, and stairs at opposite corners: the way round whoever is waiting between the containers. */
export function gallery(f: Fit, gaps: readonly number[]) {
  const { p, r } = f, w = 1.45, run = 0.5, n = 9, rise = UPPER / n, L = n * run, y = UPPER;
  const slab = (x0: number, x1: number, z0: number, z1: number) => f.put('walkway', (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.15, 0, { must: true, y: y - 0.15 });
  const rail = (x0: number, x1: number, z0: number, z1: number) => { if (Math.max(x1 - x0, z1 - z0) > 0.3) f.put('rail', (x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.08, x1 - x0), Math.max(0.08, z1 - z0), RAIL, 0, { must: true, see: false, y }); };
  const over = gaps.filter((g) => g > r.z0 + L + 2 && g < r.z1 - L - 2), cross = over.length ? f.rng.pick(over) : f.cz;
  for (const s of [-1, 1]) {
    // Port stairs climb aft from the forward corner; starboard stairs climb forward from the after one.
    const x = s < 0 ? r.x0 + w / 2 : r.x1 - w / 2, foot = s < 0 ? r.z0 + 1.5 : r.z1 - 1.5, dir = -s, top = foot + dir * L, end = s < 0 ? r.z1 : r.z0, inner = x - (s * w) / 2;
    f.put('stairs', x, foot + (dir * L) / 2, w, L, y, s < 0 ? 0 : 2, { must: true, boxes: Array.from({ length: n }, (_, i) => [-w / 2, w / 2, 0, (i + 1) * rise, -L / 2 + i * run, L / 2] as const) });
    f.put('stair-rail', inner + s * 0.04, foot + (dir * L) / 2, 0.08, L, y + RAIL, s < 0 ? 0 : 2, { must: true, see: false });
    slab(x - w / 2, x + w / 2, Math.min(top, end), Math.max(top, end));
    const a = Math.min(top, end), b = Math.max(top, end);
    rail(inner - 0.04, inner + 0.04, a, cross - 0.72); rail(inner - 0.04, inner + 0.04, cross + 0.72, b);
    p.ways.push(V(x, 0, foot - dir * 0.75), V(x, y, top + dir * 0.55));
    p.keep(x - w / 2 - 1, x + w / 2 + 1, foot - dir * 1.5, foot);
  }
  const a = r.x0 + w, b = r.x1 - w;
  slab(a, b, cross - 0.72, cross + 0.72); rail(a, b, cross - 0.76, cross - 0.68); rail(a, b, cross + 0.68, cross + 0.76);
}

function hold(f: Fit) {
  const { p, r, rng, cx } = f, bay = 4.8, lane = 1.8, z0 = r.z0 + 2.3, rows = Math.max(1, Math.floor((r.z1 - 2 - z0 + lane) / (bay + lane))), slack = (r.z1 - 2 - z0 - rows * (bay + lane) + lane) / Math.max(1, rows);
  const mid = (i: number) => z0 + i * (bay + lane + slack) + bay / 2 + slack / 2;
  if (r.upper) gallery(f, Array.from({ length: Math.max(0, rows - 1) }, (_, i) => (mid(i) + mid(i + 1)) / 2));
  if (p.pirate) f.crate('arms', f.shuffled(SIDES));
  const box = (x: number, z: number, l: number, y = 0) => f.put('container', x, z, 2.4, l, 2.5, rng.chance(0.5) ? 2 : 0, { y });
  if (f.W > 12) {
    const xs = [-4.1, 0, 4.1];
    for (let i = 0; i < rows; i++) for (const x of xs) {
      const z = mid(i), u = rng.next(), X = cx + x;
      if (u < 0.36) { box(X, z, bay); if (r.h > 5.6 && rng.chance(0.45)) box(X, z, bay, 2.5); }
      else if (u < 0.56) { const s = rng.pick([-1, 1]); box(X, z + s * 1.25, 2.3); f.put('crates', X, z - s * 1.4, 1.9, 1.2, 1.15); if (rng.chance(0.4)) box(X, z + s * 1.25, 2.3, 2.5); }
      else if (u < 0.74) { f.put('crates', X - 0.3, z - 1.2, 1.7, 1.3, 1.2, rng.int(0, 3)); f.put('pallet', X + 0.2, z + 1.1, 1.8, 1.4, 1.35, rng.int(0, 1)); }
      else if (u < 0.86) { f.put('pallet', X, z - 1, 1.8, 1.4, 1.35); f.put('drums', X, z + 1.2, 1.5, 1.3, 1.05); }
      else f.put('loader', X, z, 1.6, 3, 2.1, rng.pick([0, 2]));
    }
  } else {
    // A small hold: cargo down one side and in the middle, a lane left round it.
    const s = rng.pick([-1, 1]);
    f.put('pallet', cx - s * 0.2, f.cz - 0.4, 1.6, 1.4, 1.3); f.put('crates', cx + s * (f.W / 2 - 1), r.z0 + 2.4, 1.6, 1.3, 1.2, 1); f.put('container', cx + s * (f.W / 2 - 1.05), f.cz + 1.2, 2, 2.4, 2.3, 0);
    f.put('drums', cx - s * (f.W / 2 - 0.8), r.z1 - 1.3, 1.4, 1.2, 1.05);
  }
  const small = f.W < 12;
  for (let i = 0, n = small ? 2 : 3; i < n; i++) f.crate('cargo', f.shuffled(SIDES));
  if (!small && !p.pirate) f.crate('locker', f.shuffled(SIDES));
  if (!small) { f.along('workbench', 2.2, 0.75, 1.0, f.shuffled(['e', 'w'] as const)); f.along('drums', 1.4, 1.2, 1.05, f.shuffled(SIDES)); f.along('crates', 1.6, 1.1, 1.15, f.shuffled(['e', 'w'] as const)); f.along('crates', 1.6, 1.1, 1.15, f.shuffled(['e', 'w'] as const)); f.along('locker', 1.6, 0.5, 1.95, ['s', 'n']); }
}

function ore(f: Fit) {
  const { p, r, rng, cx } = f, a = r.z0 + 2.6, b = r.z1 - 2.4, n = Math.max(2, Math.round((b - a) / 6.4)), pitch = (b - a) / n;
  gallery(f, Array.from({ length: n - 1 }, (_, i) => a + (i + 1) * pitch));
  if (p.pirate) f.crate('arms', f.shuffled(['e', 'w', 's'] as const)); else f.crate('locker', f.shuffled(['e', 'w', 's'] as const));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const z = a + (i + 0.5) * pitch, l = pitch - 1.9;
    if (rng.chance(0.16)) f.put('crusher', cx + s * 3.9, z, 2.8, 3, 3.6); else f.put('hopper', cx + s * 3.9, z, 3.6, l, 1.25);
  }
  for (let i = 0; i < n; i++) f.put(rng.chance(0.5) ? 'cart' : 'crates', cx + rng.range(-0.3, 0.3), a + (i + 0.5) * pitch + rng.range(-0.8, 0.8), 1.3, 1.9, 1.15);
  for (let i = 0; i < 2; i++) f.crate('cargo', f.shuffled(['e', 'w', 's'] as const));
  f.along('drums', 1.4, 1.2, 1.05, ['s', 'e', 'w']); f.along('workbench', 2.2, 0.75, 1, ['e', 'w']);
}

function engine(f: Fit) {
  const { r, rng, cx, cz, W, D } = f, big = W > 10, c = big ? 2.6 : 1.5;
  if (W * D < 32) f.put('core', cx, r.z1 - 0.95, 1.7, 1.7, r.h, 2, { must: true });
  else f.put('core', cx, cz + (big ? 0.4 : 0.6), c, c, r.h, 2);
  if (big) for (const s of [-1, 1]) { f.put('turbine', cx + s * (W / 2 - 1.25), cz + rng.range(-0.4, 0.8), 1.9, 3.6, 2.2, 0); f.put('gen', cx + s * 3.1, cz - 2.2, 1.6, 1, 1.15); f.put('gen', cx + s * 2.9, cz + 2.7, 1, 1.5, 1.15, 1); }
  if (W > 18) for (const s of [-1, 1]) f.put('turbine', cx + s * 5.6, cz + 0.4, 1.9, 3.6, 2.2, 0);
  f.along('console', big ? 2.2 : 1.4, 0.62, 1.0, ['s', 'e', 'w', 'n'], { front: 0.8 });
  f.along('gen', 1.4, 0.8, 1.1, f.shuffled(['e', 'w'] as const));
  if (big) { f.along('workbench', 2, 0.75, 1, ['s', 'n', 'e']); f.along('drums', 1.3, 1.1, 1.05, f.shuffled(SIDES)); f.crate('locker', f.shuffled(SIDES)); f.along('gen', 1.5, 0.9, 1.1, ['s']); }
  f.along('locker', 0.8, 0.5, 1.95, f.shuffled(SIDES)); f.along('drums', 1.1, 0.9, 1.05, f.shuffled(SIDES)); f.along('crates', 1.1, 0.7, 1.1, f.shuffled(SIDES)); if (big) f.along('bank', 1.8, 0.6, 2.1, f.shuffled(SIDES));
}

function galley(f: Fit) {
  const { r, rng, cx, cz, W, D, p } = f, long: readonly Side[] = D > W ? ['e', 'w'] : ['s', 'n'], out = f.shuffled(long);
  const c = f.along('kitchen', Math.min(3.2, Math.max(W, D) * 0.45), 0.65, 0.95, [...out, ...SIDES]);
  f.along('fridge', 0.85, 0.65, 2, c ? [SIDES[[0, 3, 1, 2][c.q]!]!, ...SIDES] : SIDES);
  const q = D > W ? 1 : 0;
  if (W * D > 90) for (const u of [-0.25, 0.25]) for (const v of [-0.24, 0.24]) f.table(cx + W * u * 0.9, cz + D * v, 2.4, 0);
  else for (const o of W * D > 50 ? [-1.9, 1.9] : f.shuffled([-0.8, 0, 0.8])) if (f.table(cx + (q ? 0 : o), cz + (q ? o : 0), Math.max(W, D) > 7 ? 2.2 : 1.6, q) && W * D <= 50) break;
  if (W > 5 && D > 6) f.put('counter', cx + rng.pick([-1, 1]) * 0.8, rng.chance(0.5) ? r.z0 + 2.1 : r.z1 - 2.1, 2, 0.6, 1.1);
  f.crate(p.cls === 'courier' ? 'locker' : 'cargo', f.shuffled(SIDES));
  f.along('planter', 1.2, 0.4, 0.95); f.along('locker', 0.8, 0.5, 1.95); if (W * D > 40) { f.along('sofa', 2, 0.8, 0.9, f.shuffled(SIDES)); f.along('shelf', 1.6, 0.45, 2.1, f.shuffled(SIDES)); f.along('drums', 1, 0.9, 0.95, f.shuffled(SIDES)); }
}

function bunks(f: Fit) {
  const { rng, W, D, cx, cz } = f, area = W * D, n = area < 14 ? 1 : area < 32 ? 2 : area < 50 ? 4 : 6, long: Side[] = D > W ? ['e', 'w'] : ['n', 's'];
  for (let i = 0; i < n; i++) f.along('bunk', 2.05, 0.95, 1.95, i % 2 ? [long[1]!, long[0]!] : [long[0]!, long[1]!]);
  if (area > 30) f.put('counter', cx, cz + rng.range(-0.6, 0.6), 1.6, 0.6, 1.1, D > W ? 0 : 1);
  f.crate('locker', f.shuffled(SIDES)); f.along('locker', area > 24 ? 1.6 : 0.8, 0.5, 1.95, f.shuffled(SIDES)); f.along('desk', 1.1, 0.7, 1.1, f.shuffled(SIDES), { front: 0.7 });
  if (area > 30) { f.crate('locker', f.shuffled(SIDES)); f.along('sofa', 1.8, 0.75, 0.9, f.shuffled(SIDES)); f.along('shelf', 1.3, 0.45, 2.1, f.shuffled(SIDES)); f.along('planter', 1, 0.4, 0.95); }
}

function corridor(f: Fit) {
  const { r, rng, W, D } = f, z = D >= W, L = z ? D : W, a = z ? r.z0 : r.x0;
  if (L < 7) { if (L > 5) f.along('crates', 0.9, 0.6, 1.1, f.shuffled(z ? ['e', 'w'] : ['n', 's'])); return; }
  // Ribs that stand out from alternate walls: somewhere to be when the other end is shooting.
  const n = Math.floor(L / 4.4), sides: readonly Side[] = z ? ['w', 'e'] : ['n', 's'];
  for (let i = 0; i < n; i++) f.p.wall(r, sides[i % 2]!, a + ((i + 0.6) * L) / n + rng.range(-0.4, 0.4), 'post', 0.5, 0.55, r.h);
  f.crate('cargo', f.shuffled(sides)); f.along('crates', 1.3, 0.75, 1.15, f.shuffled(sides)); f.along('locker', 0.8, 0.45, 1.95, f.shuffled(sides));
  if (L > 20) { f.along('crates', 1.3, 0.75, 1.15, f.shuffled(sides)); f.along('planter', 1.5, 0.5, 0.95, f.shuffled(sides)); f.along('planter', 1.5, 0.5, 0.95, f.shuffled(sides)); }
}

const FURNISH: Record<RoomKind, (f: Fit) => void> = {
  airlock(f) { f.p.keep(f.cx - 0.8, f.cx + 0.6, f.cz - 0.6, f.cz + 0.6); f.along('suits', 1.6, 0.4, 2, ['n', 's']); f.along('bench', 1.4, 0.4, 0.46, ['s', 'n']); },
  cabin(f) {
    f.along('kitchen', 1.7, 0.6, 0.95, f.shuffled(['e', 'w'] as const)); f.table(f.cx + f.rng.pick([-0.7, 0.7]), f.cz + f.rng.range(-0.5, 1), 1.4, 1); f.crate('cargo', f.shuffled(SIDES)); if (f.p.pirate) f.crate('arms', f.shuffled(SIDES));
    f.along('crates', 1.2, 0.8, 1.15, f.shuffled(SIDES)); f.along('bench', 1.6, 0.45, 0.46, f.shuffled(['e', 'w'] as const)); f.along('locker', 0.8, 0.5, 1.95); f.crate('locker', f.shuffled(SIDES));
  },
  corridor, hold, ore, galley, bunks, engine, cockpit, bridge,
  armoury(f) {
    f.crate('arms', f.shuffled(SIDES)); f.crate('arms', f.shuffled(SIDES)); f.put('workbench', f.cx, f.cz, 2, 0.8, 1.02, f.D > f.W ? 0 : 1);
    for (let i = 0; i < 4; i++) f.along('rack', 1.5, 0.35, 2, f.shuffled(SIDES)); f.along('locker', 0.8, 0.5, 1.95); f.along('crates', 1.2, 0.8, 1.1, f.shuffled(SIDES)); if (f.p.cls === 'capital') f.crate('arms', f.shuffled(SIDES));
  },
  stores(f) {
    const z = f.D > f.W, n = Math.floor(((z ? f.D : f.W) - 2.6) / 1.9);
    for (let i = 0; i < n; i++) { const u = (z ? f.r.z0 : f.r.x0) + 1.7 + i * 1.9; f.put('shelf', z ? f.cx + 0.6 : u, z ? u : f.cz, 1.8, 0.6, 2.1, z ? 0 : 1); }
    f.along('shelf', 1.8, 0.5, 2.1, f.shuffled(SIDES)); f.crate(f.p.cls === 'gunship' ? 'arms' : 'cargo', f.shuffled(SIDES)); f.along('drums', 1.2, 1, 1.05, f.shuffled(SIDES)); f.along('crates', 1.2, 0.8, 1.1, f.shuffled(SIDES)); for (let i = 0; i < 3; i++) f.along(i ? 'shelf' : 'crates', 1.4, i ? 0.5 : 0.8, i ? 2.1 : 1.15, f.shuffled(SIDES));
  },
  ops(f) {
    f.put('holo', f.cx, f.cz + (f.D > 8 ? 0.8 : 0), 1.8, 1.8, 0.95); if (f.D > 7.5) f.put('counter', f.cx, f.cz - 2.4, 2.2, 0.6, 1.1);
    for (let i = 0; i < 3; i++) f.along('desk', 1.7, 0.75, 1.15, f.shuffled(SIDES), { front: 0.85 }); f.along('bank', 1.8, 0.6, 2.1, f.shuffled(SIDES)); f.crate('locker', f.shuffled(SIDES)); f.along('bank', 1.4, 0.6, 2.1, f.shuffled(SIDES));
  },
  medbay(f) { f.along('bed', 2.05, 0.95, 0.95, ['w', 'e', 's']); f.along('bed', 2.05, 0.95, 0.95, ['s', 'w', 'n']); f.put('counter', f.cx + 0.6, f.cz, 1.8, 0.6, 1.1, 1); f.crate('locker', f.shuffled(SIDES)); f.along('fridge', 0.85, 0.65, 2); f.along('desk', 1.4, 0.75, 1.15, SIDES, { front: 0.8 }); f.along('shelf', 1.4, 0.45, 2.1); },
  office(f) { f.crate('safe', f.shuffled(SIDES)); f.along('desk', 1.5, 0.75, 1.15, f.shuffled(SIDES), { front: 0.8 }); f.along('shelf', 1.4, 0.45, 2.1, f.shuffled(SIDES)); f.along('planter', 1, 0.4, 0.95); f.along('locker', 0.8, 0.5, 1.95); },
  quarters(f) { f.crate('safe', f.shuffled(SIDES)); f.along('bed', 2.1, 1.3, 0.62, ['w', 'n']); f.put('desk', f.cx + 0.6, f.cz, 1.9, 0.8, 1.1, 1, { front: 0.9 }); f.crate('arms', f.shuffled(SIDES)); f.along('sofa', 2, 0.8, 0.9, ['s', 'n', 'e']); f.along('shelf', 1.8, 0.45, 2.1, f.shuffled(SIDES)); f.along('planter', 1.2, 0.4, 0.95); f.along('locker', 1.6, 0.5, 1.95, f.shuffled(SIDES)); },
  lobby(f) {
    const wide = f.W > f.D * 1.8;
    if (wide) { for (const u of [-0.3, 0.02, 0.32]) f.put(u ? 'planter' : 'counter', f.cx + f.W * u, f.cz, 1.8, 0.65, 1.05, 1); } else { f.put('counter', f.cx + 1, f.cz - 0.6, 2.6, 0.8, 1.1, 1); f.put('planter', f.cx - 1.6, f.r.z1 - 2.6, 1.8, 0.6, 1.0, 0); f.put('planter', f.cx - 1.6, f.r.z0 + 2, 1.8, 0.6, 1.0, 0); }
    f.along('sofa', 2, 0.8, 0.9, f.shuffled(SIDES)); f.along('sofa', 2, 0.8, 0.9, f.shuffled(SIDES)); f.crate('cargo', f.shuffled(SIDES)); f.along('bank', 1.6, 0.5, 2.1, f.shuffled(SIDES));
  },
};

/** Small things left about along the walls, low enough to step over. */
const LITTER: Partial<Record<RoomKind, number>> = { hold: 14, ore: 12, engine: 9, corridor: 5, stores: 5, armoury: 4, cabin: 4, galley: 3, bunks: 6, quarters: 4, lobby: 3 };

export function furnish(p: Plan, r: Room) {
  const f = new Fit(p, r);
  FURNISH[r.kind](f);
  for (let i = 0; i < (LITTER[r.kind] ?? 2); i++) f.along(r.kind === 'bunks' ? f.rng.pick(['bag', 'boots', 'bag']) : f.rng.pick(['bag', 'coil', 'toolbox', 'cans']), 0.55, 0.4, 0.34, f.shuffled(SIDES), { ghost: true });
  if (['cabin', 'galley', 'bunks', 'quarters', 'office', 'lobby', 'bridge'].includes(r.kind)) p.pieces.push({ t: 'rug', room: r, x: f.cx, y: r.y, z: f.cz + (r.kind === 'bridge' ? 5 : 0), q: 0, w: Math.min(f.W * 0.62, 6), d: Math.min(f.D * 0.58, 6), h: 0.01, s: f.rng.seed(), solids: [], must: true, keep: [] });
}
