import { hash32, Rng } from '../core/rng';
import type { Vec3 } from '../core/math';
import { AVENUE, DISTRICT, cellHash, roadHalf, type BlockKind, type CityLayout, type Ward } from './citylayout';
import { properName } from './names';

/**
 * What a map of a town needs to know besides its blocks: where a point is on the street grid, what the streets
 * and neighbourhoods are called, and how to get from one corner to another. Pure and seeded; nothing is drawn here.
 *
 * Streets are grid lines. Axis 0 is a line of constant x, running along y; axis 1 the other way round.
 */

/** Grid coordinates of a unit direction on a given cube face, in blocks. Carries on past the edges of the face. */
export function gridAt(N: number, face: number, x: number, y: number, z: number, out: { x: number; y: number }): boolean {
  const m = face === 0 ? x : face === 1 ? -x : face === 2 ? y : face === 3 ? -y : face === 4 ? z : -z;
  if (m < 0.35) return false;
  const a = face === 0 ? -z : face === 1 ? z : face === 5 ? -x : x, b = face === 2 ? -z : face === 3 ? z : y;
  out.x = ((Math.atan(a / m) / 0.7853981633974483 + 1) * N) / 2;
  out.y = ((Math.atan(b / m) / 0.7853981633974483 + 1) * N) / 2;
  return true;
}

/** The face a direction is on, with its place on the grid of that face. */
export function faceOf(N: number, x: number, y: number, z: number, out: { x: number; y: number }): number {
  const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z), f = a >= b && a >= c ? (x > 0 ? 0 : 1) : b >= c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
  gridAt(N, f, x, y, z, out);
  return f;
}

// ------------------------------------------------------------------------------------------------ names

