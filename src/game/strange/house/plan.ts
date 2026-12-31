import type { Vec3 } from '../../../core/math';

/**
 * The house on paper: a hall forty-four metres every way, whose six walls are six floors. Nothing here draws or makes a noise, so it can be tested.
 *
 * The carpet goes 0 1 2 3 4 5 and round to 0 again, over all six floors, like the stitching on a ball. One turn takes each floor to the next one along
 * the carpet, so the great stairs, the bridges and the doors are drawn once and put up six times. Every other floor comes out left for right. Nobody has complained.
 */
export const H = 22;
/** How round a carpeted corner is, how far round the bend the carpet goes on the flat, and how wide its cradle is, all from the middle. */
export const F = 4, R = H - F, WIDE = 2.55;
/** The round window in the middle of every floor. */
export const ROSE = 5.2;
/** The bridges: how high over their own floor, and where they run. The great stairs: where they start, how wide. */
export const DECK = 9, B0 = 13.6, B1 = 16, LAND = -17.6, S0 = 7, S1 = 10, RISE = 0.3, /** Where the rail was taken out to get the piano in. */ GAP0 = 10.8, GAP1 = 16.2;

/** Doors at the bridge ends: how tall, and where that puts them in the floor of whoever lives on that wall. */
export const TALL = 3.2, HOLE = H - DECK;

export interface Floor { id: number; name: string; hour: string; css: string; who: string; full: string; title: string }
export const FLOORS: readonly Floor[] = [
  { id: 0, name: 'Green floor', hour: 'Morning', css: '#9fd8a0', who: 'Perpetua', full: 'Perpetua Lintel', title: 'Head of the family, Green floor' },
  { id: 1, name: 'Rose floor', hour: 'Dawn', css: '#ff9db0', who: 'Odile', full: 'Odile Lintel', title: 'Bakes, Rose floor' },
  { id: 2, name: 'Yellow floor', hour: 'Noon', css: '#ffe07a', who: 'Hespera', full: 'Hespera Lintel', title: 'Laundry and waterworks, Yellow floor' },
  { id: 3, name: 'Blue floor', hour: 'Midnight', css: '#8fb0ff', who: 'Anselm', full: 'Anselm Lintel', title: 'Looks after the clock, Blue floor' },
  { id: 4, name: 'Amber floor', hour: 'Sunset', css: '#ffa860', who: 'Tobias', full: 'Tobias Lintel', title: 'Pianist, Amber floor' },
  { id: 5, name: 'Violet floor', hour: 'Rain', css: '#c8a4ff', who: 'Pim', full: 'Pim Lintel', title: 'Nine years old, Violet floor' },
];
/** Up, for whoever lives on each floor. */
export const UPS: readonly Vec3[] = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

const once = ([x, y, z]: Vec3): Vec3 => [y, -z, x], back = ([a, b, c]: Vec3): Vec3 => [c, a, -b];
/** From a floor's own axes (x and z across it, -22 underfoot) to the hall's, and the other way. */
export function out(k: number, p: Vec3): Vec3 { for (let i = ((k % 6) + 6) % 6; i > 0; i--) p = once(p); return p; }
export function home(k: number, p: Vec3): Vec3 { for (let i = ((k % 6) + 6) % 6; i > 0; i--) p = back(p); return p; }

export interface Box { a: Vec3; b: Vec3; /** Cameras and shots go past it: a rail. */ thin?: boolean; /** Loose things go past it: it is small, or it gets out of the way. */ slight?: boolean; what?: string }
export const box = (x0: number, h0: number, z0: number, x1: number, h1: number, z1: number, o: Partial<Box> = {}): Box => ({ a: [x0, h0 - H, z0], b: [x1, h1 - H, z1], ...o });
export function turned(k: number, q: Box): Box { const a = out(k, q.a), b = out(k, q.b); return { ...q, a: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])], b: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])] }; }

