import * as THREE from 'three';
import { clamp } from '../core/math';
import { spend } from '../core/spare';
import type { PlanetBody } from '../render/planet';
import type { Ctx, Layer } from './field';
import { STEP, Spans, TALL } from './spans';

/**
 * Everything solid out of doors that nobody planned: rocks, trees and crystals, taken from the very instances that are drawn, and
 * whatever ship is parked there, taken from its hull. One to a world: `standing(body)`. `Outdoors` (a Layer) looks after it, and
 * through `Field` every footing on that world knows about it, and so does whoever asks a footing: feet, cameras, shots, crew,
 * ridden animals, loose things. Planet axes, heights in metres over the datum.
 *
 * Something else that moves about and is not to be walked through (an animal) puts a function in `extra`: given a point at the
 * feet and a radius, it moves the point out. `extra` is asked by `collide` and by nothing else.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---- One sort of thing, in its own metres

/** A rock: how high its top is over a square of ground, and how far out it goes at each height, each way round. */
interface Lump { top: Float32Array; out: Float32Array; high: number }
const G = 25, HALF = 1.3, ROUND = 32, RINGS = 12;
export function lumpOf(pos: ArrayLike<number>): Lump {
  const top = new Float32Array(G * G).fill(-1e3), n = pos.length / 9, c = (HALF * 2) / (G - 1); let high = 0;
  for (let t = 0; t < n; t++) {
    const o = t * 9, span = Math.max(Math.hypot(pos[o]! - pos[o + 3]!, pos[o + 2]! - pos[o + 5]!), Math.hypot(pos[o]! - pos[o + 6]!, pos[o + 2]! - pos[o + 8]!)), m = Math.max(1, Math.ceil(span / (c * 0.5)));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
      const u = i / m, v = j / m, w = 1 - u - v, x = pos[o]! * w + pos[o + 3]! * u + pos[o + 6]! * v, y = pos[o + 1]! * w + pos[o + 4]! * u + pos[o + 7]! * v, z = pos[o + 2]! * w + pos[o + 5]! * u + pos[o + 8]! * v;
      const k = Math.round((z + HALF) / c) * G + Math.round((x + HALF) / c); if (k >= 0 && k < G * G && y > top[k]!) top[k] = y; if (y > high) high = y;
    }
  }
  const L: Lump = { top, out: new Float32Array(ROUND * RINGS), high };
  for (let a = 0; a < ROUND; a++) for (let q = 0; q < RINGS; q++) {
    const y = (q / RINGS) * high, s = Math.sin((a / ROUND) * Math.PI * 2), co = Math.cos((a / ROUND) * Math.PI * 2); let r = HALF;
    while (r > 0 && topAt(L, co * r, s * r) < y) r -= 0.02;
    L.out[q * ROUND + a] = Math.max(0, r);
  }
  return L;
}
function topAt(L: Lump, x: number, z: number): number {
  const c = (HALF * 2) / (G - 1), u = (x + HALF) / c, v = (z + HALF) / c, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= G - 1 || j >= G - 1) return -1e3;
  const f = u - i, g = v - j, o = j * G + i, a = L.top[o]!, b = L.top[o + 1]!, d = L.top[o + G]!, e = L.top[o + G + 1]!;
  // At the rim some corners have nothing over them: there it is the nearest that counts.
  if (a < -9 || b < -9 || d < -9 || e < -9) return L.top[o + (f > 0.5 ? 1 : 0) + (g > 0.5 ? G : 0)]!;
  return (a * (1 - f) + b * f) * (1 - g) + (d * (1 - f) + e * f) * g;
}
/** How far out it goes at a height, one way. */
function outAt(L: Lump, y: number, a: number): number {
  if (y >= L.high) return 0;
  const q = clamp((y / L.high) * RINGS, 0, RINGS - 1.001), k = ((a / (Math.PI * 2)) * ROUND + ROUND * 2) % ROUND, i = Math.floor(k), f = k - i, j = Math.floor(q), g = q - j, n = (i + 1) % ROUND, O = L.out;
  return (O[j * ROUND + i]! * (1 - f) + O[j * ROUND + n]! * f) * (1 - g) + (O[(j + 1) * ROUND + i]! * (1 - f) + O[(j + 1) * ROUND + n]! * f) * g;
}