const STEM = [
  'Lantern', 'Kettle', 'Copper', 'Tallow', 'Old Well', 'Marrow', 'Paper', 'Thimble', 'Plover', 'Saffron', 'Three Cats', 'Slow Bell', 'Orchard', 'Tinker', 'Blue Door', 'Mostly Straight', 'Apology', 'Second Thought', 'Button', 'Nettle',
  'Wet Paint', 'Umbrella', 'Goose', 'Long Lunch', 'Clockmaker', 'Pickle', 'Left Glove', 'Ferry', 'Nobody’s', 'Half Moon', 'Borrowed Ladder', 'Quiet', 'Aunt Perpetua', 'Candle', 'Soup', 'Honest Mistake', 'Rope', 'Salt', 'Late Again', 'Moth',
  'Cooper', 'Tuesday', 'Bramble', 'Loose Tooth', 'Mirror', 'Rumour', 'Barley', 'Good Enough', 'Windfall', 'Snail', 'Biscuit', 'Lost Hat', 'Garland', 'Hinge', 'Fig', 'Parade', 'Small Change', 'Tern', 'Whistle', 'Former River',
  'Weaver', 'Two Pears', 'Shortcut', 'Almanac', 'Damp', 'Cardigan', 'Needle', 'Fishbone', 'Low Ceiling', 'Juniper', 'Excuse', 'Mind the Step', 'Pepper', 'Drowsy', 'Compass', 'Eleven', 'Velvet', 'Gravel', 'Philosopher', 'Turnip',
];
const KIND = [['Street', 'Row', 'Walk', 'Passage', 'Street'], ['Lane', 'Road', 'Way', 'Steps', 'Lane']] as const;
const AVENUES = [
  'Committee Avenue', 'Avenue of the Lost Umbrella', 'Temporary Avenue', 'Harbour Avenue', 'Avenue of Reasonable Doubt', 'Foundry Avenue', 'Avenue of Minor Heroes', 'Long Avenue', 'Avenue of Mild Surprise', 'Orbit Avenue', 'Gardeners’ Avenue', 'Avenue of the Second Attempt',
  'Perigee Avenue', 'Avenue of Good Intentions', 'Station Avenue', 'Avenue of Unpaid Tolls', 'Meridian Avenue', 'Avenue of the Patient Horse', 'Observatory Avenue', 'Avenue of Several Statues', 'Lamplighters’ Avenue', 'Avenue of the Honest Clerk', 'Comet Avenue', 'Avenue of Polite Applause',
];
const BOULEVARDS = ['Founders’ Boulevard', 'Grand Boulevard', 'Boulevard of the Eventual Victory', 'Capital Boulevard', 'Boulevard of Ten Thousand Lamps', 'Landing Boulevard', 'Boulevard of the First Mistake', 'Republic Boulevard', 'Boulevard of Enormous Hats', 'Old Wall Boulevard', 'Boulevard of the Long Goodbye', 'Star Boulevard'];
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Which town a stretch of street belongs to, as a number. Great roads of a city world keep a name for four districts. */
function townOf(L: CityLayout, face: number, cx: number, cy: number, wide: boolean): number {
  if (L.world) return wide ? hash32(L.N, face, cx >> 7, cy >> 7) : hash32(L.N, face, cx >> 5, cy >> 5);
  const at = (x: number, y: number) => L.brief(face, x, y)?.site?.seed;
  return at(cx, cy) ?? at(cx - 1, cy) ?? at(cx, cy - 1) ?? L.terrain.cities[0]?.seed ?? 1;
}
/** What it says on the corner. The same line has one name right across a town, and no two streets of a town share one. */
export function streetName(L: CityLayout, face: number, axis: 0 | 1, line: number, at: number): string {
  const wide = line % AVENUE === 0, h = townOf(L, face, axis ? at : line, axis ? line : at, wide);
  if (line % DISTRICT === 0) return BOULEVARDS[mod(h + (line / DISTRICT) * 2 + axis, BOULEVARDS.length)]!;
  if (wide) return AVENUES[mod((h >>> 3) + (line / AVENUE) * 2 + axis, AVENUES.length)]!;
  const i = mod((h >>> 5) + axis * 37 + line * 7, STEM.length), ends = KIND[axis];
  return `${STEM[i]} ${ends[hash32(h, i, axis) % ends.length]}`;
}
/** Districts of a city world are named as their ports are. */
export const districtName = (L: CityLayout, face: number, cx: number, cy: number) => properName(new Rng(cellHash(face + 90, cx >> 5, cy >> 5, L.N)));

const WARD: Record<Ward, string> = { core: 'The heights', mid: 'Midtown', market: 'Market side', old: 'Old town', works: 'The works', garden: 'The gardens', suburb: 'The outskirts' };
export const wardName = (w: Ward) => WARD[w];
const TALL = ['The Tall One', 'The Reason for the Town', 'The Meeting Point', 'The Old Argument', 'The Big One', 'The Second Attempt', 'The Mayor’s Idea', 'The Only Thing on the Postcard', 'The Long View', 'The One You Can See'];
/** Parks, squares and the great thing in the middle. Null for places that have no name of their own. */
export function placeName(L: CityLayout, kind: BlockKind, key: number): string | null {
  const h = hash32(key, L.N, 0x9a3e);
  return kind === 'landmark' ? TALL[h % TALL.length]! : kind === 'park' ? `${STEM[h % STEM.length]} ${['Park', 'Green', 'Gardens', 'Common'][(h >>> 9) & 3]}` : kind === 'plaza' ? `${STEM[h % STEM.length]} ${['Square', 'Place', 'Circus', 'Court'][(h >>> 9) & 3]}` : null;
}

// ------------------------------------------------------------------------------------------------ streets

/** Lines with trains over them: avenues that run the same way, so that no two ever meet. */
export const railed = (L: { N: number; world: boolean }, face: number, axis: number, line: number) => axis === (cellHash(face, 9, 4, L.N) & 1) && (!L.world || (line >> 3) % 2 === 1);

export interface Snap { axis: 0 | 1; line: number; /** Block along it. */ at: number; x: number; y: number; far: number }