/** Steps of the great stairs: they climb a floor at 45 degrees, so whoever lives on the wall they climb to can use the other side of every step. */
export const STEPS = 40;
/** One floor and everything built on it, in its own axes. */
export function floorPlan(): Box[] {
  const L: Box[] = [], T = 1.5, hx0 = -HOLE, hx1 = -HOLE + TALL;
  // The floor, less the hole that is somebody else's front door (theirs is at the end of a bridge, in what they call a wall).
  const z0 = B0 + 0.1, z1 = B1 - 0.1;
  L.push(box(-H - T, -T, -H - T, hx0, 0, H + T), box(hx1, -T, -H - T, H + T, 0, H + T), box(hx0, -T, -H - T, hx1, 0, z0), box(hx0, -T, z1, hx1, 0, H + T));
  // Stairs up to the wall, with steps square enough for two sorts of feet.
  for (let i = 0; i < STEPS; i++) { const h = (i + 1) * RISE, z = -10 - i * RISE; L.push(box(S0, Math.max(0, h - 1.5), z - RISE, S1, h, z, { what: 'step' })); }
  for (let i = 0; i < 12; i++) { const z = -10 - i * 1, h = i; if (h < 8 || h > 9) L.push(box(S1 - 0.14, h, z - 1, S1, h + 1.95, z, { thin: true, what: 'rail' })); L.push(box(S0, h, z - 1, S0 + 0.14, h + 1.95, z, { thin: true, what: 'rail' })); }
  // The landing and the bridge.
  L.push(box(S1, DECK - 0.4, -H, B1, DECK, LAND, { what: 'land' }), box(B0, DECK - 0.4, LAND, B1, DECK, H, { what: 'deck' }));
  L.push(box(B1 - 0.14, DECK, -H, B1, DECK + 1, H, { thin: true, what: 'rail' }), box(B0, DECK, LAND, B0 + 0.14, DECK + 1, GAP0, { thin: true, what: 'rail' }), box(B0, DECK, GAP1, B0 + 0.14, DECK + 1, H, { thin: true, what: 'rail' }), box(S1, DECK, LAND - 0.14, B0 + 0.14, DECK + 1, LAND, { thin: true, what: 'rail' }));
  // What holds it up.
  for (const z of [-5, 4.6]) L.push(box(B0 + 0.55, 0, z - 0.65, B1 - 0.55, DECK - 0.4, z + 0.65, { what: 'pier' }));
  // The room under the bridge, and the garden across from it.
  L.push(box(17.2, 0, 5.8, 17.5, 4.4, 17.4), box(8, 0, 17.4, 17.2, 4.4, 17.7), box(17.3, 0, 9.2, 18.3, 13, 11.6), box(16.5, 0, 8.9, 17.2, 1.9, 11.9), box(8.4, 0, 16.9, 10.8, 3.3, 17.4), box(14.3, 0, 7.6, 15.5, 1, 8.8));
  L.push(box(-20.3, 0, -19, -18.3, 0.6, -10.6), box(-16.9, 0, -21.05, -11.9, 0.6, -19.35), box(-11.7, 0, -20, -9.1, 0.52, -19.4)); for (const [x, z] of [[-9.2, -10], [-9.2, -16.8], [5.4, -20.4], [20.2, 5], [3.6, 20.2]] as const) L.push(box(x - 0.45, 0, z - 0.45, x + 0.45, 1.3, z + 0.45, { thin: true }));
  return L;
}
export const hallPlan = (): Box[] => { const p = floorPlan(); return Array.from({ length: 6 }, (_, k) => p.map((b) => turned(k, b))).flat(); };

// ---- The carpet

/** How long it is on one floor, and round one corner. */
export const ARC = (Math.PI / 2) * R, BEND = (Math.PI / 2) * F, LEG = ARC + BEND, ROUND = LEG * 6;
/** A place on the carpet: `s` metres along it, `side` to the left of the way it goes, `up` off it. Hall axes. Also which way it goes there, and up. */
export function along(s: number, side = 0, up = 0): { p: Vec3; dir: Vec3; up: Vec3; floor: number } {
  s = ((s % ROUND) + ROUND) % ROUND; const k = Math.floor(s / LEG) % 6, t = s - k * LEG;
  if (t <= ARC) { const a = t / R, c = Math.cos(a), n = Math.sin(a), r = R - side; return { floor: k, p: out(k, [-R + r * c, -H + up, R - r * n]), dir: out(k, [-n, 0, -c]), up: UPS[k]! }; }
  const a = (t - ARC) / F, c = Math.cos(a), n = Math.sin(a), r = F - up; return { floor: k, p: out(k, [-R - r * n, -R - r * c, side]), dir: out(k, [-c, n, 0]), up: out(k, [n, c, 0]) };
}

/** Where a point is on the carpet of one floor, in that floor's axes: metres along from the start of its leg, metres to the side. Flat part only. */
export function onArc(x: number, z: number): { t: number; side: number } { const dx = x + R, dz = R - z; return { t: Math.atan2(dz, dx) * R, side: R - Math.hypot(dx, dz) }; }

// ---- Things that have come loose

/** Half the size of anything that falls about in here. A bridge will catch it and a floor will stop it. */
export const HALF = 0.95;
/** Lets go of a cube at `p` with floor `d` for down, and says where it stops. */
export function fall(p: Vec3, d: number, boxes: readonly Box[], half = HALF): Vec3 {
  const u = UPS[d]!, ax = u[0] ? 0 : u[1] ? 1 : 2, s = -u[ax]!, i = (ax + 1) % 3, j = (ax + 2) % 3; let far = Math.max(0, H - half - s * p[ax]!); // A shut door holds as well as a wall.
  for (const q of boxes) {
    if (q.slight || q.a[i]! >= p[i]! + half - 1e-6 || q.b[i]! <= p[i]! - half + 1e-6 || q.a[j]! >= p[j]! + half - 1e-6 || q.b[j]! <= p[j]! - half + 1e-6) continue;
    const g = s > 0 ? q.a[ax]! - (p[ax]! + half) : p[ax]! - half - q.b[ax]!; if (g > -0.2 && g < far) far = Math.max(0, g);
  }
  const o = [...p] as Vec3; o[ax] = o[ax]! + s * far; return o;
}
const key = (p: Vec3) => p.map((v) => Math.round(v * 10)).join();
/** The shortest run of downs that takes a cube from `a` to `b`, using only some of them. */
export function solve(a: Vec3, b: Vec3, downs: readonly number[], boxes: readonly Box[], most = 9): number[] | null {
  let edge: { p: Vec3; way: number[] }[] = [{ p: a, way: [] }]; const seen = new Set([key(a)]), want = key(b);
  for (let n = 0; n < most && edge.length; n++) { const next: typeof edge = []; for (const e of edge) for (const d of downs) { const p = fall(e.p, d, boxes), k = key(p); if (k === want) return [...e.way, d]; if (!seen.has(k)) { seen.add(k); next.push({ p, way: [...e.way, d] }); } } edge = next; }
  return null;
}
