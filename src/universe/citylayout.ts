import { flavourLook, flavourOf, isPrime, lidOn, partOf, plotOn, shapeAt, wardAt, wardLook } from './capital';
import { fabric, giant } from './capital/skyline/forms';
import { GIANT, heaped, shaped, type Shape } from './capital/skyline/shape';
import { clamp, lerp, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import type { HullStyle } from './civ';
import { build, mega, plaza } from './cityforms';
import { civicForm } from './civic';
import { FORMS } from './enclave';
import { PEOPLES, PEOPLE_IDS } from './peoples';
import { Zoning, folkOf, type Scheme, type Zone } from './zoning';
import { cityLook, type CityLook, type Temper } from './citylook';
import { RIDGE, Skin, inVol, taperX, taperZ, type Block, type BlockKind, type SkinId, type Vol, type Ward } from './cityvol';
import { heapsAt, merge, ruin, type Wreck } from './wreck';
import { landmark } from './landmarks';
import { dirToFace, faceDir } from './cubesphere';
import { properName } from './names';
import { QUARTER } from './quarter';
import { floorAt, streetSolids, type Solid } from './streetplan';
import type { CitySite, Terrain } from './terrain';
import { clearings } from './transit';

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

export * from './cityvol';

/** Ordinary building heights at the edge and heart of a town, then on a city world, how high the towers of a town's middle go, and how many blocks in 256 are parks. */
export const STYLE: Record<HullStyle, { town: readonly [number, number]; world: readonly [number, number]; peak: number; park: number }> = {
  brass: { town: [9, 34], world: [24, 125], peak: 95, park: 18 },
  clean: { town: [11, 74], world: [32, 190], peak: 270, park: 22 },
  patched: { town: [8, 50], world: [22, 135], peak: 135, park: 6 },
  crystal: { town: [12, 72], world: [28, 170], peak: 210, park: 12 },
  organic: { town: [9, 50], world: [24, 145], peak: 135, park: 40 },
  iron: { town: [16, 92], world: [40, 230], peak: 330, park: 4 },
};
/** How far a town's own numbers bend its style. The shader gets the same ones. */
export interface TownPlan { face: number; cx: number; cy: number; size: number; tall: number; peak: number; land: number; garden: number }
/** Which neighbourhood a mark from 0 to 1 means, by the town's temper: low ground first, tall last. Below all of them come gardens. */
const WARDS: Record<Temper, readonly (readonly [number, Ward])[]> = {
  market: [[0.34, 'old'], [0.42, 'works'], [0.8, 'market'], [1, 'mid']],
  garden: [[0.55, 'old'], [0.58, 'works'], [0.76, 'market'], [1, 'mid']],
  works: [[0.2, 'old'], [0.6, 'works'], [0.8, 'market'], [1, 'mid']],
  neon: [[0.22, 'old'], [0.31, 'works'], [0.68, 'market'], [1, 'mid']],
  old: [[0.6, 'old'], [0.68, 'works'], [0.86, 'market'], [1, 'mid']],
  grand: [[0.42, 'old'], [0.47, 'works'], [0.66, 'market'], [1, 'mid']],
};
/** Share of a town's towers a block has a claim to, by nearness to the heart. */
/** Share of neighbourhoods that are houses among grass. */
const gardens = (green: number) => 0.06 + 0.32 * green * green;
const heart = (density: number) => smoothstep(0.62, 0.93, density);

export interface Pad { dir: Vec3; h: number; heading: Vec3; name: string }
export interface Walk { dir: Vec3; along: Vec3; h: number; length: number }

/** Decks fall away one metre in two. */
export const SLAB_SLOPE = 0.5;
export const PAD_RADIUS = 19;
const KEPT = 48;
const S60 = Math.sqrt(3) / 2;

/** Paint for the tanks at the ports of city worlds, which people stand right beside. */
const TANK: readonly [number, number, number][] = [[0.5, 0.42, 0.28], [0.36, 0.12, 0.07], [0.1, 0.24, 0.24], [0.44, 0.27, 0.06]];
export class CityLayout {
  readonly N: number;
  readonly R: number;
  readonly world: boolean;
  /** Goes up whenever a building changes, so that whoever has drawn the town knows to look again. */
  version = 0;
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
  /** Middle of a block, and what sort of block the grid alone makes it: for planning that comes before quarters and plots. */
  spot(face: number, cx: number, cy: number): Vec3 { return this.centre(face, cx, cy, [0, 0, 0]); }
  plain(face: number, cx: number, cy: number): BlockKind | null { return this.sketch(face, cx, cy, this.spot(face, cx, cy))?.kind ?? null; }
  toCell(x: number, y: number, z: number) {
    const f = dirToFace(x, y, z), n = this.N;
    const u = clamp(((f.u + 1) * n) / 2, 0, n - 1e-6), v = clamp(((f.v + 1) * n) / 2, 0, n - 1e-6);
    return { face: f.face, u, v, cx: Math.floor(u), cy: Math.floor(v) };
  }

  private plans = new Map<CitySite, TownPlan>();
  /** Where a town's great landmark stands, as near its middle as the ports allow, and how high things go. */
  plan(site: CitySite): TownPlan {
    let p = this.plans.get(site);
    if (p) return p;
    const q = this.toCell(site.x, site.y, site.z), size = clamp(site.radius / 2600, 0.4, 1.35), tall = this.look({ face: 0, cx: 0, cy: 0, site }).tall;
    const taken = (x: number, y: number) => x < 1 || y < 1 || x > this.N - 2 || y > this.N - 2 || this.ports.has(this.key(q.face, x, y)) || this.ports.has(this.key(q.face, x - 1, y));
    let cx = q.cx, cy = q.cy;
    find: for (let ring = 0; ring < 4; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++)
      if (Math.max(Math.abs(i), Math.abs(j)) === ring && !taken(q.cx + i, q.cy + j) && !taken(q.cx + i, q.cy + j + 1)) { cx = q.cx + i; cy = q.cy + j; break find; }
    let peak = STYLE[this.style].peak * size * tall, land = clamp(peak * 1.55 + 45, 130, 640);
    if (site.dome) { peak = Math.min(peak, domeHeight(site) * 0.42); land = Math.min(land, domeHeight(site) * 0.7); }
    this.plans.set(site, (p = { face: q.face, cx, cy, size, tall, peak, land, garden: gardens(this.look({ face: 0, cx: 0, cy: 0, site }).green) }));
    return p;
  }

  /** Peoples' quarters and public buildings. */
  readonly zoning = new Zoning(this, (face, cx, cy, site) => {
    if (site) return this.plan(site);
    const h = cellHash(face + 8, cx >> 5, cy >> 5, this.N);
    return { cx: (cx >> 5) * DISTRICT + 8 + (h & 15), cy: (cy >> 5) * DISTRICT + 8 + ((h >>> 4) & 15) };
  }, (face, cx, cy) => this.sketch(face, cx, cy, this.centre(face, cx, cy, [0, 0, 0])));
  /** The town, or the district of a city world, that a block belongs to: what it is for, its quarters and public buildings. */
  scheme(o: { face: number; cx: number; cy: number; site: CitySite | null }): Scheme { return this.zoning.scheme(o.face, o.cx, o.cy, o.site); }
  private claimed(face: number, cx: number, cy: number, s: { kind: BlockKind; site: CitySite | null }): Zone | null { return s.kind === 'built' || (this.world && s.kind === 'landmark' && plotOn(this, face, cx, cy)) ? this.zoning.zone(face, cx, cy, s.site) : null; }

  private looks = new Map<number, CityLook>();
  private folks = new Map<number, CityLook>();
  /** The taste of the town a block belongs to, or of its district on a city world. */
  look(o: { face: number; cx: number; cy: number; site: CitySite | null; zone?: Zone | null }): CityLook {
    const ward = this.world && !folkOf(o) ? wardAt(this, o.face, o.cx, o.cy) : null; if (ward) return wardLook(this.taste(o), ward);
    return this.taste(o);
  }
  private taste(o: { face: number; cx: number; cy: number; site: CitySite | null; zone?: Zone | null }): CityLook {
    const folk = folkOf(o);
    if (folk) {
      // Same town, other people: their walls, their cloth, their lamps.
      const t = this.look({ face: o.face, cx: o.cx, cy: o.cy, site: o.site }), at = t.seed * 16 + PEOPLE_IDS.indexOf(folk), had = this.folks.get(at), P = PEOPLES[folk];
      if (had) return had;
      const l: CityLook = { ...t, walls: [...P.walls], cloth: [...P.cloth], neon: [...P.light], lively: Math.max(t.lively, 0.8) };
      this.folks.set(at, l);
      return l;
    }
    const k = o.site ? o.site.seed : cellHash(o.face + 120, o.cx >> 5, o.cy >> 5, this.N);
    let l = this.looks.get(k);
    if (!l) {
      l = cityLook(k, this.style);
      // The ground shader has to know how high a district builds, so there the hash alone decides.
      if (!o.site) { l.tall = 0.8 + 0.45 * byte(k, 24); l.green = byte(k, 16); const f = this.world && flavourOf(this, o.face, o.cx, o.cy); if (f) l = flavourLook(l, f); }
      this.looks.set(k, l);
    }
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
    if (!this.world) return false; const g = this.hub(face, cx, cy, 1).giants, s = shapeAt(this, face, cx, cy); return (s ? shaped(s, g, cx, cy) : g) > 0.3;
  }
  /** Nothing in a block stands higher than this, give or take a mast. Cheap. */
  skyline(face: number, cx: number, cy: number): number {
    const s = this.sketch(face, cx, cy, this.centre(face, cx, cy, [0, 0, 0]));
    return !s ? 0 : this.claimed(face, cx, cy, s)?.civic || s.kind === 'mega' || s.kind === 'landmark' ? 1e4 : s.kind === 'quarter' ? 8 : s.kind === 'built' ? s.H * 1.85 + 12 : 45;
  }

  /** Neighbourhoods run a few blocks each way, in staggered rows. 0 low to 1 high. Mirrored in the ground shader. */
  private ward(face: number, cx: number, cy: number): number {
    return byte(cellHash(face + 95, (cx + (cellHash(face + 94, cy >> 2, 0, 8) & 3)) >> 2, cy >> 2, 9), 0);
  }

  /** What sort of block stands at an address, without building it. Cheap: for maps and street names. */
  brief(face: number, cx: number, cy: number): { kind: BlockKind; ward: Ward; lawn: boolean; site: CitySite | null; zone: Zone | null } | null {
    if (cx < 0 || cy < 0 || cx >= this.N || cy >= this.N) return null;
    const s = this.sketch(face, cx, cy, this.centre(face, cx, cy, [0, 0, 0]));
    return s && { kind: s.kind, ...this.folk(s, this.look({ face, cx, cy, site: s.site })), site: s.site, zone: this.claimed(face, cx, cy, s) };
  }

  /** The landmark of a district stands at the foot of its giants. Mirrored in the ground shader. */
  private mark(face: number, cx: number, cy: number): boolean {
    const h = cellHash(face + 8, cx >> 5, cy >> 5, this.N);
    return cx === (cx >> 5) * DISTRICT + 8 + (h & 15) && cy === (cy >> 5) * DISTRICT + 8 + ((h >>> 4) & 15);
  }

  /** Everything the ground shader also knows about a block. Null outside any city. */
  private sketch(face: number, cx: number, cy: number, dir: Vec3): { kind: BlockKind; density: number; hub: number; r: number; w: number; H: number; site: CitySite | null } | null {
    const h = cellHash(face, cx, cy, this.N), r = byte(h, 0), w = this.ward(face, cx, cy), open = (h >>> 8) & 255;
    const P = STYLE[this.style];
    if (this.world) {
      const m = this.metro(dir), { giants, halo } = this.hub(face, cx, cy, m), q = shapeAt(this, face, cx, cy), hub = q ? shaped(q, giants, cx, cy) : giants, park = q ? q.park : P.park;
      const density = saturate(0.1 + 0.42 * m + 0.6 * halo * halo);
      let kind: BlockKind = this.worldPort(face, cx, cy) ? 'port' : this.worldPort(face, cx - 1, cy) ? 'quarter' : this.mark(face, cx, cy) ? 'landmark' : this.mark(face, cx, cy - 1) ? 'plaza' : hub > 0.3 && byte(h, 16) < 0.4 + hub * 0.6 ? 'mega' : open < park ? 'park' : open < park + 9 ? 'plaza' : 'built'; if ((kind === 'mega' || kind === 'plaza' || kind === 'park') && plotOn(this, face, cx, cy)) kind = 'built';
      const H = kind === 'landmark' ? 800 + 1300 * m * byte(cellHash(face + 8, cx >> 5, cy >> 5, this.N), 20) : kind === 'mega' ? Math.min(560 + (q ? GIANT.prime : GIANT.world) * Math.pow(hub, 1.2) * (0.5 + 0.5 * r), lidOn(this, face, cx, cy) * (0.72 + 0.28 * r)) : this.tall(density, r, w, h, null, 0.8 + 0.45 * byte(cellHash(face + 120, cx >> 5, cy >> 5, this.N), 24), q) + (q ? heaped(q, r, cx, cy) : 0);
      return { kind, density, hub, r, w, H, site: null };
    }
    const site = this.terrain.cityAt(dir[0], dir[1], dir[2]);
    if (!site) return null;
    const port = this.ports.has(this.key(face, cx, cy)), quarter = !port && this.ports.has(this.key(face, cx - 1, cy));
    const t = (Math.hypot(dir[0] - site.x, dir[1] - site.y, dir[2] - site.z) * this.R) / site.radius;
    const urban = 1 - smoothstep(0.7, 1, t * this.fray(face, cx, cy));
    if (!port && !quarter && urban < 0.22 + 0.66 * r) return null;
    const p = this.plan(site), at = p.face === face && p.cx === cx, density = saturate(1 - t);
    const kind: BlockKind = port ? 'port' : quarter ? 'quarter' : at && p.cy === cy ? 'landmark' : at && p.cy === cy - 1 ? 'plaza' : open < P.park ? 'park' : open < P.park + 9 ? 'plaza' : 'built';
    return { kind, density, hub: 0, r, w, H: kind === 'landmark' ? p.land : this.tall(density, r, w, h, site, p.tall), site };
  }

  /** Towns grow a neighbourhood at a time, so their outline is ragged. Mirrored in the ground shader. */
  private fray(face: number, cx: number, cy: number): number {
    return 1 + 0.6 * byte(cellHash(face + 90, cx >> 3, cy >> 3, 5), 0) * byte(cellHash(face + 91, cx >> 2, cy >> 2, 6), 0) + 0.24 * byte(cellHash(face + 92, cx >> 1, cy >> 1, 7), 0);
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

  /** Whether the old quarter fits between the pavements of a block, whichever way round. */
  private roomy(face: number, cx: number, cy: number): boolean {
    const N = this.N, u = ((cx + 0.5) * 2) / N - 1, v = ((cy + 0.5) * 2) / N - 1, k = 1 / N, side = (i: number) => roadHalf(i) + walkWidth(i), wide = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * this.R;
    const x = (wide(faceDir(face, u - k, v, [0, 0, 0]), faceDir(face, u + k, v, [0, 0, 0])) - side(cx) - side(cx + 1)) / 2, z = (wide(faceDir(face, u, v - k, [0, 0, 0]), faceDir(face, u, v + k, [0, 0, 0])) - side(cy) - side(cy + 1)) / 2;
    return Math.min(x, z) > QUARTER[1] && Math.max(x, z) > QUARTER[0];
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
      // The old quarter goes on the next block, and near the corners of the grid some are too narrow for it.
      if (i < 34 && !this.roomy(q.face, cx + 1, cy)) continue;
      this.ports.set(k, c);
      made++;
    }
    if (!made && spare) this.ports.set(spare.k, c);
  }

  /** Blocks of quarters and public buildings lately asked for. They are a few milliseconds each, and the houses, the street, the traffic and whoever lives there all ask. */
  private kept = new Map<number, Block>();
  /** The block at a grid address, fully worked out. Ordinary ones are not cached: renderers build whole tiles at once. */
  block(face: number, cx: number, cy: number): Block | null {
    if (cx < 0 || cy < 0 || cx >= this.N || cy >= this.N) return null;
    const id = this.key(face, cx, cy), had = this.kept.get(id);
    if (had) { this.kept.delete(id); this.kept.set(id, had); return had; }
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
    const o: Block = { key: this.key(face, cx, cy), face, cx, cy, kind: s.kind, ...this.folk(s, this.look({ face, cx, cy, site: s.site })), density: s.density, dir, eu, ev, lu, lv, lot, ground, vols: [], slab: null, site: s.site, zone: this.claimed(face, cx, cy, s) };
    if (o.zone) o.scheme = this.scheme(o);
    if (this.world) { const q = plotOn(this, face, cx, cy); if (q) o.plot = q; }
    const host = s.kind === 'port' || s.kind === 'quarter' ? null : this.zoning.host(face, cx, cy, s.site);
    if (host) { o.host = host; o.kin = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).map(([i, j]) => { const b = this.brief(face, cx + i, cy + j); return !!b && b.kind !== 'port' && b.kind !== 'quarter' && this.zoning.host(face, cx + i, cy + j, b.site) === host; }); }
    // Only asked for close by: a town's whole railway has to be planned to know.
    let kept: Block['clear'] | null = null; Object.defineProperty(o, 'clear', { configurable: true, get: () => (kept === null ? (kept = clearings(this, o)) : kept) });
    const rng = new Rng(cellHash(face + 40, cx, cy, N));
    if (s.kind === 'port') this.port(o, rng);
    else if (s.kind !== 'park' && s.kind !== 'quarter') {
      const own = this.look(o), T = { style: own.hands ? rng.pick(own.hands) : this.style, look: own, H: s.H * (own.lift ?? 1), world: this.world, prime: isPrime(this) };
      const z = o.zone;
      if (o.plot?.def.form) { o.plot.def.form(o, rng, T); for (const v of o.vols) v.bare ??= true; }
      else if (z?.civic && z.civic !== 'heart' && z.civic !== 'plot') civicForm(z.civic, o.scheme!).build(o, rng, T, o.scheme!);
      else if (z?.enclave) FORMS[z.enclave.people][z.civic ? 'heart' : 'block'](o, rng, T, z.enclave);
      else if ((s.kind === 'mega' && this.world && giant(o, rng, T, partOf(this, face, cx, cy))) || (s.kind === 'built' && isPrime(this) && fabric(o, rng, T, partOf(this, face, cx, cy)!))) { /* Done. */ }
      else ({ mega, plaza, built: build, landmark })[s.kind](o, rng, T);
    }
    const hit = this.wrecks.size ? this.wrecks.get(o.key) : undefined;
    if (hit) ruin(o, hit, this.now);
    // Sorted so that a column can be climbed bottom up.
    o.vols.sort((p, q) => p.b - q.b);
    if (o.zone && !hit) { if (this.kept.size >= KEPT) this.kept.delete(this.kept.keys().next().value!); this.kept.set(id, o); }
    return o;
  }

  /** Buildings that have been hit, by block, and seconds of play, which mends them. */
  readonly wrecks = new Map<number, Wreck[]>();
  now = 0;
  /** Goes up whenever a building changes. */
  /** The one way a building is changed. Later blows to the same one add to the first. */
  wreck(w: Wreck): Wreck {
    const l = this.wrecks.get(w.k) ?? [], i = l.findIndex((q) => q.s === w.s && (q.x === w.x || Math.hypot(q.x - w.x, q.z - w.z) < 60)), out = i < 0 ? w : merge(l[i]!, w);
    this.wrecks.set(w.k, i < 0 ? [...l, out] : l.map((q, j) => (j === i ? out : q)));
    this.refresh(w.k);
    return out;
  }

  /** Time has changed something in a block: work it out again when next asked. */
  refresh(k: number) { this.kept.delete(k); this.cache.delete(k); this.lastKey = -1; this.last = null; this.version++; }

  private solidity = new WeakMap<Block, readonly Vol[]>();
  /** Everything in a block that a ship can fly into: its buildings, and streets in the air to the next. */
  solid(o: Block): readonly Vol[] {
    if (o.kind !== 'mega') return o.vols;
    let l = this.solidity.get(o);
    if (!l) this.solidity.set(o, (l = [...o.vols, ...this.spans(o)]));
    return l;
  }
  /** Streets in the air between neighbouring giants. `tone` picks a colour. */
  spans(o: Block): (Vol & { tone: number })[] {
    const r = new Rng(o.key ^ 0xb21d), out: (Vol & { tone: number })[] = [];
    for (const side of [0, 1]) {
      if (!this.maybeGiant(o.face, o.cx + (side ? 0 : 1), o.cy + (side ? 1 : 0)) || !r.chance(0.6)) continue;
      const p = this.block(o.face, o.cx + (side ? 0 : 1), o.cy + (side ? 1 : 0));
      if (p?.kind !== 'mega') continue;
      const top = (b: Block) => Math.max(...b.vols.filter((v) => v.hx > 20).map((v) => v.t)), low = Math.min(top(o), top(p)), len = (side ? o.lv : o.lu) / 2, n = r.int(1, 3);
      for (let i = 0; i < n; i++) {
        const h = low * r.range(0.12, 0.55), w = r.range(5, 11), a = side ? w : len * 0.8, b = side ? len * 0.8 : w, tone = r.next(), x = side ? 0 : len, z = side ? len : 0;
        out.push({ x, z, hx: a, hz: b, b: h, t: h + 11, n: 4, taper: 1, skin: Skin.Ribbon, seed: r.seed(), tone }, { x, z, hx: a * 0.5, hz: b * 0.5, b: h - 7, t: h, n: 4, taper: 2, skin: Skin.Metal, seed: r.seed(), tone: -1 });
      }
    }
    return out;
  }

  /** What sort of neighbourhood a block is in. */
  private folk(s: { density: number; w: number; H: number; site: CitySite | null }, look: CityLook): { ward: Ward; lawn: boolean } {
    if (s.density + 0.35 * s.w < (s.site ? 0.42 : 0.15)) return { ward: 'suburb', lawn: true };
    if (s.site ? heart(s.density) > 0.3 || s.H > 95 : s.density > 0.62) return { ward: 'core', lawn: false };
    if (s.w < gardens(look.green)) return { ward: 'garden', lawn: true };
    let ward = WARDS[look.temper].find(([m]) => s.w <= m)![1];
    // Nobody keeps a foundry on the main square, or a hut in the shadow of towers.
    if (ward === 'works' && s.density > 0.6) ward = 'market';
    if ((ward === 'old' || ward === 'works') && s.H > 60) ward = 'mid';
    return { ward, lawn: false };
  }

  /** Usual roof height of a block: low streets, a steep middle, a lesser cluster here and there. The ground shader paints the same. */
  private tall(density: number, r: number, w: number, h: number, site: CitySite | null, bend: number, q: Shape | null = null): number {
    const P = STYLE[this.style], own = 0.55 + 0.9 * r, solo = byte(h, 16) > SOLO, even = q?.even ?? 0;
    if (!site) return Math.max(5, lerp(P.world[0], P.world[1], Math.pow(density, 1.7)) * lerp(own * (0.6 + 0.8 * w), 1, even) * bend * (q?.tall ?? 1) * (solo && even < 0.5 ? 2.4 : 1));
    const p = this.plan(site), [lo, hi] = P.town, c = heart(density), t = byte(h, 24);
    let H = lerp(lo, lo + (hi - lo) * p.size * p.tall, Math.pow(density, 1.4)) * own * (0.6 + 0.8 * w) * (solo ? 1.9 : 1);
    H += p.peak * (c * c * (0.12 + 0.88 * t * t) + (w > 0.88 ? 0.42 * t * smoothstep(0.18, 0.4, density) * (1 - c) : 0));
    if (site.dome) H = Math.min(H, domeHeight(site) * 0.5 * Math.sqrt(density));
    return Math.max(5, H);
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
    const add = (x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) => {
      if (hx > 0.3 && hz > 0.3 && t > b) o.vols.push({ x, z, hx, hz, b, t, n, taper, skin, seed: rng.seed() });
    };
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
        add(-5.5, s * (hz - 4.5), 3, 3, 0, t + 5.4, 20, 0.97, Skin.Metal); if (this.world) o.vols[o.vols.length - 1]!.hue = TANK[(o.cx + 3 * o.cy) & 3]!;
        add(2.5, s * (hz - 4), 3.2, 1.3, 0, t + 2.6, 4, 1, Skin.Industrial);
        if (rng.chance(0.6)) add(2.5 + rng.range(-0.4, 0.4), s * (hz - 4), 3.2, 1.3, t + 2.6, t + 5.2, 4, 1, Skin.Industrial);
      }
    }
  }

  /** Planet-local unit direction of a spot in a block. */
  at(o: Pick<Block, 'face' | 'cx' | 'cy' | 'lu' | 'lv'>, x: number, z: number, out: Vec3): Vec3 {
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
      if (v.b > Math.max(top, 0) + 0.6 || v.t <= top || v.skin === Skin.Water) continue;
      const odd = v.a || v.lean ? inVol(v, px, pz, v.t, skew) : null, g = odd ? reach(v, v.x + odd[0], v.z + odd[1]) : reach(v, px, pz);
      if (g > 1) continue;
      const q = v.n === RIDGE ? (v.hx > v.hz ? Math.abs(odd ? odd[1] : pz - v.z) / v.hz : Math.abs(odd ? odd[0] : px - v.x) / v.hx) : g, h = v.taper >= 1 || q <= v.taper ? v.t : v.b + ((1 - q) / (1 - v.taper)) * (v.t - v.b);
      if (h > top) top = h;
    }
    if (o.ruins) for (const q of o.ruins) if (q.heaps.length) {
      const h = heapsAt(q.heaps, px, pz);
      if (h > 0.02) top = Math.max(top, h + this.terrain.height(x, y, z) - o.ground);
    }
    return top + o.ground;
  }

  private solids = new WeakMap<Block, (Solid & { b: number })[]>();
  /** What stands about in a block, with the ground under each thing counted in. */
  private furniture(o: Block) {
    let l = this.solids.get(o);
    if (!l) {
      const d: Vec3 = [0, 0, 0];
      l = o.kind === 'port' || o.kind === 'quarter' ? [] : streetSolids(o, this.look(o), this.style).map((f) => { this.at(o, f.x, f.z, d); const b = Math.max(this.terrain.height(d[0], d[1], d[2]) - o.ground, floorAt(o, f.x, f.z)); return { ...f, b: b - 0.3, t: b + f.t }; });
      this.solids.set(o, l);
    }
    return l;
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
        // Leaves on a bough are pushed aside, not walked into.
        if (v.t <= y + 0.6 || v.b > y + 2.2 || (v.skin === Skin.Crown && v.b > 0.5)) continue;
        const k = v.taper === 1 ? 0 : saturate((y + 1 - v.b) / (v.t - v.b));
        const hx = v.hx * taperX(v, k), hz = v.hz * taperZ(v, k), sides = v.n === RIDGE ? 4 : v.n, odd = v.a || v.lean ? inVol(v, px, pz, Math.max(0, y), skew) : null, dx = odd ? odd[0] : px - v.x, dz = odd ? odd[1] : pz - v.z;
        if (Math.abs(dx) > hx * 1.2 + radius || Math.abs(dz) > hz * 1.2 + radius) continue;
        // The nearest side that still has the circle behind it.
        let best = Infinity, nx = 0, nz = 0;
        if (v.n > 8) {
          const l = Math.hypot(dx, dz) || 1e-6, e = 1 / Math.hypot(dx / l / hx, dz / l / hz);
          best = e + radius - l;
          nx = dx / l;
          nz = dz / l;
        } else for (let i = 0; i < sides; i++) {
          const a = (i / sides) * 6.283185307, c = Math.cos(a) / hx, s = Math.sin(a) / hz, m = Math.hypot(c, s);
          const d = (1 - dx * c - dz * s) / m + radius;
          if (d < best) { best = d; nx = c / m; nz = s / m; }
        }
        if (best <= 0) continue;
        if (v.a) { const c = Math.cos(v.a), s = Math.sin(v.a), n = nx; nx = n * c - nz * s; nz = n * s + nz * c; }
        px += nx * (best + 0.002);
        pz += nz * (best + 0.002);
        hit = moved = true;
      }
      // Stalls, kiosks, fountains: out through the nearest side.
      for (const f of this.furniture(o)) {
        if (f.t <= y + 0.5 || f.b > y + 2.2) continue;
        const dx = px - f.x, dz = pz - f.z, ex = f.hx + radius - Math.abs(dx), ez = f.hz + radius - Math.abs(dz);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) px += (dx < 0 ? -1 : 1) * (ex + 0.002); else pz += (dz < 0 ? -1 : 1) * (ez + 0.002);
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

  /** How big a block is, and enough else for `at`, without raising anything on it. */
  extent(face: number, cx: number, cy: number): Pick<Block, 'face' | 'cx' | 'cy' | 'lu' | 'lv'> | null {
    if (!this.brief(face, cx, cy)) return null;
    const N = this.N, u = ((cx + 0.5) * 2) / N - 1, v = ((cy + 0.5) * 2) / N - 1, k = 1 / N, a = faceDir(face, u - k, v, [0, 0, 0]), b = faceDir(face, u + k, v, [0, 0, 0]), c = faceDir(face, u, v - k, [0, 0, 0]), e = faceDir(face, u, v + k, [0, 0, 0]);
    return { face, cx, cy, lu: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * this.R, lv: Math.hypot(e[0] - c[0], e[1] - c[1], e[2] - c[2]) * this.R };
  }

  /** What is in `cache`, in volumes: a quarter's block is a hundred kilobytes and more. */
  private held = 0;
  /** The same, kept for a while. */
  fetch(face: number, cx: number, cy: number): Block | null {
    const k = this.key(face, cx, cy);
    let b = this.cache.get(k);
    if (b === undefined) {
      if (this.cache.size > 900 || this.held > 40_000) { this.cache.clear(); this.held = 0; }
      this.cache.set(k, (b = this.block(face, cx, cy))); if (b) this.held += b.vols.length;
    }
    return b;
  }

  /** Every block that comes within `reach` metres of a point. */
  around(x: number, y: number, z: number, reach: number, fn: (o: Block) => void) {
    if (this.empty) return;
    const l = Math.sqrt(x * x + y * y + z * z), c = this.toCell(x / l, y / l, z / l), u = c.u - c.cx, v = c.v - c.cy, here = this.fetch(c.face, c.cx, c.cy), a = reach / (here?.lu ?? 150), b = reach / (here?.lv ?? 150), { face, cx, cy } = c;
    for (let i = u < a ? -1 : 0; i <= (1 - u < a ? 1 : 0); i++) for (let j = v < b ? -1 : 0; j <= (1 - v < b ? 1 : 0); j++) {
      if (cx + i < 0 || cy + j < 0 || cx + i >= this.N || cy + j >= this.N) continue;
      const o = i || j ? this.fetch(face, cx + i, cy + j) : here;
      if (o) fn(o);
    }
  }

  /** The blocks a town's ports stand on: face, across, up. */
  docks(site: CitySite): [number, number, number][] { return [...this.ports].filter(([, c]) => c === site).map(([k]) => [Math.floor(k / 67108864), Math.floor(k / 8192) % 8192, k % 8192]); }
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

const skew: [number, number] = [0, 0];
/** Position inside a prism's base as a fraction of the way to its wall. */
function reach(v: Vol, px: number, pz: number): number {
  const x = Math.abs(px - v.x) / v.hx, z = Math.abs(pz - v.z) / v.hz;
  if (v.n === 4 || v.n === RIDGE) return Math.max(x, z);
  if (v.n === 6) return Math.max(x, x * 0.5 + z * S60);
  if (v.n === 8) return Math.max(x, z, (x + z) * Math.SQRT1_2);
  return Math.sqrt(x * x + z * z);
}

// ---------------------------------------------------------------------------------------------

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = 1 / Math.hypot(a[0], a[1], a[2]);
  return [a[0] * l, a[1] * l, a[2] * l];
};
const tangent = (u: Vec3): Vec3 => unit(cross(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u));
