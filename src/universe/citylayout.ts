import { clamp, lerp, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import type { HullStyle } from './civ';
import { cityLook, type CityLook } from './citylook';
import { dirToFace, faceDir } from './cubesphere';
import { properName } from './names';
import type { CitySite, Terrain } from './terrain';

/**
 * Where every street, building and landing pad stands. One grid of blocks covers each cube face, and
 * the ground shader works out the same grid from the same hashes (render/citypaint.ts), so paint and
 * buildings line up without sharing any data. Change a rule here and change it there.
 */

/** Blocks per district side. Boulevards run on district lines, avenues every eighth line. */
export const DISTRICT = 32;
export const AVENUE = 8;
/** Blocks along one cube face. Whole districts, so nothing is cut short at a face edge. */
export const gridSize = (R: number) => DISTRICT * Math.max(1, Math.round((R * Math.PI * 0.5) / 190 / DISTRICT));
/** Half the carriageway beside grid line `i`, metres. */
export const roadHalf = (i: number) => (i % DISTRICT === 0 ? 19 : i % AVENUE === 0 ? 13 : 7);
export const walkWidth = (i: number) => (i % DISTRICT === 0 ? 7 : i % AVENUE === 0 ? 6 : 4);
/** Street lamps stand at these fractions of a block side. */
export const LAMPS = [0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86] as const;

/** Four small integers to 32 random bits. Mirrored in GLSL. */
export function cellHash(a: number, b: number, c: number, d: number): number {
  let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77) ^ Math.imul(c, 0xc2b2ae3d) ^ Math.imul(d, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
/** The odd block that stands far above its neighbours. */
const SOLO = 0.965;
const byte = (h: number, s: number) => ((h >>> s) & 255) / 255;

/** Ordinary building heights at the edge and heart of a town, then on a city world, and how many blocks in 256 are parks. */
export const STYLE: Record<HullStyle, { town: readonly [number, number]; world: readonly [number, number]; park: number }> = {
  brass: { town: [9, 46], world: [26, 130], park: 18 },
  clean: { town: [14, 210], world: [34, 190], park: 22 },
  patched: { town: [8, 84], world: [24, 135], park: 6 },
  crystal: { town: [14, 170], world: [30, 175], park: 12 },
  organic: { town: [9, 96], world: [26, 145], park: 40 },
};

/** What a surface is made of. The city material draws each its own way. */
export const Skin = { Punched: 0, Ribbon: 1, Curtain: 2, Industrial: 3, Crystal: 4, Solid: 5, Green: 6, Lamp: 7, Pad: 8, Sign: 9, Terrace: 10, Metal: 11,
  /** Row of shop fronts, brickwork with windows, striped cloth, planks, still water, big lit picture, clipped hedge. */
  Shop: 12, Brick: 13, Cloth: 14, Wood: 15, Water: 16, Board: 17, Hedge: 18 } as const;
export type SkinId = (typeof Skin)[keyof typeof Skin];

/** An upright prism in block coordinates: metres along the block's own two street directions, from its centre. */
export interface Vol {
  x: number; z: number;
  /** Half extents: centre to the middle of a side. */
  hx: number; hz: number;
  /** Bottom and roof above the block's ground level. */
  b: number; t: number;
  /** Sides: 4, 6, 8, or 20 for round. */
  n: number;
  /** Width at the top over width at the bottom. */
  taper: number;
  skin: SkinId;
  seed: number;
}
export type BlockKind = 'built' | 'mega' | 'park' | 'plaza' | 'port' | 'quarter';
export interface Block {
  key: number; face: number; cx: number; cy: number;
  kind: BlockKind;
  /** 0 outskirts to 1 heart. */
  density: number;
  dir: Vec3;
  /** Unit street directions at the centre and the block's size along them. Not quite square near cube corners. */
  eu: Vec3; ev: Vec3; lu: number; lv: number;
  /** Open ground inside the pavements: x0, x1, z0, z1. */
  lot: [number, number, number, number];
  ground: number;
  vols: Vol[];
  /** Raised deck with sloping sides, for ports. */
  slab: { hx: number; hz: number; t: number; qx: number; qz: number } | null;
  site: CitySite | null;
}
export interface Pad { dir: Vec3; h: number; heading: Vec3; name: string }
export interface Walk { dir: Vec3; along: Vec3; h: number; length: number }

/** Decks fall away one metre in two. */
export const SLAB_SLOPE = 0.5;
export const PAD_RADIUS = 19;
const S60 = Math.sqrt(3) / 2;

export class CityLayout {
  readonly N: number;
  readonly R: number;
  readonly world: boolean;
  private cache = new Map<number, Block | null>();
  private ports = new Map<number, CitySite>();
  private last: Block | null = null;
  private lastKey = -1;

  readonly terrain: Terrain;
  /** Without a terrain, as on a gas giant, every answer is simply no. */
  constructor(terrain: Terrain | null, readonly style: HullStyle) {
    this.terrain = terrain!;
    if (!terrain) {
      this.R = this.N = 1;
      this.world = false;
      return;
    }
    this.R = terrain.R;
    this.N = gridSize(terrain.R);
    this.world = terrain.cityWorld;
    for (const c of terrain.cities) this.siteports(c);
  }

  get empty() {
    return !this.world && !this.terrain?.cities.length;
  }

  // -------------------------------------------------------------------------------------------
  // Plan.

  private key(face: number, cx: number, cy: number) {
    return (face * 8192 + cx) * 8192 + cy;
  }
  private centre(face: number, cx: number, cy: number, out: Vec3): Vec3 {
    return faceDir(face, ((cx + 0.5) * 2) / this.N - 1, ((cy + 0.5) * 2) / this.N - 1, out);
  }
  private toCell(x: number, y: number, z: number) {
    const f = dirToFace(x, y, z), n = this.N;
    const u = clamp(((f.u + 1) * n) / 2, 0, n - 1e-6), v = clamp(((f.v + 1) * n) / 2, 0, n - 1e-6);
    return { face: f.face, u, v, cx: Math.floor(u), cy: Math.floor(v) };
  }

  private looks = new Map<number, CityLook>();
  /** The taste of the town a block belongs to, or of its district on a city world. */
  look(o: { face: number; cx: number; cy: number; site: CitySite | null }): CityLook {
    const k = o.site ? o.site.seed : cellHash(o.face + 120, o.cx >> 5, o.cy >> 5, this.N);
    let l = this.looks.get(k);
    if (!l) this.looks.set(k, (l = cityLook(k, this.style)));
    return l;
  }

  /** Slow swell of wealth across a city world, seamless over the sphere. */
  metro(d: Vec3): number {
    const k = this.R / 52_000;
    const one = (s: number, o: number) => {
      const x = d[0] * k * s + 64, y = d[1] * k * s + 64, z = d[2] * k * s + 64;
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const f = (t: number) => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy), w = f(z - iz);
      const h = (i: number, j: number, l: number) => byte(cellHash(ix + i, iy + j, iz + l, o), 3);
      return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
    };
    return smoothstep(0.28, 0.72, one(1, 77) * 0.62 + one(3, 78) * 0.38);
  }

  /** Each district of a city world has at most one cluster of giants, kept inside its own bounds. */
  private hub(face: number, cx: number, cy: number, metro: number): { giants: number; halo: number } {
    const h = cellHash(face + 8, cx >> 5, cy >> 5, this.N);
    const px = (cx >> 5) * DISTRICT + 9 + (h & 15) - 1, py = (cy >> 5) * DISTRICT + 9 + ((h >>> 4) & 15) - 1;
    const r = 5 + ((h >>> 8) & 3), d = Math.hypot(cx + 0.5 - px, cy + 0.5 - py);
    const s = smoothstep(0.24, 0.62, metro * 0.7 + byte(h, 12) * 0.42);
    return { giants: Math.max(0, 1 - d / r) * s, halo: Math.max(0, 1 - d / (r * 2.2)) * s };
  }

  /** Quick test that spares renderers the other thousand blocks of a district. */
  maybeGiant(face: number, cx: number, cy: number): boolean {
    return this.world && this.hub(face, cx, cy, 1).giants > 0.3;
  }
  /** Nothing in a block stands higher than this, give or take a mast. Cheap. */
  skyline(face: number, cx: number, cy: number): number {
    const s = this.sketch(face, cx, cy, this.centre(face, cx, cy, [0, 0, 0]));
    return !s ? 0 : s.kind === 'mega' ? 1e4 : s.kind === 'quarter' ? 8 : s.kind === 'built' ? this.tall(s.density, s.r, s.site) * (byte(cellHash(face, cx, cy, this.N), 16) > SOLO ? 2.4 : 1) * 1.85 + 12 : 45;
  }

  /** Everything the ground shader also knows about a block. Null outside any city. */
  private sketch(face: number, cx: number, cy: number, dir: Vec3): { kind: BlockKind; density: number; hub: number; r: number; site: CitySite | null } | null {
    const h = cellHash(face, cx, cy, this.N), r = byte(h, 0);
    const P = STYLE[this.style];
    if (this.world) {
      const m = this.metro(dir), { giants: hub, halo } = this.hub(face, cx, cy, m);
      const density = saturate(0.1 + 0.42 * m + 0.6 * halo * halo);
      const open = (h >>> 8) & 255;
      const kind: BlockKind = this.worldPort(face, cx, cy) ? 'port' : this.worldPort(face, cx - 1, cy) ? 'quarter' : hub > 0.3 && byte(h, 16) < 0.4 + hub * 0.6 ? 'mega' : open < P.park ? 'park' : open < P.park + 9 ? 'plaza' : 'built';
      return { kind, density, hub, r, site: null };
    }
    const site = this.terrain.cityAt(dir[0], dir[1], dir[2]);
    if (!site) return null;
    const port = this.ports.has(this.key(face, cx, cy)), quarter = !port && this.ports.has(this.key(face, cx - 1, cy));
    const t = (Math.hypot(dir[0] - site.x, dir[1] - site.y, dir[2] - site.z) * this.R) / site.radius;
    const urban = 1 - smoothstep(0.78, 1, t * this.fray(face, cx, cy));
    if (!port && !quarter && urban < 0.45 + 0.4 * r) return null;
    const open = (h >>> 8) & 255;
    return { kind: port ? 'port' : quarter ? 'quarter' : open < P.park ? 'park' : open < P.park + 12 ? 'plaza' : 'built', density: saturate(1 - t), hub: 0, r, site };
  }

  /** Towns grow a neighbourhood at a time, so their outline is ragged. Mirrored in the ground shader. */
  private fray(face: number, cx: number, cy: number): number {
    return 1 + 0.55 * byte(cellHash(face + 90, cx >> 3, cy >> 3, 5), 0) * byte(cellHash(face + 91, cx >> 2, cy >> 2, 6), 0) + 0.2 * byte(cellHash(face + 92, cx >> 1, cy >> 1, 7), 0);
  }

  /** One port in every eight by eight blocks, so there is always somewhere to land. */
  private portOf(face: number, bx: number, by: number): [number, number] {
    let p: [number, number] = [0, 0];
    const d: Vec3 = [0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const h = cellHash(face + 16 + i * 8, bx, by, this.N);
      p = [bx * AVENUE + 1 + (h % 6), by * AVENUE + 1 + ((h >>> 8) % 6)];
      if (this.hub(face, p[0], p[1], this.metro(this.centre(face, p[0], p[1], d))).giants < 0.22) break;
    }
    return p;
  }
  private portCache = new Map<number, [number, number]>();
  private worldPort(face: number, cx: number, cy: number): boolean {
    const bx = cx >> 3, by = cy >> 3, k = this.key(face, bx, by);
    let p = this.portCache.get(k);
    if (!p) {
      if (this.portCache.size > 6000) this.portCache.clear();
      this.portCache.set(k, (p = this.portOf(face, bx, by)));
    }
    return p[0] === cx && p[1] === cy;
  }

  private siteports(c: CitySite) {
    const rng = new Rng(c.seed ^ 0x9047), want = c.radius < 900 ? 1 : c.radius < 2600 ? 2 : 3;
    const up: Vec3 = [c.x, c.y, c.z], e = tangent(up), n = cross(up, e), d: Vec3 = [0, 0, 0];
    let made = 0;
    let spare: { k: number; far: number } | null = null;
    for (let i = 0; i < 40 && made < want; i++) {
      const a = rng.range(0, 6.2832), r = (c.radius * (c.radius < 900 ? rng.range(0, 0.45) : rng.range(0.4, 0.62))) / this.R;
      const x = c.x + (e[0] * Math.cos(a) + n[0] * Math.sin(a)) * r, y = c.y + (e[1] * Math.cos(a) + n[1] * Math.sin(a)) * r, z = c.z + (e[2] * Math.cos(a) + n[2] * Math.sin(a)) * r;
      const q = this.toCell(x, y, z);
      const inner = (v: number) => clamp(v % AVENUE, 1, 6) - (v % AVENUE) + v;
      const cx = inner(q.cx), cy = inner(q.cy), k = this.key(q.face, cx, cy);
      if (this.ports.has(k)) continue;
      let far = 0;
      for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        faceDir(q.face, ((cx + s) * 2) / this.N - 1, ((cy + t) * 2) / this.N - 1, d);
        far = Math.max(far, Math.hypot(d[0] - c.x, d[1] - c.y, d[2] - c.z) * this.R);
      }
      if (!spare || far < spare.far) spare = { k, far };
      // Clear of the outskirts, and not next door to another port.
      if (far > c.radius * 0.97) continue;
      if ([...this.ports.keys()].some((o) => Math.abs(o - k) < 3 * 8192 && Math.abs((o % 8192) - cy) < 3)) continue;
      this.ports.set(k, c);
      made++;
    }
    if (!made && spare) this.ports.set(spare.k, c);
  }

  /** The block at a grid address, fully worked out. Not cached: renderers build whole tiles at once. */
  block(face: number, cx: number, cy: number): Block | null {
    if (cx < 0 || cy < 0 || cx >= this.N || cy >= this.N) return null;
    const dir = this.centre(face, cx, cy, [0, 0, 0]);
    const s = this.sketch(face, cx, cy, dir);
    if (!s) return null;
    const ground = s.site && s.kind === 'port' ? s.site.h : this.terrain.height(dir[0], dir[1], dir[2]);
    const N = this.N, R = this.R, u = ((cx + 0.5) * 2) / N - 1, v = ((cy + 0.5) * 2) / N - 1, k = 1 / N;
    const a = faceDir(face, u - k, v, [0, 0, 0]), b = faceDir(face, u + k, v, [0, 0, 0]), c = faceDir(face, u, v - k, [0, 0, 0]), e = faceDir(face, u, v + k, [0, 0, 0]);
    const eu: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ev: Vec3 = [e[0] - c[0], e[1] - c[1], e[2] - c[2]];
    const l1 = Math.hypot(...eu), l2 = Math.hypot(...ev), lu = l1 * R, lv = l2 * R;
    for (let i = 0; i < 3; i++) { eu[i]! /= l1; ev[i]! /= l2; }
    const side = (i: number) => roadHalf(i) + walkWidth(i);
    const lot: Block['lot'] = [-lu / 2 + side(cx), lu / 2 - side(cx + 1), -lv / 2 + side(cy), lv / 2 - side(cy + 1)];
    const o: Block = { key: this.key(face, cx, cy), face, cx, cy, kind: s.kind, density: s.density, dir, eu, ev, lu, lv, lot, ground, vols: [], slab: null, site: s.site };
    const rng = new Rng(cellHash(face + 40, cx, cy, N));
    if (s.kind === 'port') this.port(o, rng);
    else if (s.kind === 'mega') mega(o, rng, this.style, 560 + 1950 * Math.pow(s.hub, 1.2) * (0.5 + 0.5 * s.r));
    else if (s.kind === 'plaza') plaza(o, rng, this.style);
    else if (s.kind === 'built') build(o, rng, this.style, this.tall(s.density, s.r, s.site) * (byte(cellHash(face, cx, cy, N), 16) > SOLO && !s.site?.dome ? 2.4 : 1), this.world);
    // Sorted so that a column can be climbed bottom up.
    o.vols.sort((p, q) => p.b - q.b);
    return o;
  }

  /** Typical roof height for a block. The shader uses the same curve for its painted shadows. */
  private tall(density: number, r: number, site: CitySite | null): number {
    const P = STYLE[this.style], [lo, hi] = this.world ? P.world : P.town;
    const size = site ? clamp(site.radius / 2600, 0.4, 1.35) : 1;
    let h = lerp(lo, lo + (hi - lo) * size, Math.pow(density, 1.7)) * (0.55 + 0.9 * r);
    if (site?.dome) h = Math.min(h, domeHeight(site) * 0.62 * Math.sqrt(density));
    return Math.max(5, h);
  }

  private port(o: Block, rng: Rng) {
    const hx = Math.min(o.lot[1], -o.lot[0]) - 6, hz = Math.min(o.lot[3], -o.lot[2]) - 6;
    const qx = Math.min(hx - PAD_RADIUS - 1.5, 38), qz = Math.min(hz - PAD_RADIUS - 1.5, 38);
    // Level with the highest ground under it.
    let top = o.ground;
    if (this.world) {
      const p: Vec3 = [0, 0, 0];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        this.at(o, (i / 2) * hx, (j / 2) * hz, p);
        top = Math.max(top, this.terrain.height(p[0], p[1], p[2]));
      }
    }
    const t = top - o.ground + 0.3;
    o.slab = { hx, hz, t, qx, qz };
    const add = adder(o, rng);
    // Control tower in the middle, clear of every circle.
    const round = this.style !== 'patched' && this.style !== 'brass';
    add(0, 0, 4.2, 4.2, 0, t + 5, 4, 1, Skin.Ribbon);
    add(0, 0, 2.1, 2.1, t + 5, t + 27, round ? 20 : 8, 0.86, Skin.Solid);
    add(0, 0, 4.6, 4.6, t + 27, t + 31.5, round ? 20 : 8, 1.12, Skin.Curtain);
    add(0, 0, 3.4, 3.4, t + 31.5, t + 32.6, round ? 20 : 8, 0.8, Skin.Solid);
    // Sheds, tanks and crates on the rim between the circles.
    for (const s of [-1, 1]) {
      const w = Math.min(4.4, hx - qx - 12);
      add(s * (hx - w - 0.8), 0, w, 6.5, 0, t + rng.range(4.5, 6.5), 4, 1, Skin.Industrial);
      if (hz - 11 > 0) {
        add(-5.5, s * (hz - 4.5), 3, 3, 0, t + 5.4, 20, 0.97, Skin.Metal);
        add(2.5, s * (hz - 4), 3.2, 1.3, 0, t + 2.6, 4, 1, Skin.Industrial);
        if (rng.chance(0.6)) add(2.5 + rng.range(-0.4, 0.4), s * (hz - 4), 3.2, 1.3, t + 2.6, t + 5.2, 4, 1, Skin.Industrial);
      }
    }
  }

  /** Planet-local unit direction of a spot in a block. */
  at(o: Block, x: number, z: number, out: Vec3): Vec3 {
    return faceDir(o.face, ((o.cx + 0.5 + x / o.lu) * 2) / this.N - 1, ((o.cy + 0.5 + z / o.lv) * 2) / this.N - 1, out);
  }

  // -------------------------------------------------------------------------------------------
  // Physics.

  private lx = 0;
  private lz = 0;
  /** Block under a direction, cached, leaving the spot's block coordinates in lx and lz. */
  private find(x: number, y: number, z: number): Block | null {
    if (!(x * x + y * y + z * z > 0)) return null;
    const l = Math.sqrt(x * x + y * y + z * z), c = this.toCell(x / l, y / l, z / l), k = this.key(c.face, c.cx, c.cy);
    let b: Block | null;
    if (k === this.lastKey) b = this.last;
    else {
      const hit = this.cache.get(k);
      b = hit === undefined ? this.block(c.face, c.cx, c.cy) : hit;
      if (hit === undefined) {
        if (this.cache.size > 600) this.cache.clear();
        this.cache.set(k, b);
      }
      this.last = b;
      this.lastKey = k;
    }
    if (b) {
      this.lx = (c.u - c.cx - 0.5) * b.lu;
      this.lz = (c.v - c.cy - 0.5) * b.lv;
    }
    return b;
  }

  /** Roof height above the datum at a planet-local unit direction, or -Infinity where no structure stands. */
  roof(x: number, y: number, z: number): number {
    if (this.empty) return -Infinity;
    const o = this.find(x, y, z);
    if (!o) return -Infinity;
    let top = -Infinity;
    const px = this.lx, pz = this.lz;
    if (o.slab) {
      const out = Math.max(Math.abs(px) - o.slab.hx, Math.abs(pz) - o.slab.hz, 0);
      if (out < 24) top = o.slab.t - out * SLAB_SLOPE;
    }
    // Only what stands on the ground or on something else counts: overhangs and bridges are not floors.
    for (const v of o.vols) {
      if (v.b > Math.max(top, 0) + 0.6 || v.t <= top) continue;
      const g = reach(v, px, pz);
      if (g > 1) continue;
      const h = v.taper >= 1 || g <= v.taper ? v.t : v.b + ((1 - g) / (1 - v.taper)) * (v.t - v.b);
      if (h > top) top = h;
    }
    return top + o.ground;
  }

  /** Pushes a walker-sized circle out of walls. Returns true if it touched. */
  collide(p: { x: number; y: number; z: number }, radius: number, feet: number): boolean {
    if (this.empty) return false;
    const o = this.find(p.x, p.y, p.z);
    if (!o) return false;
    let px = this.lx, pz = this.lz, hit = false;
    const y = feet - o.ground;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (const v of o.vols) {
        if (v.t <= y + 0.6 || v.b > y + 2.2) continue;
        const k = v.taper === 1 ? 1 : lerp(1, v.taper, saturate((y + 1 - v.b) / (v.t - v.b)));
        const hx = v.hx * k, hz = v.hz * k, dx = px - v.x, dz = pz - v.z;
        if (Math.abs(dx) > hx * 1.2 + radius || Math.abs(dz) > hz * 1.2 + radius) continue;
        // The nearest side that still has the circle behind it.
        let best = Infinity, nx = 0, nz = 0;
        if (v.n > 8) {
          const l = Math.hypot(dx, dz) || 1e-6, e = 1 / Math.hypot(dx / l / hx, dz / l / hz);
          best = e + radius - l;
          nx = dx / l;
          nz = dz / l;
        } else for (let i = 0; i < v.n; i++) {
          const a = (i / v.n) * 6.283185307, c = Math.cos(a) / hx, s = Math.sin(a) / hz, m = Math.hypot(c, s);
          const d = (1 - dx * c - dz * s) / m + radius;
          if (d < best) { best = d; nx = c / m; nz = s / m; }
        }
        if (best <= 0) continue;
        px += nx * (best + 0.002);
        pz += nz * (best + 0.002);
        hit = moved = true;
      }
      if (!moved) break;
    }
    if (!hit) return false;
    const dx = px - this.lx, dz = pz - this.lz;
    const r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z), s = r / this.R;
    p.x += (o.eu[0] * dx + o.ev[0] * dz) * s;
    p.y += (o.eu[1] * dx + o.ev[1] * dz) * s;
    p.z += (o.eu[2] * dx + o.ev[2] * dz) * s;
    const f = r / Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
    p.x *= f; p.y *= f; p.z *= f;
    return true;
  }

  private fetch(face: number, cx: number, cy: number): Block | null {
    const k = this.key(face, cx, cy);
    let b = this.cache.get(k);
    if (b === undefined) this.cache.set(k, (b = this.block(face, cx, cy)));
    return b;
  }

  /** Nearest landing pad within `reach` metres. */
  pad(x: number, y: number, z: number, reach: number): Pad | null {
    if (this.empty) return null;
    let best: Pad | null = null, near = reach;
    const p: Vec3 = [0, 0, 0];
    const look = (o: Block | null) => {
      if (!o?.slab) return;
      for (let i = 0; i < 4; i++) {
        this.at(o, (i & 1 ? 1 : -1) * o.slab.qx, (i & 2 ? 1 : -1) * o.slab.qz, p);
        const d = Math.hypot(p[0] - x, p[1] - y, p[2] - z) * this.R;
        if (d >= near) continue;
        near = d;
        const s = i & 2 ? -1 : 1;
        // Noses point away from the control tower.
        const h: Vec3 = [-o.ev[0] * s, -o.ev[1] * s, -o.ev[2] * s], k = h[0] * p[0] + h[1] * p[1] + h[2] * p[2];
        for (let j = 0; j < 3; j++) h[j]! -= p[j]! * k;
        const l = Math.hypot(...h);
        const place = o.site ? o.site.name : properName(new Rng(cellHash(o.face + 90, o.cx >> 5, o.cy >> 5, this.N)));
        const letter = 'ABCDEFGH'[(o.cx * 3 + o.cy) & 7];
        best = { dir: [p[0], p[1], p[2]], h: o.ground + o.slab.t, heading: [h[0] / l, h[1] / l, h[2] / l], name: `${place} port, pad ${letter}${i + 1}` };
      }
    };
    if (!this.world) {
      for (const [k, site] of this.ports) {
        if (Math.hypot(site.x - x, site.y - y, site.z - z) * this.R > reach + site.radius) continue;
        look(this.fetch(Math.floor(k / 67108864), Math.floor(k / 8192) % 8192, k % 8192));
      }
      return best;
    }
    // Eight-block squares around here, nearest first, crossing cube faces through directions.
    const up: Vec3 = [x, y, z], e = tangent(up), n = cross(up, e), step = 900, seen = new Set<number>(), max = Math.min(reach, 12_000) + 1200;
    for (let ring = 0; ring * step <= max; ring++) {
      if (best && near < (ring - 1) * step) break;
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const a = (i * step) / this.R, b = (j * step) / this.R;
        const q = this.toCell(...unit([x + e[0] * a + n[0] * b, y + e[1] * a + n[1] * b, z + e[2] * a + n[2] * b])), bx = q.cx >> 3, by = q.cy >> 3, k = this.key(q.face, bx, by);
        if (seen.has(k)) continue;
        seen.add(k);
        const [cx, cy] = this.portOf(q.face, bx, by);
        look(this.fetch(q.face, cx, cy));
      }
    }
    return best;
  }

  /** The old quarter beside the nearest port: low houses, shops and gardens, laid out in universe/quarter.ts. */
  quarter(x: number, y: number, z: number, reach: number): Block | null {
    const pad = this.pad(x, y, z, reach);
    if (!pad) return null;
    const c = this.toCell(...pad.dir), o = this.fetch(c.face, c.cx + 1, c.cy);
    return o?.kind === 'quarter' ? o : null;
  }

  /** Up to `max` clear stretches of pavement around a direction. Ground height is taken at the start of each. */
  walks(x: number, y: number, z: number, reach: number, max: number): Walk[] {
    const out: Walk[] = [];
    if (this.empty) return out;
    const up: Vec3 = [x, y, z], e = tangent(up), n = cross(up, e), step = 120, seen = new Set<number>();
    const p: Vec3 = [0, 0, 0], r2 = Math.ceil(reach / step);
    for (let ring = 0; ring <= r2 && out.length < max; ring++)
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring || out.length >= max) continue;
        const a = (i * step) / this.R, b = (j * step) / this.R;
        const q = this.toCell(...unit([x + e[0] * a + n[0] * b, y + e[1] * a + n[1] * b, z + e[2] * a + n[2] * b])), k = this.key(q.face, q.cx, q.cy);
        if (seen.has(k)) continue;
        seen.add(k);
        const o = this.fetch(q.face, q.cx, q.cy);
        if (!o) continue;
        const add = (px: number, pz: number, dx: number, dz: number, len: number) => {
          if (out.length >= max) return;
          this.at(o, px, pz, p);
          if (Math.hypot(p[0] - x, p[1] - y, p[2] - z) * this.R > reach) return;
          const t: Vec3 = [o.eu[0] * dx + o.ev[0] * dz, o.eu[1] * dx + o.ev[1] * dz, o.eu[2] * dx + o.ev[2] * dz];
          const d = t[0] * p[0] + t[1] * p[1] + t[2] * p[2];
          for (let m = 0; m < 3; m++) t[m]! -= p[m]! * d;
          out.push({ dir: [p[0], p[1], p[2]], along: unit(t), h: this.terrain.height(p[0], p[1], p[2]), length: len });
        };
        // Down the middle of each pavement, corner to corner.
        const w = [walkWidth(o.cx), walkWidth(o.cx + 1), walkWidth(o.cy), walkWidth(o.cy + 1)].map((v) => v * 0.42) as [number, number, number, number];
        const x0 = o.lot[0] - w[0], x1 = o.lot[1] + w[1], z0 = o.lot[2] - w[2], z1 = o.lot[3] + w[3];
        add(x0, z0, 1, 0, x1 - x0);
        add(x1, z1, -1, 0, x1 - x0);
        add(x0, z1, 0, -1, z1 - z0);
        add(x1, z0, 0, 1, z1 - z0);
      }
    return out;
  }
}