interface Sort { kind: 'rock' | 'tree' | 'crystal'; lump: Lump | null; limbs: Float32Array; /** Furthest out and up any of it goes, its own metres. */ wide: number; high: number }
const sorts = new WeakMap<THREE.BufferGeometry, Sort>();
function sortOf(near: THREE.BufferGeometry, height: number): Sort {
  let s = sorts.get(near); if (s) return s;
  const limbs = near.userData.limbs as number[] | undefined, kind = height === 6 && !limbs ? 'rock' : height === 8 ? 'crystal' : 'tree';
  if (!limbs) { const lump = lumpOf(near.getAttribute('position').array); s = { kind: 'rock', lump, limbs: new Float32Array(0), wide: HALF, high: lump.high }; }
  else {
    // Twigs give way. So does anything out of reach of all but a jetpack that is not the trunk.
    const keep: number[] = []; let wide = 0, high = 0;
    for (let i = 0; i < limbs.length; i += 8) { const r = Math.max(limbs[i + 6]!, limbs[i + 7]!); if (kind === 'tree' && r < 0.06 && i > 0) continue; if (kind === 'crystal' && r < 0.03) continue; for (let k = 0; k < 8; k++) keep.push(limbs[i + k]!); wide = Math.max(wide, Math.hypot(limbs[i]!, limbs[i + 2]!) + r, Math.hypot(limbs[i + 3]!, limbs[i + 5]!) + r); high = Math.max(high, limbs[i + 4]!); }
    s = { kind, lump: null, limbs: new Float32Array(keep), wide, high };
  }
  sorts.set(near, s); return s;
}

// ---- Where they are

const CELL = 5;
/** One square of planet and what the workers have strewn on it, sorted into small squares. Made the first time anybody asks near it. */
class Patch {
  private n = 0; private half = 0; private start = new Uint16Array(0); items = new Uint32Array(0);
  readonly meshes: THREE.InstancedMesh[] = []; readonly sorts: Sort[] = [];
  readonly o: V3; private e = V(); private f = V(); private up = V(); reach = 0; made = false;
  constructor(readonly group: THREE.Group) { this.o = group.position; for (const k of group.children) { const m = k as THREE.InstancedMesh, kit = m.userData.kit as { near: THREE.BufferGeometry; shadow: boolean; height: number } | undefined; if (kit?.shadow) { this.meshes.push(m); this.reach = Math.max(this.reach, m.boundingSphere ? m.boundingSphere.center.length() + m.boundingSphere.radius : 400); } } }
  private make(kit = (m: THREE.InstancedMesh) => m.userData.kit as { near: THREE.BufferGeometry; height: number }) {
    this.made = true; this.up.copy(this.o).normalize(); this.e.set(0, 1, 0).cross(this.up); if (this.e.lengthSq() < 0.01) this.e.set(1, 0, 0).cross(this.up); this.e.normalize(); this.f.crossVectors(this.up, this.e);
    let far = 0; for (const m of this.meshes) { this.sorts.push(sortOf(kit(m).near, kit(m).height)); const A = m.instanceMatrix.array; for (let j = 0, N = m.count * 16; j < N; j += 16) far = Math.max(far, Math.abs(A[j + 12]! * this.e.x + A[j + 13]! * this.e.y + A[j + 14]! * this.e.z), Math.abs(A[j + 12]! * this.f.x + A[j + 13]! * this.f.y + A[j + 14]! * this.f.z)); }
    this.half = far + 8; this.n = Math.max(1, Math.ceil((this.half * 2) / CELL)); const n = this.n, count = new Uint16Array(n * n + 1);
    const each = (fn: (cell: number, id: number) => void) => this.meshes.forEach((m, q) => {
      const A = m.instanceMatrix.array, S = this.sorts[q]!;
      for (let i = 0, j = 0; i < m.count; i++, j += 16) { const s = Math.hypot(A[j]!, A[j + 1]!, A[j + 2]!), w = S.wide * s; if (s < 0.02 || (S.kind === 'rock' && S.high * s < 0.1)) continue; const u = this.u(A[j + 12]!, A[j + 13]!, A[j + 14]!), v = this.v(A[j + 12]!, A[j + 13]!, A[j + 14]!); for (let y = this.c(v - w), y1 = this.c(v + w); y <= y1; y++) for (let x = this.c(u - w), x1 = this.c(u + w); x <= x1; x++) fn(y * n + x, (q << 24) | i); }
    });
    each((c) => { count[c + 1]!++; }); for (let i = 0; i < n * n; i++) count[i + 1]! += count[i]!;
    this.start = count.slice(); this.items = new Uint32Array(count[n * n]!); each((c, id) => { this.items[count[c]!++] = id; });
  }
  private u(x: number, y: number, z: number) { return x * this.e.x + y * this.e.y + z * this.e.z; }
  private v(x: number, y: number, z: number) { return x * this.f.x + y * this.f.y + z * this.f.z; }
  private c(u: number) { return clamp(Math.floor((u + this.half) / CELL), 0, this.n - 1); }
  /** Ids near a point: `items[a..b)` for each small square, by way of `fn`. */
  near(p: V3, r: number, fn: (P: Patch, id: number) => void) {
    if (!this.meshes.length) return; const dx = p.x - this.o.x, dy = p.y - this.o.y, dz = p.z - this.o.z, far = this.reach + r; if (dx * dx + dy * dy + dz * dz > far * far) return;
    if (!this.made) this.make();
    const u = this.u(dx, dy, dz), v = this.v(dx, dy, dz), H = this.half + r; if (Math.abs(u) > H || Math.abs(v) > H) return;
    const x0 = this.c(u - r), x1 = this.c(u + r); for (let y = this.c(v - r), y1 = this.c(v + r); y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * this.n + x; for (let i = this.start[k]!, e = this.start[k + 1]!; i < e; i++) fn(this, this.items[i]!); }
  }
}

