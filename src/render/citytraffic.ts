import * as THREE from 'three';
import { clamp, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Faction } from '../universe/civ';
import { DISTRICT, STYLE, Skin, cellHash, domeHeight, roadHalf, type CityLayout } from '../universe/citylayout';
import { inClear, trammed } from '../universe/transit';
import { dirToFace, faceDir } from '../universe/cubesphere';
import { PrismBag, CityStuff, freeTile, type KitUniforms } from './citykit';
import { FxFollow, SlowWork } from './life';
import { TownAir } from './life-town';
import { wardAt, type WardId } from '../universe/capital';
import { PLAIN, PLACES, VAN, VANS, WORK, dealt, hullOf, skyKind, vanSeed, type Patch, type Van } from '../universe/vans';
import { PAINT_GLSL } from './motor/paint';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import { VanLots, VanShapes } from './worktraffic';
import type { World } from './world';

const TILE = 8, REACH = 3400, FLOATS = 20;
/** Seconds a car takes to a block of street. Goes into an hour, which is when the clock starts over. */
const BLOCK = 12.5;
/** Slots a block of lane has for cars, and the share of the way between blocks they keep to, so that crossing streets take turns. */
const SLOTS = 3, WAVE = 0.4, BUSY = 0.62;
/** How far off cars on the ground are still drawn. By then they are specks. */
export const CARS = { low: 950, medium: 1400, high: 1700 }, carReach = (w: World) => CARS[w.quality] * (w.lean ?? 1);
/** From this far on a car is a dozen dots long, and a body, a cabin and its lamps are all there is to see of it. */
const SPECK = { low: 260, medium: 420, high: 560 };
/** Cars that can be out of the flow at one time, because somebody has them, has hit them, or is standing in front of them. */
const GONE = 64;
const carHash = (lane: number, id: number) => { let x = Math.imul(lane + 1, 73856093) ^ Math.imul(id + 1, 19349663); x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995); return (x ^ (x >>> 15)) >>> 0; };
/** Who is in a slot, 0 to 1. The shader does the same sum, so that a car can be found again by somebody who wants to get in. */
export const pickCar = (lane: number, id: number) => (carHash(lane, id) & 0xffff) / 65535;

/** Which of them work for a living, 0 to 255: those under WORK. Its own bits, so the shader and this cannot disagree. */
const works = (h: number) => ((h >>> 16) & 255) < WORK;
/** A car somebody could get into. Everything in planet axes. */
export interface Ride { pos: THREE.Vector3; fwd: THREE.Vector3; up: THREE.Vector3; seed: number; size: number; moving: boolean; take(): void }

/** One of the many, wherever the clock has it now. Reused: copy what is wanted. Planet axes. */
export interface Slot {
  kind: number; data: THREE.InstancedInterleavedBuffer; i: number; base: THREE.Vector3;
  /** Street and rail: which lane, who, and how many blocks its round trip has and it is into. */
  lane: number; id: number; trip: number; n: number; run: number;
  pos: THREE.Vector3; fwd: THREE.Vector3; up: THREE.Vector3; speed: number; seed: number; size: number;
}
/** A bit of the elevated line: middle, sides, half sizes. */
export interface Beam { pos: THREE.Vector3; side: THREE.Vector3; fwd: THREE.Vector3; hx: number; hy: number; hz: number }
/** How knocked about a car is, each 0 to 1, and whether it has burnt. */
export interface Dents { front: number; rear: number; left: number; right: number; burnt: number }
const dent = (a: Float32Array, i: number, d: Dents | null) => { const q = (v: number) => Math.round(clamp(v, 0, 1) * 31); a[i + 17] = d ? d.front : 0; a[i + 18] = d ? d.rear : 0; a[i + 19] = d ? q(d.left) + 32 * q(d.right) + 1024 * q(d.burnt) : 0; };

/** The numbers of one that goes its own way: place, nose and roof, looks, size, lamps, dents. */
function write(a: Float32Array, i: number, x: number, y: number, z: number, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, seed: number, size: number, on: number, d: Dents | null, coat = 0) {
  const van = seed >= VAN;
  a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = 0; a[i + 4] = fx; a[i + 5] = fy; a[i + 6] = fz; a[i + 7] = 1e6; a[i + 8] = ux; a[i + 9] = uy; a[i + 10] = uz; a[i + 11] = size; a[i + 12] = van ? seed % 1 : seed; a[i + 13] = on; a[i + 14] = coat; a[i + 15] = van ? Math.floor(seed) - VAN + 1 : 0; a[i + 16] = Kind.Own;
  dent(a, i, d);
}

/** What a bit of a car is made of. */
const Part = { Paint: 0, Glass: 1, Dark: 2, Front: 3, Rear: 4, Glow: 5, /** Only on taxis and the police. */ Roof: 6 } as const;
/** aT.x: how something moves. */
export const Kind = { Parked: 0, Air: 1, Street: 2, Own: 3, Rail: 4, Drone: 5 } as const;
/** Trains, trams and all they run on, for whoever might drive into them. The game puts them here: game/towns/transit.ts. */
export interface Lines {
  beams(p: THREE.Vector3, reach: number, fn: (b: Beam) => void): void;
  /** Every carriage near a point, by the middle of its floor. The one the player is in is left out. */
  cars(p: THREE.Vector3, reach: number, time: number, fn: (pos: THREE.Vector3, fwd: THREE.Vector3, up: THREE.Vector3, speed: number, hw: number, high: number, hz: number) => void): void;
}

/** The one number a car carries for its looks, out of its row: below 1 the ordinary car. Parked ones and those overhead say what they are; those in the lanes are asked by `van`. */
const seedOf = (a: ArrayLike<number>, i: number) => (a[i + 16]! < 1.5 && a[i + 19]! > 0 ? VAN + a[i + 19]! - 1 + Math.min(0.999, a[i + 12]!) : a[i + 12]!);
/** How the plain shell stretches to stand for each kind from far off, and the ordinary car first. */
const SIZES = [new THREE.Vector3(1, 1, 1), ...VANS.map((v) => { const h = hullOf(vanSeed(v, 0)); return new THREE.Vector3(h.x / PLAIN.x, (h.mid + h.y) / (PLAIN.mid + PLAIN.y), h.z / PLAIN.z); })];