/** The shell over a town without air: full height at its middle, nothing at its limits. */
export const domeHeight = (c: { radius: number }) => 40 + c.radius * 0.3;

// ---------------------------------------------------------------------------------------------
// Buildings.

/** Position inside a prism's base as a fraction of the way to its wall. */
function reach(v: Vol, px: number, pz: number): number {
  const x = Math.abs(px - v.x) / v.hx, z = Math.abs(pz - v.z) / v.hz;
  if (v.n === 4) return Math.max(x, z);
  if (v.n === 6) return Math.max(x, x * 0.5 + z * S60);
  if (v.n === 8) return Math.max(x, z, (x + z) * Math.SQRT1_2);
  return Math.sqrt(x * x + z * z);
}

type Add = (x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) => void;
const adder = (o: Block, rng: Rng): Add => (x, z, hx, hz, b, t, n, taper, skin) => {
  if (hx > 0.3 && hz > 0.3 && t > b) o.vols.push({ x, z, hx, hz, b, t, n, taper, skin, seed: rng.seed() });
};

type Rect = readonly [number, number, number, number];
/** Cuts a plot in two until the pieces are the right size, leaving alleys. */
function split([x0, x1, z0, z1]: Rect, min: number, gap: number, rng: Rng, out: Rect[] = []): Rect[] {
  const w = x1 - x0, d = z1 - z0, long = Math.max(w, d);
  if (long < min * 2 + gap || (long < min * 3 && rng.chance(0.18))) {
    out.push([x0, x1, z0, z1]);
    return out;
  }
  const c = clamp(rng.range(0.36, 0.64) * long, min, long - min);
  if (w > d) {
    split([x0, x0 + c - gap / 2, z0, z1], min, gap, rng, out);
    split([x0 + c + gap / 2, x1, z0, z1], min, gap, rng, out);
  } else {
    split([x0, x1, z0, z0 + c - gap / 2], min, gap, rng, out);
    split([x0, x1, z0 + c + gap / 2, z1], min, gap, rng, out);
  }
  return out;
}