/** The one being looked at: filled in by `take`, so that nothing is made for each of thousands of questions. */
const T = { S: null as unknown as Sort, A: null as unknown as ArrayLike<number>, j: 0, sx: 1, sy: 1, x: 0, y: 0, z: 0 };
/** Where a point is as an instance sees it: in metres along its own axes, not yet divided by its size. */
function take(P: Patch, id: number, p: V3): boolean {
  const q = id >>> 24, i = id & 0xffffff, m = P.meshes[q]!, A = m.instanceMatrix.array, j = i * 16, sx = Math.hypot(A[j]!, A[j + 1]!, A[j + 2]!), sy = Math.hypot(A[j + 4]!, A[j + 5]!, A[j + 6]!);
  if (sx < 0.02 || (m.userData.down as Set<number> | undefined)?.has(i)) return false;
  const dx = p.x - P.o.x - A[j + 12]!, dy = p.y - P.o.y - A[j + 13]!, dz = p.z - P.o.z - A[j + 14]!;
  T.S = P.sorts[q]!; T.A = A; T.j = j; T.sx = sx; T.sy = sy;
  T.x = (dx * A[j]! + dy * A[j + 1]! + dz * A[j + 2]!) / sx; T.y = (dx * A[j + 4]! + dy * A[j + 5]! + dz * A[j + 6]!) / sy; T.z = (dx * A[j + 8]! + dy * A[j + 9]! + dz * A[j + 10]!) / sx;
  return true;
}
/** Along the ground, by the instance's own x and z. */
function slide(p: V3, x: number, z: number) { const { A, j, sx } = T, a = x / sx, b = z / sx; p.x += A[j]! * a + A[j + 8]! * b; p.y += A[j + 1]! * a + A[j + 9]! * b; p.z += A[j + 2]! * a + A[j + 10]! * b; T.x += x; T.z += z; }

