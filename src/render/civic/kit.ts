import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { PURPOSES } from '../../universe/character';
import type { HullStyle } from '../../universe/civ';
import type { CityLook } from '../../universe/citylook';
import { Skin, type Block, type SkinId } from '../../universe/cityvol';
import type { Scheme } from '../../universe/zoning';
import type { City } from '../city';
import { PrismBag, cityMaterial, freeTile } from '../citykit';
import type { PlanetBody } from '../planet';
import { Mat, Soup, streetMaterial } from '../streetkit';
import type { MatId } from '../streetkit';
import { NOISE_GLSL } from '../shaders/common';

/**
 * For the parts of public buildings that an upright prism cannot say, or that move: vaults, domes, cranes, hulls, telescopes.
 * Everything is given in block metres (x and z along the streets from the middle of the block, y up from its ground), in frames that
 * may be moved and turned afterwards like any Object3D.
 */
export type P3 = readonly [number, number, number];
const X: P3 = [1, 0, 0], Z: P3 = [0, 0, 1];
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Colours a style builds its best things of: wall, its shaded second, metalwork, dark metal, roof, glass, paint for machines. */
export interface Palette { wall: Rgb; trim: Rgb; metal: Rgb; dark: Rgb; roof: Rgb; roof2: Rgb; glass: Rgb; paint: Rgb; paint2: Rgb; glow: Rgb; /** Skins for prisms: wall, second wall, shine. */ skins: readonly [SkinId, SkinId, SkinId] }
const PAL: Record<HullStyle, Palette> = {
  brass: { wall: [0.62, 0.52, 0.38], trim: [0.74, 0.66, 0.52], metal: [0.5, 0.3, 0.1], dark: [0.07, 0.055, 0.04], roof: [0.1, 0.27, 0.22], roof2: [0.16, 0.34, 0.27], glass: [0.75, 0.68, 0.45], paint: [0.42, 0.09, 0.045], paint2: [0.6, 0.42, 0.12], glow: [1, 0.66, 0.32], skins: [Skin.Punched, Skin.Brick, Skin.Metal] },
  clean: { wall: [0.72, 0.74, 0.74], trim: [0.86, 0.86, 0.84], metal: [0.5, 0.53, 0.56], dark: [0.06, 0.07, 0.08], roof: [0.62, 0.65, 0.67], roof2: [0.7, 0.72, 0.73], glass: [0.55, 0.74, 0.82], paint: [0.75, 0.62, 0.05], paint2: [0.8, 0.8, 0.78], glow: [0.85, 0.94, 1], skins: [Skin.Curtain, Skin.Ribbon, Skin.Solid] },
  patched: { wall: [0.34, 0.27, 0.21], trim: [0.42, 0.36, 0.28], metal: [0.3, 0.19, 0.12], dark: [0.05, 0.042, 0.036], roof: [0.3, 0.13, 0.06], roof2: [0.2, 0.22, 0.2], glass: [0.8, 0.62, 0.35], paint: [0.55, 0.2, 0.03], paint2: [0.12, 0.27, 0.3], glow: [1, 0.6, 0.25], skins: [Skin.Industrial, Skin.Brick, Skin.Metal] },
  crystal: { wall: [0.34, 0.32, 0.48], trim: [0.52, 0.5, 0.68], metal: [0.26, 0.24, 0.38], dark: [0.045, 0.04, 0.075], roof: [0.2, 0.2, 0.42], roof2: [0.28, 0.24, 0.5], glass: [0.55, 0.5, 0.95], paint: [0.16, 0.38, 0.5], paint2: [0.5, 0.28, 0.6], glow: [0.62, 0.7, 1], skins: [Skin.Crystal, Skin.Curtain, Skin.Crystal] },
  organic: { wall: [0.6, 0.52, 0.38], trim: [0.7, 0.64, 0.5], metal: [0.32, 0.3, 0.17], dark: [0.075, 0.055, 0.035], roof: [0.09, 0.15, 0.05], roof2: [0.13, 0.19, 0.06], glass: [0.65, 0.78, 0.5], paint: [0.2, 0.32, 0.12], paint2: [0.62, 0.38, 0.14], glow: [1, 0.85, 0.5], skins: [Skin.Terrace, Skin.Punched, Skin.Wood] },
};
export const palette = (style: HullStyle) => PAL[style];

