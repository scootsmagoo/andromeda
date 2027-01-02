import { BUILD, REACH, type BuildKind, type Built, type Colony, type HouseKind } from './colony';

/** Shapes of what gets built: walls to walk into, floors to stand on, and ground that will take them. Doors face +Z. */

export interface Wall { x0: number; x1: number; z0: number; z1: number; /** Above the building's own floor. */ y0: number; y1: number }
export interface Shape {
  /** Half sizes of the ground it covers. `round` keeps to a circle. */
  hw: number; hd: number; round?: boolean;
  /** Top of it, above its floor. */
  h: number;
  walls: Wall[];
  /** Indoors: under a ceiling. */
  room?: { x0: number; x1: number; z0: number; z1: number; lid: number };
  /** Stands above the ground on a base with a ramp to its door. Otherwise it follows the ground. */
  base: boolean; ramp: number;
  /** Most the ground may rise across it. */
  rise: number;
  /** Where people stand about in it, and which way they look: [x, z, dx, dz]. */
  spots: [number, number, number, number][];
}
const w = (x0: number, x1: number, z0: number, z1: number, y1: number, y0 = 0): Wall => ({ x0, x1, z0, z1, y0, y1 });
/** Four walls with a doorway `door` wide in the front one. */
const shed = (hw: number, hd: number, h: number, door: number, t = 0.3): Wall[] => [w(-hw, hw, -hd, -hd + t, h), w(-hw, -hw + t, -hd, hd, h), w(hw - t, hw, -hd, hd, h), w(-hw, -door / 2, hd - t, hd, h), w(door / 2, hw, hd - t, hd, h), w(-door / 2, door / 2, hd - t, hd, h, 2.5)];
const solid = (hw: number, hd: number, h: number, o: Partial<Shape> = {}): Shape => ({ hw, hd, h, walls: [w(-hw, hw, -hd, hd, h)], base: true, ramp: 0, rise: 2.2, spots: [], ...o });
const hall = (hw: number, hd: number, h: number, lid: number, inside: Wall[], spots: Shape['spots'], door = 2): Shape => ({ hw, hd, h, walls: [...shed(hw, hd, h, door), ...inside], room: { x0: -hw + 0.3, x1: hw - 0.3, z0: -hd + 0.3, z1: hd - 0.3, lid }, base: true, ramp: door + 0.4, rise: 2.2, spots });