function build(o: Block, rng: Rng, style: HullStyle, H: number, world: boolean) {
  const add = adder(o, rng);
  // On a city world every people also builds plain housing blocks.
  const s = world && rng.chance(0.35) ? 'clean' : style;
  if (s === 'brass') return quarter(o, rng, H, add);
  const big = H > 45;
  const min = s === 'patched' ? (big ? 34 : 22) : s === 'clean' ? (big ? 50 : 38) : big ? 48 : 36;
  for (const [x0, x1, z0, z1] of split(o.lot, min, s === 'patched' ? 5 : 9, rng)) {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, h = H * rng.range(0.55, 1.4);
    if (s === 'clean') {
      const skin = rng.weighted([[Skin.Ribbon, 4], [Skin.Curtain, h > 60 ? 5 : 2], [Skin.Punched, 3]] as const);
      if (h < 34) {
        // Low blocks fill the plot, with a set back top floor.
        add(x, z, hx, hz, 0, h, 4, 1, skin);
        add(x + rng.range(-0.1, 0.1) * hx, z, hx * 0.78, hz * 0.7, h, h + 4, 4, 1, Skin.Curtain);
        add(x + hx * 0.3, z + hz * 0.2, 3.2, 2.4, h + 4, h + 6.6, 4, 1, Skin.Solid);
        continue;
      }
      const pod = rng.range(7, 15), n = rng.weighted([[4, 6], [8, 2.5], [20, 1.6]] as const);
      add(x, z, hx, hz, 0, pod, 4, 1, Skin.Ribbon);
      const m = Math.min(hx, hz), ax = Math.min(hx * 0.82, m * rng.range(0.72, 1.3)), az = Math.min(hz * 0.82, n === 4 ? m * rng.range(0.6, 0.95) : ax);
      const ox = (hx - ax) * rng.range(-0.6, 0.6), oz = (hz - az) * rng.range(-0.6, 0.6);
      const steps = h > 90 ? rng.int(1, 3) : rng.int(1, 2);
      let b = pod, k = 1;
      for (let i = 0; i < steps; i++) {
        const t = i === steps - 1 ? h : lerp(pod, h, (i + 1) / steps + rng.range(-0.08, 0.12));
        add(x + ox, z + oz, ax * k, az * k, b, t, n, i === steps - 1 && n !== 4 ? rng.range(0.84, 1) : 1, skin);
        b = t;
        k *= rng.range(0.72, 0.88);
      }
      add(x + ox, z + oz, ax * k * 0.62, az * k * 0.62, b, b + rng.range(4, 7), n, 1, Skin.Solid);
      if (h > 80) add(x + ox + ax * 0.2 * k, z + oz, 0.7, 0.7, b + 4, b + h * rng.range(0.1, 0.2), 8, 0.25, Skin.Metal);
    } else if (s === 'patched') {
      // Hulls and hold sections, stacked as they arrived.
      let b = 0, ax = hx, az = hz, cx = x, cz = z;
      while (b < h) {
        const t = b + rng.range(5, 13) * (big ? 1.5 : 1);
        add(cx, cz, ax, az, b, t, rng.chance(0.86) ? 4 : 8, rng.chance(0.2) ? 0.88 : 1, rng.weighted([[Skin.Industrial, 6], [Skin.Punched, 2], [Skin.Metal, 1.2]] as const));
        const nx = ax * rng.range(0.66, 1), nz = az * rng.range(0.66, 1);
        // Some storeys stick out over the one below, a little.
        cx = clamp(cx + rng.range(-1, 1) * (ax - nx + 1.6), x0 + nx, x1 - nx);
        cz = clamp(cz + rng.range(-1, 1) * (az - nz + 1.6), z0 + nz, z1 - nz);
        ax = nx;
        az = nz;
        b = t;
        if (ax < 4 || az < 4) break;
      }
      add(cx + ax * 0.4, cz - az * 0.4, 1.1, 1.1, b, b + rng.range(5, 14), 8, 0.8, Skin.Metal);
      if (rng.chance(0.4)) add(cx - ax * 0.4, cz + az * 0.3, 2.2, 2.2, b, b + 4.4, 20, 0.96, Skin.Metal);
    } else if (s === 'crystal') {
      // One spire and its offspring, on a common plinth. Slender whatever their height.
      const m = Math.min(hx, hz), top = h * 1.3, w0 = Math.min(m * 0.5, 3 + top * 0.1);
      add(x, z, hx, hz, 0, 1.1, 4, 0.98, Skin.Solid);
      add(x, z, w0, w0, 1.1, top, 6, rng.range(0.05, 0.16), Skin.Crystal);
      const n = rng.int(5, 9), a0 = rng.range(0, 6.28);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.28, t = top * rng.range(0.2, 0.72), w = Math.min(m * 0.24, 1.6 + t * 0.085), r = Math.min(m - w * 1.2, w0 + w * rng.range(0.1, 3));
        add(x + Math.cos(a) * r, z + Math.sin(a) * r, w, w, 1.1, t, 6, rng.range(0.03, 0.14), Skin.Crystal);
      }
    } else {
      const m = Math.min(hx, hz), n = rng.chance(0.7) ? 20 : 8, tiers = clamp(Math.round(h / 13), 1, 8);
      let ax = Math.min(hx, m * 1.35), az = Math.min(hz, m * 1.35), b = 0;
      for (let i = 0; i < tiers; i++) {
        const t = b + (h / tiers) * rng.range(0.8, 1.2);
        add(x, z, ax, az, b, t, n, 1, Skin.Terrace);
        const k = rng.range(0.74, 0.92);
        ax *= k;
        az *= k;
        b = t;
      }
      add(x, z, ax * 0.8, az * 0.8, b, b + rng.range(4, 9), 20, 0.3, Skin.Green);
    }
  }
}