/** What one town's public buildings are drawn with. Shared by all of them, and let go with the last. */
export class Yard {
  readonly street: THREE.MeshStandardMaterial;
  readonly prism: { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial };
  readonly clock = { value: 0 };
  constructor(readonly city: City, readonly body: PlanetBody, readonly reach: number) {
    this.street = streetMaterial(body.lit, city.kit, city.signs.tex, reach * 0.86, reach);
    this.prism = cityMaterial(body.lit, city.kit, reach * 0.86, reach, false);
  }
  dispose() { this.street.dispose(); this.prism.mat.dispose(); this.prism.depth.dispose(); }
}

/** One great or lesser building, as whoever draws its moving parts is told of it. */
export class Stand {
  /** Block axes: x and z along the streets, y up. Whatever is put in here is in block metres. */
  readonly root = new THREE.Group();
  readonly pal: Palette;
  readonly look: CityLook;
  readonly style: HullStyle;
  readonly inv = new THREE.Matrix4();
  private trash: (() => void)[] = [];
  constructor(readonly yard: Yard, readonly o: Block, readonly s: Scheme, readonly part: 'great' | 'lesser') {
    const L = yard.city.layout, B = new THREE.Matrix4(), v = (a: ArrayLike<number>) => new THREE.Vector3(a[0], a[1], a[2]);
    this.look = L.look(o); this.style = L.style; this.pal = PAL[L.style];
    B.makeBasis(v(o.eu), v(o.dir), v(o.ev)); this.inv.copy(B).invert();
    this.root.matrix.copy(B).setPosition(v(o.dir).multiplyScalar(L.R + o.ground));
    this.root.matrixAutoUpdate = false;
    this.root.name = PURPOSES[s.purpose][part];
  }
  rng(salt: number) { return new Rng(hash32(this.o.key, salt, 0xc171)); }
  /** Height of the bare ground at a spot, over the middle of the block. */
  ground(x: number, z: number) { const p: [number, number, number] = [0, 0, 0]; this.yard.city.layout.at(this.o, x, z, p); return this.yard.body.heightAt(new THREE.Vector3(...p)) - this.o.ground; }
  /** A new frame in another, or in the block's own. */
  frame(x = 0, y = 0, z = 0, into: THREE.Object3D = this.root) { const g = new THREE.Group(); g.position.set(x, y, z); into.add(g); return g; }
  piece(into: THREE.Object3D = this.root, radius = 110) { return new Piece(this, into, radius); }
  keep(...f: (() => void)[]) { this.trash.push(...f); }
  /** Something with a material of its own, in block axes. */
  add<T extends THREE.Mesh>(m: T, into: THREE.Object3D = this.root): T { into.add(m); this.trash.push(() => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); return m; }
  dispose() { this.root.removeFromParent(); this.trash.forEach((f) => f()); this.trash = []; }
}

/** Collects shapes for one frame and becomes one or two meshes in it. */
export class Piece {
  readonly g = new Soup();
  private bag = new PrismBag(true);
  constructor(readonly s: Stand, private into: THREE.Object3D, private radius: number) { this.g.block(0, 0, 0, s.o.eu, s.o.ev, s.o.dir); }
  use(m: MatId, c: Rgb, ink: Rgb = c, k = 1) { this.g.use(m, c, ink, k); return this; }
  /** Puts what has been collected into the frame. */
  done() {
    const g = this.g.build(this.radius), trash: THREE.BufferGeometry[] = [], M = this.s.yard;
    if (g) { this.s.keep(() => g.dispose()); this.lay(new THREE.Mesh(g, M.street)); }
    if (this.bag.size) { for (const m of this.bag.meshes(M.prism, this.radius, trash).plain) this.lay(m); this.s.keep(() => trash.forEach(freeTile)); }
  }
  private lay(m: THREE.Mesh) { m.matrixAutoUpdate = false; m.matrix.copy(this.s.inv); m.receiveShadow = true; this.into.add(m); }

  // ---- Prisms, faced as the town's buildings are. `up` need not be up: a, b are the directions of its sides, and it stands along b x a.
  prism(x: number, y: number, z: number, hx: number, hz: number, h: number, n: number, taper: number, skin: SkinId, c: Rgb, a: P3 = X, b: P3 = Z, w = 0, seed = 7) {
    const { eu, ev, dir } = this.s.o, t = (v: P3): P3 => [0, 1, 2].map((k) => eu[k]! * v[0] + dir[k]! * v[1] + ev[k]! * v[2]) as unknown as P3, p = t([x, y, z]);
    this.bag.add(p[0], p[1], p[2], t(a), hx, t(b), hz, 0, h, n, taper, skin, hash32(this.s.o.key, seed), c[0], c[1], c[2], w);
  }