export interface Thing { at: V3; r: number; h: number; kind: 'rock' | 'tree' | 'crystal'; mesh: THREE.InstancedMesh; i: number; /** Small enough to go over, or down. */ small: boolean }
interface Felled { mesh: THREE.InstancedMesh; i: number; from: THREE.Matrix4; axis: V3; t: number; w: number }
const a = V(), b = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), s3 = V();

export class Standing {
  /** More things that push people out of themselves: animals and the like. Feet in planet axes, moved in place. */
  readonly extra: ((p: V3, r: number) => void)[] = [];
  /** What the places and layers of this world know of walls, for whoever has no footing to ask: the ship in the air. */
  field: { blocked(p: V3): boolean; floor(p: V3): number } | null = null;
  /** Set by somebody who deals with stones and trees in their own way while they ask about walls. */
  mute = false;
  private patches: Patch[] = []; private seen = -1; private asked = 0;
  private down: Felled[] = [];
  /** The ship on its legs. */
  private hull: { of: THREE.Object3D; S: Spans; pos: V3; quat: THREE.Quaternion; inv: THREE.Quaternion; reach: number } | null = null;
  private stood = 0;
  private shape: { of: THREE.Object3D; S: Spans | null; reach: number; work: (() => boolean) | null } | null = null;
  constructor(readonly body: PlanetBody) {}

  // ---- Keeping up

  update(dt: number, c: Ctx | null) {
    if ((this.asked -= dt) <= 0) { this.asked = 0.2; this.look(); }
    this.topple(dt);
    if (c) this.park(c);
  }
  /** Which squares there are. They come and go with the ground. */
  private look() {
    const kids = this.body.group.children; this.seen = kids.length;
    const was = new Map(this.patches.map((p) => [p.group, p])); this.patches = [];
    for (const g of kids) if (g.userData.scatter && g.children.length) { const p = was.get(g as THREE.Group) ?? new Patch(g as THREE.Group); if (p.meshes.length) this.patches.push(p); }
  }
  private near(p: V3, r: number, fn: (P: Patch, id: number) => void) { if (this.seen !== this.body.group.children.length) this.look(); for (const P of this.patches) P.near(p, r, fn); }

  /** Takes the outline of whatever ship is parked here, a little at a time, once for each ship. */
  private park(c: Ctx) {
    const k = c.craft, g = k.group; this.hull = null;
    if (!k.parked || !g) { this.stood = 0; return; }
    // Not before the legs are down.
    if (this.shape?.of !== g && (this.stood += c.dt) < 0.8) return;
    if (this.shape?.of !== g) this.shape = { of: g, S: null, reach: 0, work: outline(g, k.radius, (S, reach) => { this.shape = { of: g, S, reach, work: null }; }) };
    const w = this.shape!; if (w.work) spend(2.5, w.work);
    if (!w.S) return;
    this.body.toLocal(k.pos, a); q0.copy(this.body.quat).invert().multiply(k.quat);
    this.hull = { of: g, S: w.S, pos: a.clone(), quat: q0.clone(), inv: q0.clone().invert(), reach: w.reach };
  }
  /** Whether the ship's own outline is in use yet. */
  get ship() { return !!this.hull; }
  private aboard(p: V3, r: number): V3 | null { const h = this.hull; return h && p.distanceToSquared(h.pos) < (h.reach + r) ** 2 ? b.copy(p).sub(h.pos).applyQuaternion(h.inv) : null; }

  // ---- Questions. As in `Footing`