/** Old trade town: terraces around a shared court. */
function quarter(o: Block, rng: Rng, H: number, add: Add) {
  const [x0, x1, z0, z1] = o.lot, dep = rng.range(12, 17);
  const row = (a0: number, a1: number, at: number, along: boolean) => {
    const n = Math.max(2, Math.round((a1 - a0) / rng.range(20, 34)));
    let a = a0;
    for (let i = 0; i < n; i++) {
      const e = i === n - 1 ? a1 : a0 + ((a1 - a0) * (i + 1 + rng.range(-0.18, 0.18))) / n;
      const h = Math.max(6.5, H * rng.range(0.62, 1.25)), hw = (e - a) / 2, c = (a + e) / 2, d = dep / 2;
      if (!rng.chance(0.07)) {
        const put = (hw2: number, d2: number, b: number, t: number, n2: number, tp: number, sk: SkinId) => (along ? add(c, at, hw2, d2, b, t, n2, tp, sk) : add(at, c, d2, hw2, b, t, n2, tp, sk));
        put(hw, d, 0, h, 4, 1, Skin.Punched);
        const roof = rng.next();
        if (roof < 0.5) put(hw * 0.985, d * 0.96, h, h + 3.6, 4, 0.55, Skin.Metal);
        else if (roof < 0.68 && h > 12) {
          const r = Math.min(hw, d) * 0.72;
          put(r, r, h, h + 4, 20, 1, Skin.Punched);
          put(r, r, h + 4, h + 4 + r * 0.8, 20, 0.35, Skin.Metal);
        } else put(hw * 0.5, d * 0.5, h, h + 3, 4, 1, Skin.Solid);
      }
      a = e;
    }
  };
  row(x0, x1, z0 + dep / 2, true);
  row(x0, x1, z1 - dep / 2, true);
  row(z0 + dep, z1 - dep, x0 + dep / 2, false);
  row(z0 + dep, z1 - dep, x1 - dep / 2, false);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = Math.min(x1 - x0, z1 - z0) / 2 - dep - 9;
  if (o.density > 0.5 || rng.chance(0.3)) {
    // Guildhall: stepped stone under a brass cap.
    const h = H * rng.range(1.1, 1.7);
    let b = 0, k = w * 0.8;
    for (let i = 0; i < 3; i++) {
      const t = h * [0.5, 0.82, 1][i]!;
      add(cx, cz, k, k, b, t, i === 2 ? 8 : 4, 1, Skin.Punched);
      b = t;
      k *= 0.72;
    }
    add(cx, cz, k, k, b, b + k * 1.1, 20, 0.3, Skin.Metal);
    add(cx, cz, 0.5, 0.5, b + k, b + k * 1.1 + 9, 8, 0.2, Skin.Metal);
  } else if (rng.chance(0.5)) add(cx + rng.range(-8, 8), cz, w * 0.4, w * 0.25, 0, 5, 4, 1, Skin.Punched);
}