export const SHAPE: Record<HouseKind, Shape> = {
  post: hall(4.4, 3.6, 3.9, 3.1, [w(-4.1, -2.9, -3.3, -0.4, 1.9), w(1.2, 4.1, -3.3, -2.5, 1.05)], [[2.4, -1.9, 0, 1], [-1.6, 1.6, 0.6, -0.8]]),
  pad: { hw: 14, hd: 14, round: true, h: 0, walls: [], base: true, ramp: 4, rise: 5, spots: [[-12, 5, 0.9, -0.4]] },
  home: hall(5.4, 3.7, 3.7, 3, [w(-5.1, -3, -3.4, -0.6, 1.8), w(3, 5.1, -3.4, -0.6, 1.8), w(-1.1, 1.1, -3.4, -2.6, 1), w(1.95, 2.45, -3.15, -2.65, 1.2)], [[0, -1.8, 0, 1], [4, 1.8, -1, -0.3], [-3.9, 1.6, 1, 0.1]]),
  solar: { hw: 6, hd: 4.2, h: 2.6, walls: [-4, 0, 4].flatMap((x) => [w(x - 0.3, x + 0.3, -0.3, 0.3, 2), w(x - 1.7, x + 1.7, 0.5, 1.9, 1.7), w(x - 1.7, x + 1.7, 1.9, 3.15, 1.1)]), base: false, ramp: 0, rise: 3.2, spots: [] },
  farm: hall(4.6, 9, 4.6, 3.4, [w(-4.1, -1.5, -8.2, 7.2, 0.95), w(1.5, 4.1, -8.2, 7.2, 0.95)], [[0, -6.5, 0.9, 0.1], [0, -1, -0.9, 0.2], [0, 4, 0.9, 0]]),
  mine: solid(4.6, 4.6, 6, { walls: [w(-4.6, 4.6, -4.6, 2.2, 3.2), w(2.4, 4.6, 2.2, 4.6, 1.6)], spots: [[-2.6, 3.6, 0.4, -0.9], [0.6, 3.5, 0, -1]] }),
  store: solid(5, 6.4, 5, { walls: [w(-5, 5, -6.4, 4.6, 5)], spots: [[-3.2, 5.6, 0.9, 0.3]] }),
  canteen: hall(6.4, 5, 4, 3.3, [w(-6.1, 6.1, -4.7, -4.1, 2.2), w(-5, 3.6, -2.9, -2.1, 1.05), ...[-3.6, 3.6].flatMap((x) => [w(x - 0.75, x + 0.75, 0.5, 2, 0.76)])], [[-2, -3.5, 0, 1], [1.2, -3.5, 0, 1], [-3.6, -1.5, 0, -1], [0.4, -1.5, 0.1, -1], [-5, 1.3, 1, 0], [-2.2, 1.3, -1, 0], [2.2, 1.3, 1, 0], [5, 1.3, -1, 0], [3.6, 2.7, 0, -1]], 2.6),
  market: { hw: 3.2, hd: 3.2, h: 3.6, walls: [w(-2.72, 2.72, -2.45, 0.2, 3.4)], base: true, ramp: 4.6, rise: 1.6, spots: [] },
  garden: { hw: 5, hd: 5, h: 0, walls: [w(-3.4, -2.4, -3.4, -2.4, 3), w(2.4, 3.4, -3.4, -2.4, 3), w(-3.4, -2.4, 2.4, 3.4, 3), w(-1, 1, -4.1, -3.5, 0.5)], base: true, ramp: 4, rise: 1.8, spots: [[0, -2.7, 0, 1], [2.6, 1.8, -0.8, -0.5]] },
  lamp: { hw: 0.4, hd: 0.4, h: 4.6, walls: [w(-0.16, 0.16, -0.16, 0.16, 4)], base: false, ramp: 0, rise: 1.2, spots: [] },
  turret: solid(2.2, 2.2, 4.2),
  works: solid(6, 5, 5.4, { walls: [w(-6, 6, -5, 3.2, 5.4)], spots: [[-3.5, 4.2, 0.2, 1], [2, 4.2, -1, 0.3]] }),
  reactor: solid(5, 5, 7.5, { round: true, walls: [w(-4, 4, -1.9, 1.9, 6), w(-1.9, 1.9, -4, 4, 6), w(-3.1, 3.1, -3.1, 3.1, 6)] }),
  lab: hall(5.6, 4.6, 4.4, 3.3, [w(-5.3, 5.3, -4.3, -3.4, 1), w(-2.2, 2.2, -1, 0.4, 0.95)], [[-3.4, -2.6, 0, -1], [3, -2.6, 0, -1], [0, 1.3, 0, -1]]),
  statue: { hw: 1.8, hd: 1.8, h: 6, walls: [w(-1.3, 1.3, -1.3, 1.3, 6)], base: true, ramp: 0, rise: 1.4, spots: [] },
  shop: hall(5, 4.4, 4.2, 3.3, [w(-2.3, 2.3, -1.75, -1.1, 1.05), w(-4.7, 4.7, -4.1, -3.55, 2.2), w(-4.7, -4, -3.5, 2.6, 1.9), w(4, 4.7, -3.5, 2.6, 1.9)], [[-2.9, 0.6, -1, 0.1], [2.9, 1.4, 1, 0]]),
  club: hall(9.4, 6.6, 5.4, 4.2, [w(-6.6, -5.9, -4.6, 3.4, 1.1), w(-9.1, -8.5, -4.6, 3.4, 2.4), w(-2.6, 3.4, -6.3, -4.1, 0.45), w(7.9, 9.1, -4.4, 4.4, 0.5), ...[-3, 0, 3].map((z) => w(6.2, 7.2, z - 0.5, z + 0.5, 0.74)), w(0.3, 1.5, 0.4, 1.6, 0.76), w(-6.6, 6.6, -5.8, 2.6, 8.9, 5.4)],
    [[-3.4, -5.2, 0.9, 0.3], [-5.2, 1.6, -1, 0], [-5.2, -2.9, -1, 0.2], [5.5, 1.5, 0.8, 0.4], [5.6, -1.5, 0.8, -0.3], [-0.5, 1, 1, 0], [0.9, -0.4, 0, 1], [2.3, 1.1, -1, 0], [-2.9, -2.4, 0.7, -0.7]], 2.4),
  tree: { hw: 0.9, hd: 0.9, h: 0.4, round: true, walls: [w(-0.55, 0.55, -0.55, 0.55, 0.45), w(-0.2, 0.2, -0.2, 0.2, 3)], base: false, ramp: 0, rise: 1.4, spots: [] },
  den: hall(4, 3.4, 3.4, 2.8, [w(-2.6, 2.6, -1.35, -0.7, 1.05), w(-3.7, 3.7, -3.1, -2.65, 2.1), w(2.7, 3.7, 0.2, 2.2, 1.1)], [[-2.6, 1.6, 0.4, 0.9]], 1.6),
};
/** How far a point is outside the ground something covers. Negative inside. */
export const outside = (s: Shape, x: number, z: number) => (s.round ? Math.hypot(x, z) - s.hw : Math.max(Math.abs(x) - s.hw, Math.abs(z) - s.hd));
/** Turns a colony's metres into a building's own, and back. */
export const into = (q: { x: number; z: number; r: number }, x: number, z: number): [number, number] => { const c = Math.cos(q.r), s = Math.sin(q.r), a = x - q.x, d = z - q.z; return [a * c - d * s, a * s + d * c]; };
export const outof = (q: { x: number; z: number; r: number }, x: number, z: number): [number, number] => { const c = Math.cos(q.r), s = Math.sin(q.r); return [q.x + x * c + z * s, q.z - x * s + z * c]; };