  private P = V(); private r = 0; private best = 0; private hit = false; private g = V();
  collide(p: V3, r: number) {
    const h = p.length();
    if (!this.mute) { this.P = p; this.r = r; this.near(p, r, this.push); }
    const l = this.aboard(p, r + 1);
    if (l) { const to = this.hull!.S.shove(l.x, l.y, l.z, r); if (to) p.copy(l.set(to[0], l.y, to[1])).applyQuaternion(this.hull!.quat).add(this.hull!.pos); }
    if (!this.mute) for (const fn of this.extra) fn(p, r);
    if (p.length() !== h) p.setLength(h);
  }
  private push = (P: Patch, id: number) => {
    if (!take(P, id, this.P)) return;
    const { S, sx, sy } = T, r = this.r;
    if (S.lump) {
      const y = T.y + STEP; if (y >= S.high * sy || T.y + TALL < 0) return;
      const d = Math.hypot(T.x, T.z); if (d > S.wide * sx + r) return;
      const w = Math.atan2(T.z, T.x), R = outAt(S.lump, Math.max(0, y / sy), w) * sx; if (d >= R + r || R < 0.05) return;
      // Out along the face of it and not from the middle, so that one slides past.
      const e = 0.12, dr = ((outAt(S.lump, Math.max(0, y / sy), w + e) - outAt(S.lump, Math.max(0, y / sy), w - e)) * sx) / (2 * e), co = d > 1e-3 ? T.x / d : 1, si = d > 1e-3 ? T.z / d : 0, k = clamp(dr / Math.max(R, 0.1), -1.2, 1.2), m = Math.hypot(1, k), need = (R + r - d) / m;
      slide(this.P, ((co + si * k) / m) * need, ((si - co * k) / m) * need);
      return;
    }
    const L = S.limbs; if (T.y > S.high * sy + 0.5 || T.y + TALL < 0 || Math.abs(T.x) > S.wide * sx + r || Math.abs(T.z) > S.wide * sx + r) return;
    for (let i = 0; i < L.length; i += 8) {
      const ax = L[i]! * sx, ay = L[i + 1]! * sy, az = L[i + 2]! * sx, ux = L[i + 3]! * sx - ax, uy = L[i + 4]! * sy - ay, uz = L[i + 5]! * sx - az, thick = Math.max(L[i + 6]!, L[i + 7]!) * sx, uu = ux * ux + uy * uy + uz * uz;
      if (Math.min(ay, ay + uy) - thick > T.y + TALL || Math.max(ay, ay + uy) + thick < T.y + 0.25 || uu < 1e-6) continue;
      for (let k = 0; k < 3; k++) {
        const y = T.y + 0.45 + k * 0.55, t = clamp(((T.x - ax) * ux + (y - ay) * uy + (T.z - az) * uz) / uu, 0, 1), dx = T.x - ax - ux * t, dy = y - ay - uy * t, dz = T.z - az - uz * t, w = (L[i + 6]! + (L[i + 7]! - L[i + 6]!) * t) * sx + r, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= w * w) continue;
        const f = Math.hypot(dx, dz), need = Math.sqrt(Math.max(0, w * w - dy * dy)) - f; if (need <= 0) continue;
        if (f > 1e-3) slide(this.P, (dx / f) * need, (dz / f) * need); else slide(this.P, need, 0);
      }
    }
  };
  /** Top of a stone, or of any of the ship, that feet at `p` stand on or can step to. */
  floor(p: V3): number {
    this.best = -Infinity; const h = p.length();
    if (!this.mute) { this.P = p; this.near(p, 0, this.tread); }
    let f = this.best === -Infinity ? this.best : h - this.body.def.radius + this.best;
    const l = this.aboard(p, 0); if (l) { const t = this.hull!.S.floor(l.x, l.y, l.z); if (t > -Infinity) f = Math.max(f, h - this.body.def.radius + t - l.y); }
    return f;
  }
  private tread = (P: Patch, id: number) => { if (!take(P, id, this.P) || !T.S.lump) return; const up = topAt(T.S.lump, T.x / T.sx, T.z / T.sx) * T.sy - T.y; if (up < STEP + 0.06 && up > this.best && T.y + up > 0) this.best = up; };
  /** Which way is up, and how steeply, on the stone under `p`: metres a metre, along the ground. False if it is not a stone one is on. */
  tilt(p: V3, out: V3): boolean {
    this.best = -Infinity; this.hit = false; this.P = p; if (!this.mute) this.near(p, 0, this.lean); if (!this.hit) return false;
    out.copy(this.g); return true;
  }
  private lean = (P: Patch, id: number) => {
    if (!take(P, id, this.P) || !T.S.lump) return; const L = T.S.lump, { sx, sy, A, j } = T, e = 0.3, x = T.x, z = T.z, t = topAt(L, x / sx, z / sx) * sy - T.y; if (t < -0.4 || t > STEP || t < this.best) return;
    this.best = t; this.hit = true;
    const s = (u: number, v: number) => Math.max(0, topAt(L, u / sx, v / sx) * sy), gx = (s(x + e, z) - s(x - e, z)) / (2 * e), gz = (s(x, z + e) - s(x, z - e)) / (2 * e); this.g.set(A[j]! * gx + A[j + 8]! * gz, A[j + 1]! * gx + A[j + 9]! * gz, A[j + 2]! * gx + A[j + 10]! * gz).divideScalar(sx);
  };
  ceiling(p: V3): number { const l = this.aboard(p, 0); if (!l) return Infinity; const t = this.hull!.S.ceiling(l.x, l.y, l.z); return t === Infinity ? t : p.length() - this.body.def.radius + t - l.y; }
  /** For a camera: stones, thick stems and the ship. A thin tree between one and one's back is only a tree. */
  blocked(p: V3): boolean { this.hit = false; if (!this.mute) { this.P = p; this.near(p, 0.1, this.within); } if (this.hit) return true; const l = this.aboard(p, 0); return !!l && this.hull!.S.inside(l.x, l.y, l.z, 0.1); }
  private within = (P: Patch, id: number) => {
    if (this.hit || !take(P, id, this.P)) return; const { S, sx, sy } = T;
    if (S.lump) { if (T.y > -0.5 && T.y < S.high * sy + 0.12) this.hit = T.y < topAt(S.lump, T.x / sx, T.z / sx) * sy + 0.12; return; }
    if (T.y > S.high * sy) return; const L = S.limbs;
    for (let i = 0; i < L.length && !this.hit; i += 8) { const r = Math.max(L[i + 6]!, L[i + 7]!) * sx; if (r < 0.3) continue; this.hit = gap(L, i, sx, sy, T.x, T.y, T.z) < r; }
  };
  /** How far a straight line goes before it meets a stone or a stem, or `max`. The ship is for `blocked` to find. */
  cast(from: V3, dir: V3, max: number): number {
    this.best = max; this.P = from; this.g.copy(dir);
    for (let t = 0; t < this.best; t += 4) this.near(a.copy(dir).multiplyScalar(t + 2).add(from), 2.2, this.struck);
    return this.best;
  }
  private struck = (P: Patch, id: number) => {
    if (!take(P, id, this.P)) return; const { S, sx, sy, A, j } = T, d = this.g, vx = (d.x * A[j]! + d.y * A[j + 1]! + d.z * A[j + 2]!) / sx, vy = (d.x * A[j + 4]! + d.y * A[j + 5]! + d.z * A[j + 6]!) / sy, vz = (d.x * A[j + 8]! + d.y * A[j + 9]! + d.z * A[j + 10]!) / sx;
    if (S.lump) {
      const R = Math.max(S.wide * sx, S.high * sy), k = -(T.x * vx + T.y * vy + T.z * vz), off = T.x * T.x + T.y * T.y + T.z * T.z - k * k; if (off > R * R) return;
      const s = Math.sqrt(R * R - off); for (let t = Math.max(0, k - s); t < Math.min(this.best, k + s); t += 0.08) { const y = T.y + vy * t; if (y > 0 && y < topAt(S.lump, (T.x + vx * t) / sx, (T.z + vz * t) / sx) * sy) { this.best = t; return; } }
      return;
    }
    const L = S.limbs;
    for (let i = 0; i < L.length; i += 8) {
      // The line and the limb at their nearest, both going straight.
      const ax = L[i]! * sx - T.x, ay = L[i + 1]! * sy - T.y, az = L[i + 2]! * sx - T.z, ux = (L[i + 3]! - L[i]!) * sx, uy = (L[i + 4]! - L[i + 1]!) * sy, uz = (L[i + 5]! - L[i + 2]!) * sx, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, wu = ax * ux + ay * uy + az * uz, wv = ax * vx + ay * vy + az * vz, den = uu - uv * uv, s = clamp(den > 1e-6 ? (uv * wv - wu) / den : 0, 0, 1), t = wv + uv * s; if (t < 0 || t > this.best) continue;
      const x = ax + ux * s - vx * t, y = ay + uy * s - vy * t, z = az + uz * s - vz * t, r = (L[i + 6]! + (L[i + 7]! - L[i + 6]!) * s) * sx; if (x * x + y * y + z * z < r * r) this.best = Math.max(0, t - r);
    }
  };

  // ---- For things on wheels, and wings

  /** Everything within so many metres, as upright cylinders. */
  list(p: V3, R: number): Thing[] {
    const out: Thing[] = [], had = new Set<Patch | number>(); let last: Patch | null = null;
    this.near(p, R, (P, id) => {
      if (P !== last) { had.clear(); last = P; } if (had.has(id)) return; had.add(id); if (!take(P, id, p)) return;
      const { S, sx, sy } = T; if (T.x * T.x + T.y * T.y + T.z * T.z > (R + 0.5 * sx) ** 2) return; const mesh = P.meshes[id >>> 24]!, i = id & 0xffffff, A = T.A, j = T.j, at = V(A[j + 12]!, A[j + 13]!, A[j + 14]!).add(P.o);
      if (S.kind === 'rock') { const h = S.high * sy, r = sx * 0.92; if (r >= 0.12) out.push({ at, r: r * 0.93, h, kind: 'rock', mesh, i, small: h < 0.42 }); return; }
      const h = S.high * sy; out.push({ at, r: S.kind === 'tree' ? Math.max(0.1, S.limbs[6]! * sx) : sx * 0.5, h, kind: S.kind, mesh, i, small: S.kind === 'tree' ? h < 5.5 : sx < 0.5 });
    });
    return out;
  }
  /** Over it goes, away from whoever it was. From now on it is nothing but scenery. */
  fell(s: Pick<Thing, 'mesh' | 'i' | 'at'>, way: V3) {
    const gone = (s.mesh.userData.down ??= new Set<number>()) as Set<number>; if (gone.has(s.i)) return; gone.add(s.i);
    s.mesh.getMatrixAt(s.i, m4); const up = V().copy(s.at).normalize(), axis = V().crossVectors(up, way); if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0).cross(up);
    this.down.push({ mesh: s.mesh, i: s.i, from: m4.clone(), axis: axis.normalize(), t: 0, w: 1.4 });
  }
  /** Trodden into the ground, by something a good deal heavier: at most this much is left showing. */
  press(s: Thing, left: number) { s.mesh.getMatrixAt(s.i, m4); const k = s.h - left; if (k <= 0) return; a.copy(s.at).normalize().multiplyScalar(-k); m4.elements[12]! += a.x; m4.elements[13]! += a.y; m4.elements[14]! += a.z; s.mesh.setMatrixAt(s.i, m4); s.mesh.instanceMatrix.needsUpdate = true; }
  /** Trees on their way down. */
  private topple(dt: number) {
    if (!this.down.length) return;
    this.down = this.down.filter((f) => {
      if (!f.mesh.parent?.parent) return false;
      f.w += dt * (2 + 7 * Math.sin(f.t)); f.t = Math.min(1.5, f.t + f.w * dt); f.from.decompose(a, q0, s3); q0.premultiply(q1.setFromAxisAngle(f.axis, f.t));
      f.mesh.setMatrixAt(f.i, m4.compose(a, q0, s3)); f.mesh.instanceMatrix.needsUpdate = true; return f.t < 1.5;
    });
  }
}
/** Metres from a point to the middle of a limb. */
function gap(L: Float32Array, i: number, sx: number, sy: number, x: number, y: number, z: number) { const ax = L[i]! * sx, ay = L[i + 1]! * sy, az = L[i + 2]! * sx, ux = L[i + 3]! * sx - ax, uy = L[i + 4]! * sy - ay, uz = L[i + 5]! * sx - az, t = clamp(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / Math.max(1e-6, ux * ux + uy * uy + uz * uz), 0, 1); return Math.hypot(x - ax - ux * t, y - ay - uy * t, z - az - uz * t); }