/** A small flying car, nose toward +z, metres: a wedge lofted through a few stations, with a glass cabin and a pod at each corner. */
function carShape(plain: boolean): THREE.BufferGeometry {
  // Along, sill (half width, height), belt, shoulder, roof edge, middle of the roof. The cabin is where the last two rise.
  const S: readonly (readonly number[])[] = [
    [-2.62, 0.7, 0.42, 0.8, 0.6, 0.78, 0.74, 0.6, 0.78, 0.79], [-2.4, 0.84, 0.3, 0.97, 0.56, 0.93, 0.84, 0.72, 0.9, 0.92], [-1.75, 0.9, 0.22, 1, 0.5, 0.95, 0.86, 0.74, 0.98, 1.02],
    [-0.95, 0.92, 0.2, 1, 0.48, 0.94, 0.86, 0.62, 1.38, 1.43], [0.25, 0.92, 0.2, 0.99, 0.46, 0.93, 0.82, 0.6, 1.4, 1.46], [1.25, 0.9, 0.2, 0.98, 0.46, 0.9, 0.76, 0.68, 0.86, 0.9],
    [2.2, 0.84, 0.24, 0.93, 0.45, 0.82, 0.62, 0.62, 0.66, 0.69], [2.62, 0.62, 0.36, 0.72, 0.47, 0.64, 0.54, 0.5, 0.55, 0.565],
  ].filter((_, i) => !plain || i !== 1);
  const p: number[] = [], n: number[] = [], m: number[] = [], idx: number[] = [];
  const quad = (q: readonly (readonly number[])[], part: number, N?: readonly (readonly number[])[]) => {
    const o = p.length / 3, u = q[1]!.map((v, i) => v - q[0]![i]!), v = q[3]!.map((w, i) => w - q[0]![i]!), k = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...k) || 1;
    q.forEach((a, i) => { p.push(...a); n.push(...(N?.[i] ?? k.map((e) => e / l))); m.push(part); });
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  // The outline of half a station, from under the middle up to over it.
  const ring = (s: readonly number[]) => [[0, s[2]!], [s[1]!, s[2]!], [s[3]!, s[4]!], [s[5]!, s[6]!], [s[7]!, s[8]!], [0, s[9]!]];
  const last = S.length - 1, cabin = (z: number) => z > -1.8 && z < 1.2;
  for (const side of [1, -1]) {
    for (let j = 0; j < 5; j++) {
      // Smooth along the car, creased across it.
      const across = S.map((s) => { const r = ring(s), dx = r[j + 1]![0]! - r[j]![0]!, dy = r[j + 1]![1]! - r[j]![1]!, l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
      const normal = (i: number) => { const a = S[Math.max(0, i - 1)]!, b = S[Math.min(last, i + 1)]!, q = across[i]!, dz = b[0]! - a[0]!, mid = (s: readonly number[]) => { const r = ring(s); return [(r[j]![0]! + r[j + 1]![0]!) / 2, (r[j]![1]! + r[j + 1]![1]!) / 2]; }, ma = mid(a), mb = mid(b), slope = ((mb[0]! - ma[0]!) * q[0]! + (mb[1]! - ma[1]!) * q[1]!) / dz, l = Math.hypot(1, slope); return [(side * q[0]!) / l, q[1]! / l, -slope / l]; };
      for (let i = 0; i < last; i++) {
        const A = ring(S[i]!), B = ring(S[i + 1]!), za = S[i]![0]!, zb = S[i + 1]![0]!, c = [[side * A[j]![0]!, A[j]![1]!, za], [side * A[j + 1]![0]!, A[j + 1]![1]!, za], [side * B[j + 1]![0]!, B[j + 1]![1]!, zb], [side * B[j]![0]!, B[j]![1]!, zb]], N = [normal(i), normal(i), normal(i + 1), normal(i + 1)];
        const part = j === 0 ? Part.Glow : j === 1 ? Part.Dark : j === 3 && cabin((za + zb) / 2) ? Part.Glass : j === 4 && cabin((za + zb) / 2) && !(za > -1 && zb < 0.3) ? Part.Glass : Part.Paint;
        if (side > 0) quad([c[0]!, c[1]!, c[2]!, c[3]!], part, N); else quad([c[1]!, c[0]!, c[3]!, c[2]!], part, [N[1]!, N[0]!, N[3]!, N[2]!]);
      }
    }
    for (const [i, z] of [[0, -1], [last, 1]] as const) {
      const r = ring(S[i]!), at = (k: number) => [side * r[k]![0]!, r[k]![1]!, S[i]![0]!], q = [at(0), at(1), at(2), [0, r[2]![1]!, S[i]![0]!]], u = [[0, r[2]![1]!, S[i]![0]!], at(2), at(4), at(5)];
      for (const [f, part] of [[q, Part.Dark], [u, !plain ? Part.Paint : z > 0 ? Part.Front : Part.Rear]] as const) quad(side * z > 0 ? f : [...f].reverse(), part);
    }
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, part: number, under = part) => {
    const c = (i: number, j: number, k: number) => [x + i * w / 2, y + j * h / 2, z + k * d / 2];
    quad([c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)], part); quad([c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)], part);
    quad([c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)], part); quad([c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)], part);
    quad([c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)], part); quad([c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)], under);
  };
  if (!plain) {
    box(0, 1.5, -0.4, 0.86, 0.13, 0.24, Part.Roof);
    for (const x of [-1, 1]) {
      for (const z of [-1.62, 1.55]) box(x * 0.97, 0.36, z, 0.3, 0.3, 1.0, Part.Dark, Part.Glow);
      box(x * 0.76, 0.58, 2.42, 0.34, 0.07, 0.2, Part.Front);
      box(x * 0.72, 0.84, -2.5, 0.5, 0.07, 0.12, Part.Rear);
      box(x * 1.06, 0.93, 0.72, 0.2, 0.09, 0.14, Part.Dark);
      box(x * 0.93, 0.68, 0.15, 0.09, 0.03, 0.2, Part.Dark);
    }
    box(0, 1.03, -2.3, 1.5, 0.05, 0.32, Part.Paint);
    for (const x of [-0.55, 0.55]) box(x, 0.97, -2.3, 0.06, 0.12, 0.24, Part.Dark);
  }
  return shapeOf(p, n, plain ? m.map((v) => v + 10) : m, idx);
}
function shapeOf(p: number[], n: number[], m: number[], idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(m, 1));
  g.setIndex(idx);
  return g;
}
/** Flat-sided pieces, one quad at a time. */
class Flat {
  p: number[] = []; n: number[] = []; m: number[] = []; idx: number[] = [];
  quad(q: readonly (readonly number[])[], part: number) {
    const o = this.p.length / 3, u = q[1]!.map((v, i) => v - q[0]![i]!), v = q[3]!.map((w, i) => w - q[0]![i]!), k = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...k) || 1;
    for (const a of q) { this.p.push(...a); this.n.push(...k.map((e) => e / l)); this.m.push(part); }
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** A box by its middle and full size, in any frame: X, Y, Z are its sides and O where they start from. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, part: number, X: readonly number[] = [1, 0, 0], Y: readonly number[] = [0, 1, 0], Z: readonly number[] = [0, 0, 1], O: readonly number[] = [0, 0, 0]) {
    const c = (i: number, j: number, k: number) => { const a = x + (i * w) / 2, b = y + (j * h) / 2, e = z + (k * d) / 2; return [0, 1, 2].map((t) => O[t]! + X[t]! * a + Y[t]! * b + Z[t]! * e); };
    for (const q of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]] as const) this.quad(q.map(([i, j, k]) => c(i, j, k)), part);
  }
}
/** The same seen from streets away: sill to shoulder, glass above, lamps at the ends. A seventh of the triangles, and there are thousands of them. */
function speckShape(): THREE.BufferGeometry {
  const f = new Flat(), W = 0.96, side = (x: number, part: number, a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]) => { const q = [a, b, c, d].map(([y, z, w]) => [x * w!, y!, z!]); f.quad(x > 0 ? q : q.reverse(), part); };
  for (const x of [1, -1]) {
    side(x, Part.Dark, [0.2, -2.4, 0.85], [0.48, -2.4, W], [0.48, 2.4, W * 0.93], [0.24, 2.4, 0.8]);
    side(x, Part.Paint, [0.48, -2.62, W * 0.9], [0.84, -2.5, W * 0.95], [0.66, 2.4, W * 0.88], [0.48, 2.5, W * 0.9]);
    side(x, Part.Glass, [0.86, -1.7, 0.95], [1.4, -0.95, 0.66], [1.42, 0.25, 0.64], [0.8, 1.2, 0.88]);
  }
  const over = (part: number, y0: number, z0: number, w0: number, y1: number, z1: number, w1: number) => f.quad([[-w0, y0, z0], [-w1, y1, z1], [w1, y1, z1], [w0, y0, z0]], part);
  f.quad([[-0.8, 0.22, 2.4], [-0.8, 0.22, -2.4], [0.8, 0.22, -2.4], [0.8, 0.22, 2.4]], Part.Glow);
  over(Part.Paint, 0.84, -2.5, 0.9, 0.95, -1.7, 0.95); over(Part.Glass, 0.95, -1.7, 0.95, 1.42, -0.95, 0.66); over(Part.Paint, 1.42, -0.95, 0.66, 1.45, 0.25, 0.64); over(Part.Glass, 1.45, 0.25, 0.64, 0.86, 1.2, 0.86); over(Part.Paint, 0.86, 1.2, 0.86, 0.6, 2.5, 0.8);
  f.quad([[-0.8, 0.3, 2.5], [0.8, 0.3, 2.5], [0.8, 0.6, 2.5], [-0.8, 0.6, 2.5]], Part.Front); f.quad([[0.86, 0.3, -2.6], [-0.86, 0.3, -2.6], [-0.86, 0.84, -2.5], [0.86, 0.84, -2.5]], Part.Rear);
  return shapeOf(f.p, f.n, f.m.map((v) => v + 10), f.idx);
}
/** A courier with four fans and somebody's dinner. */
function droneShape(): THREE.BufferGeometry {
  const f = new Flat();
  f.box(0, 0.1, 0, 0.42, 0.16, 0.62, Part.Paint);
  f.box(0, -0.2, 0, 0.44, 0.38, 0.44, Part.Glow + 2);
  f.box(0, 0.1, 0.33, 0.2, 0.08, 0.06, Part.Front);
  f.box(0, 0.1, -0.33, 0.2, 0.06, 0.04, Part.Rear);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const c = Math.SQRT1_2;
    f.box(0, 0.14, 0.42, 0.06, 0.05, 0.6, Part.Dark, [c * z, 0, -c * x], [0, 1, 0], [c * x, 0, c * z]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, b = ((i + 1) / 6) * 6.2832, X = x * 0.52, Z = z * 0.52, P = (t: number, r: number, y: number) => [X + Math.cos(t) * r, y, Z + Math.sin(t) * r]; f.quad([P(a, 0.3, 0.1), P(a, 0.3, 0.24), P(b, 0.3, 0.24), P(b, 0.3, 0.1)], Part.Dark); f.quad([P(a, 0.3, 0.2), P(a, 0.02, 0.2), P(b, 0.02, 0.2), P(b, 0.3, 0.2)], Part.Glass); }
  }
  return shapeOf(f.p, f.n, f.m, f.idx);
}
/** What stands at a kerb, for a throw: its number from 1, or 0 for the ordinary car. Nobody leaves a parade float there. */
const NOT = new Set<Van>(['bus', 'pageant', 'sweeper', 'carrier', 'dray', 'cab']);
function standing(p: Patch, k: number) { const q = (k * 91.7) % 1; if (q > 0.36) return 0; const v = dealt(p, false)[Math.floor((q / 0.36) * PLACES)]!; return NOT.has(VANS[v - 1]!) ? 0 : v; }
const vec = new THREE.Vector3();
const SHAPE_KEYS = ['position', 'normal', 'aPart'] as const;

/** Cars within this of the camera are drawn in full, the rest as a plain shell. Nobody can tell from there. */
const CLOSE = 130;
/** Most stretches of road and parked cars that can be close at once. */
const MANY = 900;
interface Tile { group: THREE.Group; /** Those on the street, parked or not: a list of numbers for each lot. */ lots: THREE.InstancedInterleavedBuffer[]; /** Those overhead. */ high: THREE.InstancedInterleavedBuffer[]; /** Couriers. */ small: THREE.InstancedInterleavedBuffer[]; far: number; dead: boolean }

/** Cars in the lanes between towers, parked ones along the kerb, freight overhead, and the glass over airless towns. */
export class CityTraffic {
  private root = new THREE.Group();
  private sky: FxFollow;
  private shape = carShape(false);
  /** For the ones overhead. */
  private light = carShape(true);
  private speck = speckShape();
  private drone = droneShape();
  /** Omnibuses, drays and the like. */
  private vans = new VanShapes({ pen: () => new Flat(), shape: (f) => shapeOf(f.p, f.n, f.m, f.idx), mesh: (g, data) => this.meshOf(g, data, 0, 600), floats: FLOATS });
  private yard = new VanLots(this.vans);
  private known = new Map<number, { seed: number; at: number }>();
  /** What the town round the player is for, and whether its lamps are lit. */
  private town: Patch = 'court'; private ward: WardId | null = null; private mix: { value: number[] } = { value: new Array<number>(PLACES).fill(1) };
  /** Whether a ward of Venar Prime has got rid of the Paramount, whose people then do not drive about in it. Set by game/capital/motor. */ static free: (w: WardId | null) => boolean = () => false;
   private dark = false; private round = 0;
  lines: Lines | null = null;
  /** Birds, steam and smoke. */
  private air: TownAir;
  private mat: THREE.MeshStandardMaterial;
  private tiles = new Map<number, Tile>();
  private work = new SlowWork();
  private last = new THREE.Vector3(1e12, 0, 0);
  private hull: CityStuff | null = null;
  private hullGeos: THREE.BufferGeometry[] = [];
  private barges: THREE.Group[] = [];
  private domes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private d: Vec3 = [0, 0, 0];
  private e: Vec3 = [0, 0, 0];
  private vx = new THREE.Vector3();
  private vy = new THREE.Vector3();
  private vz = new THREE.Vector3();

  private gone = Array.from({ length: GONE }, () => new THREE.Vector2(-9, 0));
  private goner = 0;
  /** A bit for each of those, so that everybody else need not look through the list. */
  private bits = new Uint32Array(32);
  private clock: { value: number };

