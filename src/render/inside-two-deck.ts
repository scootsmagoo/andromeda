import * as THREE from 'three';
import { clamp, saturate, smoothstep, type Rgb } from '../core/math';
import { spent } from '../core/spare';
import { LAMPS, makeLit, type LitUniforms } from './lit';
import { RoomDeck, type RoomHit } from './roomdeck';
import { K, Kit, hullMaterial, hullUniforms, livery, type HullUniforms } from './stationkit';
import { thingMat } from './things';
import type { World } from './world';

/**
 * The inside of a public building, put together from areas (halls, side rooms, the ways between) and solids (everything one bumps into).
 * Walls stand where areas end and open where they overlap; nobody can leave the areas, so nobody can fall out of the world.
 * All of its light is worked out once and written into the mesh, so sixty lamps cost what none do.
 */

/** What an area is made of: wall, the lower part of it, floor, roof and its ribs. */
export interface Coat { wall: Rgb; wk?: number; dado?: Rgb; dk?: number; dh?: number; trim?: Rgb; floor: Rgb; fk?: number; roof: Rgb; rk?: number; rib?: Rgb }
export interface Area {
  x: number; z: number; hx: number; hz: number; /** Round, this wide. */ r?: number; y?: number; h: number;
  roof?: 'flat' | 'barrel' | 'gable' | 'dome'; rise?: number; /** Which way a barrel or a gable runs. */ along?: 'x' | 'z'; coat: Coat;
  /** A way through: its floor and roof stop where the rooms at its ends begin. */ link?: boolean;
  /** Light from nowhere in particular. */ amb?: Rgb; /** All of its light, the lamps in it included, turned down to this. */ dim?: number; /** Parts somebody else draws. */ bare?: { wall?: boolean; roof?: boolean; floor?: boolean };
}
/** Something in the way: a box (turned by `a`, as Kit.at turns), or a drum, or a piece of a ring from `a0` to `a1`. `b` to `t` high. */
export interface Solid { x: number; z: number; hx: number; hz: number; a?: number; r?: number; ri?: number; a0?: number; a1?: number; b: number; t: number; /** Stops feet and not bullets. */ thin?: boolean; /** Only there while this says so. */ on?: () => boolean }
export interface Bulb { x: number; y: number; z: number; c: Rgb; p: number; /** How far it carries before it has halved. */ k: number; area: number; /** Not for people: too small to matter. */ minor?: boolean }

/** How high somebody can step. */
export const STEP = 0.36;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a_ = V(), TAU = Math.PI * 2, CELL = 3;
const turnIn = (s: Solid, x: number, z: number): [number, number] => { const dx = x - s.x, dz = z - s.z; if (!s.a) return [dx, dz]; const c = Math.cos(s.a), q = Math.sin(s.a); return [dx * c - dz * q, dx * q + dz * c]; };
/** Whether an angle is in a ring's piece, and by how much it misses. */
const offArc = (s: Solid, a: number) => { if (s.a0 === undefined) return 0; const w = s.a1! - s.a0, m = s.a0 + w / 2; let d = (a - m) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.max(0, Math.abs(d) - w / 2) * (Math.sign(d) || 1); };
const over = (s: Solid, x: number, z: number, e = 0): boolean => { if (s.r !== undefined) { const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); return d < s.r + e && d > (s.ri ?? -1) - e && Math.abs(offArc(s, Math.atan2(dz, dx))) * d <= e; } const [u, v] = turnIn(s, x, z); return Math.abs(u) < s.hx + e && Math.abs(v) < s.hz + e; };
export const roofAt = (q: Area, x: number, z: number): number => {
  const top = (q.y ?? 0) + q.h, rise = q.rise ?? 0; if (!rise || !q.roof || q.roof === 'flat') return top;
  if (q.roof === 'dome') { const d = Math.hypot(x - q.x, z - q.z) / (q.r ?? Math.max(q.hx, q.hz)); return top + rise * Math.sqrt(Math.max(0, 1 - d * d)); }
  const u = Math.min(1, Math.abs(q.along === 'x' ? (z - q.z) / q.hz : (x - q.x) / q.hx)); return top + rise * (q.roof === 'gable' ? 1 - u : Math.sqrt(1 - u * u));
};
export const within = (q: Area, x: number, z: number, e = 0) => (q.r ? Math.hypot(x - q.x, z - q.z) < q.r + e : Math.abs(x - q.x) < q.hx + e && Math.abs(z - q.z) < q.hz + e);