/** Everything that is really there of an object, as columns: slices of work, the last of which hands over what came of it. */
export function outline(root: THREE.Object3D, radius: number, done: (S: Spans, reach: number) => void): () => boolean {
  const parts: { pos: ArrayLike<number>; idx: ArrayLike<number> | null; n: number; m: THREE.Matrix4 }[] = [], inv = new THREE.Matrix4();
  root.updateWorldMatrix(false, true); inv.copy(root.matrixWorld).invert();
  // The ship is not drawn while somebody sits in it, and is there all the same.
  for (const kid of root.children) kid.traverseVisible((o) => {
    const m = o as THREE.Mesh, g = m.geometry, mat = m.material as THREE.Material; if (!m.isMesh || !m.castShadow || (mat as THREE.ShaderMaterial).isShaderMaterial || !g.getAttribute('position')) return;
    const pos = g.getAttribute('position').array, idx = g.index?.array ?? null, n = (idx ? idx.length : pos.length / 3) / 3, own = inv.clone().multiply(m.matrixWorld), im = m as THREE.InstancedMesh;
    if (im.isInstancedMesh) for (let i = 0; i < im.count; i++) { const q = new THREE.Matrix4(); im.getMatrixAt(i, q); parts.push({ pos, idx, n, m: q.premultiply(own) }); } else parts.push({ pos, idx, n, m: own });
  });
  const lo: [number, number, number] = [1e9, 1e9, 1e9], hi: [number, number, number] = [-1e9, -1e9, -1e9], p = [V(), V(), V()]; let S: Spans | null = null, k = 0, t = 0;
  const corner = (q: typeof parts[number], i: number, o: V3) => { const v = q.idx ? q.idx[i]! : i; return o.set(q.pos[v * 3]!, q.pos[v * 3 + 1]!, q.pos[v * 3 + 2]!).applyMatrix4(q.m); };
  return () => {
    const q = parts[k];
    if (!q) { if (!S) { if (!parts.length) { done(new Spans([0, 0, 0], [0, 0, 0], 1), 0); return true; } S = new Spans(lo, hi, clamp(radius / 45, 0.2, 1)); k = t = 0; return false; } S.close(); done(S, Math.hypot(Math.max(-lo[0], hi[0]), Math.max(-lo[1], hi[1]), Math.max(-lo[2], hi[2]))); return true; }
    for (const e = Math.min(q.n, t + 250); t < e; t++) { for (let i = 0; i < 3; i++) corner(q, t * 3 + i, p[i]!); if (S) S.tri(p[0]!.x, p[0]!.y, p[0]!.z, p[1]!.x, p[1]!.y, p[1]!.z, p[2]!.x, p[2]!.y, p[2]!.z); else for (const c of p) { lo[0] = Math.min(lo[0], c.x); lo[1] = Math.min(lo[1], c.y); lo[2] = Math.min(lo[2], c.z); hi[0] = Math.max(hi[0], c.x); hi[1] = Math.max(hi[1], c.y); hi[2] = Math.max(hi[2], c.z); } }
    if (t >= q.n) { t = 0; k++; }
    return false;
  };
}

const worlds = new WeakMap<PlanetBody, Standing>();
/** What stands about on a world. The same one for everybody who asks. */
export function standing(body: PlanetBody): Standing { let s = worlds.get(body); if (!s) worlds.set(body, (s = new Standing(body))); return s; }

/** Looks after it, and answers for it wherever `Field` asks its layers. */
export class Outdoors implements Layer {
  private S: Standing;
  constructor(body: PlanetBody, _c: Ctx) { this.S = standing(body); }
  update(dt: number, c: Ctx) { this.S.mute = false; this.S.update(dt, c); }
  collide(p: V3, r: number) { this.S.collide(p, r); }
  floor(p: V3) { return this.S.floor(p); }
  ceiling(p: V3) { return this.S.ceiling(p); }
  blocked(p: V3) { return this.S.blocked(p); }
  dispose() { this.S.field = null; this.S.extra.length = 0; this.S.mute = false; }
}