  constructor(private world: World, private body: PlanetBody, private layout: CityLayout, private faction: Faction, kit: KitUniforms) {
    this.clock = kit.uClock;
    body.group.add(this.root);
    this.root.add(this.yard.group);
    this.sky = new FxFollow(body.group);
    world.fx.add(this.sky);
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.35 }), body.lit, {
      key: 'citycar', uniforms: { uClock: kit.uClock, uCLight: kit.uCLight, uHull: { value: new THREE.Color(...faction.hull) }, uGone: { value: this.gone }, uBits: { value: this.bits }, uMix: this.mix, uSize: { value: SIZES } },
      vertPars: /* glsl */ `
        attribute vec4 aA, aB, aU, aK, aT; attribute float aPart; uniform float uClock; uniform vec3 uSunV, uPC; uniform vec2 uGone[${GONE}]; uniform uint uBits[32]; uniform float uMix[${PLACES}]; uniform vec3 uSize[${SIZES.length}]; flat varying vec3 vCoat, vCoat2; flat varying vec4 vDent; varying vec3 vL; varying vec4 vK; flat varying float vPart, vKind, vWork; varying float vFar;
        mat3 carM; vec3 carO, carW; float carS;
        void carPlace() {
          // aT: 0 parked, 1 in the air, 2 on the street; where on its round trip this stretch is, how long that is, which street.
          float parked = step(1e5, aB.w), street = step(1.5, aT.x) * step(aT.x, 2.5), rail = step(3.5, aT.x) * step(aT.x, 4.5), drone = step(4.5, aT.x), grid = street + rail + drone, run = aA.w + uClock / aB.w, t = parked > 0.5 ? aA.w : fract(run), len = length(aB.xyz), here = 1.0, work = aT.x < 1.5 ? aT.w : 0.0;
          vec3 F = aB.xyz / len, U = normalize(aU.xyz - F * dot(F, aU.xyz)), S = cross(U, F), at = F * (len * t); vK = aK; vKind = aT.x;
          if (grid > 0.5) {
            float id = mod(aT.y - floor(run), aT.z), k; uint x = uint(aT.w + 1.0) * 73856093u ^ uint(id + 1.5) * 19349663u;
            x ^= x >> 13; x *= 0x5bd1e995u; x ^= x >> 15; k = float(x & 0xffffu) / 65535.0;
            here = step(k, rail > 0.5 ? 0.42 : drone > 0.5 ? 0.3 : ${BUSY}); vK.x = fract(k * 57.31); if (street > 0.5 && ((x >> 16) & 255u) < ${WORK}u) work = uMix[int((x >> 24) & 31u)];
            if ((uBits[(x >> 21) & 31u] >> ((x >> 16) & 31u) & 1u) == 1u) for (int i = 0; i < ${GONE}; i++) if (abs(uGone[i].x - aT.w) < 0.5 && abs(uGone[i].y - id) < 0.5) here = 0.0;
          }
          // Where the road ends, round to the other side of it.
          float lane = aK.w, turn = abs(aK.z), z = lane * 1.5708, th = 0.0, d = t * len;
          if (parked < 0.5 && turn > 1.5 && d > len - z) { th = (d - len + z) / lane; at = F * (len - z + sin(th) * lane); }
          else if (parked < 0.5 && mod(turn, 2.0) > 0.5 && d < z) { th = d / lane - 1.5708; at = F * (z + sin(th) * lane); }
          at += S * (lane * (cos(th) - 1.0)) - U * (sign(aK.z) * 1.6 * (1.0 - cos(th)) * (1.0 - min(grid, 1.0)));
          F = F * cos(th) - S * sin(th); S = cross(U, F);
          carM = mat3(S, U, F);
          carO = aA.xyz + at + U * (sin(uClock * 0.7 + aK.x * 40.0) * (street > 0.5 ? 0.04 : rail > 0.5 ? 0.0 : drone > 0.5 ? 0.35 : 0.12) * (1.0 - parked));
          vec3 v = (modelViewMatrix * vec4(carO, 1.0)).xyz; vFar = length(v); vec3 q = v - uPC;
          // Exactly one of the two shapes is there at any distance. Those overhead only have the one.
          here *= abs(aT.x - 1.0) < 0.5 ? 1.0 : aPart > 9.0 ? step(${CLOSE}.0, vFar) : aT.x > 2.5 ? 1.0 : 1.0 - step(${CLOSE}.0, vFar);
          // Those that work are drawn by themselves when they are near, and are a taller shell when they are not.
          vWork = abs(aT.x - 3.0) < 0.5 ? aK.w : work; carW = work > 0.5 ? uSize[int(work + 0.5)] : vec3(1.0); if (work > 0.5 && (aPart < 9.5 || (abs(aT.x - 1.0) < 0.5 && vFar < ${CLOSE}.0))) here = 0.0;
          // Somebody had it painted: two colours of four bits a part, in the place where the others keep which way they turn.
          vCoat = vec3(-1.0); vCoat2 = vec3(0.0); if (abs(aT.x - 3.0) < 0.5 && aK.z > 0.5) { float q = aK.z - 1.0; vec3 a = mod(floor(q / vec3(1.0, 16.0, 256.0)), 16.0) / 15.0, b = mod(floor(q / vec3(4096.0, 65536.0, 1048576.0)), 16.0) / 15.0; vCoat = a * a; vCoat2 = b * b; }
          float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q)), air = 1.0 - min(1.0, parked + grid);
          // Gone before it is too small to be a car: a speck in the sky is not traffic. After dark the lamps carry further.
          float seen = air > 0.5 ? mix(850.0, 1700.0, night) : drone > 0.5 ? 130.0 : ${carReach(world)}.0;
          carS = mix(1.0, 1.0 + 0.35 * night * smoothstep(400.0, 1700.0, vFar), air) * aU.w * here * (1.0 - smoothstep(air > 0.5 ? 0.6 : 0.85, 1.0, vFar / seen));
          // No sign on the roof of an ordinary car.
          if (abs(mod(aPart, 10.0) - 6.0) < 0.5 && (vK.x < 0.9 || vWork > 0.5)) carS = 0.0;
          // Nobody in the saddle of a parked one.
          if ((abs(vWork - ${VANS.indexOf('bike') + 1}.0) < 0.5 || abs(vWork - ${VANS.indexOf('trike') + 1}.0) < 0.5) && aPart > 6.5 && aPart < 8.5 && aK.y < 0.5 && !(vWork > ${VANS.indexOf('bike') + 1}.5 && position.y > 1.0 && position.z < -0.8)) carS = 0.0;
          vDent = abs(aT.x - 3.0) < 0.5 ? vec4(aT.y, aT.z, mod(aT.w, 32.0) / 31.0 + 2.0 * floor(mod(aT.w, 1024.0) / 32.0), floor(aT.w / 1024.0) / 31.0) : vec4(0.0);
        }
        // Knocked in where it was hit: shorter, buckled, the lid up and flapping.
        vec3 crumple(vec3 p, inout vec3 n) {
          float f = vDent.x, b = vDent.y, r = floor(vDent.z * 0.5) / 31.0, l = mod(vDent.z, 2.0), s = aK.x * 40.0;
          if (f + b + r + l < 0.01) return p;
          vec3 w = vec3(sin(p.y * 9.0 + p.z * 4.1 + s), sin(p.x * 6.3 + p.z * 5.2 + s * 1.7), sin(p.x * 7.7 + p.y * 8.3 + s * 2.3)), q = p;
          float kf = f * smoothstep(0.7, 2.5, p.z), kb = b * smoothstep(-0.9, -2.5, p.z), kr = r * smoothstep(0.25, 1.0, p.x) * (0.75 + 0.35 * w.y), kl = l * smoothstep(0.25, 1.0, -p.x) * (0.75 + 0.35 * w.y);
          q.z += -kf * (0.62 + 0.34 * w.x) + kb * (0.55 + 0.3 * w.x); q.x += -kr * 0.34 + kl * 0.34 + (kf + kb) * 0.13 * w.z; q.y += (kf + kb) * 0.13 * w.y - (kr + kl) * 0.05 * w.x;
          if (p.y > 0.58 && p.z > 1.9) q.y += max(0.0, f - 0.4) * (0.62 + 0.07 * sin(uClock * 21.0) * sin(uClock * 5.0));
          n = normalize(n + w * min(1.0, kf + kb + kr + kl) * 0.55); return q;
        }`,
      vertNormal: 'carPlace(); vec3 bent = crumple(position, objectNormal); objectNormal = carM * objectNormal; vL = position; vPart = mod(aPart, 10.0);',
      vertBegin: 'transformed = carO + carM * (bent * carS * carW);',
      fragPars: PAINT_GLSL + 'uniform float uClock; uniform vec3 uCLight, uHull; flat varying vec3 vCoat, vCoat2; flat varying vec4 vDent; varying vec3 vL; varying vec4 vK; flat varying float vPart, vKind, vWork; varying float vFar; float cGlass; vec3 cGlow;',
      color: /* glsl */ `
        {
          float s = vK.x; vec3 q = -vViewPosition - uPC; float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q));
          vec3 paint = s < 0.34 ? vec3(0.5, 0.51, 0.52) : s < 0.5 ? vec3(0.035, 0.037, 0.042) : s < 0.66 ? uHull * 0.8 : s < 0.78 ? vec3(0.3, 0.05, 0.035) : s < 0.9 ? vec3(0.05, 0.13, 0.22) : s < 0.965 ? vec3(0.55, 0.36, 0.08) : mix(vec3(0.55, 0.56, 0.58), vec3(0.02, 0.03, 0.07), step(abs(vL.z - 0.1), 1.0));
          bool rail = abs(vKind - 4.0) < 0.5, drone = vKind > 4.5;
          // Trains are in the town's own colours, with a pale stripe under the windows.
          if (rail) paint = mix(uHull * 0.75 + 0.05, vec3(0.62), smoothstep(0.03, 0.0, abs(vL.y - 0.86) - 0.1) + step(2.2, vL.y));
          if (drone) paint = vPart > 6.5 ? mix(vec3(0.36, 0.22, 0.1), vec3(0.6, 0.55, 0.45), step(abs(vL.x), 0.03)) : s < 0.5 ? vec3(0.6) : uHull;
          bool van = vWork > 0.5;
          if (van) {
            // Omnibuses in the town's colour under cream; the rest in whatever the yard had, and loads in no colour anybody chose.
            float g = fract(s * 7.31), rust = 0.5 + 0.5 * sin(vL.x * 5.0 + vL.z * 3.1 + s * 20.0) * sin(vL.y * 7.0 - vL.z * 1.7); vec3 crate = mix(vec3(0.34, 0.2, 0.09), vec3(0.5, 0.36, 0.18), fract(floor(vL.z * 1.28 + 9.2) * 0.37 + step(0.0, vL.x) * 0.51));
            vec3 box = g < 0.25 ? vec3(0.36, 0.08, 0.05) : g < 0.5 ? vec3(0.06, 0.18, 0.3) : g < 0.75 ? vec3(0.1, 0.24, 0.14) : vec3(0.5, 0.3, 0.06);
            if (vWork > 6.5) paint = motorPaint(vWork, vPart, s, vL, uHull, rust);
            else if (vWork < 1.5) paint = mix(uHull * 0.7 + 0.06, vec3(0.62, 0.58, 0.48), step(1.24, vL.y));
            else if (vWork < 2.5) paint = vPart > 7.5 ? mix(vec3(0.12, 0.26, 0.3), vec3(0.42, 0.12, 0.08), g) : vPart > 6.5 ? crate : mix(vec3(0.6, 0.57, 0.5), uHull, 0.25);
            else if (vWork < 3.5) paint = vPart > 7.5 ? vec3(0.3, 0.07, 0.06) : vPart > 6.5 ? mix(box * 0.9, vec3(0.6, 0.55, 0.44), 0.5 * step(0.5, fract(vL.x * 1.65 + 0.25))) : box * 0.55 + 0.02;
            else if (vWork < 4.5) paint = vPart > 7.5 ? vec3(0.1, 0.09, 0.07) : vPart > 6.5 ? vec3(0.5) : vec3(0.55, 0.34, 0.05);
            else if (vWork < 5.5) paint = vPart > 7.5 ? box * 0.6 : vPart > 6.5 ? box * (0.75 + 0.35 * rust) : vec3(0.2, 0.22, 0.24) + uHull * 0.2;
            else paint = vPart > 7.5 ? vec3(0.27, 0.28, 0.28) * (0.6 + 0.6 * rust) : vPart > 6.5 ? mix(vec3(0.2, 0.085, 0.035), vec3(0.32, 0.3, 0.27), rust * rust) : mix(vec3(0.34, 0.25, 0.05), vec3(0.16, 0.08, 0.04), 0.7 * rust);
          }
          if (vCoat.x >= 0.0) { float two = vWork > 0.5 ? step(6.5, vPart) * step(vPart, 7.5) + 0.45 * step(7.5, vPart) : smoothstep(0.02, 0.0, abs(vL.y - 0.62) - 0.05) * step(0.5, abs(vL.x)); paint = mix(vCoat, vCoat2, two); }
          cGlass = step(abs(vPart - 1.0), 0.5); float dark = step(abs(vPart - 2.0), 0.5) + step(2.5, vPart) * step(vPart, 6.5);
          // Doors, a pillar behind the seats, and a line along the side that catches the light.
          float seam = (1.0 - smoothstep(0.008, 0.02, min(abs(vL.z - 0.98), abs(vL.z + 0.62)))) * step(0.5, abs(vL.x)) * step(vL.y, 0.86);
          float pillar = cGlass * step(abs(vL.z + 0.1), 0.05) * step(0.55, abs(vL.x));
          if (rail) { float d = abs(abs(vL.z) - 3.4); seam = (1.0 - smoothstep(0.02, 0.05, abs(d - 0.75))) * step(1.0, abs(vL.x)) * 0.8; pillar = cGlass * step(0.93, fract(vL.z / 1.7 + 0.5)); cGlass *= 1.0 - pillar; }
          if (drone || van) { seam = pillar = 0.0; }
          diffuseColor.rgb = mix(mix(paint * (1.0 - 0.75 * seam), vec3(0.02, 0.024, 0.028), max(cGlass, pillar)), vec3(0.03, 0.031, 0.034), min(dark, 1.0));
          // Scraped to the metal where it was hit, one eye out, and black all over once it has burnt.
          float hurt = clamp(vDent.x * smoothstep(0.9, 2.4, vL.z) + vDent.y * smoothstep(-0.9, -2.4, vL.z) + floor(vDent.z * 0.5) / 31.0 * smoothstep(0.5, 1.0, vL.x) + mod(vDent.z, 2.0) * smoothstep(0.5, 1.0, -vL.x), 0.0, 1.0);
          float scar = smoothstep(0.55, 0.8, hurt * 0.75 + 0.35 * sin(vL.y * 31.0 + sin(vL.z * 9.0) * 2.0) * sin(vL.z * 3.7 + vL.x * 5.0 + s * 30.0)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.24, 0.23, 0.22), vec3(0.02), step(0.5, fract(s * 13.0 + vL.z))), scar * (1.0 - cGlass));
          if (cGlass > 0.5 && hurt + vDent.w > 0.35) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.34, 0.35), 0.7 * step(0.86, abs(sin(vL.x * 17.0 + sin(vL.z * 13.0) * 3.0) * cos(vL.z * 11.0 + vL.y * 19.0))));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.01) + 0.02 * step(0.9, sin(vL.z * 41.0) * sin(vL.x * 37.0)), vDent.w * 0.93);
          float dead = vPart > 3.5 ? step(0.45, vDent.y) : step(0.3, vDent.x) * step(vL.x * (s < 0.5 ? 1.0 : -1.0), 0.0) + step(0.75, vDent.x);
          float on = vK.y * mix(0.35, 1.0, night), far = smoothstep(150.0, 900.0, vFar);
          cGlow = vec3(1.0, 0.93, 0.82) * step(abs(vPart - 3.0), 0.5) * mix(van ? 1.0 : step(0.45, abs(vL.x)), 1.0, far) * 9.0 * on;
          cGlow *= 1.0 - min(1.0, dead); on *= vPart > 3.5 && vPart < 4.5 ? 1.0 - min(1.0, dead) : 1.0;
          cGlow += vec3(1.0, 0.05, 0.025) * step(abs(vPart - 4.0), 0.5) * mix(1.0, 2.0, far) * 3.0 * on;
          cGlow += uCLight * step(abs(vPart - 5.0), 0.5) * (0.05 + 0.75 * (vWork > 6.5 ? 0.7 : smoothstep(0.5, 0.7, abs(vL.x)))) * mix(1.0, 0.45, night) * on;
          // The roof: a lit sign on a taxi, a slow pair of lamps on the police.
          if (abs(vPart - 6.0) < 0.5) cGlow += (s < 0.965 ? vec3(1.0, 0.8, 0.35) * 2.0 : step(0.0, sin(uClock * 7.0) * vL.x) * (vL.x > 0.0 ? vec3(0.1, 0.25, 1.0) : vec3(1.0, 0.06, 0.05)) * 7.0) * on;
          if (rail) cGlow += vec3(1.0, 0.86, 0.62) * cGlass * step(1.2, abs(vL.x)) * mix(0.12, 0.85, night) * (0.8 + 0.2 * step(0.5, fract(vL.z / 1.7)));
          // Night seats have a lamp over them, and anything slow has one that says so.
          if (van) { cGlow += vec3(1.0, 0.8, 0.52) * cGlass * night * on * (vWork < 1.5 ? 0.75 : 0.06) + vec3(1.0, 0.5, 0.06) * step(8.5, vPart) * step(0.0, sin(uClock * 6.0 + s * 40.0)) * 7.0 * vK.y * (vWork > 6.5 ? 0.0 : 1.0); if (vWork > 6.5) cGlow += motorGlow(vWork, vPart, vL, uClock, s, night) * vK.y; }
          // Somebody is in there, by the light of the dashboard.
          cGlow += vec3(0.3, 0.6, 0.8) * cGlass * 0.03 * on * night;
        }`,
      rough: 'roughnessFactor = mix(vPart > 1.5 && vPart < 6.5 ? 0.6 : vWork > 0.5 && vWork < 6.5 && vPart > 6.5 ? 0.6 : 0.26, 0.06, cGlass); if (vWork > 6.5) roughnessFactor = mix(motorRough(vWork, vPart, vL), 0.06, cGlass); if (vCoat.x >= 0.0) roughnessFactor = min(roughnessFactor, 0.2);', emissive: 'totalEmissiveRadiance += cGlow;',
    });
    this.air = new TownAir(world, body, this.root, layout);
    const big = layout.terrain.cities.some((c) => c.radius > 900);
    if (layout.world || big) this.freight(kit, layout.world ? 14 : 1);
    for (const c of layout.terrain.cities) if (c.dome) this.dome(c);
  }

  /** Nobody drives into a battle, and whoever was parked there has moved it. */ still = false;
  update(_dt: number, time: number, f: THREE.Vector3, near: boolean) {
    if (this.still) near = false;
    this.root.visible = near;
    for (const d of this.domes) d.visible = near;
    this.air.update(time, f, near);
    if (!near) return;
    if (this.last.distanceToSquared(f) > 150 * 150) {
      this.last.copy(f);
      this.sweep(f);
    }
    this.mend();
    if (f.length() - this.layout.R < 9000) { this.sift(f); this.gather(f); }
    this.deliver(f);
    this.work.run(3);
    if (this.barges.length) this.fly(time, f);
  }

  // Cars.

  private sweep(f: THREE.Vector3) {
    const L = this.layout, R = L.R, r = f.length(), up = f.clone().divideScalar(r), h = r - R - this.body.heightAt(up);
    if (h < REACH) { const c = L.toCell(up.x, up.y, up.z), site = L.world ? null : L.terrain.cityAt(up.x, up.y, up.z, 1.4) ?? null; if (L.world || site) { this.ward = wardAt(L, c.face, c.cx, c.cy); this.town = this.ward ? `ward/${this.ward}` : L.scheme({ face: c.face, cx: c.cx, cy: c.cy, site }).purpose; this.deal(); } }
    const want = new Set<number>(), side = (TILE * R * Math.PI * 0.5) / L.N, near = new Map<number, number>();
    if (h < REACH) {
      const e = new THREE.Vector3(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(), n = up.clone().cross(e), q = new THREE.Vector3(), flat = Math.sqrt(REACH * REACH - Math.max(h, 0) ** 2), m = Math.ceil(flat / (side * 0.45));
      for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
        const d = Math.hypot(i, j) * side * 0.45;
        if (d > flat) continue;
        q.copy(up).addScaledVector(e, (i * side * 0.45) / R).addScaledVector(n, (j * side * 0.45) / R).normalize();
        if (!L.world && !L.terrain.cityAt(q.x, q.y, q.z, 1.2)) continue;
        const c = dirToFace(q.x, q.y, q.z), last = L.N / TILE - 1, k = (c.face * 8192 + Math.min(last, Math.floor(((c.u + 1) * L.N) / 2 / TILE))) * 8192 + Math.min(last, Math.floor(((c.v + 1) * L.N) / 2 / TILE));
        want.add(k);
        near.set(k, Math.min(near.get(k) ?? 1e9, d));
      }
    }
    for (const [k, t] of this.tiles) if (!want.has(k)) {
      this.drop(t);
      this.tiles.delete(k);
    }
    for (const k of [...want].sort((a, b) => near.get(a)! - near.get(b)!)) if (!this.tiles.has(k)) {
      const t: Tile = { group: new THREE.Group(), lots: [], high: [], small: [], far: near.get(k)!, dead: false };
      this.tiles.set(k, t);
      this.work.add(this.fill(k, t));
    }
    for (const [k, t] of this.tiles) {
      t.far = near.get(k)! + Math.max(h, 0) - side * 0.75;
    }
  }

  private deal() { const t = dealt(this.town, this.dark, CityTraffic.free(this.ward)), m = this.mix.value; for (let i = 0; i < PLACES; i++) m[i] = t[i]!; }

  private *fill(key: number, t: Tile): Generator<void, void> {
    const L = this.layout, N = L.N, T = L.terrain, face = Math.floor(key / 67108864), x0 = (Math.floor(key / 8192) % 8192) * TILE, y0 = (key % 8192) * TILE;
    const dir = (cx: number, cy: number): Vec3 => faceDir(face, (cx * 2) / N - 1, (cy * 2) / N - 1, [0, 0, 0]);
    const c = dir(x0 + TILE / 2, y0 + TILE / 2), anchor = c.map((v) => v * L.R) as Vec3, out: number[] = [], still: number[] = [];
    const pos = (d: Vec3, h: number): Vec3 => [d[0] * (L.R + h) - anchor[0], d[1] * (L.R + h) - anchor[1], d[2] * (L.R + h) - anchor[2]];
    for (let axis = 0; axis < 2; axis++) for (let i = 0; i < TILE; i++) {
      const line = (axis ? y0 : x0) + i, w = roadHalf(line), h = cellHash(face + 100 + axis, line, 7, N), rnd = (h & 255) / 255;
      const levels = L.world ? (w > 15 ? [44, 78, 130, 215] : w > 8 ? [36, 64] : rnd < 0.2 ? [26 + rnd * 20] : []) : w > 8 ? [30, 48] : rnd < 0.16 ? [24] : [];
      if (!levels.length) continue;
      const a = axis ? dir(x0, line) : dir(line, y0), b = axis ? dir(x0 + TILE, line) : dir(line, y0 + TILE);
      if (!L.world && !(axis ? L.skyline(face, x0, line) && L.skyline(face, x0 + TILE - 1, line) : L.skyline(face, line, y0) && L.skyline(face, line, y0 + TILE - 1))) continue;
      // Whether the same lane carries on past either end of this stretch.
      const on = (to: number) => (to >= 0 && to + TILE <= N && (L.world || (axis ? L.skyline(face, to, line) && L.skyline(face, to + TILE - 1, line) : L.skyline(face, line, to) && L.skyline(face, line, to + TILE - 1)))) as boolean;
      const from = axis ? x0 : y0, back = on(from - TILE) ? 0 : 1, fore = on(from + TILE) ? 0 : 1;
      const ga = T.height(...a), gb = T.height(...b);
      for (let v = 0; v < levels.length; v++) for (const s of [1, -1]) {
        const p = pos(s > 0 ? a : b, (s > 0 ? ga : gb) + levels[v]! + axis * 7 + s * 1.6), q = pos(s > 0 ? b : a, (s > 0 ? gb : ga) + levels[v]! + axis * 7 + s * 1.6), D: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const l = Math.hypot(...D), sx = (D[1] * c[2] - D[2] * c[1]) / l, sy = (D[2] * c[0] - D[0] * c[2]) / l, sz = (D[0] * c[1] - D[1] * c[0]) / l, off = Math.min(w * 0.55, 6.5);
        const n = Math.round((w > 15 ? 17 : w > 8 ? 12 : 6) * (L.world ? 1 : 0.45)), period = w > 15 ? 30 : w > 8 ? 40 : 50;
        // Same cars at the same phase on every stretch of a line, so one leaves as its twin arrives.
        // Both ways alike, so that whoever turns round at the end is still themselves.
        const r = new Rng(hash32(h, v)), flag = s * ((s > 0 ? back : fore) + 2 * (s > 0 ? fore : back));
        for (let k = 0; k < n; k++) {
          // Two files, evenly spaced: from below it has to look like a road.
          const lane = off + (k & 1 ? 1.9 : -1.9);
          const gap = r.range(0, 0.3), big = r.range(1, 1.2) * (r.chance(0.12) ? 1.8 : 1), shade = r.next(), kind = skyKind((shade * 7.13) % 1);
          out.push(p[0] + sx * lane, p[1] + sy * lane, p[2] + sz * lane, (k + gap) / n, D[0], D[1], D[2], period, c[0], c[1], c[2], kind ? 1.05 : big, shade, 1, flag, lane, 1, 0, 0, kind);
        }
      }
    }
    yield;
    if (t.dead) return;
    t.group.position.set(...anchor);
    this.root.add(t.group);
    if (out.length) this.lot(t, out, true);
    // Down on the street, a block at a time, so that they keep to the ground.
    const street: number[] = [], drones: number[] = [];
    for (let axis = 0; axis < 2; axis++) for (let i = 0; i < TILE; i++) {
      const line = (axis ? y0 : x0) + i, w = roadHalf(line), from = axis ? x0 : y0;
      for (let j = 0; j < TILE; j++) {
        const at = from + j, run = this.stretch(face, axis, line, at);
        if (!run) continue;
        const [b0, b1] = run, L2 = b1 - b0 + 1, a = axis ? dir(at, line) : dir(line, at), b = axis ? dir(at + 1, line) : dir(line, at + 1), p = pos(a, T.height(...a) + 0.12), q = pos(b, T.height(...b) + 0.12);
        const many = w > 15 ? 2 : 1;
        for (const s of [1, -1]) for (let n = 0; n < many; n++) {
          const A = s > 0 ? p : q, B = s > 0 ? q : p, D: Vec3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...D), S = [(D[1] * c[2] - D[2] * c[1]) / l, (D[2] * c[0] - D[0] * c[2]) / l, (D[0] * c[1] - D[1] * c[0]) / l];
          const lane = w > 15 ? 5 + n * 4.4 : w > 8 ? 5 : 1.9, trip = s > 0 ? at - b0 : L2 + b1 - at, flag = s * ((s > 0 ? at === b0 : at === b1) ? 1 : 0) + s * ((s > 0 ? at === b1 : at === b0) ? 2 : 0);
          if (!n && !(cellHash(face + 140 + axis, line, 3, N) & 1)) {
            const o = w * 0.55, up = 13 + (cellHash(face, line, axis, 9) & 7);
            for (let k = 0; k < 2; k++) drones.push(A[0] + S[0]! * o + c[0] * up, A[1] + S[1]! * o + c[1] * up, A[2] + S[2]! * o + c[2] * up, 0.3 + k * 0.45, D[0], D[1], D[2], BLOCK * 1.5, c[0], c[1], c[2], 1.15, 0, 1, flag, o, Kind.Drone, trip, L2 * 2, 7000 + (axis * 97 + (line % 97)) * 2 + k);
          }
          for (let k = 0; k < SLOTS; k++) street.push(A[0] + S[0]! * lane, A[1] + S[1]! * lane, A[2] + S[2]! * lane, axis * 0.5 + ((k + 0.5) / SLOTS) * WAVE, D[0], D[1], D[2], BLOCK, c[0], c[1], c[2], 1, 0, 1, flag, lane, 2, trip, L2 * 2, (axis * 97 + (line % 97)) * 8 + k + n * SLOTS);
        }
      }
    }
    if (street.length) this.lot(t, street);
    if (drones.length) { t.small.push(this.pack(drones)); this.unsifted = true; }
    yield;
    // Kerbside. One in three is something else than the ordinary car, and what depends on the street.
    let shade = 0;
    for (let i = 0; i < TILE; i++) {
      for (let j = 0; j < TILE; j++) {
        if (t.dead) return;
        const o = L.block(face, x0 + i, y0 + j);
        if (!o) continue;
        const r = new Rng(hash32(o.key, 0xca5)), g = [0, 0, 0, 0];
        if (L.world) for (let k = 0; k < 4; k++) {
          const d = dir(o.cx + (k & 1), o.cy + (k >> 1));
          g[k] = T.height(...d) - o.ground;
        }
        const base = pos(o.dir, o.ground), w0 = wardAt(L, face, o.cx, o.cy), ward: Patch | null = w0 ? `ward/${w0}` : null, town: Patch = o.scheme?.purpose ?? this.town;
        for (let side = 0; side < 4; side++) {
          const along = side < 2, s = side & 1 ? 1 : -1, w = roadHalf(along ? o.cx + (side & 1) : o.cy + (side & 1)), len = along ? o.lv : o.lu, wide = along ? o.lu : o.lv;
          const at = s * (wide / 2 - w + 1.35);
          for (let q = -len / 2 + 30; q < len / 2 - 30; q += 6.6) {
            if (!r.chance(L.world ? 0.36 : 0.3)) continue;
            const px = along ? at : q, pz = along ? q : at; if (inClear(o.clear, px, pz, 2.7)) continue;
            const u = px / o.lu + 0.5, v = pz / o.lv + 0.5, h = (g[0]! * (1 - u) + g[1]! * u) * (1 - v) + (g[2]! * (1 - u) + g[3]! * u) * v - 0.12;
            const f = along ? o.ev : o.eu, turn = s * (along ? 1 : -1);
            still.push(base[0] + o.eu[0] * px + o.ev[0] * pz + o.dir[0] * h, base[1] + o.eu[1] * px + o.ev[1] * pz + o.dir[1] * h, base[2] + o.eu[2] * px + o.ev[2] * pz + o.dir[2] * h, 0, f[0] * turn, f[1] * turn, f[2] * turn, 1e6, c[0], c[1], c[2], r.range(0.88, 1.06), (shade = r.next()), 0, 0, 0, 0, 0, 0, standing(ward ?? town, shade));
          }
        }
      }
      yield;
    }
    if (t.dead) return;
    if (still.length) this.lot(t, still);
    this.last.setScalar(1e12);
  }

  private meshOf(shape: THREE.BufferGeometry, data: THREE.InstancedInterleavedBuffer, count: number, reach: number) {
      const g = new THREE.InstancedBufferGeometry();
      g.index = shape.index;
      for (const k of SHAPE_KEYS) g.setAttribute(k, shape.getAttribute(k));
      ['aA', 'aB', 'aU', 'aK', 'aT'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
      g.instanceCount = count;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach);
      const m = new THREE.Mesh(g, this.mat);
      m.receiveShadow = true;
      return m;
  }
  /** Puts a lot of cars into a tile. What is drawn of them is picked out by `sift`. */
  private lot(t: Tile, numbers: number[], high = false) {
    (high ? t.high : t.lots).push(new THREE.InstancedInterleavedBuffer(new Float32Array(numbers), FLOATS));
    this.stale = this.unsifted = true;
  }
  private pack(n: number[]) { return new THREE.InstancedInterleavedBuffer(new Float32Array(n), FLOATS); }

  /** All there is to see of cars further off, in two calls: with a shape near enough to have one, and as next to nothing beyond that. The couriers make a third. */
  private crowd: { near: THREE.Mesh; far: THREE.Mesh; small: THREE.Mesh; a: THREE.InstancedInterleavedBuffer; b: THREE.InstancedInterleavedBuffer; c: THREE.InstancedInterleavedBuffer; at: THREE.Vector3; night: boolean } | null = null;
  private unsifted = true;
  /** Goes through every lane and bay again once the player is somewhere else. A tile is a kilometre and a half across, so by the tile alone most of what was drawn was out of sight. */
  private sift(f: THREE.Vector3) {
    const away = 60, night = vec.copy(f).applyQuaternion(this.body.quat).dot(this.body.sunDir) < 0.13 * f.length(); let S = this.crowd;
    if (S && !this.unsifted && S.night === night && S.at.distanceToSquared(f) < away * away) return;
    this.unsifted = false;
    const reach = carReach(this.world), over = night ? 1700 : 850, split = (SPECK[this.world.quality] + away) ** 2, tiles = [...this.tiles.values()].filter((t) => t.far < Math.max(reach, over) + away); let all = 0;
    for (const t of tiles) for (const list of [t.lots, t.high, t.small]) for (const d of list) all += d.count;
    if (!S || S.a.count < all) {
      if (S) for (const m of [S.near, S.far, S.small]) { m.removeFromParent(); m.geometry.dispose(); }
      const room = Math.ceil((all * 1.3 + 64) / 512) * 512, buf = () => new THREE.InstancedInterleavedBuffer(new Float32Array(room * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage), a = buf(), b = buf(), c = buf();
      this.crowd = S = { near: this.meshOf(this.light, a, 0, 2600), far: this.meshOf(this.speck, b, 0, 2600), small: this.meshOf(this.drone, c, 0, 2600), a, b, c, at: new THREE.Vector3(), night }; this.root.add(S.near, S.far, S.small);
    }
    S.at.copy(f); S.night = night;
    const A = S.a.array as Float32Array, B = S.b.array as Float32Array, C = S.c.array as Float32Array, l = vec; let n = 0, m = 0, k = 0;
    for (const t of tiles) {
      l.copy(f).sub(t.group.position);
      for (const list of [t.lots, t.high, t.small]) {
        const small = list === t.small, lim = ((small ? 130 : list === t.high ? over : reach) + away) ** 2;
        for (const { array: a } of list) for (let i = 0; i < a.length; i += FLOATS) {
          if (!a[i + 11]) continue;
          let x = a[i]! - l.x, y = a[i + 1]! - l.y, z = a[i + 2]! - l.z; const X = x, Y = y, Z = z;
          // The nearest it comes on its stretch of road.
          if (a[i + 7]! < 1e5) { const u = a[i + 4]!, v = a[i + 5]!, w = a[i + 6]!, q = clamp(-(x * u + y * v + z * w) / (u * u + v * v + w * w), 0, 1); x += u * q; y += v * q; z += w * q; }
          const d = x * x + y * y + z * z; if (d > lim) continue;
          const to = small ? C : d < split ? A : B, o = (small ? k++ : d < split ? n++ : m++) * FLOATS;
          for (let j = 3; j < FLOATS; j++) to[o + j] = a[i + j]!;
          to[o] = X; to[o + 1] = Y; to[o + 2] = Z;
        }
      }
    }
    for (const [mesh, data, some] of [[S.near, S.a, n], [S.far, S.b, m], [S.small, S.c, k]] as const) {
      mesh.position.copy(f); mesh.visible = some > 0; (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = some;
      data.clearUpdateRanges(); data.addUpdateRange(0, some * FLOATS); data.needsUpdate = true;
    }
  }

  private closeBy: { mesh: THREE.Mesh; data: THREE.InstancedInterleavedBuffer; at: THREE.Vector3 } | null = null;
  private stale = true;
  /** Where each of those was copied from. */
  private source: { data: THREE.InstancedInterleavedBuffer; base: THREE.Vector3; i: number }[] = [];
  /** Copies whatever is near the player into the one lot that is drawn in full. */
  private gather(f: THREE.Vector3) {
    if (!this.closeBy) {
      const data = new THREE.InstancedInterleavedBuffer(new Float32Array(MANY * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage), mesh = this.meshOf(this.shape, data, 0, 600);
      this.root.add(mesh);
      this.closeBy = { mesh, data, at: new THREE.Vector3(1e12, 0, 0) };
    }
    const C = this.closeBy;
    if (!this.stale && C.at.distanceToSquared(f) < 12 * 12) return;
    if (this.stale) this.unsifted = true;
    this.stale = false;
    C.at.copy(f);
    C.mesh.position.copy(f);
    const to = C.data.array as Float32Array, l = new THREE.Vector3();
    let n = 0;
    for (const t of this.tiles.values()) {
      if (t.far > CLOSE + 40) continue;
      l.copy(f).sub(t.group.position);
      for (const data of t.lots) {
        const a = data.array as Float32Array;
        for (let i = 0; i < a.length && n < MANY; i += FLOATS) {
          const x = a[i]! - l.x, y = a[i + 1]! - l.y, z = a[i + 2]! - l.z, k = a[i + 7]! < 1e5 ? clamp(-(x * a[i + 4]! + y * a[i + 5]! + z * a[i + 6]!) / (a[i + 4]! ** 2 + a[i + 5]! ** 2 + a[i + 6]! ** 2), 0, 1) : 0;
          if (Math.hypot(x + a[i + 4]! * k, y + a[i + 5]! * k, z + a[i + 6]! * k) > CLOSE + 24) continue;
          to.set(a.subarray(i, i + FLOATS), n * FLOATS);
          to[n * FLOATS] = x; to[n * FLOATS + 1] = y; to[n * FLOATS + 2] = z;
          const s = (this.source[n] ??= { data, base: t.group.position, i });
          s.data = data; s.base = t.group.position; s.i = i;
          n++;
        }
      }
    }
    C.data.needsUpdate = true;
    (C.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    C.mesh.visible = n > 0;
  }

  /** One of the many by its lane and number, if it is one that works: what it is, for as long as it is about. */
  private van(lane: number, id: number, who: number): number {
    const h = carHash(lane, id); if (!works(h)) return (who * 57.31) % 1;
    const key = lane * 4096 + id; let q = this.known.get(key);
    if (!q) this.known.set(key, (q = { seed: VAN + this.mix.value[(h >>> 24) & 31]! - 1 + Math.min(0.999, (who * 57.31) % 1), at: 0 }));
    q.at = this.round; return q.seed;
  }
  /** Draws those that work and are near, where the clock has them. */
  private deliver(f: THREE.Vector3) {
    const C = this.closeBy, clock = this.clock.value, l = lv, Y = this.yard;
    if (this.round++ % 60 === 0) { this.dark = l.copy(f).applyQuaternion(this.body.quat).dot(this.body.sunDir) < 0.02 * f.length(); this.deal(); for (const [k, q] of this.known) if (this.round - q.at > 240) this.known.delete(k); }
    if (C?.mesh.visible) {
      const a = C.data.array as Float32Array, n = (C.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount, s = this.slot; l.copy(f).sub(C.at); Y.group.position.copy(C.at);
      for (let i = 0, e = n * FLOATS; i < e; i += FLOATS) {
        if (a[i + 16] !== Kind.Street) {
          if (!a[i + 19] || !a[i + 11] || a[i + 7]! < 1e5) continue;
          const q = Y.next(seedOf(a, i)); if (q) write(q.a, (q.n - 1) * FLOATS, a[i]!, a[i + 1]!, a[i + 2]!, a[i + 4]!, a[i + 5]!, a[i + 6]!, a[i + 8]!, a[i + 9]!, a[i + 10]!, seedOf(a, i), a[i + 11]!, 0, null); continue;
        }
        const run = a[i + 3]! + clock / a[i + 7]!, t = Math.floor(run), N = a[i + 18]!, id = (((a[i + 17]! - t) % N) + N) % N, lane = a[i + 19]!, h = carHash(lane, id);
        if (!works(h)) continue;
        const who = (h & 0xffff) / 65535; if (who > BUSY || this.isGone(lane, id)) continue;
        this.locate(s, a, i, zv, run); if (s.pos.distanceToSquared(l) > CLOSE * CLOSE) continue;
        const seed = this.van(lane, id, who), q = Y.next(seed); if (!q) continue;
        write(q.a, (q.n - 1) * FLOATS, s.pos.x, s.pos.y, s.pos.z, s.fwd.x, s.fwd.y, s.fwd.z, s.up.x, s.up.y, s.up.z, seed, 1, 1, null);
      }
    }
    // And whoever is passing overhead, near enough to be seen for what it is.
    if (this.loftAt.distanceToSquared(f) > 40 * 40 || this.loftAge++ > 300) { this.loftAt.copy(f); this.loftAge = 0; this.loft.length = 0; for (const t of this.tiles.values()) if (t.far < CLOSE + 60) for (const data of t.high) { const a = data.array as Float32Array, b = t.group.position, x0 = f.x - b.x, y0 = f.y - b.y, z0 = f.z - b.z; for (let i = 0; i < a.length; i += FLOATS) { if (!a[i + 19]) continue; const x = x0 - a[i]!, y = y0 - a[i + 1]!, z = z0 - a[i + 2]!, u = a[i + 4]!, v = a[i + 5]!, w = a[i + 6]!, k = clamp((x * u + y * v + z * w) / (u * u + v * v + w * w), 0, 1); if ((x - u * k) ** 2 + (y - v * k) ** 2 + (z - w * k) ** 2 < (CLOSE + 42) ** 2) this.loft.push({ a, b, i }); } } }
    const at = C ? C.at : this.root.position; Y.group.position.copy(at);
    for (const q of this.loft) {
      const { a, b, i } = q, run = a[i + 3]! + clock / a[i + 7]!, t = run - Math.floor(run), x = a[i]! + b.x + a[i + 4]! * t - f.x, y = a[i + 1]! + b.y + a[i + 5]! * t - f.y, z = a[i + 2]! + b.z + a[i + 6]! * t - f.z; if (x * x + y * y + z * z > (CLOSE + 12) ** 2 || !a[i + 11]) continue;
      const s = this.locate(this.slot, a, i, b, run), o = Y.next(s.seed); if (o) write(o.a, (o.n - 1) * FLOATS, s.pos.x - at.x, s.pos.y - at.y, s.pos.z - at.z, s.fwd.x, s.fwd.y, s.fwd.z, s.up.x, s.up.y, s.up.z, s.seed, s.size, 1, null);
    }
    Y.show(); this.vans.step();
  }
  private loft: { a: Float32Array; b: THREE.Vector3; i: number }[] = []; private loftAt = new THREE.Vector3(1e12, 0, 0); private loftAge = 0;

  private runs = new Map<string, [number, number] | null>();
  /** First and last block of the street that carries on through this one, or null where there is no street. */
  private stretch(face: number, axis: number, line: number, at: number): [number, number] | null {
    const L = this.layout;
    // Trams have their streets to themselves, and the lesser streets of a city world stop at the great ones.
    if (L.world && roadHalf(line) > 8) return [0, L.N - 1];
    const tall = (x: number, y: number) => x >= 0 && y >= 0 && L.skyline(face, x, y) > 0;
    const road = (b: number) => b >= 0 && b < L.N && (L.world ? b >> 5 === at >> 5 : axis ? tall(b, line) || tall(b, line - 1) : tall(line, b) || tall(line - 1, b)) && !trammed(L, face, axis as 0 | 1, line, b);
    const key = (b: number) => `${face} ${axis} ${line} ${b}`, had = this.runs.get(key(at));
    if (had !== undefined) return had;
    if (!road(at)) { this.runs.set(key(at), null); return null; }
    let a = at, b = at;
    while (road(a - 1)) a--;
    while (road(b + 1)) b++;
    const run: [number, number] = [a, b];
    for (let i = a; i <= b; i++) this.runs.set(key(i), run);
    return run;
  }

  /**
   * Cars and trains on the move within reach, for a map: offsets from `p` in planet axes and 0 for a car or 1 for a
   * carriage, four numbers each. Returns how many. Makes nothing new, so it can be asked many times a second.
   */
  dots(p: THREE.Vector3, reach: number, out: Float32Array): number {
    const clock = this.clock.value, r2 = reach * reach;
    let n = 0;
    for (const t of this.tiles.values()) {
      if (t.far > reach) continue;
      const lx = p.x - t.group.position.x, ly = p.y - t.group.position.y, lz = p.z - t.group.position.z;
      for (let s = 0; s < t.lots.length; s++) {
        const a = t.lots[s]!.array as Float32Array;
        // Parked cars have a lot to themselves.
        if (a[7]! >= 1e5) continue;
        for (let i = 0; i < a.length; i += FLOATS) {
          const run = a[i + 3]! + clock / a[i + 7]!, f = Math.floor(run), k = run - f, x = a[i]! + a[i + 4]! * k - lx, y = a[i + 1]! + a[i + 5]! * k - ly, z = a[i + 2]! + a[i + 6]! * k - lz;
          if (x * x + y * y + z * z > r2) continue;
          const m = a[i + 18]!, id = (((a[i + 17]! - f) % m) + m) % m;
          if (pickCar(a[i + 19]!, id) > BUSY) continue;
          let gone = false;
          for (const g of this.gone) if (g.x === a[i + 19] && g.y === id) gone = true;
          if (gone) continue;
          out[n * 4] = x; out[n * 4 + 1] = y; out[n * 4 + 2] = z; out[n * 4 + 3] = 0;
          if (++n * 4 >= out.length) return n;
        }
      }
    }
    return n;
  }

  // Getting into one.

  /** The nearest car at street level within reach of somebody's feet. Planet axes. */
  ride(p: THREE.Vector3, reach: number): Ride | null {
    let best: Ride | null = null, bd = reach;
    const l = new THREE.Vector3(), A = new THREE.Vector3(), F = new THREE.Vector3(), U = new THREE.Vector3(), S = new THREE.Vector3(), clock = this.clock.value;
    for (const t of this.tiles.values()) {
      if (t.far > 60) continue;
      l.copy(p).sub(t.group.position);
      for (const data of t.lots) {
        const a = data.array as Float32Array;
        for (let i = 0; i < a.length; i += FLOATS) {
          if (Math.abs(a[i]! - l.x) + Math.abs(a[i + 1]! - l.y) + Math.abs(a[i + 2]! - l.z) > 420 || a[i + 11]! < 0.1) continue;
          F.set(a[i + 4]!, a[i + 5]!, a[i + 6]!);
          A.set(a[i]!, a[i + 1]!, a[i + 2]!);
          const moving = a[i + 7]! < 1e5;
          let seed = seedOf(a, i), id = 0;
          if (moving) {
            const run = a[i + 3]! + clock / a[i + 7]!, n = a[i + 18]!, f = Math.floor(run);
            A.addScaledVector(F, run - f);
            id = (((a[i + 17]! - f) % n) + n) % n;
            const k = pickCar(a[i + 19]!, id);
            if (k > BUSY || this.isGone(a[i + 19]!, id)) continue;
            seed = this.van(a[i + 19]!, id, k);
          }
          const d = A.distanceTo(l);
          if (d >= bd) continue;
          bd = d;
          U.set(a[i + 8]!, a[i + 9]!, a[i + 10]!);
          S.copy(U).cross(F).normalize();
          U.copy(F).cross(S).normalize();
          const at = i;
          best = {
            pos: A.clone().add(t.group.position), fwd: F.clone().normalize(), up: U.clone(), seed, size: a[i + 11]!, moving,
            take: () => {
              if (moving) this.hide(a[at + 19]!, id);
              else { a[at + 11] = 0; this.stale = this.unsifted = true; }
            },
          };
        }
      }
    }
    return best;
  }
  private isGone(lane: number, id: number) { for (let i = 0; i < GONE; i++) if (this.gone[i]!.x === lane && this.gone[i]!.y === id) return true; return false; }
  private mark() { this.bits.fill(0); for (const g of this.gone) if (g.x >= 0) { const h = carHash(g.x, g.y); this.bits[(h >>> 21) & 31]! |= 1 << ((h >>> 16) & 31); } }
  /** Takes somebody out of the flow. The longest gone comes back if there are too many. */
  hide(lane: number, id: number) {
    if (this.isGone(lane, id)) return;
    let k = this.gone.findIndex((g) => g.x < 0);
    if (k < 0) k = this.goner++ % GONE;
    this.gone[k]!.set(lane, id); this.mark();
  }
  /** And lets them back in, where they would have been by now. */
  back(lane: number, id: number) { for (const g of this.gone) if (g.x === lane && g.y === id) g.set(-9, 0); this.mark(); }

  private slot: Slot = { kind: 0, data: null as unknown as THREE.InstancedInterleavedBuffer, i: 0, base: null as unknown as THREE.Vector3, lane: 0, id: 0, trip: 0, n: 1, run: 0, pos: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3(), speed: 0, seed: 0, size: 1 };
  /** Fills in where an instance is, so many blocks along. The same sums as in the shader. */
  locate(s: Slot, a: ArrayLike<number>, i: number, base: THREE.Vector3, run: number) {
    const dx = a[i + 4]!, dy = a[i + 5]!, dz = a[i + 6]!, len = Math.hypot(dx, dy, dz), parked = a[i + 7]! > 1e5, kind = a[i + 16]!, F = s.fwd.set(dx / len, dy / len, dz / len), t = parked ? a[i + 3]! : run - Math.floor(run);
    s.up.set(a[i + 8]!, a[i + 9]!, a[i + 10]!).addScaledVector(F, -(F.x * a[i + 8]! + F.y * a[i + 9]! + F.z * a[i + 10]!)).normalize();
    const S = sv.crossVectors(s.up, F), lane = a[i + 15]!, turn = Math.abs(a[i + 14]!), z = lane * 1.5708, d = t * len;
    let th = 0, along = d;
    if (!parked && turn > 1.5 && d > len - z) { th = (d - len + z) / lane; along = len - z + Math.sin(th) * lane; } else if (!parked && turn % 2 > 0.5 && d < z) { th = d / lane - 1.5708; along = z + Math.sin(th) * lane; }
    s.pos.set(a[i]! + base.x, a[i + 1]! + base.y, a[i + 2]! + base.z).addScaledVector(F, along);
    if (th) { const c = Math.cos(th), q = Math.sin(th); s.pos.addScaledVector(S, lane * (c - 1)); if (kind === Kind.Air) s.pos.addScaledVector(s.up, -Math.sign(a[i + 14]!) * 1.6 * (1 - c)); F.multiplyScalar(c).addScaledVector(S, -q); }
    s.kind = kind; s.i = i; s.base = base; s.run = run; s.speed = parked ? 0 : len / a[i + 7]!; s.size = a[i + 11]!; s.seed = seedOf(a, i);
    return s;
  }
  private overhead: { data: THREE.InstancedInterleavedBuffer; base: THREE.Vector3; i: number }[] = [];
  private highAt = new THREE.Vector3(1e12, 0, 0);
  private highTime = 0;
  /** Everybody who is within reach of a point just now: parked and passing by. `what` adds up: 1 standing, 2 on the street, 4 overhead and on rails. */
  each(p: THREE.Vector3, reach: number, time: number, what: number, fn: (s: Slot) => void) {
    if (this.still) return;
    const clock = time % 3600, s = this.slot, C = this.closeBy, l = lv;
    if (what & 3 && C && C.at.distanceToSquared(p) < 200 * 200) {
      const a = C.data.array as Float32Array, n = (C.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
      l.copy(p).sub(C.at);
      for (let k = 0; k < n; k++) {
        const i = k * FLOATS, x = a[i]! - l.x, y = a[i + 1]! - l.y, z = a[i + 2]! - l.z, src = this.source[k]!;
        if (a[i + 7]! > 1e5) {
          if (!(what & 1) || x * x + y * y + z * z > reach * reach || (src.data.array as Float32Array)[src.i + 11]! < 0.1) continue;
          s.data = src.data; s.lane = -1; s.id = 0;
          fn(this.locate(s, src.data.array as Float32Array, src.i, src.base, 0));
          continue;
        }
        if (!(what & 2)) continue;
        const run = a[i + 3]! + clock / a[i + 7]!, f = Math.floor(run), t = run - f, qx = x + a[i + 4]! * t, qy = y + a[i + 5]! * t, qz = z + a[i + 6]! * t;
        if (qx * qx + qy * qy + qz * qz > (reach + 8) * (reach + 8)) continue;
        const N = a[i + 18]!, id = (((a[i + 17]! - f) % N) + N) % N, lane = a[i + 19]!, who = pickCar(lane, id);
        if (who > BUSY || this.isGone(lane, id)) continue;
        this.locate(s, src.data.array as Float32Array, src.i, src.base, run);
        s.data = src.data; s.lane = lane; s.id = id; s.trip = a[i + 17]!; s.n = N; s.seed = this.van(lane, id, who);
        if (s.pos.distanceToSquared(p) < reach * reach) fn(s);
      }
    }
    if (!(what & 4)) return;
    if (this.highAt.distanceToSquared(p) > 30 * 30 || Math.abs(time - this.highTime) > 3) {
      this.highAt.copy(p); this.highTime = time; this.overhead.length = 0;
      for (const t of this.tiles.values()) if (t.far < 60) for (const data of t.high) {
        const a = data.array as Float32Array, x0 = p.x - t.group.position.x, y0 = p.y - t.group.position.y, z0 = p.z - t.group.position.z;
        for (let i = 0; i < a.length; i += FLOATS) {
          const x = x0 - a[i]!, y = y0 - a[i + 1]!, z = z0 - a[i + 2]!, u = a[i + 4]!, v = a[i + 5]!, w = a[i + 6]!, k = clamp((x * u + y * v + z * w) / (u * u + v * v + w * w), 0, 1);
          if (Math.hypot(x - u * k, y - v * k, z - w * k) < 70) this.overhead.push({ data, base: t.group.position, i });
        }
      }
    }
    for (const q of this.overhead) {
      const a = q.data.array as Float32Array, i = q.i, run = a[i + 3]! + clock / a[i + 7]!, f = Math.floor(run), t = run - f, qx = a[i]! + q.base.x + a[i + 4]! * t - p.x, qy = a[i + 1]! + q.base.y + a[i + 5]! * t - p.y, qz = a[i + 2]! + q.base.z + a[i + 6]! * t - p.z, far = reach + 14;
      if (qx * qx + qy * qy + qz * qz > far * far || a[i + 11]! < 0.1) continue;
      s.lane = -2; s.id = i;
      this.locate(s, a, i, q.base, run); s.data = q.data;
      fn(s);
    }
  }
  /** The next block of the same lane, for somebody who is late and driving it for themselves. */
  onward(lane: number, trip: number, n: number, near: THREE.Vector3): { data: THREE.InstancedInterleavedBuffer; i: number; base: THREE.Vector3 } | null {
    let best: ReturnType<CityTraffic['onward']> = null, bd = 60;
    for (const t of this.tiles.values()) for (const data of t.lots) {
      const a = data.array as Float32Array, b = t.group.position;
      if (!(a[7]! < 1e5)) continue;
      for (let i = 0; i < a.length; i += FLOATS) {
        if (a[i + 19] !== lane || a[i + 17] !== trip || a[i + 18] !== n) continue;
        const d = Math.hypot(a[i]! + b.x - near.x, a[i + 1]! + b.y - near.y, a[i + 2]! + b.z - near.z);
        if (d < bd) { bd = d; best = { data, i, base: b }; }
      }
    }
    return best;
  }
  /** Something that was taken has been put back. */
  refresh() { this.stale = this.unsifted = true; }
  private mends: { data: THREE.InstancedInterleavedBuffer; i: number; size: number; turn: number }[] = [];
  /** Takes the one just found out of wherever it was. Those overhead come round again. */
  pull(s: Slot) {
    if (s.lane >= 0) return this.hide(s.lane, s.id);
    const a = s.data.array as Float32Array;
    if (s.lane === -2) this.mends.push({ data: s.data, i: s.i, size: a[s.i + 11]!, turn: Math.floor(s.run) });
    a[s.i + 11] = 0; s.data.needsUpdate = true; this.unsifted = true; this.stale ||= s.lane === -1;
  }
  private mend() {
    for (let k = this.mends.length - 1; k >= 0; k--) { const m = this.mends[k]!, a = m.data.array as Float32Array; if (Math.floor(a[m.i + 3]! + this.clock.value / a[m.i + 7]!) !== m.turn) { a[m.i + 11] = m.size; m.data.needsUpdate = this.unsifted = true; this.mends.splice(k, 1); } }
  }
  /** Room for cars that go their own way, all drawn at once. Places are from the mesh's own. */
  fleet(room: number) {
    const a = new Float32Array(room * FLOATS), data = new THREE.InstancedInterleavedBuffer(a, FLOATS).setUsage(THREE.DynamicDrawUsage), cars = this.meshOf(this.shape, data, 0, 400), g = cars.geometry as THREE.InstancedBufferGeometry, vans = new VanLots(this.vans, 24), mesh = vans.group;
    mesh.add(cars);
    return {
      mesh,
      put(k: number, x: number, y: number, z: number, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, seed: number, size: number, on: number, d: Dents | null, coat = 0) {
        // Those that work have shapes of their own; the place in the ordinary lot stays empty.
        const v = seed >= VAN ? vans.next(seed) : null;
        if (v) write(v.a, (v.n - 1) * FLOATS, x, y, z, fx, fy, fz, ux, uy, uz, seed, size, on, d, coat);
        write(a, k * FLOATS, x, y, z, fx, fy, fz, ux, uy, uz, v ? 0.5 : seed, v ? 0 : size, on, d, coat);
      },
      show(n: number) { g.instanceCount = n; cars.visible = n > 0; data.needsUpdate = true; vans.show(); },
      dispose() { vans.dispose(SHAPE_KEYS); for (const k of SHAPE_KEYS) g.deleteAttribute(k); g.setIndex(null); g.dispose(); },
    };
  }
  /** Any number of vehicles standing where somebody put them, `room` of a kind at most: places are from the mesh's own. */
  rank(room = 16) {
    const vans = new VanLots(this.vans, room), a = new Float32Array(room * FLOATS), data = new THREE.InstancedInterleavedBuffer(a, FLOATS).setUsage(THREE.DynamicDrawUsage), cars = this.meshOf(this.shape, data, 0, 400), mesh = vans.group; mesh.add(cars); let n = 0;
    return {
      mesh,
      put(x: number, y: number, z: number, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, seed: number, on: number, coat = 0, d: Dents | null = null, size = 1) { if (seed >= VAN) { const v = vans.next(seed); if (v) write(v.a, (v.n - 1) * FLOATS, x, y, z, fx, fy, fz, ux, uy, uz, seed, size, on, d, coat); } else if (n < room) write(a, n++ * FLOATS, x, y, z, fx, fy, fz, ux, uy, uz, seed, size, on, d, coat); },
      show() { (cars.geometry as THREE.InstancedBufferGeometry).instanceCount = n; cars.visible = n > 0; data.needsUpdate = true; n = 0; vans.show(); },
      dispose() { vans.dispose(SHAPE_KEYS); const g = cars.geometry; for (const k of SHAPE_KEYS) g.deleteAttribute(k); g.setIndex(null); g.dispose(); },
    };
  }
  /** One car by itself, to be put wherever the player leaves it. */
  single(seed: number, size: number): THREE.Mesh {
    // Kind 3: itself, near or far.
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array([0, 0, 0, 0, 0, 0, 1, 1e6, 0, 1, 0, size, seed, 0, 0, 0, 3, 0, 0, 0]), FLOATS), m = this.meshOf(this.shape, data, 1, 6);
    m.userData.lights = (on: boolean) => { (data.array as Float32Array)[13] = on ? 1 : 0; data.needsUpdate = true; };
    m.userData.dents = (d: Dents) => { dent(data.array as Float32Array, 0, d); data.needsUpdate = true; };
    return m;
  }

  private drop(t: Tile) {
    t.dead = true;
    this.root.remove(t.group);
  }

  // Freight.

  /** A hauler a quarter of a kilometre long, built from the same prisms as the city. */
  private freight(kit: KitUniforms, count: number) {
    this.hull = new CityStuff(this.body.lit, kit, 24_000, 30_000, THREE.DoubleSide);
    const X = [1, 0, 0], Z = [0, 0, -1], f = this.faction, r = new Rng(hash32(this.body.def.seed, 0xba6e)), bag = new PrismBag(false);
    const add = (x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, tp: number, sk: Parameters<PrismBag['add']>[11], c: readonly number[], w = 0) => bag.add(x, 0, z, X, hx, Z, hz, b, t, n, tp, sk, r.seed(), c[0]!, c[1]!, c[2]!, w);
    const hull = f.hull.map((v) => v * 0.7), dark = [0.07, 0.07, 0.075];
    add(0, 0, 9, 1.7, 0.1, 9, 4, 14, Skin.Metal, dark);
    add(0, 0, 126, 24, 9, 24, 4, 1, Skin.Industrial, hull);
    add(0, 0, 131, 21, 13, 19, 4, 1, Skin.Metal, dark);
    for (let i = -4; i <= 3; i++) for (const s of [-1, 1]) {
      const h = r.range(9, 17);
      if (r.chance(0.86)) add(i * 25 + 8, s * 11.5, 11.4, 10.4, 24, 24 + h, 4, 1, r.chance(0.7) ? Skin.Industrial : Skin.Metal, [r.range(0.15, 0.5), r.range(0.14, 0.34), r.range(0.1, 0.3)]);
    }
    add(112, 0, 11, 19, 24, 42, 4, 0.9, Skin.Ribbon, hull);
    add(114, 0, 7, 13, 42, 50, 4, 0.92, Skin.Curtain, hull);
    add(116, 6, 0.6, 0.6, 50, 72, 8, 0.4, Skin.Metal, dark);
    for (const s of [-1, 1]) {
      add(-132, s * 13, 6, 8, 11, 22, 8, 0.9, Skin.Metal, dark);
      add(-138.4, s * 13, 0.5, 5.6, 13, 20, 4, 1, Skin.Lamp, f.light, 4);
      for (let i = -4; i <= 4; i++) add(i * 27, s * 24.4, 0.5, 0.25, 12, 12.7, 4, 1, Skin.Lamp, i === 4 ? [1, 0.1, 0.05] : [1, 0.85, 0.65], 9);
    }
    const { full } = bag.meshes(this.hull, 160, this.hullGeos);
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      for (const m of full) {
        const c = m.clone();
        c.matrixAutoUpdate = true;
        g.add(c);
      }
      g.matrixAutoUpdate = false;
      g.visible = false;
      this.root.add(g);
      this.barges.push(g);
    }
  }

  /** Barges keep to the boulevards, one every dozen kilometres or so. */
  private fly(time: number, f: THREE.Vector3) {
    if (!this.layout.world) return this.call(time, f);
    const L = this.layout, N = L.N, r = f.length(), at = dirToFace(f.x / r, f.y / r, f.z / r), P = [((at.u + 1) * N) / 2, ((at.v + 1) * N) / 2], gap = 64;
    let n = 0;
    for (let axis = 0; axis < 2; axis++) for (let l = Math.round(P[axis]! / DISTRICT) - 2; l <= Math.round(P[axis]! / DISTRICT) + 2; l++) {
      if (l <= 0 || l * DISTRICT >= N) continue;
      const way = l & 1 ? 1 : -1, shift = (time * 0.17) % N, along = P[1 - axis]!;
      for (let k = Math.ceil((along - 80 - way * shift) / gap); k * gap + way * shift < along + 80 && n < this.barges.length; k++) {
        const slot = ((k % (N / gap)) + N / gap) % (N / gap) | 0, h = cellHash(at.face + 120 + axis, l, slot, N);
        if ((h & 255) > 120) continue;
        const s = k * gap + way * shift;
        if (s < 1 || s > N - 1) continue;
        const a = (axis ? s : l * DISTRICT) * 2 / N - 1, b = (axis ? l * DISTRICT : s) * 2 / N - 1, e = 0.5 / N;
        faceDir(at.face, a, b, this.d);
        faceDir(at.face, a + (axis ? e * way : 0), b + (axis ? 0 : e * way), this.e);
        const alt = L.R + L.terrain.height(this.d[0], this.d[1], this.d[2], 4000) + 330 + ((h >>> 8) & 255) * 2.2;
        this.vy.set(...this.d);
        this.vx.set(this.e[0] - this.d[0], this.e[1] - this.d[1], this.e[2] - this.d[2]);
        this.vx.addScaledVector(this.vy, -this.vx.dot(this.vy)).normalize();
        this.vz.crossVectors(this.vx, this.vy);
        const g = this.barges[n++]!;
        g.matrix.makeBasis(this.vx, this.vy, this.vz).setPosition(this.d[0] * alt, this.d[1] * alt, this.d[2] * alt);
        g.visible = true;
      }
    }
    for (; n < this.barges.length; n++) this.barges[n]!.visible = false;
  }

  /** A town gets one now and then: in from the horizon, low over the roofs, and on. */
  private call(time: number, f: THREE.Vector3) {
    const g = this.barges[0]!, T = this.layout.terrain, R = this.layout.R, c = T.cities.reduce((a, b) => ((a.x - f.x / R) ** 2 + (a.y - f.y / R) ** 2 + (a.z - f.z / R) ** 2 < (b.x - f.x / R) ** 2 + (b.y - f.y / R) ** 2 + (b.z - f.z / R) ** 2 ? a : b)), far = 9000, s = ((time * 34 + (c.seed % 997) * 18) % (far * 2)) - far, k = clamp((far - Math.abs(s)) / 1500, 0, 1);
    g.visible = k > 0.01 && c.radius > 900;
    if (!g.visible) return;
    const up = this.vy.set(c.x, c.y, c.z), e = this.vx.set(0, 1, 0).cross(up).normalize().applyAxisAngle(up, (c.seed % 628) / 100), n = this.vz.crossVectors(e, up), alt = R + c.h + 230 + STYLE[this.layout.style].town[1] * 2.6 + (c.dome ? domeHeight(c) : 0) + (s / 1000) ** 2 * 9;
    const p = up.clone().multiplyScalar(alt).addScaledVector(e, s).addScaledVector(n, c.radius * 0.35);
    // Over the edge of the world the ground falls away; keep to the same height above it.
    p.setLength(alt);
    g.matrix.makeBasis(e, up, n).scale(p0.setScalar(k)).setPosition(p);
  }

  // Domes.

  private dome(c: { x: number; y: number; z: number; h: number; radius: number; seed: number }) {
    const R = this.layout.R, H = domeHeight(c), p: number[] = [], q: number[] = [], idx: number[] = [], A = 96, B = 26;
    const up = new THREE.Vector3(c.x, c.y, c.z), e = new THREE.Vector3(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(), n = up.clone().cross(e), v = new THREE.Vector3(), centre = up.clone().multiplyScalar(R + c.h);
    for (let j = 0; j <= B; j++) {
      const t = Math.sin((j / B) * Math.PI * 0.5), y = H * Math.cos((j / B) * Math.PI * 0.5) - (j === B ? 12 : 0);
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * 6.28318, x = (Math.cos(a) * t * c.radius) / R, z = (Math.sin(a) * t * c.radius) / R;
        v.copy(up).addScaledVector(e, x).addScaledVector(n, z).normalize().multiplyScalar(R + c.h + y).sub(centre);
        p.push(v.x, v.y, v.z);
        q.push(Math.cos(a) * t * c.radius, Math.sin(a) * t * c.radius, y / H);
        if (i < A && j < B) { const o = j * (A + 1) + i; idx.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.body.lit, ...this.world.pipe.depthUniforms, uCLight: { value: new THREE.Color(...this.faction.light) }, uCell: { value: Math.max(46, c.radius / 26) } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 aQ; varying vec3 vP, vN, vQ; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vQ = aQ; vN = mat3(modelViewMatrix) * normal; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vQ; uniform vec3 uCLight; uniform vec2 uRes; uniform float uCell;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        float hexEdge(vec2 p) { p = abs(p); return max(p.x, p.x * 0.5 + p.y * 0.8660254); }
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
          vec3 V = normalize(vP), N = normalize(vN); if (dot(N, V) > 0.0) N = -N;
          vec2 g = vQ.xy / uCell, s = vec2(1.0, 1.7320508), a = mod(g, s) - s * 0.5, b = mod(g - s * 0.5, s) - s * 0.5, h = dot(a, a) < dot(b, b) ? a : b;
          float w = max(fwidth(g.x), fwidth(g.y)), e = 0.5 - hexEdge(h), bar = 0.02;
          float strut = clamp((bar - e) / w + 0.5, 0.0, 1.0) * min(1.0, bar * 2.0 / w + 0.15);
          strut = max(strut, smoothstep(0.035, 0.02, vQ.z));
          float f = 0.03 + 0.97 * pow(1.0 - abs(dot(N, V)), 4.0);
          vec3 q = vP - uPC; float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q));
          vec3 E = sunAt(vP), S = skyAt(vP, reflect(V, N)); vec3 H = normalize(uSunV - V);
          vec3 glass = S * 0.32 * f + E * pow(max(dot(N, H), 0.0), 900.0) * 6.0 + E * 0.0035 + uCLight * f * night * 0.05;
          vec3 frame = vec3(0.3, 0.31, 0.32) * (E * max(dot(N, uSunV), 0.0) * 0.32 + S * 0.32) + uCLight * night * 0.05;
          float al = mix(0.05 + 0.4 * f, 0.92, strut);
          gl_FragColor = vec4(mix(glass, frame, strut), al) * clamp(gap / 0.5, 0.0, 1.0);
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.position.copy(centre);
    m.frustumCulled = false;
    this.domes.push(m);
    this.sky.add(m);
  }

  dispose() {
    this.work.clear();
    for (const t of this.tiles.values()) this.drop(t);
    this.tiles.clear();
    this.closeBy?.mesh.geometry.dispose(); this.crowd?.near.geometry.dispose(); this.crowd?.far.geometry.dispose(); this.crowd?.small.geometry.dispose();
    this.shape.dispose();
    this.light.dispose(); this.speck.dispose(); this.yard.dispose(SHAPE_KEYS); this.vans.dispose();
    this.drone.dispose();
    this.air.dispose();
    this.mat.dispose();
    this.hullGeos.forEach(freeTile);
    this.hull?.dispose();
    for (const d of this.domes) {
      d.geometry.dispose();
      d.material.dispose();
    }
    this.body.group.remove(this.root);
    this.world.fx.remove(this.sky);
  }
}
const p0 = new THREE.Vector3(), sv = new THREE.Vector3(), lv = new THREE.Vector3(), zv = new THREE.Vector3();
