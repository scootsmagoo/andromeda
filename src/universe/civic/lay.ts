import { hex, type Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { HullStyle } from '../civ';
import type { Taste } from '../cityforms';
import { Pen, Skin, type Block, type SkinId } from '../cityvol';
import type { FitKind, Plan } from '../streetplan';

/** What the public buildings of raiser's six purposes are laid out with. All of them face +z of their block and are measured from the middle of its lot. */

/** Where a main door is, block metres: `a` as for a `Fit`, so somebody coming out looks along (-sin a, cos a). `y` is the sill over the block's ground. */
export interface Door { x: number; z: number; a: number; y: number }
export type Doors = Record<'great' | 'lesser', (o: Block) => Door>;
/** Small things for the streets of a town with this purpose: kind, half sizes, height, whether it stops anybody, how usual. */
export interface StreetFit { k: `x:${string}`; hx: number; hz: number; t: number; solid: boolean; weight: number }

const c = hex;
/** The same building is another building when somebody else puts it up. */
export interface Dress { stone: Rgb; pale: Rgb; dark: Rgb; metal: Rgb; roof: Rgb; accent: Rgb; glow: Rgb; wall: SkinId; hall: SkinId; glass: SkinId; dome: SkinId; post: SkinId }
export const DRESS: Record<HullStyle, Dress> = {
  brass: { stone: c('#cbb48a'), pale: c('#e6d8b8'), dark: c('#6b4632'), metal: c('#a86c2a'), roof: c('#4a8a78'), accent: c('#9c3a28'), glow: c('#ffb45c'), wall: Skin.Punched, hall: Skin.Brick, glass: Skin.Curtain, dome: Skin.Metal, post: Skin.Stone },
  clean: { stone: c('#d4dadb'), pale: c('#f0f2ef'), dark: c('#4c5a66'), metal: c('#aab8c2'), roof: c('#dfe6e8'), accent: c('#2f7fb8'), glow: c('#cfe8ff'), wall: Skin.Ribbon, hall: Skin.Curtain, glass: Skin.Curtain, dome: Skin.Stone, post: Skin.Stone },
  patched: { stone: c('#9c8a70'), pale: c('#c0ae8c'), dark: c('#54382c'), metal: c('#8a5b3c'), roof: c('#a8542c'), accent: c('#3f7a7e'), glow: c('#ffa04a'), wall: Skin.Industrial, hall: Skin.Industrial, glass: Skin.Curtain, dome: Skin.Metal, post: Skin.Metal },
  crystal: { stone: c('#8a86b4'), pale: c('#c6c2e2'), dark: c('#38345a'), metal: c('#7f7cae'), roof: c('#8f7ad0'), accent: c('#c45a9c'), glow: c('#b9a4ff'), wall: Skin.Curtain, hall: Skin.Crystal, glass: Skin.Crystal, dome: Skin.Crystal, post: Skin.Stone },
  organic: { stone: c('#cdbd94'), pale: c('#ece2c4'), dark: c('#6b5236'), metal: c('#8f8455'), roof: c('#7d9a52'), accent: c('#c9743a'), glow: c('#ffe29a'), wall: Skin.Terrace, hall: Skin.Terrace, glass: Skin.Curtain, dome: Skin.Green, post: Skin.Wood },
  iron: { stone: c('#8f8d89'), pale: c('#bdb9b2'), dark: c('#1e1d1f'), metal: c('#3a393c'), roof: c('#2b2a2c'), accent: c('#a3141d'), glow: c('#ff5a3c'), wall: Skin.Punched, hall: Skin.Punched, glass: Skin.Curtain, dome: Skin.Stone, post: Skin.Stone },
};
export const dim = (t: Rgb, k: number): Rgb => [t[0] * k, t[1] * k, t[2] * k];
export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** The lot's middle and half its size each way. */
export const lotOf = (o: Block) => { const [x0, x1, z0, z1] = o.lot; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, W: (x1 - x0) / 2, D: (z1 - z0) / 2 }; };
export const doorAt = (o: Block, x: number, z: number, y = 0, a = 0): Door => { const l = lotOf(o); return { x: l.x + x, z: l.z + z, a, y }; };

/** Height of one step, a little under what a foot can manage. */
export const RISE = 0.48;
/** A pen that works from the middle of the lot, in colours of its own choosing, and hangs nothing on what it draws. */
export class Lay extends Pen {
  readonly at: ReturnType<typeof lotOf>;
  readonly d: Dress;
  tone: Rgb | undefined;
  constructor(private block: Block, r: Rng, readonly T: Taste) { super(block, r); this.at = lotOf(block); this.d = DRESS[T.style]; }
  override add(x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) {
    const l = this.block.vols, was = l.length;
    super.add(x + this.at.x, z + this.at.z, hx, hz, b, t, n, taper, skin);
    if (l.length > was) { const v = l[was]!; v.bare = true; if (this.tone) v.hue = this.tone; }
  }
  /** Changes colour, and gives itself back. */
  c(t?: Rgb): this { this.tone = t; return this; }
  stone(x: number, z: number, hx: number, hz: number, b: number, t: number, tone: Rgb = this.d.stone, taper = 1) { this.c(tone).box(x, z, hx, hz, b, t, Skin.Stone, taper); }
  lamp(x: number, z: number, hx: number, hz: number, b: number, t: number, tone: Rgb = this.d.glow, n = 4) { this.c(tone).add(x, z, hx, hz, b, t, n, 1, Skin.Lamp); }
  /** Steps along z from (z0, y0) to (z1, y1), whichever way that is; every one goes down to `b`. */
  flight(x: number, hx: number, z0: number, z1: number, y0: number, y1: number, tone: Rgb = this.d.pale, b = 0, rise = RISE) {
    const n = Math.max(1, Math.ceil((y1 - y0) / rise - 1e-6));
    this.c(tone);
    for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, e = z0 + ((z1 - z0) * (i + 1)) / n; this.box(x, (a + e) / 2, hx, Math.abs(e - a) / 2 + 0.01, b, y0 + ((y1 - y0) * (i + 1)) / n, Skin.Stone); }
  }
  /** The same along x. */
  climb(z: number, hz: number, x0: number, x1: number, y0: number, y1: number, tone: Rgb = this.d.pale, b = 0, rise = RISE) {
    const n = Math.max(1, Math.ceil((y1 - y0) / rise - 1e-6));
    this.c(tone);
    for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, e = x0 + ((x1 - x0) * (i + 1)) / n; this.box((a + e) / 2, z, Math.abs(e - a) / 2 + 0.01, hz, b, y0 + ((y1 - y0) * (i + 1)) / n, Skin.Stone); }
  }
  /** Low walls round the edge of something, with gaps left at given stretches of a side. */
  parapet(x0: number, x1: number, z: number, b: number, gaps: readonly (readonly [number, number])[] = [], h = 0.95, tone: Rgb = this.d.pale) {
    let a = x0;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > a) this.stone((a + g0) / 2, z, (g0 - a) / 2, 0.22, b, b + h, tone); a = Math.max(a, g1); }
    if (x1 > a) this.stone((a + x1) / 2, z, (x1 - a) / 2, 0.22, b, b + h, tone);
  }
}

/** Puts a part of a building's trim on the plan: it stops nobody, and stands `y` over the block. */
export function trim(p: Plan, k: string, x: number, z: number, y: number, hx: number, hz: number, t: number, a = 0, n: readonly number[] = []) {
  const l = lotOf(p.o);
  p.out.push({ k: `x:${k}` as FitKind, x: l.x + x, z: l.z + z, a, hx, hz, t, s: p.r.seed(), solid: false, y, p: n });
}
