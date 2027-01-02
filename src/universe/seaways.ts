import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { faceDir, dirToFace } from './cubesphere';
import { properName } from './names';
import type { PeopleId } from './peoples';
import { BERTHS, type Stead } from './steads';

/**
 * Who sails where on one world, and when. A line is a ring of ships, the same number of seconds apart, for ever going round between the same
 * berths, so where any of them is at any time is a sum and not a simulation: everybody who asks gets the same answer, and a ship that puts out
 * with the player asleep in her is the ship that comes in at the other end. Nothing is drawn or done here. Places are directions from the middle of the world.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type ShipKind = 'smack' | 'clipper' | 'junk' | 'paddle' | 'barge' | 'proa' | 'foil' | 'tramp' | 'watcher' | 'dory' | 'cutter' | 'raider';
/** Metres over the ground, or under the sea where less than nothing. */
export type Height = (d: V3) => number;

// ---- A harbour's own axes, as a Seat has them (render/seat.ts), without a planet to hold on to

export class Quay {
  readonly x = V(); readonly z = V(); readonly up: V3;
  constructor(readonly stead: Pick<Stead, 'dir' | 'turn'>, readonly R: number) {
    const up = (this.up = stead.dir.clone().normalize()), x = this.x.set(0, 1, 0); if (Math.abs(up.y) > 0.9) x.set(1, 0, 0);
    x.cross(up).normalize().applyAxisAngle(up, stead.turn); this.z.copy(x).cross(up);
  }
  /** Patch metres to a direction. */ at(x: number, z: number, out = V()) { return out.copy(this.up).multiplyScalar(this.R).addScaledVector(this.x, x).addScaledVector(this.z, z).normalize(); }
  /** And which way something points there. `a` 0 is out to sea, and it goes round towards +x. */
  face(a: number, out = V()) { return out.copy(this.z).multiplyScalar(Math.cos(a)).addScaledVector(this.x, Math.sin(a)); }
}
/** Down the middle between two piers, where ships go in and out. */
const fairway = (b: (typeof BERTHS)[number]) => b.x + b.side * 16.1;
/** Half a ship's breadth over, so that she lies against the fenders and not in the pier. */
export const BEAM = 3.9;
const lie = (b: (typeof BERTHS)[number]) => b.x + b.side * BEAM;

// ---- Legs

/** From one berth to another (or the same one), all the way. */
export interface Leg { from: number; fromBerth: number; to: number; toBerth: number; path: Path; /** Seconds from letting go to making fast, and the pace between. */ secs: number; pace: number }
export interface Path { /** Which way she goes at either end, as `Quay.face` has it. */ a0: number; a1: number; pts: V3[]; /** Metres to each from the first. */ far: number[]; long: number }
export interface Line {
  id: string; seed: number; name: string; /** What it is for. */ trade: 'ferry' | 'freight' | 'fast' | 'fishing' | 'sights';
  legs: Leg[]; /** Seconds alongside. */ dwell: number; /** How many ships, how many seconds apart, and how long once round. */ ships: number; gap: number; round: number; phase: number; kinds: readonly ShipKind[];
}
export interface Seaways { R: number; ports: readonly { s: Stead; quay: Quay; /** Somewhere off the piers with water on all sides, or null if this is a pond. */ roads: V3; open: boolean }[]; lines: readonly Line[] }
export interface Fix {
  dir: V3; /** Which way she points, level. */ head: V3; /** Metres a second over the sea. */ speed: number; state: 'moored' | 'leaving' | 'sailing' | 'arriving';
  /** Port she is at, leaving or coming to; and the leg she is on. */ port: number; leg: number; /** Seconds to the end of this, and how much sail she has on her, 0 to 1. */ left: number; sail: number;
}
/** Out past the pier heads, where she gets under way or comes round. */
const GATE = 172, WARP = 13, STOP = 280, ROUND = 26, BACK = 46;
const wrap = (x: number, n: number) => ((x % n) + n) % n;
const outSecs = (b: number, v: number) => WARP + (2 * (GATE - BERTHS[b]!.z)) / v, inSecs = ROUND + BACK + WARP;
const legSecs = (L: Pick<Leg, 'fromBerth' | 'path'>, v: number) => outSecs(L.fromBerth, v) + (L.path.long + STOP) / v + inSecs;