  // ---- Boxes, beams and lattices
  /** A box by its middle and half sizes, turned by `a` about the upright. */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, a = 0) {
    const c = Math.cos(a), s = Math.sin(a), p = (i: number, j: number, k: number): [number, number, number] => [x + i * hx * c - k * hz * s, y + j * hy, z + i * hx * s + k * hz * c];
    this.face(p(-1, 1, 1), p(1, 1, 1), p(1, -1, 1), p(-1, -1, 1)); this.face(p(1, 1, -1), p(-1, 1, -1), p(-1, -1, -1), p(1, -1, -1));
    this.face(p(1, 1, 1), p(1, 1, -1), p(1, -1, -1), p(1, -1, 1)); this.face(p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1), p(-1, -1, -1));
    this.face(p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)); this.face(p(-1, -1, 1), p(1, -1, 1), p(1, -1, -1), p(-1, -1, -1));
  }
  /** Four corners, with metres that start over every so often so that they never run out. */
  face(a: P3, b: P3, c: P3, d: P3, u = 0, v = 0) { this.g.quad(...a, ...b, ...c, ...d, u, v); }
  /** A squared beam from one place to another, w wide and h deep. */
  beam(a: P3, b: P3, w: number, h = w) {
    const D = norm(sub(b, a)), up: P3 = Math.abs(D[1]) > 0.95 ? X : [0, 1, 0], S = norm(cross(D, up)), U = cross(S, D), at = (p: P3, i: number, j: number): P3 => [p[0] + S[0] * i * w + U[0] * j * h, p[1] + S[1] * i * w + U[1] * j * h, p[2] + S[2] * i * w + U[2] * j * h];
    for (const [i, j, k, l] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const) this.face(at(a, i / 2, j / 2), at(b, i / 2, j / 2), at(b, k / 2, l / 2), at(a, k / 2, l / 2));
    for (const e of [a, b]) this.face(at(e, -0.5, 0.5), at(e, 0.5, 0.5), at(e, 0.5, -0.5), at(e, -0.5, -0.5));
  }
  /** Four chords and the zigzag between them. */
  truss(a: P3, b: P3, w: number, h = w, r = 0.14, bay = w * 1.3) {
    const D = norm(sub(b, a)), up: P3 = Math.abs(D[1]) > 0.95 ? X : [0, 1, 0], S = norm(cross(D, up)), U = cross(S, D), l = len(sub(b, a)), n = Math.max(2, Math.round(l / bay)), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    const at = (t: number, k: number): P3 => { const [i, j] = C[k & 3]!; return [0, 1, 2].map((q) => a[q]! + D[q]! * l * t + S[q]! * i * w * 0.5 + U[q]! * j * h * 0.5) as unknown as P3; };
    for (let k = 0; k < 4; k++) this.g.rod(...at(0, k), ...at(1, k), r, r, 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) this.g.rod(...at(i / n, k + (i & 1)), ...at((i + 1) / n, k + 1 - (i & 1)), r * 0.55, r * 0.55, 3);
  }
  rod(a: P3, b: P3, r: number, n = 6, r1 = r) { this.g.rod(...a, ...b, r, r1, n); }
  /** A rope, with its sag. */
  rope(a: P3, b: P3, drop: number, r = 0.05) { this.g.sag(...a, ...b, drop, Math.max(r, 0.021)); }

  // ---- Things turned and bent
  /** Turned on a lathe about an upright: pairs of radius and height. Metres run round and up, so plates and tiles come out true. `skip` leaves pieces out. */
  lathe(x: number, y: number, z: number, p: readonly (readonly [number, number])[], n = 32, from = 0, to = 6.28319, skip?: (a: number, j: number) => boolean) {
    const r0 = Math.max(...p.map((q) => q[0])), arc = (to - from) / n;
    let v = 0;
    for (let j = 0; j + 1 < p.length; j++) {
      const [ra, ya] = p[j]!, [rb, yb] = p[j + 1]!, l = Math.hypot(rb - ra, yb - ya), q0 = p[Math.max(0, j - 1)]!, q3 = p[Math.min(p.length - 1, j + 2)]!, sharp = (i: number) => { const a = p[i - 1], b = p[i], c = p[i + 1]; if (!a || !c || !b) return true; const d = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(c[1] - b[1], c[0] - b[0]); return Math.cos(d) < 0.8; };
      const na = sharp(j) ? [yb - ya, ra - rb] : [yb - q0[1], q0[0] - rb], nb = sharp(j + 1) ? [yb - ya, ra - rb] : [q3[1] - ya, ra - q3[0]];
      for (let i = 0; i < n; i++) {
        const a = from + i * arc, b = a + arc;
        if (skip?.((a + b) / 2, j)) continue;
        const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), u0 = ((i * arc * r0) % 32) / 64, u1 = u0 + (arc * r0) / 64, v0 = (v % 32) / 64, v1 = v0 + l / 64, g = this.g;
        const k = [g.v(x + ca * ra, y + ya, z + sa * ra, ca * na[0]!, na[1]!, sa * na[0]!, u0, v0), g.v(x + cb * ra, y + ya, z + sb * ra, cb * na[0]!, na[1]!, sb * na[0]!, u1, v0), g.v(x + cb * rb, y + yb, z + sb * rb, cb * nb[0]!, nb[1]!, sb * nb[0]!, u1, v1), g.v(x + ca * rb, y + yb, z + sa * rb, ca * nb[0]!, nb[1]!, sa * nb[0]!, u0, v1)] as const;
        g.tri(k[0], k[1], k[2]); g.tri(k[0], k[2], k[3]);
      }
      v += l;
    }
  }
  /** Half a ball, or as much of one as `top` (radians from the rim) says, squashed by `k`. */
  dome(x: number, y: number, z: number, r: number, k = 1, n = 36, m = 9, top = 1.5708, skip?: (a: number, j: number) => boolean) {
    this.lathe(x, y, z, Array.from({ length: m + 1 }, (_, i) => { const t = (i / m) * top; return [Math.max(0.01, r * Math.cos(t)), r * k * Math.sin(t)] as const; }), n, 0, 6.28319, skip);
  }
  ring(x: number, y: number, z: number, r: number, w: number, n = 32) { this.lathe(x, y, z, [[r - w, 0], [r - w, w], [r + w, w], [r + w, -w], [r - w, -w], [r - w, 0]], n); }
  /** A line of (across, up) points carried along x or z from one end to the other: vaults, troughs, eaves. Both ends open. */
  along(p: readonly (readonly [number, number])[], from: number, to: number, at: number, turned = false, y = 0) {
    const g = this.g, n = Math.max(1, Math.ceil(Math.abs(to - from) / 24)), P = (s: number, q: readonly [number, number]): P3 => (turned ? [at + q[0], y + q[1], s] : [s, y + q[1], at + q[0]]);
    const no = p.map((_, i) => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!; return [-(b[1] - a[1]), b[0] - a[0]] as const; });
    let v = 0;
    for (let j = 0; j + 1 < p.length; j++) {
      const l = Math.hypot(p[j + 1]![0] - p[j]![0], p[j + 1]![1] - p[j]![1]), v0 = (v % 24) / 64, v1 = v0 + l / 64;
      for (let i = 0; i < n; i++) {
        const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n, u1 = Math.abs(b - a) / 64, N = (k: number): P3 => { const q = no[k]!; return turned ? [q[0], q[1], 0] : [0, q[1], q[0]]; };
        const k = [g.v(...P(a, p[j]!), ...N(j), 0, v0), g.v(...P(b, p[j]!), ...N(j), u1, v0), g.v(...P(b, p[j + 1]!), ...N(j + 1), u1, v1), g.v(...P(a, p[j + 1]!), ...N(j + 1), 0, v1)] as const;
        g.tri(k[0], k[1], k[2]); g.tri(k[0], k[2], k[3]);
      }
      v += l;
    }
  }
  /** A flat shape by its outline, upright across x (or across z when turned), filled from its first point: gables, pediments, the ends of vaults. */
  gable(p: readonly (readonly [number, number])[], at: number, mid: number, turned = false, y = 0, out = 1) {
    const g = this.g, P = (q: readonly [number, number]): P3 => (turned ? [mid + q[0], y + q[1], at] : [at, y + q[1], mid + q[0]]), n: P3 = turned ? [0, 0, out] : [out, 0, 0], k = p.map((q) => g.v(...P(q), ...n, (q[0] + 32) / 64, (32 - q[1]) / 64));
    for (let i = 1; i + 1 < k.length; i++) g.tri(k[0]!, k[i]!, k[i + 1]!);
  }
  /**
   * A skin over ribs: each has a place along x, and a half width, half height and middle height of its own. `sq` squares the section off.
   * `skip` leaves plates out, by rib and by eighth of a turn or whatever `n` makes it.
   */
  loft(ribs: readonly { x: number; w: number; h: number; y: number; sq?: number }[], n = 24, skip?: (i: number, a: number) => boolean) {
    const g = this.g, P = (r: (typeof ribs)[number], a: number): P3 => { const c = Math.cos(a), s = Math.sin(a), e = 2 / (r.sq ?? 2); return [r.x, r.y + Math.sign(s) * Math.abs(s) ** e * r.h, Math.sign(c) * Math.abs(c) ** e * r.w]; };
    let u = 0;
    for (let i = 0; i + 1 < ribs.length; i++) {
      const A = ribs[i]!, B = ribs[i + 1]!, l = Math.abs(B.x - A.x), R = Math.max(A.w, A.h, 1);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * 6.28319, b = ((j + 1) / n) * 6.28319;
        if (skip?.(i, (a + b) / 2)) continue;
        const p = [P(A, a), P(B, a), P(B, b), P(A, b)] as const, N = (r: typeof A, q: P3): P3 => [(A.w - B.w) / Math.max(l, 0.1), (q[1] - r.y) / r.h ** 1.5 * R ** 0.5, q[2] / r.w ** 1.5 * R ** 0.5], u0 = (u % 32) / 64, v0 = ((a * R) % 32) / 64, dv = ((b - a) * R) / 64;
        const k = [g.v(...p[0], ...N(A, p[0]), u0, v0), g.v(...p[1], ...N(B, p[1]), u0 + l / 64, v0), g.v(...p[2], ...N(B, p[2]), u0 + l / 64, v0 + dv), g.v(...p[3], ...N(A, p[3]), u0, v0 + dv)] as const;
        g.tri(k[0], k[1], k[2]); g.tri(k[0], k[2], k[3]);
      }
      u += l;
    }
  }
  /** Words over a door: from the town's sheet of signs. */
  emblem(x: number, y: number, z: number, r: number, c: Rgb, ink: Rgb, turn = 0) { this.g.use(Mat.Painted, c, ink, 1); this.g.sign(x, y, z, r, r, this.s.yard.city.signs.emblem, turn); }
  /** One freight container by its middle at the foot: 6 x 2.6 x 2.4 m or longer, ribbed doors and all. */
  container(x: number, y: number, z: number, long: number, a: number, c: Rgb, near = true) {
    this.use(Mat.Plate, c, dim(c, 0.72), 1.3); this.box(x, y + 1.3, z, long, 1.28, 1.2, a);
    if (!near) return;
    const s = Math.sin(a), k = Math.cos(a), at = (lx: number, lz: number): [number, number] => [x + lx * k - lz * s, z + lx * s + lz * k];
    this.use(Mat.Metal, dim(c, 0.55)); for (const i of [-1, 1]) for (const j of [-1, 1]) { const [px, pz] = at(i * (long - 0.06), j * 1.17); this.g.rod(px, y, pz, px, y + 2.6, pz, 0.12, 0.12, 4); }
  }
}
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: P3) => Math.hypot(...a), cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: P3): P3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Points of an arch from one foot to the other: `peak` 0 is round, more is pointed. */
export function arch(half: number, rise: number, n = 12, peak = 0): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI, c = -Math.cos(t), s = Math.sin(t); return [c * half, rise * (s * (1 - peak) + peak * (1 - Math.abs(c) ** 1.6))] as [number, number]; });
}