/** Where a building ends up standing: heights are above the colony's own level. */
export interface Seat { y: number; /** Lowest ground under it. */ lo: number; /** Length and drop of the ramp at the door. */ run: number; drop: number; rise: number }
export function seat(k: HouseKind, q: { x: number; z: number; r: number }, ground: (x: number, z: number) => number): Seat {
  const s = SHAPE[k];
  let lo = Infinity, hi = -Infinity;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const a = (i / 3) * s.hw, b = (j / 3) * s.hd;
    if (outside(s, a, b) > 0.01) continue;
    const h = ground(...outof(q, a, b));
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  const mid = ground(q.x, q.z);
  if (!s.base) return { y: mid, lo, run: 0, drop: 0, rise: hi - lo };
  const y = hi + (k === 'garden' ? 0.06 : 0.14);
  let run = 0, drop = 0;
  if (s.ramp) for (let n = 0; n < 3; n++) { drop = Math.max(0, y - ground(...outof(q, 0, s.hd + run)) + 0.05); run = Math.min(12, drop * 2.6 + 0.3); }
  return { y, lo, run, drop, rise: hi - lo };
}

/** Why something cannot go here, or null. `edge` is for things only the world knows: water, somebody's city. */
export function whyNotHere(c: Colony | null, k: BuildKind, q: { x: number; z: number; r: number }, ground: (x: number, z: number) => number, edge: (x: number, z: number) => string | null = () => null): string | null {
  const s = SHAPE[k], at = seat(k, q, ground);
  if (Math.hypot(q.x, q.z) > REACH - s.hw) return 'Too far from the charter house';
  for (const [a, b] of [[0, 0], [s.hw, s.hd], [-s.hw, s.hd], [s.hw, -s.hd], [-s.hw, -s.hd]] as const) { const why = edge(...outof(q, a, b)); if (why) return why; }
  if (at.rise > s.rise) return 'Too steep';
  if (c) for (const o of c.built) if (clash(k, q, at.run, o.k, o, seat(o.k, o, ground).run)) return `In the way of the ${BUILD[o.k].name.toLowerCase()}`;
  return null;
}
/** Whether two footprints, with room to walk between them, overlap. */
export function clash(k: HouseKind, q: { x: number; z: number; r: number }, run: number, k2: HouseKind, o: { x: number; z: number; r: number }, run2: number): boolean {
  const s = SHAPE[k], t = SHAPE[k2], gap = k === 'lamp' || k2 === 'lamp' ? 0.5 : 1.3;
  if (Math.hypot(q.x - o.x, q.z - o.z) > Math.hypot(s.hw, s.hd) + Math.hypot(t.hw, t.hd) + gap + Math.max(run, run2) + 2) return false;
  const inside = (a: Shape, p: typeof q, c: Shape, r: typeof q, ramp: number) => {
    const n = 8, far = c.ramp ? ramp + 1.8 : 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = (i / n) * 2 * a.hw - a.hw, z = (j / n) * 2 * a.hd - a.hd;
      if (outside(a, x, z) > 0.01) continue;
      const [u, v] = into(r, ...outof(p, x, z));
      if (outside(c, u, v) < gap) return true;
      // Nobody wants a wall across their front door.
      if (far && Math.abs(u) < c.ramp / 2 && v > 0 && v < c.hd + far) return true;
    }
    return false;
  };
  return inside(s, q, t, o, run2) || inside(t, o, s, q, run);
}