/** Where ship number `i` of a line is at a time. */
export function fixOf(W: Seaways, l: Line, i: number, t: number, out: Fix = fresh()): Fix {
  let u = wrap(t - l.phase + i * l.gap, l.round);
  for (let k = 0; k < l.legs.length; k++) {
    const L = l.legs[k]!; out.leg = k;
    if (u < l.dwell) { const b = BERTHS[L.fromBerth]!, q = W.ports[L.from]!.quay; q.at(lie(b), b.z, out.dir); q.face(0, out.head); out.speed = 0; out.state = 'moored'; out.port = L.from; out.left = l.dwell - u; out.sail = 0; return out; }
    u -= l.dwell; if (u < L.secs) { legAt(W, L, u, out); return out; } u -= L.secs;
  }
  return out;
}
export const fresh = (): Fix => ({ dir: V(), head: V(), speed: 0, state: 'moored', port: 0, leg: 0, left: 0, sail: 0 });
function legAt(W: Seaways, L: Leg, u: number, o: Fix) {
  const v = L.pace, b = BERTHS[L.fromBerth]!, t0 = outSecs(L.fromBerth, v), end = L.secs - inSecs;
  if (u < t0) {
    const q = W.ports[L.from]!.quay, a = Math.max(0, u - WARP), z = b.z + (v * v * a * a) / (4 * (GATE - b.z)); q.at(lerp(lie(b), fairway(b), smoothstep(0, WARP, u)), z, o.dir); q.face(L.path.a0 * smoothstep(t0 - 26, t0, u), o.head);
    o.state = 'leaving'; o.port = L.from; o.left = t0 - u; o.speed = (v * v * a) / (2 * (GATE - b.z)); o.sail = smoothstep(WARP + 4, t0 + 8, u); return;
  }
  if (u < end) {
    const w = u - t0, stop = (L.path.long - STOP) / v; let s: number; if (w < stop) { s = w * v; o.speed = v; } else { const a = Math.min(w - stop, (2 * STOP) / v); s = L.path.long - STOP + v * a - (v * v * a * a) / (4 * STOP); o.speed = Math.max(0, v - (v * v * a) / (2 * STOP)); }
    along(L.path, s, W.R, o.dir, o.head); o.state = 'sailing'; o.port = L.to; o.left = end - u; o.sail = Math.min(smoothstep(0, 1, 0.6 + w / 30), 1 - smoothstep(stop - 22, stop + 14, w)); return;
  }
  const c = BERTHS[L.toBerth]!, q = W.ports[L.to]!.quay, a = u - end; o.state = 'arriving'; o.port = L.to; o.left = inSecs - a; o.sail = 0;
  // Round on her heel off the pier heads, and then in backwards, which is how she will want to be lying in the morning.
  const k = smoothstep(0, ROUND, a), m = smoothstep(ROUND - 3, ROUND + BACK, a), n = smoothstep(ROUND + BACK - 1, inSecs, a);
  q.at(lerp(fairway(c), lie(c), n), lerp(GATE, c.z, m), o.dir); q.face(L.path.a1 * (1 - k), o.head); o.speed = a < ROUND ? 0 : 1.5;
}
const place = (p: Path, s: number, out: V3) => { let lo = 0, hi = p.pts.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p.far[m]! <= s) lo = m; else hi = m - 1; } return out.copy(p.pts[lo]!).lerp(p.pts[lo + 1]!, clamp((s - p.far[lo]!) / (p.far[lo + 1]! - p.far[lo]! || 1), 0, 1)); };
/** A point so many metres along, and which way that goes. Bends are taken wide, since a ship is. */
export function along(p: Path, s: number, R: number, dir: V3, head: V3) {
  s = clamp(s, 0, p.long); place(p, s, dir).normalize();
  // She points from where her stern is to where her bow is, so that nothing ever snaps.
  place(p, Math.max(0, s - 40), h1); place(p, Math.min(p.long, s + 40), head); head.sub(h1);
  head.addScaledVector(dir, -head.dot(dir)).normalize(); void R;
}
const h0 = V(), h1 = V(), h2 = V();
/** When in its round a ship on leg `k` is `s` metres along the path, seconds from the start of the round. */
const when = (l: Line, k: number, s: number) => { let u = 0; for (let j = 0; j < k; j++) u += l.dwell + l.legs[j]!.secs; const L = l.legs[k]!; return u + l.dwell + outSecs(L.fromBerth, L.pace) + s / L.pace; };

