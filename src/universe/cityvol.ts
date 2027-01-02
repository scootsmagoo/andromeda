import type { PlotAt } from './capital';
import type { Clear } from './transit';
import type { Rgb, Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import type { CitySite } from './terrain';
import type { Enclave, Scheme, Zone } from './zoning';
import type { Heap, Wreck } from './wreck';

/** What a surface is made of. The city material draws each its own way. */
export const Skin = { Punched: 0, Ribbon: 1, Curtain: 2, Industrial: 3, Crystal: 4, Solid: 5, Green: 6, Lamp: 7, Pad: 8, Sign: 9, Terrace: 10, Metal: 11,
  /** Row of shop fronts, brickwork with windows, striped cloth, planks, still water, big lit picture, clipped hedge. */
  Shop: 12, Brick: 13, Cloth: 14, Wood: 15, Water: 16, Board: 17, Hedge: 18,
  /** What the peoples build with (render/cityfolk.ts), from 20 up. Nothing of the town's own is hung on these. Scale tiles, reeds, glazed tile, plaster with tile let in, carved stone, timber and screens, a wall of roosts, paving. */
  Scales: 20, Thatch: 21, Glaze: 22, Tiled: 23, Carved: 24, Lattice: 25, Roost: 26, Flags: 27,
  /** Dressed stone in just the colour it is given, on top as well, floodlit after dark; black glass with light running in its seams; a front made of moving lamps: render/civic/skins.ts. */ Stone: 30, Slab: 31, Show: 32,
  /** And what others of them do, drawn by render/kinskin.ts: mushroom cap, comb, living wood, one stacked cabin, a lamp in their own colours, mushroom stalk, treetop. */
  Cap: 40, Comb: 41, Bark: 42, Cabin: 43, Glow: 44, Stem: 45, Crown: 46, /** Ground of their yards. */ Yard: 47 } as const;
export type SkinId = (typeof Skin)[keyof typeof Skin];

/** Number of sides that means a gabled roof. */
export const RIDGE = 5;
/** Share of its widths a prism keeps `f` of the way up. */
export const taperX = (v: Vol, f: number) => (v.n === RIDGE && v.hx > v.hz ? 1 : 1 + (v.taper - 1) * f), taperZ = (v: Vol, f: number) => (v.n === RIDGE && v.hx <= v.hz ? 1 : 1 + (v.taper - 1) * f);

/** A spot in the axes a prism stands in, measured from its middle at a height. Two numbers, written over each time. */
export const inVol = (v: Vol, x: number, z: number, y: number, out: [number, number]): [number, number] => { let dx = x - v.x, dz = z - v.z; if (v.lean) { dx -= v.lean[0] * y; dz -= v.lean[1] * y; } if (v.a) { const c = Math.cos(v.a), s = Math.sin(v.a); out[0] = dx * c + dz * s; out[1] = dz * c - dx * s; } else { out[0] = dx; out[1] = dz; } return out; };
/** Which way its two sides point, if not along the streets: unit vectors in the axes `eu` and `ev` are in, at a right angle to each other and to the way up it stands. */
export function sidesOf(v: Vol, eu: ArrayLike<number>, ev: ArrayLike<number>, up: ArrayLike<number>, X: number[], Z: number[]) {
  const c = Math.cos(v.a ?? 0), s = Math.sin(v.a ?? 0), [lx, lz] = v.lean ?? NO, p = lx * c + lz * s, q = lz * c - lx * s, n = 1 / Math.hypot(1, p), m = 1 / (Math.hypot(1, p) * Math.hypot(1, p, q));
  for (let i = 0; i < 3; i++) { const a = eu[i]! * c + ev[i]! * s, b = ev[i]! * c - eu[i]! * s, u = up[i]!; X[i] = (a - u * p) * n; Z[i] = (b * (1 + p * p) - a * p * q - u * q) * m; }
}
const NO = [0, 0] as const;

/** An upright prism in block coordinates: metres along the block's own two street directions, from its centre. */
export interface Vol {
  x: number; z: number;
  /** Half extents: centre to the middle of a side. */
  hx: number; hz: number;
  /** Bottom and roof above the block's ground level. */
  b: number; t: number;
  /** Sides: 4, 6, 8, or 20 for round. RIDGE is a box whose taper closes only its narrow way, as a gabled roof does. */
  n: number;
  /** Width at the top over width at the bottom. */
  taper: number;
  skin: SkinId;
  /** The parts of one building share a seed, and with it their colour and storey height. */
  seed: number;
  /** Its own colour, whatever the town's taste (a lamp's may go over 1); and nothing hung on it, for public buildings that see to themselves. */
  hue?: Rgb; bare?: boolean;
  /** Turned about its own middle, radians: its first side then runs along (cos, sin) of the two streets. And how far over it leans, metres sideways a metre up, along the streets. Nearly nothing does: only what was there before the grid. */
  a?: number; lean?: readonly [number, number];
  /** The rest of it, when only what is below `t` still stands. */
  whole?: Vol;
  /** Part of a wrecked building, or of one going up again: drawn by render/wreckage.ts, not with the block. */
  wreck?: boolean; site?: boolean;
}
export type BlockKind = 'built' | 'mega' | 'park' | 'plaza' | 'port' | 'quarter' | 'landmark';
/** Neighbourhoods, a few blocks each: what goes on there decides what gets built. */
export type Ward = 'core' | 'mid' | 'market' | 'old' | 'works' | 'garden' | 'suburb';
export interface Block {
  key: number; face: number; cx: number; cy: number;
  kind: BlockKind;
  ward: Ward; /** On Venar Prime, what this block is given over to: universe/capital. */ plot?: PlotAt;
  /** Grass rather than paving between the houses. */
  lawn: boolean;
  /** 0 outskirts to 1 heart. */
  density: number;
  dir: Vec3;
  /** Unit street directions at the centre and the block's size along them. Not quite square near cube corners. */
  eu: Vec3; ev: Vec3; lu: number; lv: number;
  /** Open ground inside the pavements: x0, x1, z0, z1. */
  lot: [number, number, number, number];
  /** Room taken at the edges by stations: transit.ts. */
  clear?: Clear[];
  ground: number;
  vols: Vol[];
  /** Raised deck with sloping sides, for ports. */
  slab: { hx: number; hz: number; t: number; qx: number; qz: number } | null;
  site: CitySite | null;
  /** What the block has been claimed for, if anything: zoning.ts. */
  zone: Zone | null;
  /** The town it belongs to, if it was claimed. */
  scheme?: Scheme;
  /** The quarter whose outline it lies in, whoever built it, and whether what is across the street to -x, +x, -z and +z does too: gates are held up from both sides. */ host?: Enclave; kin?: boolean[];
  /** Prisms as they were before anything happened to them, and what did. */
  intact?: Vol[];
  ruins?: Ruin[];
}

/** One wrecked building: its prisms as they were, how high each still stands, what the builders brought, and the rubble. `phase` is 0 fresh, 1 going up again. */
export interface Ruin { w: Wreck; was: Vol[]; still: number[]; extra: Vol[]; heaps: Heap[]; phase: number }

/** Puts prisms into a block. `next` starts another building. */
export class Pen {
  private seed: number;
  /** Colour of everything put down from now on, if not the town's. */
  hue: Rgb | undefined;
  constructor(private o: Block, readonly r: Rng) { this.seed = r.seed(); }
  next() { this.seed = this.r.seed(); }
  add(x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) {
    if (hx > 0.05 && hz > 0.05 && t > b) this.o.vols.push({ x, z, hx, hz, b, t, n, taper, skin, seed: this.seed, ...(this.hue && { hue: this.hue }) });
  }
  box(x: number, z: number, hx: number, hz: number, b: number, t: number, skin: SkinId, taper = 1) { this.add(x, z, hx, hz, b, t, 4, taper, skin); }
  /** Gabled roof: its ridge runs the longer way. */
  ridge(x: number, z: number, hx: number, hz: number, b: number, t: number, skin: SkinId, taper = 0.02) { this.add(x, z, hx, hz, b, t, RIDGE, taper, skin); }
  drum(x: number, z: number, r: number, b: number, t: number, skin: SkinId, taper = 1, n = 20) { this.add(x, z, r, r, b, t, n, taper, skin); }
  /** A round roof in slices, each a cone cut short. Returns its top. */
  dome(x: number, z: number, r: number, b: number, skin: SkinId, squash = 1, slices = 3, n = 20): number {
    for (let i = 0; i < slices; i++) {
      const a = (i / slices) * 1.46, c = ((i + 1) / slices) * 1.46;
      this.drum(x, z, r * Math.cos(a), b + r * squash * Math.sin(a), b + r * squash * Math.sin(c), skin, Math.cos(c) / Math.cos(a), n);
    }
    return b + r * squash * 0.994;
  }
  mast(x: number, z: number, w: number, b: number, t: number) { this.drum(x, z, w, b, t, Skin.Metal, 0.2, 8); }
}