/** Finds ways along the streets of one cube face. Remembers which blocks are built, so asking again costs little. */
export class Streets {
  private built = new Map<number, boolean>();
  constructor(readonly L: Pick<CityLayout, 'N' | 'skyline'>) {}

  has(face: number, cx: number, cy: number): boolean {
    const { L } = this;
    if (cx < 0 || cy < 0 || cx >= L.N || cy >= L.N) return false;
    const k = (face * 8192 + cx) * 8192 + cy;
    let b = this.built.get(k);
    if (b === undefined) {
      if (this.built.size > 60_000) this.built.clear();
      this.built.set(k, (b = L.skyline(face, cx, cy) > 0));
    }
    return b;
  }
  /** Whether there is a street along `line` beside block `at`. */
  road(face: number, axis: 0 | 1, line: number, at: number) { return axis ? this.has(face, at, line) || this.has(face, at, line - 1) : this.has(face, line, at) || this.has(face, line - 1, at); }

  /** The nearest bit of street to a point, looking a few blocks each way. */
  snap(face: number, x: number, y: number): Snap | null {
    const cx = Math.floor(x), cy = Math.floor(y);
    let best: Snap | null = null;
    for (let ring = 0; ring < 7; ring++) {
      if (best && best.far < ring - 1) break;
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring || !this.has(face, cx + i, cy + j)) continue;
        const a = cx + i, b = cy + j;
        for (const [axis, line, at] of [[0, a, b], [0, a + 1, b], [1, b, a], [1, b + 1, a]] as const) {
          const px = axis ? Math.min(Math.max(x, at), at + 1) : line, py = axis ? line : Math.min(Math.max(y, at), at + 1), far = Math.hypot(px - x, py - y);
          if (!best || far < best.far - 1e-9) best = { axis, line, at, x: px, y: py, far };
        }
      }
    }
    return best;
  }

  /**
   * Corners to go by from one point to another, in blocks: x, y, x, y... Prefers wide roads and few turns.
   * Starts and ends on the street, not inside the block. Null if there is no way, or no streets.
   */
  route(face: number, x0: number, y0: number, x1: number, y1: number): number[] | null {
    const A = this.snap(face, x0, y0), B = this.snap(face, x1, y1), N = this.L.N;
    if (!A || !B) return null;
    if (A.axis === B.axis && A.line === B.line && A.at === B.at) return [A.x, A.y, B.x, B.y];
    const pad = 9, lx = Math.max(0, Math.floor(Math.min(A.x, B.x)) - pad), ly = Math.max(0, Math.floor(Math.min(A.y, B.y)) - pad), hx = Math.min(N, Math.ceil(Math.max(A.x, B.x)) + pad), hy = Math.min(N, Math.ceil(Math.max(A.y, B.y)) + pad);
    const w = hx - lx + 1, h = hy - ly + 1;
    // Right across a city world: two long straight roads will do.
    if (w * h > 90_000) return tidy([A.x, A.y, ...(A.axis ? [B.axis ? Math.round(B.x) : B.x, A.y, B.axis ? Math.round(B.x) : B.x, B.y] : [A.x, B.axis ? B.y : Math.round(B.y), B.x, B.axis ? B.y : Math.round(B.y)]), B.x, B.y]);
    const n = w * h * 2, cost = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap = new Heap();
    const easy = (line: number) => (roadHalf(line) > 15 ? 0.8 : roadHalf(line) > 8 ? 0.88 : 1), guess = (x: number, y: number) => (Math.abs(x - B.x) + Math.abs(y - B.y)) * 0.8, TURN = 0.22;
    const push = (x: number, y: number, axis: number, c: number, was: number) => {
      const k = ((y - ly) * w + (x - lx)) * 2 + axis;
      if (c >= cost[k]! - 1e-12) return;
      cost[k] = c; from[k] = was;
      heap.push(k, c + guess(x, y));
    };
    const ends = (s: Snap): [number, number, number][] => (s.axis ? [[s.at, s.line, Math.abs(s.x - s.at)], [s.at + 1, s.line, Math.abs(s.at + 1 - s.x)]] : [[s.line, s.at, Math.abs(s.y - s.at)], [s.line, s.at + 1, Math.abs(s.at + 1 - s.y)]]);
    for (const [x, y, d] of ends(A)) push(x, y, A.axis, d * easy(A.line), -1);
    const goal = ends(B);
    let best = Infinity, last = -1;
    for (let k = heap.pop(); k >= 0; k = heap.pop()) {
      if (done[k]) continue;
      if (heap.top >= best) break;
      done[k] = 1;
      const axis = k & 1, q = k >> 1, x = lx + (q % w), y = ly + Math.floor(q / w), c = cost[k]!;
      for (const [gx, gy, d] of goal) if (gx === x && gy === y) { const t = c + d * easy(B.line) + (axis === B.axis ? 0 : TURN); if (t < best) { best = t; last = k; } }
      for (let s = 0; s < 4; s++) {
        const to = s < 2 ? 1 : 0, e = s & 1 ? 1 : -1, nx = x + (to ? e : 0), ny = y + (to ? 0 : e), line = to ? y : x;
        if (nx < lx || ny < ly || nx > hx || ny > hy || !this.road(face, to as 0 | 1, line, to ? Math.min(x, nx) : Math.min(y, ny))) continue;
        push(nx, ny, to, c + easy(line) + (to === axis ? 0 : TURN), k);
      }
    }
    if (last < 0) return null;
    const back: number[] = [];
    for (let k = last; k >= 0; k = from[k]!) { const q = k >> 1; back.push(ly + Math.floor(q / w), lx + (q % w)); }
    return tidy([A.x, A.y, ...back.reverse(), B.x, B.y]);
  }
}
/** Drops corners that are not corners, and doubling back at either end. */
function tidy(p: number[]): number[] {
  const o: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i]!, y = p[i + 1]!, n = o.length;
    if (n >= 2 && Math.abs(o[n - 2]! - x) + Math.abs(o[n - 1]! - y) < 1e-9) continue;
    if (n >= 4 && Math.abs((o[n - 2]! - o[n - 4]!) * (y - o[n - 1]!) - (o[n - 1]! - o[n - 3]!) * (x - o[n - 2]!)) < 1e-9) o.length = n - 2;
    o.push(x, y);
  }
  return o;
}
/** Smallest first. */
class Heap {
  private k: number[] = [];
  private c: number[] = [];
  /** What the last one taken cost. */
  top = 0;
  push(k: number, c: number) {
    const { k: K, c: C } = this;
    let i = K.length;
    for (; i > 0; ) { const p = (i - 1) >> 1; if (C[p]! <= c) break; K[i] = K[p]!; C[i] = C[p]!; i = p; }
    K[i] = k; C[i] = c;
  }
  pop(): number {
    const { k: K, c: C } = this;
    if (!K.length) return -1;
    const out = K[0]!, k = K.pop()!, c = C.pop()!, n = K.length;
    const was = n ? C[0]! : c;
    if (n) {
      let i = 0;
      for (;;) { let j = i * 2 + 1; if (j >= n) break; if (j + 1 < n && C[j + 1]! < C[j]!) j++; if (C[j]! >= c) break; K[i] = K[j]!; C[i] = C[j]!; i = j; }
      K[i] = k; C[i] = c;
    }
    this.top = was;
    return out;
  }
}

/** Where along a chain of corners the nearest point to somebody is: the leg it is on, the point, and how far off. */
export function along(p: readonly number[], x: number, y: number, out: Vec3): number {
  let best = Infinity, leg = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i]!, ay = p[i + 1]!, dx = p[i + 2]! - ax, dy = p[i + 3]! - ay, l = dx * dx + dy * dy, t = l > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, px = ax + dx * t, py = ay + dy * t, d = Math.hypot(px - x, py - y);
    if (d < best) { best = d; leg = i / 2; out[0] = px; out[1] = py; }
  }
  out[2] = best;
  return leg;
}