/** Where one can be: the walls, floors and furniture of a place, with nothing to draw. Tests walk about in it. */
export class Plan {
  readonly areas: Area[] = [];
  readonly solids: Solid[] = [];
  private grid = new Map<number, Solid[]>();
  solid(s: Solid): Solid {
    this.solids.push(s); const w = (s.r ?? Math.hypot(s.hx, s.hz)) + 0.8;
    for (let i = Math.floor((s.x - w) / CELL); i <= Math.floor((s.x + w) / CELL); i++) for (let j = Math.floor((s.z - w) / CELL); j <= Math.floor((s.z + w) / CELL); j++) { const k = i * 4096 + j, l = this.grid.get(k); if (l) l.push(s); else this.grid.set(k, [s]); }
    return s;
  }
  near(x: number, z: number): readonly Solid[] { return this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? NONE; }
  /** The area somebody is in, by number, or -1. */
  areaAt(x: number, z: number, y = 0): number { let best = -1; for (let i = 0; i < this.areas.length; i++) { const q = this.areas[i]!; if (within(q, x, z) && y < roofAt(q, x, z) && (best < 0 || (this.areas[best]!.link && !q.link))) best = i; } return best; }
  floor(x: number, y: number, z: number): number | null {
    let f: number | null = null;
    for (const q of this.areas) if (within(q, x, z, 0.35)) { const h = q.y ?? 0; if (f === null || (h > f && h <= y + STEP) || (f > y + STEP && h < f)) f = h; }
    if (f === null) return null;
    for (const s of this.near(x, z)) if (s.t > f && s.t <= y + STEP && over(s, x, z, 0.02) && (!s.on || s.on())) f = s.t;
    return f;
  }
  ceiling(x: number, y: number, z: number): number {
    let c = -Infinity; for (const q of this.areas) if (within(q, x, z, 0.02)) c = Math.max(c, roofAt(q, x, z));
    if (c === -Infinity) return y + 3;
    for (const s of this.near(x, z)) if (s.b > y + 1 && s.b < c && !s.thin && over(s, x, z) && (!s.on || s.on())) c = s.b;
    return c;
  }
  collide(p: THREE.Vector3, r: number) {
    for (let n = 0; n < 3; n++) {
      let hit = false;
      for (const s of this.near(p.x, p.z)) {
        if (s.t <= p.y + STEP || s.b > p.y + 1.7 || (s.on && !s.on())) continue;
        if (s.r !== undefined) {
          const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1e-4, a = Math.atan2(dz, dx), off = offArc(s, a) * d; if (d > s.r + r || d < (s.ri ?? -9) - r || Math.abs(off) > r) continue;
          const out = s.r + r - d, inn = s.ri !== undefined ? d - (s.ri - r) : Infinity; let side = Infinity, sg = 1;
          if (s.a0 !== undefined) { const m = (s.a0 + s.a1!) / 2; let e = (a - m) % TAU; if (e > Math.PI) e -= TAU; if (e < -Math.PI) e += TAU; sg = Math.sign(e) || 1; side = ((s.a1! - s.a0) / 2 - Math.abs(e)) * d + r; }
          if (out <= inn && out <= side) { p.x = s.x + (dx / d) * (s.r + r); p.z = s.z + (dz / d) * (s.r + r); } else if (inn <= side) { const q = Math.max(0, s.ri! - r); p.x = s.x + (dx / d) * q; p.z = s.z + (dz / d) * q; } else { const b = a + (sg * side) / d; p.x = s.x + Math.cos(b) * d; p.z = s.z + Math.sin(b) * d; }
          hit = true; continue;
        }
        const [u, v] = turnIn(s, p.x, p.z), ox = s.hx + r - Math.abs(u), oz = s.hz + r - Math.abs(v); if (ox <= 0 || oz <= 0) continue;
        const du = ox < oz ? (Math.sign(u) || 1) * ox : 0, dv = ox < oz ? 0 : (Math.sign(v) || 1) * oz, c = Math.cos(s.a ?? 0), q = Math.sin(s.a ?? 0); p.x += du * c + dv * q; p.z += -du * q + dv * c; hit = true;
      }
      if (this.hold(p, r)) hit = true; if (!hit) break;
    }
  }
  /** Back inside, if they were getting out. */
  private hold(p: THREE.Vector3, r: number): boolean {
    let bx = p.x, bz = p.z, best = Infinity;
    for (const q of this.areas) {
      const y0 = q.y ?? 0; if (p.y + 1.2 > roofAt(q, p.x, p.z) && within(q, p.x, p.z)) continue; if (y0 > p.y + STEP + 0.05) continue;
      if (q.r) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), m = q.r - r; if (d <= m) return false; if (d - m < best) { best = d - m; bx = q.x + (dx / d) * m; bz = q.z + (dz / d) * m; } continue; }
      const x = clamp(p.x, q.x - q.hx + r, q.x + q.hx - r), z = clamp(p.z, q.z - q.hz + r, q.z + q.hz - r), d = Math.hypot(x - p.x, z - p.z); if (d < 1e-9) return false; if (d < best) { best = d; bx = x; bz = z; }
    }
    if (best < Infinity) { p.x = bx; p.z = bz; return true; } return false;
  }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null {
    let best = max, n: THREE.Vector3 | null = null; const flat = Math.hypot(dir.x, dir.z);
    // Out of the last area there is.
    let t = 0;
    for (let i = 0; i < 8 && t < best; i++) {
      const x = from.x + dir.x * (t + 0.01), z = from.z + dir.z * (t + 0.01), y = from.y + dir.y * (t + 0.01); let far = -1, wall: THREE.Vector3 | null = null, lid = false;
      for (const q of this.areas) {
        if (!within(q, x, z) || y > roofAt(q, x, z) || y < (q.y ?? 0) - 0.02) continue; let e = Infinity, w = V(0, 1, 0), up = false;
        if (flat > 1e-6) { if (q.r) { const ox = from.x - q.x, oz = from.z - q.z, A = flat * flat, B = ox * dir.x + oz * dir.z, C = ox * ox + oz * oz - q.r * q.r, D = B * B - A * C; if (D > 0) { e = (-B + Math.sqrt(D)) / A; w = V(-(ox + dir.x * e), 0, -(oz + dir.z * e)).normalize(); } }
          else { const ex = Math.abs(dir.x) > 1e-9 ? (q.x + Math.sign(dir.x) * q.hx - from.x) / dir.x : Infinity, ez = Math.abs(dir.z) > 1e-9 ? (q.z + Math.sign(dir.z) * q.hz - from.z) / dir.z : Infinity; e = Math.min(ex, ez); w = ex < ez ? V(-Math.sign(dir.x)) : V(0, 0, -Math.sign(dir.z)); } }
        if (dir.y < -1e-6) { const f = ((q.y ?? 0) - from.y) / dir.y; if (f < e) { e = f; w = V(0, 1, 0); up = true; } }
        if (dir.y > 1e-6) { // Roofs are curved: walk up to them.
          const m = Math.min(e, best), s = (m - t) / 16; for (let k = 1, u = t; k <= 16; k++) { u = t + s * k; if (from.y + dir.y * u > roofAt(q, from.x + dir.x * u, from.z + dir.z * u)) { let lo = u - s, hi = u; for (let j = 0; j < 7; j++) { const c = (lo + hi) / 2; if (from.y + dir.y * c > roofAt(q, from.x + dir.x * c, from.z + dir.z * c)) hi = c; else lo = c; } if (hi < e) { e = hi; w = V(0, -1, 0); up = true; } break; } }
        }
        if (e > far) { far = e; wall = w; lid = up; }
      }
      if (far < 0) { if (i && t < best) { best = t; } break; }
      t = far; n = wall; if (lid) { if (t < best) best = t; break; }
    }
    if (t < best) best = t; if (best >= max) n = null;
    for (const s of this.solids) {
      if (s.thin || (s.on && !s.on())) continue; const w = s.r ?? Math.hypot(s.hx, s.hz), cx = s.x - from.x, cz = s.z - from.z;
      if (flat > 1e-6) { const m = clamp((cx * dir.x + cz * dir.z) / (flat * flat), 0, best); if (Math.hypot(cx - dir.x * m, cz - dir.z * m) > w) continue; } else if (Math.hypot(cx, cz) > w) continue;
      const h = s.r !== undefined ? this.drum(s, from, dir, best) : this.slab(s, from, dir, best); if (h) { best = h.d; n = h.normal; }
    }
    return n && best < max ? { d: Math.max(0, best), normal: n } : null;
  }
  private slab(s: Solid, from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null {
    const [ox, oz] = turnIn(s, from.x, from.z), c = Math.cos(s.a ?? 0), q = Math.sin(s.a ?? 0), o = [ox, from.y, oz], d = [dir.x * c - dir.z * q, dir.y, dir.x * q + dir.z * c], lo = [-s.hx, s.b, -s.hz], hi = [s.hx, s.t, s.hz]; let t0 = 0, t1 = max, ax = -1, sg = 1;
    for (let i = 0; i < 3; i++) { if (Math.abs(d[i]!) < 1e-9) { if (o[i]! < lo[i]! || o[i]! > hi[i]!) return null; continue; } let u = (lo[i]! - o[i]!) / d[i]!, v = (hi[i]! - o[i]!) / d[i]!, w = -1; if (u > v) { [u, v] = [v, u]; w = 1; } if (u > t0) { t0 = u; ax = i; sg = w; } t1 = Math.min(t1, v); if (t0 > t1) return null; }
    if (ax < 0 || t0 >= max) return null; return { d: t0, normal: ax === 1 ? V(0, sg) : ax === 0 ? V(sg * c, 0, -sg * q) : V(sg * q, 0, sg * c) };
  }
  private drum(s: Solid, from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null {
    const ox = from.x - s.x, oz = from.z - s.z, A = dir.x * dir.x + dir.z * dir.z, B = ox * dir.x + oz * dir.z; let best = max, n: THREE.Vector3 | null = null;
    const side = (r: number, inn: boolean) => { if (A < 1e-9) return; const D = B * B - A * (ox * ox + oz * oz - r * r); if (D <= 0) return; for (const t of [(-B - Math.sqrt(D)) / A, (-B + Math.sqrt(D)) / A]) { if (t <= 0 || t >= best) continue; const y = from.y + dir.y * t, x = ox + dir.x * t, z = oz + dir.z * t; if (y < s.b || y > s.t || offArc(s, Math.atan2(z, x))) continue; if (x * dir.x + z * dir.z > 0 !== inn) continue; best = t; n = V(x, 0, z).normalize().multiplyScalar(inn ? -1 : 1); } };
    side(s.r!, false); if (s.ri) side(s.ri, true);
    if (Math.abs(dir.y) > 1e-9) for (const y of [s.b, s.t]) { const t = (y - from.y) / dir.y; if (t > 0 && t < best && (y === s.t ? dir.y < 0 : dir.y > 0) && over(s, from.x + dir.x * t, from.z + dir.z * t)) { best = t; n = V(0, -Math.sign(dir.y)); } }
    return n ? { d: best, normal: n } : null;
  }
}
const NONE: readonly Solid[] = [];

/** Lamps for those who walk about: the few that matter most from where the player stands. */
class Lights extends THREE.Object3D {
  private best: Bulb[] = []; private wait = 0;
  constructor(private world: World, private deck: HallDeck) { super(); }
  pick(dt: number, cam: THREE.Vector3) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.25; const p = this.deck.toLocal(cam, a_), at = this.deck.plan.areaAt(p.x, p.z);
    this.best = this.deck.bulbs.filter((b) => !b.minor).map((b) => ({ b, w: (b.p * (b.area === at ? 1 : 0.3)) / (1 + ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 + (b.z - p.z) ** 2) / 60) })).sort((a, b) => b.w - a.w).slice(0, LAMPS).map((q) => q.b);
  }
  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force); const L: LitUniforms = this.world.self, view = this.world.camera.matrixWorldInverse;
    this.best.forEach((b, i) => { a_.set(b.x, b.y, b.z).applyMatrix4(this.matrixWorld).applyMatrix4(view); L.uLamp.value[i]!.set(a_.x, a_.y, a_.z, 6 + b.k * 3.2); const k = b.p * 1.25 * (this.deck.plan.areas[b.area]?.dim ?? 1); L.uLampC.value[i]!.set(b.c[0] * k, b.c[1] * k, b.c[2] * k); });
    L.uLampN.value = this.best.length;
  }
}