/** A place that is really there: what somebody walking about bumps into and stands on. */
export interface Placed { q: Built; s: Shape; at: Seat }
export function placed(c: Colony, ground: (x: number, z: number) => number): Placed[] {
  return c.built.map((q) => ({ q, s: SHAPE[q.k], at: seat(q.k, q, ground) }));
}
const STEP = 0.7;
/** Highest thing underfoot at a point `y` high, or -Infinity for bare ground. */
export function floorAt(list: readonly Placed[], x: number, y: number, z: number): number {
  let best = -Infinity;
  for (const { q, s, at } of list) {
    if (Math.abs(x - q.x) > 28 || Math.abs(z - q.z) > 28) continue;
    const [u, v] = into(q, x, z);
    const put = (h: number) => { if (h > best && y > h - STEP) best = h; };
    if (s.base) {
      if (outside(s, u, v) <= 0) put(at.y);
      if (at.run && Math.abs(u) <= s.ramp / 2 && v > s.hd - (s.round ? 1 : 0) && v <= s.hd + at.run) put(at.y - at.drop * Math.max(0, (v - s.hd) / at.run));
    }
    if (s.room && u > -s.hw && u < s.hw && v > -s.hd && v < s.hd) put(at.y + s.h);
    for (const b of s.walls) if (!s.room || b.y1 < s.room.lid) if (u >= b.x0 && u <= b.x1 && v >= b.z0 && v <= b.z1) put(at.y + b.y1);
  }
  return best;
}
export function lidAt(list: readonly Placed[], x: number, y: number, z: number): number {
  for (const { q, s, at } of list) {
    if (!s.room) continue;
    const [u, v] = into(q, x, z);
    if (Math.abs(u) < s.hw && Math.abs(v) < s.hd && y > at.y - 1 && y < at.y + s.h - STEP) return at.y + (v > s.room.z1 ? 2.5 : s.room.lid);
  }
  return Infinity;
}
/** Pushes somebody `r` wide out of walls, bases and ramp sides. Returns the new x and z, or null if nothing was in the way. */
export function shove(list: readonly Placed[], x: number, y: number, z: number, r: number): [number, number] | null {
  let hit = false;
  for (const p of list) {
    const { q, s, at } = p;
    if (Math.abs(x - q.x) > 28 || Math.abs(z - q.z) > 28) continue;
    let [u, v] = into(q, x, z), moved = false;
    const out = (b: { x0: number; x1: number; z0: number; z1: number }) => {
      const cx = Math.min(Math.max(u, b.x0), b.x1), cz = Math.min(Math.max(v, b.z0), b.z1), dx = u - cx, dz = v - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      moved = true;
      if (d2 > 1e-8) { const k = r / Math.sqrt(d2); u = cx + dx * k; v = cz + dz * k; return; }
      const l = u - b.x0, m = b.x1 - u, n = v - b.z0, f = b.z1 - v, e = Math.min(l, m, n, f);
      if (e === l) u = b.x0 - r; else if (e === m) u = b.x1 + r; else if (e === n) v = b.z0 - r; else v = b.z1 + r;
    };
    if (s.base && y < at.y - STEP) {
      const on = at.run && Math.abs(u) < s.ramp / 2 && v > s.hd - 1.2 && y > at.y - at.drop * Math.max(0, (v - s.hd) / at.run) - STEP;
      if (!on) {
        if (s.round) { const d = Math.hypot(u, v); if (d < s.hw + r) { const k = (s.hw + r) / Math.max(d, 1e-3); u *= k; v *= k; moved = true; } }
        else out({ x0: -s.hw, x1: s.hw, z0: -s.hd, z1: s.hd });
        // The tall end of a ramp is a wall from the side.
        const wall = at.drop > STEP ? at.run * (1 - STEP / at.drop) : 0;
        if (at.run && wall > 0 && y < at.y - at.drop + STEP) out({ x0: -s.ramp / 2, x1: s.ramp / 2, z0: s.hd, z1: s.hd + wall });
      }
    } else for (let pass = 0; pass < 2; pass++) for (const b of s.walls) if (y < at.y + b.y1 - 0.35 && y + 1.8 > at.y + b.y0) out(b);
    if (moved) { hit = true; [x, z] = outof(q, u, v); }
  }
  return hit ? [x, z] : null;
}
/** Whether a point is inside something solid: for cameras. */
export function solidAt(list: readonly Placed[], x: number, y: number, z: number): boolean {
  for (const { q, s, at } of list) {
    const [u, v] = into(q, x, z);
    if (outside(s, u, v) > 0.2) continue;
    if (s.base && y < at.y + 0.1) return true;
    if (s.room && y > at.y + s.room.lid - 0.15 && y < at.y + s.h) return true;
    for (const b of s.walls) if (u > b.x0 - 0.15 && u < b.x1 + 0.15 && v > b.z0 - 0.15 && v < b.z1 + 0.15 && y < at.y + b.y1 && y > at.y + b.y0 - 0.1) return true;
  }
  return false;
}