// ---------------------------------------------------------------------------------------------
// Fire and what comes off it.

export interface Fume {
  n: number; /** Where each starts: a point and how far about it, metres. */ from: P3; spread: P3; /** Metres a second, and how much that varies. */ v: P3; vary: P3;
  /** Pull, metres a second a second downward; less than nothing for what rises. */ fall: number; /** Seconds each lasts. */ life: number;
  /** Metres across, at the start and the end. */ size: readonly [number, number]; from0: Rgb; to: Rgb; /** Light, or stuff that light falls on. */ glow: boolean;
  /** 0 to 1. */ alpha?: number; /** Share of each `beat` seconds it is on for, or always. */ beat?: number; duty?: number; phase?: number; /** Drawn out along its way, for sparks. */ streak?: number;
}
const FUME_V = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed; uniform float uClock, uLife, uFall, uBeat, uDuty, uPhase, uStreak, uOn; uniform vec3 uFrom, uSpread, uV, uVary; uniform vec2 uSize;
varying vec2 vQ; varying float vT, vS;
void main() {
  float c = uClock / uLife + aSeed.x, t = fract(c), n = floor(c), born = (n - aSeed.x) * uLife; vec3 h = fract(sin(vec3(n * 7.1 + aSeed.y * 91.0, n * 3.7 + aSeed.z * 57.0, n * 5.3 + aSeed.w * 73.0)) * 43758.5) * 2.0 - 1.0;
  float on = uOn * (uBeat > 0.0 ? step(fract((born + uPhase) / uBeat), uDuty) : 1.0), s = t * uLife;
  vec3 v = uV + uVary * h, p = uFrom + uSpread * h.zxy + v * s - vec3(0.0, uFall * s * s * 0.5, 0.0);
  vec4 q = modelViewMatrix * vec4(p, 1.0); float w = mix(uSize.x, uSize.y, t) * 0.5 * on * (0.7 + 0.6 * aSeed.w); vQ = position.xy; vT = t; vS = aSeed.y;
  if (uStreak > 0.0) { vec3 d = mat3(modelViewMatrix) * (v - vec3(0.0, uFall * s, 0.0)); vec2 e = d.xy; float l = max(length(e), 1e-3); e /= l; w = max(w, 0.0011 * -q.z * on); q.xy += e * position.y * (w + l * uStreak * 0.5 * on) + vec2(-e.y, e.x) * position.x * w; }
  else { float a = aSeed.z * 6.28 + t * (aSeed.y - 0.5) * 1.5; q.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * w; }
  gl_Position = projectionMatrix * q;
  #include <logdepthbuf_vertex>
}`;
const FUME_F = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uA, uB, uDay; uniform float uAlpha, uGlow, uGain; varying vec2 vQ; varying float vT, vS;
${NOISE_GLSL}
void main() {
  #include <logdepthbuf_fragment>
  float r = dot(vQ, vQ), f = max(0.0, 1.0 - r); if (f <= 0.0) discard; vec3 c = mix(uA, uB, vT);
  if (uGlow > 0.5) { gl_FragColor = vec4(c * uGain * f * f * (1.0 - vT * vT), 0.0); return; }
float n = vnoise(vec3(vQ * 1.9, vS * 40.0 + vT * 2.0)) * 0.6 + vnoise(vec3(vQ * 4.6, vS * 17.0 + vT * 3.0)) * 0.4;
  float a = uAlpha * smoothstep(0.22 + 0.3 * vT, 0.85, n * f * 1.7) * smoothstep(0.0, 0.1, vT) * (1.0 - vT * vT); gl_FragColor = vec4(c * uDay * (0.75 + 0.35 * vQ.y) * a, a);
}`;
const QUAD = new THREE.PlaneGeometry(2, 2);
/** A steady stream of sparks, smoke, steam or drops: all of it in the shader, on the town's clock. */
export function fume(s: Stand, f: Fume, into: THREE.Object3D = s.root): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.InstancedBufferGeometry(), r = s.rng(hash32(f.n, Math.round(f.from[0] * 10), Math.round(f.from[1] * 10), Math.round(f.from[2] * 10))), a = new Float32Array(f.n * 4), v = (p: readonly number[]) => ({ value: new THREE.Vector3(p[0], p[1], p[2]) });
  for (let i = 0; i < a.length; i++) a[i] = i % 4 ? r.next() : (i / 4 + r.next() * 0.6) / f.n;
  g.index = QUAD.index!.clone(); g.setAttribute('position', QUAD.getAttribute('position').clone()); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = f.n;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: FUME_V, fragmentShader: FUME_F, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uClock: s.yard.clock, uDay: DAY, uGain: GAIN, uOn: { value: 1 }, uLife: { value: f.life }, uFall: { value: f.fall }, uBeat: { value: f.beat ?? 0 }, uDuty: { value: f.duty ?? 1 }, uPhase: { value: f.phase ?? 0 }, uStreak: { value: f.streak ?? 0 }, uFrom: v(f.from), uSpread: v(f.spread), uV: v(f.v), uVary: v(f.vary), uSize: { value: new THREE.Vector2(...f.size) }, uA: v(f.from0), uB: v(f.to), uAlpha: { value: f.alpha ?? 0.5 }, uGlow: { value: f.glow ? 1 : 0 } },
  });
  const mesh = s.add(new THREE.Mesh(g, m), into); mesh.frustumCulled = false; mesh.renderOrder = f.glow ? 4 : 3;
  return mesh;
}
/** How bright smoke is, and how much sparks need to be to show: set each frame by whoever runs the buildings. */
export const DAY = { value: new THREE.Color(1, 1, 1) }, GAIN = { value: 1 };