/** Corners of triangles past which a hall is cut up, so that what is behind one is not drawn: a few calls for half of it. */
const MUCH = 270e3;
function* quarters(g: THREE.BufferGeometry): Generator<void, THREE.BufferGeometry[]> {
  const I = g.index!.array, P = g.getAttribute('position').array, N = I.length; g.computeBoundingBox(); const B = g.boundingBox!, w = Math.max(14, (B.max.x - B.min.x) / 4), d = Math.max(14, (B.max.z - B.min.z) / 4), cells = new Map<number, { n: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; idx: Uint32Array }>(), of = new Uint8Array(N / 3); yield;
  for (let i = 0; i < N; i += 3) {
    const a = I[i]! * 3, b = I[i + 1]! * 3, c = I[i + 2]! * 3, k = Math.min(15, Math.floor(((P[a]! + P[b]! + P[c]!) / 3 - B.min.x) / w)) * 16 + Math.min(15, Math.floor(((P[a + 2]! + P[b + 2]! + P[c + 2]!) / 3 - B.min.z) / d)); of[i / 3] = k;
    let q = cells.get(k); if (!q) cells.set(k, (q = { n: 0, x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9, idx: null! })); q.n += 3;
    for (const v of [a, b, c]) { const x = P[v]!, y = P[v + 1]!, z = P[v + 2]!; if (x < q.x0) q.x0 = x; if (x > q.x1) q.x1 = x; if (y < q.y0) q.y0 = y; if (y > q.y1) q.y1 = y; if (z < q.z0) q.z0 = z; if (z > q.z1) q.z1 = z; }
    if (i % 90000 === 0) yield;
  }
  for (const q of cells.values()) { q.idx = new Uint32Array(q.n); q.n = 0; } for (let i = 0; i < N; i += 3) { const q = cells.get(of[i / 3]!)!; q.idx[q.n++] = I[i]!; q.idx[q.n++] = I[i + 1]!; q.idx[q.n++] = I[i + 2]!; } yield;
  return [...cells.values()].map((q) => { const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.getAttribute(k)); o.setIndex(new THREE.BufferAttribute(q.idx, 1)); o.boundingSphere = new THREE.Box3(V(q.x0, q.y0, q.z0), V(q.x1, q.y1, q.z1)).getBoundingSphere(new THREE.Sphere()); return o; });
}

