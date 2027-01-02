import { clamp, type Vec3 } from '../../core/math';
import { faceDir } from '../../universe/cubesphere';
import { faceOf, gridAt, type Streets } from '../../universe/citymap';
import type { CityLayout } from '../../universe/citylayout';
import { trammed } from '../../universe/transit';
import { roadHalf } from '../../universe/citylayout';

/** Ways through a town for something with a wheel to hold. Nothing here is drawn, and nothing here moves. */

type Spot = { x: number; y: number };
/** A chain of corners. `at` holds them as unit directions, `half` how wide the street of each leg is from its middle, `rail` whether trains stand on posts down the middle of it. */
export interface Way { face: number; grid: number[]; at: Vec3[]; half: number[]; rail: boolean[] }

const a: Spot = { x: 0, y: 0 }, b: Spot = { x: 0, y: 0 };
/** The direction of a place on the street grid. */
export const cornerDir = (N: number, face: number, x: number, y: number, out: Vec3 = [0, 0, 0]): Vec3 => faceDir(face, (x * 2) / N - 1, (y * 2) / N - 1, out);

/** The way along the streets from one direction to another, or null. Both have to be on one side of the world. */
export function layWay(S: Streets, L: CityLayout, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): Way | null {
  const face = faceOf(L.N, from.x, from.y, from.z, a);
  if (!gridAt(L.N, face, to.x, to.y, to.z, b)) return null;
  const p = S.route(face, a.x, a.y, b.x, b.y);
  if (!p || p.length < 4) return null;
  const w: Way = { face, grid: p, at: [], half: [], rail: [] };
  for (let i = 0; i < p.length; i += 2) {
    w.at.push(cornerDir(L.N, face, p[i]!, p[i + 1]!));
    if (i + 3 >= p.length) break;
    const axis = Math.abs(p[i + 2]! - p[i]!) >= Math.abs(p[i + 3]! - p[i + 1]!) ? 1 : 0, line = Math.round(axis ? p[i + 1]! : p[i]!);
    w.half.push(roadHalf(line)); w.rail.push(trammed(L, face, axis, line, Math.floor((axis ? p[i]! + p[i + 2]! : p[i + 1]! + p[i + 3]!) / 2)));
  }
  return w;
}
/** Whether there is any more of the way in front than behind. */
export interface Lead { /** Where to head for. */ x: number; z: number; /** Which leg it is on, metres off the middle of it (right is plus), and metres to its end. */ leg: number; off: number; left: number; /** Metres left altogether. */ all: number; /** How far round the next corner goes, radians, and half the narrower of the two streets. */ turn: number; tight: number; /** Which way the leg runs. */ fx: number; fz: number }
/** How far to the right of the middle to drive. */
export const lane = (half: number, rail: boolean) => (half > 8 ? 5 : rail ? 2.2 : 1.9);

/**
 * Where a car at (x, z) that means to follow `p` (corners on the flat, x and z in turn) ought to be pointed. It looks `ahead` metres on,
 * round the corner if that is where it leads, and keeps to its own side.
 */
export function follow(p: ArrayLike<number>, n: number, half: readonly number[], rail: readonly boolean[], x: number, z: number, ahead: number, side: number, from: number, out: Lead): Lead {
  let best = Infinity, leg = 0, at = 0;
  // Only ever forward, and not far: a way that crosses itself is still one way.
  for (let i = Math.max(0, from); i < n - 1 && i <= from + 2; i++) {
    const ax = p[i * 2]!, az = p[i * 2 + 1]!, dx = p[i * 2 + 2]! - ax, dz = p[i * 2 + 3]! - az, l = Math.hypot(dx, dz) || 1e-6, t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z) - (i > from ? 0.5 : 0);
    if (d < best) { best = d; leg = i; at = t * l; }
  }
  const len = (i: number) => Math.hypot(p[i * 2 + 2]! - p[i * 2]!, p[i * 2 + 3]! - p[i * 2 + 1]!) || 1e-6, L = len(leg);
  let i = leg, left = L - at, go = ahead, s = at;
  out.leg = leg; out.left = left; out.fx = (p[leg * 2 + 2]! - p[leg * 2]!) / L; out.fz = (p[leg * 2 + 3]! - p[leg * 2 + 1]!) / L;
  // Right of the way it goes is (-fz, fx).
  out.off = -(x - p[leg * 2]!) * out.fz + (z - p[leg * 2 + 1]!) * out.fx;
  while (go > left && i < n - 2) { go -= left; i++; left = len(i); s = 0; }
  s = Math.min(len(i), s + go);
  const l = len(i), fx = (p[i * 2 + 2]! - p[i * 2]!) / l, fz = (p[i * 2 + 3]! - p[i * 2 + 1]!) / l, w = half[i] ?? 7, k = clamp(side * lane(w, !!rail[i]), -(w - 3.4), w - 3.4);
  out.x = p[i * 2]! + fx * s - fz * k; out.z = p[i * 2 + 1]! + fz * s + fx * k;
  out.all = out.left; for (let j = leg + 1; j < n - 1; j++) out.all += len(j);
  if (leg < n - 2) {
    const m = len(leg + 1), gx = (p[leg * 2 + 4]! - p[leg * 2 + 2]!) / m, gz = (p[leg * 2 + 5]! - p[leg * 2 + 3]!) / m;
    out.turn = Math.acos(clamp(gx * out.fx + gz * out.fz, -1, 1)); out.tight = Math.min(half[leg] ?? 7, half[leg + 1] ?? 7);
  } else { out.turn = 0; out.tight = 19; }
  return out;
}
/** As fast as a corner can be taken. */
export const cornering = (turn: number, tight: number) => (turn < 0.2 ? 99 : (9 + 0.55 * tight) / Math.max(0.6, turn / 1.57));
/** As fast as one may go now to be down to `then` in `d` metres. */
export const braking = (then: number, d: number, brake: number) => Math.sqrt(then * then + 2 * brake * Math.max(0, d));