/** A tower that holds a town. */
function mega(o: Block, rng: Rng, style: HullStyle, H: number) {
  const add = adder(o, rng), [x0, x1, z0, z1] = o.lot;
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, m = Math.min(hx, hz);
  const skin = style === 'crystal' ? Skin.Crystal : style === 'patched' ? Skin.Industrial : style === 'organic' ? Skin.Terrace : style === 'brass' ? Skin.Punched : Skin.Curtain;
  const base = rng.range(30, 55);
  add(x, z, hx, hz, 0, base, 4, 1, Skin.Ribbon);
  if (style === 'crystal') {
    add(x, z, m * 0.7, m * 0.7, base, H, 6, 0.08, skin);
    for (let i = 0; i < 5; i++) {
      const a = rng.range(0, 1) + i * 1.2566;
      add(x + Math.cos(a) * m * 0.62, z + Math.sin(a) * m * 0.62, m * 0.27, m * 0.27, base, H * rng.range(0.25, 0.62), 6, 0.1, skin);
    }
    return;
  }
  const n = rng.weighted(style === 'brass' ? ([[4, 6], [8, 3]] as const) : style === 'organic' ? ([[20, 5], [8, 1]] as const) : ([[8, 4], [4, 4], [20, 2.4]] as const));
  const tiers = rng.int(3, 6);
  let b = base, k = 0.86;
  const kz = n === 4 ? Math.min(1, hz / m) : 1, kx = n === 4 ? Math.min(1.25, hx / m) : 1;
  for (let i = 0; i < tiers; i++) {
    const t = i === tiers - 1 ? H * 0.94 : lerp(base, H * 0.94, Math.pow((i + 1) / tiers, 0.86));
    add(x, z, m * k * kx, m * k * kz, b, t, n, rng.range(0.9, 0.98), skin);
    // A dark neck of machinery between tiers.
    if (i < tiers - 1) add(x, z, m * k * kx * 0.8, m * k * kz * 0.8, t, t + 9, n, 1, Skin.Metal);
    b = t + (i < tiers - 1 ? 9 : 0);
    k *= rng.range(0.76, 0.9);
  }
  // Buttress wings that let go of the shaft part way up.
  const wings = rng.int(2, 4), a0 = rng.chance(0.5) ? 0 : 0.7854;
  for (let i = 0; i < wings; i++) {
    const a = a0 + (i / wings) * 6.2832, r = m * 0.72;
    add(x + Math.cos(a) * r, z + Math.sin(a) * r, m * 0.24, m * 0.24, base, H * rng.range(0.22, 0.55), n === 20 ? 20 : 4, 0.82, rng.chance(0.5) ? skin : Skin.Ribbon);
  }
  add(x, z, m * k * 0.5, m * k * 0.5, b, b + H * 0.025, n, 0.8, Skin.Solid);
  add(x, z, 2.4, 2.4, b + H * 0.02, b + H * rng.range(0.07, 0.14), 8, 0.15, Skin.Metal);
}

function plaza(o: Block, rng: Rng, style: HullStyle) {
  const add = adder(o, rng), [x0, x1, z0, z1] = o.lot, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  add(x, z, 11, 11, 0, 0.55, 20, 1, Skin.Solid);
  if (style === 'crystal') add(x, z, 2.6, 2.6, 0.5, 26, 6, 0.1, Skin.Crystal);
  else {
    add(x, z, 3.4, 3.4, 0.5, 3.6, 8, 0.9, Skin.Solid);
    add(x, z, 1.7, 1.7, 3.6, rng.range(15, 26), style === 'brass' ? 4 : 8, 0.45, Skin.Metal);
  }
  for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]] as const)
    if (rng.chance(0.7)) add(x + sx * (x1 - x0) * 0.36, z + sz * (z1 - z0) * 0.36, rng.range(3, 6), rng.range(3, 5), 0, rng.range(3.6, 5), 4, 1, Skin.Ribbon);
}

// ---------------------------------------------------------------------------------------------

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = 1 / Math.hypot(a[0], a[1], a[2]);
  return [a[0] * l, a[1] * l, a[2] * l];
};
const tangent = (u: Vec3): Vec3 => unit(cross(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u));