export class HallDeck extends RoomDeck {
  readonly plan = new Plan();
  readonly bulbs: Bulb[] = [];
  /** Everything that stays where it is. Whatever is put in it is lit when the walls are done. */ readonly k = new Kit();
  readonly u: HullUniforms;
  door = { pos: V(0, 0, 10), face: V(0, 0, -1) };
  private stat: THREE.MeshStandardMaterial; private work: Generator<void, void> | null; private bin: { dispose(): void }[] = []; private lights: Lights; private built = false;
  /** Moves with the clock, and is told how long it has been. */ onFrame: ((dt: number, t: number) => void) | null = null;
  /** `make` puts down areas first, then furniture, stopping for breath between rooms. */
  constructor(world: World, o: { id: string; name: string; seed: number }, readonly day: number, make: (d: HallDeck) => Generator<void, void>) {
    super(world, o, 60);
    this.u = hullUniforms(world.tex.detail, livery(null), null); this.u.uRoom!.value.set(4, 1, 6, 0); this.u.uMist!.value.set(0.05, 0.05, 0.06, 0);
    const lit = makeLit(); lit.uSunE.value.setRGB(0, 0, 0); lit.uSkyAmb.value.setRGB(0, 0, 0); lit.uStarAmb.value.setRGB(0.02, 0.02, 0.022); this.stat = this.own(hullMaterial(lit, this.u, 'rooms'));
    this.glow.setRGB(0.3, 0.29, 0.28);
    this.lights = new Lights(world, this); this.group.add(this.lights);
    this.work = this.build(make); this.work.next(); // as far as the first breath: there has to be a floor to come in on
  }
  own<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  get ready() { return this.built; }
  area(q: Area): number { this.plan.areas.push(q); return this.plan.areas.length - 1; }
  solid(s: Solid) { return this.plan.solid(s); }
  /** A lamp: what can be seen of it is up to whoever hangs it. */
  bulb(x: number, y: number, z: number, c: Rgb, p: number, k = 4, minor = false) { this.bulbs.push({ x, y, z, c, p, k, area: Math.max(0, this.plan.areaAt(x, z, y - 0.6)), minor }); }
  /** Something that moves, or comes and goes: lit by the lamps as people are. */
  part(k: Kit, x = 0, y = 0, z = 0, a = 0): THREE.Mesh { const m = new THREE.Mesh(this.own(k.build()), thingMat(this.world, this.world.self).mat); m.position.set(x, y, z); m.rotation.y = a; this.group.add(m); return m; }
  floor(x: number, y: number, z: number) { return this.plan.floor(x, y, z); }
  ceiling(x: number, y: number, z: number) { return this.plan.ceiling(x, y, z); }
  collide(p: THREE.Vector3, r: number) { this.plan.collide(p, r); }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number) { return this.plan.ray(from, dir, max); }

  // ---- Building

  private *build(make: (d: HallDeck) => Generator<void, void>): Generator<void, void> {
    yield* make(this);
    for (let i = 0; i < this.plan.areas.length; i++) { shell(this.k, this.plan, i); yield; }
    const k = this.k, n = k.nv; for (let i = 0; i < n; i += 1500) { k.bake((x, y, z, nx, ny, nz, o) => this.light(x, y, z, nx, ny, nz, o), i, Math.min(n, i + 1500)); yield; }
    const g = this.own(k.build()); yield; for (const q of g.index!.count > MUCH ? yield* quarters(g) : [g]) { const m = new THREE.Mesh(q === g ? g : this.own(q), this.stat); m.frustumCulled = q !== g; this.group.add(m); } yield;
    k.pos = new Float32Array(0); k.idx = new Uint32Array(0); k.nor = new Int8Array(0); k.uv = new Float32Array(0); k.col = new Uint8Array(0); k.lit = new Uint8Array(0);
  }
  private light(x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Rgb) {
    let r = 0, g = 0, b = 0, in0 = 0, ar = 0, ag = 0, ab = 0, an = 0; const A = this.plan.areas;
    for (let i = 0; i < A.length; i++) if (within(A[i]!, x, z, 0.4) && y < roofAt(A[i]!, x, z) + 0.5) { in0 |= 1 << i; const q = A[i]!.amb ?? AMB, m = A[i]!.dim ?? 1; ar += q[0] * m; ag += q[1] * m; ab += q[2] * m; an++; }
    if (an) { const h = (0.8 + 0.2 * ny + (ny < -0.5 ? 0.12 : 0)) / an; r = ar * h; g = ag * h; b = ab * h; } else { r = AMB[0] * 0.6; g = AMB[1] * 0.6; b = AMB[2] * 0.6; }
    for (const l of this.bulbs) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, kk = l.k * l.k; if (d2 > kk * 64) continue;
      const d = Math.sqrt(d2) + 1e-4, c = (nx * dx + ny * dy + nz * dz) / d, w = c > 0 ? 0.16 + 0.84 * c : 0.16 * (1 + c); let e = (l.p * w * (A[l.area]?.dim ?? 1)) / (1 + d2 / kk); if (!((in0 >> l.area) & 1)) e *= 0.14;
      r += l.c[0] * e; g += l.c[1] * e; b += l.c[2] * e;
    }
    // Furniture darkens the floor it stands on.
    if (ny > 0.9) { let k = 1; for (const s of this.plan.near(x, z)) { if (s.b > y + 0.25 || s.t < y + 0.35 || s.thin) continue; if (over(s, x, z, -0.02)) k = Math.min(k, 0.3); else if (over(s, x, z, 0.55)) k = Math.min(k, 0.72); } r *= k; g *= k; b *= k; }
    out[0] = r; out[1] = g; out[2] = b;
  }
  override update(dt: number, time: number, cam: THREE.Vector3) {
    if (this.work) { const t = performance.now(); let done = false; do done = !!this.work.next().done; while (!done && performance.now() - t < 11); spent(performance.now() - t); if (done) { this.work = null; this.built = true; } }
    super.update(dt, time, cam); if (!this.built) return;
    this.u.uTime!.value = time % 3600; this.lights.pick(dt, cam); this.onFrame?.(dt, time);
  }
  override dispose() { this.work = null; this.world.self.uLampN.value = 0; for (const b of this.bin) b.dispose(); this.bin.length = 0; super.dispose(); }
}
const AMB: Rgb = [0.35, 0.34, 0.33];

