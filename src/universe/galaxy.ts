import { blackbody, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { starName } from './names';
import type { StarKind, StarRef } from './types';

/**
 * The Andromeda galaxy (M31) as a density field plus a deterministic star catalogue.
 * Space is cut into 10 ly sectors; a sector's stars come from a hash of its coordinates,
 * so nothing is stored and every star keeps its address forever.
 *
 * render/shaders/galaxy.ts mirrors the density field on the GPU. Keep the constants in step.
 */
export const GALAXY_SEED = 0x4d3331; // "M31"
export const SECTOR = 10;
export const GALAXY_RADIUS = 80_000;
export const MAX_PER_SECTOR = 40;

/** Spiral arm strength, 0 to 1. r in kly. Two tightly wound trailing arms. */
export function armStrength(r: number, theta: number): number {
  const phase = 2 * (theta - Math.log(Math.max(r, 0.5) / 5) * 5.2);
  return Math.pow(0.5 + 0.5 * Math.cos(phase), 2.2);
}

/** Stars per cubic light year. */
export function starDensity(x: number, y: number, z: number): number {
  const X = x / 1000, Y = y / 1000, Z = z / 1000;
  const r = Math.hypot(X, Z);
  if (r > 82) return 0;
  const arm = armStrength(r, Math.atan2(Z, X));
  const edge = 1 - smoothstep(66, 82, r);
  const ring = Math.exp(-(((r - 33) / 6) ** 2));
  const disc = 0.024 * Math.exp(-r / 18) * (0.55 + 0.9 * arm + 0.6 * ring) * Math.exp(-Math.abs(Y) / 0.65);
  const b = Math.sqrt(X * X + Z * Z + (Y / 0.65) ** 2);
  const bulge = 0.5 * Math.exp(-b / 1.7);
  return (disc + bulge) * edge;
}

const KINDS: readonly (readonly [StarKind, number])[] = [
  ['M', 34], ['K', 22], ['G', 17], ['F', 11], ['A', 6], ['B', 2.4], ['O', 0.6],
  ['giant', 3.5], ['whitedwarf', 2.2], ['neutron', 0.8], ['blackhole', 0.5],
];
const TEMP: Record<StarKind, [number, number]> = {
  O: [30000, 40000], B: [11000, 26000], A: [7600, 9900], F: [6100, 7400], G: [5300, 6000], K: [3900, 5200], M: [2700, 3800],
  giant: [3200, 4900], whitedwarf: [9000, 24000], neutron: [40000, 40000], blackhole: [6000, 6000],
};
const LUM: Record<StarKind, [number, number]> = {
  O: [40000, 200000], B: [200, 8000], A: [6, 30], F: [1.6, 5], G: [0.6, 1.5], K: [0.12, 0.55], M: [0.01, 0.08],
  giant: [90, 900], whitedwarf: [0.01, 0.08], neutron: [0.05, 0.2], blackhole: [0.3, 1.2],
};

function makeStar(sx: number, sy: number, sz: number, n: number): StarRef { return starWithin(sx, sy, sz, n, null, 0)!; }
/** The star, or nothing if it is further than the root of `r2` from `near`: where it is comes first, and the rest costs more. */
function starWithin(sx: number, sy: number, sz: number, n: number, near: Vec3 | null, r2: number): StarRef | null {
  const seed = hash32(GALAXY_SEED, sx, sy, sz, n);
  const rng = new Rng(seed);
  const pos: Vec3 = [(sx + rng.next()) * SECTOR, (sy + rng.next()) * SECTOR, (sz + rng.next()) * SECTOR];
  if (near && distSq(pos, near) > r2) return null;
  const kind = rng.weighted(KINDS);
  const [t0, t1] = TEMP[kind];
  const [l0, l1] = LUM[kind];
  const temp = rng.range(t0, t1);
  const lum = l0 * Math.pow(l1 / l0, rng.next());
  return { sx, sy, sz, n, pos, kind, temp, lum, color: blackbody(temp), seed, name: starName(seed) };
}

/** M31*, the supermassive black hole at the heart of the galaxy. Its address is fixed. */
export const CORE_STAR: StarRef = {
  sx: 0, sy: 0, sz: 0, n: 0, pos: [0, 0, 0], kind: 'blackhole', temp: 7000, lum: 6,
  color: blackbody(7000), seed: hash32(GALAXY_SEED, 0), name: 'M31*',
};

export function sectorCount(sx: number, sy: number, sz: number): number {
  const c = SECTOR / 2;
  const d = starDensity(sx * SECTOR + c, sy * SECTOR + c, sz * SECTOR + c) * SECTOR ** 3;
  const rng = new Rng(hash32(GALAXY_SEED, sx, sy, sz, -7));
  return Math.min(MAX_PER_SECTOR, Math.floor(d + rng.next()));
}

export function getStar(sx: number, sy: number, sz: number, n: number): StarRef | null {
  if (sx === 0 && sy === 0 && sz === 0 && n === 0) return CORE_STAR;
  if (![sx, sy, sz, n].every(Number.isInteger) || n < 0 || n >= sectorCount(sx, sy, sz)) return null;
  return makeStar(sx, sy, sz, n);
}

/** How far `v` is from the nearest side of slab `i`, nothing if it is in it. A hair less, to be on the safe side of rounding. */
const gap = (v: number, i: number) => Math.max(0, i * SECTOR - v - 1e-6, v - (i + 1) * SECTOR - 1e-6);
export function starsNear(p: Vec3, radius: number, limit = Infinity): StarRef[] {
  const out: StarRef[] = [];
  const lo = p.map((v) => Math.floor((v - radius) / SECTOR));
  const hi = p.map((v) => Math.floor((v + radius) / SECTOR));
  const r2 = radius * radius;
  for (let x = lo[0]!; x <= hi[0]!; x++)
    for (let y = lo[1]!; y <= hi[1]!; y++)
      for (let z = lo[2]!; z <= hi[2]!; z++) {
        // A corner of the box that the sphere never reaches holds nothing worth counting.
        const ex = gap(p[0], x), ey = gap(p[1], y), ez = gap(p[2], z);
        if (ex * ex + ey * ey + ez * ez > r2) continue;
        const count = sectorCount(x, y, z);
        for (let n = 0; n < count; n++) {
          if (x === 0 && y === 0 && z === 0 && n === 0) { if (distSq(CORE_STAR.pos, p) <= r2) out.push(CORE_STAR); continue; }
          const s = starWithin(x, y, z, n, p, r2);
          if (s) out.push(s);
        }
      }
  if (out.length > limit) {
    out.sort((a, b) => distSq(a.pos, p) - distSq(b.pos, p));
    out.length = limit;
  }
  return out;
}

const distSq = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const distLy = (a: Vec3, b: Vec3) => Math.sqrt(distSq(a, b));

/** A search radius that finds a comfortable number of stars whatever the local density. */
export function comfortableRadius(p: Vec3, target = 260): number {
  const d = Math.max(starDensity(p[0], p[1], p[2]), 1e-6);
  return Math.min(90, Math.max(12, Math.cbrt((target * 3) / (4 * Math.PI * d))));
}

// Addresses: four base-36 groups. Offsets keep every group positive.
const OFF = 10_000;
export function encodeAddress(s: Pick<StarRef, 'sx' | 'sy' | 'sz' | 'n'>): string {
  const f = (v: number) => v.toString(36).toUpperCase().padStart(3, '0');
  return `${f(s.sx + OFF)}-${f(s.sy + OFF)}-${f(s.sz + OFF)}-${s.n.toString(36).toUpperCase()}`;
}
export function decodeAddress(text: string): StarRef | null {
  const m = /^\s*([0-9a-z]{3})-([0-9a-z]{3})-([0-9a-z]{3})-([0-9a-z]{1,2})\s*$/i.exec(text);
  if (!m) return null;
  return getStar(parseInt(m[1]!, 36) - OFF, parseInt(m[2]!, 36) - OFF, parseInt(m[3]!, 36) - OFF, parseInt(m[4]!, 36));
}

export interface Region { name: string; pos: Vec3; blurb: string }
/** Real features of M31, placed where they fit this model of it. */
export const REGIONS: Region[] = [
  { name: 'Galactic core', pos: [0, 0, 0], blurb: 'Old gold stars packed around M31*' },
  { name: 'Ring of Fire', pos: [-20_500, 0, 25_800], blurb: 'A 33,000 ly ring of newborn stars' },
  { name: 'NGC 206', pos: [38_000, 40, 12_000], blurb: 'The brightest star cloud in Andromeda' },
  { name: 'Outer Rim', pos: [-52_000, 0, -39_000], blurb: 'Sparse, dark, far from anything' },
];

export function regionName(p: Vec3): string {
  const r = Math.hypot(p[0], p[2]) / 1000;
  if (r < 6) return 'Galactic core';
  const arm = armStrength(r, Math.atan2(p[2], p[0]));
  if (Math.abs(p[1]) > 1500) return 'Galactic halo';
  if (r > 62) return 'Outer Rim';
  if (Math.abs(r - 33) < 6) return arm > 0.4 ? 'Ring of Fire' : 'Ring of Fire, inner gap';
  return saturate(arm) > 0.4 ? (r > 40 ? 'Outer spiral arm' : 'Inner spiral arm') : 'Interarm gulf';
}