/** Every ship within `reach` metres of a place at a time: line and number. */
export function shipsNear(W: Seaways, p: V3, reach: number, t: number): { line: Line; i: number }[] {
  const out: { line: Line; i: number }[] = [], r = reach / W.R;
  for (const l of W.lines) {
    const got = new Set<number>(), span = (u0: number, u1: number) => { const at = t - l.phase; for (let i = Math.ceil((u0 - at) / l.gap), n = 0; n < l.ships && at + i * l.gap <= u1; i++, n++) got.add(wrap(i, l.ships)); };
    for (let k = 0; k < l.legs.length; k++) {
      const L = l.legs[k]!, P = L.path;
      if (W.ports[L.from]!.quay.up.distanceTo(p) < r + 200 / W.R) { const u = when(l, k, 0); span(u - outSecs(L.fromBerth, L.pace) - l.dwell, u + 1); const e = when(l, k, 0) - outSecs(L.fromBerth, L.pace) - l.dwell; span(e - inSecs - 60, e); span(l.round + e - inSecs - 60, l.round + e); }
      for (let j = 0; j + 1 < P.pts.length; j++) { const a = P.pts[j]!, b = P.pts[j + 1]!, ab = h1.copy(b).sub(a), f = clamp(h2.copy(p).sub(a).dot(ab) / Math.max(1e-18, ab.lengthSq()), 0, 1), d = h2.copy(a).addScaledVector(ab, f).distanceTo(p); if (d > r) continue; const s = P.far[j]! + f * (P.far[j + 1]! - P.far[j]!), half = Math.sqrt(r * r - d * d) * W.R; span(when(l, k, Math.max(P.far[j]!, s - half)), when(l, k, Math.min(P.far[j + 1]!, s + half)) + (j + 2 === P.pts.length ? STOP / L.pace : 0)); }
    }
    for (const i of got) out.push({ line: l, i });
  }
  return out;
}
/** The next ships to let go from a port, soonest first. */
export interface Sailing { line: Line; /** Which ship, and which of her legs. */ i: number; leg: number; to: number; berth: number; /** Seconds until she goes; none left means she is going now. */ leaves: number; /** Alongside already. */ here: boolean; secs: number }
export function sailingsFrom(W: Seaways, port: number, t: number, most = 8): Sailing[] {
  const out: Sailing[] = [];
  for (const l of W.lines) for (let k = 0; k < l.legs.length; k++) { const L = l.legs[k]!; if (L.from !== port || l.trade === 'fishing') continue; const u = when(l, k, 0) - outSecs(L.fromBerth, L.pace), at = t - l.phase, i0 = Math.floor((u - at) / l.gap); for (let n = 0; n < Math.min(2, l.ships); n++) { const i = i0 - n, left = u - at - i * l.gap; if (left < 0 && l.ships === 1) continue; out.push({ line: l, i: wrap(i, l.ships), leg: k, to: L.to, berth: L.fromBerth, leaves: left, here: left <= l.dwell, secs: L.secs }); } }
  return out.sort((a, b) => a.leaves - b.leaves).slice(0, most);
}
/** Of ship `i`: her name, her kind, and a seed for the rest of her. */
const NAMES = ['Patient', 'Second', 'Good', 'Little', 'Late', 'Honest', 'Salt', 'Merry', 'Northern', 'Quiet', 'Wandering', 'Old', 'Borrowed', 'Lucky', 'Grey', 'Morning'], THING = ['Heron', 'Sister', 'Kettle', 'Promise', 'Lantern', 'Widow', 'Tern', 'Argument', 'Star', 'Cousin', 'Bell', 'Harvest', 'Petrel', 'Excuse', 'Tide', 'Errand'];
export const vesselOf = (l: Line, i: number) => { const seed = hash32(l.seed, 0x5419, i), r = new Rng(seed); return { seed, kind: l.kinds[i % l.kinds.length]!, name: vesselName(r) }; };
export const vesselName = (r: Rng) => (r.chance(0.55) ? `${r.pick(NAMES)} ${r.pick(THING)}` : r.chance(0.5) ? `${properName(r)} ${r.pick(THING)}` : properName(r));