// ---------------------------------------------------------------- walls, floors, roofs

/** One edge of an area, walked with the inside on the left. */
interface Edge { len: number; at(t: number): [number, number]; n(t: number): [number, number]; step: number }
const edges = (q: Area): Edge[] => {
  if (q.r) { const r = q.r; return [{ len: TAU * r, step: Math.min(1.4, (TAU * r) / 28), at: (t) => [q.x + Math.cos(t / r) * r, q.z + Math.sin(t / r) * r], n: (t) => [-Math.cos(t / r), -Math.sin(t / r)] }]; }
  const c: [number, number][] = [[q.x + q.hx, q.z - q.hz], [q.x + q.hx, q.z + q.hz], [q.x - q.hx, q.z + q.hz], [q.x - q.hx, q.z - q.hz]];
  return c.map((a, i) => { const b = c[(i + 1) % 4]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len; return { len, step: 1.3, at: (t) => [a[0] + ux * t, a[1] + uz * t], n: () => [-uz, ux] }; });
};
/** Everything of area `i` that is not another's: walls with ways through them, floor and roof. */
export function shell(k: Kit, plan: Plan, i: number) {
  const q = plan.areas[i]!, C = q.coat, y0 = q.y ?? 0, holes = plan.areas.filter((_, j) => j !== i);
  /** How far up the way through is here, and from where. */
  const gap = (x: number, z: number): Area | null => { let g: Area | null = null; for (const o of holes) if (within(o, x, z, -0.02) && (!g || roofAt(o, x, z) > roofAt(g, x, z))) g = o; return g; };
  if (!q.bare?.wall) for (const e of edges(q)) {
    const cut = [0], N = Math.ceil(e.len / 0.2); let was = gap(...e.at(1e-3));
    for (let j = 1; j <= N; j++) { const t = Math.min(e.len - 1e-3, (j / N) * e.len), g = gap(...e.at(t)); if (g !== was) { let lo = ((j - 1) / N) * e.len, hi = t; for (let m = 0; m < 14; m++) { const c = (lo + hi) / 2; if (gap(...e.at(c)) === was) lo = c; else hi = c; } cut.push((lo + hi) / 2); was = g; } }
    cut.push(e.len);
    for (let j = 0; j < cut.length - 1; j++) {
      const s0 = cut[j]!, s1 = cut[j + 1]!; if (s1 - s0 < 1e-3) continue; const o = gap(...e.at((s0 + s1) / 2)), n = Math.max(1, Math.round((s1 - s0) / e.step));
      const strip = (lo: (x: number, z: number) => number, hi: (x: number, z: number) => number, rows: number) => {
        const at = k.nv; let up = 0;
        for (let a = 0; a <= n; a++) { const t = s0 + ((s1 - s0) * a) / n, [x, z] = e.at(t), [nx, nz] = e.n(t), b = lo(x, z), h = hi(x, z); up = Math.max(up, h - b); for (let r = 0; r <= rows; r++) { const y = b + ((h - b) * r) / rows; k.vert(x, y, z, nx, 0, nz, t, y); } }
        if (up < 0.02) return; for (let a = 0; a < n; a++) for (let r = 0; r < rows; r++) { const p = at + a * (rows + 1) + r; k.face(p, p + rows + 2, p + 1); k.face(p, p + rows + 1, p + rows + 2); }
      };
      const top = (x: number, z: number) => roofAt(q, x, z), rows = Math.max(1, Math.ceil((q.h + (q.rise ?? 0) * 0.6) / 1.5));
      if (o) { if ((o.y ?? 0) > y0) { k.mat(C.dado ?? C.wall, C.dk ?? K.wall); strip(() => y0, () => o.y ?? 0, 1); } k.mat(C.wall, C.wk ?? K.wall); strip((x, z) => Math.min(top(x, z), roofAt(o, x, z)), top, Math.max(1, rows - 2)); continue; }
      const dh = C.dado ? C.dh ?? 1.1 : 0; if (dh) { k.mat(C.dado!, C.dk ?? K.wall); strip(() => y0, () => y0 + dh, 1); if (C.trim) { k.mat(C.trim, K.metal); strip(() => y0 + dh, () => y0 + dh + 0.09, 1); } }
      k.mat(C.wall, C.wk ?? K.wall); strip(() => y0 + dh + (dh && C.trim ? 0.09 : 0), top, rows);
    }
  }
  // A way through has floor and roof only between the rooms.
  let x0 = q.x - q.hx, x1 = q.x + q.hx, z0 = q.z - q.hz, z1 = q.z + q.hz;
  if (q.link) {
    const X = q.along === 'x', free = (t: number) => !holes.some((o) => !o.link && (X ? within(o, t, q.z) : within(o, q.x, t))), lo = X ? x0 : z0, hi = X ? x1 : z1, m = 400; let a = NaN, b = NaN;
    for (let j = 0; j <= m; j++) { const t = lo + ((hi - lo) * j) / m; if (free(t)) { if (Number.isNaN(a)) a = t; b = t; } } if (Number.isNaN(a)) return; a -= 0.1; b += 0.1; if (X) { x0 = Math.max(x0, a); x1 = Math.min(x1, b); } else { z0 = Math.max(z0, a); z1 = Math.min(z1, b); }
  }
  const fy = y0 + (q.link ? 0.008 : 0), w = x1 - x0, l = z1 - z0;
  if (!q.bare?.floor) { k.mat(C.floor, C.fk ?? K.tile); if (q.r) { const n = Math.ceil(q.r / 0.9); k.at(q.x, fy, q.z, () => k.lathe(Array.from({ length: n + 1 }, (_, j) => [q.r! * (1 - j / n), 0]), 40)); } else k.sheet([x0, fy, z1], [w, 0, 0], [0, 0, -l], 0.8); }
  if (q.bare?.roof) return; k.mat(C.roof, C.rk ?? K.wall); const top = y0 + q.h, rise = q.rise ?? 0;
  if (q.r) { const n = rise ? 12 : Math.ceil(q.r / 1.4); k.at(q.x, top, q.z, () => k.lathe(Array.from({ length: n + 1 }, (_, j) => { const u = (j / n) * (Math.PI / 2); return (rise ? [q.r! * Math.sin(u), rise * Math.cos(u)] : [(q.r! * j) / n, 0]) as [number, number]; }).concat([[q.r! * 1.012, -0.3]]), 40)); return; }
  if (!rise || !q.roof || q.roof === 'flat') { k.sheet([x0, top, z0], [w, 0, 0], [0, 0, l], 1.5); return; }
  const X = q.along === 'x', n = q.roof === 'gable' ? 8 : 16, half = X ? q.hz : q.hx, run = X ? w : l, m = Math.max(1, Math.round(run / 1.5)), at = k.nv;
  for (let a = 0; a <= m; a++) for (let j = 0; j <= n; j++) { const f = (j / n) * 2 - 1, u = q.roof === 'gable' ? f : -Math.cos((j / n) * Math.PI), y = top + rise * (q.roof === 'gable' ? 1 - Math.abs(u) : Math.sqrt(Math.max(0, 1 - u * u))), s = (run * a) / m, nu = q.roof === 'gable' ? -Math.sign(u || 1) * rise : -u / half, ny = q.roof === 'gable' ? -half : -Math.sqrt(Math.max(0, 1 - u * u)) / rise; if (X) k.vert(x0 + s, y, q.z + u * half, 0, ny, nu, s, u * half); else k.vert(q.x + u * half, y, z0 + s, nu, ny, 0, u * half, s); }
  for (let a = 0; a < m; a++) for (let j = 0; j < n; j++) { const p = at + a * (n + 1) + j; if (X) { k.face(p, p + n + 1, p + n + 2); k.face(p, p + n + 2, p + 1); } else { k.face(p, p + 1, p + n + 2); k.face(p, p + n + 2, p + n + 1); } }
}
export const daylight = (up: number) => saturate(smoothstep(-0.12, 0.25, up));