/** Straight ways between doors with nothing in them: where people walk. In colony metres. */
export function ways(list: readonly Placed[], clock: number): { x: number; z: number; dx: number; dz: number; len: number }[] {
  const ready = list.filter((p) => p.q.done <= clock), doors: [number, number][] = [];
  for (const p of ready) if (p.q.k !== 'lamp') doors.push(outof(p.q, 0, p.s.hd + p.at.run + 1.6));
  const out: ReturnType<typeof ways> = [], GAP = 0.7;
  // Hundreds of lines, a hundred steps each, tens of houses: only the houses a line comes near are worth asking.
  const houses = ready.map(({ q, s }) => ({ q, s, far: Math.hypot(s.hw + GAP, s.hd + GAP) })), close: typeof houses = [];
  const open = (x: number, z: number) => close.every(({ q, s, far }) => Math.abs(x - q.x) > far || Math.abs(z - q.z) > far || outside(s, ...into(q, x, z)) > GAP);
  for (let i = 0; i < doors.length; i++) for (let j = i + 1; j < doors.length; j++) {
    const [ax, az] = doors[i]!, [bx, bz] = doors[j]!, len = Math.hypot(bx - ax, bz - az);
    if (len < 4 || len > 90) continue;
    let ok = true;
    close.length = 0;
    for (const h of houses) { const t = Math.max(0, Math.min(1, ((h.q.x - ax) * (bx - ax) + (h.q.z - az) * (bz - az)) / (len * len))); if (Math.hypot(ax + (bx - ax) * t - h.q.x, az + (bz - az) * t - h.q.z) <= h.far) close.push(h); }
    for (let t = 0; t <= len && ok; t += 1.2) ok = open(ax + ((bx - ax) * t) / len, az + ((bz - az) * t) / len);
    if (ok) out.push({ x: ax, z: az, dx: (bx - ax) / len, dz: (bz - az) / len, len });
  }
  for (const { q, s } of ready) for (const [x, z, dx, dz] of s.spots) {
    const [px, pz] = outof(q, x, z), [ex, ez] = outof(q, x + dx, z + dz), l = Math.hypot(ex - px, ez - pz);
    out.push({ x: px, z: pz, dx: (ex - px) / l, dz: (ez - pz) / l, len: 0.1 });
  }
  return out;
}