// ---- Wind, which everybody under sail agrees about

/** Metres a second and where to, level, at a place and time. It backs and veers over an hour and gusts over a few seconds. `out` is a unit direction. */
export function windAt(p: V3, t: number, seed: number, out: V3): number {
  const a = seed % 6.28 + Math.sin(t / 913 + seed) * 0.8 + Math.sin(t / 340 + p.x * 3) * 0.22, up = h0.copy(p).normalize(), x = h1.set(0, 1, 0); if (Math.abs(up.y) > 0.9) x.set(1, 0, 0); x.cross(up).normalize(); out.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(h2.copy(up).cross(x), Math.sin(a));
  return 8.2 + 2.6 * Math.sin(t / 611 + seed * 1.7) + 0.9 * Math.sin(t / 11.3 + seed) + 0.5 * Math.sin(t / 4.7);
}

// ---- Finding the way

/** Cells along the edge of each of six faces: about twenty kilometres each on a big world. */
const M = 44;
class Chart {
  private wet = new Int8Array(6 * M * M); readonly mid: (V3 | undefined)[] = [];
  constructor(readonly H: Height, readonly R: number) {}
  dir(n: number) { return (this.mid[n] ??= V(...faceDir(Math.floor(n / M / M), ((n % M) + 0.5) / M * 2 - 1, (Math.floor(n / M) % M + 0.5) / M * 2 - 1, [0, 0, 0]))); }
  at(p: V3) { const f = dirToFace(p.x, p.y, p.z), c = (x: number) => clamp(Math.floor((x + 1) * 0.5 * M), 0, M - 1); return f.face * M * M + c(f.v) * M + c(f.u); }
  sea(n: number) { const w = this.wet[n]!; if (w) return w > 0; const yes = this.H(this.dir(n)) < -8; this.wet[n] = yes ? 1 : -1; return yes; }
  /** Water all the way, and a ship's breadth either side of it. Steps grow with the distance from both ends. */
  clear(a: V3, b: V3, near = 260): boolean {
    const l = a.distanceTo(b) * this.R, side = h1.copy(a).cross(b).normalize(); let j = 0;
    for (let s = near * 0.5; s < l; s += clamp(Math.min(s, l - s) * 0.5, near, 2600)) { const k = s / l; h2.copy(a).lerp(b, k).normalize().addScaledVector(side, ([0, 110, -110][j++ % 3]! * Math.min(1, s / 600, (l - s) / 600)) / this.R).normalize(); if (this.H(h2) > -4) return false; } return true;
  }
  round(n: number): number[] { const d = this.dir(n), e = h0.set(0, 1, 0); if (Math.abs(d.y) > 0.9) e.set(1, 0, 0); e.cross(d).normalize(); const f = d.clone().cross(e), o = new Set<number>(), w = (Math.PI / 2 / M) * 1.06, E = e.clone(); for (let k = 0; k < 8; k++) o.add(this.at(h1.copy(d).addScaledVector(E, Math.cos(k * 0.7854) * w).addScaledVector(f, Math.sin(k * 0.7854) * w).normalize())); o.delete(n); return [...o]; }
}
/** From just off a pier to somewhere that is plainly the sea. Null for a pond. Returns the way there, and the big square it gets to. */
function* offing(C: Chart, q: Quay, roads: V3): Generator<void, { way: V3[]; n: number } | null> {
  const W = 420, N = 46, seen = new Map<number, number>([[0, -1]]), key = (i: number, j: number) => (i + N) * 200 + j + N, from = new Map<number, number>(), open: [number, number][] = [[0, 0]], at = (i: number, j: number) => q.at(i * W, GATE + 260 + j * W); void seen; from.set(key(0, 0), -1);
  for (let h = 0; h < open.length && h < 2600; h++) {
    const [i, j] = open[h]!, p = at(i, j); if (h % 6 === 0) yield;
    if (h % 5 === 0 || h < 3) { const n = C.at(p); for (const m of [n, ...C.round(n)]) if (C.sea(m) && C.clear(p, C.dir(m), 300)) { const way = [p]; let k = from.get(key(i, j))!; while (k >= 0) { way.unshift(at(Math.floor(k / 200) - N, (k % 200) - N)); k = from.get(k)!; } return { way, n: m }; } yield; }
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const a = i + u, b = j + v, k = key(a, b); if (Math.abs(a) >= N || Math.abs(b) >= N || from.has(k)) continue; from.set(k, C.H(at(a, b)) < -5 ? key(i, j) : -2); if (from.get(k) !== -2) open.push([a, b]); }
  }
  void roads; return null;
}
/** Shortest way over the big squares, or null. */
function* passage(C: Chart, a: number, b: number): Generator<void, number[] | null> {
  const goal = C.dir(b), g = new Map([[a, 0]]), from = new Map<number, number>(), heap: [number, number][] = [[0, a]], shut = new Set<number>(), bad = new Set<number>(); let n = 0;
  const push = (f: number, k: number) => { let i = heap.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; } }, pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c]![0] < heap[m]![0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; i = m; } } return top[1]; };
  while (heap.length && n < 5200) {
    const k = pop(); if (k === b) { const o = [b]; let c = b; while (c !== a) o.unshift((c = from.get(c)!)); return o; } if (shut.has(k)) continue; shut.add(k); if (++n % 3 === 0) yield;
    for (const m of C.round(k)) { if (shut.has(m) || !C.sea(m)) continue; const e = Math.min(k, m) * 20000 + Math.max(k, m); if (bad.has(e)) continue; const c = g.get(k)! + C.dir(k).distanceTo(C.dir(m)); if (c >= (g.get(m) ?? 9)) continue; if (!C.clear(C.dir(k), C.dir(m), 2400)) { bad.add(e); continue; } g.set(m, c); from.set(m, k); push(c + C.dir(m).distanceTo(goal), m); }
  }
  return null;
}
/** Takes out every point that was not needed, looking from both ends since each sees round different corners. */
function* tidy(C: Chart, way: V3[]): Generator<void, V3[]> {
  for (let pass = 0; pass < 3; pass++) { const out = [way[0]!]; let i = 0; while (i < way.length - 1) { let j = Math.min(way.length - 1, i + 60); while (j > i + 1 && !C.clear(way[i]!, way[j]!, 300)) { j--; if (j % 4 === 0) yield; } out.push(way[j]!); i = j; } way = out.reverse(); }
  return way.reverse();
}
/** Rounds off the corners, and moves over to the right, since others are coming the other way. */
function* lay(C: Chart, way: readonly V3[], a: Quay, ab: number, b: Quay, bb: number): Generator<void, Path> {
  const R = C.R, fx = fairway(BERTHS[ab]!), gx = fairway(BERTHS[bb]!), mid = way.slice(way.length > 2 || a !== b ? 1 : 0, -1), on = (from: V3 | undefined, via: V3, to: V3) => !from || h1.copy(via).sub(from).normalize().dot(h2.copy(to).sub(via).normalize()) > 0.35, raw: V3[] = [a.at(fx, GATE)];
  // Lined up with the gap between the piers while there is room for it; but nobody goes past the door to come back to it.
  for (const z of [160, 400]) { const p = a.at(fx * 1.1, GATE + z); if (on(raw.at(-1), p, mid[0] ?? p.clone().multiplyScalar(2)) || !mid.length) raw.push(p); } const n0 = raw.length, n1 = mid.length, last = b.at(gx, GATE); raw.push(...mid); for (const z of [400, 160]) { const p = b.at(gx * 1.1, GATE + z); if (on(raw.at(-1), p, last)) raw.push(p); } raw.push(last);
  const over = raw.map((p, i) => { if (i < n0 || i >= n0 + n1) return p; const t = V().copy(raw[i + 1]!).sub(raw[i - 1]!), s = t.cross(p).normalize(); return p.clone().addScaledVector(s, 34 / R).normalize(); }), cut: V3[] = [over[0]!];
  for (let i = 1; i < over.length - 1; i++) { const p = over[i]!, l0 = p.distanceTo(over[i - 1]!) * R, l1 = p.distanceTo(over[i + 1]!) * R, c = Math.min(l0 * 0.45, l1 * 0.45, 900), q0 = p.clone().lerp(over[i - 1]!, c / l0), q1 = p.clone().lerp(over[i + 1]!, c / l1), n = c > 60 ? 9 : 5; for (let k = 0; k <= n; k++) { const t = k / n; cut.push(V().addScaledVector(q0, (1 - t) * (1 - t)).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(q1, t * t).normalize()); } yield; }
  cut.push(over.at(-1)!);
  // Long stretches are cut up, or the straight line between two ends of one would go under the sea.
  const pts = [cut[0]!]; for (let i = 1; i < cut.length; i++) { const p = cut[i - 1]!, q = cut[i]!, n = Math.ceil((p.distanceTo(q) * R) / 9000); if (p.distanceTo(q) * R < 0.5) continue; for (let k = 1; k <= n; k++) pts.push(p.clone().lerp(q, k / n).normalize()); }
  const far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!) * R); const turn = (k: Quay, p: V3, r: V3) => { h1.copy(r).sub(p); return Math.atan2(h1.dot(k.x), h1.dot(k.z)); }; let e = 1, g = pts.length - 2; while (far[e]! < 30 && e < pts.length - 2) e++; while (far.at(-1)! - far[g]! < 30 && g > 1) g--; return { a0: turn(a, pts[0]!, pts[e]!), a1: turn(b, pts[g]!, pts.at(-1)!), pts, far, long: far.at(-1)! };
}

/** Berths in the order that passenger lines are given them: a different fairway each, out at the pier heads. Then the rest, for whoever lives here. */
export const LINE_BERTHS = [5, 7, 1, 11] as const, /** Kept clear by the lines: the two nearest the shore on the middle pier. */ HIRE_BERTHS = [4, 6] as const, HOME_BERTHS = [0, 10, 2, 8] as const, /** Somebody big who is staying the month. */ GUEST_BERTH = 9, OTHER_BERTH = 3;
const GAP = 480, DWELL = 165;
const MIX: Record<Line['trade'], readonly (readonly ShipKind[])[]> = { ferry: [['paddle', 'junk', 'paddle', 'clipper'], ['clipper', 'paddle', 'junk'], ['junk', 'proa', 'junk', 'paddle']], freight: [['tramp', 'barge', 'clipper'], ['barge', 'junk', 'tramp'], ['clipper', 'tramp', 'barge', 'junk']], fast: [['foil'], ['foil', 'proa']], fishing: [['smack'], ['proa', 'smack']], sights: [['watcher']] };
/** Works out a whole world's shipping, a crumb at a time. */
export function* chartSeas(seed: number, R: number, H: Height, harbours: readonly Stead[]): Generator<void, Seaways> {
  const C = new Chart(H, R), ports = harbours.map((s) => ({ s, quay: new Quay(s, R), roads: V(), open: false })), W = { R, ports, lines: [] as Line[] }, off: ({ way: V3[]; n: number } | null)[] = [], rng = new Rng(hash32(seed, 0x5ea5));
  for (const p of ports) { p.quay.at(0, GATE + 260, p.roads); const o = yield* offing(C, p.quay, p.roads); off.push(o); p.open = !!o; }
  const used = ports.map(() => 0), make = (o: Omit<Line, 'id' | 'seed' | 'phase' | 'round' | 'ships' | 'gap' | 'dwell'> & { dwell?: number; gap?: number; pace: number }) => {
    const dwell = o.dwell ?? DWELL, n = o.legs.length, base = o.legs.reduce((s, L) => s + legSecs(L, o.pace) + dwell, 0), ships = o.gap ? 1 : Math.max(1, Math.round(base / GAP)), gap = o.gap ? base : GAP, round = o.gap ? base : ships * gap;
    // A little faster or slower, until the ring closes.
    let lo = o.pace * 0.5, hi = o.pace * 2; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (o.legs.reduce((s, L) => s + legSecs(L, m) + dwell, 0) > round) lo = m; else hi = m; }
    for (const L of o.legs) { L.pace = hi; L.secs = legSecs(L, hi); } const id = `l${W.lines.length}`, sd = hash32(seed, 0x11e, W.lines.length);
    W.lines.push({ id, seed: sd, name: o.name, trade: o.trade, legs: o.legs, kinds: o.kinds, dwell: (round - o.legs.reduce((s, L) => s + L.secs, 0)) / n, ships, gap, round, phase: hash32(sd, 7) % Math.round(gap) });
  };
  const pairs: { a: number; b: number; d: number }[] = []; ports.forEach((p, a) => ports.forEach((q, b) => { if (a < b) pairs.push({ a, b, d: p.quay.up.distanceTo(q.quay.up) }); })); pairs.sort((x, y) => x.d - y.d);
  // First somebody for everybody, then second lines where there is room for one.
  const shut = new Set<number>();
  for (const turn of [0, 1]) for (const [n, { a, b, d }] of pairs.entries()) {
    if (shut.has(n) || !off[a] || !off[b] || used[a]! >= LINE_BERTHS.length || used[b]! >= LINE_BERTHS.length || d > 1.5 || (turn ? used[a]! > 1 && used[b]! > 1 : used[a]! > 0 && used[b]! > 0) || W.lines.length > 11) continue; shut.add(n);
    const direct = C.clear(off[a]!.way.at(-1)!, off[b]!.way.at(-1)!, 500); yield; const mid = direct ? [] : yield* passage(C, off[a]!.n, off[b]!.n); if (!mid) continue; const A = ports[a]!, B = ports[b]!, way = yield* tidy(C, [...off[a]!.way, ...mid.map((n) => C.dir(n)), ...off[b]!.way.slice().reverse()]), ab = LINE_BERTHS[used[a]!++]!, bb = LINE_BERTHS[used[b]!++]!;
    const go = yield* lay(C, way, A.quay, ab, B.quay, bb), back = yield* lay(C, way.slice().reverse(), B.quay, bb, A.quay, ab), trade = (['ferry', 'freight', 'fast', 'ferry'] as const)[W.lines.length % 4]!;
    make({ name: rng.pick([`${A.s.name} and ${B.s.name} ${trade === 'freight' ? 'Carriers' : 'Packet'}`, `${properName(rng)} Line`, `${properName(rng)} & Daughters`]), trade, kinds: rng.pick(MIX[trade]), pace: trade === 'fast' ? 17 : trade === 'ferry' ? 10.5 : 9, legs: [{ from: a, fromBerth: ab, to: b, toBerth: bb, path: go, secs: 0, pace: 0 }, { from: b, fromBerth: bb, to: a, toBerth: ab, path: back, secs: 0, pace: 0 }] });
  }
  // And those who only go out and come home again.
  for (const [n, p] of ports.entries()) {
    const free = (far: number, a: number) => { const q = p.quay.at(Math.sin(a) * far, GATE + 200 + Math.cos(a) * far); return C.clear(p.roads, q, 90) ? q : null; }, r = new Rng(hash32(p.s.seed, 0xf15)), loop = (far: number, side: number): V3[] | null => { for (let f = far; f > 260; f *= 0.72) { const a = free(f * 0.8, side * 0.75), b = free(f, side * 0.15), c = free(f * 0.8, -side * 0.5); if (a && b && c && C.clear(a, b, 90) && C.clear(b, c, 90)) return [p.roads.clone(), a, b, c, p.roads.clone()]; } return null; };
    for (const [k, [trade, berth, far]] of ([['fishing', HOME_BERTHS[0], 900], ['fishing', HOME_BERTHS[1], 1500], ['sights', OTHER_BERTH, 2600]] as const).entries()) { const way = loop(far * r.range(0.8, 1.2), k % 2 ? 1 : -1); yield; if (!way) continue; const path = yield* lay(C, way, p.quay, berth, p.quay, berth); make({ name: trade === 'sights' ? `${p.s.name} Sights and Spouts` : `${p.s.name} boats`, trade, kinds: [trade === 'sights' ? 'watcher' : r.pick(['smack', 'smack', 'proa'] as const)], pace: trade === 'sights' ? 8 : 6.5, dwell: 120, gap: 1, legs: [{ from: n, fromBerth: berth, to: n, toBerth: berth, path, secs: 0, pace: 0 }] }); }
  }
  return W;
}
/** What it costs to be carried so far, credits. */
export const fareOf = (l: Line, leg: number) => Math.round((18 + (l.legs[leg]!.path.long / 1000) * 0.16) * (l.trade === 'fast' ? 1.7 : l.trade === 'freight' ? 0.7 : 1));
/** Hours of a voyage, for a notice board. */
export const PEOPLE_SHIPS: Partial<Record<PeopleId, ShipKind>> = { veshi: 'junk', korrum: 'tramp', ithiri: 'proa', tessar: 'barge', nuumi: 'foil', thessil: 'clipper', kyth: 'paddle', unowned: 'foil' };
